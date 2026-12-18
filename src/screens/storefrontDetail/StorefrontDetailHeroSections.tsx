import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { AppUiIconName } from '../../icons/AppUiIcon';
import { AppUiIcon } from '../../icons/AppUiIcon';
import { CustomerStateCard } from '../../components/CustomerStateCard';
import { DeliveryBadge } from '../../components/DeliveryBadge';
import { SectionCard } from '../../components/SectionCard';
import { colors } from '../../theme/tokens';
import type { StorefrontSummary } from '../../types/storefront';
import type { StorefrontRatingDisplay } from '../../utils/storefrontRatings';
import {
  getHeatColor,
  getHeatLabel,
  routeStartsToHeatLevel,
} from '../../components/storefrontRouteCard/StorefrontHeatGlow';
import { styles } from './storefrontDetailStyles';

type OperationalRow = {
  id: string;
  icon: AppUiIconName;
  label: string;
  value: string;
  status: 'available' | 'checking' | 'unavailable';
  /**
   * When set, the entire row becomes tappable. Used to make Phone /
   * Website / Menu rows perform their action directly (call, open URL,
   * open menu) so the redundant button row below is no longer needed.
   * For Hours, used to toggle expanded state.
   */
  onPress?: () => void;
  /**
   * When true, the row renders a chevron and (when `expanded` is true)
   * unfolds `expandedLines` directly below the row. Used by the Hours
   * row so the full week is reachable from a single tap.
   */
  expandable?: boolean;
  expanded?: boolean;
  expandedLines?: string[];
  /**
   * Accessibility label override — when the row's `value` is a phone
   * number or URL, screen readers benefit from something more
   * descriptive than the value alone.
   */
  accessibilityHint?: string;
};

type DetailHeroProps = {
  storefront: StorefrontSummary;
  ratingDisplay: StorefrontRatingDisplay;
};

export function DetailTopBar({
  onBack,
  verifiedOwnerBadgeLabel,
}: {
  onBack: () => void;
  verifiedOwnerBadgeLabel: string | null;
}) {
  return (
    <View style={styles.topBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back to storefront results"
        accessibilityHint="Returns to the previous screen."
        onPress={onBack}
        style={styles.headerBadge}
      >
        <AppUiIcon name="arrow-back" size={16} color={colors.text} />
        <Text style={styles.headerBadgeText}>Back to results</Text>
      </Pressable>
      {verifiedOwnerBadgeLabel ? (
        <View style={styles.headerBadge}>
          <AppUiIcon name="shield-checkmark" size={14} color={colors.primary} />
          <Text numberOfLines={1} style={styles.headerBadgeText}>
            {verifiedOwnerBadgeLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function DetailHero({ storefront, ratingDisplay }: DetailHeroProps) {
  const heatLevel = routeStartsToHeatLevel(storefront.routeStartsPerHour ?? 0);
  const heatLabel = getHeatLabel(heatLevel);
  const heatColor = getHeatColor(heatLevel);

  // One slim stats strip — the old tile grid + duplicate metaChip row both
  // repeated rating/reviews/distance three times over. Value + label only;
  // no explanatory body copy.
  type StatItem = { id: string; label: string; value: string; valueStyle?: TextStyle };
  const summaryItems: StatItem[] = [
    { id: 'rating', label: 'Rating', value: ratingDisplay.badgeLabel },
    { id: 'reviews', label: 'Reviews', value: ratingDisplay.countLabel },
    // Hide the stat entirely when no origin-relative distance is available
    // (e.g. a deep link before location resolves) rather than showing 0.0 mi.
    ...(storefront.distanceMiles > 0
      ? [{ id: 'distance', label: 'Distance', value: `${storefront.distanceMiles.toFixed(1)} mi` }]
      : []),
    ...(typeof storefront.favoriteFollowerCount === 'number'
      ? [
          {
            id: 'saved',
            label: 'Following',
            value: `${storefront.favoriteFollowerCount}`,
          },
        ]
      : []),
    ...(heatLabel
      ? [{ id: 'traffic', label: 'Traffic', value: heatLabel, valueStyle: { color: heatColor } }]
      : []),
  ];

  return (
    <View style={styles.hero}>
      <View pointerEvents="none" style={styles.heroTone} />
      <Text style={styles.heroKicker}>Storefront details</Text>
      <Text numberOfLines={2} style={styles.title}>
        {storefront.displayName}
      </Text>
      <Text numberOfLines={1} style={styles.address}>
        {storefront.addressLine1}, {storefront.city}, {storefront.state} {storefront.zip}
      </Text>

      {/* Purple delivery chip — matches the route-card pill so delivery reads
          as a first-class trust signal before scrolling into sections. */}
      {storefront.supportsDelivery ? (
        <View style={styles.heroBadgeRow}>
          <DeliveryBadge supportsDelivery={storefront.supportsDelivery} />
        </View>
      ) : null}

      <View style={styles.statsStrip}>
        {summaryItems.map((item, index) => (
          <React.Fragment key={item.id}>
            {index > 0 ? <View style={styles.statDivider} /> : null}
            <View style={styles.statItem}>
              <Text numberOfLines={1} style={[styles.statValue, item.valueStyle]}>
                {item.value}
              </Text>
              <Text numberOfLines={1} style={styles.statLabel}>
                {item.label}
              </Text>
            </View>
          </React.Fragment>
        ))}
      </View>

      {storefront.ownerFeaturedBadges?.length ? (
        <View style={styles.ownerBadgeRow}>
          {storefront.ownerFeaturedBadges.slice(0, 4).map((badge) => (
            <View key={badge} style={styles.ownerBadge}>
              <AppUiIcon name="ribbon-outline" size={11} color={colors.primary} />
              <Text numberOfLines={1} style={styles.ownerBadgeText}>
                {badge}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {storefront.ownerCardSummary ? (
        <Text numberOfLines={3} style={styles.ownerSummaryText}>
          {storefront.ownerCardSummary}
        </Text>
      ) : null}
    </View>
  );
}

export function DetailOperationalSection({
  body,
  rows,
}: {
  body?: string | null;
  rows: OperationalRow[];
}) {
  return (
    <SectionCard title="Before you go" body={body ?? undefined}>
      <View style={styles.operationalList}>
        {rows.map((row) => (
          <OperationalRowItem key={row.id} row={row} />
        ))}
      </View>
    </SectionCard>
  );
}

/**
 * Single row in the "Before you go" section. When `row.onPress` is set the
 * whole row becomes a Pressable target; when `row.expandable` is set a
 * chevron is rendered and the expanded lines unfold below the row.
 *
 * Three visual states for the leading status pill:
 *   - available  (green)  — has data + actionable
 *   - checking   (warm)   — data still loading
 *   - unavailable (gray)  — data confirmed missing
 *
 * For tappable rows, the pill text changes to a verb ("Tap to call",
 * "Tap to open", "Show hours") so the user understands the row is
 * interactive even before reading the value.
 */
function OperationalRowItem({ row }: { row: OperationalRow }) {
  const isPressable = Boolean(row.onPress);
  const showExpanded = Boolean(row.expandable && row.expanded);
  const pillLabel = getOperationalPillLabel(row);
  // A plain "Available" pill on a non-interactive, non-expandable row adds
  // noise without affordance — hide it. Checking / Not-listed / tappable /
  // expandable rows keep their pill because the text carries information.
  const showStatusPill =
    row.status !== 'available' || Boolean(row.onPress) || Boolean(row.expandable);

  const inner = (
    <View style={styles.operationalRow}>
      <View style={styles.operationalRowMain}>
        <View
          style={[
            styles.operationalIconWrap,
            row.status === 'available' && styles.operationalIconWrapActive,
            row.status === 'checking' && styles.operationalIconWrapChecking,
          ]}
        >
          <AppUiIcon
            name={row.icon}
            size={15}
            color={
              row.status === 'available'
                ? colors.primary
                : row.status === 'checking'
                  ? colors.warning
                  : colors.textSoft
            }
          />
        </View>
        <View style={styles.operationalCopy}>
          <Text numberOfLines={1} style={styles.operationalLabel}>
            {row.label}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              styles.operationalValue,
              row.status !== 'available' && styles.operationalValueMuted,
            ]}
          >
            {row.value}
          </Text>
        </View>
      </View>
      <View style={styles.operationalRowTrailing}>
        {showStatusPill ? (
          <View
            style={[
              styles.operationalStatusPill,
              row.status === 'available'
                ? styles.operationalStatusAvailable
                : row.status === 'checking'
                  ? styles.operationalStatusChecking
                  : styles.operationalStatusUnavailable,
            ]}
          >
            <Text
              style={[
                styles.operationalStatusText,
                row.status === 'available'
                  ? styles.operationalStatusTextAvailable
                  : row.status === 'checking'
                    ? styles.operationalStatusTextChecking
                    : styles.operationalStatusTextUnavailable,
              ]}
            >
              {pillLabel}
            </Text>
          </View>
        ) : null}
        {row.expandable ? (
          <AppUiIcon
            name={showExpanded ? 'chevron-down' : 'chevron-forward'}
            size={14}
            color={colors.textSoft}
          />
        ) : null}
      </View>
    </View>
  );

  return (
    <View>
      {isPressable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${row.label}: ${row.value}`}
          accessibilityHint={row.accessibilityHint}
          accessibilityState={row.expandable ? { expanded: showExpanded } : undefined}
          onPress={row.onPress}
          android_ripple={{ color: 'rgba(0, 245, 140, 0.10)' }}
          style={({ pressed }) => [pressed && styles.operationalRowPressed]}
        >
          {inner}
        </Pressable>
      ) : (
        inner
      )}
      {showExpanded && row.expandedLines && row.expandedLines.length > 0 ? (
        <View style={styles.operationalExpandedBlock}>
          {row.expandedLines.map((line, index) => {
            const [day, ...rest] = line.split(': ');
            const value = rest.join(': ');
            return (
              <View key={`${row.id}-line-${index}`} style={styles.operationalExpandedRow}>
                <Text style={styles.operationalExpandedDay}>{day}</Text>
                <Text style={styles.operationalExpandedValue}>{value || '—'}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function getOperationalPillLabel(row: OperationalRow): string {
  if (row.status === 'checking') return 'Checking';
  if (row.status === 'unavailable') return 'Not listed';
  // status === 'available'
  if (row.expandable) {
    return row.expanded ? 'Hide' : 'Show';
  }
  if (!row.onPress) return 'Available';
  switch (row.id) {
    case 'phone':
      return 'Tap to call';
    case 'website':
      return 'Tap to open';
    case 'menu':
      return 'Tap to open';
    case 'delivery':
      return 'Order now';
    default:
      return 'Tap to open';
  }
}

export function DetailPrimaryActions({ onGoNow }: { onGoNow: () => void }) {
  // Simplified to Directions only. Phone, Website, and Menu used to live
  // here as separate buttons but are now reachable directly by tapping
  // the corresponding row in DetailOperationalSection above. Directions
  // stays here because it has no equivalent display row — there is no
  // "Address" row on this section, and the Get Directions affordance is
  // the highest-intent action on the page.
  return (
    <View style={styles.ctaRow}>
      <LinearGradient
        colors={['#FFDD91', '#F5C86A', '#E2A83F']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.primaryButton}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open directions"
          accessibilityHint="Starts navigation to this storefront."
          onPress={onGoNow}
          style={({ pressed }) => [styles.buttonFillInner, pressed && styles.buttonPressedOpacity]}
        >
          <AppUiIcon name="navigate" size={16} color={colors.backgroundDeep} />
          <Text style={styles.primaryButtonText}>Directions</Text>
        </Pressable>
      </LinearGradient>
    </View>
  );
}

export function DetailSecondaryActions({
  storefront,
  isSaved,
  onToggleSaved,
  onWriteReview,
  writeReviewLabel,
  onSuggestEdit,
  onReportClosed,
}: {
  storefront: StorefrontSummary;
  isSaved: boolean;
  onToggleSaved: (storefrontId: string) => void;
  onWriteReview: () => void;
  writeReviewLabel: string;
  onSuggestEdit: () => void;
  onReportClosed: () => void;
}) {
  return (
    <>
      <View style={styles.pillActionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isSaved
              ? `Remove ${storefront.displayName} from saved storefronts`
              : `Save ${storefront.displayName}`
          }
          accessibilityHint="Toggles this storefront in your saved list."
          onPress={() => onToggleSaved(storefront.id)}
          style={({ pressed }) => [
            styles.pillActionButton,
            isSaved && styles.pillActionButtonSaved,
            pressed && styles.buttonPressedOpacity,
          ]}
        >
          <AppUiIcon
            name={isSaved ? 'bookmark' : 'bookmark-outline'}
            size={15}
            color={isSaved ? colors.primary : colors.text}
          />
          <Text style={[styles.pillActionButtonText, isSaved && styles.pillActionButtonTextSaved]}>
            {isSaved ? 'Saved' : 'Save'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${writeReviewLabel} for ${storefront.displayName}`}
          accessibilityHint="Opens the review composer for this storefront."
          onPress={onWriteReview}
          style={({ pressed }) => [styles.pillActionButton, pressed && styles.buttonPressedOpacity]}
        >
          <AppUiIcon name="create-outline" size={15} color={colors.text} />
          <Text style={styles.pillActionButtonText}>{writeReviewLabel}</Text>
        </Pressable>
      </View>

      {/* Housekeeping actions — quiet links, not hero-weight buttons. */}
      <View style={styles.utilityFooterRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Suggest an edit for ${storefront.displayName}`}
          accessibilityHint="Opens the storefront correction flow."
          onPress={onSuggestEdit}
          hitSlop={8}
        >
          <Text style={styles.utilityFooterText}>Suggest an edit</Text>
        </Pressable>
        <View style={styles.utilityFooterDot} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Report ${storefront.displayName} as closed`}
          accessibilityHint="Opens the storefront closure report flow."
          onPress={onReportClosed}
          hitSlop={8}
        >
          <Text style={styles.utilityFooterText}>Report closed</Text>
        </Pressable>
      </View>
    </>
  );
}

export function DetailLoadingCard() {
  return (
    <SectionCard
      title="Loading storefront details"
      body="Fetching the latest hours, contact details, and customer reviews for this storefront."
    >
      <CustomerStateCard
        title="Updating storefront details"
        body="We are pulling the latest hours, links, and review details for this storefront."
        tone="info"
        iconName="sync-outline"
        eyebrow="Loading"
        note="You can stay on this screen while the latest storefront details finish loading."
      >
        <View style={styles.loadingInline}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.loadingText}>Refreshing hours, contact details, and reviews...</Text>
        </View>
      </CustomerStateCard>
    </SectionCard>
  );
}
