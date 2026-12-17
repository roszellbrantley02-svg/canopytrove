import { readFileSync } from 'node:fs';

const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;

// Plain list of users — see what fields exist.
const res = await fetch('https://firestore.googleapis.com/v1/projects/canopy-trove/databases/canopytrove/documents/users?pageSize=30', {
  headers: { Authorization: 'Bearer ' + tok },
});
console.log('status:', res.status);
const j = await res.json();
for (const doc of j.documents || []) {
  const f = doc.fields || {};
  console.log(doc.name.split('/documents/')[1], '|', f.email?.stringValue ?? '(no email)', '|', JSON.stringify(Object.keys(f)));
}
if (!j.documents) console.log(JSON.stringify(j).slice(0, 400));