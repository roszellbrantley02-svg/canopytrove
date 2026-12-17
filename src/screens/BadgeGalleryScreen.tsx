import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MotionInView } from '../components/MotionInView';
import { ScreenShell } from '../components/ScreenShell';
import { withScreenErrorBoundary } from '../components/withScreenErrorBoundary';
import { useStorefrontRewardsController } from '../context/StorefrontController';
import { useProfileDerivedState } from './profile/useProfileDerivedState';
import { useStorefrontProfileController } from '../context/StorefrontController';
import { BadgeMedallion } from '../components/BadgeMedallion';
import { colors, spacing, textStyles, motion, radii } from '../theme/tokens';

/** Tier when present (e.g. "bronze"), otherwise the category — pills render uppercase. */
function tierLabel(badge: { tier?: string | null; category?: string }): string {
  return badge.tier ?? badge.category ?? 'badge';
}

function BadgeGalleryScreenInner() {
  const { badgeDefinitions, gamificationState, levelTitle } = useStorefrontRewardsController();
  const { appProfile, profileId } = useStorefrontProfileController();

  const { earnedBadges, nextBadges } = useProfileDerivedState({
    appProfile,
    badgeDefinitions,
    backendSeedStatus: null,
    gamificationState,
    levelTitle,
    profileId,
    rank: null,
  });

  // Everything not earned and not in the measurable-progress list — ornamental
  // trophies, special events, and badges whose metric isn't tracked yet.
  // Shown as a locked catalog so new members see the full trove of what's
  // achievable, not an empty "earn your first one" screen.
  const lockedBadges = React.useMemo(() => {
    const earnedIds = new Set(earnedBadges.map((badge) => badge.id));
    const progressIds = new Set(nextBadges.map((item) => item.badge.id));
    return badgeDefinitions.filter(
      (badge) => !earnedIds.has(badge.id) && !progressIds.has(badge.id),
    );
  }, [badgeDefinitions, earnedBadges, nextBadges]);

  const totalDefinitions = badgeDefinitions.length;
  const subtitle =
    earnedBadges.length > 0
      ? `${earnedBadges.length} earned of ${totalDefinitions}`
      : `${totalDefinitions} milestones to unlock`;

  const hasAnythingToShow =
    earnedBadges.length > 0 || nextBadges.length > 0 || lockedBadges.length > 0;

  return (
    <ScreenShell eyebrow="Profile" title="Trophy Case" subtitle={subtitle} showHero={false}>
      {!hasAnythingToShow ? (
        <MotionInView delay={motion.quick}>
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>No badges yet</Text>
            <Text style={styles.emptyBody}>
              Earn badges by visiting storefronts, writing reviews, and building your reputation.
            </Text>
          </View>
        </MotionInView>
      ) : (
        <View style={styles.container}>
          {earnedBadges.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Earned Badges</Text>
                <Text style={styles.sectionCount}>{earnedBadges.length}</Text>
              </View>
              <View style={styles.badgeGrid}>
                {earnedBadges.map((item, index) => (
                  <View key={item.id} style={styles.gridColumn}>
                    {/* Stagger the first few badges only — long chains of
                        JS-driven Animated.timing compete with scroll compositing. */}
                    <MotionInView dense delay={index < 6 ? index * 40 : 240}>
                      <View
                        style={[
                          styles.badgeCard,
                          { borderColor: `${item.color}55`, backgroundColor: `${item.color}12` },
                        ]}
                      >
                        <BadgeMedallion
                          icon={item.icon}
                          tier={item.tier}
                          color={item.color}
                          size={84}
                        />
                        <Text style={styles.badgeName} numberOfLines={2}>
                          {item.name}
                        </Text>
                        <Text style={styles.badgeDescription} numberOfLines={3}>
                          {item.description}
                        </Text>
                        <View style={styles.badgeTierPill}>
                          <Text style={styles.badgeTierPillText}>{tierLabel(item)}</Text>
                        </View>
                      </View>
                    </MotionInView>
                  </View>
                ))}
              </View>
            </View>
          )}

          {nextBadges.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>In Progress</Text>
                <Text style={styles.sectionCount}>{nextBadges.length}</Text>
              </View>
              <View style={styles.progressList}>
                {nextBadges.map((item, index) => (
                  <MotionInView key={item.badge.id} dense delay={index < 6 ? index * 40 : 240}>
                    <View style={styles.progressCard}>
                      <View style={styles.progressHeader}>
                        <BadgeMedallion
                          icon={item.badge.icon}
                          tier={item.badge.tier}
                          color={item.badge.color}
                          size={52}
                        />
                        <View style={styles.progressText}>
                          <Text style={styles.progressTitle}>{item.badge.name}</Text>
                          <Text style={styles.progressDescription} numberOfLines={2}>
                            {item.badge.description}
                          </Text>
                        </View>
                        <Text style={styles.progressLabel}>{item.label}</Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${Math.max(6, item.progress * 100)}%`,
                              backgroundColor: item.badge.color,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </MotionInView>
                ))}
              </View>
            </View>
          )}

          {lockedBadges.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Locked</Text>
                <Text style={styles.sectionCount}>{lockedBadges.length}</Text>
              </View>
              <View style={styles.badgeGrid}>
                {lockedBadges.map((item, index) => (
                  <View key={item.id} style={styles.gridColumn}>
                    <MotionInView dense delay={index < 6 ? index * 40 : 240}>
                      <View style={[styles.badgeCard, styles.badgeCardLocked]}>
                        <BadgeMedallion
                          icon={item.icon}
                          tier={item.tier}
                          color={colors.textMuted}
                          size={76}
                          locked
                        />
                        <Text style={[styles.badgeName, styles.badgeNameLocked]} numberOfLines={2}>
                          {item.name}
                        </Text>
                        <Text style={styles.badgeDescription} numberOfLines={3}>
                          {item.description}
                        </Text>
                        <View style={[styles.badgeTierPill, styles.badgeTierPillLocked]}>
                          <Text style={[styles.badgeTierPillText, styles.badgeTierPillTextLocked]}>
                            {tierLabel(item)}
                          </Text>
                        </View>
                      </View>
                    </MotionInView>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      )}
    </ScreenShell>
  );
}

export const BadgeGalleryScreen = withScreenErrorBoundary(
  BadgeGalleryScreenInner,
  'badge-gallery-screen',
);

const styles = StyleSheet.create({
  container: {
    gap: spacing.xxl,
  },
  section: {
    gap: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...textStyles.section,
    color: colors.text,
  },
  sectionCount: {
    ...textStyles.caption,
    color: colors.textMuted,
    backgroundColor: 'rgba(143, 255, 209, 0.06)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  /** Equal-width grid cell — the fix for FlatList numColumns cards that
   *  sized to content on web and left ragged rows. */
  gridColumn: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 150,
  },
  badgeCard: {
    flex: 1,
    alignItems: 'center',
    // minHeight absorbs 1-vs-2-line description differences so every card in
    // a row ends at the same height instead of staggering by 16px.
    minHeight: 233,
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: 'rgba(8, 14, 19, 0.72)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    shadowColor: colors.shadow,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
    overflow: 'hidden',
  },
  badgeName: {
    ...textStyles.body,
    color: colors.text,
    fontWeight: '700',
    textAlign: 'center',
  },
  badgeDescription: {
    ...textStyles.caption,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
  badgeTierPill: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(232, 160, 0, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(232, 160, 0, 0.38)',
  },
  badgeTierPillText: {
    ...textStyles.caption,
    color: colors.gold,
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  badgeCardLocked: {
    opacity: 0.82,
    backgroundColor: 'rgba(8, 14, 19, 0.55)',
    borderColor: 'rgba(255, 251, 247, 0.08)',
  },
  badgeNameLocked: {
    color: colors.textMuted,
  },
  badgeTierPillLocked: {
    backgroundColor: 'rgba(255, 251, 247, 0.06)',
    borderColor: 'rgba(255, 251, 247, 0.12)',
  },
  badgeTierPillTextLocked: {
    color: colors.textMuted,
  },
  progressList: {
    gap: spacing.md,
  },
  progressCard: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(8, 14, 19, 0.72)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  progressText: {
    flex: 1,
    gap: spacing.xs,
  },
  progressTitle: {
    ...textStyles.body,
    color: colors.text,
    fontWeight: '600',
  },
  progressDescription: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 16,
  },
  progressLabel: {
    ...textStyles.caption,
    color: colors.textSoft,
    fontWeight: '600',
    textAlign: 'right',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(143, 255, 209, 0.08)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyContainer: {
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyTitle: {
    ...textStyles.section,
    color: colors.text,
  },
  emptyBody: {
    ...textStyles.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
