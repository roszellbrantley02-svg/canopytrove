
import { readFileSync } from 'node:fs';
const adc = JSON.parse(readFileSync('C:/Users/eleve/AppData/Roaming/gcloud/application_default_credentials.json','utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type:'refresh_token' })});
const tok = (await tokRes.json()).access_token;
const svcUrl = 'https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api';
const res = await fetch(svcUrl, { headers: { Authorization: 'Bearer ' + tok } });
const svc = await res.json();
console.log('=== CLOUD RUN launch/portal env ===');
for (const e of svc.spec.template.spec.containers[0].env) {
  if (/LAUNCH|OWNER_PORTAL|PRELAUNCH|ALLOWLIST|PUBLIC_URL|APP_URL|WEB/i.test(e.name)) console.log(e.name + '=' + (e.value ?? JSON.stringify(e.valueFrom||e.secretKeyRef)));
}

const { stripeSecretKey } = JSON.parse(readFileSync('backend/scripts/_tmp-stripe-secrets.json','utf8'));
const r = await fetch('https://api.stripe.com/v1/billing_portal/configurations/bpc_1TGpkMQ1auAoHN6gZNjZfTHN', {headers:{Authorization:'Bearer '+stripeSecretKey}});
const j = await r.json();
console.log('\n=== PORTAL CONFIG RAW ===');
console.log(JSON.stringify(j, null, 1).slice(0, 2200));
