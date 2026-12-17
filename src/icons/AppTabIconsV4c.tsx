import React from 'react';
import { V4cIcon } from './ProvidedGlyphIconsV4c';

/**
 * Bottom-nav tab icons rendered from the v5 PNG set (FLUX.3 Klein, generated locally).
 * Falls back to the original v4c pack assets if a v5 entry is removed.
 */
type TabIconProps = {
  size?: number;
  focused?: boolean;
  accentColor?: string;
};

type TabGlyphName =
  | 'nearby'
  | 'browse'
  | 'hotDeals'
  | 'verify'
  | 'owner'
  | 'travelEvents'
  | 'profile';

export function AppTabIconV4c({ name, size = 28 }: TabIconProps & { name: TabGlyphName }) {
  const iconSize = size;

  switch (name) {
    case 'nearby':
      return <V4cIcon asset="AppNav_NearbyV5" size={iconSize} />;
    case 'browse':
      return <V4cIcon asset="AppNav_BrowseV5" size={iconSize} />;
    case 'hotDeals':
      return <V4cIcon asset="AppNav_HotDealsV5" size={iconSize} />;
    case 'verify':
      return <V4cIcon asset="AppNav_VerifyV5" size={iconSize} />;
    case 'owner':
      return <V4cIcon asset="AppNav_Home" size={iconSize} />;
    case 'travelEvents':
      return <V4cIcon asset="AppNav_CompassV5" size={iconSize} />;
    case 'profile':
      return <V4cIcon asset="AppNav_ProfileV5" size={iconSize} />;
  }
}
