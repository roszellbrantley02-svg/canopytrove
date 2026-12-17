
import { readFileSync } from 'node:fs';
const { stripeSecretKey } = JSON.parse(readFileSync('backend/scripts/_tmp-stripe-secrets.json', 'utf8'));
const auth = 'Bearer ' + stripeSecretKey;

async function stripe(pathname) {
  const res = await fetch('https://api.stripe.com/v1' + pathname, { headers: { Authorization: auth } });
  return { status: res.status, json: await res.json() };
}

// All prices (active + inactive), with product name
const prices = await stripe('/prices?limit=100&expand[]=data.product');
if (prices.status !== 200) { console.log('PRICES ERR', JSON.stringify(prices.json).slice(0,400)); process.exit(0); }
console.log('=== PRICES (' + prices.json.data.length + ') ===');
for (const p of prices.json.data) {
  const amt = (p.unit_amount/100).toFixed(2);
  console.log([
    p.id,
    (p.product?.nickname || p.product?.name || '?').padEnd(28),
    ('$'+amt).padStart(9),
    (p.recurring?.interval || 'one').padEnd(8),
    p.recurring?.interval_count ? 'per'+p.recurring.interval_count+p.recurring.interval : '',
    p.active ? 'ACTIVE' : 'archived',
    p.lookup_key || ''
  ].join(' '));
}

// Webhook endpoints
const wh = await stripe('/webhook_endpoints?limit=20');
console.log('\n=== WEBHOOK ENDPOINTS ===');
if (wh.status !== 200) console.log('ERR', JSON.stringify(wh.json).slice(0,300));
else for (const e of wh.json.data) {
  console.log(e.url);
  console.log('  events:', (e.enabled_events||[]).join(', ') || (e.event_environments?.length ? '(all events) ' + JSON.stringify(e.event_environments).slice(0,200) : (e.enabled_events ? '' : '(all)')));
  console.log('  status:', e.status, '| created:', new Date(e.created*1000).toISOString().slice(0,10));
}
