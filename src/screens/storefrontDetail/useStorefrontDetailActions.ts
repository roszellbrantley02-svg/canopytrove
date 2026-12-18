import React from 'react';
import { Linking, Platform } from 'react-native';
import { crossPlatformAlert } from '../../utils/crossPlatformAlert';
import { getSafePublicDisplayName } from '../../utils/publicIdentity';
import { useStorefrontRewardsController } from '../../context/StorefrontController';
import { getPlatformSafeStorefrontOutboundLinks } from './storefrontDetailHelpers';

/** Open a URL in a web-safe way. On web, use window.open with a
 *  location.href fallback (mobile browsers block popups outside the
 *  synchronous user-gesture context). On native, use Linking. */
async function openUrl(url: string) {
  if (Platform.OS === 'web') {
    try {
      const popup = window.open(url, '_blank', 'noopener,noreferrer');
      if (!popup) {
        window.location.href = url;
      }
    } catch {
      window.location.href = url;
    }
  } else {
    await Linking.openURL(url);
  }
}
import { submitStorefrontReviewHelpful } from '../../services/storefrontCommunityService';
import { trackAnalyticsEvent } from '../../services/analyticsService';
import { markStorefrontAsRecent } from '../../services/recentStorefrontService';
import { openStorefrontRoute } from '../../services/navigationService';
import { submitStorefrontReport } from '../../services/storefrontCommunityService';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppProfile, AppReview, StorefrontSummary } from '../../types/storefront';

type UseStorefrontDetailActionsArgs = {
  detailData: {
    phone: string | null;
    website: string | null;
    menuUrl?: string | null;
    appStoreUrl?: string | null;
  };
  navigation: NativeStackNavigationProp<RootStackParamList>;
  appProfile: AppProfile | null;
  profileId: string;
  authSession: {
    status: 'checking' | 'signed-out' | 'anonymous' | 'authenticated' | 'disabled';
    uid: string | null;
  };
  storefront: StorefrontSummary;
  myReview: AppReview | null;
  onReviewModerationStatusChange?: (value: string | null) => void;
};

function buildReviewModerationDescription(review: AppReview) {
  const excerpt = review.text.trim().replace(/\s+/g, ' ').slice(0, 180);
  const reviewAuthorName = getSafePublicDisplayName(review.authorName, 'Canopy Trove member');

  return [
    `Review ${review.id} was flagged from the storefront detail screen.`,
    `Author: ${reviewAuthorName}.`,
    `Rating: ${review.rating.toFixed(1)}.`,
    excerpt ? `Excerpt: "${excerpt}".` : null,
    'Reason: Possible harassment, spam, illegal claim, or other abusive content.',
  ]
    .filter(Boolean)
    .join(' ');
}

function getReportAuthorName(appProfile: AppProfile | null) {
  return getSafePublicDisplayName(
    appProfile?.displayName,
    appProfile?.kind === 'authenticated' ? 'Canopy Trove member' : 'Canopy Trove user',
  );
}

function buildSuggestEditDescription(storefront: StorefrontSummary) {
  return `Suggested edit for ${storefront.displayName}: `;
}

function buildReportClosedDescription(storefront: StorefrontSummary) {
  return `${storefront.displayName} appears to be closed because `;
}

export function useStorefrontDetailActions({
  detailData,
  navigation,
  appProfile,
  profileId,
  authSession,
  storefront,
  myReview,
  onReviewModerationStatusChange,
}: UseStorefrontDetailActionsArgs) {
  const { trackRouteStartedReward } = useStorefrontRewardsController();
  const [pendingHelpfulReviewId, setPendingHelpfulReviewId] = React.useState<string | null>(null);
  // Local set of review IDs the user has marked helpful in this session.
  // Drives the optimistic "Helpful ✓" button state so the user sees instant
  // feedback. We don't persist across reloads — on reload, the server's
  // helpfulCount + helpfulVoterIds reflect the truth and the button starts
  // fresh (the backend's "already voted" guard prevents a second increment).
  const [markedHelpfulReviewIds, setMarkedHelpfulReviewIds] = React.useState<Set<string>>(
    () => new Set<string>(),
  );
  const [pendingReviewReportId, setPendingReviewReportId] = React.useState<string | null>(null);
  // Per-instance rapid-tap guard for outbound-link buttons (directions /
  // phone / website / menu). The May 3 2026 forensic on the launch-week
  // traffic showed one user firing 132 `go_now_tapped` events to a
  // single store in ~30 seconds — a real human mashing the button
  // because the popup didn't visibly open on web. Each tap also
  // triggered a fresh window.open(), which compounded the popup-blocker
  // problem. Debounce at 3s per (action, storefrontId) caps both the
  // analytics inflation and the redundant popup attempts.
  const lastOutboundTapRef = React.useRef<{
    action: string;
    storefrontId: string;
    at: number;
  } | null>(null);
  const isRapidRetap = React.useCallback((action: string, storefrontIdForTap: string) => {
    const now = Date.now();
    const last = lastOutboundTapRef.current;
    if (
      last &&
      last.action === action &&
      last.storefrontId === storefrontIdForTap &&
      now - last.at < 3000
    ) {
      return true;
    }
    lastOutboundTapRef.current = { action, storefrontId: storefrontIdForTap, at: now };
    return false;
  }, []);
  const safeOutboundLinks = React.useMemo(
    () =>
      getPlatformSafeStorefrontOutboundLinks({
        platform: Platform.OS,
        website: detailData.website,
        menuUrl: detailData.menuUrl,
      }),
    [detailData.menuUrl, detailData.website],
  );

  React.useEffect(() => {
    void markStorefrontAsRecent(storefront.id);
  }, [storefront.id]);

  React.useEffect(() => {
    trackAnalyticsEvent(
      'storefront_opened',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
      },
    );
    if (storefront.activePromotionId) {
      trackAnalyticsEvent(
        'deal_opened',
        {
          sourceScreen: 'StorefrontDetail',
        },
        {
          screen: 'StorefrontDetail',
          storefrontId: storefront.id,
          dealId: storefront.activePromotionId,
        },
      );
    }
    trackAnalyticsEvent(
      'review_prompt_shown',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
      },
    );
  }, [storefront.activePromotionId, storefront.id]);

  const openWebsite = React.useCallback(async () => {
    if (!safeOutboundLinks.websiteUrl) {
      return;
    }
    if (isRapidRetap('website', storefront.id)) {
      return;
    }

    trackAnalyticsEvent(
      'website_tapped',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
        dealId: storefront.activePromotionId ?? undefined,
      },
    );
    await openUrl(safeOutboundLinks.websiteUrl);
  }, [isRapidRetap, safeOutboundLinks.websiteUrl, storefront.activePromotionId, storefront.id]);

  const callStore = React.useCallback(async () => {
    if (!detailData.phone) {
      return;
    }
    if (isRapidRetap('phone', storefront.id)) {
      return;
    }

    trackAnalyticsEvent(
      'phone_tapped',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
        dealId: storefront.activePromotionId ?? undefined,
      },
    );
    await openUrl(`tel:${detailData.phone}`);
  }, [detailData.phone, isRapidRetap, storefront.activePromotionId, storefront.id]);

  const openMenu = React.useCallback(async () => {
    if (!safeOutboundLinks.menuUrl) {
      return;
    }
    if (isRapidRetap('menu', storefront.id)) {
      return;
    }

    trackAnalyticsEvent(
      'menu_tapped',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
        dealId: storefront.activePromotionId ?? undefined,
      },
    );
    await openUrl(safeOutboundLinks.menuUrl);
  }, [isRapidRetap, safeOutboundLinks.menuUrl, storefront.activePromotionId, storefront.id]);

  // Delivery opens the shop's own order/delivery site. Prefer the menu URL
  // (that's where delivery ordering lives), fall back to the website. Both are
  // run through getPlatformSafeStorefrontOutboundLinks above, so on Android a
  // marketplace/delivery URL that Play policy would strip resolves to null and
  // this becomes a no-op (the row renders non-tappable in that case).
  const openDelivery = React.useCallback(async () => {
    const target = safeOutboundLinks.menuUrl ?? safeOutboundLinks.websiteUrl;
    if (!target) {
      return;
    }
    if (isRapidRetap('delivery', storefront.id)) {
      return;
    }

    trackAnalyticsEvent(
      'delivery_tapped',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
        dealId: storefront.activePromotionId ?? undefined,
      },
    );
    await openUrl(target);
  }, [
    isRapidRetap,
    safeOutboundLinks.menuUrl,
    safeOutboundLinks.websiteUrl,
    storefront.activePromotionId,
    storefront.id,
  ]);

  // Owner-entered Apple App Store link for the shop's own customer-facing
  // app. Deliberately NOT run through getPlatformSafeStorefrontOutboundLinks:
  // that helper exists to strip marketplace/menu links on Android (Play
  // policy), but an apps.apple.com deep link is the opposite — it opens the
  // App Store natively and is allowed everywhere.
  const openAppStore = React.useCallback(async () => {
    if (!detailData.appStoreUrl) {
      return;
    }
    if (isRapidRetap('app_store', storefront.id)) {
      return;
    }

    trackAnalyticsEvent(
      'app_store_tapped',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
        dealId: storefront.activePromotionId ?? undefined,
      },
    );
    await openUrl(detailData.appStoreUrl);
  }, [detailData.appStoreUrl, isRapidRetap, storefront.activePromotionId, storefront.id]);

  const goNow = React.useCallback(async () => {
    if (isRapidRetap('directions', storefront.id)) {
      return;
    }
    trackAnalyticsEvent(
      'go_now_tapped',
      {
        sourceScreen: 'StorefrontDetail',
      },
      {
        screen: 'StorefrontDetail',
        storefrontId: storefront.id,
        dealId: storefront.activePromotionId ?? undefined,
      },
    );

    if (storefront.activePromotionId) {
      trackAnalyticsEvent(
        'deal_redeem_started',
        {
          sourceScreen: 'StorefrontDetail',
        },
        {
          screen: 'StorefrontDetail',
          storefrontId: storefront.id,
          dealId: storefront.activePromotionId,
        },
      );
    }

    await openStorefrontRoute(storefront, 'verified', {
      profileId,
      accountId: authSession.status === 'authenticated' ? authSession.uid : null,
      isAuthenticated: authSession.status === 'authenticated',
      sourceScreen: 'StorefrontDetail',
      storefront,
      onRouteStarted: trackRouteStartedReward,
    });
  }, [
    authSession.status,
    authSession.uid,
    isRapidRetap,
    profileId,
    storefront,
    trackRouteStartedReward,
  ]);

  const promptCommunitySignIn = React.useCallback(
    (actionLabel: string) => {
      if (authSession.status === 'disabled') {
        crossPlatformAlert(
          'Sign in unavailable',
          `${actionLabel} requires a signed-in account, but sign-in is not available in this build right now.`,
          [{ text: 'OK', style: 'cancel' }],
        );
        return;
      }

      crossPlatformAlert(
        'Sign in required',
        `You need to sign in before you can ${actionLabel.toLowerCase()}.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign In',
            onPress: () => navigation.navigate('Tabs', { screen: 'Profile' }),
          },
        ],
      );
    },
    [authSession.status, navigation],
  );

  const markReviewHelpful = React.useCallback(
    async (reviewId: string, isOwnReview?: boolean) => {
      if (pendingHelpfulReviewId === reviewId) {
        return;
      }
      if (isOwnReview) {
        return;
      }
      // Optimistic short-circuit: if we already marked this review helpful in
      // this session, ignore the second tap. The button is also disabled in
      // the UI for this case, this is just defense in depth.
      if (markedHelpfulReviewIds.has(reviewId)) {
        return;
      }
      if (authSession.status !== 'authenticated') {
        promptCommunitySignIn('Mark this review as helpful');
        return;
      }

      // Optimistic UI update — flip the button to "Helpful ✓" + bump the
      // count immediately. The user sees instant feedback while the API
      // call rides in the background. If the call fails, we roll back.
      setMarkedHelpfulReviewIds((current) => {
        const next = new Set(current);
        next.add(reviewId);
        return next;
      });
      setPendingHelpfulReviewId(reviewId);

      try {
        await submitStorefrontReviewHelpful({
          storefrontId: storefront.id,
          reviewId,
          profileId,
          isOwnReview,
        });
      } catch (err) {
        // Rollback the optimistic flip so the button returns to "Mark
        // helpful" and the user can retry. The pending state cleanup is
        // handled in the `finally` below.
        setMarkedHelpfulReviewIds((current) => {
          if (!current.has(reviewId)) return current;
          const next = new Set(current);
          next.delete(reviewId);
          return next;
        });
        // Re-throw so callers / global error reporters see it. The button
        // will already show its non-pending state via finally.
        throw err;
      } finally {
        setPendingHelpfulReviewId((current) => (current === reviewId ? null : current));
      }
    },
    [
      authSession.status,
      markedHelpfulReviewIds,
      pendingHelpfulReviewId,
      profileId,
      promptCommunitySignIn,
      storefront.id,
    ],
  );

  const submitReviewReport = React.useCallback(
    async (review: AppReview) => {
      if (pendingReviewReportId === review.id || review.isOwnReview) {
        return;
      }
      if (authSession.status !== 'authenticated') {
        promptCommunitySignIn('Report a review');
        return;
      }

      setPendingReviewReportId(review.id);
      onReviewModerationStatusChange?.(null);

      try {
        await submitStorefrontReport({
          storefrontId: storefront.id,
          profileId,
          authorName: getReportAuthorName(appProfile),
          reason: 'Review content issue',
          description: buildReviewModerationDescription(review),
          reportTarget: 'review',
          reportedReviewId: review.id,
          reportedReviewAuthorName: getSafePublicDisplayName(
            review.authorName,
            'Canopy Trove member',
          ),
          reportedReviewExcerpt: review.text.trim().replace(/\s+/g, ' ').slice(0, 180),
        });

        trackAnalyticsEvent(
          'report_submitted',
          {
            sourceScreen: 'StorefrontDetail',
            reason: 'Review content issue',
            target: 'review',
          },
          {
            screen: 'StorefrontDetail',
            storefrontId: storefront.id,
          },
        );

        onReviewModerationStatusChange?.(
          'Review reported. Our team now has the flagged review and your notes.',
        );
      } catch (error) {
        onReviewModerationStatusChange?.(
          error instanceof Error
            ? error.message
            : 'Could not report that review right now. Try again in a moment.',
        );
      } finally {
        setPendingReviewReportId((current) => (current === review.id ? null : current));
      }
    },
    [
      appProfile,
      authSession.status,
      onReviewModerationStatusChange,
      pendingReviewReportId,
      profileId,
      promptCommunitySignIn,
      storefront.id,
    ],
  );

  const reportReview = React.useCallback(
    (review: AppReview) => {
      if (review.isOwnReview) {
        return;
      }
      if (authSession.status !== 'authenticated') {
        promptCommunitySignIn('Report a review');
        return;
      }

      crossPlatformAlert(
        'Report this review?',
        'Use reports for harassment, spam, illegal claims, or other abusive content. Block only hides the author on this storefront for your account.',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Report Review',
            style: 'destructive',
            onPress: () => {
              void submitReviewReport(review);
            },
          },
        ],
      );
    },
    [authSession.status, promptCommunitySignIn, submitReviewReport],
  );

  return {
    pendingHelpfulReviewId,
    pendingReviewReportId,
    markedHelpfulReviewIds,
    callStore: () => {
      void callStore();
    },
    goBack: () => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('Tabs', { screen: 'Nearby' } as never);
      }
    },
    goNow: () => {
      void goNow();
    },
    markReviewHelpful: (reviewId: string, isOwnReview?: boolean) => {
      void markReviewHelpful(reviewId, isOwnReview);
    },
    reportReview,
    openWebsite: () => {
      void openWebsite();
    },
    openMenu: () => {
      void openMenu();
    },
    openDelivery: () => {
      void openDelivery();
    },
    openAppStore: () => {
      void openAppStore();
    },
    suggestStorefrontEdit: () => {
      navigation.navigate('ReportStorefront', {
        storefront,
        entryMode: 'suggest_edit',
        initialReason: 'Listing issue',
        initialDescription: buildSuggestEditDescription(storefront),
      });
    },
    reportStorefrontClosed: () => {
      navigation.navigate('ReportStorefront', {
        storefront,
        entryMode: 'report_closed',
        initialReason: 'Store closed',
        initialDescription: buildReportClosedDescription(storefront),
      });
    },
    reportStorefront: () => {
      navigation.navigate('ReportStorefront', {
        storefront,
        entryMode: 'general_report',
      });
    },
    writeReview: () => {
      if (authSession.status !== 'authenticated') {
        crossPlatformAlert(
          'Sign in required',
          'You need to sign in before you can leave a review.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Sign In',
              onPress: () => navigation.navigate('Tabs', { screen: 'Profile' }),
            },
          ],
        );
        return;
      }
      navigation.navigate('WriteReview', {
        storefront,
        existingReview: myReview ?? undefined,
      });
    },
  };
}
