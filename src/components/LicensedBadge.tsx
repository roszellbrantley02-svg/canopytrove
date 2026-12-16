import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppUiIcon } from '../icons/AppUiIcon';
import { colors, fontFamilies, radii, spacing, typography } from '../theme/tokens';
import type { OcmVerification } from '../types/storefrontBaseTypes';

type LicensedBadgeProps = {
  verification: OcmVerification | null | undefined;
  /**
   * Trustworthy fallback signal: the storefront was ingested from the OCM
   * registry pipeline (`isVerified === true` on the summary). When the
   * dynamic on-the-fly OCM match fails (address normalization mismatches,
   * 1500ms enrichment timeout, transient cache miss), this fallback keeps
   * the badge stable for every registry-ingested shop. The badge is
   * deliberately simpler in fallback mode — no license number, no freshness
   * date — because we don't have those details available without the
   * dynamic match. Pass false / omit when the badge should ONLY appear if
   * the dynamic verification succeeded (e.g. user-entered Verify form).
   */
  isVerifiedFallback?: boolean;
  /** "full" shows the verified record + freshness; "inline" is a compact pill. */
  variant?: 'full' | 'inline';
};

function formatAsOf(asOfIso: string | null | undefined): string | null {
  if (!asOfIso) return null;
  const asOfDate = new Date(asOfIso);
  if (Number.isNaN(asOfDate.getTime())) return null;
  const now = new Date();
  const sameDay =
    asOfDate.getFullYear() === now.getFullYear() &&
    asOfDate.getMonth() === now.getMonth() &&
    asOfDate.getDate() === now.getDate();
  if (sameDay) return 'today';
  return asOfDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function LicensedBadge({
  verification,
  isVerifiedFallback = false,
  variant = 'full',
}: LicensedBadgeProps) {
  const dynamicallyVerified = Boolean(verification?.licensed);
  if (!dynamicallyVerified && !isVerifiedFallback) return null;

  const freshness = dynamicallyVerified ? formatAsOf(verification?.asOf) : null;
  const accessibilityLabel = freshness
    ? `Verified licensed dispensary per OCM public records, updated ${freshness}`
    : 'Verified licensed dispensary per OCM public records';

  if (variant === 'inline') {
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel="Verified licensed per OCM public records"
        style={styles.inlinePill}
      >
        <AppUiIcon name="shield-checkmark-solid" size={12} color={colors.primary} />
        <Text style={styles.inlineText}>Licensed</Text>
      </View>
    );
  }

  return (
    <LinearGradient
      colors={['rgba(0, 245, 140, 0.13)', 'rgba(8, 16, 13, 0.9)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View
        accessibilityRole="summary"
        accessibilityLabel={accessibilityLabel}
        style={styles.row}
      >
        <View style={styles.iconWell}>
          <AppUiIcon name="shield-checkmark-solid" size={21} color="#7CFFC4" />
        </View>
        <View style={styles.copy}>
          <Text style={styles.kicker}>OCM Public Records</Text>
          <Text style={styles.title}>Verified licensed dispensary</Text>
          {verification?.licenseNumber ? (
            <Text numberOfLines={1} ellipsizeMode="middle" style={styles.metaValue}>
              License {verification.licenseNumber}
            </Text>
          ) : null}
        </View>
        {freshness ? (
          <View style={styles.freshPill}>
            <Text numberOfLines={1} style={styles.freshPillText}>
              Updated {freshness}
            </Text>
          </View>
        ) : null}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderColor: 'rgba(0, 245, 140, 0.30)',
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: spacing.lg,
    shadowColor: colors.primary,
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 7,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWell: {
    width: 42,
    height: 42,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(0, 245, 140, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(0, 245, 140, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  kicker: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 9.5,
    letterSpacing: 1.1,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: fontFamilies.display,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.2,
    color: colors.text,
  },
  metaValue: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: typography.caption,
    color: colors.textMuted,
    letterSpacing: 0.3,
  },
  freshPill: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    backgroundColor: 'rgba(0, 245, 140, 0.10)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 245, 140, 0.30)',
  },
  freshPillText: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 10.5,
    letterSpacing: 0.3,
    color: '#8FF2C3',
  },
  inlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(0, 245, 140, 0.10)',
    borderColor: 'rgba(0, 245, 140, 0.24)',
    borderWidth: StyleSheet.hairlineWidth,
    // Hug the content — without this the pill stretches to full width in
    // the card's column body and reads as an elongated green bar.
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  inlineText: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: typography.caption,
    color: colors.primary,
  },
});
