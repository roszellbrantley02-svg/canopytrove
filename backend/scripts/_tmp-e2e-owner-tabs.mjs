// Owners-tab end-to-end sweep against Cloud Run with the owner ID token.
// Mirrors what each portal screen does: read + write round-trips, cleaned up
// after itself (promotion deleted, profile-tools restored to prior values).
import { readFileSync } from 'node:fs';

const API = process.env.API_BASE || 'https://canopytrove-api-b74jbdluga-uk.a.run.app';
const token = readFileSync(new URL('./_tmp-owner-idtoken.txt', import.meta.url), 'utf8').trim();

async function call(method, path, body) {
  const t0 = Date.now();
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, ms: Date.now() - t0, json };
}

function report(label, r, detailFn) {
  const ok = r.status >= 200 && r.status < 300;
  console.log(`[${ok ? 'OK' : 'FAIL'}] ${label} — HTTP ${r.status}, ${r.ms}ms${typeof detailFn === 'function' ? ` — ${detailFn(r.json)}` : ''}`);
  if (!ok) console.log('   body:', JSON.stringify(r.json).slice(0, 300));
  return ok;
}

const results = [];
const note = (name, pass, detail) => { results.push({ name, pass, detail }); };

// ---------- Home tab ----------
console.log('=== HOME ===');
{
  const wsRes = await call('GET', '/owner-portal/workspace');
  report('workspace GET', wsRes);
  note('Home / workspace load', wsRes.status === 200, `${wsRes.ms}ms`);
  const ws = wsRes.json || {};
  console.log(`   storefront: ${JSON.stringify(ws.storefrontSummary?.name ?? null)}`);
  console.log(`   metrics keys: ${Object.keys(ws.metrics || {}).length}, reviews: ${ws.recentReviews?.length ?? '?'}, promotions: ${ws.promotions?.length ?? 0}`);

  const brands = await call('GET', '/owner-portal/brands');
  report('brands GET', brands);
  note('Home / brands roster load', brands.status === 200, JSON.stringify(brands.json)?.slice(0, 120));

  const activity = await call('GET', '/owner-portal/brand-activity?sinceDays=30&limit=5');
  report('brand-activity GET', activity);
  note('Home / brand-activity load', activity.status === 200);

  const payments = await call('GET', '/owner-portal/payment-methods');
  report('payment-methods GET', paymentMethods(payments));
  function paymentMethods(r) { return r; }
  note('Home / payment-methods load', payments.status === 200, JSON.stringify(payments.json)?.slice(0, 120));

  const compliance = await call('GET', '/owner-portal/license-compliance');
  report('license-compliance GET', compliance);
  note('Home / license-compliance load', compliance.status === 200);

  // AI generators (the Home tab's action plan button). Response is the flat
  // OwnerAiActionPlan object — usedFallback sits at top level.
  const plan = await call('GET', '/owner-portal/ai/action-plan');
  report('AI action-plan GET', plan, (j) => j ? `usedFallback=${j.usedFallback} headline="${(j.headline || '').slice(0, 50)}"` : '');
  note('Home / AI action-plan', plan.status === 200 && !!plan.json?.headline);

  // ---------- ProfileTools tab ----------
  console.log('\n=== PROFILE TOOLS ===');
  const prior = ws.profileTools || {};
  const toolsRes = await call('PUT', '/owner-portal/profile-tools', {
    cardSummary: 'Sweep-test summary — licensed dispensary on Main St, Wolcott.',
    verifiedBadgeLabel: 'Verified Dispensary',
    featuredBadges: ['ID Verified Entry', 'Locally Owned'],
    supportsDelivery: false,
  });
  report('profile-tools PUT (write)', toolsRes);
  note('ProfileTools / write', toolsRes.status === 200 && !toolsRes.json?.queued, toolsRes.json?.queued ? 'QUEUED (cooldown)' : undefined);

  const wsAfter = await call('GET', '/owner-portal/workspace');
  const after = wsAfter.json?.profileTools || {};
  const echoed = after.cardSummary === 'Sweep-test summary — licensed dispensary on Main St, Wolcott.';
  report('workspace GET (verify write)', { ...wsAfter, status: echoed ? 200 : wsAfter.status }, `cardSummary echo: ${echoed}`);
  note('ProfileTools / read-back', echoed);

  // AI profile suggestion against the live workspace.
  const prof = await call('POST', '/owner-portal/ai/profile-suggestion', {});
  report('AI profile-suggestion POST', prof, (j) => j ? `usedFallback=${j.usedFallback} summary=${(j.cardSummary || '').length}ch` : '');
  note('ProfileTools / AI suggestion', prof.status === 200 && !!prof.json?.cardSummary);

  // Restore prior profile tools.
  const restore = await call('PUT', '/owner-portal/profile-tools', {
    menuUrl: prior.menuUrl ?? null,
    appStoreUrl: prior.appStoreUrl ?? null,
    supportsDelivery: typeof prior.supportsDelivery === 'boolean' ? prior.supportsDelivery : false,
    cardPhotoUrl: prior.cardPhotoUrl ?? null,
    verifiedBadgeLabel: prior.verifiedBadgeLabel ?? null,
    featuredBadges: Array.isArray(prior.featuredBadges) ? prior.featuredBadges : [],
    cardSummary: prior.cardSummary ?? null,
  });
  report('profile-tools PUT (restore)', restore);
  note('ProfileTools / restore', restore.status === 200 && !restore.json?.queued);

  // ---------- ReviewInbox tab ----------
  console.log('\n=== REVIEW INBOX ===');
  const reviewId = ws.recentReviews?.[0]?.id;
  if (reviewId) {
    const draft = await call('POST', `/owner-portal/ai/reviews/${reviewId}/reply-draft`, {});
    report('AI reply-draft POST', draft, (j) => j ? `usedFallback=${j.usedFallback} tone=${j.tone}` : '');
    note('ReviewInbox / AI reply draft', draft.status === 200 && !!draft.json?.text);

    const replyText = `Sweep-test reply for ${reviewId.slice(-8)} — thank you for the feedback, we're on it.`;
    const posted = await call('POST', `/owner-portal/reviews/${reviewId}/reply`, { text: replyText });
    report('review reply POST (post)', posted);
    note('ReviewInbox / post reply', posted.status === 200, JSON.stringify(posted.json)?.slice(0, 140));

    const wsReply = await call('GET', '/owner-portal/workspace');
    const replied = JSON.stringify(wsReply.json?.recentReviews ?? []).includes(replyText);
    report('workspace GET (verify reply)', { ...wsReply, status: replied ? 200 : wsReply.status }, `reply visible in workspace: ${replied}`);
    note('ReviewInbox / read-back', replied);

    // AI promotion draft for the Promotions tab.
    console.log('\n=== PROMOTIONS ===');
    const promoDraft = await call('POST', '/owner-portal/ai/promotion-draft', { goal: 'Fill slow Tuesday mornings' });
    report('AI promotion-draft POST', promoDraft, (j) => j ? `usedFallback=${j.usedFallback} title="${(j.title || '').slice(0, 45)}"` : '');
    note('Promotions / AI draft', promoDraft.status === 200 && !!promoDraft.json?.title);

    const d = promoDraft.json;
    if (d) {
      const now = new Date();
      const iso = (offsetMs) => new Date(now.getTime() + offsetMs).toISOString();
      const created = await call('POST', '/owner-portal/promotions', {
        title: d.title.slice(0, 80),
        description: d.description.slice(0, 180),
        badges: (d.badges || []).slice(0, 5).map((b) => String(b).slice(0, 36)),
        startsAt: iso(-3_600_000),
        endsAt: iso(7 * 86_400_000),
        audiences: ['all_followers'],
        alertFollowersOnStart: false,
        cardTone: d.cardTone || 'standard',
        placementSurfaces: (d.placementSurfaces || ['nearby']).slice(0, 3),
        placementScope: d.placementScope || 'storefront_area',
      });
      report('promotion POST (create)', created);
      note('Promotions / create', created.status === 200, JSON.stringify(created.json)?.slice(0, 140));

      const promoId = created.json?.id;
      if (promoId) {
        const updated = await call('PUT', `/owner-portal/promotions/${promoId}`, {
          title: `${d.title.slice(0, 76)} (upd)`,
          description: d.description.slice(0, 180),
          badges: [],
          startsAt: iso(-3_600_000),
          endsAt: iso(14 * 86_400_000),
          audiences: ['all_followers'],
          alertFollowersOnStart: false,
          cardTone: 'standard',
          placementSurfaces: ['nearby', 'browse'],
          placementScope: 'storefront_area',
        });
        report('promotion PUT (update)', updated);
        note('Promotions / update', updated.status === 200);

        const wsPromo = await call('GET', '/owner-portal/workspace');
        const listed = (wsPromo.json?.promotions || []).some((p) => p.id === promoId);
        report('workspace GET (verify promotion)', { ...wsPromo, status: listed ? 200 : wsPromo.status }, `listed in workspace: ${listed}`);
        note('Promotions / read-back', listed);

        const removed = await call('DELETE', `/owner-portal/promotions/${promoId}`, {});
        report('promotion DELETE (cleanup)', removed);
        note('Promotions / delete cleanup', removed.status === 200);
      } else {
        note('Promotions / update+delete cleanup', false, 'no promotion id returned');
      }
    }
  } else {
    console.log('   no reviews in workspace — ReviewInbox + Promotions skipped');
  }
}

console.log('\n=== SUMMARY ===');
let pass = 0;
for (const r of results) {
  if (r.pass) pass += 1;
  console.log(`${r.pass ? '✅' : '❌'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
}
console.log(`\n${pass}/${results.length} checks passed.`);