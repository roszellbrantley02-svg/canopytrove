/**
 * Generates the delivery landing page at public-release-pages/delivery/index.html.
 *
 * Targets "weed delivery near me" / "cannabis delivery" queries by rendering a
 * crawlable, keyword-rich page backed by the live storefront-summaries API
 * (supportsDelivery === true). Each delivery-enabled shop gets a card with an
 * "Order delivery" CTA pointing at its menuUrl (utm-tagged) and a cross-link to
 * the existing /storefronts/{slug}/ page for license verification + hours.
 *
 * Data source: same public API the other generators use via seo-shared.mjs, so
 * no Firestore credentials are needed — just network.
 *
 * Usage:
 *   node scripts/generate-delivery-landing-page.mjs
 *   node scripts/generate-delivery-landing-page.mjs --limit=60
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  enrichRecords,
  escapeHtml,
  fetchEnrichmentMap,
  formatNumber,
  loadSeedRecords,
  renderShell,
  todayDateString,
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
const deliveryDir = path.join(publicPagesRoot, 'delivery');
const mainSitemapPath = path.join(publicPagesRoot, 'sitemap.xml');

const SITE_ORIGIN = 'https://canopytrove.com';
const APP_ORIGIN = 'https://app.canopytrove.com';
const OG_IMAGE = 'https://canopytrove.com/media/og-image.png';
const DELIVERY_PAGE_PATH = '/delivery/';

function slugFor(record) {
  return record.id;
}

function buildAddressLine(record) {
  return [record.addressLine1, record.city, record.state, record.zip]
    .filter(Boolean)
    .join(', ');
}

function orderHref(menuUrl) {
  try {
    const url = new URL(menuUrl);
    url.searchParams.set('utm_source', 'canopytrove');
    url.searchParams.set('utm_medium', 'seo-delivery');
    url.searchParams.set('utm_campaign', 'delivery_landing');
    return url.toString();
  } catch {
    return menuUrl;
  }
}

function renderDeliveryCard(record) {
  const slug = slugFor(record);
  const cityLabel = [record.city, record.state].filter(Boolean).join(', ');
  const rating =
    record.rating > 0 && record.reviewCount > 0
      ? `<p class="text-muted">${record.rating.toFixed(1)} &#9733; &middot; ${formatNumber(record.reviewCount)} review${record.reviewCount === 1 ? '' : 's'}</p>`
      : '';
  return `              <article class="delivery-card">
                <div class="delivery-card-body">
                  <h3><a class="inline-link" href="/storefronts/${escapeHtml(slug)}/">${escapeHtml(record.displayName)}</a></h3>
                  <p class="text-muted">${escapeHtml(cityLabel)}</p>
                  <p class="text-muted">${escapeHtml(buildAddressLine(record))}</p>
                  ${rating}
                </div>
                <div class="delivery-card-actions">
                  <a class="button-primary" href="${escapeHtml(orderHref(record.menuUrl))}" rel="noopener nofollow ugc" target="_blank">Order delivery</a>
                  <a class="button-secondary" href="/storefronts/${escapeHtml(slug)}/">Verify license</a>
                </div>
              </article>`;
}

function renderDeliveryPage(records) {
  const canonical = `${SITE_ORIGIN}${DELIVERY_PAGE_PATH}`;
  const total = records.length;
  const cities = new Set(records.map((r) => r.city).filter(Boolean)).size;
  const countLabel = `${total} licensed ${total === 1 ? 'dispensary' : 'dispensaries'}`;
  const cityLabel = `${cities} ${cities === 1 ? 'city' : 'cities'}`;

  const title = `Weed Delivery Near You — Order From ${formatNumber(total)} Licensed NY Dispensaries | Canopy Trove`;
  const description = `Find licensed cannabis delivery near you in New York. ${formatNumber(total)} OCM-verified dispensaries delivering to your door — order straight from each shop's menu. No markups, verified licenses, adults 21+.`;

  const cards = records.map(renderDeliveryCard).join('\n');

  const body = `        <section class="hero">
          <div class="container">
            <div class="hero-card">
              <div class="hero-copy">
                <p class="eyebrow"><a class="inline-link" href="/dispensaries/">Dispensaries</a> / Delivery</p>
                <h1>Cannabis delivery near you in New York</h1>
                <p>
                  Skipping the drive? These are New York Office of Cannabis Management&#8209;verified
                  dispensaries that deliver to your door. Tap <strong>Order delivery</strong> to go straight
                  to the shop's own menu — your order comes from a licensed dispensary, not a middleman.
                </p>
                <p class="text-muted">${escapeHtml(countLabel)} &middot; ${escapeHtml(cityLabel)} &middot; Verified against the OCM public registry &middot; Updated ${todayDateString()}</p>
                <div class="hero-actions">
                  <a class="button-primary" href="#delivery-list">Browse delivery dispensaries</a>
                  <a class="button-secondary" href="${APP_ORIGIN}">Open Web App</a>
                </div>
              </div>
              <div class="hero-grid">
                <div class="metric-tile">
                  <strong>${escapeHtml(formatNumber(total))} Delivering</strong>
                  <span>Licensed NY dispensaries offering home delivery, live in the Canopy Trove registry.</span>
                </div>
                <div class="metric-tile">
                  <strong>Licensed only</strong>
                  <span>Every shop cross-referenced against the OCM public dispensary registry.</span>
                </div>
                <div class="metric-tile">
                  <strong>Order direct</strong>
                  <span>Delivery links open each dispensary's own menu — no third&#8209;party markups.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="delivery-list" class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">Delivery dispensaries</p>
              <h2>Order cannabis delivery from a licensed NY dispensary</h2>
              <p>Tap a shop to open its menu and order delivery, or verify its license and hours first.</p>
            </div>
            <div class="delivery-grid">
${cards}
            </div>
          </div>
        </section>

        <section>
          <div class="container content-grid">
            <article class="document-card">
              <h2>About cannabis delivery in New York</h2>
              <div class="document-meta">Updated: ${todayDateString()}</div>
              <p>
                Many New York cannabis dispensaries now offer delivery to adults 21 and older with a valid
                ID. Delivery windows, minimums, and fees are set by each shop, and orders are fulfilled
                directly from the licensed dispensary. Canopy Trove lists only shops that appear in the
                OCM public dispensary registry, so you always know the source is licensed.
              </p>
              <p>
                Tap <strong>Order delivery</strong> on any card above to open that dispensary's own menu
                and place your order. Every listing links back to its verified Canopy Trove storefront for
                the license ID, current hours, address, and directions.
              </p>
            </article>
            <aside class="sidebar">
              <div class="sidebar-card">
                <h3>Find more near you</h3>
                <p>Browse every licensed dispensary by city, or open the live app for maps, reviews, and product scans.</p>
                <p><a class="inline-link" href="/dispensaries/">All NY dispensary cities</a></p>
                <p><a class="inline-link" href="${APP_ORIGIN}">Open the Canopy Trove web app</a></p>
              </div>
              <div class="sidebar-card">
                <h3>Verify any license</h3>
                <p>Every dispensary is cross&#8209;referenced against the New York Office of Cannabis Management public dispensary registry.</p>
                <p><a class="inline-link" href="https://cannabis.ny.gov/dispensary-location-verification" rel="noopener" target="_blank">View OCM verification source</a></p>
              </div>
              <div class="sidebar-card">
                <h3>Adults only, where lawful</h3>
                <p>Canopy Trove is licensed&#8209;discovery only. We do not sell or deliver cannabis ourselves — delivery is fulfilled by each licensed dispensary. Adults 21+ with a valid ID.</p>
              </div>
            </aside>
          </div>
        </section>

${renderFaqSection()}`;

  return renderShell({
    title,
    description,
    canonical,
    body,
    ogImage: OG_IMAGE,
    jsonLd: JSON.stringify(buildSchema(records, canonical)),
  });
}

const FAQ_PAIRS = [
  ['Is cannabis delivery legal in New York?', 'Yes. New York OCM-licensed dispensaries and the licensed delivery carriers that serve them may deliver cannabis to adults 21 and older with a valid government ID. Each dispensary sets its own delivery area, minimums, and fees.'],
  ['How do I order delivery from a licensed dispensary?', "Open any dispensary on this page and tap Order delivery. It takes you to that shop's own menu where you place the order directly. Every listing also links to its verified Canopy Trove storefront for the license ID, hours, and address."],
  ['Does Canopy Trove deliver cannabis?', 'Canopy Trove is licensed-discovery only. We help you find licensed NY dispensaries that deliver and link straight to their menus — the dispensary fulfills and delivers the order itself.'],
  ['Are the dispensaries on this list actually licensed?', 'Yes. Every shop is cross-referenced against the New York Office of Cannabis Management public dispensary registry and refreshed hourly. Tap Verify license on any card to see its registry ID.'],
];

function renderFaqSection() {
  const items = FAQ_PAIRS.map(
    ([q, a]) => `              <article class="section-card">
                <h3>${escapeHtml(q)}</h3>
                <p>${escapeHtml(a)}</p>
              </article>`,
  ).join('\n');
  return `        <section class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">Common questions</p>
              <h2>Cannabis delivery, answered</h2>
            </div>
            <div class="content-stack">
${items}
            </div>
          </div>
        </section>`;
}

function buildSchema(records, canonical) {
  const itemListElements = records.slice(0, 40).map((r, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: r.displayName,
    url: `${SITE_ORIGIN}/storefronts/${slugFor(r)}/`,
  }));
  const faqEntities = FAQ_PAIRS.map(([name, text]) => ({
    '@type': 'Question',
    name,
    acceptedAnswer: { '@type': 'Answer', text },
  }));

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: 'Cannabis delivery near you in New York',
        description: "Licensed New York dispensaries offering home delivery. Order direct from each shop's menu.",
        isPartOf: { '@type': 'WebSite', name: 'Canopy Trove', url: SITE_ORIGIN },
        breadcrumb: { '@id': `${canonical}#breadcrumbs` },
        mainEntity: { '@id': `${canonical}#itemlist` },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumbs`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Dispensaries', item: `${SITE_ORIGIN}/dispensaries/` },
          { '@type': 'ListItem', position: 3, name: 'Delivery' },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${canonical}#itemlist`,
        name: 'Licensed NY dispensaries with delivery',
        numberOfItems: records.length,
        itemListElement: itemListElements,
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonical}#faq`,
        mainEntity: faqEntities,
      },
    ],
  };
}

function upsertDeliverySitemapEntry() {
  let xml = '';
  try {
    xml = readFileSync(mainSitemapPath, 'utf8');
  } catch {
    return 0;
  }
  const loc = `${SITE_ORIGIN}${DELIVERY_PAGE_PATH}`;
  const today = todayDateString();
  if (xml.includes(loc)) {
    const updated = xml.replace(
      /(<loc>[^<]*\/delivery\/<\/loc>\s*<lastmod>)[^<]*(<\/lastmod>)/,
      `$1${today}$2`,
    );
    writeFileSync(mainSitemapPath, updated, 'utf8');
    return 1;
  }
  const entry = `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n  </url>\n`;
  const idx = xml.lastIndexOf('</urlset>');
  if (idx === -1) return 0;
  writeFileSync(mainSitemapPath, `${xml.slice(0, idx)}${entry}${xml.slice(idx)}`, 'utf8');
  return 1;
}

async function main() {
  const seedRecords = loadSeedRecords(storefrontDataPath);
  if (!seedRecords.length) throw new Error('No seed records found.');

  const { map, live } = await fetchEnrichmentMap();
  const enriched = enrichRecords(seedRecords, map);

  const withDelivery = enriched
    .map((r) => {
      const live0 = map.get(r.id);
      if (live0) {
        r.supportsDelivery = live0.supportsDelivery === true;
        if (live0.menuUrl) r.menuUrl = live0.menuUrl;
      }
      return r;
    })
    .filter((r) => r.supportsDelivery === true && typeof r.menuUrl === 'string' && r.menuUrl.length);

  const sorted = withDelivery.sort(
    (a, b) =>
      (b.rating || 0) - (a.rating || 0) ||
      (b.reviewCount || 0) - (a.reviewCount || 0) ||
      (a.displayName || '').localeCompare(b.displayName || ''),
  );

  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number.parseInt(limitArg.split('=')[1], 10) : sorted.length;
  const target = sorted.slice(0, Math.max(0, Math.min(limit, sorted.length)));

  mkdirSync(deliveryDir, { recursive: true });
  writeFileSync(path.join(deliveryDir, 'index.html'), renderDeliveryPage(target), 'utf8');

  const sitemapUpserted = upsertDeliverySitemapEntry();
  console.log(
    `Generated delivery landing page with ${target.length} shops (source: ${live ? 'live API' : 'seed'}).`,
  );
  console.log('  Wrote public-release-pages/delivery/index.html');
  console.log(`  Main sitemap ${sitemapUpserted ? 'updated with /delivery/' : 'unchanged'}.`);
}

main();
