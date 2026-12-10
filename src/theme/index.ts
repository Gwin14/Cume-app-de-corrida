import { Easing } from 'react-native-reanimated';

import { dark, type Palette } from './tokens';

export * from './tokens';

/** Cume is dark-only — one palette everywhere. */
export function useColors(): Palette {
  return dark;
}

/** Strong ease-out — built-in curves are too weak for entrances. */
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);
/** Celebrations: a barely-there overshoot (~3%), never a bounce. */
export const easePop = Easing.bezier(0.34, 1.18, 0.64, 1);
