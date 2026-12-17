import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

async function main() {
  if (!getApps().length)
    initializeApp({ credential: applicationDefault(), projectId: 'canopy-trove' });
  const db = getFirestore('canopytrove');
  const snap = await db.collection('events').get();
  const batch = db.batch();
  let unhidden = 0;
  const now = new Date().toISOString();
  const cutoff = new Date(Date.now() - 365 * 86400000).toISOString();

  for (const d of snap.docs) {
    const e = d.data();
    const endsAt = e.endsAt || e.startsAt || '';
    if (e.hidden && endsAt >= cutoff) {
      batch.update(d.ref, { hidden: false, updatedAt: now });
      unhidden++;
      console.log('  unhide:', d.id, '|', endsAt.slice(0, 10));
    }
  }
  if (unhidden > 0) {
    await batch.commit();
    console.log('Un-hidden:', unhidden);
  } else {
    console.log('Nothing to un-hide');
  }
}
main().catch((e) => console.error(e));
