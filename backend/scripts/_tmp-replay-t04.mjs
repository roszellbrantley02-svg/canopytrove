// Replay the exact Cloud Run owner-AI requests against LM Studio directly,
// dumping raw model output + finish_reason for any that fail validation.
const BASE = 'http://localhost:1234/v1/chat/completions';
const API = process.env.API_BASE || 'https://canopytrove-api-b74jbdluga-uk.a.run.app';

import { readFileSync } from 'node:fs';
const token = readFileSync(new URL('./_tmp-owner-idtoken.txt', import.meta.url), 'utf8').trim();
const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

// Grab the real workspace the service would use.
const wsRes = await fetch(`${API}/owner-portal/workspace`, { headers: H });
const ws = await wsRes.json();
const reviewId = ws.recentReviews?.[0]?.id;
console.log('workspace fetched — reviews:', ws.recentReviews?.length);

function thinkStrip(c) {
  return c.replace(/<\|?\s*\/?\s*(?:think|thinking)\s*\|?>[\s\S]*?(?:<\|?\s*\/\s*(?:think|thinking)\s*\|?>|$)/gi, ' ');
}
function extractJson(text) {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0, inString = false, escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escaped) { escaped = false; continue; }
    if (inString && ch === '\\') { escaped = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return text.slice(start, i + 1); }
  }
  return null;
}

const cases = [
  { name: 'promotion-draft',
    system: 'You are the Canopy Trove campaign assistant. Return a promotion draft that is concise, premium, local, and plausible for a legal cannabis storefront. Never promise things not in context.',
    user: JSON.stringify({ storefront: ws.storefrontSummary, metrics: ws.metrics, patternFlags: ws.patternFlags, currentGoal: 'Fill slow Tuesday mornings', preferredTone: null, existingPromotions: (ws.promotions || []).slice(0, 4) }),
    schema: { name: 'owner_ai_promotion_draft', schema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, badges: { type: 'array', items: { type: 'string' } }, audiences: { type: 'array', items: { type: 'string', enum: ['all_followers','frequent_visitors','new_customers'] } }, cardTone: { type: 'string', enum: ['standard','owner_featured','hot_deal'] }, placementSurfaces: { type: 'array', items: { type: 'string', enum: ['nearby','browse','hot_deals'] } }, placementScope: { type: 'string', enum: ['storefront_area','statewide'] }, reasoning: { type: 'string' } }, required: ['title','description','badges','audiences','cardTone','placementSurfaces','placementScope','reasoning'], additionalProperties: false } },
    validate: (p) => p.title.length <= 80 && p.description.length <= 220 && Array.isArray(p.badges) && p.audiences?.length && ['standard','owner_featured','hot_deal'].includes(p.cardTone) && ['storefront_area','statewide'].includes(p.placementScope) && p.reasoning.length <= 220,
  },
  { name: 'profile-suggestion',
    system: 'You improve premium storefront copy inside the Canopy Trove owner portal. Keep outputs short, credible, and polished.',
    user: JSON.stringify({ storefront: ws.storefrontSummary, metrics: ws.metrics, profileTools: ws.profileTools, preferredFocus: null }),
    schema: { name: 'owner_ai_profile_suggestion', schema: { type: 'object', properties: { cardSummary: { type: 'string' }, verifiedBadgeLabel: { type: ['string','null'] }, featuredBadges: { type: 'array', items: { type: 'string' } }, reasoning: { type: 'string' } }, required: ['cardSummary','verifiedBadgeLabel','featuredBadges','reasoning'], additionalProperties: false } },
    validate: (p) => p.cardSummary.length <= 240 && Array.isArray(p.featuredBadges) && p.reasoning.length <= 220,
  },
];

// Mirror of the service's trim rules (post-1d7ed33): sentence/clause end in
// window -> cut; comma past half cap -> cut at comma; else space+ellipsis for
// allowMidWordEllipsis fields. Returns trimmed value or null (reject).
function trimLike(text, maxLength, opts = {}) {
  if (text.length <= maxLength) return text;
  const window = text.slice(0, maxLength + 1);
  const sentenceEnds = [...window.matchAll(/[.!?,](?=\s|$)/g)].map((m) => m.index + 1);
  if (sentenceEnds.length) return text.slice(0, Math.max(...sentenceEnds)).trim();
  const lastComma = window.lastIndexOf(',');
  if (lastComma > maxLength * 0.5) return text.slice(0, lastComma).trim();
  if (opts.ellipsis) {
    const cut = window.lastIndexOf(' ');
    if (cut > 0) return `${text.slice(0, cut).trimEnd()}…`;
    return `${window.slice(0, maxLength - 1).trimEnd()}…`;
  }
  return null;
}

// Service-equivalent promotion validation: trim desc/reasoning, then re-check.
function validatePromotion(p) {
  if (!p || typeof p.title !== 'string' || !p.title.trim()) return 'title missing';
  const title = trimLike(p.title.trim(), 80);
  if (title === null) return `title ${p.title.length}ch untrimmable`;
  const description = trimLike(p.description?.trim() ?? '', 220);
  if (!description) return `desc ${p.description?.length ?? 0}ch untrimmable`;
  if (!Array.isArray(p.badges)) return 'badges not array';
  if (!p.audiences?.length) return 'audiences empty';
  if (!['standard', 'owner_featured', 'hot_deal'].includes(p.cardTone)) return `cardTone ${p.cardTone}`;
  const surfaces = (p.placementSurfaces || []).filter((s) => ['nearby', 'browse', 'hot_deals'].includes(s));
  if (!surfaces.length) return 'no valid placement surfaces';
  if (!['storefront_area', 'statewide'].includes(p.placementScope)) return `scope ${p.placementScope}`;
  const reasoning = trimLike((p.reasoning || '').trim(), 220, { ellipsis: true });
  if (reasoning === null) return `reasoning ${p.reasoning?.length ?? 0}ch untrimmable`;
  return true;
}

// Service-equivalent profile validation: cardSummary clean-trim @240, badges
// array, reasoning ellipsis-trim @220.
function validateProfile(p) {
  if (!p || typeof p.cardSummary !== 'string' || !p.cardSummary.trim()) return 'cardSummary missing';
  const summary = trimLike(p.cardSummary.trim(), 240);
  if (summary === null) return `cardSummary ${p.cardSummary.length}ch untrimmable`;
  if (!Array.isArray(p.featuredBadges)) return 'featuredBadges not array';
  const reasoning = trimLike((p.reasoning || '').trim(), 220, { ellipsis: true });
  if (reasoning === null) return `reasoning ${p.reasoning?.length ?? 0}ch untrimmable`;
  return true;
}

for (const c of cases) {
  const t0 = Date.now();
  const res = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    model: 'qwen4-35b-a3b-uncensored', temperature: 0.4, max_tokens: 800, reasoning_effort: 'none',
    response_format: { type: 'json_schema', json_schema: { ...c.schema, strict: true } },
    messages: [ { role: 'system', content: c.system + '\nReturn valid JSON only.' }, { role: 'user', content: c.user } ],
  })});
  const j = await res.json();
  const ch = j.choices?.[0];
  const raw = String(ch?.message?.content ?? '');
  let parsed = null;
  try { parsed = JSON.parse(raw.trim()); } catch {}
  if (!parsed) { const s = thinkStrip(raw).trim(); try { parsed = JSON.parse(s); } catch {} }
  if (!parsed) { const cand = extractJson(thinkStrip(raw)); if (cand) { try { parsed = JSON.parse(cand); } catch {} } }
  const validator = c.name === 'promotion-draft' ? validatePromotion : c.name === 'profile-suggestion' ? validateProfile : c.validate;
  let ok = false; try { ok = !!(parsed && validator(parsed)); } catch (e) { ok = 'validate-threw: ' + e.message; }
  console.log(`\n[${ok === true ? 'PASS' : 'FAIL'}] ${c.name} (${Date.now()-t0}ms, tok=${j.usage?.completion_tokens}, finish=${ch?.finish_reason})`);
  if (parsed) {
    for (const k of Object.keys(parsed)) {
      const v = parsed[k];
      console.log(`   ${k}: ${typeof v === 'string' ? `${v.length}ch "${v.slice(0,70)}"` : JSON.stringify(v)?.slice(0,90)}`);
    }
    if (ok !== true) console.log('   VALIDATE:', ok);
  } else {
    console.log(`   NO PARSE. raw head: ${JSON.stringify(raw.slice(0, 200))}`);
    console.log(`   raw tail: ${JSON.stringify(raw.slice(-150))}`);
  }
}