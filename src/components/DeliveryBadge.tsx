import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppUiIcon } from '../icons/AppUiIcon';
import { fontFamilies, radii, spacing } from '../theme/tokens';

const PURPLE_TEXT = '#D3B8FF';
const PURPLE_BG_ACTIVE = 'rgba(169, 106, 255, 0.26)';

type DeliveryBadgeProps = {
  /** Only render when the storefront delivers — owner toggle or scan detection. */
  supportsDelivery?: boolean | null;
  /**
   * When provided, the pill becomes a tap target that opens the shop's own
   * order/delivery site (its menu URL). Omit it (or pass undefined) and the
   * pill renders as a passive trust signal, exactly as before. On the route
   * card this stops propagation so tapping it doesn't also open detail.
   */
  onPress?: (() => void) | null;
  /** Accessory label for the tap affordance, e.g. the shop name. */
  accessibilityLabel?: string;
};

/**
 * Purple "Delivery" pill for route cards. Sits with the other trust pills
 * (licensed / accepted here) and only appears when the storefront actually
 * delivers to customers' doors.
 */
export function DeliveryBadge({
  supportsDelivery,
  onPress,
  accessibilityLabel,
}: DeliveryBadgeProps) {
  if (!supportsDelivery) return null;

  const isPressable = Boolean(onPress);
  const label = accessibilityLabel
    ? `Delivers to your door — order from ${accessibilityLabel}`
    : 'Delivers to your door';

  if (!isPressable) {
    return (
      <View accessibilityRole="text" accessibilityLabel={label} style={styles.pill}>
        <AppUiIcon name="delivery-outline" size={12} color={PURPLE_TEXT} />
        <Text style={styles.text}>Delivery</Text>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens this shop's order or delivery site."
      hitSlop={6}
      onPress={(event) => {
        // Route cards nest this pill inside a pressable card; swallow the tap
        // so it opens the order site instead of the detail screen.
        if (Platform.OS !== 'web') event.stopPropagation();
        onPress?.();
      }}
      style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
    >
      <AppUiIcon name="delivery-outline" size={12} color={PURPLE_TEXT} />
      <Text style={styles.text}>Delivery</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 1,
    paddingVertical: 3.5,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(169, 106, 255, 0.14)',
    borderColor: 'rgba(169, 106, 255, 0.38)',
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  pillPressed: {
    backgroundColor: PURPLE_BG_ACTIVE,
  },
  text: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 11,
    letterSpacing: 0.3,
    color: PURPLE_TEXT,
    flexShrink: 1,
  },
});
