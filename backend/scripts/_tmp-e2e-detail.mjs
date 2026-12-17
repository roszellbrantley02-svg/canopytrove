// Rerun the failing generators, printing FULL content + which bound each field violates.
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

const cases = [
  {
    name: 'action-plan', maxTokens: 350,
    system: 'You are the Canopy Trove owner operator assistant. Produce concise, tactical weekly guidance for a dispensary owner. Keep it premium, calm, and practical.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, recentReviews: workspace.recentReviews.slice(0, 4), promotions: workspace.promotions.slice(0, 4), profileTools: workspace.profileTools }),
    schema: {
      type: 'object',
      properties: {
        headline: str,
        summary: str,
        priorities: {
          type: 'array',
          items: {
            type: 'object',
            properties: { title: str, body: str, tone: { type: 'string', enum: ['info', 'warning', 'success'] } },
            required: ['title', 'body', 'tone'],
            additionalProperties: false,
          },
        },
      },
      required: ['headline', 'summary', 'priorities'],
      additionalProperties: false,
    },
  },
  {
    name: 'promotion-draft', maxTokens: 350,
    system: 'You are the Canopy Trove campaign assistant. Return a promotion draft that is concise, premium, local, and plausible for a legal cannabis storefront. Never promise things not in context.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, currentGoal: 'Fill slow Tuesday mornings', preferredTone: null, existingPromotions: workspace.promotions.slice(0, 4) }),
    schema: {
      type: 'object',
      properties: {
        title: str,
        description: str,
        badges: { type: 'array', items: str },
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
    name: 'review-reply', maxTokens: 350,
    system: 'You draft owner replies for Canopy Trove. Sound calm, accountable, premium, and human. Keep replies under 90 words.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, review: workspace.recentReviews[0], preferredTone: null }),
    schema: {
      type: 'object',
      properties: {
        text: str,
        tone: { type: 'string', enum: ['apologetic', 'proudly-accountable', 'make-it-right'] },
        reasoning: str,
      },
      required: ['text', 'tone', 'reasoning'],
      additionalProperties: false,
    },
  },
];

for (const c of cases) {
  const body = JSON.stringify({
    model: MODEL, temperature: 0.7, max_tokens: c.maxTokens, user: 'e2e-check',
    response_format: { type: 'json_schema', json_schema: { name: `owner_ai_${c.name}`, schema: c.schema, strict: true } },
    messages: [{ role: 'system', content: `${c.system}\nReturn valid JSON only.` }, { role: 'user', content: c.user }],
  });
  const t0 = Date.now();
  const r = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(35000) });
  const payload = await r.json();
  const msg = payload.choices?.[0]?.message;
  console.log(`\n===== ${c.name} (${Date.now() - t0}ms, completion=${payload.usage?.completion_tokens}, finish=${payload.choices?.[0]?.finish_reason}) =====`);
  let parsed = null; try { parsed = JSON.parse(msg.content); } catch {}
  if (parsed) {
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') console.log(`  ${k}: len=${v.length}`);
      else if (Array.isArray(v)) console.log(`  ${k}: array[${v.length}]` + (v[0] && typeof v[0] === 'object' ? ` items: ${JSON.stringify(Object.entries(v[0]).map(([kk, vv]) => `${kk}:${String(vv).length}ch`).join(' '))}` : ''));
    }
  } else {
    console.log('  RAW (unparseable):');
    console.log(msg.content);
  }
}