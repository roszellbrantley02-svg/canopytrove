import React from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { colors, fontFamilies } from '../theme/tokens';

/**
 * Hero avatar with a live level-progress ring.
 *
 * Replaces the flat initials square on ProfileHeroCard: an SVG track +
 * green→gold progress arc wraps the initials disc, a warm glow sits behind it,
 * and a small gold "L{n}" pip pins the level to the bottom of the ring. The
 * arc starts at 12 o'clock and sweeps clockwise with level progress.
 *
 * When `imageUri` is provided (member avatar photo), the initials disc is
 * replaced by the photo, clipped inside the same ring footprint.
 */

const RADIUS = 44;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function LevelRingAvatar({
  initials,
  level,
  /** 0..1 fraction of the way through the current level. */
  progress,
  size = 96,
  imageUri,
}: {
  initials: string;
  level: number;
  progress: number;
  size?: number;
  /** Optional member avatar photo (data URI or hosted URL). */
  imageUri?: string | null;
}) {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));

  return (
    <View style={styles.wrap} accessibilityRole="image" accessibilityLabel={`Level ${level}`}>
      {/* Warm halo behind the ring */}
      <View
        pointerEvents="none"
        style={[styles.halo, { width: size * 1.24, height: size * 1.24, borderRadius: size }]}
      />

      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="ct-avatar-ring" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#00F58C" />
            <Stop offset="1" stopColor="#F5C86A" />
          </LinearGradient>
        </Defs>

        {/* Track */}
        <Circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke="rgba(255, 255, 255, 0.09)"
          strokeWidth="5.5"
        />

        {/* Progress arc — rotated so it starts at the top */}
        <Circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke="url(#ct-avatar-ring)"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE}`}
          strokeDashoffset={CIRCUMFERENCE * (1 - clamped)}
          transform="rotate(-90 50 50)"
        />

        {/* Initials disc */}
        <Circle cx="50" cy="50" r="37.5" fill="rgba(8, 14, 19, 0.92)" />
        <Circle
          cx="50"
          cy="50"
          r="37.5"
          fill="none"
          stroke="rgba(245, 200, 106, 0.22)"
          strokeWidth="1.1"
        />
      </Svg>

      {/* Initials — hidden when an avatar photo is set */}
      {imageUri ? null : (
        <View pointerEvents="none" style={styles.centerLayer}>
          <Text
            style={[styles.initials, { fontSize: Math.round(size * 0.27) }]}
            maxFontSizeMultiplier={1.15}
          >
            {initials}
          </Text>
        </View>
      )}

      {/* Avatar photo — clipped inside the ring footprint */}
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={[styles.photo, { width: size * 0.75, height: size * 0.75, borderRadius: size }]}
          contentFit="cover"
          transition={220}
          accessibilityIgnoresInvertColors
        />
      ) : null}

      {/* Level pip */}
      <View pointerEvents="none" style={styles.levelPipWrap}>
        <View style={styles.levelPip}>
          <Text style={styles.levelPipText} maxFontSizeMultiplier={1}>
            L{level}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    backgroundColor: 'rgba(245, 200, 106, 0.10)',
  },
  centerLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    position: 'absolute',
    backgroundColor: colors.backgroundDeep,
  },
  initials: {
    color: colors.text,
    fontFamily: fontFamilies.display,
    lineHeight: undefined,
  },
  levelPipWrap: {
    position: 'absolute',
    bottom: -7,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  levelPip: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    backgroundColor: colors.goldSoft,
    borderWidth: 2,
    borderColor: colors.backgroundDeep,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  levelPipText: {
    color: colors.backgroundDeep,
    fontFamily: fontFamilies.display,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.6,
  },
});
