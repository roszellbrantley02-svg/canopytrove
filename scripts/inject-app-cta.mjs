#!/usr/bin/env node
/**
 * inject-app-cta.mjs — idempotent App Store CTA injection for public-release-pages.
 *
 * Adds to every content page:
 *   1. Inline "carry the app" CTA section above the footer (App Store + web app).
 *   2. Sticky, dismissible smart banner (iOS UA -> App Store, Android -> web app).
 *
 * Idempotent via <!-- CT:APP-CTA --> / <!-- CT:APP-BANNER --> markers, so it can
 * re-run after future generator passes without double-injecting.
 *
 * Usage: node scripts/inject-app-cta.mjs [--dry-run]
 */
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)) + '/public-release-pages';
const DRY = process.argv.includes('--dry-run');

const APP_STORE_URL = 'https://apps.apple.com/us/app/canopy-trove/id6762499234';
const WEB_APP_URL = 'https://app.canopytrove.com';

const CTA_MARKER = '<!-- CT:APP-CTA v1 -->';
const BANNER_MARKER = '<!-- CT:APP-BANNER v1 -->';

// Pages that never get banners (utility/legal/internal, not discovery content).
const SKIP_DIRS = new Set(['account-deletion', 'community-guidelines', 'email-previews', 'email-verified', 'google-play-assets']);
const SKIP_FILES = new Set(['404.html', 'goooglelfe77ba9b2b62aba..html']);

const CTA_SECTION = `${CTA_MARKER}
    <section class="ct-app-cta" style="max-width:960px;margin:40px auto 8px;padding:28px 24px;background:linear-gradient(135deg,#1a231d 0%,#161d18 100%);border:1px solid rgba(46,204,113,0.28);border-radius:16px;text-align:center;">
      <p style="margin:0 0 6px;font-size:22px;font-weight:700;color:#FFFBF7;letter-spacing:-0.02em;">Carry Canopy Trove in your pocket</p>
      <p style="margin:0 auto 18px;max-width:520px;font-size:14px;line-height:1.6;color:#C4B8B0;">Licensed NY dispensaries with real hours, deals, reviews, OCM license verification, and label scanning &mdash; free on iOS. Adults 21+.</p>
      <p style="margin:0;display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
        <a href="${APP_STORE_URL}" rel="noopener" style="display:inline-block;padding:13px 26px;background:#2ECC71;color:#0d120f;font-weight:700;font-size:15px;border-radius:10px;text-decoration:none;">Download on the App Store</a>
        <a href="${WEB_APP_URL}" rel="noopener" style="display:inline-block;padding:13px 26px;background:transparent;color:#FFFBF7;font-weight:600;font-size:15px;border:1px solid rgba(255,251,247,0.3);border-radius:10px;text-decoration:none;">Open Web App</a>
      </p>
    </section>
`;

const BANNER = `${BANNER_MARKER}
    <div id="ct-app-banner" aria-label="Get the Canopy Trove app" style="display:none;position:fixed;left:50%;transform:translateX(-50%);bottom:12px;z-index:9999;width:min(94%,600px);background:rgba(22,29,24,0.97);border:1px solid rgba(46,204,113,0.35);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,0.5);padding:10px 12px;align-items:center;gap:10px;backdrop-filter:blur(8px);">
      <span aria-hidden="true" style="flex:none;width:38px;height:38px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#2ECC71,#1f8f4f);border-radius:9px;font-size:19px;">&#127807;</span>
      <span style="flex:1;min-width:0;">
        <strong style="display:block;font-size:14px;color:#FFFBF7;line-height:1.3;">Canopy Trove</strong>
        <span style="display:block;font-size:12px;color:#C4B8B0;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Licensed NY shops, deals &amp; OCM verification</span>
      </span>
      <a id="ct-app-banner-link" href="${APP_STORE_URL}" rel="noopener" style="flex:none;padding:9px 16px;background:#2ECC71;color:#0d120f;font-weight:700;font-size:13px;border-radius:9px;text-decoration:none;">Get the App</a>
      <button type="button" data-ct-banner-close aria-label="Dismiss" style="flex:none;width:30px;height:30px;background:none;border:none;color:#C4B8B0;font-size:15px;cursor:pointer;">&#10005;</button>
    </div>
    <script>
      (function () {
        try {
          if (window.localStorage.getItem('ctAppBannerDismissed')) return;
          var bar = document.getElementById('ct-app-banner');
          var link = document.getElementById('ct-app-banner-link');
          if (!bar || !link) return;
          if (/android/i.test(navigator.userAgent)) link.href = '${WEB_APP_URL}';
          bar.style.display = 'flex';
          bar.querySelector('[data-ct-banner-close]').addEventListener('click', function () {
            try { window.localStorage.setItem('ctAppBannerDismissed', '1'); } catch (e) {}
            bar.style.display = 'none';
          });
        } catch (e) {}
      })();
    </script>
`;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      yield* walk(full);
    } else if (entry.name.endsWith('.html')) {
      yield full;
    }
  }
}

let scanned = 0, injected = 0, skipped = 0, noFooter = 0;
for await (const file of walk(ROOT)) {
  const rel = relative(ROOT, file);
  if (SKIP_FILES.has(basename(file))) { skipped++; continue; }
  scanned++;
  const html = await readFile(file, 'utf8');
  if (html.includes(CTA_MARKER) && html.includes(BANNER_MARKER)) { skipped++; continue; }

  let next = html;
  // CTA placement: above the shared footer, else before scripts.js, else end of body.
  const ctaAnchor = next.indexOf('<footer class="footer">');
  const scriptAnchor = next.indexOf('<script src="/scripts.js"></script>');
  const bodyAnchor0 = next.lastIndexOf('</body>');
  const insertAt = ctaAnchor !== -1 ? ctaAnchor : scriptAnchor !== -1 ? scriptAnchor : bodyAnchor0;
  if (insertAt !== -1) {
    next = next.slice(0, insertAt) + CTA_SECTION + '\n    ' + next.slice(insertAt);
    if (insertAt === bodyAnchor0 && ctaAnchor === -1 && scriptAnchor === -1) noFooter++;
  }
  const bodyAnchor = next.lastIndexOf('</body>');
  if (bodyAnchor !== -1) {
    next = next.slice(0, bodyAnchor) + BANNER + '\n  ' + next.slice(bodyAnchor);
  }
  if (!DRY) await writeFile(file, next, 'utf8');
  injected++;
  if (injected <= 3) console.log(`  + ${rel}`);
}
console.log(`\nscanned=${scanned} injected=${injected} skipped=${skipped} noFooter=${noFooter}${DRY ? ' (dry run)' : ''}`);
