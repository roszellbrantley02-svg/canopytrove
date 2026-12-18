import React from 'react';
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { CustomerStateCard } from '../../components/CustomerStateCard';
import { InlineFeedbackPanel } from '../../components/InlineFeedbackPanel';
import { MotionInView } from '../../components/MotionInView';
import { SearchField } from '../../components/SearchField';
import { StorefrontRouteCard } from '../../components/StorefrontRouteCard';
import { StorefrontRouteCardSkeleton } from '../../components/StorefrontRouteCardSkeleton';
import { openStorefrontDelivery } from '../../services/navigationService';
import { supportsStorefrontPromotionUi } from '../../config/playStorePolicy';
import { AppUiIcon } from '../../icons/AppUiIcon';
import { colors } from '../../theme/tokens';
import type { BrowseSortKey, StorefrontSummary } from '../../types/storefront';
import { styles } from './hotDealsStyles';

export function HotDealsFilters({
  locationQuery,
  setLocationQuery,
  handleApplyLocationQuery,
  isResolvingLocation,
  locationError,
  dealSearchQuery,
  setDealSearchQuery,
  activeLocationMode,
  activeLocationLabel,
  sortKey,
  setSortKey,
}: {
  locationQuery: string;
  setLocationQuery: (value: string) => void;
  handleApplyLocationQuery: () => void;
  isResolvingLocation: boolean;
  locationError: string | null;
  dealSearchQuery: string;
  setDealSearchQuery: (value: string) => void;
  activeLocationMode: string;
  activeLocationLabel: string;
  sortKey: BrowseSortKey;
  setSortKey: (value: BrowseSortKey) => void;
}) {
  const { width } = useWindowDimensions();
  const compactHeader = width < 390;
  const activeDealSearchQuery = dealSearchQuery.trim();

  return (
    <MotionInView delay={100}>
      <View style={styles.filters}>
        <View style={[styles.filtersHeader, compactHeader && styles.filtersHeaderCompact]}>
          <View style={styles.filtersHeaderCopy}>
            <Text style={styles.filtersEyebrow}>
              {supportsStorefrontPromotionUi ? 'Offers view' : 'Featured view'}
            </Text>
            <Text style={styles.filtersTitle}>
              {supportsStorefrontPromotionUi
                ? 'Refine active promotions'
                : 'Refine featured storefronts'}
            </Text>
          </View>
          <View style={[styles.filtersPill, compactHeader && styles.filtersPillCompact]}>
            <AppUiIcon name="pricetag-outline" size={14} color={colors.textSoft} />
            <Text style={styles.filtersPillText}>
              {supportsStorefrontPromotionUi ? 'Live offers' : 'Featured storefronts'}
            </Text>
          </View>
        </View>
        <SearchField
          value={locationQuery}
          onChangeText={setLocationQuery}
          onSubmitEditing={handleApplyLocationQuery}
          placeholder="Search area, city, or ZIP"
          isActive={Boolean(locationQuery.trim())}
        />

        <View style={styles.actionRow}>
          <Pressable
            onPress={handleApplyLocationQuery}
            style={styles.locationButton}
            accessibilityRole="button"
            accessibilityLabel="Apply location"
            accessibilityHint={
              supportsStorefrontPromotionUi
                ? 'Applies the location to filter deals.'
                : 'Applies the location to filter featured storefronts.'
            }
          >
            {isResolvingLocation ? <ActivityIndicator size="small" color="#06130c" /> : null}
            <Text style={styles.locationButtonText}>
              {isResolvingLocation ? 'Applying...' : 'Apply Location'}
            </Text>
          </Pressable>
        </View>

        {locationError ? (
          <InlineFeedbackPanel
            tone="danger"
            iconName="location-outline"
            label="Location issue"
            title={
              supportsStorefrontPromotionUi
                ? 'Canopy Trove could not apply that offer area.'
                : 'Canopy Trove could not apply that storefront area.'
            }
            body={locationError}
          />
        ) : null}

        <SearchField
          value={dealSearchQuery}
          onChangeText={setDealSearchQuery}
          placeholder={
            supportsStorefrontPromotionUi ? 'Search deal or storefront' : 'Search storefront'
          }
          isActive={Boolean(activeDealSearchQuery)}
        />

        <View style={styles.locationSummary}>
          <Text style={styles.locationMode}>
            {activeLocationMode === 'device'
              ? 'Current location'
              : activeLocationMode === 'search'
                ? 'Manual location'
                : 'Fallback location'}
          </Text>
          <Text style={styles.locationLabel}>{activeLocationLabel}</Text>
        </View>

        <View style={styles.sortRow}>
          {(
            [
              ['distance', 'Nearest'],
              ['rating', 'Highest rated'],
              ['reviews', 'Most reviewed'],
            ] as const
          ).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => setSortKey(value)}
              style={[styles.sortChip, sortKey === value && styles.sortChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${label}`}
              accessibilityHint={`Sorts storefronts by ${label.toLowerCase()}`}
            >
              <Text style={[styles.sortChipText, sortKey === value && styles.sortChipTextActive]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </MotionInView>
  );
}

export function HotDealsEmptyState({ errorText }: { errorText?: string | null }) {
  return (
    <MotionInView delay={180}>
      <CustomerStateCard
        title={
          errorText
            ? supportsStorefrontPromotionUi
              ? 'Offers could not refresh right now.'
              : 'Featured storefronts could not refresh right now.'
            : supportsStorefrontPromotionUi
              ? 'No live offers found.'
              : 'No featured storefronts found.'
        }
        body={
          errorText ??
          (supportsStorefrontPromotionUi
            ? 'Active promotions show up here when a storefront in the current area is running something live.'
            : 'Featured storefronts show up here when licensed listings in the current area have strong public review activity.')
        }
        tone={errorText ? 'danger' : 'warm'}
        iconName={errorText ? 'alert-circle-outline' : 'pricetag-outline'}
        eyebrow={
          errorText
            ? supportsStorefrontPromotionUi
              ? 'Offers issue'
              : 'Featured issue'
            : supportsStorefrontPromotionUi
              ? 'Offers state'
              : 'Featured state'
        }
        note={
          errorText
            ? supportsStorefrontPromotionUi
              ? 'The last stable offer state stayed in place. Try again in a moment or widen the area.'
              : 'The last stable storefront list stayed in place. Try again in a moment or widen the area.'
            : supportsStorefrontPromotionUi
              ? 'Widen the area, broaden the search, or check back when the next promotion cycle goes live.'
              : 'Widen the area, broaden the search, or try a different sort order to surface more storefronts.'
        }
      />
    </MotionInView>
  );
}

export function HotDealsMemberGate({
  onOpenMemberSignIn,
  onOpenMemberSignUp,
}: {
  onOpenMemberSignIn: () => void;
  onOpenMemberSignUp: () => void;
}) {
  return (
    <MotionInView delay={180}>
      <CustomerStateCard
        title={
          supportsStorefrontPromotionUi
            ? 'Member access required for live deals.'
            : 'Member access required.'
        }
        body={
          supportsStorefrontPromotionUi
            ? 'Live deals are now member-only. Sign in to view current promotions, follow storefronts, and get notified when your favorite licensed dispensaries post something new.'
            : 'Sign in to unlock member features for this screen.'
        }
        tone="warm"
        iconName="lock-closed-outline"
        eyebrow="Members only"
        note={
          supportsStorefrontPromotionUi
            ? 'Live deals browsing stays reserved for signed-in members.'
            : 'Storefront discovery stays public.'
        }
      >
        <View style={styles.memberGateActions}>
          <Pressable
            accessibilityLabel={
              supportsStorefrontPromotionUi ? 'Sign in to view members-only live deals' : 'Sign in'
            }
            accessibilityRole="button"
            accessibilityHint="Opens the sign in screen."
            onPress={onOpenMemberSignIn}
            style={styles.memberGatePrimaryButton}
          >
            <Text style={styles.memberGatePrimaryButtonText}>Sign In</Text>
          </Pressable>
          <Pressable
            accessibilityLabel={
              supportsStorefrontPromotionUi
                ? 'Create a Canopy Trove account to unlock members-only live deals'
                : 'Create a Canopy Trove account'
            }
            accessibilityRole="button"
            accessibilityHint="Opens the account creation screen."
            onPress={onOpenMemberSignUp}
            style={styles.memberGateSecondaryButton}
          >
            <Text style={styles.memberGateSecondaryButtonText}>Create Account</Text>
          </Pressable>
        </View>
      </CustomerStateCard>
    </MotionInView>
  );
}

export function HotDealsSkeletonList() {
  return (
    <View style={styles.list}>
      {Array.from({ length: 3 }).map((_, index) => (
        // Stagger the first three only — long chains of JS-driven Animated.timing
        // compete with scroll compositing on native.
        <MotionInView key={`hot-deals-skeleton-${index}`} delay={180 + index * 50}>
          <StorefrontRouteCardSkeleton variant="list" />
        </MotionInView>
      ))}
    </View>
  );
}

export function HotDealsList({
  items,
  isSavedStorefront,
  visitedStorefrontIds,
  onOpenDetail,
  onGoNow,
  dataHasMore,
  dataTotal,
  isLoading,
  onLoadMore,
}: {
  items: StorefrontSummary[];
  isSavedStorefront: (storefrontId: string) => boolean;
  visitedStorefrontIds: string[];
  onOpenDetail: (item: StorefrontSummary) => void;
  onGoNow: (item: StorefrontSummary) => void;
  dataHasMore: boolean;
  dataTotal: number;
  isLoading: boolean;
  onLoadMore: () => void;
}) {
  // O(1) lookup per row instead of O(n) Array.includes on every render.
  const visitedStorefrontIdSet = React.useMemo(
    () => new Set(visitedStorefrontIds),
    [visitedStorefrontIds],
  );

  return (
    <View style={styles.list}>
      {items.map((item, index) => (
        // Stagger the first three only; deals lists are short but a full
        // chain of JS-driven Animated.timing still competes with scrolling.
        <MotionInView key={item.id} delay={index < 3 ? 180 + index * 55 : 180}>
          <StorefrontRouteCard
            storefront={item}
            variant="list"
            primaryActionLabel="Directions"
            secondaryActionLabel="Details"
            isSaved={isSavedStorefront(item.id)}
            isVisited={visitedStorefrontIdSet.has(item.id)}
            showPromotionText={supportsStorefrontPromotionUi}
            onPress={() => onOpenDetail(item)}
            onPrimaryActionPress={() => onGoNow(item)}
            onSecondaryActionPress={() => onOpenDetail(item)}
            onDeliveryPress={
              item.supportsDelivery && item.menuUrl
                ? () => void openStorefrontDelivery(item, 'HotDeals')
                : undefined
            }
            imagePriority={index < 3 ? 'high' : 'low'}
          />
        </MotionInView>
      ))}

      {dataHasMore ? (
        <MotionInView delay={220 + items.length * 20}>
          <Pressable
            disabled={isLoading}
            onPress={onLoadMore}
            style={[styles.loadMoreButton, isLoading && styles.loadMoreButtonDisabled]}
          >
            <Text style={styles.loadMoreButtonText}>
              {isLoading
                ? `Loading More ${supportsStorefrontPromotionUi ? 'Offers' : 'Storefronts'} (${items.length} of ${dataTotal})`
                : `Load More ${supportsStorefrontPromotionUi ? 'Offers' : 'Storefronts'} (${items.length} of ${dataTotal})`}
            </Text>
          </Pressable>
        </MotionInView>
      ) : null}
    </View>
  );
}
