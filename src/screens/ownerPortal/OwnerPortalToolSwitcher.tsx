import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { IconPuck } from '../../components/IconPuck';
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

/** Every route this switcher can drive — used to collapse the stack on tap. */
const TOOL_ROUTE_NAMES = new Set<string>([
  'OwnerPortalHome',
  'OwnerPortalReviewInbox',
  'OwnerPortalPromotions',
  'OwnerPortalProfileTools',
]);

/** Per-tool accent colors so each tab reads as its own destination at a glance. */
const TOOL_TONES: Record<ToolRoute, string> = {
  OwnerPortalHome: colors.primary,
  OwnerPortalReviewInbox: colors.cyan,
  OwnerPortalPromotions: colors.gold,
  OwnerPortalProfileTools: colors.purple,
};

/**
 * Persistent tool navigation for the core owner workspace screens.
 *
 * The four daily-use tools (dashboard, reviews, offers/updates, storefront
 * studio) used to be reachable only from the home dashboard — every other
 * screen was a dead-end leaf whose only exit was the back button. This strip
 * gives owners a one-tap jump between tools without ping-ponging home.
 *
 * Tap behavior: the whole run of tool screens at the top of the stack is
 * popped and the new tool pushed fresh, so there is always exactly one tool
 * screen in the history. Back from any tool lands on whatever opened the
 * portal (usually the Profile tab) instead of walking back through every
 * tab hop.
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

    // Collapse every owner-tool screen stacked on top of the entry point,
    // then push the new tool. Back always returns to Profile.
    const routes = navigation.getState().routes;
    let toolDepth = 0;
    for (let i = routes.length - 1; i >= 0 && TOOL_ROUTE_NAMES.has(routes[i].name); i -= 1) {
      toolDepth += 1;
    }
    if (toolDepth > 0) {
      navigation.pop(toolDepth);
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
        const tone = TOOL_TONES[tool.route];

        return (
          <HapticPressable
            key={tool.route}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={isActive ? `${tool.label}, current tool` : `Open ${tool.label}`}
            onPress={() => handleSelect(tool.route)}
            hapticType="selection"
            style={[
              styles.toolChip,
              isActive && { backgroundColor: `${tone}14`, borderColor: `${tone}4D` },
            ]}
          >
            {/* Top shine — same glass highlight language as the quick-action tiles. */}
            <View
              pointerEvents="none"
              style={[styles.topShine, isActive && { backgroundColor: `${tone}1F` }]}
            />
            <IconPuck
              iconName={tool.iconName}
              tone={isActive ? tone : undefined}
              iconColor={isActive ? tone : colors.textMuted}
              size={38}
              iconSize={19}
              glow={isActive}
            />
            <Text numberOfLines={1} style={[styles.toolLabel, isActive && { color: tone }]}>
              {tool.label}
            </Text>
            {/* Active indicator bar */}
            <View
              pointerEvents="none"
              style={[
                styles.indicator,
                isActive && {
                  backgroundColor: tone,
                  shadowColor: tone,
                  shadowOpacity: 0.6,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 2 },
                },
              ]}
            />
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
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
    overflow: 'hidden',
  },
  topShine: {
    position: 'absolute',
    top: -34,
    left: -8,
    right: -8,
    height: 60,
    borderBottomLeftRadius: 70,
    borderBottomRightRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  indicator: {
    width: 18,
    height: 3,
    borderRadius: radii.pill,
    backgroundColor: 'transparent',
  },
  toolLabel: {
    ...textStyles.caption,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});