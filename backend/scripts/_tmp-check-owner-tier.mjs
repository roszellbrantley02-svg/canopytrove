// Check/ensure the owner account has a pro subscription doc in Firestore named DB.
import { readFileSync } from 'node:fs';

const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;
if (!tok) { console.log('TOKEN FAIL'); process.exit(1); }

// Find owner uid via Firestore query on users? Simpler: identitytoolkit list needs key+project match.
// Use the Firestore REST API to search for a doc we know: ownerProfiles or subscriptions keyed by uid.
// First get uid from Firestore 'users' collection filtered by email — need composite; instead list ownerProfiles docs.
const base = 'https://firestore.googleapis.com/v1/projects/canopy-trove/databases/canopytrove/documents';
const H = { Authorization: 'Bearer ' + tok };

// List subscriptions (small collection).
const subRes = await fetch(`${base}/subscriptions?pageSize=50`, { headers: H });
const subJson = await subRes.json();
console.log('subscriptions status:', subRes.status);
for (const doc of subJson.documents || []) {
  const name = doc.name.split('/documents/')[1];
  console.log(' ', name, JSON.stringify(doc.fields));
}

// List ownerProfiles.
const profRes = await fetch(`${base}/ownerProfiles?pageSize=50`, { headers: H });
const profJson = await profRes.json();
console.log('ownerProfiles status:', profRes.status);
for (const doc of profJson.documents || []) {
  const name = doc.name.split('/documents/')[1];
  console.log(' ', name, JSON.stringify(doc.fields).slice(0, 220));
}