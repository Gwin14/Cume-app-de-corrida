import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

import { easeOut, radius, space, useColors, type TypeVariant } from '@/theme';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';
import { t } from '@/i18n';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/* ------------------------------------------------------------------ */
/* Headline with one highlighted word: "Escale seu *próximo cume*"     */
/* ------------------------------------------------------------------ */

export function AccentTitle({
  text,
  variant = 'hero',
  align,
  style,
  numberOfLines,
}: {
  /** wrap the highlighted words in *asterisks* */
  text: string;
  variant?: TypeVariant;
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const c = useColors();
  const parts = text.split('*');
  return (
    <Txt variant={variant} align={align} style={style} numberOfLines={numberOfLines} accessibilityRole="header">
      {parts.map((p, i) =>
        i % 2 ? (
          <Text key={i} style={{ color: c.accent }}>
            {p}
          </Text>
        ) : (
          p
        ),
      )}
    </Txt>
  );
}

/* ------------------------------------------------------------------ */
/* Hand-drawn lime ribbon that draws itself in                         */
/* ------------------------------------------------------------------ */

const SCRIBBLES = {
  loop: 'M10 92 C 60 18, 112 18, 132 60 C 150 100, 118 116, 104 90 C 90 64, 132 30, 182 44 C 232 58, 252 96, 292 30',
  wave: 'M8 70 C 40 18, 70 18, 92 60 S 142 102, 162 60 S 212 18, 232 56 S 272 92, 294 38',
  swoosh: 'M8 74 C 80 40, 190 26, 294 40 M 46 92 C 116 74, 196 68, 262 74',
  circle: 'M158 10 C 236 8, 292 32, 288 62 C 284 94, 200 112, 140 110 C 70 108, 10 90, 12 58 C 14 28, 84 8, 176 16',
  arrow: 'M14 30 C 90 10, 170 30, 230 84 M 206 88 L 232 86 L 226 60',
} as const;

export type ScribbleKind = keyof typeof SCRIBBLES;

export function Scribble({
  kind = 'loop',
  width = 300,
  height = 120,
  color,
  stroke = 12,
  delay = 200,
  duration = 900,
  style,
}: {
  kind?: ScribbleKind;
  width?: number;
  height?: number;
  color?: string;
  stroke?: number;
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const L = 1100;
  const off = useSharedValue(reduce ? 0 : L);
  useEffect(() => {
    if (reduce) return;
    off.set(withDelay(delay, withTiming(0, { duration, easing: easeOut })));
  }, [off, delay, duration, reduce]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: off.get() }));
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      <Svg width={width} height={height} viewBox="0 0 300 120" preserveAspectRatio="none">
        <AnimatedPath
          d={SCRIBBLES[kind]}
          stroke={color ?? c.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={`${L} ${L}`}
          animatedProps={props}
        />
      </Svg>
    </View>
  );
}

/** Hand-written note in the accent, slightly rotated. Decorative — sits on photos. */
export function Annotation({
  children,
  rotate = -6,
  size = 28,
  color,
  style,
}: {
  children: ReactNode;
  rotate?: number;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const c = useColors();
  return (
    <Txt
      variant="script"
      // the last glyph of the script face overhangs its advance width: iOS clips it without room
      style={[{ color: color ?? c.accent, fontSize: size, lineHeight: size * 1.05, paddingHorizontal: size * 0.2, transform: [{ rotate: `${rotate}deg` }] }, style]}>
      {children}
    </Txt>
  );
}

/* ------------------------------------------------------------------ */
/* Atmosphere                                                          */
/* ------------------------------------------------------------------ */

function useSvgId(prefix: string) {
  return prefix + useId().replace(/[^a-zA-Z0-9]/g, '');
}

/** Dotted texture (fills its parent). */
export function DotGrid({ gap = 14, dot = 1.1, opacity = 0.14, color = '#FFFFFF', style }: { gap?: number; dot?: number; opacity?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const id = useSvgId('dots');
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} x="0" y="0" width={gap} height={gap} patternUnits="userSpaceOnUse">
            <Circle cx={gap / 2} cy={gap / 2} r={dot} fill={color} fillOpacity={opacity} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Soft radial light. */
export function Glow({ size = 320, color, opacity = 0.35, style }: { size?: number; color?: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const id = useSvgId('glow');
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color ?? c.accent} stopOpacity={opacity} />
            <Stop offset="0.55" stopColor={color ?? c.accent} stopOpacity={opacity * 0.25} />
            <Stop offset="1" stopColor={color ?? c.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Controls                                                            */
/* ------------------------------------------------------------------ */

export function ArrowButton({
  onPress,
  size = 44,
  variant = 'accent',
  icon = 'arrowUpRight',
  accessibilityLabel,
  style,
}: {
  onPress?: () => void;
  size?: number;
  variant?: 'accent' | 'light' | 'glass' | 'dark';
  icon?: IconName;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const bg = variant === 'accent' ? c.accent : variant === 'light' ? '#FFFFFF' : variant === 'dark' ? c.onAccent : 'rgba(20,20,20,0.6)';
  const fg = variant === 'accent' || variant === 'light' ? c.onAccent : variant === 'dark' ? c.accent : '#FFFFFF';
  const body = (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: variant === 'glass' ? StyleSheet.hairlineWidth : 0,
          borderColor: 'rgba(255,255,255,0.22)',
        },
        onPress ? null : style,
      ]}>
      <Icon name={icon} size={size * 0.4} color={fg} weight="bold" />
    </View>
  );
  if (!onPress) return body;
  return (
    <PressableScale onPress={onPress} haptic="light" scaleTo={0.92} hitSlop={8} accessibilityLabel={accessibilityLabel ?? t('misc.open')} style={style}>
      {body}
    </PressableScale>
  );
}

/** Mono caps label with a small accent dot. */
export function Kicker({ children, dot = true, tone = 'secondary', style }: { children: ReactNode; dot?: boolean; tone?: 'secondary' | 'accent' | 'white' | 'onAccent'; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6 }, style]}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tone === 'onAccent' ? c.onAccent : c.accent }} /> : null}
      <Txt variant="label" tone={tone === 'white' ? 'white' : tone} numberOfLines={1}>
        {children}
      </Txt>
    </View>
  );
}

/** A number the way a stopwatch shows it: mono value, small unit, caps label. */
export function Stat({
  label,
  value,
  unit,
  size = 'M',
  tone = 'label',
  align = 'left',
  style,
}: {
  label?: string;
  value: string;
  unit?: string;
  size?: 'XL' | 'L' | 'M' | 'S';
  tone?: 'label' | 'accent' | 'white' | 'onAccent';
  align?: 'left' | 'center';
  style?: StyleProp<ViewStyle>;
}) {
  const variant = size === 'XL' ? 'statXL' : size === 'L' ? 'statL' : size === 'M' ? 'statM' : 'statS';
  const unitSize = size === 'XL' ? 20 : size === 'L' ? 15 : size === 'M' ? 13 : 11;
  return (
    <View style={[{ gap: size === 'S' ? 2 : 4, alignItems: align === 'center' ? 'center' : 'flex-start' }, style]}>
      {label ? (
        <Txt variant="label" tone={tone === 'onAccent' ? 'onAccent' : 'tertiary'} numberOfLines={1} style={tone === 'onAccent' ? { opacity: 0.6 } : null}>
          {label}
        </Txt>
      ) : null}
      <Txt variant={variant} tone={tone} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? (
          <Text style={{ fontSize: unitSize, letterSpacing: 0, opacity: 0.55 }}>
            {' '}
            {unit}
          </Text>
        ) : null}
      </Txt>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Photography                                                         */
/* ------------------------------------------------------------------ */

/** B&W photo with the bottom darkened for text. `tint` makes it a lime duotone. */
export function Photo({
  source,
  style,
  fade = 0.85,
  fadeFrom = 0.35,
  top = 0,
  tint,
  children,
}: {
  source: ImageSource | number;
  style?: StyleProp<ViewStyle>;
  /** opacity of the bottom shade */
  fade?: number;
  fadeFrom?: number;
  /** opacity of a top shade (for status bar / chips) */
  top?: number;
  tint?: boolean;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: c.gray6 }, style]}>
      <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} />
      {tint ? <View style={[StyleSheet.absoluteFill, { backgroundColor: c.accent, mixBlendMode: 'multiply' }]} /> : null}
      {top > 0 ? (
        <LinearGradient colors={[`rgba(0,0,0,${top})`, 'rgba(0,0,0,0)']} locations={[0, 1]} style={[StyleSheet.absoluteFill, { bottom: '60%' }]} />
      ) : null}
      {fade > 0 ? (
        <LinearGradient
          colors={['rgba(5,5,5,0)', `rgba(5,5,5,${fade})`]}
          locations={[fadeFrom, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {children}
    </View>
  );
}

/** Photo card: kicker chip, title, optional arrow, optional footer. */
export function PhotoCard({
  source,
  width,
  height,
  kicker,
  title,
  subtitle,
  footer,
  onPress,
  tint,
  badge,
  accessibilityLabel,
  style,
}: {
  source: ImageSource | number;
  width?: number;
  height: number;
  kicker?: string;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  onPress?: () => void;
  tint?: boolean;
  badge?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const small = (width ?? 999) < 190;
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      scaleTo={0.98}
      accessibilityLabel={accessibilityLabel ?? title}
      style={[{ width, height, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' }, style]}>
      <Photo source={source} style={StyleSheet.absoluteFill} tint={tint} fade={tint ? 0.65 : 0.9} fadeFrom={0.3} />
      <View style={{ position: 'absolute', top: space.m, left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.s }}>
        {kicker ? (
          <View style={{ height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: 'rgba(5,5,5,0.55)', justifyContent: 'center', flexShrink: 1 }}>
            <Txt variant="label" tone="white" numberOfLines={1} style={{ fontSize: 10 }}>
              {kicker}
            </Txt>
          </View>
        ) : (
          <View />
        )}
        {badge ?? (onPress ? <ArrowButton size={small ? 32 : 38} variant={tint ? 'dark' : 'glass'} /> : null)}
      </View>
      <View style={{ position: 'absolute', left: space.m + 2, right: space.m + 2, bottom: space.m + 2, gap: 4 }}>
        <Txt variant={small ? 'title3' : 'title1'} tone="white" numberOfLines={2}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt variant="footnote" style={{ color: 'rgba(255,255,255,0.72)' }} numberOfLines={1}>
            {subtitle}
          </Txt>
        ) : null}
        {footer}
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }]} />
    </PressableScale>
  );
}
