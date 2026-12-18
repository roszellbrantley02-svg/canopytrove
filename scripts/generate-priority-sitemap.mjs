/**
 * generate-priority-sitemap.mjs — sitemap-priority.xml with the top ~100 URLs.
 *
 * Why: GSC's Page Indexing help recommends submitting a sitemap of ONLY your
 * most important pages to speed validation when a large catalog sits mostly
 * "crawled/discovered - currently not indexed". 453/871 URLs were in that
 * bucket after the Dec 18 resubmit; a 100-URL priority feed gives Google a
 * crawl-shortlist to re-process first.
 *
 * Selection: static pages + all 94 city pages by storefront count + top
 * storefronts by rating/reviewCount (deepest content), capped at MAX_URLS.
 *
 * Output: public-release-pages/sitemap-priority.xml
 * Submit: node scripts/gsc-sitemaps.cjs (it reads SITEMAPS from its own list —
 * add this feed there) or `firebase deploy` picks it up automatically.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const publicPagesRoot = path.join(repoRoot, 'public-release-pages');
const seedPath = path.join(repoRoot, 'src', 'data', 'ocmVerifiedStorefrontRecords.generated.ts');
const SITE_ORIGIN = 'https://canopytrove.com';
const MAX_URLS = 100;
const today = new Date().toISOString().slice(0, 10);

// Parse id/city/rating from the generated TS seed (same regex approach used
// for the orphan analysis — records use single quotes).
const src = readFileSync(seedPath, 'utf8');
const records = [];
// Records use single quotes and contain a nested coordinates object, so
// match on the id line and take a fixed window after it.
const idRe = /id:\s*'(ocm-[^']+)'/g;
let m;
while ((m = idRe.exec(src)) !== null) {
  const block = src.slice(m.index, m.index + 1200);
  const city = /city:\s*'([^']+)'/.exec(block)?.[1] ?? '';
  const rating = parseFloat(/rating:\s*([\d.]+)/.exec(block)?.[1] ?? '0');
  const reviews = parseInt(/reviewCount:\s*(\d+)/.exec(block)?.[1] ?? '0', 10);
  const verified = /isVerified:\s*true/.test(block);
  records.push({ id: m[1], city, rating, reviews, verified });
}
console.log(`seed: ${records.length} storefront records`);

function slugify(city) {
  return city.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const entries = [];

// 1) Static pages — everything a human lands on first.
const statics = [
  ['/', '1.0', 'daily'],
  ['/delivery/', '0.9', 'weekly'],
  ['/dispensaries/', '0.9', 'weekly'],
  ['/events/', '0.8', 'weekly'],
  ['/about/', '0.7', 'monthly'],
];
for (const [p, pr, freq] of statics) {
  entries.push({ loc: `${SITE_ORIGIN}${p}`, priority: pr, changefreq: freq });
}

// 2) City pages — all 94, ordered by storefront count (dir mtime is useless,
// so count links on each city page's own file instead).
const citiesRoot = path.join(publicPagesRoot, 'dispensaries');
const cityCounts = [];
const { readdirSync } = await import('node:fs');
for (const dir of readdirSync(citiesRoot)) {
  const file = path.join(citiesRoot, dir, 'index.html');
  let html = '';
  try { html = readFileSync(file, 'utf8'); } catch { continue; }
  const count = (html.match(/storefronts\/ocm-[0-9a-z-]+\//g) ?? []).length;
  const label = /<title>[^|]*\|/.exec(html)?.[0]?.replace(/<title>|\s*\|/, '').trim() ?? dir;
  cityCounts.push({ slug: dir, count, label });
}
cityCounts.sort((a, b) => b.count - a.count);
// Reserve ~40 slots for storefronts: statics(5) + best 40 cities + 55 stores.
const MAX_CITY_ENTRIES = 40;
const MAX_STOREFRONT_ENTRIES = 55;
console.log(`cities: ${cityCounts.length} (top: ${cityCounts[0]?.slug} ${cityCounts[0]?.count})`);
for (const c of cityCounts.slice(0, MAX_CITY_ENTRIES)) {
  entries.push({
    loc: `${SITE_ORIGIN}/dispensaries/${c.slug}/`,
    priority: c.count >= 20 ? '0.9' : c.count >= 5 ? '0.8' : '0.7',
    changefreq: 'weekly',
  });
}

// 3) Top storefronts — seed ratings are all 0 (OCM feed has none), so rank by
// depth signals instead: verified + city already has a city page (deeper
// coverage = more enrichment data) + alphabetical. Cities with the most
// storefronts first, then store name — deterministic and favors rich pages.
const cityDepth = new Map();
for (const r of records) cityDepth.set(r.city, (cityDepth.get(r.city) ?? 0) + 1);
const topStores = [...records]
  .filter((r) => r.verified)
  .sort(
    (a, b) =>
      (cityDepth.get(b.city) ?? 0) - (cityDepth.get(a.city) ?? 0) ||
      a.city.localeCompare(b.city) ||
      a.id.localeCompare(b.id),
  )
  .slice(0, MAX_STOREFRONT_ENTRIES);
for (const s of topStores) {
  entries.push({
    loc: `${SITE_ORIGIN}/storefronts/${s.id}/`,
    priority: '0.7',
    changefreq: 'weekly',
  });
}

// Trim to MAX_URLS (statics + best cities first, then storefronts).
const seen = new Set();
const finalEntries = [];
for (const e of entries) {
  if (seen.has(e.loc)) continue;
  seen.add(e.loc);
  finalEntries.push(e);
  if (finalEntries.length >= MAX_URLS) break;
}

// 4) Cap storefronts so total stays at MAX: if we went over via cities, trim
// storefront entries (they're last).
const urlXml = finalEntries
  .map(
    (e) => `  <url>
    <loc>${e.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`,
  )
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlXml}
</urlset>
`;

const outPath = path.join(publicPagesRoot, 'sitemap-priority.xml');
writeFileSync(outPath, xml, 'utf8');
const counts = {
  static: finalEntries.filter((e) => !e.loc.includes('/dispensaries/') && !e.loc.includes('/storefronts/')).length,
  city: finalEntries.filter((e) => e.loc.includes('/dispensaries/')).length,
  store: finalEntries.filter((e) => e.loc.includes('/storefronts/')).length,
};
console.log(`wrote ${outPath}`);
console.log(`  ${finalEntries.length} URLs: ${counts.static} static, ${counts.city} cities, ${counts.store} storefronts`);
