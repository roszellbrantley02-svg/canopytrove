export type StorefrontSummaryDocument = {
  licenseId: string;
  marketId: string;
  displayName: string;
  legalName: string;
  addressLine1: string;
  city: string;
  state: string;
  zip: string;
  latitude: number;
  longitude: number;
  distanceMiles: number;
  travelMinutes: number;
  rating: number;
  reviewCount: number;
  openNow: boolean | null;
  hours?: string[];
  isVerified: boolean;
  mapPreviewLabel: string;
  promotionText?: string | null;
  promotionBadges?: string[];
  promotionExpiresAt?: string | null;
  activePromotionId?: string | null;
  activePromotionCount?: number | null;
  favoriteFollowerCount?: number | null;
  menuUrl?: string | null;
  /** Apple App Store URL for the shop's own customer-facing app (owner-entered). */
  appStoreUrl?: string | null;
  /** True when this storefront delivers to customers' doors. Owner toggle wins over website-scan detection. */
  supportsDelivery?: boolean | null;
  verifiedOwnerBadgeLabel?: string | null;
  ownerFeaturedBadges?: string[];
  ownerCardSummary?: string | null;
  premiumCardVariant?: 'standard' | 'owner_featured' | 'hot_deal';
  promotionPlacementSurfaces?: Array<'nearby' | 'browse' | 'hot_deals'>;
  promotionPlacementScope?: 'storefront_area' | 'statewide' | null;
  placeId?: string;
  thumbnailUrl?: string | null;
  ingestSource?: 'seed' | 'registry';
  publishedAt?: string | null;
  visibilityScope?: 'public' | 'owner_private';
};

export type StorefrontDetailDocument = {
  phone: string | null;
  website: string | null;
  hours: string[];
  openNow?: boolean | null;
  hasOwnerClaim?: boolean;
  menuUrl?: string | null;
  /** Apple App Store URL for the shop's own customer-facing app (owner-entered). */
  appStoreUrl?: string | null;
  supportsDelivery?: boolean | null;
  verifiedOwnerBadgeLabel?: string | null;
  favoriteFollowerCount?: number | null;
  ownerFeaturedBadges?: string[];
  appReviewCount: number;
  appReviews: Array<{
    id: string;
    authorName: string;
    authorProfileId: string | null;
    isOwnReview?: boolean;
    rating: number;
    relativeTime: string;
    text: string;
    gifUrl?: string | null;
    tags: string[];
    helpfulCount: number;
    ownerReply?: {
      ownerUid: string;
      ownerDisplayName: string | null;
      text: string;
      respondedAt: string;
    } | null;
  }>;
  photoUrls: string[];
  amenities: string[];
  editorialSummary: string | null;
  routeMode: 'preview' | 'verified';
  ingestSource?: 'seed' | 'registry';
  publishedAt?: string | null;
  visibilityScope?: 'public' | 'owner_private';
};
