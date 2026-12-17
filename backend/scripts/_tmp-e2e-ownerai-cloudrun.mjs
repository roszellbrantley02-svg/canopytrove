// End-to-end owner-AI verification through Cloud Run -> tunnel -> LM Studio.
// Usage: node scripts/_tmp-e2e-ownerai-cloudrun.mjs <idToken>
import { readFileSync } from 'node:fs';

const API = process.env.API_BASE || 'https://canopytrove-api-b74jbdluga-uk.a.run.app';
const tokenArg = process.argv[2];
let token;
if (tokenArg) {
  token = tokenArg;
} else {
  try {
    token = readFileSync(new URL('./_tmp-owner-idtoken.txt', import.meta.url), 'utf8').trim();
  } catch {
    console.log('No token. Usage: node scripts/_tmp-e2e-ownerai-cloudrun.mjs <firebaseIdToken>');
    process.exit(1);
  }
}
const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

async function call(label, method, path, body) {
  const t0 = Date.now();
  try {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: H,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = null; }
    const ms = Date.now() - t0;
    if (!res.ok) {
      console.log(`[${label}] HTTP ${res.status} (${ms}ms): ${text.slice(0, 200)}`);
      return;
    }
    const usedFallback = json?.usedFallback;
    let detail = '';
    if (json?.headline !== undefined) detail = `headline=${json.headline.length}ch summary=${json.summary?.length ?? '-'}ch`;
    else if (json?.title !== undefined) detail = `title="${json.title.slice(0, 40)}" desc=${json.description?.length ?? '-'}ch`;
    else if (json?.text !== undefined) detail = `reply=${json.text.length}ch tone="${json.tone}"`;
    else if (json?.cardSummary !== undefined) detail = `summary=${json.cardSummary.length}ch badges=${json.featuredBadges?.length ?? '-'}`;
    console.log(`[${label}] ${usedFallback ? 'FALLBACK' : 'AI'} (${ms}ms, limit-hdr=${res.headers.get('x-ownerai-daily-remaining')}) — ${detail || JSON.stringify(json).slice(0, 120)}`);
  } catch (e) {
    console.log(`[${label}] ERR: ${e.message}`);
  }
}

// A real review id from the workspace for the reply-draft route.
const wsRes = await fetch(`${API}/owner-portal/workspace`, { headers: H });
let reviewId = null;
if (wsRes.ok) {
  const ws = await wsRes.json();
  reviewId = ws.recentReviews?.[0]?.id ?? ws.reviews?.[0]?.id ?? null;
  console.log(`workspace OK — ${ws.recentReviews?.length ?? 0} reviews, first id=${reviewId}`);
} else {
  console.log('workspace fetch failed:', wsRes.status, (await wsRes.text()).slice(0, 200));
}

await call('action-plan', 'GET', '/owner-portal/ai/action-plan');
await call('promotion-draft', 'POST', '/owner-portal/ai/promotion-draft', { currentGoal: 'Fill slow Tuesday mornings' });
if (reviewId) await call('review-reply', 'POST', `/owner-portal/ai/reviews/${encodeURIComponent(reviewId)}/reply-draft`, {});
else console.log('[review-reply] SKIP — no review id');
await call('profile-suggestion', 'POST', '/owner-portal/ai/profile-suggestion', {});