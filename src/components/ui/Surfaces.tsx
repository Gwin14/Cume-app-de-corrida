import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, space, useColors } from '@/theme';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';

export function Card({
  children,
  style,
  onPress,
  padded = true,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const s = [
    styles.card,
    { backgroundColor: c.card, padding: padded ? space.l + 2 : 0, borderColor: c.hairline },
    style,
  ];
  if (onPress) {
    return (
      <PressableScale onPress={onPress} style={s} accessibilityLabel={accessibilityLabel}>
        {children}
      </PressableScale>
    );
  }
  return <View style={s}>{children}</View>;
}

export function SectionHeader({
  title,
  action,
  onAction,
  style,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <Txt variant="title2" accessibilityRole="header">
        {title}
      </Txt>
      {action ? (
        <PressableScale onPress={onAction} hitSlop={12} scaleTo={0.94} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Txt variant="label" tone="secondary">
            {action}
          </Txt>
          <Icon name="arrowUpRight" size={11} color="rgba(255,255,255,0.62)" weight="bold" />
        </PressableScale>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  icon,
  selected,
  onPress,
  tone = 'neutral',
}: {
  label: string;
  icon?: IconName;
  selected?: boolean;
  onPress?: () => void;
  tone?: 'neutral' | 'accent' | 'onDark';
}) {
  const c = useColors();
  const bg = selected
    ? c.accent
    : tone === 'accent'
      ? c.accentSoft
      : tone === 'onDark'
        ? 'rgba(10,10,10,0.55)'
        : 'transparent';
  const fg = selected ? c.onAccent : tone === 'accent' ? c.accent : tone === 'onDark' ? '#fff' : c.label;
  const border = selected || tone === 'accent' ? 'transparent' : 'rgba(255,255,255,0.18)';
  const content = (
    <>
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <Txt variant="footnote" weight="600" style={{ color: fg }}>
        {label}
      </Txt>
    </>
  );
  if (!onPress) return <View style={[styles.chip, { backgroundColor: bg, borderColor: border }]}>{content}</View>;
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      accessibilityState={{ selected }}
      style={[styles.chip, { backgroundColor: bg, borderColor: border }]}>
      {content}
    </PressableScale>
  );
}

/** Grouped settings-style list. Rows highlight their background on press (never scale). */
export function Group({ children, footer, header }: { children: ReactNode; footer?: string; header?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: space.s }}>
      {header ? (
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          {header}
        </Txt>
      ) : null}
      <View style={[styles.group, { backgroundColor: c.card, borderColor: c.hairline }]}>{children}</View>
      {footer ? (
        <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.l }}>
          {footer}
        </Txt>
      ) : null}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.separator, marginLeft: inset }} />;
}

export function IconTile({
  name,
  size = 32,
  bg,
  color,
}: {
  name: IconName;
  size?: number;
  bg?: string;
  color?: string;
}) {
  const c = useColors();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        borderCurve: 'continuous',
        backgroundColor: bg ?? c.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name={name} size={size * 0.55} color={color ?? c.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    height: 36,
    paddingHorizontal: space.l,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  group: {
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
