import {
  OwnerAiActionPlan,
  OwnerAiProfileSuggestion,
  OwnerAiPromotionDraft,
  OwnerAiReviewReplyDraft,
  OwnerPromotionAudience,
  OwnerPromotionCardTone,
  OwnerPromotionPlacementScope,
  OwnerPromotionPlacementSurface,
} from '../../../src/types/ownerPortal';
import { serverConfig } from '../config';
import { getOwnerPortalWorkspace } from './ownerPortalWorkspaceService';
import { recordRuntimeIncident } from './runtimeOpsService';
import {
  assertOwnerAiInputAllowed,
  buildOwnerAiUserIdentifier,
  OwnerAiDraftInput,
} from './ownerPortalAiSafetyService';

type OpenAiChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
};

const OPENAI_TIMEOUT_MS = 15_000;
// Local OpenAI-compatible endpoints (e.g. LM Studio on a GPU box) batch
// concurrent requests, so under load individual completions take longer than
// the hosted-API budget. Measured: 8 simultaneous review-reply drafts all
// returned valid JSON within ~14s. The uncensored Qwen4-35B-A3B runs ~21 tok/s
// and leaks thinking into content (see stripThinkBlocks), so an action plan
// can consume ~650+ output tokens; at 21 tok/s that needs >30s wall time.
const OWNER_AI_LOCAL_TIMEOUT_MS = 45_000;
// LM Studio ignores request-body max_tokens below its loaded-model ceiling in
// some paths, and the thinking leak eats the budget — give local generations a
// floor so strict-schema JSON still fits after leaked reasoning tokens.
const OWNER_AI_LOCAL_MIN_MAX_TOKENS = 800;
// Temp 0.7 on the local model occasionally spirals into long expository
// reasoning that overshoots every field cap (measured: promotion-draft and
// review-reply fallbacks clustered at temp 0.7). 0.4 keeps drafts varied but
// disciplined — copy quality is unaffected at these output sizes.
const OWNER_AI_LOCAL_TEMPERATURE = 0.4;

// Qwen4-35B-A3B-Uncensored served via LM Studio emits its reasoning as literal
// ``...`` blocks inside `content` (no separate `reasoning` field). The GGUF's
// Jinja template honors enable_thinking/reasoning_effort, but LM Studio never
// forwards request-body chat_template_kwargs — it builds them only from its own
// prediction config — so the kill switch is unreachable via the API. Strip the
// blocks service-side instead. Pattern covers `` and `</think>` (with or without pipes).
const THINK_BLOCK_PATTERN =
  /<\|?\s*\/?\s*(?:think|thinking)\s*\|?>[\s\S]*?(?:<\|?\s*\/\s*(?:think|thinking)\s*\|?>|$)/gi;

function stripThinkBlocks(content: string) {
  // Complete blocks collapse to a space; an unclosed trailing block (truncated
  // by max_tokens mid-thought) is consumed to end-of-string.
  return content.replace(THINK_BLOCK_PATTERN, ' ');
}

// String-aware scan for the first balanced {...} object in text. Thinking
// leaks can contain braces of their own, so scanning must skip string literals
// and respect escapes rather than grabbing first-{ to last-}.
function extractJsonObject(text: string) {
  const start = text.indexOf('{');
  if (start === -1) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inString && char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) {
      continue;
    }
    if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, index + 1);
      }
    }
  }
  return null;
}

// Parse order: clean JSON fast path → think-stripped content → balanced-object
// scan of the stripped text (then raw, in case tags are mangled). Any parse
// failure throws so generateJsonWithFallback records an incident and falls back.
function parseOwnerAiJson(content: string): unknown {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Leaky or wrapped output — keep going.
  }

  const stripped = stripThinkBlocks(content).trim();
  if (stripped) {
    try {
      return JSON.parse(stripped);
    } catch {
      const candidate = extractJsonObject(stripped);
      if (candidate) {
        return JSON.parse(candidate);
      }
    }
  }

  const fromRaw = extractJsonObject(trimmed);
  if (fromRaw) {
    return JSON.parse(fromRaw);
  }

  throw new Error('Owner AI response did not include parsable JSON.');
}

function getOwnerAiEndpoint() {
  const baseUrl = serverConfig.ownerAiBaseUrl.replace(/\/+$/, '');
  return `${baseUrl}/v1/chat/completions`;
}

function isLocalOwnerAiEndpoint() {
  return !serverConfig.ownerAiSupportsJsonResponseFormat;
}
const OWNER_AI_MAX_HEADLINE_LENGTH = 120;
const OWNER_AI_MAX_SUMMARY_LENGTH = 260;
const OWNER_AI_MAX_PRIORITY_TITLE_LENGTH = 80;
const OWNER_AI_MAX_PRIORITY_BODY_LENGTH = 180;
const OWNER_AI_MAX_PROMOTION_TITLE_LENGTH = 80;
const OWNER_AI_MAX_PROMOTION_DESCRIPTION_LENGTH = 220;
const OWNER_AI_MAX_BADGE_LENGTH = 32;
const OWNER_AI_MAX_REASONING_LENGTH = 220;
const OWNER_AI_MAX_REPLY_TEXT_LENGTH = 220;
const OWNER_AI_MAX_REPLY_TONE_LENGTH = 40;
const OWNER_AI_MAX_PROFILE_SUMMARY_LENGTH = 240;
const OWNER_AI_MAX_VERIFIED_BADGE_LABEL_LENGTH = 40;

function getNowIso() {
  return new Date().toISOString();
}

function formatCount(value: number) {
  return Math.round(value).toLocaleString();
}

function sanitizeText(value: string, fallback: string) {
  const normalized = value.trim();
  return normalized || fallback;
}

type GeneratedOwnerAiPayload = {
  generatedAt: string;
  usedFallback: boolean;
};

type GeneratedOwnerAiPayloadBase<T extends GeneratedOwnerAiPayload> = Omit<
  T,
  keyof GeneratedOwnerAiPayload
>;

type OwnerAiPayloadValidator<T extends GeneratedOwnerAiPayload> = (
  value: unknown,
) => GeneratedOwnerAiPayloadBase<T> | null;

const OWNER_AI_PRIORITY_TONES = new Set<OwnerAiActionPlan['priorities'][number]['tone']>([
  'info',
  'warning',
  'success',
]);
const OWNER_AI_PROMOTION_AUDIENCES = new Set<OwnerPromotionAudience>([
  'all_followers',
  'frequent_visitors',
  'new_customers',
]);
const OWNER_AI_PROMOTION_CARD_TONES = new Set<OwnerPromotionCardTone>([
  'standard',
  'owner_featured',
  'hot_deal',
]);
const OWNER_AI_PROMOTION_PLACEMENT_SURFACES = new Set<OwnerPromotionPlacementSurface>([
  'nearby',
  'browse',
  'hot_deals',
]);
const OWNER_AI_PROMOTION_PLACEMENT_SCOPES = new Set<OwnerPromotionPlacementScope>([
  'storefront_area',
  'statewide',
]);

function asObjectRecord(value: unknown) {
  if (typeof value !== 'object' || !value || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function parseRequiredString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

// Small local models enforce JSON structure (keys, types, enums) reliably via
// strict schemas but cannot count characters — measured across Qwen3-4B,
// Qwen3-8B and gpt-oss-20b: every validator rejection was a near-miss length
// overshoot (e.g. 269 vs 220 chars), never garbage content. Rejecting those
// dropped an otherwise-perfect draft to the template fallback, so over-length
// strings are trimmed at the last word boundary instead — including mid-word
// ellipsis cuts for long expository fields like `reasoning`, where a clean
// sentence end rarely exists inside the cap (a 518-char reasoning vs a 220 cap
// is 97% complete content; discarding it loses far more than "…" costs).
// Short display strings (title, headline) still require a clean boundary.
function trimToWordBoundary(
  text: string,
  maxLength: number,
  options?: { allowMidWordEllipsis?: boolean },
): string | null {
  if (text.length <= maxLength) {
    return text;
  }

  const window = text.slice(0, maxLength + 1);
  // Prefer sentence/clause ends; fall back to any whitespace boundary.
  const sentenceEnds = [...window.matchAll(/[.!?,](?=\s|$)/g)].map((m) => m.index! + 1);
  if (sentenceEnds.length) {
    return text.slice(0, Math.max(...sentenceEnds)).trim();
  }

  // Mid-sentence clause end: the last comma inside the cap. Small models blow
  // past character limits constantly but write in well-punctuated clauses, so a
  // comma cut usually lands on a complete phrase ("..., designed to convert ...").
  const lastComma = window.lastIndexOf(',');
  if (lastComma > maxLength * 0.5) {
    return text.slice(0, lastComma).trim();
  }

  const lastSpace = window.lastIndexOf(' ');
  if (lastSpace > 0 && /[.!?,]$/.test(text.slice(0, lastSpace).trim())) {
    return text.slice(0, lastSpace).trim();
  }

  if (options?.allowMidWordEllipsis) {
    // Cut at the word boundary before the cap and mark the truncation with an
    // ellipsis that fits inside maxLength.
    const cut = window.lastIndexOf(' ');
    if (cut > 0) {
      return `${text.slice(0, cut).trimEnd()}…`;
    }
    return `${window.slice(0, maxLength - 1).trimEnd()}…`;
  }

  return null;
}

function parseBoundedRequiredString(
  value: unknown,
  maxLength: number,
  options?: { allowMidWordEllipsis?: boolean },
) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (normalized.length > maxLength) {
    return trimToWordBoundary(normalized, maxLength, options);
  }

  return normalized;
}

function parseBoundedOptionalString(value: unknown, maxLength: number) {
  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (normalized.length > maxLength) {
    return trimToWordBoundary(normalized, maxLength);
  }

  return normalized;
}

function parseStringArray(value: unknown, options?: { maxItems?: number; maxItemLength?: number }) {
  if (!Array.isArray(value)) {
    return null;
  }

  const normalized = value
    .map((entry) =>
      options?.maxItemLength
        ? parseBoundedRequiredString(entry, options.maxItemLength)
        : parseRequiredString(entry),
    )
    .filter((entry): entry is string => Boolean(entry));

  return options?.maxItems ? normalized.slice(0, options.maxItems) : normalized;
}

function parseEnumValue<T extends string>(value: unknown, allowed: Set<T>) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim() as T;
  return allowed.has(normalized) ? normalized : null;
}

function validateOwnerAiActionPlanPayload(
  value: unknown,
): GeneratedOwnerAiPayloadBase<OwnerAiActionPlan> | null {
  const payload = asObjectRecord(value);
  if (!payload) {
    return null;
  }

  const headline = parseBoundedRequiredString(payload.headline, OWNER_AI_MAX_HEADLINE_LENGTH);
  const summary = parseBoundedRequiredString(payload.summary, OWNER_AI_MAX_SUMMARY_LENGTH);
  const priorityItems = Array.isArray(payload.priorities) ? payload.priorities : null;
  if (!headline || !summary || !priorityItems) {
    return null;
  }

  const priorities = priorityItems
    .map((item) => {
      const record = asObjectRecord(item);
      if (!record) {
        return null;
      }

      const title = parseBoundedRequiredString(record.title, OWNER_AI_MAX_PRIORITY_TITLE_LENGTH);
      const body = parseBoundedRequiredString(record.body, OWNER_AI_MAX_PRIORITY_BODY_LENGTH);
      const tone = parseEnumValue(record.tone, OWNER_AI_PRIORITY_TONES);
      if (!title || !body || !tone) {
        return null;
      }

      return { title, body, tone };
    })
    .filter((item): item is OwnerAiActionPlan['priorities'][number] => Boolean(item))
    .slice(0, 3);

  if (!priorities.length) {
    return null;
  }

  return {
    headline,
    summary,
    priorities,
  };
}

function validateOwnerAiPromotionDraftPayload(
  value: unknown,
): GeneratedOwnerAiPayloadBase<OwnerAiPromotionDraft> | null {
  const payload = asObjectRecord(value);
  if (!payload) {
    return null;
  }

  const title = parseBoundedRequiredString(payload.title, OWNER_AI_MAX_PROMOTION_TITLE_LENGTH);
  const description = parseBoundedRequiredString(
    payload.description,
    OWNER_AI_MAX_PROMOTION_DESCRIPTION_LENGTH,
  );
  const badges = parseStringArray(payload.badges, {
    maxItems: 5,
    maxItemLength: OWNER_AI_MAX_BADGE_LENGTH,
  });
  const audienceRaw = Array.isArray(payload.audiences)
    ? payload.audiences
    : payload.audience
      ? [payload.audience]
      : null;
  const audiences = audienceRaw
    ? ((audienceRaw as string[]).filter((a) =>
        OWNER_AI_PROMOTION_AUDIENCES.has(a as any),
      ) as OwnerPromotionAudience[])
    : null;
  const cardTone = parseEnumValue(payload.cardTone, OWNER_AI_PROMOTION_CARD_TONES);
  const placementSurfacesRaw = parseStringArray(payload.placementSurfaces, { maxItems: 3 });
  const placementScope = parseEnumValue(
    payload.placementScope,
    OWNER_AI_PROMOTION_PLACEMENT_SCOPES,
  );
  const reasoning = parseBoundedRequiredString(payload.reasoning, OWNER_AI_MAX_REASONING_LENGTH, {
    allowMidWordEllipsis: true,
  });

  if (
    !title ||
    !description ||
    !badges ||
    !audiences?.length ||
    !cardTone ||
    !placementSurfacesRaw ||
    !placementScope ||
    !reasoning
  ) {
    return null;
  }

  const placementSurfaces = placementSurfacesRaw.filter(
    (surface): surface is OwnerAiPromotionDraft['placementSurfaces'][number] =>
      OWNER_AI_PROMOTION_PLACEMENT_SURFACES.has(
        surface as OwnerAiPromotionDraft['placementSurfaces'][number],
      ),
  );

  if (!placementSurfaces.length) {
    return null;
  }

  return {
    title,
    description,
    badges,
    audiences,
    cardTone,
    placementSurfaces,
    placementScope,
    reasoning,
  };
}

function validateOwnerAiReviewReplyDraftPayload(
  value: unknown,
): GeneratedOwnerAiPayloadBase<OwnerAiReviewReplyDraft> | null {
  const payload = asObjectRecord(value);
  if (!payload) {
    return null;
  }

  const text = parseBoundedRequiredString(payload.text, OWNER_AI_MAX_REPLY_TEXT_LENGTH);
  const tone = parseBoundedRequiredString(payload.tone, OWNER_AI_MAX_REPLY_TONE_LENGTH);
  const reasoning = parseBoundedRequiredString(payload.reasoning, OWNER_AI_MAX_REASONING_LENGTH, {
    allowMidWordEllipsis: true,
  });
  if (!text || !tone || !reasoning) {
    return null;
  }

  return {
    text,
    tone,
    reasoning,
  };
}

function validateOwnerAiProfileSuggestionPayload(
  value: unknown,
): GeneratedOwnerAiPayloadBase<OwnerAiProfileSuggestion> | null {
  const payload = asObjectRecord(value);
  if (!payload) {
    return null;
  }

  const cardSummary = parseBoundedRequiredString(
    payload.cardSummary,
    OWNER_AI_MAX_PROFILE_SUMMARY_LENGTH,
  );
  const featuredBadges = parseStringArray(payload.featuredBadges, {
    maxItems: 5,
    maxItemLength: OWNER_AI_MAX_BADGE_LENGTH,
  });
  const reasoning = parseBoundedRequiredString(payload.reasoning, OWNER_AI_MAX_REASONING_LENGTH, {
    allowMidWordEllipsis: true,
  });
  const verifiedBadgeLabel = parseBoundedOptionalString(
    payload.verifiedBadgeLabel,
    OWNER_AI_MAX_VERIFIED_BADGE_LABEL_LENGTH,
  );

  if (!cardSummary || !featuredBadges || !reasoning) {
    return null;
  }

  return {
    cardSummary,
    verifiedBadgeLabel,
    featuredBadges,
    reasoning,
  };
}

async function generateJsonWithFallback<T extends GeneratedOwnerAiPayload>(options: {
  ownerUid: string;
  systemPrompt: string;
  userPrompt: string;
  fallback: () => GeneratedOwnerAiPayloadBase<T>;
  validate: OwnerAiPayloadValidator<T>;
  maxTokens?: number;
  // JSON schema for OpenAI-compatible local servers (LM Studio/llama.cpp).
  // These reject `response_format: json_object` and — measured on Qwen3-4B —
  // drift to wrapper keys like {"response": ...} without a strict schema,
  // which the validators then reject. Strict json_schema mode holds the shape
  // (verified) so local endpoints get schema enforcement instead of none.
  jsonSchema?: { name: string; schema: Record<string, unknown> };
}): Promise<T> {
  const generatedAt = getNowIso();
  // Local OpenAI-compatible endpoints don't require an API key; the hosted
  // one does. A local endpoint with no key configured still works.
  const isLocalEndpoint = isLocalOwnerAiEndpoint();
  const apiKey = serverConfig.ownerAiApiKey;

  if (!isLocalEndpoint && !apiKey) {
    return {
      ...options.fallback(),
      usedFallback: true,
      generatedAt,
    } as T;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => {
        controller.abort();
      },
      isLocalEndpoint ? OWNER_AI_LOCAL_TIMEOUT_MS : OPENAI_TIMEOUT_MS,
    );

    const response = await (async () => {
      try {
        return await fetch(getOwnerAiEndpoint(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: serverConfig.openAiModel,
            temperature: isLocalEndpoint ? OWNER_AI_LOCAL_TEMPERATURE : 0.7,
            max_tokens:
              options.maxTokens ??
              (isLocalEndpoint
                ? Math.max(serverConfig.ownerAiMaxCompletionTokens, OWNER_AI_LOCAL_MIN_MAX_TOKENS)
                : serverConfig.ownerAiMaxCompletionTokens),
            user: buildOwnerAiUserIdentifier(options.ownerUid),
            // Uncensored Qwen4-35B-A3B via LM Studio leaks thinking into content
            // (see stripThinkBlocks) and burns the whole token budget reasoning.
            // LM Studio ignores request-body chat_template_kwargs but DOES honor
            // top-level `reasoning_effort` — 'none' suppresses the think block at
            // the template level, so generations converge in ~150-600 tokens.
            ...(isLocalEndpoint ? { reasoning_effort: 'none' } : {}),
            // OpenAI-compatible local servers reject `json_object`, so when a
            // jsonSchema is supplied and the endpoint doesn't support
            // `json_object`, enforce the shape via strict `json_schema`
            // instead. Hosted OpenAI keeps `json_object`; local-without-schema
            // relies on the system prompt + validator fallback.
            ...(options.jsonSchema && !serverConfig.ownerAiSupportsJsonResponseFormat
              ? {
                  response_format: {
                    type: 'json_schema',
                    json_schema: { ...options.jsonSchema, strict: true },
                  },
                }
              : serverConfig.ownerAiSupportsJsonResponseFormat
                ? { response_format: { type: 'json_object' as const } }
                : {}),
            messages: [
              {
                role: 'system',
                content: `${options.systemPrompt}\nReturn valid JSON only.`,
              },
              {
                role: 'user',
                content: options.userPrompt,
              },
            ],
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
    })();

    if (!response.ok) {
      throw new Error(`OpenAI request failed with ${response.status}`);
    }

    const payload = (await response.json()) as OpenAiChatCompletionResponse;
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('OpenAI response did not include content.');
    }

    const validatedPayload = options.validate(parseOwnerAiJson(content));
    if (!validatedPayload) {
      throw new Error('OpenAI response did not match the expected JSON shape.');
    }

    return {
      ...validatedPayload,
      usedFallback: false,
      generatedAt,
    } as T;
  } catch (error) {
    try {
      await recordRuntimeIncident({
        kind: 'ops',
        severity: 'warning',
        source: 'owner-portal-ai',
        message:
          error instanceof Error ? error.message : 'Owner portal AI fell back to local generation.',
        metadata: {
          provider: 'openai',
          model: serverConfig.openAiModel,
        },
      });
    } catch {
      // Keep local AI fallbacks available even if incident reporting is unavailable.
    }

    return {
      ...options.fallback(),
      usedFallback: true,
      generatedAt,
    } as T;
  }
}

export async function getOwnerAiActionPlan(ownerUid: string): Promise<OwnerAiActionPlan> {
  const workspace = await getOwnerPortalWorkspace(ownerUid);
  const lowRatingCount = workspace.recentReviews.filter((review) => review.isLowRating).length;
  const missingProfileTools =
    !workspace.profileTools?.cardSummary || !workspace.profileTools?.menuUrl;
  const hasNoLivePromotion = workspace.promotions.every(
    (promotion) => promotion.status !== 'active',
  );

  const fallback = (): Omit<OwnerAiActionPlan, 'usedFallback' | 'generatedAt'> => {
    const priorities = [];

    if (lowRatingCount > 0) {
      priorities.push({
        title: 'Respond to low-rating reviews first',
        body: `${lowRatingCount} recent review${lowRatingCount === 1 ? '' : 's'} are reading as high-friction. Reply calmly and offer a concrete next step.`,
        tone: 'warning' as const,
      });
    }

    if (hasNoLivePromotion && workspace.metrics.followerCount >= 5) {
      priorities.push({
        title: 'Launch a fresh promotion for saved followers',
        body: `${formatCount(workspace.metrics.followerCount)} people already follow this storefront. A focused offer can convert that saved audience faster than a broad refresh.`,
        tone: 'info' as const,
      });
    }

    if (missingProfileTools) {
      priorities.push({
        title: 'Tighten the premium storefront surface',
        body: 'Your menu link, card summary, or premium media still needs cleanup. Improving those surfaces strengthens opens before you spend energy on more promotion.',
        tone: 'success' as const,
      });
    }

    if (!priorities.length) {
      priorities.push({
        title: 'Keep the current pace',
        body: 'Reviews, storefront presentation, and offers are relatively stable. The next best move is a small promotion refresh and continued response discipline.',
        tone: 'success' as const,
      });
    }

    return {
      headline: 'This week, protect trust and turn saved interest into visits.',
      summary:
        'The owner workspace is healthiest when review follow-up, storefront presentation, and one live offer stay in balance.',
      priorities: priorities.slice(0, 3),
    };
  };

  return generateJsonWithFallback<OwnerAiActionPlan>({
    ownerUid,
    systemPrompt:
      'You are the Canopy Trove owner operator assistant. Produce concise, tactical weekly guidance for a dispensary owner. Keep it premium, calm, and practical.',
    userPrompt: JSON.stringify({
      storefront: workspace.storefrontSummary,
      metrics: workspace.metrics,
      patternFlags: workspace.patternFlags,
      recentReviews: workspace.recentReviews.slice(0, 4),
      promotions: workspace.promotions.slice(0, 4),
      profileTools: workspace.profileTools,
    }),
    fallback,
    validate: validateOwnerAiActionPlanPayload,
    jsonSchema: {
      name: 'owner_ai_action_plan',
      schema: {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          summary: { type: 'string' },
          priorities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                body: { type: 'string' },
                tone: { type: 'string', enum: ['info', 'warning', 'success'] },
              },
              required: ['title', 'body', 'tone'],
              additionalProperties: false,
            },
          },
        },
        required: ['headline', 'summary', 'priorities'],
        additionalProperties: false,
      },
    },
  });
}

export async function generateOwnerAiPromotionDraft(
  ownerUid: string,
  input: OwnerAiDraftInput,
): Promise<OwnerAiPromotionDraft> {
  await assertOwnerAiInputAllowed(ownerUid, input);
  const workspace = await getOwnerPortalWorkspace(ownerUid);
  const storefrontName =
    workspace.storefrontSummary?.displayName ??
    workspace.ownerProfile?.companyName ??
    'this storefront';

  const fallback = (): Omit<OwnerAiPromotionDraft, 'usedFallback' | 'generatedAt'> => ({
    title: sanitizeText(
      input.goal ?? '',
      workspace.metrics.followerCount >= 10
        ? 'Saved-follower weekend offer'
        : 'Premium storefront feature this week',
    ),
    description:
      workspace.metrics.followerCount >= 10
        ? `${storefrontName} is giving saved followers a cleaner reason to come back this week. Keep the offer direct, welcoming, and easy to act on.`
        : `${storefrontName} is featured this week with a premium, easy-to-read deal designed to convert storefront views into visits.`,
    badges:
      workspace.metrics.followerCount >= 10
        ? ['Featured', 'Follower favorite', 'Limited time']
        : ['Featured', 'Fresh drop', 'Staff pick'],
    audiences: ['all_followers'],
    cardTone: workspace.metrics.followerCount >= 10 ? 'hot_deal' : 'owner_featured',
    placementSurfaces: ['nearby', 'browse', 'hot_deals'],
    placementScope: 'storefront_area',
    reasoning:
      'This draft leans into current saved-follower demand and keeps the storefront card readable on the highest-intent surfaces first.',
  });

  return generateJsonWithFallback<OwnerAiPromotionDraft>({
    ownerUid,
    systemPrompt:
      'You are the Canopy Trove campaign assistant. Return a promotion draft that is concise, premium, local, and plausible for a legal cannabis storefront. Never promise things not in context.',
    userPrompt: JSON.stringify({
      storefront: workspace.storefrontSummary,
      metrics: workspace.metrics,
      patternFlags: workspace.patternFlags,
      currentGoal: input.goal ?? null,
      preferredTone: input.tone ?? null,
      existingPromotions: workspace.promotions.slice(0, 4),
    }),
    fallback,
    validate: validateOwnerAiPromotionDraftPayload,
    jsonSchema: {
      name: 'owner_ai_promotion_draft',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          badges: { type: 'array', items: { type: 'string' } },
          audiences: {
            type: 'array',
            items: {
              type: 'string',
              enum: ['all_followers', 'frequent_visitors', 'new_customers'],
            },
          },
          cardTone: { type: 'string', enum: ['standard', 'owner_featured', 'hot_deal'] },
          placementSurfaces: {
            type: 'array',
            items: { type: 'string', enum: ['nearby', 'browse', 'hot_deals'] },
          },
          placementScope: { type: 'string', enum: ['storefront_area', 'statewide'] },
          reasoning: { type: 'string' },
        },
        required: [
          'title',
          'description',
          'badges',
          'audiences',
          'cardTone',
          'placementSurfaces',
          'placementScope',
          'reasoning',
        ],
        additionalProperties: false,
      },
    },
  });
}

export async function generateOwnerAiReviewReplyDraft(
  ownerUid: string,
  reviewId: string,
  input: OwnerAiDraftInput,
): Promise<OwnerAiReviewReplyDraft> {
  await assertOwnerAiInputAllowed(ownerUid, input);
  const workspace = await getOwnerPortalWorkspace(ownerUid);
  const review = workspace.recentReviews.find((candidate) => candidate.id === reviewId);
  if (!review) {
    throw new Error('Review not found in the current owner workspace.');
  }

  const fallback = (): Omit<OwnerAiReviewReplyDraft, 'usedFallback' | 'generatedAt'> => {
    if (review.rating <= 2) {
      return {
        text: `Thanks for the honest feedback, ${review.authorName}. We're sorry the visit missed the mark. Our team is reviewing what happened, and we'd like the chance to make it right with a smoother experience next time.`,
        tone: input.tone?.trim() || 'make-it-right',
        reasoning:
          'Low-rating reviews need ownership, calm language, and a clear signal that the team is correcting the problem.',
      };
    }

    return {
      text: `Thanks for stopping by, ${review.authorName}. We appreciate you taking the time to share this, and we're glad the visit left a strong impression. We hope to see you again soon.`,
      tone: input.tone?.trim() || 'warm',
      reasoning:
        'Positive reviews work best with a brief, appreciative reply that feels active without sounding inflated.',
    };
  };

  return generateJsonWithFallback<OwnerAiReviewReplyDraft>({
    ownerUid,
    systemPrompt:
      'You draft owner replies for Canopy Trove. Sound calm, accountable, premium, and human. Keep replies under 90 words.',
    userPrompt: JSON.stringify({
      storefront: workspace.storefrontSummary,
      review,
      preferredTone: input.tone ?? null,
    }),
    fallback,
    validate: validateOwnerAiReviewReplyDraftPayload,
    jsonSchema: {
      name: 'owner_ai_review_reply_draft',
      schema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          tone: {
            type: 'string',
            enum: ['apologetic', 'proudly-accountable', 'make-it-right'],
          },
          reasoning: { type: 'string' },
        },
        required: ['text', 'tone', 'reasoning'],
        additionalProperties: false,
      },
    },
  });
}

export async function generateOwnerAiProfileSuggestion(
  ownerUid: string,
  input: OwnerAiDraftInput,
): Promise<OwnerAiProfileSuggestion> {
  await assertOwnerAiInputAllowed(ownerUid, input);
  const workspace = await getOwnerPortalWorkspace(ownerUid);
  const storefrontName =
    workspace.storefrontSummary?.displayName ??
    workspace.ownerProfile?.companyName ??
    'This storefront';

  const fallback = (): Omit<OwnerAiProfileSuggestion, 'usedFallback' | 'generatedAt'> => ({
    cardSummary:
      workspace.profileTools?.cardSummary ??
      `${storefrontName} pairs a cleaner storefront experience with verified owner presence, menu access, and a stronger reason to open the listing.`,
    verifiedBadgeLabel:
      workspace.profileTools?.verifiedBadgeLabel ??
      (workspace.ownerProfile?.businessVerificationStatus === 'verified'
        ? 'Verified owner'
        : 'Owner managed'),
    featuredBadges: workspace.profileTools?.featuredBadges?.length
      ? workspace.profileTools.featuredBadges
      : ['Verified owner', 'Menu linked', 'Featured storefront'],
    reasoning:
      'This suggestion tightens the storefront summary, trust signal, and badge mix so the card reads faster and feels more premium.',
  });

  return generateJsonWithFallback<OwnerAiProfileSuggestion>({
    ownerUid,
    systemPrompt:
      'You improve premium storefront copy inside the Canopy Trove owner portal. Keep outputs short, credible, and polished.',
    userPrompt: JSON.stringify({
      storefront: workspace.storefrontSummary,
      metrics: workspace.metrics,
      profileTools: workspace.profileTools,
      preferredFocus: input.focus ?? null,
    }),
    fallback,
    validate: validateOwnerAiProfileSuggestionPayload,
    jsonSchema: {
      name: 'owner_ai_profile_suggestion',
      schema: {
        type: 'object',
        properties: {
          cardSummary: { type: 'string' },
          verifiedBadgeLabel: { type: ['string', 'null'] },
          featuredBadges: { type: 'array', items: { type: 'string' } },
          reasoning: { type: 'string' },
        },
        required: ['cardSummary', 'verifiedBadgeLabel', 'featuredBadges', 'reasoning'],
        additionalProperties: false,
      },
    },
  });
}
