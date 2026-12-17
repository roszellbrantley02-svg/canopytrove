import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Stop } from 'react-native-svg';
import { BadgeArtIcon } from '../icons/BadgeArtIcon';
import { AppUiIcon } from '../icons/AppUiIcon';
import { colors } from '../theme/tokens';

/**
 * Premium trophy-case medallion.
 *
 * Replaces the old flat "Ionicon on a color square" badge plate with a real
 * SVG coin: a metallic tier ring (bronze/silver/gold/platinum/diamond),
 * machined edge hairlines, engraved tick marks, an inset dark face, and the
 * badge's own glyph centered on top. A soft colored glow sits behind earned
 * badges; locked ones get a desaturated steel ring + lock pip.
 *
 * The gradient id is per-tier (not per-instance) because every medallion of
 * the same tier defines an identical gradient — duplicate ids resolve to the
 * first definition, which is visually indistinguishable.
 */

export type BadgeMedallionTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

type MetalPalette = readonly [light: string, mid: string, dark: string];

const TIER_METALS: Record<BadgeMedallionTier, MetalPalette> = {
  bronze: ['#E9A868', '#B87333', '#6B4019'],
  silver: ['#F3F7FB', '#BCC7D2', '#6F7B88'],
  gold: ['#FFEDA8', '#E8A000', '#8C5D00'],
  platinum: ['#FFFFFF', '#CFDDE8', '#7C92A4'],
  diamond: ['#E3F6FF', '#7FCBFF', '#2E7FB8'],
};

const LOCKED_METAL: MetalPalette = ['#6C757E', '#474F57', '#2A3036'];

/** Eight engraved ticks around the inner face — subtle machining detail. */
const TICK_ANGLES_DEG = [0, 45, 90, 135, 180, 225, 270, 315];

function tickEndpoints(angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x1: 50 + cos * 32.5,
    y1: 50 + sin * 32.5,
    x2: 50 + cos * 36,
    y2: 50 + sin * 36,
  };
}

export function BadgeMedallion({
  icon,
  tier,
  color,
  size = 72,
  locked = false,
}: {
  icon?: string | null;
  tier?: string | null;
  /** Badge accent color — drives the glow halo and glyph fallback tint. */
  color?: string | null;
  size?: number;
  /** Locked medallion: steel ring, muted glyph, lock pip badge. */
  locked?: boolean;
}) {
  const palette = (
    locked
      ? LOCKED_METAL
      : (TIER_METALS[(tier as BadgeMedallionTier) ?? 'bronze'] ?? TIER_METALS.bronze)
  ) as MetalPalette;
  const gradientId = `ct-medal-grad-${locked ? 'locked' : ((tier as BadgeMedallionTier) ?? 'base')}`;
  const glyphSize = Math.round(size * 0.46);
  const glowShadow = locked
    ? null
    : {
        shadowColor: color ?? colors.goldSoft,
        shadowOpacity: 0.42,
        shadowRadius: Math.round(size * 0.2),
        shadowOffset: { width: 0, height: Math.round(size * 0.06) },
        elevation: 6,
      };

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={locked ? 'Locked badge' : 'Badge'}
      style={[styles.wrap, { width: size, height: size }, glowShadow]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={palette[0]} />
            <Stop offset="0.52" stopColor={palette[1]} />
            <Stop offset="1" stopColor={palette[2]} />
          </LinearGradient>
        </Defs>

        {/* Outer halo ring — the badge's own color, faint */}
        <Circle
          cx="50"
          cy="50"
          r="48.2"
          fill="none"
          stroke={locked ? 'rgba(255, 255, 255, 0.07)' : `${color ?? colors.goldSoft}3D`}
          strokeWidth="1.6"
        />

        {/* Metallic tier ring */}
        <Circle cx="50" cy="50" r="43" fill="none" stroke={`url(#${gradientId})`} strokeWidth="9" />

        {/* Machined edge hairlines */}
        <Circle
          cx="50"
          cy="50"
          r="47.6"
          fill="none"
          stroke="rgba(5, 9, 13, 0.85)"
          strokeWidth="1.2"
        />
        <Circle
          cx="50"
          cy="50"
          r="38.6"
          fill="none"
          stroke="rgba(5, 9, 13, 0.7)"
          strokeWidth="1.2"
        />

        {/* Inset face */}
        <Circle cx="50" cy="50" r="38" fill={locked ? '#0C1116' : '#0A1218'} />
        <Circle
          cx="50"
          cy="50"
          r="34.5"
          fill="none"
          stroke="rgba(255, 255, 255, 0.05)"
          strokeWidth="1"
        />

        {/* Engraved ticks */}
        {TICK_ANGLES_DEG.map((angle) => {
          const { x1, y1, x2, y2 } = tickEndpoints(angle);
          return (
            <Line
              key={angle}
              x1={`${x1}`}
              y1={`${y1}`}
              x2={`${x2}`}
              y2={`${y2}`}
              stroke="rgba(255, 255, 255, 0.14)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          );
        })}

        {/* Top sheen on the metal ring */}
        <Circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke="rgba(255, 255, 255, 0.16)"
          strokeWidth="1.4"
          strokeDasharray="70 200"
          strokeLinecap="round"
        />
      </Svg>

      {/* Badge glyph centered on the face */}
      <View pointerEvents="none" style={styles.glyphLayer}>
        <BadgeArtIcon
          icon={icon}
          tier={tier}
          size={glyphSize}
          color={color ?? colors.goldSoft}
          muted={locked}
        />
      </View>

      {/* Lock pip */}
      {locked ? (
        <View
          pointerEvents="none"
          style={[
            styles.lockPip,
            { width: Math.round(size * 0.34), height: Math.round(size * 0.34), borderRadius: size },
          ]}
        >
          <AppUiIcon
            name="lock-closed-outline"
            size={Math.max(10, Math.round(size * 0.17))}
            color={colors.backgroundDeep}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyphLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockPip: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    backgroundColor: colors.goldSoft,
    borderWidth: 2,
    borderColor: colors.backgroundDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
