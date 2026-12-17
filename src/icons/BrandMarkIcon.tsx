import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

type BrandMarkIconProps = {
  size?: number;
  opacity?: number;
};

// Deep Space Calm v2 — brighter pin + dominant compass rose.
const pinFill = '#6BAF7A';
const pinHighlight = '#A0EEBC';
const compassFill = '#F5DA8A';
const jewelFill = '#FFFBF7';

// Same optical-centering transform as the original mark.
const PIN_SCALE = 0.86;
const PIN_TRANSLATE_X = (1 - PIN_SCALE) * 12;
const PIN_TRANSLATE_Y = (1 - PIN_SCALE) * 12 - 0.6;
const PIN_TRANSFORM = `translate(${PIN_TRANSLATE_X} ${PIN_TRANSLATE_Y}) scale(${PIN_SCALE})`;

export function BrandMarkIcon({ size = 24, opacity = 1 }: BrandMarkIconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      opacity={opacity}
      style={styles.icon}
    >
      <G transform={PIN_TRANSFORM}>
        {/* Pin body — vivid green */}
        <Path
          d="M12 1.5C7.86 1.5 4.5 4.86 4.5 9c0 5.25 7.5 13.5 7.5 13.5s7.5-8.25 7.5-13.5c0-4.14-3.36-7.5-7.5-7.5Z"
          fill={pinFill}
        />
        {/* Highlight half — stronger contrast */}
        <Path
          d="M12 1.5C7.86 1.5 4.5 4.86 4.5 9c0 5.25 7.5 13.5 7.5 13.5V1.5Z"
          fill={pinHighlight}
          opacity={0.32}
        />
        {/* White inner circle — fills most of pin */}
        <Circle cx={12} cy={9} r={6.2} fill="#FFFFFF" />
        {/* Compass rose — dominant, bright gold, 4 main points */}
        <Path
          d="M12 2.5l.95 5.1h.02L18.2 9l-5.23.95v.02L12 15.5l-.96-5.43L5.8 9l5.25-.95Z"
          fill={compassFill}
        />
        {/* Compass rose — 4 diagonal points */}
        <Path
          d="M15.8 4.9l-1.3 3.5 3.5-1.3-3.5 1.3 1.3 3.5-1.3-3.5-3.5 1.3 3.5-1.3ZM8.2 4.9l1.3 3.5-3.5-1.3 3.5 1.3-1.3 3.5 1.3-3.5 3.5 1.3-3.5-1.3Z"
          fill={compassFill}
          opacity={0.6}
        />
        {/* Center jewel dot */}
        <Circle cx={12} cy={9} r={1.4} fill={jewelFill} />
      </G>
    </Svg>
  );
}

const styles = StyleSheet.create({
  icon: {
    alignSelf: 'center',
  },
});
