import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppUiIcon } from '../icons/AppUiIcon';
import { fontFamilies, radii, spacing } from '../theme/tokens';

const PURPLE = '#A96AFF';
const PURPLE_TEXT = '#D3B8FF';

type DeliveryBadgeProps = {
  /** Only render when the storefront delivers — owner toggle or scan detection. */
  supportsDelivery?: boolean | null;
};

/**
 * Purple "Delivery" pill for route cards. Sits with the other trust pills
 * (licensed / accepted here) and only appears when the storefront actually
 * delivers to customers' doors.
 */
export function DeliveryBadge({ supportsDelivery }: DeliveryBadgeProps) {
  if (!supportsDelivery) return null;

  return (
    <View accessibilityRole="text" accessibilityLabel="Delivers to your door" style={styles.pill}>
      <AppUiIcon name="delivery-outline" size={12} color={PURPLE_TEXT} />
      <Text style={styles.text}>Delivery</Text>
    </View>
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
  text: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 11,
    letterSpacing: 0.3,
    color: PURPLE_TEXT,
    flexShrink: 1,
  },
});