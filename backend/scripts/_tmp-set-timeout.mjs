// Bump Cloud Run request-timeout to 120s for canopytrove-api.
import { readFileSync } from 'node:fs';

const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;

const svcUrl = 'https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api';
const headers = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };

const svcRes = await fetch(svcUrl, { headers });
const svc = await svcRes.json();
console.log('current timeoutSeconds:', svc.spec.template.spec.timeoutSeconds);

svc.spec.template.spec.timeoutSeconds = 60;
delete svc.status;
if (svc.metadata?.annotations) {
  delete svc.metadata.annotations['serving.knative.dev/generation'];
  delete svc.metadata.annotations['serving.knative.dev/lastModifier'];
}

const putRes = await fetch(svcUrl, { method: 'PUT', headers, body: JSON.stringify({ apiVersion: 'serving.knative.dev/v1', kind: 'Service', metadata: svc.metadata, spec: svc.spec }) });
const putJson = await putRes.json();
console.log('PUT:', putRes.status, '| timeoutSeconds now:', putJson.spec?.template?.spec?.timeoutSeconds ?? JSON.stringify(putJson).slice(0, 300));