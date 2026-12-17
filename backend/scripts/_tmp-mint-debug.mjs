import { readFileSync } from 'node:fs';

const KEYS = {
  web: 'AIzaSyDiKE_Xe7psosPZWrRwkZ8L4NeSG6kGJKY',      // publicClientConfig / .env.example
  ios: 'AIzaSyAxsOpP1EKJNkG4slSM2YNfsRNR34oCPf4',      // GoogleService-Info.plist
};

const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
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

// 1) Which project does the ADC user belong to? Try quota-project header on lookup.
for (const [name, key] of Object.entries(KEYS)) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${key}`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId: 'probe-nonexistent-uid' }),
  });
  const j = await res.json().catch(() => ({}));
  console.log(`lookup ${name}:`, res.status, j.error?.message?.slice(0, 120) || JSON.stringify(j).slice(0, 120));
}

// 2) Quota project variants on keyless lookup.
for (const qp of ['canopy-trove', undefined]) {
  const headers = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
  if (qp) headers['X-Goog-User-Project'] = qp;
  const res = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:list?maxResults=5', {
    method: 'POST', // list is GET per docs but try both
    headers,
  });
  console.log(`list (qp=${qp}, POST):`, res.status, (await res.text()).slice(0, 140));
}

// 3) accounts:list as GET with quota project header.
for (const qp of ['canopy-trove', undefined]) {
  const headers = { Authorization: 'Bearer ' + tok };
  if (qp) headers['X-Goog-User-Project'] = qp;
  const res = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:list?maxResults=5', { headers });
  console.log(`list (qp=${qp}, GET):`, res.status, (await res.text()).slice(0, 200));
}