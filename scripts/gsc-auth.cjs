#!/usr/bin/env node
/**
 * gsc-auth.cjs — one-time OAuth consent for the Search Console API.
 *
 * Route around the gsc-bot SA ("email not found" in the GSC user lookup):
 * consent as a verified OWNER using a Desktop-app OAuth client, keep the
 * refresh token on disk, and every GSC call (sitemap submit, URL inspection,
 * query reports) runs under your identity from here on.
 *
 * Usage:
 *   node scripts/gsc-auth.cjs --new <clientId> <clientSecret>
 *       Save the desktop client to ops/gsc-client.json and print the consent URL.
 *   node scripts/gsc-auth.cjs --url
 *       Re-print the consent URL.
 *   node scripts/gsc-auth.cjs --callback "http://localhost/?code=4%2F0..."
 *       Paste the FULL redirect URL from the browser's error page after
 *       approving. Exchanges the code, saves ops/gsc-oauth-tokens.json,
 *       and smoke-tests the API (lists sitemaps).
 */
const fs = require('fs');
const path = require('path');

const OPS = path.join(__dirname, '..', 'ops');
const CLIENT_FILE = path.join(OPS, 'gsc-client.json');
const TOKENS_FILE = path.join(OPS, 'gsc-oauth-tokens.json');
const SITE = 'sc-domain:canopytrove.com';
const HOST = 'https://searchconsole.googleapis.com/webmasters/v3';
const SCOPE = 'https://www.googleapis.com/auth/webmasters'; // full access (sitemap submit)
const REDIRECT = 'http://localhost';

function consentUrl(c) {
  const p = new URLSearchParams({
    client_id: c.client_id,
    redirect_uri: REDIRECT,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline', // always return a refresh_token
    prompt: 'consent',      // force refresh_token even on re-consent
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

function loadClient() {
  if (!fs.existsSync(CLIENT_FILE)) {
    console.error('No client saved yet. Run:\n  node scripts/gsc-auth.cjs --new <clientId> <clientSecret>');
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(CLIENT_FILE, 'utf8'));
}

async function callback(codeUrl) {
  const c = loadClient();
  let code;
  try {
    const u = new URL(codeUrl);
    code = u.searchParams.get('code');
  } catch { code = null; }
  if (!code) {
    console.error('Could not find ?code= in that URL. Paste the FULL browser address\nfrom the localhost error page, e.g. http://localhost/?code=4%2F0...&scope=...');
    process.exit(1);
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: c.client_id,
      client_secret: c.client_secret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: REDIRECT,
    }),
  });
  const j = await res.json();
  if (!j.access_token) {
    console.error('Exchange failed:', JSON.stringify(j, null, 2).slice(0, 600));
    process.exit(1);
  }
  if (!j.refresh_token) {
    console.warn('!! No refresh_token in response — re-run --callback flow after a fresh consent.');
  }
  fs.mkdirSync(OPS, { recursive: true });
  fs.writeFileSync(TOKENS_FILE, JSON.stringify(j, null, 2));
  console.log('Tokens saved -> ops/gsc-oauth-tokens.json');
  console.log('refresh_token:', j.refresh_token ? 'YES (this is the forever key)' : 'MISSING');
  console.log('scope:', j.scope);
  console.log('\nSmoke test: listing sitemaps for', SITE, '...');
  const r = await fetch(`${HOST}/sites/${encodeURIComponent(SITE)}/sitemaps`, {
    headers: { Authorization: 'Bearer ' + j.access_token, 'x-goog-user-project': 'canopy-trove' },
  });
  const body = await r.text();
  console.log('sitemaps list ->', r.status);
  if (r.status === 200) {
    const list = JSON.parse(body);
    for (const s of list.sitemap || []) console.log(`  ${s.path} | errors=${s.errors} | lastSubmitted=${s.lastSubmitted}`);
    if (!(list.sitemap || []).length) console.log('  (none submitted yet — run scripts/gsc-sitemaps.cjs)');
  } else {
    console.log(body.slice(0, 300));
  }
  console.log('\nDone. Next: node scripts/gsc-sitemaps.cjs');
}

const argv = process.argv.slice(2);
if (argv[0] === '--new') {
  if (!argv[1] || !argv[2]) { console.error('Usage: --new <clientId> <clientSecret>'); process.exit(1); }
  fs.mkdirSync(OPS, { recursive: true });
  fs.writeFileSync(CLIENT_FILE, JSON.stringify({ client_id: argv[1], client_secret: argv[2] }, null, 2));
  console.log('Client saved -> ops/gsc-client.json\n');
  console.log('Open this URL, sign in as roszellbrantley02@gmail.com, click ADVANCED -> GO SO WEAK / Continue if warned (unverified app), then ALLOW:\n');
  console.log(consentUrl({ client_id: argv[1] }));
  console.log('\nThe browser will land on a "localhost refused to connect" error page.');
  console.log('Copy the FULL address bar URL and run:\n  node scripts/gsc-auth.cjs --callback "<that url>"');
} else if (argv[0] === '--url') {
  console.log(consentUrl(loadClient()));
} else if (argv[0] === '--callback') {
  callback(argv[1]).catch((e) => console.error('ERR', e.message));
} else {
  console.log('Usage:\n  --new <clientId> <clientSecret>\n  --url\n  --callback "<localhost redirect url>"');
}
