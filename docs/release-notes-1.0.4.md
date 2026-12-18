# Canopy Trove 1.0.4 — Release Notes (paste-ready)

Build #22 · commit b15c5f94 · runtime 1.0.4 · submitted 12/17/2026 10:20 PM

---

## A) App Store → "What's New" (public, 782/4000 chars)

What's New in 1.0.4

• Deliveries filter now applies on the first tap — no more switching sort and back to make it stick.
• Browse defaults to Highest Rated, so the best shops surface first.
• New purple Delivery badge and delivery glyph on storefront cards, so you can spot delivery shops at a glance.
• Delivery indicator in the shop detail hero, with distance measured from your current location.
• Licensed badge now hugs its content cleanly — no more stretched green bar.
• Payment, shield, and card glyphs refresh across every card.
• Smoother scrolling with tighter animation staging.
• Splash screen no longer clips on taller iPhones.
• General polish and performance improvements across Browse and shop details.

Canopy Trove is discovery and information only. Adults 21+.

---

## B) TestFlight → "What to Test" (internal testers, 1098/4000 chars)

What to Test (1.0.4 build 22)

1. DELIVERIES FILTER (the headline fix)
   - Open Browse. Leave sort on Highest Rated (new default).
   - Tap Deliveries. The list should flip to delivery-only on the FIRST tap.
   - Tap again to turn it off. Interleave with a different sort, then Deliveries again — it must still apply immediately.
   - Kill the app, reopen, tap Deliveries cold — should work first try.

2. DELIVERY BADGE
   - Cards now show a purple Delivery badge + glyph for shops that deliver.
   - Tap a delivery shop — detail hero shows a single delivery indicator.
   - Detail hero distance reflects your current location (or chosen origin).

3. LICENSED BADGE
   - Inline pill hugs its text (no elongated green bar). Solid shield icon.

4. SORT DEFAULT
   - Browse opens on Highest Rated, not Distance.

5. SCROLL + SPLASH
   - Scroll Browse and a detail page — no judder/stutter.
   - Splash brand mark not clipped on a tall iPhone.

6. OTA SANITY
   - This build's runtime is re-keyed to 1.0.4. A future OTA on the production channel should land on it cleanly.

Built on commit b15c5f94.

---

## C) The 90725 SDK warning — the honest answer

90725 ("built with iOS 26.2 SDK, needs iOS 27 by April 2027") is a **deprecation
alert App Store Connect displays** on the build/version page. It is **not a text
field you author** and it does **not block** the upload or review — build #22
uploaded and processed fine with it showing. SDK 55's EAS default image ships
Xcode 26.2. It only becomes a hard wall in **April 2027**, cleared by the next
EAS build image / SDK that lands Xcode 27.

**Nothing to "update" tonight.** The only real response is a future SDK/build-image
bump — your call when. It is not in the release notes because it's a maintainer
notice, not user-facing copy.

---

## D) Getting it out tonight (before Apple's binary check)

The binary check that flags 90186/90062 runs on **upload/processing**, not on
review — and #22 already passed it (status FINISHED, submitted 10:20 PM).
What remains is **Apple's processing** (~10 min) then your **internal/external
tester distribution**. To move tonight:

1. ASC → TestFlight → the 1.0.4 build should appear within ~10 min of "Processing
   Complete" email.
2. Paste block (A) into the version's "What's New" now (it saves even while the
   build processes).
3. Internal testers get it instantly on next TestFlight pull.
4. External testers (if any) → add build to an external group → 1-day Beta App
   Review (usually faster than full review).
5. Full App Store release → "Submit for Review" on the 1.0.4 version once you're
   happy.
