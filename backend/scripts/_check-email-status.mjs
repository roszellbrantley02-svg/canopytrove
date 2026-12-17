import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: 'canopy-trove' });
const db = getFirestore('canopytrove');

const memberSubs = await db.collection('member_email_subscriptions').get();
console.log('=== MEMBER EMAIL SUBSCRIPTIONS (' + memberSubs.size + ') ===');
for (const d of memberSubs.docs) {
  const r = d.data();
  console.log(`${d.id} | ${r.email||'?'} | sub=${r.subscribed} | welcome=${r.welcomeEmailSentAt||'never'} | lastEvent=${r.lastDeliveryEventType||'n/a'}`);
}

const ownerSubs = await db.collection('owner_welcome_emails').get();
console.log('\n=== OWNER WELCOME EMAILS (' + ownerSubs.size + ') ===');
for (const d of ownerSubs.docs) {
  const r = d.data();
  console.log(`${d.id} | ${r.email||'?'} | welcome=${r.welcomeEmailSentAt||'never'} | lastEvent=${r.lastDeliveryEventType||'n/a'}`);
}
