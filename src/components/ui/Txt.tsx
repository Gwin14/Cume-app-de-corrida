import { Text, type TextProps, type TextStyle } from 'react-native';

import { fonts, type, useColors, type TypeVariant } from '@/theme';

type Tone = 'label' | 'secondary' | 'tertiary' | 'accent' | 'onAccent' | 'destructive' | 'white';

export type TxtProps = TextProps & {
  variant?: TypeVariant;
  tone?: Tone;
  weight?: TextStyle['fontWeight'];
  align?: TextStyle['textAlign'];
  /** tabular numerals for anything that counts */
  tabular?: boolean;
  /** display face (Inter Tight) for a system-font variant */
  rounded?: boolean;
  /** force Geist Mono */
  mono?: boolean;
};

const DISPLAY: Record<string, string> = {
  '500': fonts.displaySemi,
  '600': fonts.displaySemi,
  '700': fonts.displayBold,
  bold: fonts.displayBold,
  '800': fonts.display,
  '900': fonts.displayBlack,
};
const MONO: Record<string, string> = {
  '300': fonts.monoRegular,
  '400': fonts.monoRegular,
  normal: fonts.monoRegular,
  '500': fonts.mono,
  '600': fonts.monoBold,
  '700': fonts.monoBold,
  bold: fonts.monoBold,
  '800': fonts.monoBold,
  '900': fonts.monoBold,
};

/**
 * Custom faces are loaded as one family per weight, so a weight request is
 * translated into the matching family instead of a fontWeight (which would
 * make iOS/Android fall back to the system font).
 */
function familyFor(base: string | undefined, weight: TextStyle['fontWeight'] | undefined, mono?: boolean, rounded?: boolean) {
  const w = weight ? String(weight) : undefined;
  if (mono || (base && base.startsWith('GeistMono'))) return (w && MONO[w]) || (mono && !base?.startsWith('GeistMono') ? fonts.mono : base);
  if (base && base.startsWith('InterTight')) return (w && DISPLAY[w]) || base;
  if (rounded) return (w && DISPLAY[w]) || fonts.displayBold;
  return undefined;
}

export function Txt({
  variant = 'body',
  tone = 'label',
  weight,
  align,
  tabular,
  rounded,
  mono,
  style,
  ...rest
}: TxtProps) {
  const c = useColors();
  const color =
    tone === 'label'
      ? c.label
      : tone === 'secondary'
        ? c.secondaryLabel
        : tone === 'tertiary'
          ? c.tertiaryLabel
          : tone === 'accent'
            ? c.accent
            : tone === 'onAccent'
              ? c.onAccent
              : tone === 'destructive'
                ? c.destructive
                : '#FFFFFF';
  const base = type[variant] as TextStyle;
  const family = familyFor(base.fontFamily, weight, mono, rounded);
  const big = variant === 'display' || variant === 'hero' || variant === 'largeTitle' || variant === 'statXL' || variant === 'statL';
  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={big ? 1.25 : 1.8}
      {...rest}
      style={[
        base,
        { color },
        family ? { fontFamily: family, fontWeight: undefined } : weight ? { fontWeight: weight } : null,
        align ? { textAlign: align } : null,
        tabular && !family?.startsWith('GeistMono') ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  );
}
