/* eslint-disable no-console */

import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

async function main() {
  if (!getApps().length)
    initializeApp({ credential: applicationDefault(), projectId: 'canopy-trove' });
  const db = getFirestore();
  const snap = await db.collection('events').get();
  console.log('COUNT=' + snap.size);
  for (const d of snap.docs) console.log('ID=' + d.id);
}
main().catch((e) => console.error(e));
