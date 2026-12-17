import { readFileSync } from 'node:fs';

const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;

// Route config on the service.
const svcUrl = 'https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api';
const res = await fetch(svcUrl, { headers: { Authorization: 'Bearer ' + tok } });
const svc = await res.json();
console.log('route traffic:', JSON.stringify(svc.spec?.traffic ?? svc.status?.url));

// Which revision serves each URL? Check the running pod's image via logs.
const logRes = await fetch(`https://logging.googleapis.com/v2/entries:list`, {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    resourceNames: ['project/canopy-trove'],
    filter: 'resource.type="cloud_run_revision" AND resource.labels.service_name="canopytrove-api" AND timestamp>="' + new Date(Date.now() - 30 * 60000).toISOString() + '"',
    pageSize: 5,
    orderBy: 'timestamp desc',
  }),
});
const logJson = await logRes.json();
for (const entry of logJson.entries || []) {
  console.log('log rev:', entry.labels?.['revision-name'] ?? entry.labels?.['configuration-name'], '|', JSON.stringify(entry).slice(0, 160));
}

// List recent revisions.
const listRes = await fetch('https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/revisions?pageSize=8', { headers: { Authorization: 'Bearer ' + tok } });
const listJson = await listRes.json();
for (const item of listJson.items || []) {
  const img = (item.spec?.template?.spec?.containers?.[0]?.image || '').split(':').pop();
  console.log(' rev:', item.metadata.name, '->', img);
}