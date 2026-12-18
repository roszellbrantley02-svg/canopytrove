// E2E owner-token utility — mints a Firebase ID token for an owner account
// WITHOUT a password: firebase-admin custom token → Identity Toolkit exchange
// (accounts:signInWithCustomToken stamps a fresh auth_time, satisfying the
// billing recentAuthGuard).
//
// Usage (from backend/):
//   gcloud secrets versions access latest \
//     --secret=canopytrove-firebase-service-account-json --project=canopy-trove \
//     > scripts/e2e-fb-sa.json
//   node scripts/e2e-owner-token.mjs [email]
//
// Defaults to the applereviewer demo account. Prints the uid, the owner-chain
// state (owner profile / verifications / subscriptions), and a 1-hour ID token.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const SA_PATH = 'scripts/e2e-fb-sa.json';
const FIREBASE_API_KEY = 'AIzaSyDiKE_Xe7psosPZWrRwkZ8L4NeSG6kGJKY';
const OWNER_EMAIL = process.argv[2] || 'applereviewer@canopytrove.com';

if (!existsSync(SA_PATH)) {
  writeFileSync(
    SA_PATH,
    execSync(
      'gcloud secrets versions access latest --secret=canopytrove-firebase-service-account-json --project=canopy-trove',
      { encoding: 'utf8' },
    ),
  );
}
const sa = JSON.parse(readFileSync(SA_PATH, 'utf8'));
const { initializeApp, cert, getApps } = require('firebase-admin/app');
if (!getApps().length) initializeApp({ credential: cert(sa), projectId: sa.project_id });
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const db = getFirestore('canopytrove');

// find the account
const page = await getAuth().listUsers(1000);
const acct = page.users.find((u) => u.email === OWNER_EMAIL);
if (!acct) {
  console.log(`${OWNER_EMAIL} not found among ${page.users.length} users. Emails:`);
  page.users.forEach((u) => console.log('  ', u.email));
  process.exit(1);
}
console.log('account:', acct.email, '| uid:', acct.uid);

// owner-chain state
const [profile, bv, iv, sub] = await Promise.all([
  db.collection('ownerProfiles').doc(acct.uid).get(),
  db.collection('businessVerifications').doc(acct.uid).get(),
  db.collection('identityVerifications').doc(acct.uid).get(),
  db.collection('subscriptions').doc(acct.uid).get(),
]);
const pd = profile.data() || {};
console.log('ownerProfiles  :', profile.exists ? `dispensary=${pd.dispensaryId ?? '-'} sub=${pd.subscriptionStatus ?? '-'} bv=${pd.businessVerificationStatus ?? '-'} iv=${pd.identityVerificationStatus ?? '-'}` : 'MISSING');
console.log('businessVerifs :', bv.exists ? bv.data().verificationStatus ?? '-' : 'none (falls back to profile fields)');
console.log('identityVerifs :', iv.exists ? iv.data().verificationStatus ?? '-' : 'none (falls back to profile fields)');
console.log('subscriptions  :', sub.exists ? JSON.stringify({ status: sub.data().status, tier: sub.data().tier }) : 'none');
if (sub.exists && ['active', 'trial'].includes(sub.data().status)) {
  console.log('NOTE: sub is active/trial — checkout-session will 409 until flipped to inactive');
}

// custom token → ID token
const customToken = await getAuth().createCustomToken(acct.uid, { e2eOwnerToken: '1' });
const res = await fetch(
  `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${FIREBASE_API_KEY}`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: customToken, returnSecureToken: true }),
  },
);
const json = await res.json();
if (!json.idToken) {
  console.log('ID TOKEN FAIL:', JSON.stringify(json).slice(0, 300));
  process.exit(1);
}
console.log('\nID token (1h, auth_time fresh):');
console.log(json.idToken);
