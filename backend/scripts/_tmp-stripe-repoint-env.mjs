// Repoint Stripe price-id env vars on canopytrove-api via Knative PUT.
// Usage: node _tmp-stripe-repoint-env.mjs           (apply)
//        node _tmp-stripe-repoint-env.mjs --dry     (show diff only)
import { readFileSync } from 'node:fs';

const DRY = process.argv.includes('--dry');
const NEW = {
  STRIPE_OWNER_ANNUAL_PRICE_ID:   'price_1UnjiqQ1auAoHN6g6s39K5cy', // Verified $490/yr
  STRIPE_VERIFIED_ANNUAL_PRICE_ID:'price_1UnjiqQ1auAoHN6g6s39K5cy', // Verified $490/yr
  STRIPE_GROWTH_ANNUAL_PRICE_ID:  'price_1UnjiqQ1auAoHN6g6mREXA3r', // Growth $1,490/yr
  STRIPE_PRO_ANNUAL_PRICE_ID:     'price_1UnjiqQ1auAoHN6gT4JohqUe', // Pro $4,999/yr
  STRIPE_PRO_MONTHLY_PRICE_ID:    'price_1UnjiqQ1auAoHN6gLAbA3N3k', // Pro $499.99/mo
};

const adc = JSON.parse(readFileSync('C:/Users/eleve/AppData/Roaming/gcloud/application_default_credentials.json','utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;
if (!tok) { console.log('TOKEN FAIL'); process.exit(1); }

const svcUrl = 'https://us-east4-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/canopy-trove/services/canopytrove-api';
const headers = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };

const svc = await (await fetch(svcUrl, { headers })).json();
if (!svc?.spec) { console.log('GET FAIL', JSON.stringify(svc).slice(0,300)); process.exit(1); }

const env = svc.spec.template.spec.containers[0].env;
for (const e of env) {
  if (e.name in NEW) {
    console.log(`${e.name}: ${e.value} -> ${NEW[e.name]}`);
    e.value = NEW[e.name];
  }
}

if (DRY) { console.log('\n(dry run — nothing written)'); process.exit(0); }

delete svc.status;
if (svc.metadata?.annotations) {
  delete svc.metadata.annotations['serving.knative.dev/generation'];
  delete svc.metadata.annotations['serving.knative.dev/lastModifier'];
}
const putBody = { apiVersion: 'serving.knative.dev/v1', kind: 'Service', metadata: svc.metadata, spec: svc.spec };
const putRes = await fetch(svcUrl, { method: 'PUT', headers, body: JSON.stringify(putBody) });
const putJson = await putRes.json();
if (!putRes.ok) { console.log('PUT FAIL', putRes.status, JSON.stringify(putJson).slice(0,500)); process.exit(1); }
console.log('\nPUT OK. Revision:', putJson.metadata?.name || '(pending)');
