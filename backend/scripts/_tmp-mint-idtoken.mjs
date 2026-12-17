// Mint a Firebase ID token for the allowlisted owner, headlessly.
// Path A: Admin SDK via ADC — needs private_key; refresh-token ADC lacks it.
// Path B (used here): OAuth2 refresh -> access token -> Identity Toolkit REST.
//   - accounts:lookup with bearer => read current custom claims
//   - signInWithCustomToken needs a custom token (Admin SDK only)... so first
//     try creating one via the Firebase Management-ish route; if unavailable,
//     fall back to password grant when OWNER_PASSWORD env is provided.
import { readFileSync, writeFileSync } from 'node:fs';

const API_KEY = 'AIzaSyDiKE_Xe7psosPZWrRwkZ8L4NeSG6kGJKY'; // web app key (publicClientConfig.ts)
const OWNER_EMAIL = 'askmehere@canopytrove.com';

const adc = JSON.parse(
  readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'),
);
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: adc.client_id,
    client_secret: adc.client_secret,
    refresh_token: adc.refresh_token,
    grant_type: 'refresh_token',
  }),
});
const tok = (await tokRes.json()).access_token;
if (!tok) { console.log('TOKEN FAIL'); process.exit(1); }

// Find owner uid.
let uid = null;
let pageToken;
do {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:list?key=${API_KEY}&maxResults=1000` + (pageToken ? '&nextPageToken=' + encodeURIComponent(pageToken) : '');
  const res = await fetch(url);
  const j = await res.json();
  if (j.error) { console.log('list error:', JSON.stringify(j.error)); process.exit(1); }
  for (const u of j.users || []) {
    if (u.email === OWNER_EMAIL) { uid = u.uid; break; }
  }
  pageToken = j.nextPageToken;
} while (!uid && pageToken);
if (!uid) { console.log('owner not found'); process.exit(1); }
console.log('owner uid:', uid);

// Read current claims.
const lookupRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
  body: JSON.stringify({ localId: uid }),
});
const lookup = await lookupRes.json();
console.log('current claims:', JSON.stringify(lookup.users?.[0]?.customClaims ?? lookup.error));

// Set role=owner claim via Identity Toolkit? Not exposed over REST with plain OAuth.
// Admin SDK route: sign a JWT with the service account private key — but ADC here is
// authorized_user flavor. HOWEVER gcloud stores user credentials; the underlying
// project may also have a service-account key. Try: mint custom token through the
// Firebase Auth "token" exchange using the OAuth bearer on accounts:signInWithCustomToken?
// That endpoint needs a custom token as input, chicken-and-egg.
//
// Practical headless option: password grant. If OWNER_PASSWORD is set (or found in
// env/files), signInWithPassword returns idToken + refreshToken directly.
const password = process.env.OWNER_PASSWORD || null;
if (password) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: OWNER_EMAIL, password, returnSecureToken: true }),
  });
  const j = await res.json();
  if (!j.idToken) { console.log('password grant failed:', JSON.stringify(j).slice(0, 300)); process.exit(1); }
  writeFileSync(new URL('./_tmp-owner-idtoken.txt', import.meta.url), j.idToken);
  const payload = JSON.parse(Buffer.from(j.idToken.split('.')[1], 'base64url').toString());
  console.log('MINTED via password. role:', payload.role, '| exp-in-min:', Math.round((payload.exp - Date.now() / 1000) / 60));
} else {
  console.log('No OWNER_PASSWORD set. Options:');
  console.log('  1. $env:OWNER_PASSWORD="..." then re-run (password grant mints ID token).');
  console.log('  2. Admin SDK with a service-account private key (gcloud IAM service accounts).');
}