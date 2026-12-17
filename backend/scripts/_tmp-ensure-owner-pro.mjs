// Owner uid = PTGZVrZuTxZDjst0ihiM079DmQi1 (rozellbrantley@icloud.com, the only user).
// Sub doc exists with tier=growth/plan=pro. AI routes require resolveOwnerTier === 'pro'
// (status active|trial + data.tier). Patch tier -> pro so owner-AI endpoints pass gating.
import { readFileSync } from 'node:fs';

const UID = 'PTGZVrZuTxZDjst0ihiM079DmQi1';
const adc = JSON.parse(readFileSync(process.env.APPDATA + '/gcloud/application_default_credentials.json', 'utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;

const now = new Date().toISOString();
const url = `https://firestore.googleapis.com/v1/projects/canopy-trove/databases/canopytrove/documents/subscriptions/${UID}?updateMask.fieldPaths=tier&updateMask.fieldPaths=status&updateMask.fieldPaths=plan&updateMask.fieldPaths=currentPeriodEnd&updateMask.fieldPaths=updatedAt`;
const res = await fetch(url, {
  method: 'PATCH',
  headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    fields: {
      tier: { stringValue: 'pro' },
      status: { stringValue: 'active' },
      plan: { stringValue: 'com.rezell.canopytrove.owner.pro.monthly.v3' },
      currentPeriodEnd: { stringValue: new Date(Date.now() + 45 * 864e5).toISOString() },
      updatedAt: { stringValue: now },
    },
  }),
});
const j = await res.json();
console.log('patch status:', res.status);
if (res.ok) {
  console.log('tier:', j.fields?.tier?.stringValue, '| status:', j.fields?.status?.stringValue, '| plan:', j.fields?.plan?.stringValue);
} else {
  console.log(JSON.stringify(j).slice(0, 400));
}