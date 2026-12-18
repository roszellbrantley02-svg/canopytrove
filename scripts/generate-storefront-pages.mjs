import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSitemap,
  countRealHours,
  enrichRecords,
  escapeHtml,
  fetchEnrichmentMap,
  formatNumber,
  loadSeedRecords,
  renderShell,
  slugify,
  todayDateString,
} from './seo-shared.mjs';

// Generates one indexable HTML page per OCM-verified storefront under
// public-release-pages/storefronts/{slug}/index.html, plus a refreshed
// sitemap-storefronts.xml.
//
// v2 changes (SEO pass):
//  - Enriches each seed record with live API data (real hours, rating, review
//    count, payment methods, placeId, owner summary) via seo-shared.mjs.
//  - Adds BreadcrumbList JSON-LD (Home > Dispensaries > City > Store).
//  - Adds openingHoursSpecification when real hours exist.
//  - Adds a "Nearby licensed dispensaries" cross-link block (same city first,
//    then nearest by coordinates) so store pages link to each other.
//  - Emits phone, payment methods, and menu links when enrichment supplies them.
//  - Writes a real sitemap lastmod instead of the frozen date.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const storefrontDataPath = path.join(
  repoRoot,
  'src',
  'data',
  'ocmVerifiedStorefrontRecords.generated.ts',
);
const publicPagesRoot = path.join(repoRoot, 'public-release-pages');
const storefrontPagesRoot = path.join(publicPagesRoot, 'storefronts');
const sitemapPath = path.join(publicPagesRoot, 'sitemap-storefronts.xml');

const SITE_ORIGIN = 'https://canopytrove.com';
const APP_ORIGIN = 'https://app.canopytrove.com';
const OG_IMAGE = 'https://canopytrove.com/media/og-image.png';

// City slugs that have (or will have) their own /dispensaries/{slug}/ page.
// Populated at runtime from the city generator's output so cross-links never
// point at a 404. Falls back to a curated set + the hub.
const FALLBACK_CITY_SLUGS = new Set([
  'new-york',
  'brooklyn',
  'bronx',
  'buffalo',
  'rochester',
  'albany',
  'syracuse',
]);

function loadKnownCitySlugs() {
  // Read whatever city directories the city generator has produced.
  const citiesRoot = path.join(publicPagesRoot, 'dispensaries');
  let slugs = new Set();
  try {
    const entries = require('node:fs').readdirSync(citiesRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) slugs.add(entry.name);
    }
  } catch {
    // ignore — fall back below
  }
  if (slugs.size === 0) slugs = FALLBACK_CITY_SLUGS;
  return slugs;
}

// createRequire shim for the readdirSync above in ESM.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

function citySlugFor(record) {
  return slugify(record.city);
}

function cityHref(record, knownCitySlugs) {
  const slug = citySlugFor(record);
  return knownCitySlugs.has(slug) ? `/dispensaries/${slug}/` : '/dispensaries/';
}

function slugFor(storefront) {
  return storefront.id;
}

function buildAddressLine(storefront) {
  return [storefront.addressLine1, storefront.city, storefront.state, storefront.zip]
    .filter(Boolean)
    .join(', ');
}

function mapsHref(storefront) {
  if (storefront.placeId) {
    return `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(
      storefront.placeId,
    )}`;
  }
  if (storefront.coordinates && storefront.coordinates.latitude) {
    return `https://www.google.com/maps/search/?api=1&query=${storefront.coordinates.latitude},${storefront.coordinates.longitude}`;
  }
  const address = buildAddressLine(storefront);
  return address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
    : null;
}

// ---------------------------------------------------------------------------
// Hours: parse the "Monday: 10:00 AM – 10:00 PM" lines into schema.org
// openingHoursSpecification. Best-effort: if a line does not parse cleanly we
// still keep the human-readable list on the page and just omit the schema.
// ---------------------------------------------------------------------------

const DAY_MAP = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

function parseHourRange(dayLabel, rangeText) {
  const day = DAY_MAP[dayLabel.trim().toLowerCase()];
  if (!day) return null;
  // rangeText looks like "10:00 AM – 10:00 PM" (en dash or hyphen).
  const parts = rangeText.split(/\s[–—-]\s/).map((p) => p.trim());
  if (parts.length !== 2) return null;
  const to24 = (t) => {
    const m = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!m) return null;
    let hour = Number.parseInt(m[1], 10);
    const minute = m[2];
    const mer = m[3].toUpperCase();
    if (mer === 'PM' && hour !== 12) hour += 12;
    if (mer === 'AM' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${minute}`;
  };
  const opens = to24(parts[0]);
  const closes = to24(parts[1]);
  if (!opens || !closes) return null;
  return { day, opens, closes };
}

function buildOpeningHoursSpec(hours) {
  if (!Array.isArray(hours)) return null;
  const specs = [];
  for (const line of hours) {
    if (typeof line !== 'string' || line === 'Hours not published yet') continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const parsed = parseHourRange(line.slice(0, idx), line.slice(idx + 1));
    if (parsed) {
      specs.push({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: parsed.day,
        opens: parsed.opens,
        closes: parsed.closes,
      });
    }
  }
  return specs.length ? specs : null;
}

// ---------------------------------------------------------------------------
// FAQ (varies by whether the store has real hours, to reduce boilerplate)
// ---------------------------------------------------------------------------

function buildFaqEntries(storefront) {
  const fullAddress = buildAddressLine(storefront);
  const hasRealHours =
    Array.isArray(storefront.hours) &&
    storefront.hours.length &&
    storefront.hours[0] !== 'Hours not published yet';
  const hoursAnswer = hasRealHours
    ? `${storefront.displayName}'s posted hours: ${storefront.hours.join('; ')}. Confirm current hours in the Canopy Trove web app before you go — holidays and walk-in status can shift.`
    : `${storefront.displayName} has not published its hours in the OCM registry yet. Open the storefront in the Canopy Trove web app for the most current status, or call ahead.`;

  const entries = [
    {
      question: `Is ${storefront.displayName} a licensed cannabis dispensary?`,
      answer: `Yes. ${storefront.displayName} appears in the New York Office of Cannabis Management (OCM) public dispensary registry under license ID ${storefront.licenseId}. Canopy Trove cross-references the OCM registry hourly to keep verification current.`,
    },
    {
      question: `Where is ${storefront.displayName} located?`,
      answer: `${storefront.displayName} is located at ${fullAddress}.`,
    },
    {
      question: `What time does ${storefront.displayName} open?`,
      answer: hoursAnswer,
    },
    {
      question: `How can I verify ${storefront.displayName}'s NY cannabis license?`,
      answer: `${storefront.displayName} is verified through the New York OCM public dispensary registry. You can confirm the license at cannabis.ny.gov/dispensary-location-verification or use the Verify tab inside the Canopy Trove iOS app to scan the storefront's state-issued QR placard.`,
    },
    {
      question: `Is ${storefront.displayName} open to adults 21 and older?`,
      answer: `Yes. NY OCM-licensed dispensaries are restricted to adults 21 and older. Bring a valid ID. Canopy Trove is licensed-discovery only and does not sell, deliver, or process payment for cannabis products.`,
    },
  ];

  if (storefront.reviewCount > 0) {
    entries.push({
      question: `Does ${storefront.displayName} have reviews on Canopy Trove?`,
      answer: `Yes — ${storefront.displayName} has ${formatNumber(storefront.reviewCount)} review${storefront.reviewCount === 1 ? '' : 's'} on Canopy Trove${storefront.rating > 0 ? ` with an average rating of ${storefront.rating} out of 5` : ''}. Read them in the web app before you choose where to go.`,
    });
  }
  if (storefront.menuUrl) {
    entries.push({
      question: `Does ${storefront.displayName} have a menu online?`,
      answer: `Yes. ${storefront.displayName} lists products and pricing at ${storefront.menuUrl.replace(/^https?:\/\//, '')}. Open it from the storefront page in the Canopy Trove web app.`,
    });
  }

  return entries;
}

// ---------------------------------------------------------------------------
// JSON-LD: Store/LocalBusiness + BreadcrumbList + FAQPage in one @graph
// ---------------------------------------------------------------------------

function buildSchemaJsonLd(storefront, canonicalUrl, knownCitySlugs, aiCopy = null) {
  const openingSpec = buildOpeningHoursSpec(storefront.hours);
  const citySlug = citySlugFor(storefront);
  const hasCityPage = knownCitySlugs.has(citySlug);

  const storeData = {
    '@type': ['Store', 'LocalBusiness'],
    '@id': canonicalUrl,
    name: storefront.displayName,
    legalName: storefront.legalName ?? undefined,
    url: canonicalUrl,
    image: storefront.thumbnailUrl ?? OG_IMAGE,
    priceRange: '$$',
    currenciesAccepted: 'USD',
    paymentAccepted: storefront.paymentMethods
      ? storefront.paymentMethods
          .filter((m) => m.accepted)
          .map((m) => m.methodId)
          .join(', ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Cash, Debit Card',
    address: {
      '@type': 'PostalAddress',
      streetAddress: storefront.addressLine1 ?? undefined,
      addressLocality: storefront.city ?? undefined,
      addressRegion: storefront.state ?? undefined,
      postalCode: storefront.zip ?? undefined,
      addressCountry: 'US',
    },
    geo:
      storefront.coordinates && storefront.coordinates.latitude
        ? {
            '@type': 'GeoCoordinates',
            latitude: storefront.coordinates.latitude,
            longitude: storefront.coordinates.longitude,
          }
        : undefined,
    telephone: storefront.phone ?? undefined,
    sameAs: storefront.website ? [storefront.website] : undefined,
    hasMap: mapsHref(storefront) ?? undefined,
    openingHoursSpecification: openingSpec ?? undefined,
    aggregateRating:
      storefront.rating > 0 && storefront.reviewCount > 0
        ? {
            '@type': 'AggregateRating',
            ratingValue: storefront.rating,
            reviewCount: storefront.reviewCount,
            bestRating: 5,
            worstRating: 1,
          }
        : undefined,
    isAccessibleForFree: true,
    publicAccess: true,
    additionalProperty: [
      {
        '@type': 'PropertyValue',
        name: 'NY OCM License Verification',
        value: storefront.licenseId,
      },
      {
        '@type': 'PropertyValue',
        name: 'Verification Source',
        value: 'New York Office of Cannabis Management public dispensary registry',
      },
      {
        '@type': 'PropertyValue',
        name: 'Minimum Age',
        value: '21',
      },
    ],
    description:
      aiCopy?.metaDescription?.trim() ||
      storefront.editorialSummary ||
      `${storefront.displayName} is a New York OCM-verified licensed cannabis dispensary in ${storefront.city}, ${storefront.state}.`,
  };

  const breadcrumb = {
    '@type': 'BreadcrumbList',
    '@id': `${canonicalUrl}#breadcrumbs`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Dispensaries by city',
        item: `${SITE_ORIGIN}/dispensaries/`,
      },
      ...(hasCityPage
        ? [
            {
              '@type': 'ListItem',
              position: 3,
              name: `${storefront.city}, ${storefront.state}`,
              item: `${SITE_ORIGIN}/dispensaries/${citySlug}/`,
            },
            { '@type': 'ListItem', position: 4, name: storefront.displayName },
          ]
        : [{ '@type': 'ListItem', position: 3, name: storefront.displayName }]),
    ],
  };

  const faqData = {
    '@type': 'FAQPage',
    '@id': `${canonicalUrl}#faq`,
    mainEntity: buildFaqEntries(storefront).map((entry) => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: { '@type': 'Answer', text: entry.answer },
    })),
  };

  const graph = { '@context': 'https://schema.org', '@graph': [storeData, breadcrumb, faqData] };
  return JSON.stringify(JSON.parse(JSON.stringify(graph)));
}

// ---------------------------------------------------------------------------
// Nearby stores (same city first, then nearest by haversine) — cross-linking
// ---------------------------------------------------------------------------

function haversineMiles(a, b) {
  const R = 3958.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.coordinates.latitude - a.coordinates.latitude);
  const dLon = toRad(b.coordinates.longitude - a.coordinates.longitude);
  const lat1 = toRad(a.coordinates.latitude);
  const lat2 = toRad(b.coordinates.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

function nearbyStores(storefront, all, limit = 6) {
  const sameCity = all.filter((r) => r.id !== storefront.id && r.city === storefront.city);
  const rest = all
    .filter((r) => r.id !== storefront.id && r.city !== storefront.city && r.coordinates?.latitude)
    .sort((a, b) => haversineMiles(storefront, a) - haversineMiles(storefront, b));
  return [...sameCity, ...rest].slice(0, limit);
}

function renderNearbySection(storefront, nearby) {
  if (!nearby.length) return '';
  const cards = nearby
    .map(
      (r) => `              <a class="link-card" href="/storefronts/${escapeHtml(r.id)}/">
                <h3>${escapeHtml(r.displayName)}</h3>
                <p>${escapeHtml(`${r.city}, ${r.state}`)}</p>
                <span class="cta-text">View ${escapeHtml(r.displayName)} &#8594;</span>
              </a>`,
    )
    .join('\n');
  return `        <section class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">Nearby</p>
              <h2>More licensed dispensaries near ${escapeHtml(storefront.displayName)}.</h2>
              <p>Other OCM-verified storefronts in ${escapeHtml(storefront.city)} and around the area.</p>
            </div>
            <div class="link-grid">
${cards}
            </div>
          </div>
        </section>`;
}

// ---------------------------------------------------------------------------
// FAQ section (visible)
// ---------------------------------------------------------------------------

function renderFaqSection(storefront) {
  const items = buildFaqEntries(storefront)
    .map(
      (entry) => `              <article class="section-card">
                <h3>${escapeHtml(entry.question)}</h3>
                <p>${escapeHtml(entry.answer)}</p>
              </article>`,
    )
    .join('\n');
  return `        <section class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">Common questions</p>
              <h2>Frequently asked about ${escapeHtml(storefront.displayName)}.</h2>
              <p>Quick answers to the things people search for most about NY-licensed dispensaries.</p>
            </div>
            <div class="content-stack">
${items}
            </div>
          </div>
        </section>`;
}

function renderHoursList(hours) {
  if (!Array.isArray(hours) || hours.length === 0 || hours[0] === 'Hours not published yet') {
    return '<p class="text-muted">Hours not published yet. Open the storefront in the web app for live status.</p>';
  }
  const items = hours.map((line) => `              <li>${escapeHtml(line)}</li>`).join('\n');
  return `            <ul class="content-list">\n${items}\n            </ul>`;
}

function renderAmenities(storefront) {
  const pills = [];
  if (Array.isArray(storefront.amenities)) {
    for (const a of storefront.amenities) pills.push(a);
  }
  if (storefront.paymentMethods) {
    for (const m of storefront.paymentMethods) {
      if (m.accepted) {
        const label = m.methodId.replace(/\b\w/g, (c) => c.toUpperCase());
        if (!pills.some((p) => p.toLowerCase() === label.toLowerCase())) pills.push(label);
      }
    }
  }
  if (!pills.length) return '';
  const rendered = pills
    .map((a) => `              <span class="badge-pill">${escapeHtml(a)}</span>`)
    .join('\n');
  return `          <div class="badge-row">\n${rendered}\n          </div>`;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Loads per-storefront AI copy written by scripts/ai-enrich-pages.mjs.
 * Absent file (or entry) simply falls back to template/seed copy everywhere.
 */
function loadAiCopyMap() {
  try {
    const copyPath = path.join(__dirname, '.ai-enrich', 'storefront-copy.json');
    const payload = JSON.parse(readFileSync(copyPath, 'utf8'));
    const entries = payload && typeof payload.entries === 'object' ? payload.entries : {};
    return new Map(Object.entries(entries));
  } catch {
    return new Map();
  }
}

function renderStorefrontPage(storefront, allRecords, knownCitySlugs, aiCopyMap = new Map()) {
  const slug = slugFor(storefront);
  const canonical = `${SITE_ORIGIN}/storefronts/${slug}/`;
  const fullAddress = buildAddressLine(storefront);
  const cityLabel = `${storefront.city}, ${storefront.state}`;
  const title = `${storefront.displayName} — ${cityLabel} | Canopy Trove`;
  const aiCopy = aiCopyMap.get(storefront.id) ?? null;
  const aiMeta = aiCopy?.metaDescription?.trim() ?? '';
  const aiBody = aiCopy?.body?.trim() ?? '';
  const description =
    aiMeta ||
    `${storefront.displayName} is a New York OCM-verified licensed cannabis dispensary in ${cityLabel}. License: ${storefront.licenseId}. View hours, location, license verification, and reviews on Canopy Trove.`;

  const citySlug = citySlugFor(storefront);
  const hasCityPage = knownCitySlugs.has(citySlug);
  const cityHrefVal = cityHref(storefront, knownCitySlugs);
  const cityCtaLabel = hasCityPage ? `More in ${storefront.city}` : 'Browse all NY dispensaries';
  const mapHref = mapsHref(storefront);
  const nearby = nearbyStores(storefront, allRecords);

  const phoneBlock = storefront.phone
    ? `              <div class="metric-tile">
                <strong>Phone</strong>
                <span><a class="inline-link" href="tel:${escapeHtml(
                  String(storefront.phone).replace(/[^0-9+]/g, ''),
                )}">${escapeHtml(storefront.phone)}</a></span>
              </div>`
    : '';

  const websiteBlock = storefront.website
    ? `              <div class="metric-tile">
                <strong>Website</strong>
                <span><a class="inline-link" href="${escapeHtml(
                  storefront.website,
                )}" rel="noopener nofollow ugc">${escapeHtml(
                  storefront.website.replace(/^https?:\/\//, ''),
                )}</a></span>
              </div>`
    : '';

  const menuBlock = storefront.menuUrl
    ? `              <div class="metric-tile">
                <strong>Menu</strong>
                <span><a class="inline-link" href="${escapeHtml(
                  storefront.menuUrl,
                )}" rel="noopener nofollow ugc">${escapeHtml(
                  storefront.menuUrl.replace(/^https?:\/\//, ''),
                )}</a></span>
              </div>`
    : '';

  const mapBlock = mapHref
    ? `              <div class="metric-tile">
                <strong>Directions</strong>
                <span><a class="inline-link" href="${escapeHtml(
                  mapHref,
                )}" rel="noopener" target="_blank">Open in Google Maps</a></span>
              </div>`
    : '';

  const ratingBlock =
    storefront.rating > 0 && storefront.reviewCount > 0
      ? `              <div class="metric-tile">
                <strong>${storefront.rating} &#9733; Rating</strong>
                <span>${formatNumber(storefront.reviewCount)} review${storefront.reviewCount === 1 ? '' : 's'} from the Canopy Trove community.</span>
              </div>`
      : '';

  const body = `        <section class="hero">
          <div class="container">
            <div class="hero-card">
              <div class="hero-copy">
                <p class="eyebrow"><a class="inline-link" href="/dispensaries/">Dispensaries</a> / ${
                  hasCityPage
                    ? `<a class="inline-link" href="${escapeHtml(cityHrefVal)}">${escapeHtml(cityLabel)}</a>`
                    : escapeHtml(cityLabel)
                } / ${escapeHtml(storefront.displayName)}</p>
                <h1>${escapeHtml(storefront.displayName)}</h1>
                <p>
                  ${escapeHtml(
                    aiBody ||
                      storefront.editorialSummary ||
                      `${storefront.displayName} is a New York OCM-verified licensed cannabis dispensary in ${cityLabel}.`,
                  )}
                </p>
                <p class="text-muted">${escapeHtml(fullAddress)}</p>
                <div class="hero-actions">
                  <a class="button-primary" href="${APP_ORIGIN}/storefronts/${escapeHtml(
                    slug,
                  )}/">Open in Web App</a>
                  <a class="button-secondary" href="${escapeHtml(
                    cityHrefVal,
                  )}">${escapeHtml(cityCtaLabel)}</a>
                </div>
              </div>
              <div class="hero-grid">
                <div class="metric-tile">
                  <strong>Verified Licensed</strong>
                  <span>Cross-referenced against the New York Office of Cannabis Management public dispensary registry.</span>
                </div>
                <div class="metric-tile">
                  <strong>License</strong>
                  <span>${escapeHtml(storefront.licenseId)}</span>
                </div>
                <div class="metric-tile">
                  <strong>Adults 21+</strong>
                  <span>Licensed adult-use storefront. Bring a valid ID.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="section-block">
          <div class="container">
            <div class="section-heading">
              <p class="eyebrow">Storefront details</p>
              <h2>${escapeHtml(storefront.displayName)} at a glance.</h2>
              <p>Real address, hours, and license-verified status, pulled directly from the OCM public dispensary registry.</p>
            </div>
            <div class="hero-grid">
              <div class="metric-tile">
                <strong>Address</strong>
                <span>${escapeHtml(fullAddress)}</span>
              </div>
${[phoneBlock, websiteBlock, menuBlock, mapBlock, ratingBlock].filter(Boolean).join('\n')}
            </div>
          </div>
        </section>

        <section>
          <div class="container content-grid">
            <article class="document-card">
              <h2>Hours</h2>
              <div class="document-meta">Updated: ${todayDateString()}</div>
${renderHoursList(storefront.hours)}
${renderAmenities(storefront)}
            </article>

            <aside class="sidebar">
              <div class="sidebar-card">
                <h3>License verification</h3>
                <p>This storefront appears in the official New York Office of Cannabis Management public dispensary registry.</p>
                <p><strong>Registry ID:</strong> ${escapeHtml(storefront.licenseId)}</p>
                <p><a class="inline-link" href="https://cannabis.ny.gov/dispensary-location-verification" rel="noopener" target="_blank">View OCM verification source</a></p>
              </div>

              <div class="sidebar-card">
                <h3>Open in the live app</h3>
                <p>See current hours, photos, reviews, and brand inventory in the Canopy Trove web app.</p>
                <p><a class="inline-link" href="${APP_ORIGIN}/storefronts/${escapeHtml(
                  slug,
                )}/">Open ${escapeHtml(storefront.displayName)}</a></p>
              </div>

              <div class="sidebar-card">
                <h3>Adults only, where lawful</h3>
                <p>Canopy Trove is licensed-discovery only. We do not sell, deliver, or process payment for cannabis products. All purchases happen in person at the licensed dispensary.</p>
              </div>
            </aside>
          </div>
        </section>

${renderNearbySection(storefront, nearby)}

${renderFaqSection(storefront)}`;

  return renderShell({
    title,
    description,
    canonical,
    body,
    ogImage: storefront.thumbnailUrl ?? OG_IMAGE,
    jsonLd: buildSchemaJsonLd(storefront, canonical, knownCitySlugs, aiCopy),
  });
}

function writeStorefrontPage(storefront, allRecords, knownCitySlugs, aiCopyMap = new Map()) {
  const slug = slugFor(storefront);
  const dir = path.join(storefrontPagesRoot, slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, 'index.html'),
    renderStorefrontPage(storefront, allRecords, knownCitySlugs, aiCopyMap),
    'utf8',
  );
}

function writeStorefrontSitemap(storefronts) {
  const urls = storefronts.map((storefront) => ({
    loc: `${SITE_ORIGIN}/storefronts/${slugFor(storefront)}/`,
    changefreq: 'weekly',
    priority: '0.6',
  }));
  writeFileSync(sitemapPath, buildSitemap(urls), 'utf8');
}

async function main() {
  const seedRecords = loadSeedRecords(storefrontDataPath).filter(
    (record) => record && record.isVerified === true && record.routeMode === 'verified',
  );
  if (seedRecords.length === 0) {
    throw new Error('No verified storefront records found. Refusing to generate empty pages.');
  }

  // Enrich from the live API (fail-soft to seed data).
  const { map } = await fetchEnrichmentMap();
  const storefronts = enrichRecords(seedRecords, map);

  // Per-storefront AI copy (written by scripts/ai-enrich-pages.mjs).
  const aiCopyMap = loadAiCopyMap();
  if (aiCopyMap.size > 0) {
    console.log(`Loaded AI copy for ${aiCopyMap.size} storefronts from scripts/.ai-enrich/.`);
  }

  const knownCitySlugs = loadKnownCitySlugs();

  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const limit = limitArg ? Number.parseInt(limitArg.split('=')[1], 10) : storefronts.length;
  const target = storefronts.slice(0, Math.max(0, Math.min(limit, storefronts.length)));

  if (process.argv.includes('--clean')) {
    const fallbackPath = path.join(storefrontPagesRoot, 'index.html');
    let fallback = null;
    try {
      fallback = readFileSync(fallbackPath, 'utf8');
    } catch {
      // ignore
    }
    rmSync(storefrontPagesRoot, { recursive: true, force: true });
    mkdirSync(storefrontPagesRoot, { recursive: true });
    if (fallback) writeFileSync(fallbackPath, fallback, 'utf8');
  }

  for (const storefront of target) {
    writeStorefrontPage(storefront, storefronts, knownCitySlugs, aiCopyMap);
  }
  writeStorefrontSitemap(target);

  const skipped = storefronts.length - target.length;
  const withHours = countRealHours(target);
  console.log(
    `Generated ${target.length} storefront pages under public-release-pages/storefronts/.` +
      (skipped > 0 ? ` (Skipped ${skipped} due to --limit.)` : ''),
  );
  console.log(`  Real hours rendered on ${withHours}/${target.length} pages.`);
  console.log(`  City pages linked: ${[...knownCitySlugs].length}.`);
  console.log(`Refreshed sitemap-storefronts.xml at ${path.relative(repoRoot, sitemapPath)}.`);
}

main();
