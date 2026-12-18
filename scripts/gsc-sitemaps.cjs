#!/usr/bin/env node
/**
 * gsc-sitemaps.cjs — submit (or list) Search Console sitemaps for canopytrove.com
 * via the gsc-bot service account. The submit endpoint takes NO request body:
 * Google fetches the sitemap server-side by feedpath (verified against a
 * working GSC CLI implementation).
 *
 * Prereqs:
 *   - SA key at %TEMP%/gsc-bot-key.json (gsc-bot@canopy-trove.iam.gserviceaccount.com)
 *   - SA added as a FULL user in GSC (Settings → Users and permissions)
 *   - quota project header X-Goog-User-Project: canopy-trove (required for the
 *     searchconsole API; plain gcloud-ADC user tokens hit a quota 403 instead)
 *
 * Usage:
 *   node scripts/gsc-sitemaps.cjs            # submit all 3 sitemaps + list back
 *   node scripts/gsc-sitemaps.cjs --list     # list only
 */
const fs = require('fs');
const path = require('path');
const { JWT } = require('../backend/node_modules/google-auth-library');

const SITE = 'sc-domain:canopytrove.com';
const KEY_CANDIDATES = [
  process.env.GSC_SA_KEY,
  // where `gcloud iam service-accounts keys create` wrote it on this machine
  // (tool shells can remap HOME/TEMP, so pin the real absolute path too)
  'C:/Users/eleve/AppData/Local/Temp/gsc-bot-key.json',
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Temp', 'gsc-bot-key.json'),
].filter(Boolean);
const KEY = KEY_CANDIDATES.find((p) => fs.existsSync(p));
if (!KEY) {
  console.error('gsc-bot-key.json not found. Looked in:');
  for (const c of KEY_CANDIDATES) console.error('  ' + c);
  process.exit(1);
}
const SITEMAPS = ['sitemap.xml', 'sitemap-storefronts.xml', 'sitemap-events.xml'];
const HOST = 'https://searchconsole.googleapis.com/webmasters/v3';

(async () => {
  const key = JSON.parse(fs.readFileSync(KEY, 'utf8'));
  const sa = await new JWT({
    email: key.client_email,
    key: key.private_key,
    scopes: ['https://www.googleapis.com/auth/webmasters'],
    quotaProjectId: 'canopy-trove',
  }).getAccessToken().then((r) => r.token);

  const site = encodeURIComponent(SITE);
  const H = { Authorization: 'Bearer ' + sa };

  if (!process.argv.includes('--list')) {
    for (const sm of SITEMAPS) {
      const res = await fetch(`${HOST}/sites/${site}/sitemaps/${sm}`, { method: 'PUT', headers: H });
      const body = res.status === 200 ? 'SUBMITTED' : (await res.text()).slice(0, 180);
      console.log(`${sm} -> ${res.status} ${body}`);
    }
  }

  const res = await fetch(`${HOST}/sites/${site}/sitemaps`, { headers: H });
  console.log('LIST:', res.status);
  const list = await res.json();
  for (const s of list.sitemap || []) {
    console.log(`  ${s.path} | ${s.type} | errors=${s.errors} warnings=${s.warnings} | lastSubmitted=${s.lastSubmitted}`);
  }
})().catch((e) => console.error('ERR', e.message));
