/* eslint-disable no-console */
// Backfill `supportsDelivery` on storefront_summaries by scanning each shop's
// public website for delivery signals.
//
// Strategy per storefront:
//   1. Read the website from storefront_details (summaries don't carry it).
//   2. Fetch the homepage and strip tags to plain text.
//   3. Score for delivery keywords ("we deliver", "delivery to your door",
//      Dutchie/Jane/Weedmaps delivery markers, "/delivery" nav hints).
//   4. Strong hits → writes supportsDelivery: true (--apply).
//      Weak/ambiguous hits → logged for manual review only.
//      No website or no signals → skipped (stays null = unknown).
//
// The write path mirrors the app-store backfill: `supportsDelivery` on the
// summary doc, which the enhancement layer already merges onto summaries +
// details (the owner profile-tools toggle takes precedence when set).
//
// Usage (from project root):
//   # Dry run — scan everything, print the plan, write nothing:
//   npx tsx backend/scripts/backfill-delivery-signals.ts
//
//   # Apply high-confidence writes:
//   npx tsx backend/scripts/backfill-delivery-signals.ts --apply
//
//   # Optional filters:
//   npx tsx backend/scripts/backfill-delivery-signals.ts --limit 25 --only "rise"

import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'canopy-trove';
const DATABASE_ID = process.env.FIREBASE_DATABASE_ID ?? 'canopytrove';
const SUMMARY_COLLECTION = 'storefront_summaries';
const DETAILS_COLLECTION = 'storefront_details';

// Pacing between outbound website fetches.
const REQUEST_GAP_MS = 700;
// Per-request timeout.
const FETCH_TIMEOUT_MS = 12_000;

type Confidence = 'high' | 'medium';

type PlannedWrite = {
  storefrontId: string;
  displayName: string;
  confidence: Confidence;
  signal: string;
};

// Phrases that strongly imply home delivery (as opposed to pickup only).
const STRONG_SIGNALS = [
  'we deliver',
  'delivery available',
  'free delivery',
  'delivery to your door',
  'door-to-door delivery',
  'home delivery',
  'recreational delivery',
  'order online and get it delivered',
  'same-day delivery',
];

// Platform markers: these order platforms surface "Delivery" alongside pickup.
const PLATFORM_SIGNALS = [
  'dutchie.com/embed/order',
  'iheartjane.com',
  '"delivery"',
  "'delivery'",
  '>delivery<',
  'delivery options',
  'pickup or delivery',
  'pickup & delivery',
  'pickup and delivery',
];

// Weak signals — worth logging for review but not auto-applying.
const WEAK_SIGNALS = [
  'delivery',
  'delivering',
  'marijuana delivery',
  'cannabis delivery',
];

function parseArgs() {
  const args = process.argv.slice(2);
  return {
    apply: args.includes('--apply'),
    includeMedium: args.includes('--include-medium'),
    limit: readNumberArg(args, '--limit'),
    onlyFilter: readStringArg(args, '--only')?.toLowerCase() ?? null,
  };
}

function readNumberArg(args: string[], flag: string): number {
  const index = args.indexOf(flag);
  if (index === -1 || !args[index + 1]) return Number.POSITIVE_INFINITY;
  const value = Number.parseInt(args[index + 1], 10);
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

function readStringArg(args: string[], flag: string): string | null {
  const index = args.indexOf(flag);
  if (index === -1 || !args[index + 1]) return null;
  return args[index + 1];
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Strip scripts/styles/tags and collapse whitespace for keyword scanning. */
function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

async function fetchText(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        // A plain desktop UA avoids some bot walls without looking like a crawler.
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType && !contentType.includes('html')) return null;
    // Cap the body so huge pages don't blow memory.
    const text = await response.text();
    return text.slice(0, 2_000_000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeWebsite(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    // eslint-disable-next-line no-new
    new URL(withScheme);
    return withScheme;
  } catch {
    return null;
  }
}

function scoreDeliverySignals(text: string): { confidence: Confidence; signal: string } | null {
  for (const signal of STRONG_SIGNALS) {
    if (text.includes(signal)) {
      return { confidence: 'high', signal };
    }
  }
  for (const signal of PLATFORM_SIGNALS) {
    if (text.includes(signal.toLowerCase())) {
      return { confidence: 'medium', signal };
    }
  }
  for (const signal of WEAK_SIGNALS) {
    if (text.includes(signal)) {
      return { confidence: 'medium', signal };
    }
  }
  return null;
}

async function main() {
  const { apply, includeMedium, limit, onlyFilter } = parseArgs();

  if (!getApps().length) {
    // ADC (gcloud auth application-default login) resolves credentials.
    initializeApp({ projectId: PROJECT_ID });
  }
  const db = getFirestore(DATABASE_ID);

  console.log('══ Delivery signal backfill ══════════════════════════════');
  console.log(`Target: ${PROJECT_ID} / ${DATABASE_ID} / ${SUMMARY_COLLECTION}`);
  console.log(
    `Mode: ${apply ? (includeMedium ? 'APPLY (high + medium)' : 'APPLY (high only)') : 'DRY RUN'}`,
  );
  if (onlyFilter) console.log(`Name filter: "${onlyFilter}"`);

  const [summarySnapshot, detailSnapshot] = await Promise.all([
    db.collection(SUMMARY_COLLECTION).get(),
    db.collection(DETAILS_COLLECTION).get(),
  ]);

  const websitesByStorefrontId = new Map<string, string>();
  for (const doc of detailSnapshot.docs) {
    const website = doc.data().website;
    if (typeof website === 'string' && website.trim()) {
      websitesByStorefrontId.set(doc.id, website);
    }
  }

  let scanned = 0;
  let skippedNoWebsite = 0;
  let skippedExistingFlag = 0;
  let fetchFailed = 0;
  const highPlan: PlannedWrite[] = [];
  const mediumPlan: PlannedWrite[] = [];
  const noSignal: string[] = [];

  for (const doc of summarySnapshot.docs) {
    if (Number.isFinite(limit) && scanned >= limit) break;

    const data = doc.data() as Record<string, unknown>;
    const displayName = typeof data.displayName === 'string' ? data.displayName : '';
    if (!displayName) continue;
    if (onlyFilter && !displayName.toLowerCase().includes(onlyFilter)) continue;
    if (data.visibilityScope === 'owner_private') continue;

    // Skip docs that already carry a delivery declaration.
    if (typeof data.supportsDelivery === 'boolean') {
      skippedExistingFlag += 1;
      continue;
    }

    const rawWebsite = websitesByStorefrontId.get(doc.id);
    const website = rawWebsite ? normalizeWebsite(rawWebsite) : null;
    if (!website) {
      skippedNoWebsite += 1;
      continue;
    }

    scanned += 1;
    console.log(`\n[${scanned}] ${displayName}`);
    console.log(`  site: ${website}`);

    const html = await fetchText(website);
    if (html === null) {
      fetchFailed += 1;
      console.log('  [skip] homepage fetch failed');
      await sleep(REQUEST_GAP_MS);
      continue;
    }

    // Scan the homepage first; probe /delivery when it's ambiguous.
    const text = htmlToText(html);
    let verdict = scoreDeliverySignals(text);

    if (!verdict || verdict.confidence === 'medium') {
      const deliveryUrl = new URL('/delivery', website).toString();
      const deliveryHtml = await fetchText(deliveryUrl);
      await sleep(REQUEST_GAP_MS / 2);
      if (deliveryHtml) {
        const deliveryVerdict = scoreDeliverySignals(htmlToText(deliveryHtml));
        if (deliveryVerdict && deliveryVerdict.confidence === 'high') {
          verdict = deliveryVerdict;
        } else if (!verdict && deliveryVerdict) {
          verdict = deliveryVerdict;
        }
      }
    }

    await sleep(REQUEST_GAP_MS);

    if (!verdict) {
      noSignal.push(doc.id);
      console.log('  [none] no delivery signals');
      continue;
    }

    const entry: PlannedWrite = {
      storefrontId: doc.id,
      displayName,
      confidence: verdict.confidence,
      signal: verdict.signal,
    };
    (verdict.confidence === 'high' ? highPlan : mediumPlan).push(entry);
    console.log(
      `  [${verdict.confidence.toUpperCase().padEnd(6)}] matched "${entry.signal}"`,
    );
  }

  // ── Report ────────────────────────────────────────────────────────────────
  console.log('\n══ Summary ══════════════════════════════════════════════');
  console.log(`Scanned:              ${scanned}`);
  console.log(`No website on file:   ${skippedNoWebsite}`);
  console.log(`Already flagged:      ${skippedExistingFlag}`);
  console.log(`Fetch failures:       ${fetchFailed}`);
  console.log(`High-confidence hits: ${highPlan.length}`);
  console.log(`Medium (review):      ${mediumPlan.length}`);
  console.log(`No signals:           ${noSignal.length}`);

  if (!apply) {
    console.log('\nDry run — nothing written. Re-run with --apply to write high-confidence hits.');
    return;
  }

  const toApply = includeMedium ? [...highPlan, ...mediumPlan] : highPlan;
  console.log(`\nApplying ${toApply.length} writes...`);
  let written = 0;
  for (const entry of toApply) {
    try {
      await db.collection(SUMMARY_COLLECTION).doc(entry.storefrontId).set(
        { supportsDelivery: true },
        { merge: true },
      );
      written += 1;
    } catch (error) {
      console.warn(`  [warn] write failed for ${entry.storefrontId}: ${String(error)}`);
    }
  }
  console.log(`Done. Wrote supportsDelivery to ${written}/${toApply.length} storefronts.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});