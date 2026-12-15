import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppUiIcon } from '../../icons/AppUiIcon';
import { HapticPressable } from '../../components/HapticPressable';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { AppUiIconName } from '../../icons/AppUiIcon';
import { colors, radii, spacing, textStyles } from '../../theme/tokens';

type ToolRoute = keyof Pick<
  RootStackParamList,
  'OwnerPortalHome' | 'OwnerPortalReviewInbox' | 'OwnerPortalPromotions' | 'OwnerPortalProfileTools'
>;

type OwnerPortalToolSwitcherProps = {
  /** Route name of the screen currently rendering the switcher. */
  activeRoute: ToolRoute;
};

/**
 * Persistent tool navigation for the core owner workspace screens.
 *
 * The four daily-use tools (dashboard, reviews, offers/updates, storefront
 * studio) used to be reachable only from the home dashboard — every other
 * screen was a dead-end leaf whose only exit was the back button. This strip
 * gives owners a one-tap jump between tools without ping-ponging home.
 *
 * Tap behavior: if the target is already in the stack below the current
 * screen we `pop` up to it instead of pushing a duplicate, so switching back
 * and forth never grows the navigation history.
 */
export function OwnerPortalToolSwitcher({ activeRoute }: OwnerPortalToolSwitcherProps) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isAndroid = Platform.OS === 'android';

  const tools: Array<{ route: ToolRoute; label: string; iconName: AppUiIconName }> = [
    { route: 'OwnerPortalHome', label: 'Dashboard', iconName: 'stats-chart-outline' },
    { route: 'OwnerPortalReviewInbox', label: 'Reviews', iconName: 'chatbubble-ellipses-outline' },
    {
      route: 'OwnerPortalPromotions',
      label: isAndroid ? 'Updates' : 'Offers',
      iconName: 'megaphone-outline',
    },
    { route: 'OwnerPortalProfileTools', label: 'Studio', iconName: 'storefront-outline' },
  ];

  const handleSelect = (route: ToolRoute) => {
    if (route === activeRoute) {
      return;
    }

    const state = navigation.getState();
    const targetIndex = state.routes.findIndex((entry) => entry.name === route);
    if (targetIndex >= 0 && targetIndex < state.index) {
      // Already in the stack below us — pop up to it instead of stacking.
      navigation.pop(state.index - targetIndex);
      return;
    }

    // Explicit per-route calls keep the native-stack navigate overloads happy.
    switch (route) {
      case 'OwnerPortalHome':
        navigation.navigate('OwnerPortalHome');
        break;
      case 'OwnerPortalReviewInbox':
        navigation.navigate('OwnerPortalReviewInbox');
        break;
      case 'OwnerPortalPromotions':
        navigation.navigate('OwnerPortalPromotions');
        break;
      case 'OwnerPortalProfileTools':
        navigation.navigate('OwnerPortalProfileTools');
        break;
    }
  };

  return (
    <View style={styles.switcherRow} accessibilityRole="tablist">
      {tools.map((tool) => {
        const isActive = tool.route === activeRoute;
        const iconColor = isActive ? colors.primary : colors.textMuted;

        return (
          <HapticPressable
            key={tool.route}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={isActive ? `${tool.label}, current tool` : `Open ${tool.label}`}
            onPress={() => handleSelect(tool.route)}
            hapticType="selection"
            style={[styles.toolChip, isActive && styles.toolChipActive]}
          >
            <AppUiIcon name={tool.iconName} size={16} color={iconColor} />
            <Text
              numberOfLines={1}
              style={[styles.toolLabel, isActive && styles.toolLabelActive]}
            >
              {tool.label}
            </Text>
          </HapticPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  switcherRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  toolChip: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: spacing.sm,
  },
  toolChipActive: {
    borderColor: 'rgba(0, 245, 140, 0.35)',
    backgroundColor: 'rgba(0, 245, 140, 0.1)',
  },
  toolLabel: {
    ...textStyles.caption,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  toolLabelActive: {
    color: colors.primary,
  },
});