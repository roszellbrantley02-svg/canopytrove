/* eslint-disable no-console */
// One-off: re-scan every storefront's menuUrl homepage (+ /delivery probe) for
// delivery signals and write supportsDelivery: true on strong/platform hits.
//
// Why this exists: the original backfill read websites from storefront_details
// only, applied just high-confidence phrases, and never revisited nulls — it
// flagged 8/645 stores. A manual scan of menuUrl homepages finds ~260 real
// delivery shops. This script applies that plan in one pass.
//
// Usage (from project root):
//   npx tsx backend/scripts/_tmp-delivery-apply.ts          # scan + apply
//   npx tsx backend/scripts/_tmp-delivery-apply.ts --dry    # scan only

import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'canopy-trove';
const DATABASE_ID = process.env.FIREBASE_DATABASE_ID ?? 'canopytrove';
const SUMMARY_COLLECTION = 'storefront_summaries';
const CONCURRENCY = 8;
const FETCH_TIMEOUT_MS = 12_000;

if (!getApps().length) {
  // ADC (gcloud auth application-default login) resolves credentials.
  initializeApp({ projectId: PROJECT_ID });
}

const db = getFirestore(DATABASE_ID);

// Phrases that strongly imply home delivery.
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
  'next-day delivery',
  'overnight delivery',
  'cannabis delivery',
  'marijuana delivery',
];

// Platform markers: order platforms that surface delivery alongside pickup.
const PLATFORM_SIGNALS = [
  'dutchie.com/embed/order',
  'iheartjane.com',
  'weedmaps.com/dispensaries',
  'delivery options',
  'pickup or delivery',
  'pickup & delivery',
  'pickup and delivery',
  'order for delivery',
  'delivery & pickup',
  'delivery and pickup',
];

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function scoreDeliverySignals(text: string): { verdict: 'strong' | 'platform'; signal: string } | null {
  for (const signal of STRONG_SIGNALS) {
    if (text.includes(signal)) return { verdict: 'strong', signal };
  }
  for (const signal of PLATFORM_SIGNALS) {
    if (text.includes(signal)) return { verdict: 'platform', signal };
  }
  return null;
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType && !contentType.includes('html')) return null;
    return (await res.text()).slice(0, 2_000_000);
  } catch {
    return null;
  }
}

type ScanResult = {
  id: string;
  name: string;
  url: string;
  verdict: 'apply' | 'weak' | 'none';
  signal?: string;
};

async function main() {
  const dryRun = process.argv.includes('--dry');

  // ── Load summaries ────────────────────────────────────────────────────────
  const snapshot = await db.collection(SUMMARY_COLLECTION).get();
  const targets: { id: string; name: string; url: string }[] = [];
  let alreadyFlagged = 0;
  let noMenu = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data() as Record<string, unknown>;
    if (data.visibilityScope === 'owner_private') continue;
    const name = typeof data.displayName === 'string' ? data.displayName : '';
    if (!name) continue;
    if (data.supportsDelivery === true) {
      alreadyFlagged += 1;
      continue;
    }
    const menuUrl = typeof data.menuUrl === 'string' ? data.menuUrl.trim() : '';
    if (!menuUrl) {
      noMenu += 1;
      continue;
    }
    let normalized: string;
    try {
      normalized = new URL(menuUrl).toString();
    } catch {
      noMenu += 1;
      continue;
    }
    targets.push({ id: doc.id, name, url: normalized });
  }

  console.log(`Summaries: ${snapshot.docs.length} | already flagged: ${alreadyFlagged} | no menuUrl: ${noMenu} | to scan: ${targets.length}`);

  // ── Scan with bounded concurrency ────────────────────────────────────────
  const results: ScanResult[] = [];
  let index = 0;
  async function worker() {
    while (index < targets.length) {
      const current = targets[index++];
      const html = (await fetchText(current.url)) ?? (await fetchText(current.url)); // one retry for transients
      if (html === null) {
        results.push({ ...current, verdict: 'none', signal: 'fetch-failed' });
        continue;
      }
      let text = htmlToText(html);
      let hit = scoreDeliverySignals(text);

      // Probe /delivery when the homepage is inconclusive.
      if (!hit) {
        const deliveryHtml = await fetchText(new URL('/delivery', current.url).toString());
        if (deliveryHtml) {
          const deliveryHit = scoreDeliverySignals(htmlToText(deliveryHtml));
          if (deliveryHit) hit = deliveryHit;
        }
      }

      if (hit) {
        results.push({ ...current, verdict: 'apply', signal: `${hit.verdict}: ${hit.signal}` });
      } else if (/deliver/.test(text)) {
        results.push({ ...current, verdict: 'weak' });
      } else {
        results.push({ ...current, verdict: 'none' });
      }

      const done = results.length;
      if (done % 50 === 0) console.log(`  scanned ${done}/${targets.length}...`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // ── Report ────────────────────────────────────────────────────────────────
  const applyHits = results.filter((r) => r.verdict === 'apply');
  const weakHits = results.filter((r) => r.verdict === 'weak');
  const fetchFailed = results.filter((r) => r.signal === 'fetch-failed');

  console.log('\n══ Summary ══════════════════════════════════════════════');
  console.log(`Scanned:        ${results.length}`);
  console.log(`Apply (strong+platform): ${applyHits.length} (strong: ${applyHits.filter((r) => r.signal?.startsWith('strong')).length}, platform: ${applyHits.filter((r) => r.signal?.startsWith('platform')).length})`);
  console.log(`Weak only:      ${weakHits.length}`);
  console.log(`Fetch failures: ${fetchFailed.length}`);

  console.log('\n── Apply list ──');
  for (const hit of applyHits) {
    console.log(`  [${hit.signal}] ${hit.name} (${hit.url})`);
  }
  console.log('\n── Fetch failures (review later) ──');
  for (const failed of fetchFailed) {
    console.log(`  ${failed.name} — ${failed.url}`);
  }

  // ── Apply ────────────────────────────────────────────────────────────────
  if (dryRun) {
    console.log('\nDry run — nothing written. Re-run without --dry to apply.');
    return;
  }

  let written = 0;
  for (let i = 0; i < applyHits.length; i += 450) {
    const batch = db.batch();
    for (const hit of applyHits.slice(i, i + 450)) {
      batch.set(
        db.collection(SUMMARY_COLLECTION).doc(hit.id),
        { supportsDelivery: true, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      written += 1;
    }
    await batch.commit();
    console.log(`Batch committed (${written}/${applyHits.length}).`);
  }
  console.log(`Done. Wrote supportsDelivery to ${written} storefronts.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});