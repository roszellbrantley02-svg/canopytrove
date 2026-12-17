// End-to-end owner-AI verification: production-shape requests through the PUBLIC tunnel URL,
// same response_format/json_schema/max_tokens/messages shape as generateJsonWithFallback sends.
const BASE = 'https://ins-behind-schema-evaluations.trycloudflare.com/v1/chat/completions';
const MODEL = 'qwen/qwen3-4b-2507';

const workspace = {
  storefrontSummary: { displayName: 'Trove Wellness dispensary', city: 'Albany, NY', state: 'NY', licenseStatus: 'licensed' },
  metrics: { followerCount: 42, views30d: 1810, saves30d: 96, avgRating: 4.3 },
  patternFlags: ['low_rating_cluster_on_service_speed'],
  recentReviews: [
    { id: 'r1', authorName: 'Marcus T.', rating: 2, text: 'Weed was great but waited 25 minutes at the counter. Staff seemed short-handed.', createdAt: '2026-12-10' },
    { id: 'r2', authorName: 'Dana P.', rating: 5, text: 'Best rosin selection in town and the budtender actually knew terps.', createdAt: '2026-12-08' },
  ],
  promotions: [{ id: 'p1', title: 'Weekend rosin feature', status: 'active', startsAt: '2026-12-12' }],
  profileTools: { cardSummary: null, menuUrl: 'https://trovewellness.example/menu', verifiedBadgeLabel: null },
};

const MAX = { headline: 120, summary: 260, pTitle: 80, pBody: 180, promoTitle: 80, promoDesc: 220, badge: 32, reasoning: 220, replyText: 220, replyTone: 40, profileSummary: 240 };

const generators = [
  {
    name: 'action-plan',
    system: 'You are the Canopy Trove owner operator assistant. Produce concise, tactical weekly guidance for a dispensary owner. Keep it premium, calm, and practical.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, recentReviews: workspace.recentReviews.slice(0, 4), promotions: workspace.promotions.slice(0, 4), profileTools: workspace.profileTools }),
    schema: { name: 'owner_ai_action_plan', schema: { type: 'object', properties: { headline: { type: 'string' }, summary: { type: 'string' }, priorities: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' }, tone: { type: 'string', enum: ['info','warning','success'] } }, required: ['title','body','tone'], additionalProperties: false } } }, required: ['headline','summary','priorities'], additionalProperties: false } },
    validate: (p) => typeof p?.headline === 'string' && p.headline.length <= MAX.headline && typeof p?.summary === 'string' && p.summary.length <= MAX.summary && Array.isArray(p.priorities) && p.priorities.length > 0 && p.priorities.every(x => typeof x.title === 'string' && x.title.length <= MAX.pTitle && typeof x.body === 'string' && x.body.length <= MAX.pBody && ['info','warning','success'].includes(x.tone)),
    sample: (p) => `headline="${p.headline}" | ${p.priorities.length} priorities, tones=[${p.priorities.map(x=>x.tone).join(',')}]`,
  },
  {
    name: 'promotion-draft',
    system: 'You are the Canopy Trove campaign assistant. Return a promotion draft that is concise, premium, local, and plausible for a legal cannabis storefront. Never promise things not in context.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, currentGoal: 'Fill slow Tuesday mornings', preferredTone: null, existingPromotions: workspace.promotions.slice(0, 4) }),
    schema: { name: 'owner_ai_promotion_draft', schema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, badges: { type: 'array', items: { type: 'string' } }, audiences: { type: 'array', items: { type: 'string', enum: ['all_followers','frequent_visitors','new_customers'] } }, cardTone: { type: 'string', enum: ['standard','owner_featured','hot_deal'] }, placementSurfaces: { type: 'array', items: { type: 'string', enum: ['nearby','browse','hot_deals'] } }, placementScope: { type: 'string', enum: ['storefront_area','statewide'] }, reasoning: { type: 'string' } }, required: ['title','description','badges','audiences','cardTone','placementSurfaces','placementScope','reasoning'], additionalProperties: false } },
    validate: (p) => typeof p?.title === 'string' && p.title.length <= MAX.promoTitle && typeof p?.description === 'string' && p.description.length <= MAX.promoDesc && Array.isArray(p.badges) && p.badges.every(b => typeof b === 'string' && b.length <= MAX.badge) && Array.isArray(p.audiences) && p.audiences.length > 0 && ['standard','owner_featured','hot_deal'].includes(p.cardTone) && Array.isArray(p.placementSurfaces) && p.placementSurfaces.every(s => ['nearby','browse','hot_deals'].includes(s)) && ['storefront_area','statewide'].includes(p.placementScope) && typeof p.reasoning === 'string' && p.reasoning.length <= MAX.reasoning,
    sample: (p) => `title="${p.title}" | cardTone=${p.cardTone} | surfaces=[${p.placementSurfaces.join(',')}]`,
  },
  {
    name: 'review-reply',
    system: 'You draft owner replies for Canopy Trove. Sound calm, accountable, premium, and human. Keep replies under 90 words.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, review: workspace.recentReviews[0], preferredTone: null }),
    schema: { name: 'owner_ai_review_reply_draft', schema: { type: 'object', properties: { text: { type: 'string' }, tone: { type: 'string', enum: ['apologetic','proudly-accountable','make-it-right'] }, reasoning: { type: 'string' } }, required: ['text','tone','reasoning'], additionalProperties: false } },
    validate: (p) => typeof p?.text === 'string' && p.text.length <= MAX.replyText && typeof p?.tone === 'string' && p.tone.length <= MAX.replyTone && typeof p.reasoning === 'string' && p.reasoning.length <= MAX.reasoning,
    sample: (p) => `tone=${p.tone} | "${p.text.slice(0, 90)}..."`,
  },
  {
    name: 'profile-suggestion',
    system: 'You improve premium storefront copy inside the Canopy Trove owner portal. Keep outputs short, credible, and polished.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, profileTools: workspace.profileTools, preferredFocus: 'card summary' }),
    schema: { name: 'owner_ai_profile_suggestion', schema: { type: 'object', properties: { cardSummary: { type: 'string' }, verifiedBadgeLabel: { type: ['string','null'] }, featuredBadges: { type: 'array', items: { type: 'string' } }, reasoning: { type: 'string' } }, required: ['cardSummary','verifiedBadgeLabel','featuredBadges','reasoning'], additionalProperties: false } },
    validate: (p) => typeof p?.cardSummary === 'string' && p.cardSummary.length <= MAX.profileSummary && Array.isArray(p.featuredBadges) && p.featuredBadges.every(b => typeof b === 'string' && b.length <= MAX.badge) && typeof p.reasoning === 'string' && p.reasoning.length <= MAX.reasoning,
    sample: (p) => `badges=[${p.featuredBadges.join(' / ')}] | "${p.cardSummary.slice(0, 90)}..."`,
  },
];

let allPass = true;
for (const g of generators) {
  const body = JSON.stringify({
    model: MODEL,
    temperature: 0.7,
    max_tokens: 350,
    user: 'e2e-check-owner-ai',
    response_format: { type: 'json_schema', json_schema: { ...g.schema, strict: true } },
    messages: [
      { role: 'system', content: `${g.system}\nReturn valid JSON only.` },
      { role: 'user', content: g.user },
    ],
  });
  const t0 = Date.now();
  try {
    const r = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(30000) });
    const ms = Date.now() - t0;
    if (!r.ok) { console.log(`[FAIL] ${g.name}: HTTP ${r.status} (${ms}ms)`); allPass = false; continue; }
    const payload = await r.json();
    const content = payload.choices?.[0]?.message?.content;
    const reasoning = payload.choices?.[0]?.message?.reasoning ?? '';
    let parsed, valid = false, parseErr = '';
    try { parsed = JSON.parse(content); valid = g.validate(parsed); } catch (e) { parseErr = 'json parse: ' + e.message.slice(0, 60); }
    const status = valid ? 'PASS' : 'FAIL';
    if (!valid) allPass = false;
    console.log(`[${status}] ${g.name} (${ms}ms, completion=${payload.usage?.completion_tokens ?? '?'}tok${reasoning ? `, REASONING-LEAK=${reasoning.length}ch` : ''})`);
    console.log(`       ${valid ? g.sample(parsed) : parseErr || 'validator rejected: ' + JSON.stringify(parsed).slice(0, 160)}`);
  } catch (e) {
    console.log(`[FAIL] ${g.name}: ${e.message?.slice(0, 80)} (${Date.now() - t0}ms)`); allPass = false;
  }
}
console.log(allPass ? '\n=== ALL 4 GENERATORS PASS THROUGH PUBLIC TUNNEL ===' : '\n=== SOME FAILED ===');
