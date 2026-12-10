import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { todayActivities } from '@/domain/gamification';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { radius, space, useColors } from '@/theme';

/** Flame + streak count + oxygen cylinders. Grey flame = today still open. */
export function StreakPill({ onDark }: { onDark?: boolean }) {
  const c = useColors();
  const streak = useGame((s) => s.streak.current);
  const oxygen = useGame((s) => s.oxygen);
  const items = useActivities((s) => s.items);
  const doneToday = useMemo(() => todayActivities(items).length > 0, [items]);
  const fg = onDark ? '#FFFFFF' : c.label;
  return (
    <PressableScale
      onPress={() => router.push('/streak')}
      haptic="light"
      accessibilityLabel={`Sequência de ${streak} dias, ${oxygen} cilindros de oxigênio`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        height: 36,
        paddingHorizontal: space.m,
        borderRadius: radius.pill,
        backgroundColor: onDark ? 'rgba(255,255,255,0.14)' : c.card,
        boxShadow: onDark || c.scheme === 'dark' ? undefined : '0 1px 3px rgba(0,0,0,0.08)',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name="flame" size={16} color={doneToday ? c.accent : c.gray2} />
        <Txt variant="headline" tabular style={{ color: fg }}>
          {streak}
        </Txt>
      </View>
      <View style={{ width: 1, height: 16, backgroundColor: onDark ? 'rgba(255,255,255,0.2)' : c.separator }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name="oxygen" size={15} color={oxygen > 0 ? c.oxygen : c.gray3} />
        <Txt variant="headline" tabular style={{ color: fg }}>
          {oxygen}
        </Txt>
      </View>
    </PressableScale>
  );
}
