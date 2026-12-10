import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, space, useColors } from '@/theme';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';

type Variant = 'primary' | 'secondary' | 'tinted' | 'plain' | 'onDark';
type Size = 'lg' | 'md' | 'sm';

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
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
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
  haptic?: 'light' | 'medium' | 'selection' | false;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const h = size === 'lg' ? 56 : size === 'md' ? 44 : 34;
  const bg =
    variant === 'primary'
      ? c.accent
      : variant === 'secondary'
        ? c.tertiaryFill
        : variant === 'tinted'
          ? c.accentSoft
          : variant === 'onDark'
            ? 'rgba(255,255,255,0.16)'
            : 'transparent';
  const fg =
    variant === 'primary'
      ? c.onAccent
      : variant === 'secondary'
        ? c.label
        : variant === 'onDark'
          ? '#FFFFFF'
          : c.accent;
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
          paddingHorizontal: size === 'sm' ? space.m : space.xl,
          alignSelf: full ? 'stretch' : 'flex-start',
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={size === 'sm' ? 14 : 18} color={fg} /> : null}
          <Txt
            variant={size === 'lg' ? 'headline' : size === 'md' ? 'callout' : 'footnote'}
            weight={size === 'lg' ? '700' : '600'}
            style={{ color: fg }}
            numberOfLines={1}>
            {label}
          </Txt>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s },
});
