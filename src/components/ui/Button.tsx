import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, space, useColors } from '@/theme';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';

type Variant = 'primary' | 'secondary' | 'light' | 'tinted' | 'plain' | 'onDark';
type Size = 'lg' | 'md' | 'sm';

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  arrow,
  disabled,
  loading,
  style,
  full = true,
  haptic = 'light',
  accessibilityHint,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  /** trailing round arrow chip — for "go somewhere" actions */
  arrow?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
  haptic?: 'light' | 'medium' | 'selection' | false;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const h = size === 'lg' ? 58 : size === 'md' ? 44 : 34;
  const bg =
    variant === 'primary'
      ? c.accent
      : variant === 'light'
        ? '#FFFFFF'
        : variant === 'secondary' || variant === 'onDark'
          ? 'rgba(255,255,255,0.09)'
          : variant === 'tinted'
            ? c.accentSoft
            : 'transparent';
  const fg =
    variant === 'primary' || variant === 'light'
      ? c.onAccent
      : variant === 'secondary' || variant === 'onDark'
        ? '#FFFFFF'
        : c.accent;
  const bordered = variant === 'secondary' || variant === 'onDark';
  const showArrow = arrow && size !== 'sm';
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      haptic={haptic}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={[
        styles.base,
        {
          height: h,
          backgroundColor: bg,
          paddingLeft: size === 'sm' ? space.m : space.xl,
          paddingRight: showArrow ? 6 : size === 'sm' ? space.m : space.xl,
          alignSelf: full ? 'stretch' : 'flex-start',
          borderWidth: bordered ? StyleSheet.hairlineWidth : 0,
          borderColor: 'rgba(255,255,255,0.18)',
          justifyContent: showArrow ? 'space-between' : 'center',
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} style={{ flex: 1 }} />
      ) : (
        <>
          <View style={[styles.row, showArrow ? { flex: 1, minWidth: 0, justifyContent: 'center', paddingLeft: Math.max(0, h - 6 - space.xl), paddingRight: space.xs } : null]}>
            {icon ? <Icon name={icon} size={size === 'sm' ? 14 : 18} color={fg} /> : null}
            <Txt
              variant={size === 'lg' ? 'headline' : size === 'md' ? 'callout' : 'footnote'}
              rounded
              weight={size === 'lg' ? '700' : '600'}
              style={{ color: fg, letterSpacing: size === 'lg' ? -0.2 : 0, flexShrink: 1 }}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              numberOfLines={1}>
              {label}
            </Txt>
          </View>
          {showArrow ? (
            <View
              style={{
                width: h - 12,
                height: h - 12,
                borderRadius: radius.pill,
                backgroundColor: variant === 'primary' || variant === 'light' ? c.onAccent : c.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Icon name="arrowUpRight" size={size === 'lg' ? 18 : 15} color={variant === 'primary' || variant === 'light' ? c.accent : c.onAccent} weight="bold" />
            </View>
          ) : null}
        </>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s },
});
