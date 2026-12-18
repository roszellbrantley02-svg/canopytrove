import React from 'react';
import { View } from 'react-native';
import { supportsStorefrontPromotionUi } from '../config/playStorePolicy';
import type { StorefrontSummary } from '../types/storefront';
import { useStorefrontOperationalStatus } from '../hooks/useStorefrontOperationalStatus';
import {
  getStorefrontRouteCardHoursState,
  getStorefrontRouteCardState,
} from './storefrontRouteCard/storefrontRouteCardState';
import { StorefrontRouteCardBody } from './storefrontRouteCard/StorefrontRouteCardSections';
import {
  StorefrontHeatGlow,
  routeStartsToHeatLevel,
} from './storefrontRouteCard/StorefrontHeatGlow';
import { StorefrontRouteCardSkiaOverlay } from './storefrontRouteCard/StorefrontRouteCardSkiaOverlay';
import { styles } from './storefrontRouteCard/storefrontRouteCardStyles';
import type { StorefrontCardVisualLane } from './storefrontRouteCard/storefrontRouteCardVisualState';
import { hasStorefrontPromotion } from '../utils/storefrontPromotions';
import { featureFlags } from '../config/featureFlags';
import { HapticPressable } from './HapticPressable';

const cardToneStyleMap: Record<StorefrontCardVisualLane, typeof styles.cardHotDeal | null> = {
  hotDeal: styles.cardHotDeal,
  ownerFeatured: styles.cardOwnerFeatured,
  saved: styles.cardSaved,
  visited: styles.cardVisited,
  newToYou: styles.cardNewToYou,
  default: null,
};

type StorefrontRouteCardProps = {
  storefront: StorefrontSummary;
  variant?: 'feature' | 'list';
  onPress?: () => void;
  onPressIn?: () => void;
  onPrimaryActionPress?: () => void;
  onPrimaryActionPressIn?: () => void;
  onSecondaryActionPress?: () => void;
  onSecondaryActionPressIn?: () => void;
  /** Opens the shop's order/delivery site when the Delivery pill is tapped. */
  onDeliveryPress?: () => void;
  primaryActionLabel?: string;
  secondaryActionLabel?: string;
  isSaved?: boolean;
  isVisited?: boolean;
  showPromotionText?: boolean;
  /** Controls image loading priority — 'high' for above-fold cards. */
  imagePriority?: 'high' | 'normal' | 'low';
};

function areStringArraysEqual(previous: string[] | undefined, next: string[] | undefined) {
  if (previous === next) {
    return true;
  }

  if (!previous || !next || previous.length !== next.length) {
    return false;
  }

  return previous.every((value, index) => value === next[index]);
}

function StorefrontRouteCardComponent({
  storefront,
  variant = 'feature',
  onPress,
  onPressIn,
  onPrimaryActionPress,
  onPrimaryActionPressIn,
  onSecondaryActionPress,
  onSecondaryActionPressIn,
  onDeliveryPress,
  primaryActionLabel = 'View Shop',
  secondaryActionLabel,
  isSaved = false,
  isVisited = false,
  showPromotionText = false,
  imagePriority = 'normal',
}: StorefrontRouteCardProps) {
  const compact = variant === 'list';
  const hasPromotion = supportsStorefrontPromotionUi && hasStorefrontPromotion(storefront);
  const { openNow, isLoading: isOperationalStatusPending } =
    useStorefrontOperationalStatus(storefront);
  const hasPublishedHours = getStorefrontRouteCardHoursState(storefront);
  const { cardVisualLane, previewStatusLabel, previewStatusTone } = getStorefrontRouteCardState({
    isSaved,
    isVisited,
    hasPromotion,
    premiumCardVariant: storefront.premiumCardVariant,
    openNow,
    isOperationalStatusPending,
    hasPublishedHours,
  });
  const heatLevel = routeStartsToHeatLevel(storefront.routeStartsPerHour ?? 0);
  const promotionAvailabilityLabel = supportsStorefrontPromotionUi
    ? hasPromotion
      ? 'Live deal available.'
      : 'No live deal highlighted.'
    : 'Storefront details available.';
  const accessibilityLabel = `${storefront.displayName}, ${storefront.city}, ${storefront.state}. ${previewStatusLabel}. ${promotionAvailabilityLabel}`;

  return (
    <HapticPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens the storefront detail screen."
      hapticType="selection"
      enableScale={false}
      onPress={onPress}
      onPressIn={onPressIn}
      style={({ pressed }) => [
        styles.card,
        cardToneStyleMap[cardVisualLane],
        compact && styles.cardCompact,
        pressed && styles.cardPressed,
      ]}
    >
      <StorefrontHeatGlow heatLevel={heatLevel} />
      <View pointerEvents="none" style={styles.cardHairline} />
      <StorefrontRouteCardBody
        storefront={storefront}
        compact={compact}
        primaryActionLabel={primaryActionLabel}
        secondaryActionLabel={secondaryActionLabel}
        onPress={onPress}
        onPressIn={onPressIn}
        onPrimaryActionPress={onPrimaryActionPress}
        onPrimaryActionPressIn={onPrimaryActionPressIn}
        onSecondaryActionPress={onSecondaryActionPress}
        onSecondaryActionPressIn={onSecondaryActionPressIn}
        onDeliveryPress={onDeliveryPress}
        showPromotionText={showPromotionText}
        cardVisualLane={cardVisualLane}
        previewStatusLabel={previewStatusLabel}
        previewStatusTone={previewStatusTone}
        imagePriority={imagePriority}
      />
      {featureFlags.cardSkiaEnabled ? <StorefrontRouteCardSkiaOverlay /> : null}
    </HapticPressable>
  );
}

function areStorefrontCardsEqual(
  previous: Readonly<StorefrontRouteCardProps>,
  next: Readonly<StorefrontRouteCardProps>,
) {
  return (
    previous.variant === next.variant &&
    previous.primaryActionLabel === next.primaryActionLabel &&
    previous.secondaryActionLabel === next.secondaryActionLabel &&
    previous.isSaved === next.isSaved &&
    previous.isVisited === next.isVisited &&
    previous.showPromotionText === next.showPromotionText &&
    previous.storefront.id === next.storefront.id &&
    previous.storefront.displayName === next.storefront.displayName &&
    previous.storefront.addressLine1 === next.storefront.addressLine1 &&
    previous.storefront.city === next.storefront.city &&
    previous.storefront.state === next.storefront.state &&
    previous.storefront.zip === next.storefront.zip &&
    previous.storefront.rating === next.storefront.rating &&
    previous.storefront.reviewCount === next.storefront.reviewCount &&
    previous.storefront.distanceMiles === next.storefront.distanceMiles &&
    previous.storefront.openNow === next.storefront.openNow &&
    areStringArraysEqual(previous.storefront.hours, next.storefront.hours) &&
    previous.storefront.isVerified === next.storefront.isVerified &&
    previous.storefront.promotionText === next.storefront.promotionText &&
    areStringArraysEqual(previous.storefront.promotionBadges, next.storefront.promotionBadges) &&
    previous.storefront.promotionExpiresAt === next.storefront.promotionExpiresAt &&
    previous.storefront.activePromotionId === next.storefront.activePromotionId &&
    previous.storefront.activePromotionCount === next.storefront.activePromotionCount &&
    previous.storefront.verifiedOwnerBadgeLabel === next.storefront.verifiedOwnerBadgeLabel &&
    areStringArraysEqual(
      previous.storefront.ownerFeaturedBadges,
      next.storefront.ownerFeaturedBadges,
    ) &&
    previous.storefront.ownerCardSummary === next.storefront.ownerCardSummary &&
    previous.storefront.premiumCardVariant === next.storefront.premiumCardVariant &&
    previous.storefront.thumbnailUrl === next.storefront.thumbnailUrl &&
    previous.storefront.routeStartsPerHour === next.storefront.routeStartsPerHour &&
    (previous.storefront.ocmVerification?.licensed ?? null) ===
      (next.storefront.ocmVerification?.licensed ?? null) &&
    (previous.storefront.ocmVerification?.asOf ?? null) ===
      (next.storefront.ocmVerification?.asOf ?? null) &&
    (previous.storefront.paymentMethods?.asOf ?? null) ===
      (next.storefront.paymentMethods?.asOf ?? null) &&
    (previous.storefront.paymentMethods?.methods.length ?? 0) ===
      (next.storefront.paymentMethods?.methods.length ?? 0) &&
    previous.imagePriority === next.imagePriority &&
    previous.onPress === next.onPress &&
    previous.onPressIn === next.onPressIn &&
    previous.onPrimaryActionPress === next.onPrimaryActionPress &&
    previous.onPrimaryActionPressIn === next.onPrimaryActionPressIn &&
    previous.onSecondaryActionPress === next.onSecondaryActionPress &&
    previous.onSecondaryActionPressIn === next.onSecondaryActionPressIn &&
    previous.onDeliveryPress === next.onDeliveryPress
  );
}

export const StorefrontRouteCard = React.memo(
  StorefrontRouteCardComponent,
  areStorefrontCardsEqual,
);
