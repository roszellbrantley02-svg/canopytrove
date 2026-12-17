import { readFileSync } from 'node:fs';
const { stripeSecretKey } = JSON.parse(readFileSync('backend/scripts/_tmp-stripe-secrets.json','utf8'));
const auth = 'Bearer ' + stripeSecretKey;
const g = async (p) => { const r = await fetch('https://api.stripe.com/v1'+p, {headers:{Authorization:auth}}); return r.json(); };

console.log('=== SUBSCRIPTIONS ===');
const subs = await g('/subscriptions?status=all&limit=20&expand[]=data.customer');
for (const s of subs.data || []) {
  console.log(s.id, '|', s.customer?.email || s.customer, '|', s.status, '|', (s.items?.data||[]).map(i=>(i.price?.nickname||i.price?.id)+' $'+(i.price?.unit_amount/100)+'/'+i.price?.recurring?.interval).join(', '), '| start', new Date(s.start_date*1000).toISOString().slice(0,10));
}
if (!subs.data) console.log(JSON.stringify(subs).slice(0,300));

console.log('\n=== RECENT EVENTS ===');
const ev = await g('/events?limit=15');
for (const e of ev.data || []) console.log(new Date(e.created*1000).toISOString().slice(0,16), e.type);
if (!ev.data) console.log(JSON.stringify(ev).slice(0,300));

console.log('\n=== PORTAL CONFIGS ===');
const pc = await g('/billing_portal/configurations?limit=5');
for (const c of pc.data || []) console.log(c.id, '| active:', c.active, '| created:', new Date(c.created*1000).toISOString().slice(0,10), '| features:', Object.keys(c.configuration?.features||{}).filter(k=>c.configuration.features[k]?.enabled).join(','));
if (!pc.data) console.log(JSON.stringify(pc).slice(0,300));
