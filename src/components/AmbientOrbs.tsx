import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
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
 * feel alive without demanding attention.
 *
 * Native: Reanimated worklets (withRepeat/withTiming) run on the UI thread —
 *   zero JS frames per tick, no jank during scroll.
 * Web:    Reanimated 4 CSS animations compile to pure CSS @keyframes injected
 *         into a <style> tag — GPU-composited transform+opacity, no babel
 *         worklet plugin needed, no JS frames at all.
 */

const isWeb = Platform.OS === 'web';

type OrbConfig = {
  top: number;
  right?: number;
  left?: number;
  size: number;
  color: string;
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
  /** Full drift cycle duration in ms. */
  durationMs: number;
  /** How far the orb drifts up (negative px). */
  driftUp: number;
  baseOpacity: number;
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
    baseOpacity: 1.0,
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
    baseOpacity: 0.92,
  },
];

// ---------------------------------------------------------------------------
// Native: Reanimated worklet loop
// ---------------------------------------------------------------------------

function NativeDriftingOrb({ config }: { config: OrbConfig }) {
  const translateY = useSharedValue(0);
  const breathe = useSharedValue(config.baseOpacity * 0.85);

  React.useEffect(() => {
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
      ),
    );

    breathe.set(
      withRepeat(
        withSequence(
          withTiming(config.baseOpacity, {
            duration: Math.round(config.durationMs * 0.35),
            easing: Easing.inOut(Easing.quad),
          }),
          withTiming(config.baseOpacity * 0.72, {
            duration: Math.round(config.durationMs * 0.35),
            easing: Easing.inOut(Easing.quad),
          }),
        ),
        -1,
      ),
    );
  }, [breathe, config, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: breathe.value,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.orb, orbBaseStyle(config), animatedStyle]}
    />
  );
}

// ---------------------------------------------------------------------------
// Web: CSS animation via inline <style> + keyframes
// ---------------------------------------------------------------------------

/** Inject a single @keyframes rule per orb into the document head (once). */
function useWebKeyframes(config: OrbConfig, index: number) {
  const name = `ct-orb-drift-${index}`;

  React.useEffect(() => {
    if (!isWeb || typeof document === 'undefined') return;

    const id = `${name}-kf`;
    if (document.getElementById(id)) return;

    const style = document.createElement('style');
    style.id = id;
    // Combine drift + breathe into one keyframe so they share a timeline.
    // Drift: 0% → 50% up, 50% → 100% back. Breathe: independent sine-ish.
    style.textContent = `
      @keyframes ${name} {
        0%   { transform: translateY(0); opacity: ${config.baseOpacity * 0.85}; }
        25%  { transform: translateY(${config.driftUp}px); opacity: ${config.baseOpacity}; }
        50%  { transform: translateY(0); opacity: ${config.baseOpacity * 0.72}; }
        75%  { transform: translateY(${config.driftUp * 0.6}px); opacity: ${config.baseOpacity * 0.9}; }
        100% { transform: translateY(0); opacity: ${config.baseOpacity * 0.85}; }
      }
    `;
    document.head.appendChild(style);
  }, [config, name]);

  return name;
}

function WebDriftingOrb({ config, index }: { config: OrbConfig; index: number }) {
  const animName = useWebKeyframes(config, index);

  // react-native-web applies `animation`/`willChange` straight through to the
  // DOM; RN's ViewStyle types don't declare them yet, hence the cast.
  const webAnimStyle = {
    animation: `${animName} ${config.durationMs}ms ease-in-out infinite`,
    willChange: 'transform, opacity',
  } as unknown as React.ComponentProps<typeof View>['style'];

  return (
    <View pointerEvents="none" style={[styles.orb, orbBaseStyle(config), webAnimStyle]} />
  );
}

// ---------------------------------------------------------------------------
// Shared base style + export
// ---------------------------------------------------------------------------

function orbBaseStyle(config: OrbConfig) {
  return {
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
  } as const;
}

export function AmbientOrbs() {
  return (
    <>
      {ORBS.map((config, i) =>
        isWeb ? (
          <WebDriftingOrb key={i} config={config} index={i} />
        ) : (
          <NativeDriftingOrb key={i} config={config} />
        ),
      )}
    </>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
});