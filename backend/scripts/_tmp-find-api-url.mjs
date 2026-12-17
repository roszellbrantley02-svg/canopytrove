import { readFileSync } from 'node:fs';

const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;

// Public API URL from ops healthcheck env.
const svcUrl = 'https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api';
const res = await fetch(svcUrl, { headers: { Authorization: 'Bearer ' + tok } });
const svc = await res.json();
for (const e of svc.spec.template.spec.containers[0].env) {
  if (/OPS_HEALTHCHECK|PUBLIC_API|API_BASE|SERVER_URL/i.test(e.name)) console.log(`${e.name}=${e.value}`);
}
console.log('status url:', svc.status?.url);