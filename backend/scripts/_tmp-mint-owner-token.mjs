// Mint an owner ID token for e2e tests: find/create the allowlisted Firebase user,
// set role=owner claim via Admin SDK (ADC on this box), then sign in as that user
// is not possible without a password — so instead mint the token directly with
// admin.auth().createCustomToken + signInWithCustomToken requires a client.
// Simplest: createCustomToken then exchange via Identity Toolkit REST? Custom tokens
// can't be exchanged server-side. Alternative: use the idToken of an existing session.
// Plan B used here: list users, find askmehere@canopytrove.com, set custom claims,
// then mint an ID token using firebase-admin's `createSessionCookie`? That needs a
// valid ID token first...
// Final approach: Admin SDK can't forge ID tokens. So we use the Identity Toolkit
// "getOobCode" (email link) — too heavy. INSTEAD: check if backend has a dev/test
// auth override, else sign in via REST with a known password stored in Firebase
// console... Not available headless either.
// => Use firebase-admin listUsers to confirm the user exists + set claims, then
// grab an ID token by signing in through the Identity Toolkit signUp/login endpoint
// ONLY if we know the password. Otherwise fall back to: run the e2e against Cloud
// Run with a token minted on-device (manual step). Print instructions.
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { readFileSync } from 'node:fs';

const adc = JSON.parse(
  readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'),
);
if (!getApps().length) {
  initializeApp({
    credential: cert({
      projectId: 'canopy-trove',
      clientEmail: adc.client_email,
      privateKey: adc.private_key,
    }),
  });
}

const { getAuth } = await import('firebase-admin/auth');
const auth = getAuth();

// find user by email
let uid = null;
try {
  const page = await auth.listUsers(1000);
  for (const u of page.users) {
    if (u.email === 'askmehere@canopytrove.com') { uid = u.uid; break; }
  }
} catch (e) { console.log('listUsers failed:', e.message); }
console.log('uid for askmehere@canopytrove.com:', uid);

if (uid) {
  await auth.setCustomUserClaims(uid, { role: 'owner' });
  console.log('claims set: role=owner');
  // Custom token exchange needs a client; print the two options:
  const customToken = await auth.createCustomToken(uid);
  console.log('customToken (first 40):', customToken.slice(0, 40) + '...');
}