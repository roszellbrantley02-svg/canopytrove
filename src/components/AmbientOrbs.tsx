import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import type { DimensionValue } from 'react-native';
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
 * Ambient background layer for ScreenShell: drifting orbs + twinkling stars.
 *
 * Orbs — two large translucent circles (green + gold) that float up and down
 * on offset loops (~20s each) with a subtle opacity breathe.
 * Stars — a seeded galaxy field of tiny white/green/gold dots, each twinkling
 * on its own duration/delay so the sky shimmers instead of blinking in sync.
 *
 * Native: Reanimated worklets (withRepeat/withTiming) run on the UI thread —
 *   zero JS frames per tick, no jank during scroll.
 * Web:    CSS @keyframes injected once into <style> tags; each star gets an
 *         inline `animation` with a negative delay so they start mid-cycle.
 *         GPU-composited opacity loops, no babel worklet plugin needed.
 */

const isWeb = Platform.OS === 'web';

// ---------------------------------------------------------------------------
// Seeded starfield generation (stable positions across renders/reloads)
// ---------------------------------------------------------------------------

/** Deterministic PRNG so the sky looks identical every mount. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type StarConfig = {
  top: DimensionValue;
  left: DimensionValue;
  size: number;
  color: string;
  /** True for the brighter subset that animates — faint dust stays static. */
  twinkles: boolean;
  /** Twinkle cycle duration in ms (twinklers only). */
  durationMs: number;
  /** Opacity at the bright peak of the twinkle. */
  peakOpacity: number;
  /** Dimmest point — never fully zero so stars feel permanent, not flashing. */
  lowOpacity: number;
  /** True for the handful of "bright" stars that get a soft glow halo. */
  glow: boolean;
};

/** Mostly warm white, sprinkled with green + gold tints for depth. */
function starColor(rand: () => number): string {
  const roll = rand();
  if (roll < 0.72) return 'rgba(255,251,247,1)'; // warm white
  if (roll < 0.86) return 'rgba(143,255,209,1)'; // canopy green
  if (roll < 0.95) return 'rgba(245,200,106,1)'; // gold
  return 'rgba(184,246,255,1)'; // icy cyan
}

/**
 * Dense night-sky field. Performance guard: only the brighter ~45% animate —
 * faint dust renders as a plain static View on every platform (no worklet,
 * no compositor layer), which keeps ~180 stars cheap even on older devices.
 */
const STAR_COUNT = 180;

function buildStarfield(): StarConfig[] {
  const rand = mulberry32(0xc47e5);
  const stars: StarConfig[] = [];
  for (let i = 0; i < STAR_COUNT; i += 1) {
    // Deep hierarchy — a real night sky is overwhelmingly faint dust with a
    // scattering of brights and only a handful of hero stars.
    const sizeRoll = rand();
    const size = sizeRoll < 0.68 ? 1 : sizeRoll < 0.88 ? 1.5 : sizeRoll < 0.97 ? 2 : 3;
    // Brighter stars twinkle more often — but even faint 1px dust occasionally
    // shimmers, which reads as atmosphere rather than blinking.
    const twinkles = size >= 2 ? rand() < 0.85 : size === 1.5 ? rand() < 0.45 : rand() < 0.16;
    const bright = size >= 2 && rand() < 0.7;
    stars.push({
      top: `${Math.round(rand() * 96 + 1)}%`,
      left: `${Math.round(rand() * 96 + 1)}%`,
      size,
      color: starColor(rand),
      twinkles,
      durationMs: Math.round(2600 + rand() * 4800), // 2.6s – 7.4s
      peakOpacity: bright ? 0.55 + rand() * 0.35 : 0.3 + rand() * 0.3,
      lowOpacity: twinkles ? 0.06 + rand() * 0.12 : 0.1 + rand() * 0.28,
      glow: bright && size >= 2,
    });
  }
  return stars;
}

const STARS = buildStarfield();

// ---------------------------------------------------------------------------
// Drifting orbs (config shared by native worklet + web CSS paths)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Native paths — Reanimated worklet loops (UI thread)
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
    <Animated.View pointerEvents="none" style={[styles.orb, orbBaseStyle(config), animatedStyle]} />
  );
}

function NativeTwinkleStar({ config }: { config: StarConfig }) {
  const twinkle = useSharedValue(config.lowOpacity);

  React.useEffect(() => {
    // Reverse-repeat ping-pong between dim and peak — smooth sine-ish shimmer.
    twinkle.set(
      withRepeat(
        withSequence(
          withTiming(config.peakOpacity, {
            duration: config.durationMs / 2,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(config.lowOpacity, {
            duration: config.durationMs / 2,
            easing: Easing.inOut(Easing.sin),
          }),
        ),
        -1,
      ),
    );
  }, [config, twinkle]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: twinkle.value }));

  // Faint dust never animates — plain View, zero worklets.
  if (!config.twinkles) {
    return <View pointerEvents="none" style={[styles.star, starBaseStyle(config)]} />;
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.star, starBaseStyle(config), animatedStyle]}
    />
  );
}

// ---------------------------------------------------------------------------
// Web paths — CSS keyframes injected once into document head
// ---------------------------------------------------------------------------

/** Inject the shared twinkle keyframe variants + orb drift rules (once). */
function useWebAmbientKeyframes() {
  React.useEffect(() => {
    if (!isWeb || typeof document === 'undefined') return;

    const id = 'ct-ambient-kf';
    if (document.getElementById(id)) return;

    // Two twinkle variants with different curves so no two stars look alike.
    const rules: string[] = [
      `@keyframes ct-star-tw-a { 0% { opacity: var(--lo); } 50% { opacity: var(--hi); } 100% { opacity: var(--lo); } }`,
      `@keyframes ct-star-tw-b { 0% { opacity: var(--lo); } 38% { opacity: var(--hi); } 62% { opacity: calc(var(--hi) * 0.55); } 100% { opacity: var(--lo); } }`,
    ];

    ORBS.forEach((orb, i) => {
      const up = orb.driftUp;
      rules.push(`
        @keyframes ct-orb-drift-${i} {
          0%   { transform: translateY(0); opacity: ${orb.baseOpacity * 0.85}; }
          25%  { transform: translateY(${up}px); opacity: ${orb.baseOpacity}; }
          50%  { transform: translateY(0); opacity: ${orb.baseOpacity * 0.72}; }
          75%  { transform: translateY(${up * 0.6}px); opacity: ${orb.baseOpacity * 0.9}; }
          100% { transform: translateY(0); opacity: ${orb.baseOpacity * 0.85}; }
        }
      `);
    });

    const style = document.createElement('style');
    style.id = id;
    style.textContent = rules.join('\n');
    document.head.appendChild(style);
  }, []);
}

function WebDriftingOrb({ config, index }: { config: OrbConfig; index: number }) {
  // react-native-web passes `animation`/`willChange` straight to the DOM;
  // RN's ViewStyle types don't declare them yet, hence the cast.
  const webAnimStyle = {
    animation: `ct-orb-drift-${index} ${config.durationMs}ms ease-in-out infinite`,
    willChange: 'transform, opacity',
  } as unknown as React.ComponentProps<typeof View>['style'];

  return <View pointerEvents="none" style={[styles.orb, orbBaseStyle(config), webAnimStyle]} />;
}

function WebTwinkleStar({ config, index }: { config: StarConfig; index: number }) {
  // Faint dust is a plain static dot — no compositor layer at all.
  if (!config.twinkles) {
    return <View pointerEvents="none" style={[styles.star, starBaseStyle(config)]} />;
  }

  const variant = index % 2 === 0 ? 'ct-star-tw-a' : 'ct-star-tw-b';
  // Negative delay starts each star mid-cycle so the sky is already shimmering
  // on first paint instead of blinking in unison.
  const webAnimStyle = {
    animation: `${variant} ${config.durationMs}ms ease-in-out infinite`,
    animationDelay: `-${Math.round((index * 733) % config.durationMs)}ms`,
    '--lo': config.lowOpacity,
    '--hi': config.peakOpacity,
  } as unknown as React.ComponentProps<typeof View>['style'];

  return <View pointerEvents="none" style={[styles.star, starBaseStyle(config), webAnimStyle]} />;
}

// ---------------------------------------------------------------------------
// Shared base styles + export
// ---------------------------------------------------------------------------

function starBaseStyle(config: StarConfig) {
  const glowTint = config.glow ? config.color : undefined;
  return {
    top: config.top,
    left: config.left,
    width: config.size,
    height: config.size,
    backgroundColor: config.color,
    // Static dust sits at a fixed mid opacity; twinklers start between their
    // low and peak so they blend into the shimmer from frame one.
    opacity: config.twinkles
      ? config.lowOpacity + (config.peakOpacity - config.lowOpacity) * 0.5
      : config.lowOpacity,
    ...(glowTint
      ? { shadowColor: glowTint, shadowOpacity: 0.8, shadowRadius: config.size * 2.5 }
      : null),
  };
}

export function AmbientOrbs() {
  useWebAmbientKeyframes();

  return (
    <>
      {ORBS.map((config, i) =>
        isWeb ? (
          <WebDriftingOrb key={`orb-${i}`} config={config} index={i} />
        ) : (
          <NativeDriftingOrb key={`orb-${i}`} config={config} />
        ),
      )}
      {STARS.map((config, i) =>
        isWeb ? (
          <WebTwinkleStar key={`star-${i}`} config={config} index={i} />
        ) : (
          <NativeTwinkleStar key={`star-${i}`} config={config} />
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
  star: {
    position: 'absolute',
    borderRadius: 999,
  },
});
