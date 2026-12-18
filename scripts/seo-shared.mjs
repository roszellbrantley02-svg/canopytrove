/**
 * seo-shared.mjs — Shared helpers for the Canopy Trove public-page generators
 * (storefront pages, city landing pages, hub, sitemaps, llms.txt).
 *
 * The big idea: the static OCM seed file (ocmVerifiedStorefrontRecords.generated.ts)
 * carries identity + address + license, but NOT the enriched fields that already
 * exist in the live API — real operating hours, rating, review count, payment
 * methods, thumbnails, owner-authored summaries. fetchEnrichmentMap() pulls the
 * live /storefront-summaries feed once and enrichRecord() merges it onto each
 * seed record so the generated pages stop saying "Hours not published yet" for
 * the 600+ storefronts that already have hours.
 */

// ---------------------------------------------------------------------------
// Basic helpers
// ---------------------------------------------------------------------------

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(value);
}

export function todayDateString() {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Load the static seed records (TS object literal, not JSON)
// ---------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadSeedRecords(seedPath) {
  const source = readFileSync(seedPath, 'utf8');
  const exportMarker = source.indexOf('ocmVerifiedStorefrontRecords');
  const arrayStart = source.indexOf('[', source.indexOf('=', exportMarker));
  const arrayEnd = source.lastIndexOf('];');
  if (arrayStart === -1 || arrayEnd === -1) {
    throw new Error('Could not locate storefront record array in generated data file.');
  }
  // Unquoted keys + single-quote strings = valid JS object literal but not
  // JSON. Run through the vm sandbox instead of JSON.parse.
  const arrayCode = source.slice(arrayStart, arrayEnd + 1);
  return vm.runInNewContext(arrayCode);
}

// ---------------------------------------------------------------------------
// Live enrichment
// ---------------------------------------------------------------------------

const HOURS_PLACEHOLDER = 'Hours not published yet';

/**
 * Fetch the live storefront-summaries feed and index it by id. This is the
 * single source of truth for enriched fields (real hours, rating, review
 * count, payment methods, thumbnail, menu URL, placeId, owner card summary)
 * that the static OCM seed file does not carry. Fails soft: if the API is
 * unreachable the caller falls back to the seed records untouched.
 */
export async function fetchEnrichmentMap({
  apiBaseUrl = 'https://api.canopytrove.com',
  timeoutMs = 20000,
  logger = console,
} = {}) {
  const url = `${apiBaseUrl}/storefront-summaries`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'CanopyTrove-SEO-Generator/1.0' },
    });
    if (!response.ok) {
      logger.warn(`[seo-shared] summaries returned HTTP ${response.status} — using seed data.`);
      return { map: new Map(), live: false };
    }
    const payload = await response.json();
    const items = Array.isArray(payload) ? payload : payload.items ?? [];
    const map = new Map();
    for (const item of items) {
      if (item && item.id) map.set(item.id, item);
    }
    logger.log(`[seo-shared] Loaded enrichment for ${map.size} storefronts from live API.`);
    return { map, live: true };
  } catch (error) {
    logger.warn(`[seo-shared] Enrichment fetch failed (${error.message}) — using seed data.`);
    return { map: new Map(), live: false };
  } finally {
    clearTimeout(timer);
  }
}

function isRealHours(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.some((line) => typeof line === 'string' && line.trim() && line !== HOURS_PLACEHOLDER)
  );
}

/**
 * Merge one live enrichment record onto a seed storefront record. Live fields
 * win when they carry real data; everything else falls back to the seed. Pure —
 * returns a new object so the seed array is never mutated in place.
 */
export function enrichRecord(seed, live) {
  if (!live) return seed;
  const merged = { ...seed };

  if (isRealHours(live.hours)) merged.hours = live.hours;
  if (typeof live.rating === 'number' && live.rating > 0) merged.rating = live.rating;
  if (typeof live.reviewCount === 'number' && live.reviewCount > 0) {
    merged.reviewCount = live.reviewCount;
  }
  if (typeof live.openNow === 'boolean') merged.openNow = live.openNow;
  if (live.phone) merged.phone = live.phone;
  if (live.website) merged.website = live.website;
  if (live.thumbnailUrl) merged.thumbnailUrl = live.thumbnailUrl;
  if (Array.isArray(live.photoUrls) && live.photoUrls.length) merged.photoUrls = live.photoUrls;
  if (live.menuUrl) merged.menuUrl = live.menuUrl;
  if (live.placeId) merged.placeId = live.placeId;
  if (live.paymentMethods && Array.isArray(live.paymentMethods.methods)) {
    merged.paymentMethods = live.paymentMethods.methods;
  }
  if (typeof live.ownerCardSummary === 'string' && live.ownerCardSummary.trim()) {
    merged.ownerCardSummary = live.ownerCardSummary.trim();
  }

  // A real owner-authored summary beats the generic seed line. This is the
  // main lever against boilerplate content across the storefront pages.
  const seedSummaryIsGeneric =
    !seed.editorialSummary ||
    seed.editorialSummary.startsWith('Verified adult-use storefront from the New York OCM');
  if (seedSummaryIsGeneric && merged.ownerCardSummary) {
    merged.editorialSummary = merged.ownerCardSummary;
    merged.editorialSource = 'owner';
  } else {
    merged.editorialSource = 'seed';
  }

  return merged;
}

/** Enrich a whole array of seed records against the live map (by id). */
export function enrichRecords(records, enrichmentMap) {
  return records.map((record) => enrichRecord(record, enrichmentMap.get(record.id)));
}

/** Count how many records ended up with real hours (for the build log). */
export function countRealHours(records) {
  return records.filter((record) => isRealHours(record.hours)).length;
}

// ---------------------------------------------------------------------------
// Shared head / header / footer chrome (identical across city + storefront)
// ---------------------------------------------------------------------------

const OG_IMAGE = 'https://canopytrove.com/media/og-image.png';

export function renderSharedHead({ title, description, canonical, ogImage = OG_IMAGE }) {
  return `    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:site_name" content="Canopy Trove" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" href="/favicon.png" type="image/png" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="preload" as="style" href="/styles.css" />
    <link rel="stylesheet" href="/styles.css" />
    <link rel="llms-txt" type="text/plain" href="/llms.txt" />`;
}

export function renderSharedHeader() {
  return `      <header class="topbar">
        <div class="container topbar-inner">
          <a class="brand" href="/">
            <span class="brand-mark" aria-hidden="true"></span>
            <span class="brand-copy">
              <span class="brand-title">Canopy Trove&#8482;</span>
              <span class="brand-subtitle">Where legal cannabis feels chosen.</span>
            </span>
          </a>
          <nav class="nav" aria-label="Canopy Trove public pages">
            <a class="pill-link" href="/">Home</a>
            <a class="pill-link" href="/dispensaries/">Cities</a>
            <a class="pill-link" href="/delivery/">Delivery</a>
            <a class="pill-link" href="/events/">Events</a>
            <a class="pill-link" href="/about/">About</a>
            <a class="pill-link" href="/support/">Support</a>
            <a class="button-primary nav-cta" href="https://app.canopytrove.com">Open Web App</a>
          </nav>
          <button class="nav-toggle" aria-label="Open navigation" aria-expanded="false">
            <span></span><span></span><span></span>
          </button>
        </div>
      </header>`;
}

export function renderSharedFooter() {
  return `      <footer class="footer">
        <div class="container">
          <div class="footer-inner">
            <div class="footer-brand">
              <a class="brand footer-brand-link" href="/">
                <span class="brand-mark" aria-hidden="true"></span>
                <span class="brand-copy">
                  <span class="brand-title">Canopy Trove&#8482;</span>
                  <span class="brand-subtitle">Where legal cannabis feels chosen.</span>
                </span>
              </a>
              <p class="footer-descriptor">Licensed dispensary discovery for adults in New York. Real storefront details, thoughtful reviews, and a calmer route into the live app.</p>
              <p class="footer-legal">Adults 21+ where lawful. Licensed dispensaries only.</p>
              <p class="footer-copy">&#169; 2026 Canopy Trove LLC. All rights reserved.</p>
            </div>

            <nav class="footer-nav" aria-label="Browse links">
              <span class="footer-nav-label">Browse</span>
              <a href="/dispensaries/">Cities</a>
              <a href="/delivery/">Delivery</a>
              <a href="/events/">Events</a>
              <a href="/">Home</a>
              <a href="https://app.canopytrove.com">Live Web App</a>
              <a href="/storefronts/">Storefront Links</a>
            </nav>

            <nav class="footer-nav" aria-label="Company links">
              <span class="footer-nav-label">Company</span>
              <a href="/about/">About</a>
              <a href="/privacy/">Privacy</a>
              <a href="/terms/">Terms</a>
              <a href="/community-guidelines/">Community Guidelines</a>
            </nav>

            <div class="footer-contact">
              <span class="footer-nav-label">Contact</span>
              <a href="/support/">Support</a>
              <a href="mailto:askmehere@canopytrove.com">askmehere@canopytrove.com</a>
              <a class="button-primary footer-cta" href="https://apps.apple.com/us/app/canopy-trove/id6762499234">Get the iOS App</a>
              <a class="button-primary footer-cta" href="https://app.canopytrove.com">Open Web App</a>
            </div>
          </div>
        </div>
      </footer>`;
}

export function renderShell({ title, description, canonical, body, jsonLd, ogImage }) {
  const jsonLdTag = jsonLd
    ? `\n    <script type="application/ld+json">${jsonLd}</script>`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
  <head>
${renderSharedHead({ title, description, canonical, ogImage })}${jsonLdTag}
  </head>
  <body>
    <div class="page-shell">
${renderSharedHeader()}
      <main>
${body}
      </main>
${renderSharedFooter()}
    </div>

    <script src="/scripts.js"></script>
  </body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Sitemap helper
// ---------------------------------------------------------------------------

export function buildSitemap(urls) {
  const today = todayDateString();
  const entries = urls
    .map(
      (u) => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${u.lastmod ?? today}</lastmod>
    <changefreq>${u.changefreq ?? 'weekly'}</changefreq>
    <priority>${u.priority ?? '0.6'}</priority>
  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
