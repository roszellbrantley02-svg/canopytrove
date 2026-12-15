import React from 'react';
import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { withScreenErrorBoundary } from '../components/withScreenErrorBoundary';
import { MotionInView } from '../components/MotionInView';
import { ScreenShell } from '../components/ScreenShell';
import { SectionCard } from '../components/SectionCard';
import { AppUiIcon } from '../icons/AppUiIcon';
import { captureMonitoringException } from '../services/sentryMonitoringService';

import type { RootStackParamList } from '../navigation/RootNavigator';
import { AttentionCard } from '../components/AttentionCard';
import { QuickActionsRow, type QuickAction } from '../components/QuickActionsRow';
import { OwnerPortalBrandActivityCard } from './ownerPortal/OwnerPortalBrandActivityCard';
import { OwnerPortalLicenseComplianceCard } from './ownerPortal/OwnerPortalLicenseComplianceCard';
import {
  getJourneyItems,
  getOwnerHomeDerivedMetrics,
  getOwnerStatusChips,
} from './ownerPortal/ownerPortalHomeData';
import { OwnerPortalHomeHero } from './ownerPortal/OwnerPortalHomeHero';
import { OwnerPortalHomeRoiSection } from './ownerPortal/OwnerPortalHomeRoiSection';
import { OwnerPortalStageList } from './ownerPortal/OwnerPortalStageList';
import { useOwnerPortalHomeScreenModel } from './ownerPortal/useOwnerPortalHomeScreenModel';
import { useOwnerPortalWorkspace } from './ownerPortal/useOwnerPortalWorkspace';
import { OwnerLocationSwitcher } from '../components/OwnerLocationSwitcher';
import { HapticPressable } from '../components/HapticPressable';
import type { OwnerPortalWorkspaceDocument } from '../types/ownerPortal';
import type { AppUiIconName } from '../icons/AppUiIcon';
import { colors, radii, spacing, textStyles, typography } from '../theme/tokens';

type OwnerPortalHomeRoute = RouteProp<RootStackParamList, 'OwnerPortalHome'>;

function logSilentError(label: string) {
  return (error: unknown) => {
    if (__DEV__) {
      console.warn(`[OwnerPortalHome] ${label}:`, error);
    } else {
      // Report to Sentry in production
      captureMonitoringException(error, {
        source: 'OwnerPortalHome',
        tags: { errorContext: label },
      });
    }
  };
}

interface AttentionItem {
  key: string;
  title: string;
  body: string;
  iconName: AppUiIconName;
  tone: 'warning' | 'danger' | 'info' | 'success';
}

/**
 * Compute attention items from workspace data.
 */
function getAttentionItems(workspace: OwnerPortalWorkspaceDocument | null): AttentionItem[] {
  const items: AttentionItem[] = [];

  if (!workspace) {
    return items;
  }

  // Unreplied reviews
  const unrepliedCount = workspace?.recentReviews?.filter((r) => !r.ownerReply).length ?? 0;
  if (unrepliedCount > 0) {
    items.push({
      key: 'reviews',
      title: `${unrepliedCount} reviews need replies`,
      body: 'Respond to keep engagement high.',
      iconName: 'chatbubble-ellipses-outline',
      tone: 'warning',
    });
  }

  // License compliance
  const renewalStatus = workspace?.licenseCompliance?.renewalStatus;
  if (renewalStatus === 'urgent' || renewalStatus === 'expired') {
    items.push({
      key: 'license',
      title: 'License needs attention',
      body: `Status: ${renewalStatus}`,
      iconName: 'shield-checkmark-outline',
      tone: 'danger',
    });
  }

  // Follower milestone
  const followers = workspace?.metrics?.followerCount ?? 0;
  if (followers > 0) {
    items.push({
      key: 'followers',
      title: `${followers} ${followers === 1 ? 'follower' : 'followers'}`,
      body: 'Your storefront community is growing.',
      iconName: 'people-outline',
      tone: 'success',
    });
  }

  return items;
}

function OwnerPortalHomeScreenInner() {
  const isAndroid = Platform.OS === 'android';
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<OwnerPortalHomeRoute>();
  const preview = route.params?.preview ?? false;
  const roiSectionRef = React.useRef<View>(null);
  const {
    accessState,
    authSession,
    claimedStorefront: _claimedStorefront,
    isLoading: _isLoading,
    ownerProfile,
  } = useOwnerPortalHomeScreenModel(preview);
  const {
    actionPlan,
    isAiLoading,
    isSaving,
    refreshActionPlan,
    saveLicenseCompliance,
    workspace,
    isLoading: isWorkspaceLoading,
    activeLocationId,
    locations,
    switchLocation,
    tierUpgradePrompt,
    dismissTierUpgradePrompt,
  } = useOwnerPortalWorkspace(preview);
  const ownerTier = workspace?.tier ?? 'verified';
  const isProTier = ownerTier === 'pro';
  const isGrowthOrAbove = ownerTier === 'growth' || ownerTier === 'pro';
  const homeMetrics = getOwnerHomeDerivedMetrics(workspace);
  const attentionItems = getAttentionItems(workspace);

  // Compute quick actions
  const quickActions: QuickAction[] = [
    {
      key: 'reviews',
      label: 'Reviews',
      iconName: 'chatbubble-ellipses-outline',
      onPress: () => {
        navigation.navigate('OwnerPortalReviewInbox', undefined);
      },
      badge: workspace?.recentReviews?.filter((r) => !r.ownerReply).length ?? 0,
    },
    {
      key: 'create-deal',
      label: isAndroid ? 'Create Update' : 'Create Offer',
      iconName: 'megaphone-outline',
      locked: !isGrowthOrAbove,
      onPress: () => {
        if (isGrowthOrAbove) {
          navigation.navigate('OwnerPortalPromotions', undefined);
        } else {
          navigation.navigate('OwnerPortalSubscription', undefined);
        }
      },
    },
    {
      key: 'edit-listing',
      label: 'Storefront',
      iconName: 'storefront-outline',
      onPress: () => {
        navigation.navigate('OwnerPortalProfileTools', undefined);
      },
    },
    {
      key: 'badges',
      label: 'Badges',
      iconName: 'ribbon-outline',
      locked: !isGrowthOrAbove,
      onPress: () => {
        if (isGrowthOrAbove) {
          navigation.navigate('OwnerPortalBadges', undefined);
        } else {
          navigation.navigate('OwnerPortalSubscription', undefined);
        }
      },
    },
    {
      key: 'hours',
      label: 'Hours',
      iconName: 'time-outline',
      onPress: () => {
        navigation.navigate('OwnerPortalHours', undefined);
      },
    },
    {
      key: 'metrics',
      label: 'Activity',
      iconName: 'stats-chart-outline',
      onPress: () => {
        roiSectionRef.current?.measureInWindow((_x, y) => {
          // measureInWindow gives viewport coords; ScreenShell's ScrollView is
          // the only scroller on this screen so scroll to just above it.
          const scroller = (globalThis as any).document
            ? [...(globalThis as any).document.querySelectorAll('div')].find(
                (d: Element) =>
                  ['auto', 'scroll'].includes(
                    getComputedStyle(d).overflowY,
                  ) && d.scrollHeight > 500,
              )
            : null;
          if (scroller) {
            scroller.scrollTop = Math.max(0, y - 120);
          }
        });
      },
    },
    {
      key: 'brands',
      label: 'Brands',
      iconName: 'pricetag-outline',
      onPress: () => {
        navigation.navigate('OwnerPortalBrandRoster', undefined);
      },
    },
    {
      key: 'payments',
      label: 'Payments',
      iconName: 'layers-outline',
      locked: !isGrowthOrAbove,
      onPress: () => {
        if (isGrowthOrAbove) {
          navigation.navigate('OwnerPortalPaymentMethods', undefined);
        } else {
          navigation.navigate('OwnerPortalSubscription', undefined);
        }
      },
    },
  ];

  const ownerStatusChips = getOwnerStatusChips({
    preview,
    allowlisted: accessState.allowlisted,
    ownerProfile,
  });
  const journeyItems = getJourneyItems({
    preview,
    signedIn: authSession.status === 'authenticated',
    hasBusinessDetails: Boolean(
      ownerProfile?.legalName?.trim() && ownerProfile?.companyName?.trim(),
    ),
    hasClaimedListing: Boolean(ownerProfile?.dispensaryId),
    businessVerificationStatus: ownerProfile?.businessVerificationStatus,
    identityVerificationStatus: ownerProfile?.identityVerificationStatus,
    subscriptionStatus: ownerProfile?.subscriptionStatus,
  });

  // Check if onboarding is complete
  const isOnboardingComplete = ownerProfile?.onboardingStep === 'completed';

  // Get first active promotion or null
  const activePromotion = workspace?.promotions?.find((p) => p.status === 'active') ?? null;

  return (
    <ScreenShell
      eyebrow="Owner Portal"
      title="Business dashboard"
      subtitle={
        isAndroid
          ? 'Gallery, reviews, updates, hours, and billing in one place.'
          : 'Gallery, reviews, offers, hours, and billing in one place.'
      }
      headerPill="Business"
      showHero={false}
    >
      <View style={localStyles.scrollContent}>
        {/* 1. Hero */}
        <MotionInView delay={70}>
          <OwnerPortalHomeHero
            chips={ownerStatusChips}
            managedStorefrontCount={
              locations.length > 0 ? locations.length : ownerProfile?.dispensaryId ? 1 : 0
            }
            preview={preview}
            savedFollowers={workspace?.metrics.followerCount ?? 0}
            trackedActions7d={workspace ? homeMetrics.totalActions7d : 0}
          />
        </MotionInView>

        {/* 1b. Location Switcher (multi-location Pro owners only) */}
        {locations.length > 1 ? (
          <MotionInView delay={80}>
            <OwnerLocationSwitcher
              locations={locations}
              activeLocationId={activeLocationId}
              onSelectLocation={switchLocation}
            />
          </MotionInView>
        ) : null}

        {/* 1c. Tier Upgrade Prompt */}
        {tierUpgradePrompt ? (
          <MotionInView delay={85}>
            <View style={localStyles.tierUpgradeBanner}>
              <View style={localStyles.tierUpgradeContent}>
                <AppUiIcon name="lock-closed-outline" size={20} color={colors.gold} />
                <Text style={localStyles.tierUpgradeText}>{tierUpgradePrompt.message}</Text>
              </View>
              <View style={localStyles.tierUpgradeActions}>
                <HapticPressable
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('OwnerPortalSubscription', undefined)}
                  style={localStyles.upgradeButton}
                  hapticType="selection"
                >
                  <Text style={localStyles.upgradeButtonText}>View Plans</Text>
                </HapticPressable>
                <HapticPressable
                  accessibilityRole="button"
                  onPress={dismissTierUpgradePrompt}
                  style={localStyles.dismissButton}
                  hapticType="selection"
                  enableScale={false}
                >
                  <Text style={localStyles.dismissButtonText}>Dismiss</Text>
                </HapticPressable>
              </View>
            </View>
          </MotionInView>
        ) : null}

        {/* 1d. AI Shop Bootstrap CTA — paste your website URL, AI fills out
            your Canopy Trove listing in ~60 seconds. See
            docs/AI_SHOP_BOOTSTRAP.md. Always visible at top so the
            owner can re-bootstrap any time their site changes. */}
        <MotionInView delay={92}>
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Set up your shop in 60 seconds with AI"
            onPress={() => navigation.navigate('OwnerPortalShopBootstrap', undefined)}
            style={localStyles.bootstrapBanner}
            hapticType="selection"
          >
            <View style={localStyles.bootstrapBannerIconWrap}>
              <AppUiIcon name="sparkles" size={20} color={colors.gold} />
            </View>
            <View style={localStyles.bootstrapBannerCopy}>
              <Text style={localStyles.bootstrapBannerTitle}>Set up your shop in 60 seconds</Text>
              <Text style={localStyles.bootstrapBannerBody}>
                Paste your website URL — our AI fills out your Canopy Trove listing automatically.
                Free for verified shops.
              </Text>
            </View>
            <AppUiIcon name="chevron-forward" size={18} color={colors.textMuted} />
          </HapticPressable>
        </MotionInView>

        {/* 2. Attention Bar - only show if there are items */}
        {attentionItems.length > 0 ? (
          <MotionInView delay={100}>
            <View style={localStyles.sectionSpaced}>
              {attentionItems.map((item) => (
                <AttentionCard
                  key={item.key}
                  title={item.title}
                  body={item.body}
                  iconName={item.iconName}
                  tone={item.tone}
                />
              ))}
            </View>
          </MotionInView>
        ) : null}

        {/* 3. Quick Actions Row */}
        {ownerProfile?.dispensaryId ? (
          <MotionInView delay={130}>
            <View style={localStyles.sectionSpaced}>
              <QuickActionsRow actions={quickActions} />
            </View>
          </MotionInView>
        ) : null}

        {/* 3b. Unlock more — optional credibility upgrade.
             Subscriptions on iOS go through Apple In-App Purchase
             (StoreKit), so there's no scenario today where money flows
             FROM us TO an owner. Stripe Identity (the "Enable payouts"
             card we used to surface here) was groundwork for a payout
             feature that doesn't exist; tapping it ran owners through a
             60-second ID scan that unlocked nothing visible. Removed
             the card to stop misleading owners. The Stripe Identity
             screen + backend service stay in the codebase as latent
             infrastructure — easy to re-surface if a payout feature
             ever ships. */}
        {ownerProfile?.dispensaryId && ownerProfile?.businessVerificationStatus !== 'verified' ? (
          <MotionInView delay={145}>
            <SectionCard
              title="Unlock more"
              body="Optional credibility upgrade. Skip to keep using the basic workspace."
            >
              <View style={localStyles.unlockGrid}>
                <View style={localStyles.unlockCard}>
                  <View style={localStyles.unlockCardHeader}>
                    <AppUiIcon name="shield-checkmark-outline" size={22} color={colors.gold} />
                    <Text style={localStyles.unlockCardKicker}>For your profile</Text>
                  </View>
                  <Text style={localStyles.unlockCardTitle}>Add your business license</Text>
                  <Text style={localStyles.unlockCardBody}>
                    Upload your NY OCM license + business registration so we have your paperwork on
                    file. Helps if a customer ever disputes your listing or you contact support
                    about a billing issue.
                  </Text>
                  <HapticPressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('OwnerPortalBusinessVerification', {})}
                    style={localStyles.unlockCardButton}
                    hapticType="selection"
                  >
                    <Text style={localStyles.unlockCardButtonText}>Upload documents</Text>
                  </HapticPressable>
                </View>
              </View>
            </SectionCard>
          </MotionInView>
        ) : null}

        {/* 4. Metrics Snapshot */}
        {workspace?.metrics ? (
          <MotionInView delay={160}>
            <SectionCard
              title="Performance this week"
              body="A quick look at how your storefront is doing."
            >
              <View style={localStyles.metricsGrid}>
                <View style={localStyles.metricTile}>
                  <Text style={localStyles.metricLabel}>Followers</Text>
                  <Text style={localStyles.metricValue}>
                    {workspace?.metrics?.followerCount ?? 0}
                  </Text>
                </View>
                <View style={localStyles.metricTile}>
                  <Text style={localStyles.metricLabel}>Actions this week</Text>
                  <Text style={localStyles.metricValue}>{homeMetrics.totalActions7d}</Text>
                </View>
                <View style={localStyles.metricTile}>
                  <Text style={localStyles.metricLabel}>Avg rating</Text>
                  <Text style={localStyles.metricValue}>
                    {workspace?.metrics?.averageRating?.toFixed(1) ?? '—'}
                  </Text>
                </View>
              </View>
            </SectionCard>
          </MotionInView>
        ) : null}

        {/* 5. Active Promotion Section */}
        {ownerProfile?.dispensaryId ? (
          <MotionInView delay={190}>
            <SectionCard
              title={isAndroid ? 'Current update' : 'Current offer'}
              body={
                activePromotion
                  ? isAndroid
                    ? 'The update customers can see right now.'
                    : 'The offer customers can see right now.'
                  : isAndroid
                    ? 'No live updates yet.'
                    : 'No live offers yet.'
              }
            >
              {activePromotion ? (
                <View style={localStyles.promotionCard}>
                  <Text style={localStyles.promotionTitle}>{activePromotion.title}</Text>
                  <Text style={localStyles.promotionBody}>{activePromotion.description}</Text>
                  <Text style={localStyles.promotionMeta}>
                    Active until{' '}
                    {activePromotion.endsAt
                      ? new Date(activePromotion.endsAt).toLocaleDateString()
                      : 'ongoing'}
                  </Text>
                </View>
              ) : isGrowthOrAbove ? (
                <View style={localStyles.emptyState}>
                  <AppUiIcon name="megaphone-outline" size={32} color={colors.textSoft} />
                  <Text style={localStyles.emptyStateText}>
                    {isAndroid
                      ? 'Create your first update to keep customers informed'
                      : 'Create your first deal to attract customers'}
                  </Text>
                  <HapticPressable
                    accessibilityRole="button"
                    onPress={() => {
                      navigation.navigate('OwnerPortalPromotions', undefined);
                    }}
                    style={localStyles.primaryButton}
                    hapticType="selection"
                  >
                    <Text style={localStyles.primaryButtonText}>
                      {isAndroid ? 'Create Update' : 'Create Deal'}
                    </Text>
                  </HapticPressable>
                </View>
              ) : (
                <View style={localStyles.lockedFeature}>
                  <AppUiIcon name="lock-closed-outline" size={24} color={colors.textMuted} />
                  <Text style={localStyles.lockedFeatureText}>
                    {isAndroid
                      ? 'Updates require the Growth plan or higher.'
                      : 'Deals require the Growth plan or higher.'}
                  </Text>
                  <HapticPressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('OwnerPortalSubscription', undefined)}
                    style={localStyles.upgradeButton}
                    hapticType="selection"
                  >
                    <Text style={localStyles.upgradeButtonText}>Upgrade to Growth</Text>
                  </HapticPressable>
                </View>
              )}
            </SectionCard>
          </MotionInView>
        ) : null}

        {/* 6. AI Insights Card */}
        {!preview && ownerProfile?.dispensaryId ? (
          <MotionInView delay={220}>
            {isProTier && actionPlan ? (
              <SectionCard title="Suggestions" body="A short list of next moves for this week.">
                <View style={localStyles.aiCard}>
                  <View style={localStyles.aiCardHeader}>
                    <AppUiIcon name="sparkles-outline" size={20} color={colors.gold} />
                    <Text style={localStyles.aiCardTitle}>{actionPlan.headline}</Text>
                  </View>
                  {actionPlan.priorities?.[0] ? (
                    <View style={localStyles.aiPriority}>
                      <Text style={localStyles.aiPriorityLabel}>Top priority</Text>
                      <Text style={localStyles.aiPriorityTitle}>
                        {actionPlan.priorities[0].title}
                      </Text>
                      <Text style={localStyles.aiPriorityBody}>
                        {actionPlan.priorities[0].body}
                      </Text>
                    </View>
                  ) : null}
                  <HapticPressable
                    accessibilityRole="button"
                    onPress={() => {
                      void refreshActionPlan().catch(logSilentError('refreshActionPlan'));
                    }}
                    style={localStyles.secondaryButton}
                    disabled={isAiLoading}
                    hapticType="selection"
                  >
                    <Text style={localStyles.secondaryButtonText}>
                      {isAiLoading ? 'Loading\u2026' : 'See All Suggestions'}
                    </Text>
                  </HapticPressable>
                </View>
              </SectionCard>
            ) : !isProTier ? (
              <SectionCard title="Suggestions" body="Available on the Pro plan.">
                <View style={localStyles.lockedFeature}>
                  <AppUiIcon name="lock-closed-outline" size={24} color={colors.textMuted} />
                  <Text style={localStyles.lockedFeatureText}>
                    AI-powered action plans and review replies are available on the Pro plan.
                  </Text>
                  <HapticPressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('OwnerPortalSubscription', undefined)}
                    style={localStyles.upgradeButton}
                    hapticType="selection"
                  >
                    <Text style={localStyles.upgradeButtonText}>Upgrade to Pro</Text>
                  </HapticPressable>
                </View>
              </SectionCard>
            ) : null}
          </MotionInView>
        ) : null}

        {/* 7. License Compliance */}
        {ownerProfile?.dispensaryId ? (
          <MotionInView delay={250}>
            <SectionCard title="License" body="Your license details and renewal timing.">
              <OwnerPortalLicenseComplianceCard
                workspace={workspace}
                isSaving={isSaving}
                onSave={saveLicenseCompliance}
              />
            </SectionCard>
          </MotionInView>
        ) : null}

        {/* 8. ROI Section */}
        {ownerProfile?.dispensaryId && (workspace?.metrics || isWorkspaceLoading) ? (
          <View ref={roiSectionRef} collapsable={false}>
            <MotionInView delay={280}>
              <SectionCard
                title="Customer activity"
                body="How people are finding your storefront and what they do next."
              >
                <OwnerPortalHomeRoiSection
                  errorText=""
                  isLoading={isWorkspaceLoading}
                  metrics={homeMetrics}
                  workspace={workspace}
                />
              </SectionCard>
            </MotionInView>
          </View>
        ) : null}

        {/* 8b. Brand Activity Nearby */}
        {!preview && ownerProfile?.dispensaryId ? (
          <MotionInView delay={295}>
            <OwnerPortalBrandActivityCard locationId={activeLocationId} />
          </MotionInView>
        ) : null}

        {/* 9. Onboarding Checklist - only if not complete */}
        {!isOnboardingComplete && ownerProfile?.dispensaryId ? (
          <MotionInView delay={310}>
            <SectionCard title="Getting set up" body="What is done and what is left.">
              <OwnerPortalStageList items={journeyItems} />
            </SectionCard>
          </MotionInView>
        ) : null}

        {/* Sign-out button removed -- the dashboard sign-out flow was
            broken (Pressable invoked but Alert / navigation reset never
            fired through reliably on web + native). Owners can sign out
            from the member-side Profile tab. Re-add here only after the
            session-reset path is stabilized. */}
      </View>
    </ScreenShell>
  );
}

export const OwnerPortalHomeScreen = withScreenErrorBoundary(
  OwnerPortalHomeScreenInner,
  'owner-portal-home',
);

const localStyles = StyleSheet.create({
  scrollContent: {
    gap: spacing.xl,
  },
  sectionSpaced: {
    gap: spacing.md,
  },
  unlockGrid: {
    gap: spacing.md,
  },
  unlockCard: {
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: 'rgba(245, 200, 106, 0.22)',
    backgroundColor: 'rgba(245, 200, 106, 0.06)',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  unlockCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  unlockCardKicker: {
    color: colors.gold,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  unlockCardTitle: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: typography.body + 1,
  },
  unlockCardBody: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 20,
  },
  unlockCardButton: {
    marginTop: spacing.xs,
    minHeight: 44,
    borderRadius: radii.sm - 4,
    borderWidth: 1,
    borderColor: 'rgba(245, 200, 106, 0.4)',
    backgroundColor: 'rgba(245, 200, 106, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  unlockCardButtonText: {
    ...textStyles.button,
    color: colors.gold,
    fontSize: 14,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  metricTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm - 4,
    backgroundColor: 'rgba(0, 245, 140, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 245, 140, 0.18)',
  },
  metricLabel: {
    ...textStyles.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  metricValue: {
    ...textStyles.title,
    fontSize: typography.section + 2,
    lineHeight: 24,
    color: colors.text,
  },
  promotionCard: {
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  promotionTitle: {
    ...textStyles.bodyStrong,
    color: colors.text,
  },
  promotionBody: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  promotionMeta: {
    ...textStyles.caption,
    fontSize: 11,
    color: colors.accent,
    marginTop: spacing.xs,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  emptyStateText: {
    ...textStyles.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  aiCard: {
    gap: spacing.lg,
    paddingVertical: spacing.sm,
  },
  aiCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  aiCardTitle: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: 14,
    flex: 1,
  },
  aiPriority: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm - 4,
    backgroundColor: 'rgba(245, 200, 106, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245, 200, 106, 0.18)',
    gap: spacing.xs + 2,
  },
  aiPriorityLabel: {
    ...textStyles.caption,
    fontSize: 11,
    color: colors.gold,
    fontWeight: '500',
  },
  aiPriorityTitle: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: 13,
  },
  aiPriorityBody: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 16,
  },
  primaryButton: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.sm - 4,
    backgroundColor: colors.primary,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  primaryButtonText: {
    ...textStyles.button,
    color: colors.backgroundDeep,
    fontSize: 14,
  },
  secondaryButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.sm - 4,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    alignItems: 'center',
  },
  secondaryButtonText: {
    ...textStyles.button,
    color: colors.textMuted,
    fontSize: 13,
  },
  lockedFeature: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  lockedFeatureText: {
    ...textStyles.caption,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  upgradeButton: {
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.sm - 4,
    backgroundColor: colors.gold,
    alignItems: 'center',
  },
  upgradeButtonText: {
    ...textStyles.button,
    color: colors.backgroundDeep,
    fontSize: 13,
  },
  tierUpgradeBanner: {
    padding: spacing.lg,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(232, 160, 0, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(232, 160, 0, 0.25)',
    gap: spacing.md,
  },
  tierUpgradeContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  tierUpgradeText: {
    flex: 1,
    ...textStyles.caption,
    color: colors.text,
    lineHeight: 18,
  },
  tierUpgradeActions: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  dismissButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  dismissButtonText: {
    ...textStyles.caption,
    color: colors.textMuted,
    fontWeight: '500',
  },
  // AI Shop Bootstrap CTA banner — see OwnerPortalShopBootstrap screen
  // and docs/AI_SHOP_BOOTSTRAP.md for the underlying flow.
  bootstrapBanner: {
    padding: spacing.lg,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(245, 200, 106, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245, 200, 106, 0.25)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bootstrapBannerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 200, 106, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bootstrapBannerCopy: {
    flex: 1,
    gap: 2,
  },
  bootstrapBannerTitle: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: 14,
  },
  bootstrapBannerBody: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 16,
  },
});
