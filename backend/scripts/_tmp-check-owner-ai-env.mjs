import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
const res = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await res.json()).access_token;
if (!tok) { console.log('TOKEN FAIL'); process.exit(1); }
const r = await fetch('https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api', {
  headers: { Authorization: 'Bearer ' + tok },
});
const svc = await r.json();
const env = svc.spec.template.spec.containers[0].env.filter(e => ['OWNER_AI_BASE_URL','OPENAI_MODEL','OPENAI_API_KEY','STOREFRONT_BACKEND_SOURCE'].includes(e.name));
console.log('rev image:', svc.spec.template.metadata?.annotations?.['serving.knative.dev/revision'] || svc.status?.latestRevision);
for (const e of env) console.log(`${e.name}=${e.value ?? '(secretRef)'}`);
