/**
 * generate-event-pages.mjs — Static SEO pages for upcoming cannabis events.
 *
 * Fetches the live /events API (upcoming + past), generates one HTML page per
 * event under public-release-pages/events/[slug]/index.html, writes a
 * sitemap-events.xml, and optionally cross-links events into city landing pages.
 *
 * Each page includes:
 *   - renderShell() from seo-shared.mjs (shared header/footer/CSS)
 *   - JSON-LD Event schema (Google rich results)
 *   - Event title, description, venue, address, city, tags
 *   - "Open in Canopy Trove" deep link
 *   - CTA buttons: ticket URL, website URL, drive there
 *   - Cross-links to the city landing page
 *
 * Usage:
 *   node scripts/generate-event-pages.mjs
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { renderShell, escapeHtml, slugify, todayDateString, buildSitemap } from './seo-shared.mjs';

const SITE_BASE = 'https://canopytrove.com';
const API_BASE = 'https://api.canopytrove.com';
const publicPagesRoot = path.join(import.meta.dirname, '..', 'public-release-pages');
const eventsRoot = path.join(publicPagesRoot, 'events');
const sitemapPath = path.join(publicPagesRoot, 'sitemap-events.xml');
const today = todayDateString();

// ---------------------------------------------------------------------------
// Fetch events
// ---------------------------------------------------------------------------

async function fetchEvents(filter) {
  const url = `${API_BASE}/events?filter=${filter}&limit=200`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API ${filter} returned ${res.status}`);
  const data = await res.json();
  return data.items ?? [];
}

// ---------------------------------------------------------------------------
// JSON-LD Event schema
// ---------------------------------------------------------------------------

function buildEventJsonLd(event, canonical) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    description: event.summary || event.description?.slice(0, 200) || '',
    startDate: event.startsAt,
    endDate: event.endsAt,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: event.hasDrivableLocation
      ? 'https://schema.org/OfflineEventAttendanceMode'
      : 'https://schema.org/OnlineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: event.venueName || event.city || 'New York',
      address: {
        '@type': 'PostalAddress',
        ...(event.addressLine1 ? { streetAddress: event.addressLine1 } : {}),
        ...(event.city ? { addressLocality: event.city } : {}),
        ...(event.region ? { addressRegion: event.region } : {}),
        ...(event.state ? { addressRegion: event.state } : {}),
        ...(event.zip ? { postalCode: event.zip } : {}),
        addressCountry: 'US',
      },
    },
    organizer: {
      '@type': 'Organization',
      name: event.organizerName || 'Canopy Trove',
    },
    ...(event.ticketUrl || event.websiteUrl
      ? {
          offers: {
            '@type': 'Offer',
            url: event.ticketUrl || event.websiteUrl,
            availability: 'https://schema.org/InStock',
            ...(event.isFree
              ? { price: '0', priceCurrency: 'USD' }
              : event.priceLabel && event.priceLabel !== 'See organizer'
                ? { price: event.priceLabel.replace(/[^0-9.]/g, ''), priceCurrency: 'USD' }
                : {}),
          },
        }
      : {}),
    ...(event.photoUrl ? { image: [event.photoUrl] } : {}),
    url: canonical,
  };
  return JSON.stringify(schema, null, 2);
}

// ---------------------------------------------------------------------------
// HTML body for one event page
// ---------------------------------------------------------------------------

function formatDateRange(startsAt, endsAt, isMultiDay) {
  const start = new Date(startsAt);
  const end = endsAt ? new Date(endsAt) : null;
  const opts = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' };
  const startStr = start.toLocaleDateString('en-US', opts);
  if (!end || isMultiDay) {
    const endStr = end ? end.toLocaleDateString('en-US', opts) : '';
    return startStr === endStr ? startStr : `${startStr} – ${endStr}`;
  }
  return startStr;
}

function formatTimeRange(startsAt, endsAt) {
  const start = new Date(startsAt);
  const end = endsAt ? new Date(endsAt) : null;
  const opts = { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' };
  const startStr = start.toLocaleTimeString('en-US', opts);
  if (!end) return startStr;
  const endStr = end.toLocaleTimeString('en-US', opts);
  return startStr === endStr ? startStr : `${startStr} – ${endStr}`;
}

function renderEventPage(event) {
  const slug = slugify(event.title);
  const canonical = `${SITE_BASE}/events/${slug}/`;
  const title = `${event.title} — ${event.city || 'New York'} | Canopy Trove`;
  const description = (event.summary || event.description?.slice(0, 155) || '').slice(0, 155);
  const jsonLd = buildEventJsonLd(event, canonical);

  const dateStr = formatDateRange(event.startsAt, event.endsAt, event.isMultiDay);
  const timeStr = formatTimeRange(event.startsAt, event.endsAt);
  const citySlug = slugify(event.city || '');

  // Category badge
  const categoryLabels = {
    industry: 'Industry',
    consumer: 'Consumer',
    advocacy: 'Advocacy',
    parade: 'Parade',
    convention: 'Convention',
    brand_activation: 'Brand Activation',
    workshop: 'Workshop',
    other: 'Event',
  };
  const categoryLabel = categoryLabels[event.category] || 'Event';

  // Location block
  const addressParts = [
    event.addressLine1,
    event.city,
    event.region || event.state,
    event.state,
    event.zip,
  ].filter(Boolean);
  const addressStr = addressParts.join(', ');

  // CTA buttons
  const ctaButtons = [];
  if (event.ticketUrl) {
    ctaButtons.push(`<a class="button-primary" href="${escapeHtml(event.ticketUrl)}" target="_blank" rel="noopener">Get Tickets</a>`);
  }
  if (event.websiteUrl && event.websiteUrl !== event.ticketUrl) {
    ctaButtons.push(`<a class="pill-link" href="${escapeHtml(event.websiteUrl)}" target="_blank" rel="noopener">Event Website</a>`);
  }
  if (event.hasDrivableLocation && event.addressLine1) {
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addressStr)}`;
    ctaButtons.push(`<a class="pill-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener">Drive There</a>`);
  }
  ctaButtons.push(`<a class="pill-link" href="https://app.canopytrove.com">Open in Canopy Trove</a>`);

  // Tags
  const tagsHtml = Array.isArray(event.tags) && event.tags.length
    ? `<div class="event-tags">${event.tags.map((t) => `<span class="tag-pill">${escapeHtml(t)}</span>`).join(' ')}</div>`
    : '';

  // Price chip
  const priceChip = event.priceLabel
    ? `<span class="event-price">${escapeHtml(event.priceLabel)}</span>`
    : event.isFree
      ? `<span class="event-price">Free</span>`
      : '';

  // City cross-link
  const cityLink = citySlug
    ? `<p class="event-city-link">📍 <a href="/dispensaries/${citySlug}/">See dispensaries in ${escapeHtml(event.city)}</a></p>`
    : '';

  const body = `        <section class="event-hero">
          <div class="container">
            <nav class="breadcrumb" aria-label="Breadcrumb">
              <a href="/">Home</a> → <a href="/events/">Events</a> → <span>${escapeHtml(event.title)}</span>
            </nav>
            <div class="event-header">
              <span class="event-category-badge">${escapeHtml(categoryLabel)}</span>
              ${priceChip}
            </div>
            <h1>${escapeHtml(event.title)}</h1>
            <p class="event-meta">
              <strong>${escapeHtml(dateStr)}</strong><br/>
              🕐 ${escapeHtml(timeStr)}<br/>
              ${event.venueName ? `📍 ${escapeHtml(event.venueName)}` : ''}
              ${addressStr ? `<br/>${escapeHtml(addressStr)}` : ''}
            </p>
            <div class="event-cta-row">
              ${ctaButtons.join('\n              ')}
            </div>
          </div>
        </section>

        <section class="event-body">
          <div class="container">
            <div class="event-description">
              ${(event.description || event.summary || '').split('\n\n').map((p) => `<p>${escapeHtml(p)}</p>`).join('\n              ')}
            </div>
            ${tagsHtml}
            ${cityLink}
            <div class="event-back-links">
              <a href="/events/">← All Events</a>
              ${event.city ? `<a href="/dispensaries/${citySlug}/">Dispensaries in ${escapeHtml(event.city)}</a>` : ''}
              <a href="https://app.canopytrove.com">Open Canopy Trove →</a>
            </div>
          </div>
        </section>`;

  return { slug, html: renderShell({ title, description, canonical, body, jsonLd }) };
}

// ---------------------------------------------------------------------------
// Events hub page
// ---------------------------------------------------------------------------

function renderEventsHub(events) {
  const canonical = `${SITE_BASE}/events/`;
  const title = 'Cannabis Events in New York — 2026 & 2027 Calendar | Canopy Trove';
  const description = 'Browse upcoming cannabis festivals, pop-ups, town halls, and conventions across New York State. Consumer events, brand activations, and industry gatherings from NYC to the Adirondacks.';

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description,
    url: canonical,
  });

  const eventCards = events.map((event) => {
    const slug = slugify(event.title);
    const dateStr = new Date(event.startsAt).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    });
    const categoryLabels = {
      industry: 'Industry', consumer: 'Consumer', advocacy: 'Advocacy',
      parade: 'Parade', convention: 'Convention', brand_activation: 'Brand',
      workshop: 'Workshop', other: 'Event',
    };
    return `            <a class="event-card" href="/events/${slug}/">
              <span class="event-card-date">${escapeHtml(dateStr)}</span>
              <span class="event-card-title">${escapeHtml(event.title)}</span>
              <span class="event-card-meta">${escapeHtml(event.city || 'NY')} · ${escapeHtml(categoryLabels[event.category] || 'Event')}</span>
            </a>`;
  }).join('\n');

  const body = `        <section class="events-hub">
          <div class="container">
            <h1>Cannabis Events in New York</h1>
            <p class="page-intro">Festivals, pop-ups, town halls, and conventions across the state. Updated daily from the Canopy Trove events calendar.</p>
            <div class="events-grid">
${eventCards}
            </div>
          </div>
        </section>`;

  return { html: renderShell({ title, description, canonical, body, jsonLd }) };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('Generating event SEO pages…\n');

  // Fetch all events (upcoming + past, we only generate pages for non-hidden)
  const allEvents = await fetchEvents('all');
  const visible = allEvents.filter((e) => !e.hidden);
  console.log(`  Fetched ${allEvents.length} events, ${visible.length} visible (non-hidden)`);

  // Sort by startsAt descending (newest first on the hub)
  visible.sort((a, b) => b.startsAt.localeCompare(a.startsAt));

  // Generate individual event pages
  mkdirSync(eventsRoot, { recursive: true });
  const urls = [];
  let written = 0;

  for (const event of visible) {
    const { slug, html } = renderEventPage(event);
    const dir = path.join(eventsRoot, slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
    urls.push({
      loc: `${SITE_BASE}/events/${slug}/`,
      lastmod: today,
      changefreq: 'weekly',
      priority: '0.7',
    });
    written++;
  }
  console.log(`  Wrote ${written} event pages to public-release-pages/events/`);

  // Events hub page
  const hub = renderEventsHub(visible);
  writeFileSync(path.join(eventsRoot, 'index.html'), hub.html, 'utf8');
  urls.unshift({
    loc: `${SITE_BASE}/events/`,
    lastmod: today,
    changefreq: 'daily',
    priority: '0.8',
  });
  console.log('  Wrote events hub page');

  // Sitemap
  writeFileSync(sitemapPath, buildSitemap(urls), 'utf8');
  console.log(`  Wrote sitemap-events.xml with ${urls.length} URLs`);

  // Update robots.txt to reference the new sitemap
  const robotsPath = path.join(publicPagesRoot, 'robots.txt');
  const { readFileSync } = await import('node:fs');
  let robots = readFileSync(robotsPath, 'utf8');
  if (!robots.includes('sitemap-events.xml')) {
    robots = robots.replace(
      /Sitemap: https:\/\/canopytrove\.com\/sitemap-storefronts\.xml/,
      'Sitemap: https://canopytrove.com/sitemap-storefronts.xml\nSitemap: https://canopytrove.com/sitemap-events.xml',
    );
    writeFileSync(robotsPath, robots, 'utf8');
    console.log('  Updated robots.txt with sitemap-events.xml');
  }

  console.log('\nDone!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
