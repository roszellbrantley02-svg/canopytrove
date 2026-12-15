/* eslint-disable no-console */
// Backfill `appStoreUrl` on storefront_summaries by searching Apple's public
// iTunes Search API for each dispensary's own customer app.
//
// Strategy per storefront:
//   1. Query the iTunes Search API (iOS software, US) with the display name.
//   2. Score results: exact normalized-name match wins; partial matches and
//      "dispensary"/"cannabis" keyword signals add confidence; anything whose
//      seller/genre looks like a marketplace (Weedmaps, Dutchie, Leafly,
//      Jane, Eaze, etc.) is rejected.
//   3. High-confidence match  → writes appStoreUrl to Firestore (--apply).
//      Medium confidence      → logged for manual review only.
//      No plausible match     → skipped silently.
//
// The write path mirrors the owner portal: `appStoreUrl` on the summary doc,
// which the enhancement layer already merges onto summaries + details (the
// profile-tools field takes precedence when an owner later sets their own).
//
// Usage (from project root):
//   # Dry run — search everything, print the plan, write nothing:
//   npx tsx backend/scripts/backfill-app-store-urls.ts
//
//   # Apply high-confidence matches only:
//   npx tsx backend/scripts/backfill-app-store-urls.ts --apply
//
//   # Also apply medium-confidence (review first!):
//   npx tsx backend/scripts/backfill-app-store-urls.ts --apply --include-medium
//
//   # Limit / filter:
//   npx tsx backend/scripts/backfill-app-store-urls.ts --limit 50
//   npx tsx backend/scripts/backfill-app-store-urls.ts --only "garnerville"
//
// Prerequisites: Application Default Credentials (gcloud auth application-default login)

import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GCP_PROJECT || 'canopy-trove';
const databaseId = process.env.FIREBASE_DATABASE_ID || 'canopytrove';
if (!getApps().length) {
  initializeApp({ credential: applicationDefault(), projectId });
}
const db = getFirestore(databaseId);

const SUMMARY_COLLECTION = 'storefront_summaries';
const SEARCH_ENDPOINT = 'https://itunes.apple.com/search';
const COUNTRY = 'us';
const ENTITY_SOFTWARE = 'software';
const RESULT_LIMIT = 8; // per storefront query
const REQUEST_GAP_MS = 350; // polite pacing between iTunes calls (~170 req/min cap)
const FETCH_TIMEOUT_MS = 12_000;

// Marketplace / menu platform apps that are NOT the shop's own app. Matched
// against track + seller names (observed in live iTunes results: "Leafly:
// Find Weed Near You | Leafly", "Jane: Find Cannabis Products | Jane
// Technologies, Inc.", etc.).
const MARKETPLACE_APP_NAMES = [
  'weedmaps',
  'dutchie',
  'iheartjane',
  'leafly',
  'eaze',
  'flowhub',
  'range me',
  'simplr',
];

// Words that suggest the app actually belongs to a dispensary/brand rather
// than something generic. A result matching these gets a confidence bump.
const DISPENSARY_SIGNALS = [
  'dispensary',
  'cannabis',
  'recreational',
  'adult-use',
  'weed',
  'marijuana',
];

// The iTunes Search API is relevance-ranked, not name-matched: searching "Rise
// Dispensary" returns Leafly/Weedmaps/Jane first. When the shop's own app is
// missing, generic multi-state dispensary chains fill the results — and their
// names ("Ascend Dispensary", "Ayr Dispensary") can partially overlap with an
// unrelated NY shop name. Reject results that look like big-chain apps unless
// they exactly match the searched shop's core identity.
const CHAIN_APP_NAMES = [
  'trulieve',
  'curaleaf',
  'rise',
  'verano',
  'liberty',
  'zen leaf',
  'muv',
  'jars',
  'cresco',
  'gs dispensary',
  'green thumb',
  'select',
  'azevia',
  'iheartjane',
  'cookies',
  'standard farms',
];

function isChainAppResult(trackName: string, sellerName: string): boolean {
  const norm = `${trackName} ${sellerName}`.toLowerCase();
  return CHAIN_APP_NAMES.some((chain) => norm.includes(chain));
}

type ItunesResult = {
  trackId: number;
  trackName?: string;
  artistName?: string;
  sellerName?: string;
  kind?: string;
  bundleId?: string;
  genres?: string[];
  trackViewUrl?: string;
};

type MatchConfidence = 'high' | 'medium';

type PlannedWrite = {
  storefrontId: string;
  displayName: string;
  confidence: MatchConfidence;
  matchedTrackName: string;
  sellerName: string;
  trackViewUrl: string;
};

// ── Helpers ────────────────────────────────────────────────────────────────

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    // Strip common dispensary suffix noise so "Garnerville 202 Cannabis Co"
    // matches an app titled "Garnerville 202".
    .replace(/\b(inc|llc|co|corp|ltd|dispensary|cannabis co|recreational)\b/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(value: string): Set<string> {
  return new Set(
    normalizeName(value)
      .split(' ')
      .filter((token) => token.length >= 3),
  );
}

async function fetchJson(url: string): Promise<unknown | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (res.status === 403) return null; // rate limited — treat as no result
    if (!res.ok) throw new Error(`iTunes HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ── Matching ───────────────────────────────────────────────────────────────

function scoreResult(storefrontName: string, result: ItunesResult): MatchConfidence | null {
  const trackName = result.trackName ?? '';
  const seller = result.sellerName ?? result.artistName ?? '';

  // Reject marketplace/menu platform apps outright.
  const haystack = `${trackName} ${seller}`.toLowerCase();
  if (MARKETPLACE_APP_NAMES.some((name) => haystack.includes(name))) {
    return null;
  }

  const shopNorm = normalizeName(storefrontName);
  const trackNorm = normalizeName(trackName);
  const sellerNorm = normalizeName(seller);
  if (!shopNorm) return null;

  // Exact normalized title match — the app is literally named after the shop.
  // (A chain that shares the exact name IS the shop's app, so this wins even
  // over the chain guard below.)
  if (trackNorm === shopNorm || sellerNorm === shopNorm) {
    return 'high';
  }

  const shopTokens = tokens(storefrontName);
  const trackTokens = tokens(trackName);
  const shared = Array.from(trackTokens).filter((token) => shopTokens.has(token)).length;
  const coverage = trackTokens.size ? shared / trackTokens.size : 0;

  // Partial overlap only counts when the app is plausibly THIS shop's: not a
  // big-chain result, and every shared token must be meaningful (>=4 chars)
  // so noise words can't carry a match.
  const meaningfulShared = Array.from(trackTokens).filter(
    (token) => shopTokens.has(token) && token.length >= 4,
  ).length;

  if (coverage >= 0.6 && meaningfulShared >= 1 && !isChainAppResult(trackName, seller)) {
    return DISPENSARY_SIGNALS.some((signal) => haystack.includes(signal)) ? 'high' : 'medium';
  }

  // Seller matches the shop and title mentions cannabis-adjacent words.
  if (sellerNorm && sellerNorm === trackNorm) {
    return 'medium';
  }

  return null;
}

function pickBestMatch(storefrontName: string, results: ItunesResult[]) {
  let best: { confidence: MatchConfidence; result: ItunesResult } | null = null;
  for (const result of results) {
    const confidence = scoreResult(storefrontName, result);
    if (!confidence || !result.trackViewUrl) continue;
    // Prefer high over medium; among equals prefer the first (iTunes ranks by relevance).
    if (!best || (best.confidence === 'medium' && confidence === 'high')) {
      best = { confidence, result };
    }
  }
  return best;
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const includeMedium = args.includes('--include-medium');
  const limitArg = args.indexOf('--limit');
  const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;
  const onlyArg = args.indexOf('--only');
  const onlyFilter = onlyArg >= 0 ? args[onlyArg + 1].toLowerCase() : null;

  console.log(`Target: ${projectId} / ${databaseId} / ${SUMMARY_COLLECTION}`);
  console.log(
    `Mode: ${apply ? (includeMedium ? 'APPLY (high + medium)' : 'APPLY (high only)') : 'DRY RUN'}`,
  );
  if (onlyFilter) console.log(`Name filter: "${onlyFilter}"`);

  const snapshot = await db.collection(SUMMARY_COLLECTION).get();
  let scanned = 0;
  let skippedNoAppField = 0;
  const highPlan: PlannedWrite[] = [];
  const mediumPlan: PlannedWrite[] = [];
  const noMatch: string[] = [];

  for (const doc of snapshot.docs) {
    if (!Number.isFinite(limit) || scanned >= limit) break;

    const data = doc.data() as Record<string, unknown>;
    const displayName = typeof data.displayName === 'string' ? data.displayName : '';
    if (!displayName) continue;
    if (onlyFilter && !displayName.toLowerCase().includes(onlyFilter)) continue;

    scanned += 1;

    // Skip docs that already carry a link.
    if (typeof data.appStoreUrl === 'string' && data.appStoreUrl.trim()) {
      skippedNoAppField += 1;
      continue;
    }
    if (data.visibilityScope === 'owner_private') continue;

    const url = `${SEARCH_ENDPOINT}?term=${encodeURIComponent(displayName)}&country=${COUNTRY}&entity=${ENTITY_SOFTWARE}&limit=${RESULT_LIMIT}`;

    let results: ItunesResult[] = [];
    try {
      const payload = (await fetchJson(url)) as { resultCount?: number; results?: ItunesResult[] } | null;
      if (payload?.resultCount) {
        results = (payload.results ?? []).filter(
          (result) => !result.kind || result.kind === 'software',
        );
      }
    } catch (error) {
      console.warn(`  [warn] search failed for "${displayName}": ${String(error)}`);
    }

    await sleep(REQUEST_GAP_MS);

    const best = pickBestMatch(displayName, results);
    if (!best) {
      noMatch.push(doc.id);
      continue;
    }

    const entry: PlannedWrite = {
      storefrontId: doc.id,
      displayName,
      confidence: best.confidence,
      matchedTrackName: best.result.trackName ?? '(unknown)',
      sellerName: best.result.sellerName ?? best.result.artistName ?? '(unknown)',
      trackViewUrl: best.result.trackViewUrl!,
    };
    (best.confidence === 'high' ? highPlan : mediumPlan).push(entry);
    console.log(
      `  [${best.confidence.toUpperCase().padEnd(6)}] ${displayName} → ${entry.matchedTrackName} (${entry.sellerName})`,
    );
  }

  // ── Report ────────────────────────────────────────────────────────────────
  console.log('\n══ Summary ══════════════════════════════════════════════');
  console.log(`Scanned:              ${scanned}`);
  console.log(`Already had a link:   ${skippedNoAppField}`);
  console.log(`High-confidence hits: ${highPlan.length}`);
  console.log(`Medium (review):      ${mediumPlan.length}`);
  console.log(`No plausible match:   ${noMatch.length}`);

  if (mediumPlan.length) {
    console.log('\n══ Medium-confidence matches (manual review) ══════════');
    for (const entry of mediumPlan) {
      console.log(`  ${entry.storefrontId} (${entry.displayName})`);
      console.log(`    app:   ${entry.matchedTrackName}`);
      console.log(`    seller:${entry.sellerName}`);
      console.log(`    url:   ${entry.trackViewUrl}`);
    }
  }

  const toApply = includeMedium ? [...highPlan, ...mediumPlan] : highPlan;

  if (!apply) {
    console.log('\nDry run — nothing written. Re-run with --apply to commit.');
    return;
  }

  console.log(`\nApplying ${toApply.length} writes...`);
  let written = 0;
  for (const entry of toApply) {
    try {
      await db.collection(SUMMARY_COLLECTION).doc(entry.storefrontId).set(
        { appStoreUrl: entry.trackViewUrl },
        { merge: true },
      );
      written += 1;
    } catch (error) {
      console.warn(`  [warn] write failed for ${entry.storefrontId}: ${String(error)}`);
    }
  }
  console.log(`Done. Wrote appStoreUrl to ${written}/${toApply.length} storefronts.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });