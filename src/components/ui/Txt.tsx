import { Text, type TextProps, type TextStyle } from 'react-native';

import { type, useColors, type TypeVariant } from '@/theme';

type Tone = 'label' | 'secondary' | 'tertiary' | 'accent' | 'onAccent' | 'destructive' | 'white';

export type TxtProps = TextProps & {
  variant?: TypeVariant;
  tone?: Tone;
  weight?: TextStyle['fontWeight'];
  align?: TextStyle['textAlign'];
  /** tabular numerals for anything that counts */
  tabular?: boolean;
  rounded?: boolean;
};

export function Txt({
  variant = 'body',
  tone = 'label',
  weight,
  align,
  tabular,
  rounded,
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
            : tone === 'destructive'
              ? c.destructive
              : '#FFFFFF';
  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={variant === 'display' || variant === 'largeTitle' ? 1.3 : 1.8}
      {...rest}
      style={[
        type[variant] as TextStyle,
        { color },
        weight ? { fontWeight: weight } : null,
        align ? { textAlign: align } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        rounded ? { fontFamily: type.title1.fontFamily } : null,
        style,
      ]}
    />
  );
}
