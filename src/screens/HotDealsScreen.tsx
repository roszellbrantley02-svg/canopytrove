import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  useStorefrontProfileController,
  useStorefrontQueryController,
  useStorefrontRewardsController,
  useStorefrontRouteController,
} from '../context/StorefrontController';
import { ErrorRecoveryCard } from '../components/ErrorRecoveryCard';
import { ScreenShell } from '../components/ScreenShell';
import { withScreenErrorBoundary } from '../components/withScreenErrorBoundary';
import { supportsStorefrontPromotionUi } from '../config/playStorePolicy';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useBrowseSummaries } from '../hooks/useStorefrontSummaryData';
import { spacing } from '../theme/tokens';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { openStorefrontRoute } from '../services/navigationService';
import type { BrowseSortKey, StorefrontSummary } from '../types/storefront';
import {
  HotDealsEmptyState,
  HotDealsFilters,
  HotDealsList,
  HotDealsMemberGate,
  HotDealsSkeletonList,
} from './hotDeals/HotDealsSections';

const PAGE_SIZE = 6;

function HotDealsScreenInner() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [offset, setOffset] = React.useState(0);
  const [items, setItems] = React.useState<StorefrontSummary[]>([]);
  const [dealSearchQuery, setDealSearchQuery] = React.useState('');
  // Bumped when the user taps retry on an error card. Without this, a first-page
  // fetch failure leaves every piece of state unchanged, so the data hook's
  // effect never re-runs and the "Refresh" button does nothing.
  const [errorRefetchKey, setErrorRefetchKey] = React.useState(0);
  const [sortKey, setSortKey] = React.useState<BrowseSortKey>(
    supportsStorefrontPromotionUi ? 'distance' : 'reviews',
  );
  const {
    activeLocationLabel,
    activeLocationMode,
    locationError,
    locationQuery,
    isResolvingLocation,
    storefrontQuery,
    setLocationQuery,
    applyLocationQuery,
    useDeviceLocation: requestDeviceLocation,
  } = useStorefrontQueryController();
  const { authSession, profileId } = useStorefrontProfileController();
  const { isSavedStorefront } = useStorefrontRouteController();
  const {
    trackRouteStartedReward,
    gamificationState: { visitedStorefrontIds },
  } = useStorefrontRewardsController();
  const isMemberAuthenticated = authSession.status === 'authenticated';
  const debouncedDealSearchQuery = useDebouncedValue(dealSearchQuery, 250);
  const query = React.useMemo(
    () => ({
      ...storefrontQuery,
      searchQuery: debouncedDealSearchQuery,
      hotDealsOnly: supportsStorefrontPromotionUi,
      ...(supportsStorefrontPromotionUi ? { prioritySurface: 'hot_deals' as const } : {}),
    }),
    [debouncedDealSearchQuery, storefrontQuery],
  );
  // Same 7-component identity shape the data hook stamps payloads with —
  // lets the items-sync effect drop the previous query's result during the
  // handoff window instead of re-applying it.
  const dealQueryIdentity = React.useMemo(
    () =>
      [
        query.areaId ?? 'all',
        query.searchQuery,
        query.origin.latitude.toFixed(3),
        query.origin.longitude.toFixed(3),
        sortKey,
        query.hotDealsOnly ? '1' : '0',
        query.deliveriesOnly ? '1' : '0',
      ].join(':'),
    [
      query.areaId,
      query.deliveriesOnly,
      query.hotDealsOnly,
      query.origin.latitude,
      query.origin.longitude,
      query.searchQuery,
      sortKey,
    ],
  );
  const { data, error, isLoading, fetchedIdentity } = useBrowseSummaries(
    query,
    sortKey,
    PAGE_SIZE,
    offset,
    {
      enabled: supportsStorefrontPromotionUi ? isMemberAuthenticated : true,
      refetchKey: errorRefetchKey,
    },
  );

  const handleApplyLocationQuery = React.useCallback(() => {
    void applyLocationQuery();
  }, [applyLocationQuery]);

  const handleRefreshDeviceLocation = React.useCallback(() => {
    void requestDeviceLocation();
  }, [requestDeviceLocation]);

  const handleRetryError = React.useCallback(() => {
    // Clear stale data before retrying so users don't see a new error card
    // layered on top of data from a previous successful fetch, and bump the
    // refetch key so the data hook actually re-runs even when offset was 0.
    setItems([]);
    setOffset(0);
    setErrorRefetchKey((current) => current + 1);
  }, []);

  React.useEffect(() => {
    setOffset(0);
  }, [activeLocationLabel, debouncedDealSearchQuery, isMemberAuthenticated, sortKey]);

  React.useEffect(() => {
    if (isLoading) {
      return;
    }

    React.startTransition(() => {
      setItems((current) => {
        // Only accept offset-0 payloads the hook fetched for THIS query —
        // same stale-handoff guard BrowseScreen uses.
        if (data.offset === 0) {
          if (fetchedIdentity !== dealQueryIdentity) {
            return current;
          }
          return data.items;
        }

        const seen = new Set(current.map((item) => item.id));
        const nextItems = data.items.filter((item) => !seen.has(item.id));
        return current.concat(nextItems);
      });
    });
  }, [data.items, data.offset, fetchedIdentity, dealQueryIdentity, isLoading]);

  const platformLabel = supportsStorefrontPromotionUi ? 'Hot Deals' : 'Featured';

  return (
    <ScreenShell
      eyebrow={platformLabel}
      title={
        supportsStorefrontPromotionUi ? 'Live deals near you.' : 'Featured storefronts nearby.'
      }
      subtitle={
        supportsStorefrontPromotionUi
          ? 'Browse live deals near you — filter by what matters most.'
          : 'Explore verified, licensed stores in your area and find great values nearby.'
      }
      headerPill={activeLocationLabel}
      onBrandIconPress={handleRefreshDeviceLocation}
    >
      <HotDealsFilters
        locationQuery={locationQuery}
        setLocationQuery={setLocationQuery}
        handleApplyLocationQuery={handleApplyLocationQuery}
        isResolvingLocation={isResolvingLocation}
        locationError={locationError}
        dealSearchQuery={dealSearchQuery}
        setDealSearchQuery={setDealSearchQuery}
        activeLocationMode={activeLocationMode}
        activeLocationLabel={activeLocationLabel}
        sortKey={sortKey}
        setSortKey={setSortKey}
      />

      {supportsStorefrontPromotionUi && !isMemberAuthenticated ? (
        <HotDealsMemberGate
          onOpenMemberSignIn={() => navigation.navigate('CanopyTroveSignIn')}
          onOpenMemberSignUp={() => navigation.navigate('CanopyTroveSignUp')}
        />
      ) : error && items.length === 0 ? (
        <View style={{ padding: spacing.xl, paddingTop: spacing.xxl }}>
          <ErrorRecoveryCard
            title={`Unable to load ${platformLabel.toLowerCase()}`}
            message={error}
            onRetry={handleRetryError}
            retryLabel="Refresh"
          />
        </View>
      ) : isLoading && items.length === 0 ? (
        <HotDealsSkeletonList />
      ) : items.length === 0 ? (
        <HotDealsEmptyState errorText={error} />
      ) : (
        <HotDealsList
          items={items}
          isSavedStorefront={isSavedStorefront}
          visitedStorefrontIds={visitedStorefrontIds}
          onOpenDetail={(item) =>
            navigation.navigate('StorefrontDetail', { storefrontId: item.id, storefront: item })
          }
          onGoNow={(item) => {
            void openStorefrontRoute(item, 'verified', {
              profileId,
              accountId: authSession.status === 'authenticated' ? authSession.uid : null,
              isAuthenticated: authSession.status === 'authenticated',
              sourceScreen: 'HotDeals',
              storefront: item,
              onRouteStarted: trackRouteStartedReward,
            });
          }}
          dataHasMore={data.hasMore}
          dataTotal={data.total}
          isLoading={isLoading}
          onLoadMore={() => setOffset((current) => current + PAGE_SIZE)}
        />
      )}
    </ScreenShell>
  );
}

export const HotDealsScreen = withScreenErrorBoundary(HotDealsScreenInner, 'hot-deals-screen');
