import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme/tokens';

export const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceGlassStrong,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    overflow: 'hidden',
    shadowColor: colors.shadow,
    shadowOpacity: 0.26,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  cardCompact: {
    // Compact variant inherits the unified card shell.
  },
  cardHotDeal: {
    backgroundColor: 'rgba(33, 16, 17, 0.96)',
    borderColor: 'rgba(255,122,122,0.22)',
  },
  cardOwnerFeatured: {
    backgroundColor: 'rgba(18, 34, 29, 0.96)',
    borderColor: 'rgba(0,245,140,0.22)',
  },
  cardSaved: {
    backgroundColor: 'rgba(15, 27, 21, 0.96)',
    borderColor: 'rgba(0,245,140,0.18)',
  },
  cardVisited: {
    backgroundColor: 'rgba(14, 23, 36, 0.96)',
    borderColor: 'rgba(77,156,255,0.18)',
  },
  cardNewToYou: {
    backgroundColor: 'rgba(36, 28, 14, 0.96)',
    borderColor: 'rgba(247,199,101,0.20)',
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.988 }],
  },
  /** Hairline highlight along the top edge — catches light like real glass. */
  cardHairline: {
    position: 'absolute',
    top: 0,
    left: spacing.xl,
    right: spacing.xl,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  previewWrap: {
    // Preview sits flush inside the unified card shell — no extra padding or shadow.
  },
  body: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    paddingTop: spacing.lg,
    gap: spacing.lg,
    backgroundColor: 'transparent',
  },
  /** Lane-tinted gradient wash over the card body — gives each state a bit of vibrancy. */
  bodyDefault: {
    backgroundColor: 'transparent',
  },
  bodyHotDeal: {
    backgroundColor: 'rgba(255, 90, 80, 0.10)',
  },
  bodyOwnerFeatured: {
    backgroundColor: 'rgba(0, 245, 140, 0.07)',
  },
  bodySaved: {
    backgroundColor: 'rgba(0, 245, 140, 0.05)',
  },
  bodyVisited: {
    backgroundColor: 'rgba(77, 156, 255, 0.07)',
  },
  bodyNewToYou: {
    backgroundColor: 'rgba(247, 199, 101, 0.08)',
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  kickerChip: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderWidth: 1,
  },
  kickerChipDefault: {
    backgroundColor: 'rgba(245, 200, 106, 0.16)',
    borderColor: 'rgba(245, 200, 106, 0.38)',
  },
  kickerChipHotDeal: {
    backgroundColor: 'rgba(255, 122, 122, 0.12)',
    borderColor: 'rgba(255, 122, 122, 0.24)',
  },
  kickerChipOwnerFeatured: {
    backgroundColor: 'rgba(0, 245, 140, 0.10)',
    borderColor: 'rgba(0, 245, 140, 0.22)',
  },
  kickerChipSaved: {
    backgroundColor: 'rgba(0, 245, 140, 0.09)',
    borderColor: 'rgba(0, 245, 140, 0.18)',
  },
  kickerChipVisited: {
    backgroundColor: 'rgba(77, 156, 255, 0.12)',
    borderColor: 'rgba(77, 156, 255, 0.24)',
  },
  kickerChipNewToYou: {
    backgroundColor: 'rgba(245, 200, 106, 0.12)',
    borderColor: 'rgba(245, 200, 106, 0.24)',
  },
  kickerChipText: {
    ...textStyles.labelCaps,
    color: colors.goldSoft,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  kickerChipTextHotDeal: {
    color: '#FFC9C0',
  },
  kickerChipTextOwnerFeatured: {
    color: colors.primary,
  },
  kickerChipTextSaved: {
    color: '#8FF2C3',
  },
  kickerChipTextVisited: {
    color: colors.blue,
  },
  kickerChipTextNewToYou: {
    color: colors.warning,
  },
  kickerMetric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  kickerMetricText: {
    ...textStyles.caption,
    fontFamily: fontFamilies.bodyBold,
    color: colors.textSoft,
  },
  ownerHeadlineChip: {
    maxWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(0,245,140,0.22)',
    backgroundColor: 'rgba(0,245,140,0.08)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  ownerHeadlineText: {
    ...textStyles.labelCaps,
    color: colors.primary,
  },
  ownerSummaryText: {
    ...textStyles.body,
    color: colors.textMuted,
    lineHeight: 20,
  },
  ownerBadgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  ownerBadge: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(0,245,140,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(0,245,140,0.24)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  ownerBadgeText: {
    ...textStyles.labelCaps,
    color: colors.primary,
  },
  promotionBadgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  promotionBadge: {
    maxWidth: '100%',
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,122,122,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,122,122,0.28)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  promotionBadgeText: {
    ...textStyles.labelCaps,
    color: '#FFC0C0',
  },
  promotionBadgeExpiry: {
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  promotionBadgeExpiryText: {
    ...textStyles.caption,
    fontFamily: fontFamilies.bodyBold,
    color: colors.textSoft,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: -2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  statusOpen: {
    borderColor: 'rgba(0,245,140,0.28)',
    backgroundColor: 'rgba(0,245,140,0.08)',
  },
  statusClosed: {
    borderColor: 'rgba(255,122,122,0.28)',
    backgroundColor: 'rgba(255,122,122,0.08)',
  },
  statusVerified: {
    borderColor: 'rgba(0,245,140,0.28)',
    backgroundColor: 'rgba(0,245,140,0.08)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  statusDotOpen: {
    backgroundColor: colors.primary,
  },
  statusDotClosed: {
    backgroundColor: colors.danger,
  },
  statusText: {
    ...textStyles.labelCaps,
    color: colors.text,
  },
  title: {
    flex: 1,
    fontFamily: fontFamilies.display,
    color: colors.text,
    fontSize: 23,
    lineHeight: 29,
    letterSpacing: -0.4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(8, 14, 19, 0.62)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  metaChipText: {
    ...textStyles.caption,
    fontFamily: fontFamilies.bodyBold,
    color: colors.textMuted,
  },
  /** Rating chip gets a faint gold wash so the hero metric pops. */
  metaChipRating: {
    borderColor: 'rgba(245,200,106,0.30)',
    backgroundColor: 'rgba(245,200,106,0.07)',
  },
  metaChipRatingText: {
    color: colors.goldSoft,
  },
  /** Owner's own App Store app — purple wash to match the Studio family. */
  metaChipAppStore: {
    borderColor: 'rgba(167,139,250,0.30)',
    backgroundColor: 'rgba(167,139,250,0.08)',
  },
  metaChipAppStoreText: {
    color: '#C4B5FD',
  },
  /** Delivery-capable storefront — green wash matching the accent token. */
  metaChipDelivery: {
    borderColor: 'rgba(46,204,113,0.30)',
    backgroundColor: 'rgba(46,204,113,0.08)',
  },
  metaChipDeliveryText: {
    color: '#8FF2C3',
  },
  ratingHelperText: {
    ...textStyles.caption,
    fontFamily: fontFamilies.bodyMedium,
    color: colors.textSoft,
    lineHeight: 18,
  },
  promotionBanner: {
    minHeight: 46,
    borderRadius: radii.lg,
    backgroundColor: colors.danger,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    shadowColor: colors.danger,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  promotionText: {
    flex: 1,
    ...textStyles.bodyStrong,
    color: colors.background,
    lineHeight: 20,
  },
  promotionTeaserBanner: {
    minHeight: 46,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(8, 14, 19, 0.82)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  promotionTeaserText: {
    flex: 1,
    ...textStyles.bodyStrong,
    color: colors.text,
    lineHeight: 20,
  },
  /** Gradient shell — the LinearGradient paints the gold face. */
  primaryCta: {
    minHeight: 52,
    borderRadius: radii.lg,
    overflow: 'hidden',
    shadowColor: colors.gold,
    shadowOpacity: 0.24,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 7,
  },
  primaryCtaInner: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  primaryCtaSplit: {
    flex: 1,
  },
  primaryCtaText: {
    ...textStyles.button,
    color: colors.backgroundDeep,
    letterSpacing: 0.2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  secondaryCta: {
    flex: 1,
    minHeight: 52,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(8, 14, 19, 0.80)',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 5 },
  },
  secondaryCtaText: {
    ...textStyles.button,
    color: colors.text,
    letterSpacing: 0.3,
  },
  heatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  heatChipText1: { color: '#FFB450' },
  heatChipText2: { color: '#FFA032' },
  heatChipText3: { color: '#FF7820' },
  heatChipText4: { color: '#FF5014' },
  heatChipText5: { color: '#FF320A' },
});
