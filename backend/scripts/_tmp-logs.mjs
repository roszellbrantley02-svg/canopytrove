import { readFileSync } from 'node:fs';

const adc = JSON.parse(readFileSync(`${process.env.APPDATA}\\gcloud\\application_default_credentials.json`, 'utf8'));
const t = await (await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: adc.client_id, client_secret: adc.client_secret,
    refresh_token: adc.refresh_token, grant_type: 'refresh_token',
  }),
})).json();
const h = { Authorization: `Bearer ${t.access_token}`, 'Content-Type': 'application/json' };

// entries:list with filter only (no resource container) — service+revision labels.
const r = await fetch('https://logging.googleapis.com/v2/entries:list', {
  method: 'POST',
  headers: h,
  body: JSON.stringify({
    resourceNames: [
      'projects/canopy-trove/locations/us-east4/services/canopytrove-api',
    ],
    filter: 'severity>=ERROR OR resource.type="cloud_run_revision"',
    pageSize: 50,
    orderBy: 'timestamp desc',
  }),
});
console.log('logs ->', r.status);
if (r.ok) {
  const j = await r.json();
  for (const e of j.entries ?? []) {
    console.log(
      String(e.timestamp ?? '').slice(0, 19),
      String(e.severity ?? '').padEnd(9),
      String(e.labels?.['compute.googleapis.com/resource_name'] ?? ''),
      JSON.stringify(e).replace(/\s+/g, ' ').slice(0, 300),
    );
  }
} else {
  console.log((await r.text()).slice(0, 600));
}
