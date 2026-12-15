import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  useStorefrontProfileController,
  useStorefrontQueryController,
  useStorefrontRewardsController,
  useStorefrontRouteController,
} from '../../context/StorefrontController';
import {
  ownerPortalAccessAvailable,
  ownerPortalPrelaunchEnabled,
} from '../../config/ownerPortalConfig';
import { storefrontSourceMode } from '../../config/storefrontSourceConfig';
import { useStorefrontBackendHealth } from '../../hooks/useStorefrontBackendHealth';
import { useStorefrontBackendSeedStatus } from '../../hooks/useStorefrontBackendSeedStatus';
import { useGamificationLeaderboardRank } from '../../hooks/useGamificationData';
import { useMemberEmailSubscription } from '../../hooks/useMemberEmailSubscription';
import { useRecentStorefrontIds, useSavedSummaries } from '../../hooks/useStorefrontSummaryData';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { storefrontSourceStatus } from '../../sources';
import { legalConfig } from '../../config/legal';
import {
  getCommunitySafetyState,
  initializeCommunitySafetyState,
  subscribeToCommunitySafetyState,
} from '../../services/communitySafetyService';
import { useProfileActions } from './useProfileActions';
import { useProfileDerivedState } from './useProfileDerivedState';

export function useProfileScreenModel(navigation: NativeStackNavigationProp<RootStackParamList>) {
  const { savedStorefrontIds } = useStorefrontRouteController();
  const {
    appProfile,
    authSession,
    clearDisplayName,
    isStartingGuestSession,
    profileId,
    signOutSession,
    startGuestSession,
    updateAvatarUri,
    updateDisplayName,
  } = useStorefrontProfileController();
  const { activeLocation, activeLocationLabel, activeLocationMode } =
    useStorefrontQueryController();
  const { badgeDefinitions, gamificationState, levelTitle } = useStorefrontRewardsController();
  const isAuthenticatedMember = authSession.status === 'authenticated';
  const { data: rankData } = useGamificationLeaderboardRank();
  const { data: savedStorefronts, isLoading: isLoadingSaved } =
    useSavedSummaries(savedStorefrontIds);
  const { data: recentStorefrontIds, isLoading: isLoadingRecentIds } = useRecentStorefrontIds();
  const { data: recentStorefronts, isLoading: isLoadingRecentStorefronts } =
    useSavedSummaries(recentStorefrontIds);
  const backendHealth = useStorefrontBackendHealth();
  const emailSubscription = useMemberEmailSubscription(authSession);
  const { data: backendSeedStatus, isLoading: isLoadingBackendSeedStatus } =
    useStorefrontBackendSeedStatus();
  const [displayNameInput, setDisplayNameInput] = React.useState(appProfile?.displayName ?? '');
  const {
    displayName,
    earnedBadges,
    featuredBadges,
    joinedDays,
    levelProgress,
    nextBadges,
    profileInitials,
    rank,
    seedCounts,
  } = useProfileDerivedState({
    appProfile,
    badgeDefinitions,
    backendSeedStatus,
    gamificationState,
    levelTitle,
    profileId,
    rank: rankData.rank,
  });
  const {
    canSeed,
    isSavingDisplayName,
    isSeeding,
    isLoadingPendingRequest,
    ownerPortalAccess,
    pendingUsernameRequest,
    profileActionStatus,
    seedStatus,
    openLeaderboard,
    openLegalCenter,
    openMemberSignIn,
    openMemberSignUp,
    openDeleteAccount,
    openOwnerSignIn,
    openOwnerPortal,
    submitUsernameRequest,
    seed,
    signOut,
    startGuestSession: startGuestProfileSession,
    isSavingAvatar,
    avatarStatusMessage,
    handleUpdateAvatarUri,
  } = useProfileActions({
    appProfile,
    authSession,
    backendHealth,
    clearDisplayName,
    displayNameInput,
    navigation,
    profileId,
    signOutSession,
    startGuestSession,
    updateAvatarUri,
    updateDisplayName,
  });
  const [communitySafetyState, setCommunitySafetyState] = React.useState(() =>
    getCommunitySafetyState(),
  );

  React.useEffect(() => {
    let alive = true;

    const refresh = () => {
      if (alive) {
        setCommunitySafetyState(getCommunitySafetyState());
      }
    };

    void initializeCommunitySafetyState().then(refresh);
    const unsubscribe = navigation.addListener('focus', refresh);
    const unsubscribeCommunitySafety = subscribeToCommunitySafetyState((state) => {
      if (alive) {
        setCommunitySafetyState(state);
      }
    });

    return () => {
      alive = false;
      unsubscribe();
      unsubscribeCommunitySafety();
    };
  }, [navigation]);

  React.useEffect(() => {
    setDisplayNameInput(appProfile?.displayName ?? '');
  }, [appProfile?.displayName]);

  return {
    activeLocation,
    activeLocationLabel,
    activeLocationMode,
    appProfile,
    authSession,
    backendHealth,
    canSeed,
    displayName,
    displayNameInput,
    emailSubscriptionActionStatus: emailSubscription.actionStatus,
    emailSubscriptionStatus: emailSubscription.status,
    earnedBadges,
    featuredBadges,
    gamificationState,
    isAuthenticatedMember,
    isLoadingBackendSeedStatus,
    isLoadingEmailSubscription: emailSubscription.isLoading,
    isLoadingRecentIds,
    isLoadingRecentStorefronts,
    isLoadingSaved,
    isSavingDisplayName,
    isSavingEmailSubscription: emailSubscription.isSaving,
    isSavingAvatar,
    avatarStatusMessage,
    isSeeding,
    isStartingGuestSession,
    joinedDays,
    legalSupportEmail: legalConfig.supportEmail,
    levelProgress,
    levelTitle,
    navigation,
    nextBadges,
    openLeaderboard,
    openLegalCenter,
    openMemberSignIn,
    openMemberSignUp,
    openDeleteAccount,
    openOwnerPortal,
    openOwnerSignIn,
    ownerPortalAccess,
    ownerPortalAccessAvailable,
    ownerPortalPrelaunchEnabled,
    profileActionStatus,
    profileId,
    profileInitials,
    rank,
    recentStorefrontIds,
    recentStorefronts,
    savedStorefrontIds,
    savedStorefronts,
    hasAcceptedGuidelines: Boolean(communitySafetyState.acceptedGuidelinesVersion),
    blockedAuthorCount: communitySafetyState.blockedReviewAuthors.length,
    seed,
    seedCounts,
    seedStatus,
    setDisplayNameInput,
    signOut,
    startGuestSession: startGuestProfileSession,
    storefrontSourceMode,
    storefrontSourceStatus,
    submitUsernameRequest,
    updateAvatarUri: handleUpdateAvatarUri,
    isLoadingPendingRequest,
    pendingUsernameRequest,
    subscribeToEmailUpdates: emailSubscription.subscribe,
    unsubscribeFromEmailUpdates: emailSubscription.unsubscribe,
  };
}
