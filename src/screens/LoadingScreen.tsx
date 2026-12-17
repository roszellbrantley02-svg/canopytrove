import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

/**
 * Canopy Trove loading screen — the north-star brand mark in motion.
 *
 * TILTED BEACON (M2): the roundel leans back 24° like a plaque on a stand,
 * then rotates continuously around its vertical axis with real perspective —
 * face swings away, edge-on, and back around. The gold star churns against
 * it at 0.72x in counter-direction so the layers cross through each other.
 *
 * Implementation notes:
 *   - Each layer is an Animated.View whose transform stack composes as
 *     perspective(900) → rotateX(-24°) → rotateY(t). Same order as the CSS
 *     mockup (parent tilt ∘ child spin), and RN maps all three items to
 *     CATransform3D on iOS, so native gets true 3D too.
 *   - The pin disc's raw bbox (y 1.5→22.5) is already centered in the
 *     viewBox — no translate; GROUP_SCALE leaves an optical margin.
 *   - The star layer pre-translates +3 so its axis (pin head, y=9) sits on
 *     canvas center and churns in place inside the tilting disc.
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

// Cap the stage so very tall/short windows can't push a huge square past the
// screen (the SVG inside was getting clipped by the window edge — icon looked
// chopped in half on some iPhones).
const MAX_STAGE_PX = 320;

// Brand mark palette — matches BrandMarkIcon V2 + the deep-space header halo.
const PIN_FILL = '#6BAF7A';
const PIN_HIGHLIGHT = '#A0EEBC';
const DIAL_FILL = '#FFFFFF';
const STAR_FILL = '#F5DA8A';
const JEWEL_FILL = '#FFFBF7';

// Pin bbox center is already canvas center, so the disc needs no translate.
// Compass head (12,9) → canvas center via this shift on its own layer only.
const COMPASS_DY = 3;
// Optical margin: pin reaches 10.5 units from center; 0.9 keeps a soft gap.
const GROUP_SCALE = 0.9;

// Tilted-beacon 3D rig: perspective depth + static X lean (matches mockup M2).
const PERSPECTIVE_PX = 900;
const TILT_X_DEG = '-30deg';

/** Pin teardrop + white dial. Raw geometry: head (12,9), tip y=22.5. */
function PinShape() {
  return (
    <>
      <Path
        d="M12 1.5C7.86 1.5 4.5 4.86 4.5 9c0 5.25 7.5 13.5 7.5 13.5s7.5-8.25 7.5-13.5c0-4.14-3.36-7.5-7.5-7.5Z"
        fill={PIN_FILL}
      />
      <Path
        d="M12 1.5C7.86 1.5 4.5 4.86 4.5 9c0 5.25 7.5 13.5 7.5 13.5V1.5Z"
        fill={PIN_HIGHLIGHT}
        opacity={0.32}
      />
      <Circle cx={12} cy={9} r={6.2} fill={DIAL_FILL} />
    </>
  );
}

/** Gold compass — dominant 4-point star + diagonals + center jewel. */
function CompassShape() {
  return (
    <>
      {/* Star scaled ~0.6 around its head axis so it sits well inside the
          disc's white dial instead of overflowing onto the green ring. */}
      <G transform={`translate(12 9) scale(0.6) translate(-12 -9)`}>
        <Path
          d="M12 2.5l.95 5.1h.02L18.2 9l-5.23.95v.02L12 15.5l-.96-5.43L5.8 9l5.25-.95Z"
          fill={STAR_FILL}
        />
        <Path
          d="M15.8 4.9l-1.3 3.5 3.5-1.3-3.5 1.3 1.3 3.5-1.3-3.5-3.5 1.3 3.5-1.3ZM8.2 4.9l1.3 3.5-3.5-1.3 3.5 1.3-1.3 3.5 1.3-3.5 3.5 1.3-3.5-1.3Z"
          fill={STAR_FILL}
          opacity={0.6}
        />
      </G>
      <Circle cx={12} cy={9} r={1.4} fill={JEWEL_FILL} />
    </>
  );
}

export function LoadingScreen({
  size,
  durationMs = 5200,
  variant = 'full',
  backgroundColor = '#121614',
}: LoadingScreenProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const resolvedSize = Math.min(
    typeof size === 'number' && size > 0
      ? size
      : Math.min(windowWidth, windowHeight) * DEFAULT_FILL_FRACTION,
    MAX_STAGE_PX,
  );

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
        Animated.timing(glowPulse, {
          toValue: 1,
          duration: durationMs / 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(glowPulse, {
          toValue: 0,
          duration: durationMs / 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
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

  // Tilted beacon: both layers lean back on X and rotate around Y with real
  // perspective — disc LEFT→RIGHT, star churning RIGHT→LEFT against it.
  const discRotate = pinSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const compassRotate = compassSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-360deg'],
  });

  return (
    <View
      style={variant === 'full' ? [styles.full, { backgroundColor }] : styles.inline}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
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

      {/* Square stage — two 3D layers sharing the tilt rig */}
      <View style={{ width: resolvedSize, height: resolvedSize }} collapsable={false}>
        {/* Pin disc (ring + notches + dial) — rotates LEFT→RIGHT around Y.
            Transform order matters: scale about canvas center FIRST, then move
            the head (y=9) down onto it via translate(0, +3). */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { perspective: PERSPECTIVE_PX },
                { rotateX: TILT_X_DEG },
                { rotateY: discRotate },
              ],
            },
          ]}
        >
          <Svg width={resolvedSize} height={resolvedSize} viewBox="0 0 24 24" fill="none">
            <G
              transform={`translate(0 ${COMPASS_DY}) scale(${GROUP_SCALE}) translate(${((1 - GROUP_SCALE) * 12) / GROUP_SCALE} ${((1 - GROUP_SCALE) * 12) / GROUP_SCALE})`}
            >
              <PinShape />
            </G>
          </Svg>
        </Animated.View>

        {/* Compass star — churns RIGHT→LEFT around Y, head pre-shifted +3 onto
            the same canvas-center pivot as the disc. */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { perspective: PERSPECTIVE_PX },
                { rotateX: TILT_X_DEG },
                { rotateY: compassRotate },
              ],
            },
          ]}
        >
          <Svg width={resolvedSize} height={resolvedSize} viewBox="0 0 24 24" fill="none">
            {/* Head (12,9) → canvas center: shift right by the same amount the
                pin is shifted up, so star and dial stay concentric. */}
            <G transform={`translate(0 ${COMPASS_DY})`}>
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
});
