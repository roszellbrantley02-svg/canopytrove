import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../theme/tokens';

/**
 * Slow-drifting ambient orbs for the ScreenShell background.
 *
 * Two large translucent circles (green + gold) gently float up and down on
 * offset loops (~20s each) with a subtle opacity "breathe" that makes them
 * feel alive without demanding attention. Reanimated runs these entirely on
 * the UI thread — zero JS frames, no jank even during scroll.
 *
 * On web, falls back to static positions (same as before) since mobile
 * browsers handle long-running worklet loops less predictably.
 */

type OrbConfig = {
  /** Base translateY offset in dp. */
  top: number;
  right?: number;
  left?: number;
  size: number;
  color: string;
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
  /** Loop duration in ms. */
  durationMs: number;
  /** How far the orb drifts up (negative translateY). */
  driftUp: number;
  /** Peak opacity during breathe cycle. */
  peakOpacity: number;
};

const ORBS: OrbConfig[] = [
  {
    top: -80,
    right: -40,
    size: 240,
    color: 'rgba(0, 245, 140, 0.08)',
    shadowColor: colors.primary,
    shadowOpacity: 0.24,
    shadowRadius: 48,
    elevation: 18,
    durationMs: 22_000,
    driftUp: -18,
    peakOpacity: 1.0,
  },
  {
    top: 140,
    left: -70,
    size: 180,
    color: 'rgba(245, 200, 106, 0.08)',
    shadowColor: colors.gold,
    shadowOpacity: 0.22,
    shadowRadius: 40,
    elevation: 14,
    durationMs: 28_000,
    driftUp: -14,
    peakOpacity: 0.92,
  },
];

function DriftingOrb({ config }: { config: OrbConfig }) {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(config.peakOpacity * 0.85);

  React.useEffect(() => {
    if (Platform.OS === 'web') return;

    // Slow vertical drift — up then back down, looping forever.
    translateY.set(
      withRepeat(
        withSequence(
          withTiming(config.driftUp, {
            duration: config.durationMs / 2,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(0, {
            duration: config.durationMs / 2,
            easing: Easing.inOut(Easing.sin),
          }),
        ),
        -1,
        true,
      ),
    );

    // Subtle opacity breathe — slightly offset from the drift so they feel
    // organic rather than mechanical.
    opacity.set(
      withRepeat(
        withSequence(
          withTiming(config.peakOpacity, {
            duration: (config.durationMs * 0.7) / 2,
            easing: Easing.inOut(Easing.quad),
          }),
          withTiming(config.peakOpacity * 0.78, {
            duration: (config.durationMs * 0.7) / 2,
            easing: Easing.inOut(Easing.quad),
          }),
        ),
        -1,
        true,
      ),
    );
  }, [config, opacity, translateY]);

  const isWeb = Platform.OS === 'web';

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.orb,
        {
          top: config.top,
          right: config.right ?? undefined,
          left: config.left ?? undefined,
          width: config.size,
          height: config.size,
          backgroundColor: config.color,
          shadowColor: config.shadowColor,
          shadowOpacity: config.shadowOpacity,
          shadowRadius: config.shadowRadius,
          elevation: config.elevation,
        },
        !isWeb && {
          transform: [{ translateY }],
          opacity,
        },
      ]}
    />
  );
}

export function AmbientOrbs() {
  return (
    <>
      {ORBS.map((config, i) => (
        <DriftingOrb key={i} config={config} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
});