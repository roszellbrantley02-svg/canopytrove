import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

/**
 * Canopy Trove loading screen — the north-star brand mark in motion.
 *
 * Two stacked react-native-svg layers spin around their shared geometric
 * center (the compass head at raw viewBox y=9):
 *   - pin layer:    green map-pin teardrop + white dial      → LEFT→RIGHT
 *   - compass layer: gold 8-point star + diagonals + jewel   → RIGHT→LEFT
 *
 * Implementation notes:
 *   - Each SVG uses a square viewBox ("0 0 24 24"). The raw mark geometry is
 *     wrapped in an outer <G> that translates it down by +3 units so its head
 *     (12, 9) lands at canvas center (12, 12) — the exact pivot of rotation.
 *   - Rotation lives INSIDE each SVG on an inner animated <G rotate="deg">
 *     about (0, 0) after that translate, so web and native both spin around
 *     the same point (rotating a wrapping View would pivot the whole box on
 *     some platforms and clip the pin tip).
 *   - The mark is scaled 0.86 within the group: its farthest point from the
 *     head pivot is the tip (~13.5 units away), so at 0.86 it sweeps a radius
 *     of ~11.6 < 12 — never touches the box edge at any angle.
 */

type LoadingScreenProps = {
  /** Overall mark size in dp. Defaults to ~85% of the shorter window dimension. */
  size?: number;
  /** Pin rotation period in ms. Default 4200 (slower = calmer). */
  durationMs?: number;
  /** Full-screen vs inline. Default 'full' (dark bg fill). */
  variant?: 'full' | 'inline';
  /** Override background color (defaults to CT dark #121614). */
  backgroundColor?: string;
};

const DEFAULT_FILL_FRACTION = 0.85;

// Brand mark palette — matches BrandMarkIcon V2 + the deep-space header halo.
const PIN_FILL = '#6BAF7A';
const PIN_HIGHLIGHT = '#A0EEBC';
const DIAL_FILL = '#FFFFFF';
const STAR_FILL = '#F5DA8A';
const JEWEL_FILL = '#FFFBF7';

// Head (12,9) → canvas center; scale keeps the sweeping tip in-box. The pin's
// farthest point from the head is its tip at ~13.5 units, so GROUP_SCALE 0.82
// sweeps a radius of ~11.1 < 12 — never clips at any angle.
const CENTER_DY = 3;
const GROUP_SCALE = 0.82;

/** Pin teardrop + white dial. Raw geometry: head (12,9), tip y=22.5. */
function PinShape() {
  return (
    <>
      <Path
        d="M12 1.5C7.86 1.5 4.5 4.86 4.5 9c0 5.25 7.5 13.5 7.5 13.5s7.5-8.25 7.5-13.5c0-4.14-3.36-7.5-7.5-7.5Z"
        fill={PIN_FILL}
      />
      <Path d="M12 1.5C7.86 1.5 4.5 4.86 4.5 9c0 5.25 7.5 13.5 7.5 13.5V1.5Z" fill={PIN_HIGHLIGHT} opacity={0.32} />
      <Circle cx={12} cy={9} r={6.2} fill={DIAL_FILL} />
    </>
  );
}

/** Gold compass — dominant 4-point star + diagonals + center jewel. */
function CompassShape() {
  return (
    <>
      <Path d="M12 2.5l.95 5.1h.02L18.2 9l-5.23.95v.02L12 15.5l-.96-5.43L5.8 9l5.25-.95Z" fill={STAR_FILL} />
      <Path
        d="M15.8 4.9l-1.3 3.5 3.5-1.3-3.5 1.3 1.3 3.5-1.3-3.5-3.5 1.3 3.5-1.3ZM8.2 4.9l1.3 3.5-3.5-1.3 3.5 1.3-1.3 3.5 1.3-3.5 3.5 1.3-3.5-1.3Z"
        fill={STAR_FILL}
        opacity={0.6}
      />
      <Circle cx={12} cy={9} r={1.4} fill={JEWEL_FILL} />
    </>
  );
}

export function LoadingScreen({
  size,
  durationMs = 4200,
  variant = 'full',
  backgroundColor = '#121614',
}: LoadingScreenProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const resolvedSize =
    typeof size === 'number' && size > 0 ? size : Math.min(windowWidth, windowHeight) * DEFAULT_FILL_FRACTION;

  const pinSpin = useRef(new Animated.Value(0)).current;
  const compassSpin = useRef(new Animated.Value(0)).current;
  const glowPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Pin: LEFT→RIGHT (positive degrees), constant speed.
    const pinLoop = Animated.loop(
      Animated.timing(pinSpin, {
        toValue: 1,
        duration: durationMs,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    // Compass: RIGHT→LEFT (negative degrees), slightly faster period so the
    // counter-rotation reads clearly against the pin.
    const compassLoop = Animated.loop(
      Animated.timing(compassSpin, {
        toValue: 1,
        duration: Math.round(durationMs * 0.72),
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    // Glow breathing behind the mark (JS driver — single opacity view).
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulse, { toValue: 1, duration: durationMs / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(glowPulse, { toValue: 0, duration: durationMs / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ]),
    );
    pinLoop.start();
    compassLoop.start();
    glowLoop.start();
    return () => {
      pinLoop.stop();
      compassLoop.stop();
      glowLoop.stop();
    };
  }, [pinSpin, compassSpin, glowPulse, durationMs]);

  // Full 3D spin on both layers — each is a coin-flip around the Y axis while
  // also carrying a slow flat Z rotation, so every layer tumbles through depth.
  // Pin flips LEFT→RIGHT (+Y), compass counter-flips RIGHT→LEFT (−Y).
  const pinDeg = pinSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const compassDeg = compassSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });

  return (
    <View style={variant === 'full' ? [styles.full, { backgroundColor }] : styles.inline} accessibilityRole="progressbar" accessibilityLabel="Loading">
      {/* Breathing glow behind the mark */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          {
            width: resolvedSize * 0.92,
            height: resolvedSize * 0.92,
            borderRadius: resolvedSize,
            opacity: glowPulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] }),
          },
        ]}
      />

      {/* Pin layer — coin-flips LEFT→RIGHT on Y + slow Z spin. The SVG
          pre-centers the mark (head at canvas center) so the flip pivots in
          place; GROUP_SCALE keeps the tip in-box. */}
      <View style={[styles.stage, { width: resolvedSize, height: resolvedSize }]}>
        <Animated.View
          style={{
            width: resolvedSize,
            height: resolvedSize,
            transform: [
              { rotateY: pinDeg },
              { rotateZ: pinSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
            ],
          }}
        >
          <Svg width={resolvedSize} height={resolvedSize} viewBox="0 0 24 24" fill="none">
            <G transform={`translate(0 ${CENTER_DY}) scale(${GROUP_SCALE})`}>
              <PinShape />
            </G>
          </Svg>
        </Animated.View>
      </View>

      {/* Compass layer — coin-flips RIGHT→LEFT on Y, counter Z spin */}
      <View style={[styles.stage, { width: resolvedSize, height: resolvedSize }]}>
        <Animated.View
          style={{
            width: resolvedSize,
            height: resolvedSize,
            transform: [
              { rotateY: compassDeg },
              { rotateZ: compassSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] }) },
            ],
          }}
        >
          <Svg width={resolvedSize} height={resolvedSize} viewBox="0 0 24 24" fill="none">
            <G transform={`translate(0 ${CENTER_DY}) scale(${GROUP_SCALE})`}>
              <CompassShape />
            </G>
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  full: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    backgroundColor: '#00F58C',
    shadowColor: '#00F58C',
    shadowOpacity: 0.45,
    shadowRadius: 70,
    shadowOffset: { width: 0, height: 0 },
  },
  stage: {
    position: 'absolute',
  },
});