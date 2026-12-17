import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { AppUiIconName } from '../icons/AppUiIcon';
import { AppUiIcon } from '../icons/AppUiIcon';
import { colors } from '../theme/tokens';

type IconPuckProps = {
  iconName: AppUiIconName;
  /** Hex color token (e.g. colors.gold). Omit for the neutral glass style. */
  tone?: string;
  /** Puck diameter in dp. Defaults to 40. */
  size?: number;
  /** Glyph size in dp. Defaults to half the puck diameter. */
  iconSize?: number;
  /** Override the glyph color (e.g. a softer variant of `tone`). */
  iconColor?: string;
  /** Cast a soft colored glow under the puck — use for active/hero states. */
  glow?: boolean;
  /** Solid fill instead of the glass gradient — used inside chips/pills where a full glass puck would be too heavy. */
  solid?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Alpha stops for the glass gradient, keyed by puck size tier. Tiny pucks
 * (inside meta chips) need more opacity or they read as invisible smudges at
 * a glance — the sheen also gets proportionally stronger so it still reads.
 */
function toneAlphas(size: number): { top: string; bottom: string } {
  if (size <= 20) return { top: '6E', bottom: '30' };
  if (size <= 28) return { top: '5C', bottom: '1F' };
  return { top: '47', bottom: '12' };
}

/**
 * The app's shared premium icon container: a circular glass puck with a
 * diagonal tone gradient, a top sheen highlight, and an optional colored
 * glow. Replaces the flat tinted squares that used to sit next to every
 * section title, quick-action tile, nav chip, and profile entry so all icon
 * treatments read as one collectible language instead of clip-art.
 */
export function IconPuck({
  iconName,
  tone,
  size = 40,
  iconSize,
  iconColor,
  glow = false,
  solid = false,
  style,
}: IconPuckProps) {
  const radius = size / 2;
  const glyphSize = iconSize ?? Math.round(size * 0.5);
  const alphas = toneAlphas(size);
  const glowShadow =
    glow && tone != null
      ? {
          shadowColor: tone,
          shadowOpacity: 0.38,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }
      : null;

  return (
    <LinearGradient
      colors={
        solid
          ? [`${tone ?? '#FFFFFF'}38`, `${tone ?? '#FFFFFF'}1C`]
          : tone
            ? [`${tone}${alphas.top}`, `${tone}${alphas.bottom}`]
            : ['rgba(255, 255, 255, 0.09)', 'rgba(255, 255, 255, 0.03)']
      }
      start={{ x: 0.15, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={[
        styles.puck,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor: tone ? `${tone}5C` : colors.borderSoft,
        },
        glowShadow,
        style,
      ]}
    >
      {/* Glass sheen — a small highlight ellipse hugging the top of the puck. */}
      <View
        pointerEvents="none"
        style={[
          styles.sheen,
          {
            top: Math.round(size * 0.1),
            left: Math.round(size * 0.22),
            width: Math.round(size * 0.56),
            height: Math.max(3, Math.round(size * 0.18)),
            borderRadius: radius,
          },
        ]}
      />
      <AppUiIcon name={iconName} size={glyphSize} color={iconColor ?? tone ?? colors.textSoft} />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  puck: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
});
