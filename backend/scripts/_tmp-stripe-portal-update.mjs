// Enable tier switching + legal URLs + default return URL on the customer portal (JSON body).
import { readFileSync } from 'node:fs';
const { stripeSecretKey } = JSON.parse(readFileSync('backend/scripts/_tmp-stripe-secrets.json','utf8'));
const CFG = 'bpc_1TGpkMQ1auAoHN6gZNjZfTHN';

const body = JSON.stringify({
  default_return_url: 'https://canopytrove.com/owner/billing/',
  business_profile: {
    terms_of_service_url: 'https://canopytrove.com/terms/',
    privacy_policy_url: 'https://canopytrove.com/privacy/',
  },
  configuration: {
    features: {
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        products: ['prod_UOwprMFGtc0JZ9','prod_UOwoBo76JplPVz','prod_UOwo0JPRLZ21kX'],
        proration_behavior: 'create_prorations',
        billing_cycle_anchor: 'unchanged',
      },
    },
  },
});

const res = await fetch('https://api.stripe.com/v1/billing_portal/configurations/'+CFG, {
  method: 'POST',
  headers: { Authorization: 'Bearer '+stripeSecretKey, 'Content-Type':'application/json' },
  body,
});
const j = await res.json();
if (!res.ok) { console.log('FAIL', res.status, JSON.stringify(j).slice(0,400)); process.exit(1); }
console.log('updated:', j.id, '| active:', j.active);
console.log('return_url:', j.default_return_url);
console.log('tos:', j.business_profile?.terms_of_service_url, '| privacy:', j.business_profile?.privacy_policy_url);
console.log('subscription_update:', JSON.stringify(j.configuration?.features?.subscription_update, null, 1));
