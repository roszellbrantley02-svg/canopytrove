// Same three generators as the service sends them (max_tokens 350, strict schema),
// but with length hints appended to each system prompt — simulating fix B.
const BASE = 'https://ins-behind-schema-evaluations.trycloudflare.com/v1/chat/completions';
const MODEL = 'qwen/qwen3-4b-2507';

const workspace = {
  storefrontSummary: { displayName: 'Trove Wellness dispensary', city: 'Albany, NY', state: 'NY', licenseStatus: 'licensed' },
  metrics: { followerCount: 42, views30d: 1810, saves30d: 96, avgRating: 4.3 },
  patternFlags: ['low_rating_cluster_on_service_speed'],
  recentReviews: [
    { id: 'r1', authorName: 'Marcus T.', rating: 2, text: 'Weed was great but waited 25 minutes at the counter. Staff seemed short-handed.', createdAt: '2026-12-10' },
  ],
  promotions: [{ id: 'p1', title: 'Weekend rosin feature', status: 'active', startsAt: '2026-12-12' }],
  profileTools: { cardSummary: null, menuUrl: 'https://trovewellness.example/menu', verifiedBadgeLabel: null },
};

const str = { type: 'string' };

// mirrors parseBoundedRequiredString etc. from the service
const boundedStr = (v, max) => typeof v === 'string' && v.trim() && v.trim().length <= max;
const enumVal = (v, set) => typeof v === 'string' && set.includes(v.trim());
const strArr = (v, { maxItems, maxItemLength } = {}) => {
  if (!Array.isArray(v)) return null;
  const norm = v.map((e) => (maxItemLength ? boundedStr(e, maxItemLength) : typeof e === 'string' && e.trim() ? e.trim() : null)).filter(Boolean);
  return maxItems ? norm.slice(0, maxItems) : norm;
};

const validators = {
  'action-plan': (p) =>
    boundedStr(p?.headline, 120) && boundedStr(p?.summary, 260) && Array.isArray(p?.priorities) &&
    p.priorities.map((x) => boundedStr(x.title, 80) && boundedStr(x.body, 180) && enumVal(x.tone, ['info', 'warning', 'success']) ? x : null).filter(Boolean).length > 0,
  'promotion-draft': (p) =>
    boundedStr(p?.title, 80) && boundedStr(p?.description, 220) && strArr(p.badges, { maxItems: 5, maxItemLength: 32 }) !== null &&
    (strArr(p.audiences)?.length ?? 0) > 0 && enumVal(p.cardTone, ['standard', 'owner_featured', 'hot_deal']) &&
    strArr(p.placementSurfaces, { maxItems: 3 }) !== null && enumVal(p.placementScope, ['storefront_area', 'statewide']) && boundedStr(p.reasoning, 220),
  'review-reply': (p) => boundedStr(p?.text, 220) && boundedStr(p?.tone, 40) && boundedStr(p.reasoning, 220),
};

const cases = [
  {
    name: 'action-plan',
    system: 'You are the Canopy Trove owner operator assistant. Produce concise, tactical weekly guidance for a dispensary owner. Keep it premium, calm, and practical.\nHard length limits: headline max 120 characters, summary max 260, each priority title max 80 and body max 180.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, recentReviews: workspace.recentReviews.slice(0, 4), promotions: workspace.promotions.slice(0, 4), profileTools: workspace.profileTools }),
    schema: {
      type: 'object',
      properties: { headline: str, summary: str, priorities: { type: 'array', items: { type: 'object', properties: { title: str, body: str, tone: { type: 'string', enum: ['info', 'warning', 'success'] } }, required: ['title', 'body', 'tone'], additionalProperties: false } } },
      required: ['headline', 'summary', 'priorities'],
      additionalProperties: false,
    },
  },
  {
    name: 'promotion-draft',
    system: 'You are the Canopy Trove campaign assistant. Return a promotion draft that is concise, premium, local, and plausible for a legal cannabis storefront. Never promise things not in context.\nHard length limits: title max 80 characters, description max 220, each badge max 32, reasoning max 220.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, currentGoal: 'Fill slow Tuesday mornings', preferredTone: null, existingPromotions: workspace.promotions.slice(0, 4) }),
    schema: {
      type: 'object',
      properties: {
        title: str, description: str, badges: { type: 'array', items: str },
        audiences: { type: 'array', items: { type: 'string', enum: ['all_followers', 'frequent_visitors', 'new_customers'] } },
        cardTone: { type: 'string', enum: ['standard', 'owner_featured', 'hot_deal'] },
        placementSurfaces: { type: 'array', items: { type: 'string', enum: ['nearby', 'browse', 'hot_deals'] } },
        placementScope: { type: 'string', enum: ['storefront_area', 'statewide'] },
        reasoning: str,
      },
      required: ['title', 'description', 'badges', 'audiences', 'cardTone', 'placementSurfaces', 'placementScope', 'reasoning'],
      additionalProperties: false,
    },
  },
  {
    name: 'review-reply',
    system: 'You draft owner replies for Canopy Trove. Sound calm, accountable, premium, and human.\nHard length limits: text max 200 characters (about 35 words), tone max 40, reasoning max 180.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, review: workspace.recentReviews[0], preferredTone: null }),
    schema: {
      type: 'object',
      properties: { text: str, tone: { type: 'string', enum: ['apologetic', 'proudly-accountable', 'make-it-right'] }, reasoning: str },
      required: ['text', 'tone', 'reasoning'],
      additionalProperties: false,
    },
  },
];

let pass = 0;
for (const c of cases) {
  const body = JSON.stringify({
    model: MODEL, temperature: 0.7, max_tokens: 350, user: 'e2e-check',
    response_format: { type: 'json_schema', json_schema: { name: `owner_ai_${c.name}`, schema: c.schema, strict: true } },
    messages: [{ role: 'system', content: `${c.system}\nReturn valid JSON only.` }, { role: 'user', content: c.user }],
  });
  const t0 = Date.now();
  const r = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(35000) });
  const payload = await r.json();
  const msg = payload.choices?.[0]?.message;
  let parsed = null; try { parsed = JSON.parse(msg.content); } catch {}
  const ok = parsed && validators[c.name](parsed);
  if (ok) pass++;
  const lens = parsed ? Object.entries(parsed).map(([k, v]) => typeof v === 'string' ? `${k}:${v.length}` : Array.isArray(v) && v[0] && typeof v[0] === 'object' ? `${k}[${v.map(x => x.title?.length ?? x.body?.length ?? 0).join('/')}]` : `${k}:${Array.isArray(v) ? v.length : '?'}`).join(' ') : 'unparseable';
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${c.name} (${Date.now() - t0}ms, tok=${payload.usage?.completion_tokens}) | ${lens}`);
}
console.log(`${pass}/3 pass with length hints`);