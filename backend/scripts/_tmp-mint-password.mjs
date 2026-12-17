// Mint a Firebase ID token for the owner account via Identity Toolkit password grant.
import { writeFileSync } from 'node:fs';

const API_KEY = 'AIzaSyDiKE_Xe7psosPZWrRwkZ8L4NeSG6kGJKY'; // web app key (publicClientConfig.ts)
const EMAIL = process.argv[2] || 'rozellbrantley@icloud.com';
const PASSWORD = process.argv[3];
if (!PASSWORD) { console.log('usage: node _tmp-mint-password.mjs <email> <password>'); process.exit(1); }

const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD, returnSecureToken: true }),
});
const j = await res.json();
if (!j.idToken) { console.log('FAILED:', JSON.stringify(j).slice(0, 300)); process.exit(1); }

writeFileSync(new URL('./_tmp-owner-idtoken.txt', import.meta.url), j.idToken);
const payload = JSON.parse(Buffer.from(j.idToken.split('.')[1], 'base64url').toString());
console.log('MINTED. uid:', payload.uid, '| email:', payload.email);
console.log('role claim:', payload.role ?? '(none)', '| admin:', payload.admin ?? '(none)');
console.log('expires in:', Math.round((payload.exp - Date.now() / 1000) / 60), 'min');