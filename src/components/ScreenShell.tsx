import type { PropsWithChildren } from 'react';
import React from 'react';
import { CommonActions, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { DimensionValue } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { brand } from '../config/brand';
import { BrandMarkIcon } from '../icons/BrandMarkIcon';
import { AppUiIcon } from '../icons/AppUiIcon';
import { AmbientOrbs } from './AmbientOrbs';
import { HapticPressable } from './HapticPressable';
import { MotionInView } from './MotionInView';
import { buildWebBackResetState, getWebBackLabel } from './screenShellNavigation';
import { colors, fontFamilies, motion, radii, spacing, textStyles } from '../theme/tokens';
import { useAdaptiveMotion } from '../hooks/useAdaptiveMotion';

/** Fixed star positions for the deep-space ambient layer. */
const STARS: Array<{ top: DimensionValue; left: DimensionValue; size: number; color: string }> = [
  { top: '6%', left: '20%', size: 1.5, color: 'rgba(255,251,247,0.45)' },
  { top: '4%', left: '65%', size: 1.5, color: 'rgba(255,251,247,0.3)' },
  { top: '12%', left: '82%', size: 2, color: 'rgba(143,255,209,0.45)' },
  { top: '14%', left: '38%', size: 1.5, color: 'rgba(255,251,247,0.25)' },
  { top: '24%', left: '6%', size: 1.5, color: 'rgba(245,200,106,0.4)' },
  { top: '32%', left: '90%', size: 2, color: 'rgba(255,251,247,0.25)' },
  { top: '42%', left: '28%', size: 1.5, color: 'rgba(255,251,247,0.18)' },
  { top: '56%', left: '58%', size: 1.5, color: 'rgba(143,255,209,0.24)' },
  { top: '68%', left: '13%', size: 1.5, color: 'rgba(255,251,247,0.16)' },
  { top: '74%', left: '78%', size: 2, color: 'rgba(245,200,106,0.25)' },
];

type ScreenShellProps = PropsWithChildren<{
  eyebrow: string;
  title: string;
  subtitle?: string;
  headerPill?: string;
  onBrandIconPress?: () => void;
  onHeaderPillPress?: () => void;
  showTopBar?: boolean;
  showHero?: boolean;
  resetScrollOnFocus?: boolean;
}>;

const TAB_ROUTE_NAMES = new Set([
  'Nearby',
  'Browse',
  'HotDeals',
  'Verify',
  'TravelEvents',
  'Profile',
]);
const MANUAL_BACK_ROUTES = new Set(['Leaderboard']);
export function ScreenShell({
  eyebrow,
  title,
  subtitle,
  headerPill = 'NY',
  onBrandIconPress,
  onHeaderPillPress,
  showTopBar = true,
  showHero = true,
  resetScrollOnFocus = false,
  children,
}: ScreenShellProps) {
  const navigation = useNavigation();
  const route = useRoute();
  const scrollRef = React.useRef<ScrollView | null>(null);
  const shellProgress = React.useRef(new Animated.Value(0)).current;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const adaptiveMotion = useAdaptiveMotion();
  const isAndroid = Platform.OS === 'android';
  const compactHeader = width < 412;
  const compactHero = width < 390 || height < 780;
  const contentContainerStyle = React.useMemo(
    () => [
      styles.content,
      compactHero && styles.contentCompact,
      {
        paddingBottom: (compactHero ? 128 : 144) + insets.bottom,
      },
    ],
    [compactHero, insets.bottom],
  );

  useFocusEffect(
    React.useCallback(() => {
      if (!resetScrollOnFocus) {
        return undefined;
      }

      const timeoutId = setTimeout(() => {
        scrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
      }, 0);

      return () => {
        clearTimeout(timeoutId);
      };
    }, [resetScrollOnFocus]),
  );

  const isWeb = Platform.OS === 'web';
  const routeName = typeof route.name === 'string' ? route.name : '';
  // Back pill renders on every platform. iOS natively supports an edge-swipe
  // back gesture, but it fails silently when the stack has been replaced
  // (e.g. auth flows routed in via navigation.replace). A visible affordance
  // keeps every non-tab screen reversible for App Store review.
  const shouldShowAutoBackButton =
    showTopBar &&
    Boolean(routeName) &&
    !TAB_ROUTE_NAMES.has(routeName) &&
    !MANUAL_BACK_ROUTES.has(routeName);
  const webBackLabel = React.useMemo(() => getWebBackLabel(routeName), [routeName]);

  const handleAutoBackPress = React.useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    navigation.dispatch(CommonActions.reset(buildWebBackResetState(routeName)));
  }, [navigation, routeName]);

  React.useEffect(() => {
    if (isWeb) {
      // Skip JS-driven ambient animation on web — avoids jank on mobile browsers.
      shellProgress.setValue(1);
      return;
    }
    shellProgress.setValue(0);
    const animation = Animated.timing(shellProgress, {
      toValue: 1,
      duration: adaptiveMotion.duration(motion.ambient),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start();

    return () => {
      animation.stop();
    };
  }, [adaptiveMotion, isWeb, shellProgress]);

  return (
    <LinearGradient
      colors={[colors.backgroundDeep, colors.background, colors.backgroundAlt]}
      style={styles.gradient}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ambientWrap,
          isWeb
            ? undefined
            : {
                opacity: shellProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.72, 1],
                }),
                transform: [
                  {
                    translateY: shellProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [18, 0],
                    }),
                  },
                ],
              },
        ]}
      >
        {/* Starfield — deep space texture */}
        {STARS.map((star, i) => (
          <View
            key={i}
            style={[
              styles.star,
              { top: star.top, left: star.left, width: star.size, height: star.size, backgroundColor: star.color },
            ]}
          />
        ))}
        {isAndroid ? <View style={[styles.ambientHalo, styles.ambientHaloPrimary]} /> : null}
        {isAndroid ? <View style={[styles.ambientHalo, styles.ambientHaloWarm]} /> : null}
        {/* Slow-drifting ambient orbs — Reanimated UI-thread loops */}
        <AmbientOrbs />
        <LinearGradient
          colors={['rgba(143, 255, 209, 0.10)', 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.9 }}
          style={styles.ambientBeam}
        />
      </Animated.View>
      <SafeAreaView
        edges={isWeb ? ['left', 'right', 'bottom'] : undefined}
        style={[styles.safeArea, isWeb && styles.webSafeArea]}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[contentContainerStyle, isWeb && styles.webScrollContent]}
          showsVerticalScrollIndicator={false}
        >
          {showTopBar ? (
            <MotionInView delay={20} distance={10} duration={motion.quick}>
              <View>
                {shouldShowAutoBackButton ? (
                  <HapticPressable
                    hapticType="selection"
                    onPress={handleAutoBackPress}
                    style={({ pressed }) => [
                      styles.backButton,
                      pressed && styles.backButtonPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    accessibilityHint="Returns to the previous screen or the closest safe destination."
                  >
                    <View style={styles.backButtonIconWrap}>
                      <AppUiIcon name="arrow-back" size={14} color={colors.text} />
                    </View>
                    <Text style={styles.backButtonText}>{webBackLabel}</Text>
                  </HapticPressable>
                ) : null}

                <View style={[styles.topBar, compactHeader && styles.topBarCompact]}>
                  {/* Top sheen hairline */}
                  <View pointerEvents="none" style={styles.topBarSheen} />
                  <View style={[styles.brandRow, compactHeader && styles.brandRowCompact]}>
                    {onBrandIconPress ? (
                      <HapticPressable
                        hapticType="selection"
                        onPress={onBrandIconPress}
                        style={({ pressed }) => [
                          styles.brandIcon,
                          compactHeader && styles.brandIconCompact,
                          pressed && styles.brandIconPressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Canopy Trove home"
                        accessibilityHint="Returns to the home screen."
                      >
                        <View pointerEvents="none" style={styles.brandHalo} />
                        <BrandMarkIcon size={compactHeader ? 40 : 52} />
                      </HapticPressable>
                    ) : (
                      <View style={[styles.brandIcon, compactHeader && styles.brandIconCompact]}>
                        <View pointerEvents="none" style={styles.brandHalo} />
                        <BrandMarkIcon size={compactHeader ? 40 : 52} />
                      </View>
                    )}
                    <View style={styles.brandTextWrap}>
                      <Text style={[styles.brandTitle, compactHeader && styles.brandTitleCompact]}>
                        {brand.productDisplayName}
                      </Text>
                      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.brandSubtitle}>
                        {brand.productTagline}
                      </Text>
                    </View>
                  </View>

                  {onHeaderPillPress ? (
                    <HapticPressable
                      hapticType="selection"
                      onPress={onHeaderPillPress}
                      style={({ pressed }) => [
                        styles.headerPill,
                        compactHeader && styles.headerPillCompact,
                        pressed && styles.headerPillPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Change location"
                      accessibilityHint={`Current location is ${headerPill}. Press to change.`}
                    >
                      <AppUiIcon name="location-outline" size={16} color={colors.goldSoft} />
                      <Text style={styles.headerPillText}>{headerPill}</Text>
                      <AppUiIcon name="chevron-down" size={12} color={colors.textSoft} />
                    </HapticPressable>
                  ) : (
                    <View style={[styles.headerPill, compactHeader && styles.headerPillCompact]}>
                      <AppUiIcon name="location-outline" size={16} color={colors.goldSoft} />
                      <Text style={styles.headerPillText}>{headerPill}</Text>
                    </View>
                  )}
                </View>
              </View>
            </MotionInView>
          ) : null}

          {/* Page header: the full hero card when showHero, otherwise a slim
              title block so screens with showHero={false} (e.g. Trophy Case)
              still announce themselves instead of dropping straight into the
              back pill + sections. */}
          {showHero ? (
            <MotionInView
              delay={motion.sectionStagger}
              distance={motion.revealDistance}
              duration={motion.standard}
            >
              <LinearGradient
                colors={['rgba(19, 34, 27, 0.85)', 'rgba(12, 20, 16, 0.65)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.hero, compactHero && styles.heroCompact]}
              >
                <View pointerEvents="none" style={styles.heroTone} />
                {/* Green bloom inside hero */}
                <View pointerEvents="none" style={styles.heroBloom} />
                {/* Top sheen hairline */}
                <View pointerEvents="none" style={styles.heroSheen} />
                <View style={styles.heroAccentRow}>
                  <Text style={styles.eyebrow}>{eyebrow}</Text>
                  <View style={styles.heroAccentLine} />
                </View>
                <Text
                  style={[styles.title, compactHero && styles.titleCompact]}
                  accessibilityRole="header"
                >
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={[styles.subtitle, compactHero && styles.subtitleCompact]}>
                    {subtitle}
                  </Text>
                ) : null}
              </LinearGradient>
            </MotionInView>
          ) : (
            <MotionInView delay={motion.quick} distance={10} duration={motion.standard}>
              <View style={styles.slimHeader}>
                <View style={styles.heroAccentRow}>
                  <Text style={styles.eyebrow}>{eyebrow}</Text>
                  <View style={styles.heroAccentLine} />
                </View>
                <Text style={styles.slimTitle} accessibilityRole="header">
                  {title}
                </Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
            </MotionInView>
          )}
          {children}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  ambientWrap: {
    ...StyleSheet.absoluteFillObject,
  },
  ambientOrb: {
    position: 'absolute',
    borderRadius: 999,
  },
  ambientHalo: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1,
  },
  ambientHaloPrimary: {
    top: -100,
    right: -58,
    width: 284,
    height: 284,
    backgroundColor: 'rgba(0, 245, 140, 0.06)',
    borderColor: 'rgba(0, 245, 140, 0.10)',
  },
  ambientHaloWarm: {
    top: 124,
    left: -86,
    width: 212,
    height: 212,
    backgroundColor: 'rgba(245, 200, 106, 0.06)',
    borderColor: 'rgba(245, 200, 106, 0.10)',
  },
  ambientOrbPrimary: {
    top: -80,
    right: -40,
    width: 240,
    height: 240,
    backgroundColor: 'rgba(0, 245, 140, 0.08)',
    shadowColor: colors.primary,
    shadowOpacity: 0.24,
    shadowRadius: 48,
    shadowOffset: { width: 0, height: 16 },
    elevation: 18,
  },
  ambientOrbWarm: {
    top: 140,
    left: -70,
    width: 180,
    height: 180,
    backgroundColor: 'rgba(245, 200, 106, 0.08)',
    shadowColor: colors.gold,
    shadowOpacity: 0.22,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  ambientBeam: {
    position: 'absolute',
    top: 72,
    left: spacing.lg,
    right: spacing.lg,
    height: 220,
    borderRadius: 40,
    opacity: 0.38,
  },
  safeArea: {
    flex: 1,
  },
  webSafeArea: {
    alignItems: 'center',
  },
  webScrollContent: {
    maxWidth: 480,
    width: '100%',
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 144,
    gap: spacing.lg,
  },
  contentCompact: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: 128,
  },
  /* Starfield dots */
  star: {
    position: 'absolute',
    borderRadius: 999,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    position: 'relative',
    paddingHorizontal: spacing.xs + 4,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  topBarSheen: {
    position: 'absolute',
    top: 0,
    left: '8%',
    right: '8%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  backButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
    marginLeft: -4,
    minHeight: 44,
    paddingVertical: 6,
    paddingLeft: 4,
    paddingRight: 12,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(143, 255, 209, 0.12)',
    backgroundColor: 'rgba(8, 15, 21, 0.62)',
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  backButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  backButtonIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(143, 255, 209, 0.10)',
  },
  backButtonText: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: 13,
    letterSpacing: 0.15,
  },
  topBarCompact: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm + 4,
  },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    flex: 1,
    minWidth: 0,
  },
  brandRowCompact: {
    marginBottom: spacing.sm + 2,
  },
  brandIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandIconCompact: {
    width: 60,
    height: 60,
    borderRadius: 20,
  },
  /* Glowing halo ring around the brand mark */
  brandHalo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 245, 140, 0.45)',
    backgroundColor: 'rgba(0, 245, 140, 0.06)',
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  brandTextWrap: {
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  brandIconPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  brandTitle: {
    ...textStyles.section,
    color: colors.text,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.2,
    textShadowColor: 'rgba(255, 251, 247, 0.18)',
    textShadowRadius: 24,
    textShadowOffset: { width: 0, height: 0 },
  },
  brandTitleCompact: {
    fontSize: 18,
    lineHeight: 23,
  },
  brandSubtitle: {
    ...textStyles.caption,
    color: colors.textSoft,
    fontSize: 10.5,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  headerPill: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  headerPillCompact: {
    alignSelf: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: spacing.sm + 4,
  },
  headerPillText: {
    ...textStyles.caption,
    color: colors.goldSoft,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  headerPillPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.97 }],
  },
  hero: {
    gap: spacing.sm,
    position: 'relative',
    minHeight: 130,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.lg + 4,
    paddingVertical: spacing.xl + 2,
    borderRadius: radii.xl - 6,
    borderWidth: 1,
    borderColor: 'rgba(143, 255, 209, 0.13)',
    shadowColor: colors.shadow,
    shadowOpacity: 0.38,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 12,
    overflow: 'hidden',
  },
  heroCompact: {
    paddingHorizontal: spacing.lg + 2,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  heroAccentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroTone: {
    position: 'absolute',
    top: -70,
    right: -50,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(0, 245, 140, 0.10)',
  },
  /* Green radial bloom inside hero */
  heroBloom: {
    position: 'absolute',
    top: -40,
    right: -30,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(232, 160, 0, 0.06)',
  },
  /* Top sheen hairline on hero */
  heroSheen: {
    position: 'absolute',
    top: 0,
    left: '8%',
    right: '8%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  heroAccentLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  eyebrow: {
    ...textStyles.labelCaps,
    color: colors.textSoft,
    letterSpacing: 2.5,
    fontSize: 10.5,
  },
  title: {
    ...textStyles.display,
    color: colors.text,
    fontSize: 30,
    lineHeight: 36,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowRadius: 30,
    textShadowOffset: { width: 0, height: 2 },
  },
  titleCompact: {
    fontSize: 26,
    lineHeight: 32,
  },
  subtitle: {
    ...textStyles.body,
    color: '#A8B5AC',
    lineHeight: 23,
    maxWidth: 560,
  },
  subtitleCompact: {
    lineHeight: 22,
    fontSize: 14.5,
  },
  /* Slim page header for showHero={false} screens */
  slimHeader: {
    gap: spacing.xs + 2,
  },
  slimTitle: {
    ...textStyles.display,
    color: colors.text,
    fontSize: 24,
    lineHeight: 30,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowRadius: 30,
    textShadowOffset: { width: 0, height: 2 },
  },
});
