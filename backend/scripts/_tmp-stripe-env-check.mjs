
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const adcPath = path.join('C:\\Users\\eleve', 'AppData', 'Roaming', 'gcloud', 'application_default_credentials.json');
const adc = JSON.parse(readFileSync(adcPath, 'utf8'));
console.log('adc type:', adc.type, '| has refresh:', !!adc.refresh_token);
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const j = await tokRes.json();
console.log('token:', j.access_token ? 'OK' : JSON.stringify(j).slice(0,300));
if (j.access_token) {
  const svcUrl = 'https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api';
  const res = await fetch(svcUrl, { headers: { Authorization: 'Bearer ' + j.access_token } });
  const svc = await res.json();
  if (!svc.spec) { console.log('KNATIVE ERR:', JSON.stringify(svc).slice(0,500)); process.exit(0); }
  const c = svc.spec.template.spec.containers[0];
  for (const e of c.env) {
    if (/STRIPE|OWNER_BILLING/i.test(e.name)) {
      console.log(e.name + '=' + (e.value ?? JSON.stringify(e.valueFrom || e.secretKeyRef)));
    }
  }
  console.log('timeoutSeconds:', c.timeoutSeconds);
}
