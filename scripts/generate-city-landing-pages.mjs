// scripts/generate-city-landing-pages.mjs
// Generates the /dispensaries/ city hub + one landing page per NY city with
// meaningful storefront coverage. Every city page lists its real storefronts
// (internal links), carries CollectionPage + ItemList + BreadcrumbList JSON-LD,
// and cross-links to neighbouring cities. Storefront counts and hours are pulled
// from the live enrichment feed so the pages never drift from the app.
//
// Shared head/header/footer, enrichment loading, schema helpers and sitemap
// building live in scripts/seo-shared.mjs.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSitemap,
  enrichRecords,
  escapeHtml,
  fetchEnrichmentMap,
  formatNumber,
  loadSeedRecords,
  renderShell,
  slugify,
} from './seo-shared.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const storefrontDataPath = path.join(
  repoRoot,
  'src',
  'data',
  'ocmVerifiedStorefrontRecords.generated.ts',
);
const publicPagesRoot = path.join(repoRoot, 'public-release-pages');
const cityPagesRoot = path.join(publicPagesRoot, 'dispensaries');
const mainSitemapPath = path.join(publicPagesRoot, 'sitemap.xml');
const SITE_ORIGIN = 'https://canopytrove.com';
const APP_ORIGIN = 'https://app.canopytrove.com';
const lastUpdated = new Date().toISOString().slice(0, 10);

// Minimum storefronts a city needs before it earns its own landing page.
const MIN_STOREFRONTS_FOR_CITY_PAGE = 2;

// Hand-written intros for the flagship cities (kept from the original set);
// auto-generated copy covers the long tail.
const CITY_INTROS = {
  'New York':
    'New York, NY has the deepest Canopy Trove coverage in the state — a block-by-block map of licensed dispensaries from Lower Manhattan to the outer boroughs. Use this page as your starting point for comparing verified storefronts before you open the live app.',
  Brooklyn:
    'Brooklyn has one of the strongest licensed-dispensary clusters in the country. This page gathers the OCM-verified storefronts across the borough so you can compare locations, hours, and licenses in one place before you head out.',
  Bronx:
    'Bronx storefront coverage is deep enough to support its own search landing page. The goal here is straightforward local intent: who is licensed, where they are, and how to get there.',
  Buffalo:
    'Buffalo anchors Canopy Trove’s Western New York coverage. This page is built for people looking for real licensed storefronts across Buffalo and the surrounding counties without wading through a generic national marketplace.',
  Rochester:
    'Rochester has enough verified storefront coverage to justify a direct city page. Licensed dispensaries, real details, and a clean jump into the live web app.',
  Albany:
    'Albany is the clearest capital-region entry point for the product. This page captures city-level search intent across Albany and the greater Capital District and routes that traffic into the real storefront experience.',
  Syracuse:
    'Syracuse rounds out the Central New York entry point, keeping the public story centered on licensed discovery and real storefront comparison across the region.',
};

function autoIntro(cityLabel, shortLabel, count) {
  return `Canopy Trove tracks ${formatNumber(count)} OCM-verified licensed ${count === 1 ? 'dispensary' : 'dispensaries'} in ${escapeHtml(cityLabel)}. Browse the verified storefronts below for real addresses and posted hours, or open the live web app for map view, reviews, and license verification.`;
}

function renderStoreCard(store) {
  const cityLabel = `${store.city}, ${store.state}`;
  const addressBits = [store.addressLine1, cityLabel, store.zip].filter(Boolean).join(' · ');
  const hoursLine =
    Array.isArray(store.hours) && store.hours.length && store.hours[0] !== 'Hours not published yet'
      ? `<span class="store-card-hours">Hours posted</span>`
      : `<span class="store-card-hours">Hours not yet posted</span>`;
  const siteLink = store.website
    ? `<a class="inline-link" href="${escapeHtml(store.website)}" rel="noopener nofollow ugc" target="_blank">Website</a>`
    : '';
  return `              <article class="store-card">
                <h3><a class="inline-link" href="/storefronts/${escapeHtml(store.id)}/">${escapeHtml(store.displayName)}</a></h3>
                <p class="store-card-address">${escapeHtml(addressBits)}</p>
                <p class="store-card-meta">${hoursLine}${siteLink ? ` · ${siteLink}` : ''}</p>
              </article>`;
}

// Single-dispensary towns don't earn their own city page (below
// MIN_STOREFRONTS_FOR_CITY_PAGE), which left their storefronts with ZERO
// inbound links — GSC bulk inspection showed all 57 "Discovered - currently
// not indexed" storefronts were orphaned this way. This section renders
// every one of them on the hub so the crawl graph reaches them.
function renderSingleStoreTownSection(storefronts) {
  const byCity = new Map();
  for (const record of storefronts) {
    if (!record.city) continue;
    if (!byCity.has(record.city)) byCity.set(record.city, []);
    byCity.get(record.city).push(record);
  }
  const solo = [...byCity.entries()]
    .filter(([, stores]) => stores.length < MIN_STOREFRONTS_FOR_CITY_PAGE)
    .sort((a, b) => a[0].localeCompare(b[0]));
  if (solo.length === 0) return '';

  const rows = solo
    .map(([city, stores]) => {
      const links = stores
        .map(
          (store) =>
            `<a class="inline-link" href="/storefronts/${escapeHtml(store.id)}/">${escapeHtml(store.displayName)}</a>`,
        )
        .join(', ');
      return `                <li><strong>${escapeHtml(city)}</strong> — ${links}</li>`;
    })
    .join('\n');

  const storeCount = solo.reduce((sum, [, stores]) => sum + stores.length, 0);
  return `        <section class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">Single-storefront towns</p>
              <h2>Towns with one licensed dispensary.</h2>
              <p>
                These ${formatNumber(solo.length)} towns have fewer than ${MIN_STOREFRONTS_FOR_CITY_PAGE} verified storefronts, so they don't get their own city page — but their dispensaries are fully verified. Each one has a real storefront page with address, hours, and license status.
              </p>
            </div>
            <div class="document-card">
              <div class="document-meta">${formatNumber(storeCount)} storefronts across ${formatNumber(solo.length)} towns</div>
              <div class="content-stack">
                <ul class="town-list">
${rows}
                </ul>
              </div>
            </div>
          </div>
        </section>`;
}

function renderCityCard(cityData) {
  const names = cityData.sampleNames.slice(0, 3).join(', ');
  return `              <a class="link-card" href="/dispensaries/${cityData.slug}/">
                <h3>${escapeHtml(cityData.shortLabel)}</h3>
                <p>Browse ${formatNumber(cityData.count)} licensed ${cityData.count === 1 ? 'dispensary' : 'dispensaries'} in ${escapeHtml(cityData.label)} with real hours, reviews, and storefront links.</p>
                <p><strong>Examples:</strong> ${escapeHtml(names)}</p>
                <span class="cta-text">Open ${escapeHtml(cityData.shortLabel)} page</span>
              </a>`;
}

function renderHubPage(cityPages, statewideTotal, cityCount, allStorefronts = []) {
  const cards = cityPages.map(renderCityCard).join('\n');
  const singleTownSection = renderSingleStoreTownSection(allStorefronts);
  const topCities = cityPages
    .slice(0, 20)
    .map(
      (cityPage) =>
        `<li><a class="inline-link" href="/dispensaries/${cityPage.slug}/">${escapeHtml(cityPage.label)}</a> — ${formatNumber(cityPage.count)} ${cityPage.count === 1 ? 'storefront' : 'storefronts'}</li>`,
    )
    .join('\n');

  const cityJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${SITE_ORIGIN}/dispensaries/`,
        url: `${SITE_ORIGIN}/dispensaries/`,
        name: 'Licensed Dispensaries in New York by City',
        description: `Browse ${formatNumber(statewideTotal)} OCM-verified licensed dispensaries across New York, organized by city.`,
        isPartOf: { '@type': 'WebSite', name: 'Canopy Trove', url: SITE_ORIGIN },
      },
      {
        '@type': 'ItemList',
        name: 'Canopy Trove city dispensary pages',
        numberOfItems: cityPages.length,
        itemListElement: cityPages.slice(0, 50).map((cityPage, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: `Licensed dispensaries in ${cityPage.label}`,
          url: `${SITE_ORIGIN}/dispensaries/${cityPage.slug}/`,
        })),
      },
    ],
  };

  const body = `        <section class="hero">
          <div class="container">
            <div class="hero-card">
              <div class="hero-copy">
                <p class="eyebrow">Browse by city</p>
                <h1>Licensed dispensaries in New York by city.</h1>
                <p>
                  Canopy Trove tracks ${formatNumber(statewideTotal)} OCM-verified storefronts across New York. These ${formatNumber(cityCount)} city pages create direct entry points for the places where coverage is strongest — each one lists the real licensed dispensaries with posted hours.
                </p>
                <div class="hero-actions">
                  <a class="button-primary" href="${APP_ORIGIN}">Open Live Web App</a>
                  <a class="button-secondary" href="/">Return Home</a>
                </div>
              </div>
              <div class="hero-grid">
                <div class="metric-tile">
                  <strong>${formatNumber(statewideTotal)} verified storefronts</strong>
                  <span>Current New York statewide storefront count from the OCM verification feed.</span>
                </div>
                <div class="metric-tile">
                  <strong>${formatNumber(cityCount)} city pages live</strong>
                  <span>Every city with meaningful licensed-dispensary coverage gets its own page.</span>
                </div>
                <div class="metric-tile">
                  <strong>Real storefronts, not filler</strong>
                  <span>Each page lists actual OCM-verified dispensaries with addresses and posted hours.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">City pages</p>
              <h2>Start with the places where the product already has depth.</h2>
              <p>
                Every city below clears the coverage bar for its own landing page, built from live storefront records.
              </p>
            </div>

            <div class="link-grid">
${cards}
            </div>
          </div>
        </section>

${singleTownSection}

        <section>
          <div class="container content-grid">
            <article class="document-card">
              <h2>How to use these pages</h2>
              <div class="document-meta">Updated: ${lastUpdated}</div>
              <div class="content-stack">
                <section class="section-card">
                  <h2>What the city hub is for</h2>
                  <p>
                    The city hub gives you a public entry point into every covered area in New York. Pick your city, see the licensed dispensaries with real addresses and hours, then jump into the live web app for map view, reviews, and license verification.
                  </p>
                </section>

                <section class="section-card">
                  <h2>What happens next</h2>
                  <p>
                    As new cities build enough depth, they automatically appear here. The app stays the product surface; these pages just make it easier to discover Canopy Trove from search.
                  </p>
                </section>
              </div>
            </article>

            <aside class="sidebar">
              <div class="sidebar-card">
                <h3>Current city coverage</h3>
                <ul>
${topCities}
                </ul>
              </div>

              <div class="sidebar-card">
                <h3>Next step</h3>
                <p>
                  Ready to browse the live data instead of the city summaries?
                </p>
                <p><a class="inline-link" href="${APP_ORIGIN}">Open the Canopy Trove web app</a></p>
              </div>
            </aside>
          </div>
        </section>`;

  return renderShell({
    title: 'Licensed Dispensaries in New York by City | Canopy Trove',
    description: `Browse ${formatNumber(statewideTotal)} OCM-verified licensed dispensaries across New York by city. Real storefronts, posted hours, and license verification for ${formatNumber(cityCount)} cities.`,
    canonical: `${SITE_ORIGIN}/dispensaries/`,
    body,
    jsonLd: JSON.stringify(cityJsonLd),
  });
}

function renderCityPage(cityPage, cityPages, statewideTotal) {
  const otherCities = cityPages
    .filter((otherCity) => otherCity.slug !== cityPage.slug)
    .slice(0, 24)
    .map(
      (otherCity) =>
        `                  <a href="/dispensaries/${otherCity.slug}/">${escapeHtml(otherCity.label)}</a>`,
    )
    .join('\n');

  const storeCards = cityPage.stores.map(renderStoreCard).join('\n');
  const intro = cityPage.intro;
  const cityBrowseLink = `${APP_ORIGIN}/browse?q=${encodeURIComponent(cityPage.shortLabel)}`;

  const cityJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${SITE_ORIGIN}/dispensaries/${cityPage.slug}/`,
        url: `${SITE_ORIGIN}/dispensaries/${cityPage.slug}/`,
        name: `Licensed Dispensaries in ${cityPage.label}`,
        description: cityPage.description,
        isPartOf: { '@type': 'WebSite', name: 'Canopy Trove', url: SITE_ORIGIN },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Dispensaries', item: `${SITE_ORIGIN}/dispensaries/` },
          { '@type': 'ListItem', position: 3, name: cityPage.label, item: `${SITE_ORIGIN}/dispensaries/${cityPage.slug}/` },
        ],
      },
      {
        '@type': 'ItemList',
        name: `Licensed dispensaries in ${cityPage.label}`,
        numberOfItems: Math.min(cityPage.stores.length, 60),
        itemListElement: cityPage.stores.slice(0, 60).map((store, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: `${store.displayName} — ${store.city}, ${store.state}`,
          url: `${SITE_ORIGIN}/storefronts/${store.id}/`,
        })),
      },
    ],
  };

  const body = `        <section class="hero">
          <div class="container">
            <div class="hero-card">
              <div class="hero-copy">
                <p class="eyebrow"><a class="inline-link" href="/dispensaries/">Dispensaries by city</a> / ${escapeHtml(cityPage.label)}</p>
                <h1>Licensed dispensaries in ${escapeHtml(cityPage.label)}.</h1>
                <p>
                  ${intro}
                </p>
                <div class="hero-actions">
                  <a class="button-primary" href="${escapeHtml(cityBrowseLink)}">Browse ${escapeHtml(cityPage.shortLabel)} in the Web App</a>
                  <a class="button-secondary" href="/dispensaries/">See all city pages</a>
                </div>
              </div>
              <div class="hero-grid">
                <div class="metric-tile">
                  <strong>${formatNumber(cityPage.count)} licensed ${cityPage.count === 1 ? 'dispensary' : 'dispensaries'}</strong>
                  <span>Current Canopy Trove count for ${escapeHtml(cityPage.label)} from the verified OCM storefront dataset.</span>
                </div>
                <div class="metric-tile">
                  <strong>${formatNumber(cityPage.withHours)} with posted hours</strong>
                  <span>Storefronts with current operating hours pulled from live data.</span>
                </div>
                <div class="metric-tile">
                  <strong>${cityPage.coverageShare}% of statewide coverage</strong>
                  <span>${escapeHtml(cityPage.shortLabel)} represents a meaningful share of the public New York storefront coverage tracked by Canopy Trove.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">Verified storefronts</p>
              <h2>Every licensed dispensary in ${escapeHtml(cityPage.label)}.</h2>
              <p>
                OCM-verified storefronts with real addresses. Click through for posted hours, license details, and directions — or open the live web app for map view and reviews.
              </p>
            </div>

            <div class="store-card-grid">
${storeCards}
            </div>
          </div>
        </section>

        <section>
          <div class="container content-grid">
            <article class="document-card">
              <h2>Visiting ${escapeHtml(cityPage.label)}</h2>
              <div class="document-meta">Updated: ${lastUpdated}</div>
              <div class="content-stack">
                <section class="section-card">
                  <h2>What you can check on each storefront</h2>
                  <ul>
                    <li>posted hours and whether the location appears open now</li>
                    <li>street address, zip code, and a direct Google Maps link</li>
                    <li>NY OCM license verification against the public dispensary registry</li>
                    <li>ratings, review counts, and real storefront details in the live app</li>
                  </ul>
                </section>

                <section class="section-card">
                  <h2>How this fits the bigger site</h2>
                  <p>
                    Canopy Trove currently tracks ${formatNumber(statewideTotal)} verified storefronts statewide. The city pages are the public search layer; the live web app is still where deeper browsing, storefront detail, and review exploration happen.
                  </p>
                </section>

                <section class="section-card">
                  <h2>Verify before you go</h2>
                  <p>
                    Once you walk in, the Verify tab in the live app cross-checks the shop license against the public OCM registry and resolves product QR codes to lab Certificate of Analysis details. Anonymous by default, no sign-in.
                  </p>
                </section>
              </div>
            </article>

            <aside class="sidebar">
              <div class="sidebar-card">
                <h3>Browse another city</h3>
                <div class="sidebar-list">
${otherCities}
                </div>
              </div>

              <div class="sidebar-card">
                <h3>Open the live app</h3>
                <p>
                  Want the real browse experience instead of the city summary?
                </p>
                <p><a class="inline-link" href="${escapeHtml(cityBrowseLink)}">Browse ${escapeHtml(cityPage.shortLabel)} in Canopy Trove</a></p>
              </div>
            </aside>
          </div>
        </section>`;

  return renderShell({
    title: `Licensed Dispensaries in ${cityPage.label} | Canopy Trove`,
    description: `Browse ${formatNumber(cityPage.count)} licensed ${cityPage.count === 1 ? 'dispensary' : 'dispensaries'} in ${cityPage.label}. Real OCM-verified storefronts with posted hours, addresses, and license verification on Canopy Trove.`,
    canonical: `${SITE_ORIGIN}/dispensaries/${cityPage.slug}/`,
    body,
    jsonLd: JSON.stringify(cityJsonLd),
  });
}

// ---- Static (non-city) pages that belong in the main sitemap ----
const STATIC_SITEMAP_PAGES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about/', changefreq: 'monthly', priority: '0.8' },
  { path: '/cannabis-tales/', changefreq: 'monthly', priority: '0.7' },
  { path: '/dispensaries/', changefreq: 'weekly', priority: '0.9' },
  { path: '/delivery/', changefreq: 'weekly', priority: '0.9' },
  { path: '/support/', changefreq: 'monthly', priority: '0.7' },
  { path: '/privacy/', changefreq: 'monthly', priority: '0.5' },
  { path: '/terms/', changefreq: 'monthly', priority: '0.5' },
  { path: '/community-guidelines/', changefreq: 'monthly', priority: '0.5' },
];

function buildCityPageSet(storefronts) {
  const byCity = new Map();
  for (const record of storefronts) {
    if (!record.city) continue;
    if (!byCity.has(record.city)) byCity.set(record.city, []);
    byCity.get(record.city).push(record);
  }

  const cityPages = [];
  const usedSlugs = new Set();
  for (const [city, stores] of byCity.entries()) {
    if (stores.length < MIN_STOREFRONTS_FOR_CITY_PAGE) continue;
    let slug = slugify(city);
    // Guard against slug collisions (different cities → same slug).
    let candidate = slug;
    let n = 2;
    while (usedSlugs.has(candidate)) {
      candidate = `${slug}-${n}`;
      n += 1;
    }
    usedSlugs.add(candidate);

    const sortedStores = [...stores].sort(
      (a, b) => (b.rating || 0) - (a.rating || 0) || a.displayName.localeCompare(b.displayName),
    );
    const withHours = sortedStores.filter(
      (s) => Array.isArray(s.hours) && s.hours.length && s.hours[0] !== 'Hours not published yet',
    ).length;

    cityPages.push({
      city,
      slug: candidate,
      label: `${city}, ${stores[0].state || 'NY'}`,
      shortLabel: city,
      count: stores.length,
      withHours,
      intro: CITY_INTROS[city] || autoIntro(`${city}, ${stores[0].state || 'NY'}`, city, stores.length),
      description: `Browse ${formatNumber(stores.length)} licensed ${stores.length === 1 ? 'dispensary' : 'dispensaries'} in ${city}, ${stores[0].state || 'NY'}. Real OCM-verified storefronts with posted hours, addresses, and license verification.`,
      sampleNames: [...new Set(stores.map((s) => s.displayName))].slice(0, 8),
      stores: sortedStores,
    });
  }

  cityPages.sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
  for (const cp of cityPages) {
    cp.coverageShare = Math.max(1, Math.round((cp.count / storefronts.length) * 100));
  }
  return cityPages;
}

function writeCitySitemap(cityPages, today) {
  const cityEntries = cityPages.map((cp) => ({
    loc: `${SITE_ORIGIN}/dispensaries/${cp.slug}/`,
    lastmod: today,
    changefreq: 'weekly',
    priority: cp.count >= 10 ? '0.8' : '0.7',
  }));
  const staticEntries = STATIC_SITEMAP_PAGES.map((p) => ({
    loc: `${SITE_ORIGIN}${p.path}`,
    lastmod: today,
    changefreq: p.changefreq,
    priority: p.priority,
  }));
  // Merge, de-dupe by loc, keep hub + cities + statics.
  const seen = new Set();
  const merged = [];
  for (const entry of [...staticEntries, ...cityEntries]) {
    if (seen.has(entry.loc)) continue;
    seen.add(entry.loc);
    merged.push(entry);
  }
  writeFileSync(mainSitemapPath, buildSitemap(merged), 'utf8');
  return merged.length;
}

async function main() {
  const seed = loadSeedRecords(storefrontDataPath);
  const { map } = await fetchEnrichmentMap();
  const storefronts = enrichRecords(seed, map);
  const statewideTotal = storefronts.length;

  const cityPages = buildCityPageSet(storefronts);
  if (cityPages.length === 0) {
    throw new Error('No city pages to generate — refusing to write an empty hub.');
  }

  mkdirSync(cityPagesRoot, { recursive: true });

  // Hub
  const hubHtml = renderHubPage(cityPages, statewideTotal, cityPages.length, storefronts);
  writeFileSync(path.join(cityPagesRoot, 'index.html'), hubHtml, 'utf8');

  // Clean stale city dirs that are no longer generated (preserve nothing but
  // known city slugs; index.html is the hub, handled separately).
  const desiredSlugs = new Set(cityPages.map((cp) => cp.slug));
  let removedStale = 0;
  for (const entry of readdirSafe(cityPagesRoot)) {
    const full = path.join(cityPagesRoot, entry);
    if (!statSafe(full)?.isDirectory()) continue;
    if (!desiredSlugs.has(entry)) {
      rmSafe(full);
      removedStale += 1;
    }
  }

  for (const cityPage of cityPages) {
    const cityDir = path.join(cityPagesRoot, cityPage.slug);
    mkdirSync(cityDir, { recursive: true });
    writeFileSync(path.join(cityDir, 'index.html'), renderCityPage(cityPage, cityPages, statewideTotal), 'utf8');
  }

  const today = new Date().toISOString().slice(0, 10);
  const sitemapCount = writeCitySitemap(cityPages, today);

  const totalStoreLinks = cityPages.reduce((sum, cp) => sum + cp.stores.length, 0);
  console.log(
    `Generated ${cityPages.length} city pages + hub in ${cityPagesRoot} (${removedStale} stale dirs removed).`,
  );
  console.log(`  ${formatNumber(totalStoreLinks)} storefront links across city pages.`);
  console.log(`  Refreshed sitemap.xml with ${sitemapCount} URLs.`);
}

// Minimal fs helpers (avoid extra imports at top for the few we need).
import { readdirSync, statSync, rmSync } from 'node:fs';
function readdirSafe(dir) {
  try { return readdirSync(dir); } catch { return []; }
}
function statSafe(p) {
  try { return statSync(p); } catch { return null; }
}
function rmSafe(p) {
  try { rmSync(p, { recursive: true, force: true }); } catch { /* ignore */ }
}

main();
