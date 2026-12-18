#!/usr/bin/env node
/**
 * gsc-audit.cjs — Search Console diagnostics for canopytrove.com.
 * 1) Search Analytics: queries/pages/clicks/impressions + index coverage proxy
 * 2) URL Inspection: sample URLs across page types -> GSC index status
 * Reuses the OAuth token plumbing from gsc-sitemaps.cjs.
 *
 * Usage:
 *   node scripts/gsc-audit.cjs            # full audit
 *   node scripts/gsc-audit.cjs --analytics-only
 *   node scripts/gsc-audit.cjs --inspect-only
 */
const fs = require('fs');
const path = require('path');
const { JWT } = require('../backend/node_modules/google-auth-library');

const SITE = 'sc-domain:canopytrove.com';
const HOST = 'https://searchconsole.googleapis.com';
const OPS = path.join(__dirname, '..', 'ops');
const TOKENS_FILE = path.join(OPS, 'gsc-oauth-tokens.json');
const CLIENT_FILE = path.join(OPS, 'gsc-client.json');
const KEY_CANDIDATES = [
  process.env.GSC_SA_KEY,
  'C:/Users/eleve/AppData/Local/Temp/gsc-bot-key.json',
].filter(Boolean);

async function getToken() {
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
    } catch {}
  }
  const KEY = KEY_CANDIDATES.find((p) => fs.existsSync(p));
  if (KEY) {
    const client = new JWT({
      keyFile: KEY,
      scopes: ['https://www.googleapis.com/auth/webmasters.readonly'],
    });
    const tok = await client.getAccessToken();
    if (tok.token) return tok.token;
  }
  throw new Error('No token: neither OAuth tokens nor SA key available.');
}

async function gsc(pathname, token, body) {
  const res = await fetch(HOST + pathname, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'x-goog-user-project': 'canopy-trove',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(pathname.split('?')[0] + ' -> ' + res.status + ': ' + text.slice(0, 200));
  }
  return res.json();
}

async function analytics(token, label, dimensions, extra = {}) {
  const end = new Date();
  const start = new Date(end.getTime() - 28 * 86400e3);
  const body = {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    dimensions,
    dimensionFilterGroups: extra.filters ?? [],
    rowLimit: extra.rowLimit ?? 25,
    ...extra.rest,
  };
  try {
    const j = await gsc('/webmasters/v3/sites/' + encodeURIComponent(SITE) + '/searchAnalytics/query', token, body);
    console.log('\n=== ' + label + ' (' + body.startDate + ' -> ' + body.endDate + ') ===');
    if (!j.rows || !j.rows.length) { console.log('  (no data)'); return; }
    for (const r of j.rows) {
      console.log('  ' + r.keys.join(' | ').slice(0, 110) + '  ->  clicks=' + r.clicks + ' impr=' + r.impressions + ' pos=' + r.position.toFixed(1));
    }
  } catch (e) {
    console.log('\n=== ' + label + ' FAILED ===\n  ' + e.message);
  }
}

async function inspect(token, url) {
  try {
    const j = await gsc('/v1/urlInspection/index:inspect', token, { inspectionUrl: url, siteUrl: SITE });
    const result = j.inspectionResult;
    const insp = result?.indexStatusResult ?? {};
    const cover = result?.coverageState ?? '?';
    const robots = result?.robotsTxtState ?? '?';
    const userCanonical = result?.userCanonical ?? '?';
    const fetched = result?.fetchState ?? '?';
    const googleCanonical = insp.googleCanonical ?? '?';
    const indexing = insp.indexingState ?? '?';
    const verdict = j.urlInspectionResult?.inspectionResultLink ? '' : '';
    let verdictShort = '';
    const raw = result?.verdict;
    if (raw) verdictShort = raw;
    console.log('  ' + url.replace('https://canopytrove.com', '') .slice(0, 60).padEnd(62));
    console.log('    coverage=' + cover + ' | indexing=' + indexing + ' | robots=' + robots + ' | fetch=' + fetched);
    console.log('    userCanonical=' + String(userCanonical).replace('https://canopytrove.com','').slice(0,55) + ' | googleCanonical=' + String(googleCanonical).replace('https://canopytrove.com','').slice(0,55) + ' | verdict=' + verdictShort);
  } catch (e) {
    console.log('  ' + url.slice(0, 70) + '\n    FAILED: ' + e.message.slice(0, 150));
  }
}


async function bulkInspect(token, urls) {
  // NOTE: no true bulk endpoint exists — inspection is 1 URL/call, quota
  // 2000/day. Chunked with a small delay to stay under the per-minute cap.
  // Concurrency-limited pool: ~8 in flight, retry on 429, 2000/day quota is
  // fine for 871 URLs. Progress + result count printed periodically.
  const results = [];
  let done = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function inspectOne(url, attempt = 0) {
    try {
      const res = await fetch(`${HOST}/v1/urlInspection/index:inspect`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-Goog-User-Project': 'canopy-trove',
        },
        body: JSON.stringify({ inspectionUrl: url, siteUrl: SITE }),
      });
      if (res.ok) {
        const j = await res.json();
        const ir = j.inspectionResult ?? j;
        ir.__url = url; // attach the url we asked about (response has none)
        return ir;
      }
      if (res.status === 429 && attempt < 4) {
        await sleep(2000 * (attempt + 1));
        return inspectOne(url, attempt + 1);
      }
      if (res.status >= 500 && attempt < 2) {
        await sleep(1500);
        return inspectOne(url, attempt + 1);
      }
      return { inspectionUrl: url, __error: res.status };
    } catch (e) {
      if (attempt < 2) {
        await sleep(1500);
        return inspectOne(url, attempt + 1);
      }
      return { inspectionUrl: url, __error: e.message };
    }
  }
  const pool = [...urls];
  const workers = Array.from({ length: 8 }, async () => {
    while (pool.length) {
      const url = pool.shift();
      if (!url) break;
      results.push(await inspectOne(url));
      done++;
      if (done % 25 === 0) process.stdout.write(`\r  inspecting ${done}/${urls.length}`);
    }
  });
  await Promise.all(workers);
  console.log('');
  return results;
}

async function _bulkInspectOld(token, urls) {
  const res = await fetch(`${HOST}/v1/urlInspection/index:bulkInspect`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Goog-User-Project': 'canopy-trove',
    },
    body: JSON.stringify({ inspectionUrls: urls }),
  });
  if (!res.ok) {
    console.error('bulkInspect HTTP', res.status, (await res.text()).slice(0, 400));
    return [];
  }
  const json = await res.json();
  return json.inspectionResults ?? [];
}

async function modeBulk(token) {
  // Pull every URL from all three sitemaps + app sitemap.
  const feeds = [
    'https://canopytrove.com/sitemap.xml',
    'https://canopytrove.com/sitemap-storefronts.xml',
    'https://canopytrove.com/sitemap-events.xml',
    'https://canopytrove.com/sitemap-priority.xml',
    'https://app.canopytrove.com/sitemap.xml',
  ];
  const urls = [];
  for (const feed of feeds) {
    try {
      const res = await fetch(feed);
      const xml = await res.text();
      const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      urls.push(...locs);
      console.log(`feed ${feed} -> ${locs.length} urls`);
    } catch (e) {
      console.error(`feed ${feed} failed:`, e.message);
    }
  }
  const unique = [...new Set(urls)];
  console.log(`bulk inspecting ${unique.length} unique urls...`);

  const results = await bulkInspect(token, unique);
  console.log(`got ${results.length} results\n`);

  // Aggregate: verdict + coverageState. inspect() wraps differently than
  // bulkInspect did — handle both shapes.
  const byVerdict = new Map();
  const byCoverage = new Map();
  const problems = [];
  for (const item of results) {
    // item is { indexStatusResult, __url } (we attached __url in inspectOne)
    const status = item.indexStatusResult ?? item.inspectionResult?.indexStatusResult ?? item ?? {};
    const url = item.__url ?? item.inspectionUrl ?? status.inspectionUrl ?? item.url ?? '?';
    const verdict = status.verdict ?? (status.__error ? `HTTP_${status.__error}` : 'UNKNOWN');
    const coverage = status.coverageState ?? 'UNKNOWN';
    byVerdict.set(verdict, (byVerdict.get(verdict) ?? 0) + 1);
    byCoverage.set(coverage, (byCoverage.get(coverage) ?? 0) + 1);
    const ok = coverage === 'Submitted and indexed';
    if (!ok) {
      problems.push({
        url,
        verdict,
        coverage,
        indexing: status.indexingState,
        googleCanonical: status.googleCanonical,
        userCanonical: status.userCanonical,
        robots: status.robotsTxtState,
        lastCrawl: status.lastCrawlTime,
        error: status.__error,
      });
    }
  }

  console.log('=== VERDICT DISTRIBUTION ===');
  for (const [k, v] of [...byVerdict].sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(28)} ${v}`);
  console.log('\n=== COVERAGE STATE DISTRIBUTION ===');
  for (const [k, v] of [...byCoverage].sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(28)} ${v}`);

  console.log(`\n=== NON-OK URLS (${problems.length}) ===`);
  for (const p of problems.slice(0, 80)) {
    console.log(`  [${p.verdict}] ${p.coverage} | ${p.url.replace(/^https:\/\//, '')}`);
    if (p.googleCanonical && p.userCanonical && p.googleCanonical !== p.userCanonical) {
      console.log(`      canonical MISMATCH: google=${p.googleCanonical} user=${p.userCanonical}`);
    }
  }
  if (problems.length > 80) console.log(`  ... +${problems.length - 80} more`);

  // Save full JSON for later analysis
  require('fs').writeFileSync(
    require('path').join(__dirname, '..', 'ops', 'gsc-bulk-inspect.json'),
    JSON.stringify(problems, null, 1),
  );
  console.log('\nfull list saved to ops/gsc-bulk-inspect.json');
}

async function main() {
  const token = await getToken();
  console.log('token ok');
  const mode = process.argv[2]; // undefined | 'bulk'
  const onlyAnalytics = process.argv.includes('--analytics-only') || mode === 'bulk';
  const onlyInspect = process.argv.includes('--inspect-only') || mode === 'bulk';

  if (mode === 'bulk') {
    await modeBulk(token);
  }

  if (!onlyInspect && mode !== 'bulk') {
    await analytics(token, 'QUERIES (top 25 by impressions)', ['query']);
    await analytics(token, 'PAGES (top 25)', ['page'], { rowLimit: 25 });
    await analytics(token, 'DELIVERY pages', ['page'], {
      filters: [{ dimension: 'page', operator: 'contains', expression: '/delivery' }],
    });
    await analytics(token, 'COUNTRY', ['country'], { rowLimit: 8 });
    await analytics(token, 'DEVICE', ['device']);
  }

  if (!onlyAnalytics) {
    console.log('\n=== URL INSPECTION (samples) ===');
    const samples = [
      'https://canopytrove.com/',
      'https://canopytrove.com/delivery/',
      'https://canopytrove.com/dispensaries/',
      'https://canopytrove.com/dispensaries/brooklyn/',
      'https://canopytrove.com/storefronts/ocm-14904-elmira-holy-smokes/',
      'https://canopytrove.com/storefronts/ocm-10923-garnerville-202-cannabis-co/',
      'https://canopytrove.com/events/',
      'https://canopytrove.com/about/',
      'https://canopytrove.com/privacy/',
    ];
    for (const u of samples) {
      await inspect(token, u);
      await new Promise((r) => setTimeout(r, 1200)); // inspect quota is stingy
    }
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
