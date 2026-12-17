// Create the rebuilt annual prices + regular Pro monthly. Idempotent-ish: skips
// prices whose nickname+amount+interval already exist.
import { readFileSync } from 'node:fs';
const { stripeSecretKey } = JSON.parse(readFileSync('backend/scripts/_tmp-stripe-secrets.json','utf8'));
const auth = 'Bearer ' + stripeSecretKey;

const PRODUCTS = {
  verified: 'prod_UOwprMFGtc0JZ9',
  growth:   'prod_UOwoBo76JplPVz',
  pro:      'prod_UOwo0JPRLZ21kX',
};

const TO_CREATE = [
  { tier:'verified', nickname:'Verified Annual',          amount:49000,  interval:'year',  lookup:'ct_verified_annual_v1' },
  { tier:'growth',   nickname:'Growth Annual',            amount:149000, interval:'year',  lookup:'ct_growth_annual_v1' },
  { tier:'pro',      nickname:'Pro Monthly Regular',     amount:49999,  interval:'month', lookup:'ct_pro_monthly_reg_v1' },
  { tier:'pro',      nickname:'Pro Annual Regular',      amount:499900, interval:'year',  lookup:'ct_pro_annual_reg_v1' },
];

async function call(method, pathname, form) {
  const res = await fetch('https://api.stripe.com/v1'+pathname, {
    method,
    headers: { Authorization: auth, ...(form ? {'Content-Type':'application/x-www-form-urlencoded'} : {}) },
    ...(form ? { body: form.toString() } : {}),
  });
  return { status: res.status, json: await res.json() };
}

// existing prices (to skip dupes)
const existing = await call('GET', '/prices?limit=100&expand[]=data.product');
const existingSet = new Set(
  (existing.json.data||[]).map(p => `${p.product}|${p.unit_amount}|${p.recurring?.interval}`)
);

const created = {};
for (const spec of TO_CREATE) {
  const pid = PRODUCTS[spec.tier];
  const key = `${pid}|${spec.amount}|${spec.interval}`;
  if (existingSet.has(key)) { console.log(`SKIP (exists): ${spec.nickname} $${spec.amount/100}/${spec.interval}`); continue; }
  const form = new URLSearchParams({
    product: pid,
    unit_amount: String(spec.amount),
    currency: 'usd',
    'recurring[interval]': spec.interval,
    nickname: spec.nickname,
    'lookup_key': spec.lookup,
  });
  const r = await call('POST', '/prices', form);
  if (r.status === 200) {
    console.log(`CREATED: ${spec.nickname} $${(spec.amount/100).toFixed(2)}/${spec.interval} -> ${r.json.id}`);
    created[spec.lookup] = r.json.id;
  } else {
    console.log(`FAIL: ${spec.nickname}:`, JSON.stringify(r.json).slice(0,300));
  }
}
console.log('\nJSON:', JSON.stringify(created, null, 1));
