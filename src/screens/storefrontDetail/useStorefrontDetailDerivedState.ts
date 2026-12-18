import React from 'react';
import { Platform } from 'react-native';
import type {
  PreviewStatusTone,
  PreviewTone,
} from '../../components/mapGridPreview/mapGridPreviewTones';
import type { StorefrontDetails, StorefrontSummary } from '../../types/storefront';
import {
  createFallbackDetails,
  getPlatformSafeStorefrontOutboundLinks,
  getHoursSummary,
  getWebsiteLabel,
  isPlaceholderEditorialSummary,
} from './storefrontDetailHelpers';
import { normalizeStorefrontHours } from '../../utils/storefrontHours';
import { resolveStorefrontOpenNow } from '../../utils/storefrontOperationalStatus';
import { getStorefrontRatingDisplay } from '../../utils/storefrontRatings';

export function getStorefrontDetailPreviewStatus({
  hasHours,
  hasWebsite,
  hasMenu,
  resolvedOpenNow,
  isOperationalDataPending,
}: {
  hasHours: boolean;
  hasWebsite: boolean;
  hasMenu: boolean;
  resolvedOpenNow: boolean | null;
  isOperationalDataPending: boolean;
}) {
  // Prefer the resolved open/closed status whenever we have it. `resolvedOpenNow`
  // already falls back from computed-from-hours → live → detail → summary, so on
  // Android (where the website URL may be stripped as a marketplace link and hours
  // may not be published yet) we can still show "Open Now" / "Closed" as long as the
  // backend supplied an openNow signal. This prevents the preview status from
  // collapsing to "See Details" just because the platform-safe link layer blanked
  // out the outbound URL.
  if (typeof resolvedOpenNow === 'boolean') {
    return {
      previewStatusLabel: resolvedOpenNow ? 'Open Now' : 'Closed',
      previewStatusTone: (resolvedOpenNow ? 'open' : 'closed') as PreviewStatusTone,
    };
  }

  if (isOperationalDataPending) {
    return {
      previewStatusLabel: 'Checking',
      previewStatusTone: 'checking' as PreviewStatusTone,
    };
  }

  if (!hasHours) {
    return {
      previewStatusLabel: hasWebsite || hasMenu ? 'Check Website' : 'See Details',
      previewStatusTone: 'checking' as PreviewStatusTone,
    };
  }

  return {
    previewStatusLabel: 'Check Hours',
    previewStatusTone: 'default' as PreviewStatusTone,
  };
}

export function useStorefrontDetailDerivedState({
  details,
  storefront,
  isSaved,
  isVisited,
  isOperationalDataPending,
}: {
  details: StorefrontDetails | null;
  storefront: StorefrontSummary;
  isSaved: boolean;
  isVisited: boolean;
  isOperationalDataPending: boolean;
}) {
  const detailData = React.useMemo(
    () => details ?? createFallbackDetails(storefront.id),
    [details, storefront.id],
  );
  const normalizedHours = React.useMemo(
    () => normalizeStorefrontHours(detailData.hours),
    [detailData.hours],
  );
  const normalizedDetailData = React.useMemo(
    () => ({
      ...detailData,
      hours: normalizedHours,
    }),
    [detailData, normalizedHours],
  );
  const safeOutboundLinks = React.useMemo(
    () =>
      getPlatformSafeStorefrontOutboundLinks({
        platform: Platform.OS,
        website: detailData.website,
        menuUrl: detailData.menuUrl,
      }),
    [detailData.menuUrl, detailData.website],
  );
  const hasWebsite = Boolean(safeOutboundLinks.websiteUrl);
  const hasMenu = Boolean(safeOutboundLinks.menuUrl);
  // Delivery row is tappable when there's an outbound target to open (menu URL
  // preferred, website as fallback). Both already passed through the Android
  // platform-safe filter, so a stripped marketplace URL just means no target.
  const hasDeliveryTarget = Boolean(safeOutboundLinks.menuUrl ?? safeOutboundLinks.websiteUrl);
  const hasPhone = Boolean(detailData.phone);
  // App Store link is owner-entered and platform-safe everywhere (see the
  // matching note in useStorefrontDetailActions) — no outbound-link filter.
  const hasAppStore = Boolean(detailData.appStoreUrl);
  // Delivery: detail doc wins when present; fall back to the summary flag so
  // the row still resolves before details hydrate (or on Android where detail
  // commerce fields can be stripped).
  const supportsDelivery =
    typeof detailData.supportsDelivery === 'boolean'
      ? detailData.supportsDelivery
      : storefront.supportsDelivery === true;
  const isAndroid = Platform.OS === 'android';
  const editorialSummary = isPlaceholderEditorialSummary(detailData.editorialSummary)
    ? null
    : detailData.editorialSummary;
  const displayAmenities = detailData.amenities.filter(
    (amenity: string) => amenity.trim().toLowerCase() !== 'state licensed',
  );
  const hasStoreSummarySection = Boolean(editorialSummary?.trim() || displayAmenities.length);
  const hasHours = normalizedHours.length > 0;
  const hasAppReviews = detailData.appReviews.length > 0;
  const hasLiveDeals = (detailData.activePromotions?.length ?? 0) > 0;
  const visiblePhotoCount = detailData.photoUrls.length;
  const totalPhotoCount = Math.max(visiblePhotoCount, detailData.photoCount ?? visiblePhotoCount);
  const hasPhotos = visiblePhotoCount > 0;
  const lockedPhotoCount = Math.max(0, totalPhotoCount - visiblePhotoCount);
  const hasLockedPhotos = lockedPhotoCount > 0;
  const hasOperationalInfo = hasWebsite || hasMenu || hasPhone || hasHours;
  const hasAnySupplementalDetail =
    hasWebsite ||
    hasMenu ||
    hasPhone ||
    hasLiveDeals ||
    hasLockedPhotos ||
    hasStoreSummarySection ||
    hasHours ||
    hasAppReviews ||
    hasPhotos;
  const hasPromotion = Boolean(storefront.promotionText?.trim());
  const previewTone: PreviewTone = hasPromotion
    ? 'promotion'
    : isSaved
      ? 'saved'
      : isVisited
        ? 'visited'
        : 'neverVisited';
  const resolvedOpenNow = resolveStorefrontOpenNow({
    hours: normalizedHours,
    summaryOpenNow: storefront.openNow,
    detailOpenNow: detailData.openNow,
  });
  const { previewStatusLabel, previewStatusTone } = getStorefrontDetailPreviewStatus({
    hasHours,
    hasWebsite,
    hasMenu,
    resolvedOpenNow,
    isOperationalDataPending,
  });
  const getOperationalStatus = React.useCallback(
    (isAvailable: boolean) => {
      if (isAvailable) {
        return 'available' as const;
      }

      if (isOperationalDataPending) {
        return 'checking' as const;
      }

      return 'unavailable' as const;
    },
    [isOperationalDataPending],
  );
  const operationalRows = React.useMemo(
    () =>
      [
        !isAndroid
          ? {
              id: 'menu',
              icon: 'restaurant-outline' as const,
              label: 'Menu',
              value: hasMenu
                ? 'Available'
                : isOperationalDataPending
                  ? 'Checking...'
                  : 'Not listed',
              status: getOperationalStatus(hasMenu),
            }
          : null,
        {
          id: 'website',
          icon: 'globe-outline' as const,
          label: 'Website',
          value: hasWebsite
            ? getWebsiteLabel(safeOutboundLinks.websiteUrl)
            : isOperationalDataPending
              ? 'Checking...'
              : 'Not listed',
          status: getOperationalStatus(hasWebsite),
        },
        {
          id: 'phone',
          icon: 'call-outline' as const,
          label: 'Phone',
          value: hasPhone
            ? (detailData.phone ?? 'Not listed')
            : isOperationalDataPending
              ? 'Checking...'
              : 'Not listed',
          status: getOperationalStatus(hasPhone),
        },
        {
          id: 'app_store',
          icon: 'phone-portrait-outline' as const,
          label: 'Their App',
          value: hasAppStore ? 'Available on the App Store' : 'Not listed',
          status: getOperationalStatus(hasAppStore),
        },
        {
          id: 'delivery',
          icon: 'send-outline' as const,
          label: 'Delivery',
          value: supportsDelivery
            ? 'Delivers to your door'
            : isOperationalDataPending
              ? 'Checking...'
              : 'Not offered',
          status: getOperationalStatus(supportsDelivery),
        },
        {
          id: 'hours',
          icon: 'time-outline' as const,
          label: 'Hours',
          value: hasHours
            ? getHoursSummary(normalizedHours)
            : isOperationalDataPending
              ? 'Checking...'
              : 'Not listed',
          status: getOperationalStatus(hasHours),
        },
      ].filter(
        (
          row,
        ): row is {
          id: string;
          icon:
            | 'restaurant-outline'
            | 'globe-outline'
            | 'call-outline'
            | 'time-outline'
            | 'phone-portrait-outline'
            | 'send-outline';
          label: string;
          value: string;
          status: 'available' | 'checking' | 'unavailable';
        } => row !== null,
      ),
    [
      detailData.phone,
      getOperationalStatus,
      hasAppStore,
      hasHours,
      hasMenu,
      hasPhone,
      hasWebsite,
      isOperationalDataPending,
      isAndroid,
      normalizedHours,
      safeOutboundLinks.websiteUrl,
      supportsDelivery,
    ],
  );
  // Body copy only while data is pending — once rows render, the section is
  // self-explanatory and a standing explainer just adds noise.
  const operationalCardBody: string | null = isOperationalDataPending
    ? 'Checking hours and contact details…'
    : null;
  const ratingDisplay = React.useMemo(
    () =>
      getStorefrontRatingDisplay({
        publishedRating: storefront.rating,
        publishedReviewCount: storefront.reviewCount,
        appReviewCount: normalizedDetailData.appReviewCount,
        appReviews: normalizedDetailData.appReviews,
      }),
    [
      normalizedDetailData.appReviewCount,
      normalizedDetailData.appReviews,
      storefront.rating,
      storefront.reviewCount,
    ],
  );

  return {
    detailData: normalizedDetailData,
    displayAmenities,
    editorialSummary,
    hasAnySupplementalDetail,
    hasAppReviews,
    hasAppStore,
    hasHours,
    hasLiveDeals,
    hasDeliveryTarget,
    hasLockedPhotos,
    hasMenu,
    hasOperationalInfo,
    hasPhone,
    hasPhotos,
    hasStoreSummarySection,
    hasWebsite,
    operationalCardBody,
    operationalRows,
    previewStatusLabel,
    previewStatusTone,
    previewTone,
    ratingDisplay,
    supportsDelivery,
    lockedPhotoCount,
    visiblePhotoCount,
  };
}
