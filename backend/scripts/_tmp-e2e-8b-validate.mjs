// Full 4-generator audit vs REAL validator rules, N repeats per generator.
const BASE = 'http://localhost:1234/v1/chat/completions';
const MODEL = process.argv[2] || '_tmp-qwen3-8b';
const ROUNDS = parseInt(process.argv[3] || '3', 10);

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

const str = { type: 'string' };
// mirrors the service's validators exactly (bounds from ownerPortalAiService.ts)
const boundedStr = (v, max) => typeof v === 'string' && v.trim() && v.trim().length <= max;
const enumVal = (v, set) => typeof v === 'string' && set.includes(v.trim());
const strArr = (v, { maxItems, maxItemLength } = {}) => {
  if (!Array.isArray(v)) return null;
  const norm = v.map((e) => (maxItemLength ? boundedStr(e, maxItemLength) : typeof e === 'string' && e.trim() ? e.trim() : null)).filter(Boolean);
  return maxItems ? norm.slice(0, maxItems) : norm;
};

const validators = {
  'action-plan': (p) => {
    if (!boundedStr(p?.headline, 120) || !boundedStr(p?.summary, 260)) return null;
    const prios = Array.isArray(p.priorities) ? p.priorities.map((x) => boundedStr(x.title, 80) && boundedStr(x.body, 180) && enumVal(x.tone, ['info', 'warning', 'success']) ? x : null).filter(Boolean) : [];
    return prios.length ? prios : null;
  },
  'promotion-draft': (p) => {
    if (!boundedStr(p?.title, 80) || !boundedStr(p?.description, 220)) return null;
    const badges = strArr(p.badges, { maxItems: 5, maxItemLength: 32 });
    const auds = strArr(p.audiences);
    if (badges === null || !auds?.length) return null;
    if (!enumVal(p.cardTone, ['standard', 'owner_featured', 'hot_deal'])) return null;
    const surfRaw = strArr(p.placementSurfaces, { maxItems: 3 });
    const surf = surfRaw ? surfRaw.filter((s) => ['nearby', 'browse', 'hot_deals'].includes(s)) : [];
    if (!surf.length || !enumVal(p.placementScope, ['storefront_area', 'statewide']) || !boundedStr(p.reasoning, 220)) return null;
    return p;
  },
  'review-reply': (p) => boundedStr(p?.text, 220) && boundedStr(p?.tone, 40) && boundedStr(p.reasoning, 220) ? p : null,
  'profile-suggestion': (p) => {
    if (!boundedStr(p?.cardSummary, 240)) return null;
    const badges = strArr(p.featuredBadges, { maxItems: 5, maxItemLength: 32 });
    return badges !== null && boundedStr(p.reasoning, 220) ? p : null;
  },
};

const cases = [
  {
    name: 'action-plan',
    system: 'You are the Canopy Trove owner operator assistant. Produce concise, tactical weekly guidance for a dispensary owner. Keep it premium, calm, and practical.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, recentReviews: workspace.recentReviews.slice(0, 4), promotions: workspace.promotions.slice(0, 4), profileTools: workspace.profileTools }),
    schema: { type: 'object', properties: { headline: str, summary: str, priorities: { type: 'array', items: { type: 'object', properties: { title: str, body: str, tone: { type: 'string', enum: ['info', 'warning', 'success'] } }, required: ['title', 'body', 'tone'], additionalProperties: false } } }, required: ['headline', 'summary', 'priorities'], additionalProperties: false },
  },
  {
    name: 'promotion-draft',
    system: 'You are the Canopy Trove campaign assistant. Return a promotion draft that is concise, premium, local, and plausible for a legal cannabis storefront. Never promise things not in context.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, patternFlags: workspace.patternFlags, currentGoal: 'Fill slow Tuesday mornings', preferredTone: null, existingPromotions: workspace.promotions.slice(0, 4) }),
    schema: { type: 'object', properties: { title: str, description: str, badges: { type: 'array', items: str }, audiences: { type: 'array', items: { type: 'string', enum: ['all_followers', 'frequent_visitors', 'new_customers'] } }, cardTone: { type: 'string', enum: ['standard', 'owner_featured', 'hot_deal'] }, placementSurfaces: { type: 'array', items: { type: 'string', enum: ['nearby', 'browse', 'hot_deals'] } }, placementScope: { type: 'string', enum: ['storefront_area', 'statewide'] }, reasoning: str }, required: ['title', 'description', 'badges', 'audiences', 'cardTone', 'placementSurfaces', 'placementScope', 'reasoning'], additionalProperties: false },
  },
  {
    name: 'review-reply',
    system: 'You draft owner replies for Canopy Trove. Sound calm, accountable, premium, and human. Keep replies under 90 words.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, review: workspace.recentReviews[0], preferredTone: null }),
    schema: { type: 'object', properties: { text: str, tone: { type: 'string', enum: ['apologetic', 'proudly-accountable', 'make-it-right'] }, reasoning: str }, required: ['text', 'tone', 'reasoning'], additionalProperties: false },
  },
  {
    name: 'profile-suggestion',
    system: 'You improve premium storefront copy inside the Canopy Trove owner portal. Keep outputs short, credible, and polished.',
    user: JSON.stringify({ storefront: workspace.storefrontSummary, metrics: workspace.metrics, profileTools: workspace.profileTools, preferredFocus: 'card summary' }),
    schema: { type: 'object', properties: { cardSummary: str, verifiedBadgeLabel: { type: ['string', 'null'] }, featuredBadges: { type: 'array', items: str }, reasoning: str }, required: ['cardSummary', 'verifiedBadgeLabel', 'featuredBadges', 'reasoning'], additionalProperties: false },
  },
];

const tally = {}; for (const c of cases) tally[c.name] = { pass: 0, fail: 0, msTotal: 0, reasons: [] };

for (let round = 1; round <= ROUNDS; round++) {
  console.log(`\n--- round ${round}/${ROUNDS} ---`);
  for (const c of cases) {
    const body = JSON.stringify({
      model: MODEL, temperature: 0.7, max_tokens: 350, user: 'e2e-validate',
      response_format: { type: 'json_schema', json_schema: { name: `owner_ai_${c.name}`, schema: c.schema, strict: true } },
      messages: [{ role: 'system', content: `${c.system}\nReturn valid JSON only.` }, { role: 'user', content: c.user }],
    });
    const t0 = Date.now();
    try {
      const r = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(60000) });
      const payload = await r.json();
      const ms = Date.now() - t0;
      const msg = payload.choices?.[0]?.message;
      const finish = payload.choices?.[0]?.finish_reason;
      let parsed = null; try { parsed = JSON.parse(msg.content); } catch {}
      const ok = parsed && validators[c.name](parsed) !== null;
      tally[c.name].msTotal += ms;
      if (ok) { tally[c.name].pass++; console.log(`  [PASS] ${c.name} (${ms}ms)`); }
      else {
        tally[c.name].fail++;
        let why = 'unparseable';
        if (parsed) {
          const fails = [];
          for (const [k, maxv] of Object.entries({ headline: 120, summary: 260 })) if (k in parsed && typeof parsed[k] === 'string' && parsed[k].length > maxv) fails.push(`${k}:${parsed[k].length}>${maxv}`);
          for (const p of Array.isArray(parsed.priorities) ? parsed.priorities : []) { if (p.body?.length > 180) fails.push(`prioBody:${p.body.length}>180`); }
          for (const [k, maxv] of Object.entries({ title: 80, description: 220, reasoning: 220, text: 220, cardSummary: 240 })) if (k in parsed && typeof parsed[k] === 'string' && parsed[k].length > maxv) fails.push(`${k}:${parsed[k].length}>${maxv}`);
          why = fails.length ? fails.join(' ') : `finish=${finish} shape?`;
        } else { why = finish === 'length' ? 'truncated (finish=length)' : 'json parse error'; }
        tally[c.name].reasons.push(why);
        console.log(`  [FAIL] ${c.name} (${ms}ms, tok=${payload.usage?.completion_tokens}, finish=${finish}) — ${why}`);
      }
    } catch (e) {
      tally[c.name].fail++; tally[c.name].reasons.push(e.message.slice(0, 50));
      console.log(`  [FAIL] ${c.name} — ${e.message?.slice(0, 60)}`);
    }
  }
}

console.log(`\n===== SUMMARY (${MODEL}, ${ROUNDS} rounds) =====`);
for (const c of cases) {
  const t = tally[c.name];
  console.log(`${c.name}: ${t.pass}/${t.pass + t.fail} pass, avg ${(t.msTotal / ROUNDS / 1000).toFixed(1)}s${t.reasons.length ? ' | fails: ' + t.reasons.join('; ') : ''}`);
}