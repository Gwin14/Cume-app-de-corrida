import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { space, useColors } from '@/theme';

import { Icon, type IconName } from './Icon';
import { IconTile } from './Surfaces';
import { Txt } from './Txt';

export function ListRow({
  icon,
  iconBg,
  iconColor,
  title,
  subtitle,
  value,
  onPress,
  right,
  chevron = !!onPress,
  destructive,
}: {
  icon?: IconName;
  iconBg?: string;
  iconColor?: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  right?: ReactNode;
  chevron?: boolean;
  destructive?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.tertiaryFill : 'transparent' }]}>
      {icon ? <IconTile name={icon} size={30} bg={iconBg} color={iconColor} /> : null}
      <View style={styles.texts}>
        <Txt variant="body" tone={destructive ? 'destructive' : 'label'} numberOfLines={1}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt variant="footnote" tone="secondary" numberOfLines={2}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {value ? (
        <Txt variant="body" tone="secondary" tabular numberOfLines={1}>
          {value}
        </Txt>
      ) : null}
      {right}
      {chevron ? <Icon name="chevronRight" size={13} color={c.tertiaryLabel} weight="bold" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    minHeight: 52,
    paddingHorizontal: space.l,
    paddingVertical: space.s + 2,
  },
  texts: { flex: 1, gap: 2 },
});
