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

- [ ] Plan written
- [ ] Card pill tappable
- [ ] Detail row tappable (openDelivery)
- [ ] analytics delivery_tapped
- [ ] foreground OTA
- [ ] tsc green
- [ ] tests green
- [ ] OTA published (1.0.4 runtime)
- [ ] iOS build kicked
- [ ] push
