// Flip OPENAI_MODEL on canopytrove-api via Knative PUT (ADC refresh token).
import { readFileSync } from 'node:fs';

const MODEL = process.argv[2] || 'openai/gpt-oss-20b';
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

const svcUrl =
  'https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api';
const headers = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };

const svcRes = await fetch(svcUrl, { headers });
const svc = await svcRes.json();
if (!svc?.spec) { console.log('GET FAIL', JSON.stringify(svc).slice(0, 300)); process.exit(1); }

for (const e of svc.spec.template.spec.containers[0].env) {
  if (e.name === 'OPENAI_MODEL') e.value = MODEL;
}

// Strip server-managed fields that PUT rejects.
delete svc.status;
if (svc.metadata?.annotations) {
  delete svc.metadata.annotations['serving.knative.dev/generation'];
  delete svc.metadata.annotations['serving.knative.dev/lastModifier'];
}

const putBody = {
  apiVersion: 'serving.knative.dev/v1',
  kind: 'Service',
  metadata: svc.metadata,
  spec: svc.spec,
};
const putRes = await fetch(svcUrl, { method: 'PUT', headers, body: JSON.stringify(putBody) });
const putJson = await putRes.json();
if (!putRes.ok) { console.log('PUT FAIL', putRes.status, JSON.stringify(putJson).slice(0, 400)); process.exit(1); }

const model = putJson.spec.template.spec.containers[0].env.find((e) => e.name === 'OPENAI_MODEL');
console.log(`OPENAI_MODEL now: ${model?.value}`);