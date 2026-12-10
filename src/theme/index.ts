import { useColorScheme } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { dark, light, type Palette } from './tokens';

export * from './tokens';

export function useColors(): Palette {
  const scheme = useColorScheme();
  return scheme === 'dark' ? dark : light;
}

/** Strong ease-out — built-in curves are too weak for entrances. */
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);
