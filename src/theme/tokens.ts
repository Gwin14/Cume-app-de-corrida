import { Platform } from 'react-native';

/**
 * Cume design tokens — "Noir / Volt".
 *
 * Rules (locked):
 *  - Dark only. The app lives on near-black, like a summit at night.
 *  - ONE accent: "Volt" — a neon lime. Spent only on the primary action,
 *    active state, progress and the single highlighted word of a headline.
 *  - ONE grey family: neutral greys (no blue or warm tint).
 *  - Photography is always black & white; colour comes only from the accent.
 *  - Shape: actions are pills · cards 28 · inner tiles 18 · tags 10. Always continuous.
 *  - Type: Inter Tight for display, system for reading, Geist Mono for every number,
 *    Caveat only for hand-written annotations on photos.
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
  /** hairline border that gives cards their edge on black */
  hairline: string;
  /** translucent surface over photos / 3D */
  glass: string;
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
  /** Streak protection ("oxygen") — kept neutral so lime stays the only hue. */
  oxygen: string;
  oxygenSoft: string;
  /** Deep night tone used behind 3D scenes and share cards. */
  night: string;
  nightSoft: string;
  scheme: 'light' | 'dark';
};

export const dark: Palette = {
  accent: '#D4FF3A',
  accentPressed: '#C2F01F',
  accentSoft: 'rgba(212,255,58,0.14)',
  onAccent: '#0A0A0A',
  background: '#050505',
  groupedBackground: '#050505',
  card: '#101010',
  elevated: '#191919',
  hairline: 'rgba(255,255,255,0.08)',
  glass: 'rgba(16,16,16,0.72)',
  label: '#FFFFFF',
  secondaryLabel: 'rgba(255,255,255,0.62)',
  tertiaryLabel: 'rgba(255,255,255,0.38)',
  quaternaryLabel: 'rgba(255,255,255,0.18)',
  separator: 'rgba(255,255,255,0.1)',
  fill: 'rgba(255,255,255,0.16)',
  secondaryFill: 'rgba(255,255,255,0.11)',
  tertiaryFill: 'rgba(255,255,255,0.07)',
  gray: '#8C8C8C',
  gray2: '#636363',
  gray3: '#454545',
  gray4: '#2F2F2F',
  gray5: '#1F1F1F',
  gray6: '#141414',
  destructive: '#FF5A4E',
  oxygen: '#E8E8E8',
  oxygenSoft: 'rgba(255,255,255,0.12)',
  night: '#050505',
  nightSoft: '#121212',
  scheme: 'dark',
};

/** The app is dark-only; `light` stays as an alias so older imports keep working. */
export const light: Palette = dark;

export const radius = {
  pill: 999,
  card: 28,
  tile: 18,
  tag: 10,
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
  displayBlack: 'InterTight_900Black',
  display: 'InterTight_800ExtraBold',
  displayBold: 'InterTight_700Bold',
  displaySemi: 'InterTight_600SemiBold',
  mono: 'GeistMono_500Medium',
  monoRegular: 'GeistMono_400Regular',
  monoBold: 'GeistMono_700Bold',
  script: 'Caveat_700Bold',
  /** system fallback for monospace (widgets, native-only surfaces) */
  systemMono: Platform.select({ ios: 'ui-monospace', default: 'monospace' }),
  /** kept for older call sites */
  rounded: 'InterTight_700Bold',
};

export const type = {
  display: { fontSize: 64, lineHeight: 62, fontFamily: fonts.displayBlack, letterSpacing: -2.4 },
  hero: { fontSize: 44, lineHeight: 44, fontFamily: fonts.display, letterSpacing: -1.6 },
  largeTitle: { fontSize: 34, lineHeight: 36, fontFamily: fonts.display, letterSpacing: -1.1 },
  title1: { fontSize: 28, lineHeight: 31, fontFamily: fonts.display, letterSpacing: -0.8 },
  title2: { fontSize: 22, lineHeight: 26, fontFamily: fonts.displayBold, letterSpacing: -0.4 },
  title3: { fontSize: 19, lineHeight: 24, fontFamily: fonts.displayBold, letterSpacing: -0.25 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '500' },
  /** numbers — always mono */
  statXL: { fontSize: 64, lineHeight: 66, fontFamily: fonts.mono, letterSpacing: -3 },
  statL: { fontSize: 40, lineHeight: 44, fontFamily: fonts.mono, letterSpacing: -1.6 },
  statM: { fontSize: 24, lineHeight: 28, fontFamily: fonts.mono, letterSpacing: -0.8 },
  statS: { fontSize: 16, lineHeight: 20, fontFamily: fonts.mono, letterSpacing: -0.3 },
  /** small mono caps label above a number ("DISTÂNCIA") */
  label: { fontSize: 11, lineHeight: 14, fontFamily: fonts.mono, letterSpacing: 1.1, textTransform: 'uppercase' },
  /** hand-written annotation */
  script: { fontSize: 28, lineHeight: 30, fontFamily: fonts.script, letterSpacing: 0 },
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
