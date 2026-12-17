
import { readFileSync } from 'node:fs';
import path from 'node:path';
const adcPath = path.join('C:\\Users\\eleve', 'AppData', 'Roaming', 'gcloud', 'application_default_credentials.json');
const adc = JSON.parse(readFileSync(adcPath, 'utf8'));
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: adc.client_id, client_secret: adc.client_secret, refresh_token: adc.refresh_token, grant_type: 'refresh_token' }),
});
const tok = (await tokRes.json()).access_token;

async function getSecret(name) {
  const url = `https://secretmanager.googleapis.com/v1/projects/canopy-trove/secrets/${name}/versions/latest:access`;
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } });
  const j = await res.json();
  if (j.payload?.data) return Buffer.from(j.payload.data, 'base64').toString('utf8');
  return 'ERR: ' + JSON.stringify(j).slice(0, 300);
}

const sk = await getSecret('STRIPE_SECRET_KEY');
console.log('SECRET KEY:', sk.slice(0, 12) + '...' + sk.slice(-4), '| len', sk.length);
if (sk.startsWith('sk_')) {
  const wh = await getSecret('STRIPE_WEBHOOK_SECRET');
  console.log('WEBHOOK SECRET:', wh.startsWith('whsec_') ? wh.slice(0,12)+'... len '+wh.length : wh);
  const idwh = await getSecret('STRIPE_IDENTITY_WEBHOOK_SECRET');
  console.log('IDENTITY WEBHOOK SECRET:', idwh.startsWith('whsec_') ? idwh.slice(0,12)+'... len '+idwh.length : idwh);
  if (!process.argv.includes('--no-save')) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync('backend/scripts/_tmp-stripe-secrets.json', JSON.stringify({ stripeSecretKey: sk, stripeWebhookSecret: wh.startsWith('whsec_') ? wh : undefined, stripeIdentityWebhookSecret: idwh.startsWith('whsec_') ? idwh : undefined }));
    console.log('saved -> backend/scripts/_tmp-stripe-secrets.json');
  }
}
