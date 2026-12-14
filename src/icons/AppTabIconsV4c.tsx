import React from 'react';
import { View } from 'react-native';
import { V4cIcon } from './ProvidedGlyphIconsV4c';

/**
 * Bottom-nav tab icons rendered from the v4c PNG pack.
 */
type TabIconProps = {
  size?: number;
  focused?: boolean;
  accentColor?: string;
};

type TabGlyphName = 'nearby' | 'browse' | 'hotDeals' | 'verify' | 'owner' | 'travelEvents' | 'profile';

export function AppTabIconV4c({ name, size = 28, focused = false }: TabIconProps & { name: TabGlyphName }) {
  const iconSize = size;

  switch (name) {
    case 'nearby': return <View style={{ height: size * 0.7 }}><V4cIcon asset="AppNav_Nearby" size={size} /></View>; // Make it taller (height) but keep it on-theme
    case 'browse': return <V4cIcon asset="AppNav_Browse" size={iconSize} />;
    case 'hotDeals': return <V4cIcon asset="AppNav_HotDeals" size={iconSize} />;
    case 'verify': return <V4cIcon asset="AppNav_Verify" size={iconSize} />;
    case 'owner': return <V4cIcon asset="AppNav_Home" size={iconSize} />;
    case 'travelEvents': return <V4cIcon asset="AppNav_Compass" size={iconSize} />;
    case 'profile': return <V4cIcon asset="AppNav_Profile" size={iconSize} />;
  }
}