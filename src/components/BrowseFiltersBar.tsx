import React from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { AppUiIconName } from '../icons/AppUiIcon';
import { AppUiIcon } from '../icons/AppUiIcon';
import { supportsStorefrontPromotionUi } from '../config/playStorePolicy';
import { IconPuck } from './IconPuck';
import { InlineFeedbackPanel } from './InlineFeedbackPanel';
import { SearchField } from './SearchField';
import type { BrowseSuggestion } from '../hooks/useBrowseSuggestions';
import type { BrowseSortKey } from '../types/storefront';
import { colors, radii, spacing, typography } from '../theme/tokens';

type BrowseFiltersBarProps = {
  locationQuery: string;
  onLocationQueryChange: (value: string) => void;
  onApplyLocationQuery: () => void;
  onUseDeviceLocation?: () => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onClearSearch: () => void;
  isResolvingLocation: boolean;
  locationError: string | null;
  sortKey: BrowseSortKey;
  onSelectSort: (value: BrowseSortKey) => void;
  hotDealsOnly: boolean;
  onToggleHotDeals: () => void;
  deliveriesOnly?: boolean;
  onToggleDeliveries?: () => void;
  /** Autocomplete suggestions for the storefront search field. */
  suggestions?: BrowseSuggestion[];
};

const SORT_OPTIONS: Array<{
  key: BrowseSortKey;
  label: string;
  icon: AppUiIconName;
  /** Puck tint for the inactive state. */
  tone: string;
}> = [
  { key: 'distance', label: 'Distance', icon: 'navigate-outline', tone: colors.primary },
  { key: 'rating', label: 'Rating', icon: 'star-outline', tone: colors.gold },
  { key: 'reviews', label: 'Reviews', icon: 'chatbubble-ellipses-outline', tone: colors.cyan },
];

function BrowseFiltersBarComponent({
  locationQuery,
  onLocationQueryChange,
  onApplyLocationQuery,
  onUseDeviceLocation,
  searchQuery,
  onSearchQueryChange,
  onClearSearch,
  isResolvingLocation,
  locationError,
  sortKey,
  onSelectSort,
  hotDealsOnly,
  onToggleHotDeals,
  deliveriesOnly = false,
  onToggleDeliveries,
  suggestions = [],
}: BrowseFiltersBarProps) {
  const { width } = useWindowDimensions();
  const compactLayout = width < 390;
  const activeSearchQuery = searchQuery.trim();

  return (
    <View style={styles.container}>
      <View style={[styles.headerRow, compactLayout && styles.headerRowCompact]}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>Browse controls</Text>
          <Text style={styles.title}>Refine this view</Text>
        </View>
        <View style={[styles.livePill, compactLayout && styles.livePillCompact]}>
          <IconPuck
            iconName={hotDealsOnly ? 'pricetag-outline' : 'shield-checkmark-outline'}
            tone={hotDealsOnly ? colors.danger : colors.primary}
            iconColor={hotDealsOnly ? '#FF9E9E' : '#8FF2C3'}
            size={18}
            iconSize={10}
            solid
          />
          <Text style={styles.livePillText}>
            {hotDealsOnly && supportsStorefrontPromotionUi
              ? 'Live offers only'
              : 'Verified storefronts'}
          </Text>
        </View>
      </View>

      <SearchField
        value={locationQuery}
        onChangeText={onLocationQueryChange}
        onSubmitEditing={onApplyLocationQuery}
        placeholder="ZIP, city, or address"
        isActive={Boolean(locationQuery.trim())}
      />

      <SearchField
        value={searchQuery}
        onChangeText={onSearchQueryChange}
        placeholder="Store name, neighborhood, or keyword"
        isActive={Boolean(activeSearchQuery)}
        suggestions={suggestions}
      />

      <View style={[styles.searchActionRow, compactLayout && styles.searchActionRowCompact]}>
        <Text style={styles.helperText}>
          Use a New York ZIP code, city, or full address, then narrow the feed by store name or
          keyword.
        </Text>
        <View style={[styles.locationButtonRow, compactLayout && styles.locationButtonRowCompact]}>
          {onUseDeviceLocation ? (
            <Pressable
              onPress={() => {
                if (isResolvingLocation) return;
                Keyboard.dismiss();
                onUseDeviceLocation();
              }}
              disabled={isResolvingLocation}
              style={({ pressed }) => [
                styles.deviceLocationButton,
                compactLayout && styles.fullWidthButton,
                isResolvingLocation && styles.buttonDisabled,
                pressed && !isResolvingLocation && styles.buttonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Use my location"
              accessibilityHint="Uses your device location to filter storefronts."
            >
              <AppUiIcon name="navigate-outline" size={15} color={colors.text} />
              <Text style={styles.deviceLocationButtonText}>Use My Location</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              if (isResolvingLocation) return;
              Keyboard.dismiss();
              onApplyLocationQuery();
            }}
            disabled={isResolvingLocation || !locationQuery.trim()}
            style={({ pressed }) => [
              styles.searchActionButton,
              compactLayout && styles.fullWidthButton,
              (isResolvingLocation || !locationQuery.trim()) && styles.buttonDisabled,
              pressed && !isResolvingLocation && locationQuery.trim() && styles.applyButtonPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Apply location"
            accessibilityHint="Applies the entered location to filter storefronts."
          >
            {isResolvingLocation ? (
              <ActivityIndicator size="small" color={colors.backgroundDeep} />
            ) : (
              <AppUiIcon name="compass-outline" size={15} color={colors.backgroundDeep} />
            )}
            <Text style={styles.searchActionButtonText}>
              {isResolvingLocation ? 'Applying...' : 'Apply Location'}
            </Text>
          </Pressable>
        </View>
      </View>

      {activeSearchQuery ? (
        <View style={[styles.activeSearchRow, compactLayout && styles.activeSearchRowCompact]}>
          <View style={styles.activeSearchChip}>
            <AppUiIcon name="search-outline" size={15} color={colors.goldSoft} />
            <View style={styles.activeSearchCopy}>
              <Text style={styles.activeSearchLabel}>Search active</Text>
              <Text style={styles.activeSearchText} numberOfLines={1}>
                {`"${activeSearchQuery}"`}
              </Text>
            </View>
          </View>
          <Pressable
            onPress={onClearSearch}
            style={styles.activeSearchClearButton}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            accessibilityHint="Removes the search filter."
          >
            <AppUiIcon name="close" size={14} color={colors.text} />
            <Text style={styles.activeSearchClearText}>Clear Search</Text>
          </Pressable>
        </View>
      ) : null}

      {locationError ? (
        <InlineFeedbackPanel
          tone="danger"
          iconName="location-outline"
          label="Location issue"
          title="Canopy Trove could not apply that location."
          body={locationError}
        />
      ) : null}

      <View style={[styles.sortHeaderRow, compactLayout && styles.sortHeaderRowCompact]}>
        <Text style={styles.sortLabel}>Sort &amp; filter</Text>
        <Text style={styles.sortCaption}>
          {hotDealsOnly && supportsStorefrontPromotionUi
            ? 'Live offers view'
            : 'Verified storefront view'}
        </Text>
      </View>

      <View style={styles.sortRow}>
        {SORT_OPTIONS.map(({ key, label, icon, tone }) => {
          const isActive = sortKey === key;
          return (
            <Pressable
              key={key}
              onPress={() => onSelectSort(key)}
              style={[styles.sortChip, isActive && styles.sortChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${label.toLowerCase()}`}
              accessibilityHint={`Sorts storefronts by ${label.toLowerCase()}`}
              accessibilityState={{ selected: isActive }}
            >
              {/* Active chips are gold-filled, so the puck flips to a dark
                  glyph; inactive keeps its tone tint on glass. */}
              <IconPuck
                iconName={icon}
                tone={isActive ? undefined : tone}
                iconColor={isActive ? colors.backgroundDeep : tone}
                size={22}
                iconSize={12}
                solid={!isActive}
                glow={isActive}
              />
              <Text style={[styles.sortChipText, isActive && styles.sortChipTextActive]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
        {supportsStorefrontPromotionUi ? (
          <Pressable
            onPress={onToggleHotDeals}
            style={[styles.sortChip, hotDealsOnly && styles.hotDealsChipActive]}
            accessibilityRole="button"
            accessibilityLabel="Toggle hot deals"
            accessibilityHint="Shows only storefronts with live deals."
            accessibilityState={{ selected: hotDealsOnly }}
          >
            <IconPuck
              iconName="flame-outline"
              tone={hotDealsOnly ? undefined : colors.danger}
              iconColor={hotDealsOnly ? colors.backgroundDeep : colors.danger}
              size={22}
              iconSize={12}
              solid={!hotDealsOnly}
              glow={hotDealsOnly}
            />
            <Text style={[styles.sortChipText, hotDealsOnly && styles.hotDealsChipTextActive]}>
              Hot Deals
            </Text>
          </Pressable>
        ) : null}
        {onToggleDeliveries ? (
          <Pressable
            onPress={onToggleDeliveries}
            style={[styles.sortChip, deliveriesOnly && styles.deliveriesChipActive]}
            accessibilityRole="button"
            accessibilityLabel="Toggle deliveries filter"
            accessibilityHint="Shows only storefronts that deliver."
            accessibilityState={{ selected: deliveriesOnly }}
          >
            <IconPuck
              iconName="car-sport-outline"
              tone={deliveriesOnly ? undefined : '#2ECC71'}
              iconColor={deliveriesOnly ? colors.backgroundDeep : '#8FF2C3'}
              size={22}
              iconSize={12}
              solid={!deliveriesOnly}
              glow={deliveriesOnly}
            />
            <Text style={[styles.sortChipText, deliveriesOnly && styles.deliveriesChipTextActive]}>
              Deliveries
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export const BrowseFiltersBar = React.memo(BrowseFiltersBarComponent);

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.surfaceGlass,
    shadowColor: colors.shadow,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerRowCompact: {
    flexWrap: 'wrap',
  },
  headerCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  eyebrow: {
    color: colors.textSoft,
    fontSize: typography.caption,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: {
    color: colors.text,
    fontSize: typography.section,
    fontWeight: '800',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  livePillCompact: {
    alignSelf: 'flex-start',
  },
  livePillText: {
    color: colors.textSoft,
    fontSize: typography.caption,
    fontWeight: '800',
  },
  searchActionRow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.md,
  },
  searchActionRowCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  helperText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: typography.caption,
    lineHeight: 18,
  },
  locationButtonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexShrink: 0,
  },
  locationButtonRowCompact: {
    flexDirection: 'column',
    alignSelf: 'stretch',
  },
  fullWidthButton: {
    alignSelf: 'stretch',
  },
  deviceLocationButton: {
    minHeight: 48,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.surfaceGlass,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  deviceLocationButtonText: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  searchActionButton: {
    minHeight: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    shadowColor: colors.gold,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  searchActionButtonText: {
    color: colors.backgroundDeep,
    fontSize: typography.caption,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonPressed: {
    opacity: 0.7,
  },
  applyButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  activeSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  activeSearchRowCompact: {
    alignItems: 'stretch',
  },
  activeSearchChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  activeSearchCopy: {
    flex: 1,
    gap: 2,
  },
  activeSearchLabel: {
    color: colors.textSoft,
    fontSize: typography.caption,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  activeSearchText: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: '800',
  },
  activeSearchClearButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.cardMuted,
    paddingHorizontal: spacing.md,
  },
  activeSearchClearText: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  sortHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sortHeaderRowCompact: {
    flexWrap: 'wrap',
  },
  sortLabel: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sortCaption: {
    color: colors.textSoft,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  sortRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  sortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: 'rgba(8, 14, 19, 0.82)',
  },
  sortChipActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  sortChipText: {
    color: colors.textMuted,
    fontSize: typography.caption,
    fontWeight: '800',
  },
  sortChipTextActive: {
    color: colors.backgroundDeep,
  },
  hotDealsChipActive: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  hotDealsChipTextActive: {
    color: colors.backgroundDeep,
  },
  deliveriesChipActive: {
    backgroundColor: '#2ECC71',
    borderColor: '#2ECC71',
  },
  deliveriesChipTextActive: {
    color: colors.backgroundDeep,
  },
});
