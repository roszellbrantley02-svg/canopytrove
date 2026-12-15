/* eslint-disable no-console */
// One-off patch: apply hand-reviewed medium-confidence matches from the
// backfill dry-run that the automated pass intentionally left for review.
// URLs verified individually via web search (iTunes Search API was rate
// limiting by this point; lookup endpoint still worked but only by id).
import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GCP_PROJECT || 'canopy-trove';
const databaseId = process.env.FIREBASE_DATABASE_ID || 'canopytrove';
if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore(databaseId);

const PATCHES: Array<{ id: string; label: string; url: string }> = [
  {
    id: 'ocm-10002-new-york-kushklub-nyc',
    label: 'KushKlub NYC -> KushKlub (exact name match in dry run)',
    url: 'https://apps.apple.com/us/app/kushklub/id6475839184',
  },
  {
    id: 'ocm-10704-yonkers-budr-cannabis',
    label: 'Budr Cannabis -> BUDR Cannabis (id6633442601, CT/NY chain)',
    url: 'https://apps.apple.com/us/app/budr-cannabis/id6633442601',
  },
  {
    id: 'ocm-11237-brooklyn-misha-s-flower-shop',
    label: "Misha's Flower Shop -> Mishas Flower Shop (id6773729154, Brooklyn)",
    url: 'https://apps.apple.com/us/app/mishas-flower-shop/id6773729154',
  },
  {
    id: 'ocm-13041-clay-raven-dispensaries-llc-dba-raven-s-joint',
    label: "Raven's Joint -> Raven's Joint (id6805194931, Clay NY; confirmed on ravensjoint.com)",
    url: 'https://apps.apple.com/us/app/ravens-joint/id6805194931',
  },
  {
    id: 'ocm-14559-spencerport-mj-dispensary-spencerport',
    label: 'MJ Dispensary Spencerport -> MJ Dispensary (exact name match in dry run)',
    url: 'https://apps.apple.com/us/app/mj-dispensary/id6758351935?uo=4',
  },
  {
    id: 'ocm-14304-niagara-falls-the-flavor-factory',
    label: 'The Flavor Factory -> Flavor Factory (exact name match in dry run)',
    url: 'https://apps.apple.com/us/app/flavor-factory/id1496738795?uo=4',
  },
];

async function main() {
  let written = 0;
  for (const patch of PATCHES) {
    try {
      const ref = db.collection('storefront_summaries').doc(patch.id);
      const snap = await ref.get();
      if (!snap.exists) {
        console.warn(`[skip] ${patch.id} not found`);
        continue;
      }
      await ref.set({ appStoreUrl: patch.url }, { merge: true });
      written += 1;
      console.log(`[ok] ${patch.label}`);
    } catch (error) {
      console.warn(`[warn] ${patch.id}: ${String(error).slice(0, 120)}`);
    }
  }
  console.log(`Done. Wrote ${written}/${PATCHES.length}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});