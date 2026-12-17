import React from 'react';
import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { withScreenErrorBoundary } from '../components/withScreenErrorBoundary';
import { MotionInView } from '../components/MotionInView';
import { ScreenShell } from '../components/ScreenShell';
import { SectionCard } from '../components/SectionCard';
import { AppUiIcon } from '../icons/AppUiIcon';
import { IconPuck } from '../components/IconPuck';
import { captureMonitoringException } from '../services/sentryMonitoringService';

import type { RootStackParamList } from '../navigation/RootNavigator';
import { AttentionCard } from '../components/AttentionCard';
import { QuickActionsRow, type QuickAction } from '../components/QuickActionsRow';
import { OwnerPortalActivityDisclosure } from './ownerPortal/OwnerPortalActivityDisclosure';
import { OwnerPortalBrandActivityCard } from './ownerPortal/OwnerPortalBrandActivityCard';
import { OwnerPortalLicenseComplianceCard } from './ownerPortal/OwnerPortalLicenseComplianceCard';
import { OwnerPortalToolSwitcher } from './ownerPortal/OwnerPortalToolSwitcher';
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
import type { AppUiIconName } from '../icons/AppUiIcon';
import { colors, radii, spacing, textStyles } from '../theme/tokens';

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

type AttentionRow = {
  key: string;
  title: string;
  body: string;
  iconName: AppUiIconName;
  tone: 'warning' | 'danger' | 'info';
  actionLabel?: string;
  onPress?: () => void;
};

/** Severity order for the "needs attention" stack — most urgent first. */
const ATTENTION_SEVERITY: Record<AttentionRow['tone'], number> = {
  danger: 0,
  warning: 1,
  info: 2,
};

/** Max rows on the triage screen so it never becomes its own scroll-pit. */
const MAX_ATTENTION_ROWS = 3;

function OwnerPortalHomeScreenInner() {
  const isAndroid = Platform.OS === 'android';
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<OwnerPortalHomeRoute>();
  const preview = route.params?.preview ?? false;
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

  // "Needs attention" — the single prioritized action list at the top of the
  // triage screen. Merges what used to be spread across an attention bar, an
  // "Unlock more" license card, and loose badges: unreplied reviews, open
  // reports, license renewals, and missing business paperwork each surface as
  // one tappable row that jumps straight to the fix. Capped so a messy week
  // can't rebuild the old wall of cards.
  const attentionRows = React.useMemo<AttentionRow[]>(() => {
    if (!workspace) {
      return [];
    }

    const rows: AttentionRow[] = [];
    const hasStorefront = Boolean(ownerProfile?.dispensaryId);

    const renewalStatus = workspace.licenseCompliance?.renewalStatus;
    if (renewalStatus === 'urgent' || renewalStatus === 'expired') {
      rows.push({
        key: 'license',
        title: 'License needs attention',
        body:
          renewalStatus === 'expired'
            ? 'Your license has lapsed — update it before customers notice.'
            : 'Renewal is coming up. Keep your license details current below.',
        iconName: 'shield-checkmark-outline',
        tone: 'danger',
      });
    }

    const unrepliedCount = workspace.recentReviews.filter(
      (review) => !review.ownerReply?.text,
    ).length;
    if (unrepliedCount > 0) {
      rows.push({
        key: 'reviews',
        title: `${unrepliedCount} ${unrepliedCount === 1 ? 'review' : 'reviews'} need${unrepliedCount === 1 ? 's' : ''} a reply`,
        body: 'Answering reviews keeps your rating and trust score healthy.',
        iconName: 'chatbubble-ellipses-outline',
        tone: 'warning',
        actionLabel: 'Open inbox',
        onPress: () => navigation.navigate('OwnerPortalReviewInbox', undefined),
      });
    }

    if (workspace.metrics.openReportCount > 0) {
      rows.push({
        key: 'reports',
        title: `${workspace.metrics.openReportCount} open ${workspace.metrics.openReportCount === 1 ? 'report' : 'reports'}`,
        body: 'Customer reports are waiting for a look from you.',
        iconName: 'flag-outline',
        tone: 'warning',
        actionLabel: 'Review reports',
        onPress: () => navigation.navigate('OwnerPortalReviewInbox', undefined),
      });
    }

    if (hasStorefront && ownerProfile?.businessVerificationStatus !== 'verified') {
      rows.push({
        key: 'verification',
        title: 'Verify your business',
        body: 'Upload your license and business documents for a verified badge. Optional — the basic workspace works without it.',
        iconName: 'shield-checkmark-outline',
        tone: 'info',
        actionLabel: 'Add paperwork',
        onPress: () => navigation.navigate('OwnerPortalBusinessVerification', {}),
      });
    }

    return rows
      .sort((a, b) => ATTENTION_SEVERITY[a.tone] - ATTENTION_SEVERITY[b.tone])
      .slice(0, MAX_ATTENTION_ROWS);
  }, [navigation, ownerProfile, workspace]);

  // Compute quick actions — the primary tool grid. Every locked tile routes
  // to the Plans screen ("Business plan"); the dismissible tier banner above
  // is the only other upgrade prompt on this screen.
  const quickActions: QuickAction[] = [
    {
      key: 'reviews',
      label: 'Reviews',
      iconName: 'chatbubble-ellipses-outline',
      onPress: () => {
        navigation.navigate('OwnerPortalReviewInbox', undefined);
      },
      badge: workspace?.recentReviews?.filter((r) => !r.ownerReply?.text).length ?? 0,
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
      label: 'Studio',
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
    {
      key: 'plans',
      label: 'Plans',
      iconName: 'diamond-outline',
      onPress: () => {
        navigation.navigate('OwnerPortalSubscription', undefined);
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
        {/* 0. Tool switcher — persistent jump between the four core tools so
            owners never have to bounce back through this screen mid-task. */}
        <OwnerPortalToolSwitcher activeRoute="OwnerPortalHome" />

        {/* 1. Status strip */}
        <MotionInView delay={70}>
          <OwnerPortalHomeHero preview={preview} chips={ownerStatusChips} />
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

        {/* 1c. Tier Upgrade Prompt — the single upgrade prompt on this screen.
            Dismissible; locked quick-action tiles still route to Membership. */}
        {tierUpgradePrompt ? (
          <MotionInView delay={85}>
            <View style={localStyles.tierUpgradeBanner}>
              <View style={localStyles.tierUpgradeContent}>
                <IconPuck
                  iconName="lock-closed-outline"
                  tone={colors.gold}
                  size={36}
                  iconSize={18}
                />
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
              <IconPuck iconName="sparkles" tone={colors.gold} size={36} iconSize={18} />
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

        {/* 2. Needs attention — prioritized, tappable, capped at three rows. */}
        {attentionRows.length > 0 ? (
          <MotionInView delay={100}>
            <View style={localStyles.sectionSpaced}>
              {attentionRows.map((row) => (
                <AttentionCard
                  key={row.key}
                  title={row.title}
                  body={row.body}
                  iconName={row.iconName}
                  tone={row.tone}
                  actionLabel={row.actionLabel}
                  onPress={row.onPress}
                />
              ))}
            </View>
          </MotionInView>
        ) : null}

        {/* 3. Getting set up — the checklist IS the priority list for owners
            who haven't finished onboarding yet. */}
        {!isOnboardingComplete && ownerProfile?.dispensaryId ? (
          <MotionInView delay={120}>
            <SectionCard title="Getting set up" body="What is done and what is left.">
              <OwnerPortalStageList items={journeyItems} />
            </SectionCard>
          </MotionInView>
        ) : null}

        {/* 4. Quick Actions Row — the primary tool grid */}
        {ownerProfile?.dispensaryId ? (
          <MotionInView delay={130}>
            <View style={localStyles.sectionSpaced}>
              <QuickActionsRow actions={quickActions} />
            </View>
          </MotionInView>
        ) : null}

        {/* 5. AI Suggestions — Pro owners only. The non-Pro locked upsell card
            was removed; the tier banner and Membership tile cover upgrades. */}
        {!preview && ownerProfile?.dispensaryId && isProTier && actionPlan ? (
          <MotionInView delay={220}>
            <SectionCard title="Suggestions" body="A short list of next moves for this week.">
              <View style={localStyles.aiCard}>
                <View style={localStyles.aiCardHeader}>
                  <IconPuck
                    iconName="sparkles-outline"
                    tone={colors.gold}
                    size={36}
                    iconSize={18}
                  />
                  <Text style={localStyles.aiCardTitle}>{actionPlan.headline}</Text>
                </View>
                {actionPlan.priorities?.[0] ? (
                  <View style={localStyles.aiPriority}>
                    <Text style={localStyles.aiPriorityLabel}>Top priority</Text>
                    <Text style={localStyles.aiPriorityTitle}>
                      {actionPlan.priorities[0].title}
                    </Text>
                    <Text style={localStyles.aiPriorityBody}>{actionPlan.priorities[0].body}</Text>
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
          </MotionInView>
        ) : null}

        {/* 6. Customer activity — collapsed by default. ROI analytics + nearby
            brand activity live inside; tap to expand when the numbers matter. */}
        {ownerProfile?.dispensaryId && (workspace?.metrics || isWorkspaceLoading) ? (
          <MotionInView delay={280}>
            <OwnerPortalActivityDisclosure>
              <OwnerPortalHomeRoiSection
                errorText=""
                isLoading={isWorkspaceLoading}
                metrics={homeMetrics}
                workspace={workspace}
              />
              {!preview ? <OwnerPortalBrandActivityCard locationId={activeLocationId} /> : null}
            </OwnerPortalActivityDisclosure>
          </MotionInView>
        ) : null}

        {/* 7. License compliance — the license editor itself (renewal dates,
            details). Renewal alerts surface in the attention stack above. */}
        {ownerProfile?.dispensaryId ? (
          <MotionInView delay={295}>
            <SectionCard title="License" body="Your license details and renewal timing.">
              <OwnerPortalLicenseComplianceCard
                workspace={workspace}
                isSaving={isSaving}
                onSave={saveLicenseCompliance}
              />
            </SectionCard>
          </MotionInView>
        ) : null}

        {/* 8. Public page linkback — the owner's SEO page on canopytrove.com.
            Drives the flywheel: owners see their public page, share it, and
            the backlink feeds search engines. */}
        {workspace?.storefrontSummary?.publicPageUrl ? (
          <MotionInView delay={310}>
            <SectionCard
              title="Your public page"
              body="Your storefront listing on Canopy Trove — the page customers and search engines see."
            >
              <View style={localStyles.publicPageCard}>
                <View style={localStyles.publicPageIconRow}>
                  <IconPuck
                    iconName="globe-outline"
                    tone={colors.primary}
                    size={36}
                    iconSize={18}
                  />
                  <View style={localStyles.publicPageCopy}>
                    <Text style={localStyles.publicPageTitle}>
                      {workspace.storefrontSummary.displayName}
                    </Text>
                    <Text style={localStyles.publicPageUrl} numberOfLines={1}>
                      {workspace.storefrontSummary.publicPageUrl}
                    </Text>
                  </View>
                </View>
                <Text style={localStyles.publicPageBody}>
                  This is your live public page — share it on Google Business Profile, your website,
                  and social media to drive discovery.
                </Text>
                <View style={localStyles.publicPageActions}>
                  <HapticPressable
                    accessibilityRole="button"
                    accessibilityLabel="Open your public page"
                    onPress={() => {
                      void Linking.openURL(workspace.storefrontSummary!.publicPageUrl!);
                    }}
                    style={localStyles.publicPageButton}
                    hapticType="selection"
                  >
                    <Text style={localStyles.publicPageButtonText}>Open Public Page</Text>
                  </HapticPressable>
                </View>
              </View>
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

  // Public page linkback card
  publicPageCard: {
    gap: spacing.md,
  },
  publicPageIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  publicPageCopy: {
    flex: 1,
    gap: 2,
  },
  publicPageTitle: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: 15,
  },
  publicPageUrl: {
    ...textStyles.caption,
    color: colors.primary,
    fontSize: 12,
  },
  publicPageBody: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  publicPageActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  publicPageButton: {
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.sm - 4,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  publicPageButtonText: {
    ...textStyles.button,
    color: colors.backgroundDeep,
    fontSize: 13,
  },
});
