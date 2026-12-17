import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

async function main() {
  if (!getApps().length)
    initializeApp({ credential: applicationDefault(), projectId: 'canopy-trove' });
  const db = getFirestore('canopytrove');
  const snap = await db.collection('events').get();
  console.log('NAMED_DB_COUNT=' + snap.size);

  // Split into hidden vs not
  let hidden = 0,
    visible = 0;
  const notHidden = [];
  for (const d of snap.docs) {
    const e = d.data();
    if (e.hidden) hidden++;
    else {
      visible++;
      notHidden.push({
        id: d.id,
        startsAt: (e.startsAt || '').slice(0, 10),
        city: e.city || '?',
        title: (e.title || '?').slice(0, 45),
      });
    }
  }
  console.log('VISIBLE=' + visible + '  HIDDEN=' + hidden);
  console.log('\n--- NOT HIDDEN (sorted by date) ---');
  notHidden.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const e of notHidden) {
    console.log(e.startsAt + ' | ' + e.city.padEnd(25) + ' | ' + e.id.padEnd(45) + ' | ' + e.title);
  }

  // Now check: which of the 30 seeded IDs are NOT in this collection at all?
  const seededIds = [
    'revelry-ny-2026-05-13',
    'cwcbexpo-2026-06-03',
    'ncia-cannabis-business-summit-2026-06-07',
    'necann-ny-2026-10-02',
    'boho-bus-tour-may-2026',
    'yerba-buena-brand-night-may-2026',
    'esnorml-monthly-meet',
    'nyc-cannabis-parade-2027-05',
    'kannafest-2027-04-20',
    'wamb-fest-2027-04-20',
    'washington-square-420-2027',
    'ocm-cannabis-control-board',
    'capital-region-cannabis-job-fair-2026-08',
    'nyc-cannabis-cup-2026-07',
    'finger-lakes-cannabis-wine-trail-2026-08',
    'upstate-cultivation-open-house-2026-08',
    'revelry-ny-2026-09',
    'cannabis-capital-forum-bagel-bash-2026-09',
    'hudson-valley-harvest-festival-2026-09',
    'ny-cannabis-business-convention-2026-10',
    'long-island-cannabis-fair-2026-11',
    'haunted-sesh-2026-10',
    'hothouse-2027-02',
    'suny-niagara-cannabis-conference-2027-01',
    'cannabis-nyc-5-borough-coalition-2027-01',
    'the-flower-expo-ny-2027-03',
    'hall-of-flowers-nyc-2027-06',
    'cwcbexpo-2027-06',
    'bend-blaze-pilates-2026-12',
    'puff-puff-holiday-2026-12',
  ];
  const firestoreIds = new Set(snap.docs.map((d) => d.id));
  const missing = seededIds.filter((id) => !firestoreIds.has(id));
  console.log('\n--- SEEDED BUT NOT IN FIRESTORE ---');
  console.log(missing.length + ' missing:');
  for (const id of missing) console.log('  ' + id);
}
main().catch((e) => console.error(e));
