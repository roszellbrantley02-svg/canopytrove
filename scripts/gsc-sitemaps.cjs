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
const SITEMAPS = [
  'sitemap.xml',
  'sitemap-storefronts.xml',
  'sitemap-events.xml',
  'sitemap-priority.xml',
  'https://app.canopytrove.com/sitemap.xml',
];
const HOST = 'https://searchconsole.googleapis.com/webmasters/v3';

const OPS = path.join(__dirname, '..', 'ops');
const TOKENS_FILE = path.join(OPS, 'gsc-oauth-tokens.json');
const CLIENT_FILE = path.join(OPS, 'gsc-client.json');

async function getToken() {
  // Preferred: OAuth user token (verified-owner identity, refresh token on disk)
  if (fs.existsSync(TOKENS_FILE) && fs.existsSync(CLIENT_FILE)) {
    try {
      const t = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));
      const c = JSON.parse(fs.readFileSync(CLIENT_FILE, 'utf8'));
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: c.client_id,
          client_secret: c.client_secret,
          refresh_token: t.refresh_token,
          grant_type: 'refresh_token',
        }),
      });
      const j = await res.json();
      if (j.access_token) return j.access_token;
      console.error('(oauth refresh failed, SA fallback):', JSON.stringify(j).slice(0, 200));
    } catch (e) {
      console.error('(oauth refresh threw, SA fallback):', e.message);
    }
  }
  // Fallback: gsc-bot service account
  const key = JSON.parse(fs.readFileSync(KEY, 'utf8'));
  return new JWT({
    email: key.client_email,
    key: key.private_key,
    scopes: ['https://www.googleapis.com/auth/webmasters'],
    quotaProjectId: 'canopy-trove',
  }).getAccessToken().then((r) => r.token);
}

(async () => {
  const tok = await getToken();
  const site = encodeURIComponent(SITE);
  const H = { Authorization: 'Bearer ' + tok, 'x-goog-user-project': 'canopy-trove' };

  if (!process.argv.includes('--list')) {
    for (const sm of SITEMAPS) {
      // Domain properties (sc-domain:) need the feedpath as the FULL
      // URL-encoded absolute sitemap URL — relative paths return
      // 400 invalidParameter on `feedpath` (verified 2026-12-17).
      const full = sm.startsWith('http') ? sm : `https://canopytrove.com/${sm}`;
      const res = await fetch(`${HOST}/sites/${site}/sitemaps/${encodeURIComponent(full)}`, { method: 'PUT', headers: H });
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
