import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

/**
 * Canopy Trove loading screen — the north-star brand mark in motion.
 *
 * BMW-roundel spin: one rigid logo turning flat around its own center (Z),
 * with the inner compass churning against the outer pin ring — like the blue/
 * white quadrants sliding inside the black rim of a roundel. No coin-flip,
 * no orbiting; every layer spins in place.
 *   - pin disc:     green map-pin teardrop + white dial → LEFT→RIGHT (slow)
 *   - compass star: gold 8-point star                    → RIGHT→LEFT churn
 *
 * Implementation notes:
 *   - The pin's raw bounding box spans y 1.5→22.5 in the 24-unit viewBox, so
 *     its center is ALREADY canvas center (12, 12). No translate needed —
 *     a View-level rotate spins it perfectly in place. GROUP_SCALE leaves an
 *     optical breathing margin; max radius from center is 10.5 units < 12.
 *   - The compass star is centered on the pin HEAD (viewBox 12, 9), not the
 *     canvas — so its layer pre-translates by +3 to land the head at canvas
 *     center before the View-level rotate, making the churn pivot in place.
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

// Pin bbox center is already canvas center, so the disc needs no translate.
// Compass head (12,9) → canvas center via this shift on its own layer only.
const COMPASS_DY = 3;
// Optical margin: pin reaches 10.5 units from center; 0.9 keeps a soft gap.
const GROUP_SCALE = 0.9;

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
  durationMs = 5200,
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

  // Roundel spin: the pin disc turns flat around canvas center (its bbox is
  // already centered), and the compass star churns against it at a different
  // rate — every layer pivots IN PLACE, nothing orbits.
  const discRotate = pinSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const compassRotate = compassSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });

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

      {/* Square stage — both layers share it; each spins in place around the
          canvas center via a View-level rotate transform. */}
      <View style={{ width: resolvedSize, height: resolvedSize }}>
        {/* Pin disc — LEFT→RIGHT, spinning about its own bbox center (no shift) */}
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: discRotate }] }]}>
          <Svg width={resolvedSize} height={resolvedSize} viewBox="0 0 24 24" fill="none">
            <G transform={`scale(${GROUP_SCALE}) translate(${(1 - GROUP_SCALE) * 12 / GROUP_SCALE} ${(1 - GROUP_SCALE) * 12 / GROUP_SCALE})`}>
              <PinShape />
            </G>
          </Svg>
        </Animated.View>

        {/* Compass churn — RIGHT→LEFT, pre-shifted +3 so its head (the star's
            axis) sits on canvas center and spins in place against the disc. */}
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: compassRotate }] }]}>
          <Svg width={resolvedSize} height={resolvedSize} viewBox="0 0 24 24" fill="none">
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