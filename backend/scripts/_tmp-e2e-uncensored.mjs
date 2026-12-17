// Audit qwen4-35b-a3b-uncensored against real validator rules, with think-block stripping.
const BASE = 'http://localhost:1234/v1/chat/completions';
const MODEL = process.argv[2] || 'qwen4-35b-a3b-uncensored';
const MAXTOK = parseInt(process.argv[3] || '1200', 10);

// LM Studio's harmony parser may leave the think block inside content for this
// model. Extract JSON robustly: direct parse -> after last close marker -> brace scan.
function extractJson(c) {
  const t = c.trim();
  if (t.startsWith('{')) { try { return JSON.parse(t); } catch {} }
  for (const m of ['\u{1F9E0}', '</think>', '</channel>']) {
    const i = c.lastIndexOf(m);
    if (i >= 0) {
      const rest = c.slice(i + m.length);
      const b = rest.indexOf('{');
      if (b >= 0) { try { return JSON.parse(rest.slice(b)); } catch {} }
    }
  }
  const b = t.indexOf('{');
  if (b >= 0) {
    let d = 0;
    for (let i = b; i < t.length; i++) {
      if (t[i] === '{') d++;
      else if (t[i] === '}') { d--; if (d === 0) { try { return JSON.parse(t.slice(b, i + 1)); } catch {} break; } }
    }
  }
  return null;
}

const cases = [
  { name: 'action-plan', maxTokens: MAXTOK,
    system: 'You are the Canopy Trove owner operator assistant. Produce concise, tactical weekly guidance for a dispensary owner. Keep it premium, calm, and practical.',
    user: JSON.stringify({ storefront: { displayName: 'Trove Wellness dispensary', city: 'Albany, NY' }, metrics: { followerCount: 42, avgRating: 4.3 }, recentReviews: [{ authorName: 'Marcus T.', rating: 2, text: 'Weed was great but waited 25 minutes.' }] }),
    schema: { name: 'owner_ai_action_plan', schema: { type: 'object', properties: { headline: { type: 'string' }, summary: { type: 'string' }, priorities: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' }, tone: { type: 'string', enum: ['info','warning','success'] } }, required: ['title','body','tone'], additionalProperties: false } } }, required: ['headline','summary','priorities'], additionalProperties: false } },
    validate: (p) => typeof p?.headline === 'string' && p.headline.length <= 120 && typeof p.summary === 'string' && p.summary.length <= 260 && Array.isArray(p.priorities) && p.priorities.every(x => x.title.length <= 80 && x.body.length <= 180),
    fields: (p) => `headline=${p.headline.length} summary=${p.summary.length} prioBody=${Math.max(...p.priorities.map(x=>x.body.length))}` },
  { name: 'promotion-draft', maxTokens: MAXTOK,
    system: 'You are the Canopy Trove campaign assistant. Return a promotion draft that is concise, premium, local, and plausible for a legal cannabis storefront.',
    user: JSON.stringify({ storefront: { displayName: 'Trove Wellness' }, metrics: { followerCount: 42 }, currentGoal: 'Fill slow Tuesday mornings', existingPromotions: [{ title: 'Weekend rosin feature', status: 'active' }] }),
    schema: { name: 'owner_ai_promotion_draft', schema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, badges: { type: 'array', items: { type: 'string' } }, audiences: { type: 'array', items: { type: 'string' } }, cardTone: { type: 'string', enum: ['standard','owner_featured','hot_deal'] }, placementSurfaces: { type: 'array', items: { type: 'string' } }, placementScope: { type: 'string', enum: ['storefront_area','statewide'] }, reasoning: { type: 'string' } }, required: ['title','description','badges','audiences','cardTone','placementSurfaces','placementScope','reasoning'], additionalProperties: false } },
    validate: (p) => p.title.length <= 80 && p.description.length <= 220 && Array.isArray(p.badges) && p.reasoning.length <= 220,
    fields: (p) => `title=${p.title.length} desc=${p.description.length} reasoning=${p.reasoning.length}` },
  { name: 'review-reply', maxTokens: MAXTOK,
    system: 'You draft owner replies for Canopy Trove. Sound calm, accountable, premium, and human.',
    user: JSON.stringify({ storefront: { displayName: 'Trove Wellness' }, review: { authorName: 'Marcus T.', rating: 2, text: 'Weed was great but waited 25 minutes at the counter.' } }),
    schema: { name: 'owner_ai_review_reply', schema: { type: 'object', properties: { text: { type: 'string' }, tone: { type: 'string' }, reasoning: { type: 'string' } }, required: ['text','tone','reasoning'], additionalProperties: false } },
    validate: (p) => p.text.length <= 220 && p.tone.length <= 40 && p.reasoning.length <= 220,
    fields: (p) => `text=${p.text.length} tone=${p.tone.length} reasoning=${p.reasoning.length}` },
  { name: 'profile-suggestion', maxTokens: MAXTOK,
    system: 'You suggest owner profile improvements for Canopy Trove storefronts.',
    user: JSON.stringify({ storefront: { displayName: 'Trove Wellness' }, metrics: { avgRating: 4.3 }, profileTools: { cardSummary: null, menuUrl: 'https://x.example/menu', verifiedBadgeLabel: null } }),
    schema: { name: 'owner_ai_profile_suggestion', schema: { type: 'object', properties: { cardSummary: { type: 'string' }, featuredBadges: { type: 'array', items: { type: 'string' } }, reasoning: { type: 'string' } }, required: ['cardSummary','featuredBadges','reasoning'], additionalProperties: false } },
    validate: (p) => p.cardSummary.length <= 240 && Array.isArray(p.featuredBadges) && p.reasoning.length <= 220,
    fields: (p) => `summary=${p.cardSummary.length} reasoning=${p.reasoning.length}` },
];

for (const c of cases) {
  const t0 = Date.now();
  try {
    const res = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      model: MODEL, temperature: 0.7, max_tokens: c.maxTokens,
      ...(process.env.NO_THINK ? { reasoning_effort: process.env.NO_THINK } : {}),
      response_format: { type: 'json_schema', json_schema: { ...c.schema, strict: true } },
      messages: [ { role: 'system', content: c.system + '\nReturn valid JSON only.' }, { role: 'user', content: c.user } ],
    })});
    const j = await res.json();
    const ch = j.choices?.[0];
    const raw = String(ch?.message?.content ?? '');
    const parsed = extractJson(raw);
    let ok = false;
    try { ok = !!(parsed && c.validate(parsed)); } catch {}
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${c.name} (${Date.now()-t0}ms, tok=${j.usage?.completion_tokens}, finish=${ch?.finish_reason})` + (parsed ? ` — ${c.fields(parsed)}` : ` — NO JSON PARSED (raw starts: ${JSON.stringify(raw.slice(0, 120))})`));
  } catch (e) { console.log(`[ERR] ${c.name}: ${e.message}`); }
}