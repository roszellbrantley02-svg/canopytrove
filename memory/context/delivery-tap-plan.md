# Delivery Tap-to-Order + Foreground OTA (overnight build)

## Rozell's ask (2026-12-17 night)

Double down on DELIVERY. When someone taps "Delivery" (card badge + detail row),
open the shop's own order/website (menuUrl). App half first, SEO half next.
ALSO: wire foreground OTA so an update lands within the session (no more stale phone).
Write everything down, test it, no crashes. If done, BUILD it (she submits in AM).

## Scope — APP HALF (tonight)

1. Card delivery pill tappable -> opens menuUrl (shop order site). stopPropagation
   so it doesn't also open detail. Non-interactive when no menuUrl.
2. Detail delivery operational row tappable -> openDelivery (menuUrl -> website
   fallback), through getPlatformSafeStorefrontOutboundLinks (Android strip safety).
3. Analytics: add 'delivery_tapped' to ANALYTICS_EVENT_TYPES union; fire from both paths.
4. Foreground OTA: Updates listener -> reload when an update downloads in-session.

## Files mapped (verified by reading)

- src/types/storefrontBaseTypes.ts StorefrontSummary: has menuUrl?, supportsDelivery?, appStoreUrl? (NO website)
- src/types/storefrontApi.ts StorefrontSummaryApiDocument: menuUrl?, supportsDelivery? (NO website)
- src/types/analytics.ts ANALYTICS_EVENT_TYPES `as const` closed union; AnalyticsEventType derived. Add 'delivery_tapped'.
- src/services/analyticsService.ts trackAnalyticsEvent(eventType, metadata, options)
- src/components/DeliveryBadge.tsx purple pill, plain View. Make pressable + onPress.
- src/components/StorefrontRouteCard.tsx props -> <StorefrontRouteCardBody>. Add onDeliveryPress.
- src/components/storefrontRouteCard/StorefrontRouteCardSections.tsx renders DeliveryBadge (line ~253) + actionRow. Body props type here too.
- src/components/storefrontRouteCard/storefrontRouteCardStyles.ts styles object (add deliveryLinkPill pressed style)
- src/screens/nearby/NearbySections.tsx card ~185 (onGoNow/onOpenStorefront/onPrepareStorefront)
- src/screens/browse/BrowseSections.tsx card ~290
- src/screens/hotDeals/HotDealsSections.tsx card ~305
- src/screens/SavedStorefrontsScreen.tsx card default (no CTAs) - leave
- src/screens/storefrontDetail/useStorefrontDetailDerivedState.ts operationalRows: id 'delivery' row (~223), supportsDelivery resolved
- src/screens/storefrontDetail/useStorefrontDetailScreenModel.ts operationalRowsWithActions map (~110): wire row.id==='delivery' -> actions.openDelivery
- src/screens/storefrontDetail/useStorefrontDetailActions.ts safeOutboundLinks {websiteUrl,menuUrl}; openWebsite/openMenu/openAppStore; RETURN actions object (~511+). Add openDelivery + expose.
- src/screens/storefrontDetail/storefrontDetailHelpers.ts getPlatformSafeStorefrontOutboundLinks (Android strip: dutchie/weedmaps/jane + menu/order/delivery path segs)
- src/screens/storefrontDetail/StorefrontDetailHeroSections.tsx getOperationalPillLabel switch (~335) add 'delivery'
- App.tsx registerRootComponent root; add Updates foreground check

## Card delivery tap target

menuUrl only (summary has no website). Detail: menuUrl -> website fallback.

## Android safety

Delivery taps go through getPlatformSafeStorefrontOutboundLinks. On Android a
marketplace/menu/delivery URL may strip to null -> pill/row renders non-tappable
(acceptable; iOS-first launch).

## Delivery pill on card must NOT also fire card onPress -> event.stopPropagation in the Pressable (mirror the CTA buttons' pattern).

## Test plan

- tsc --noEmit
- vitest: storefrontDetail hooks, browse guards, any DeliveryBadge test
- add/extend: analytics event valid; card delivery tap calls onDeliveryPress; detail delivery row onPress when menuUrl present
- npm run test:frontend-core (or full) before publish
- eas update --channel production (runtime 1.0.4) for OTA
- eas build --profile production --platform ios (1.0.4 already; build 23 baseline for AM submit)

## SEO HALF (next, do NOT do tonight)

Delivery-filtered landing pages ranking "weed delivery near me"; delivery in title/
meta/hero; "Order delivery" CTA -> menuUrl. Same supportsDelivery+menuUrl data.

## Status

- [x] Plan written
- [x] Card pill tappable
- [x] Detail row tappable (openDelivery)
- [x] analytics delivery_tapped
- [x] foreground OTA
- [x] tsc green
- [x] tests green (core 89/89, integration 10/10)
- [x] OTA published 2026-12-18 (iOS update 01a288e6-1d66-7bbf-8981-bce6a79083e3)
- [x] iOS build f502bf2b-917c-4610-955d-4d09510a3e53 FINISHED (build 23, v1.0.4)
- [x] push (ba29f915)

## Shipped 2026-12-18 (morning)

- SEO half: `scripts/generate-delivery-landing-page.mjs` -> `public-release-pages/delivery/`
  (264 shops from live API, utm-tagged Order delivery links, CollectionPage+ItemList+FAQPage JSON-LD)
- Delivery pill in shared nav/footer + home nav (seo-shared.mjs regenerated all pages)
- sitemap.xml 103 URLs (delivery added to STATIC_SITEMAP_PAGES in city generator = durable)
- llms.txt delivery entry; .delivery-card CSS in styles.css
- Hosting deployed (canopytrove.com/delivery/ HTTP 200 live)
- Backend deployed: canopytrove-api-00265-wtr (deploy from REPO ROOT `--source .`, not ./backend —
  root Dockerfile copies backend/ + shared src/types)
- Rozell: submit build 23 / v1.0.4 to App Store (fixes 90186 closed-train + 90062 version errors)

## Hosting gotcha (2026-12-18)

`firebase deploy --only hosting` deploys EVERY target (legal + webapp). The webapp target's
public dir is `dist/` — if it's a stale/incomplete export, deploying hosting nukes
app.canopytrove.com (404). Before any `--only hosting`: run `npm run web:build`
(expo export + post-export.js which generates app-shell.html + static route shells).
Target names: `legal` (canopytrove.com, public-release-pages) and `webapp` (app.canopytrove.com, dist).
Deploy one: `firebase deploy --only hosting:webapp` or `hosting:legal`.
