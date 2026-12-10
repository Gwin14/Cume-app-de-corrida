import { Platform } from 'react-native';

/**
 * Cume design tokens.
 *
 * Rules (locked):
 *  - ONE accent: "Alpenglow" — the first sunlight on a summit. Spent only on the
 *    primary action, active state and progress.
 *  - ONE grey family: Apple's cool system greys.
 *  - Shape: actions are pills · cards 22 · inner tiles 14 · tags 8. Always continuous.
 *  - Spacing on a 4pt grid.
 */

export type Palette = {
  accent: string;
  accentPressed: string;
  accentSoft: string;
  onAccent: string;
  background: string;
  groupedBackground: string;
  card: string;
  elevated: string;
  label: string;
  secondaryLabel: string;
  tertiaryLabel: string;
  quaternaryLabel: string;
  separator: string;
  fill: string;
  secondaryFill: string;
  tertiaryFill: string;
  gray: string;
  gray2: string;
  gray3: string;
  gray4: string;
  gray5: string;
  gray6: string;
  destructive: string;
  /** Streak protection ("oxygen") — the one status color besides the accent. */
  oxygen: string;
  oxygenSoft: string;
  /** Deep night tone used behind 3D scenes and share cards. */
  night: string;
  nightSoft: string;
  scheme: 'light' | 'dark';
};

export const light: Palette = {
  accent: '#FF5A1F',
  accentPressed: '#E54A12',
  accentSoft: 'rgba(255,90,31,0.12)',
  onAccent: '#FFFFFF',
  background: '#FFFFFF',
  groupedBackground: '#F2F2F7',
  card: '#FFFFFF',
  elevated: '#FFFFFF',
  label: '#000000',
  secondaryLabel: 'rgba(60,60,67,0.6)',
  tertiaryLabel: 'rgba(60,60,67,0.3)',
  quaternaryLabel: 'rgba(60,60,67,0.18)',
  separator: 'rgba(60,60,67,0.29)',
  fill: 'rgba(120,120,128,0.2)',
  secondaryFill: 'rgba(120,120,128,0.16)',
  tertiaryFill: 'rgba(118,118,128,0.12)',
  gray: '#8E8E93',
  gray2: '#AEAEB2',
  gray3: '#C7C7CC',
  gray4: '#D1D1D6',
  gray5: '#E5E5EA',
  gray6: '#F2F2F7',
  destructive: '#FF3B30',
  oxygen: '#2F95DC',
  oxygenSoft: 'rgba(47,149,220,0.16)',
  night: '#101318',
  nightSoft: '#1B2029',
  scheme: 'light',
};

export const dark: Palette = {
  accent: '#FF6A33',
  accentPressed: '#FF7F4F',
  accentSoft: 'rgba(255,106,51,0.2)',
  onAccent: '#FFFFFF',
  background: '#000000',
  groupedBackground: '#000000',
  card: '#1C1C1E',
  elevated: '#2C2C2E',
  label: '#FFFFFF',
  secondaryLabel: 'rgba(235,235,245,0.6)',
  tertiaryLabel: 'rgba(235,235,245,0.3)',
  quaternaryLabel: 'rgba(235,235,245,0.16)',
  separator: 'rgba(84,84,88,0.6)',
  fill: 'rgba(120,120,128,0.36)',
  secondaryFill: 'rgba(120,120,128,0.32)',
  tertiaryFill: 'rgba(118,118,128,0.24)',
  gray: '#8E8E93',
  gray2: '#636366',
  gray3: '#48484A',
  gray4: '#3A3A3C',
  gray5: '#2C2C2E',
  gray6: '#1C1C1E',
  destructive: '#FF453A',
  oxygen: '#3AA0E8',
  oxygenSoft: 'rgba(58,160,232,0.18)',
  night: '#0B0D11',
  nightSoft: '#171B22',
  scheme: 'dark',
};

export const radius = {
  pill: 999,
  card: 22,
  tile: 14,
  tag: 8,
} as const;

export const space = {
  xxs: 2,
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const fonts = {
  rounded: Platform.select({ ios: 'ui-rounded', default: undefined }),
  mono: Platform.select({ ios: 'ui-monospace', default: 'monospace' }),
};

export const type = {
  display: { fontSize: 60, lineHeight: 64, fontWeight: '800', fontFamily: fonts.rounded },
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '800', fontFamily: fonts.rounded },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '800', fontFamily: fonts.rounded },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', fontFamily: fonts.rounded },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '700', fontFamily: fonts.rounded },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '500' },
} as const;

export type TypeVariant = keyof typeof type;

/** Motion vocabulary — one per app. */
export const motion = {
  /** settle — critically damped */
  snap: { duration: 400, dampingRatio: 1 },
  /** one soft overshoot — celebrations only */
  pop: { duration: 450, dampingRatio: 0.7 },
  /** sheets */
  sheet: { duration: 300, dampingRatio: 0.8 },
  pressIn: 110,
  pressOut: 160,
} as const;
