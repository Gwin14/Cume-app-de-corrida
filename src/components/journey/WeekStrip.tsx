import { useMemo } from 'react';
import { View } from 'react-native';

import { Txt } from '@/components/ui';
import { addDays, dayKey, fromDayKey, weekdayShort } from '@/domain/format';
import type { Activity } from '@/domain/types';
import { space, useColors } from '@/theme';

/** Last 7 days as dots: filled when active, ring when oxygen saved it. */
export function WeekStrip({ items, oxygenDays }: { items: Activity[]; oxygenDays: string[] }) {
  const c = useColors();
  const days = useMemo(() => {
    const today = dayKey();
    const active = new Map<string, number>();
    for (const a of items) {
      const k = dayKey(a.startedAt);
      active.set(k, (active.get(k) ?? 0) + a.distanceM);
    }
    return Array.from({ length: 7 }, (_, i) => {
      const k = addDays(today, i - 6);
      return { k, label: weekdayShort(fromDayKey(k)), m: active.get(k) ?? 0, oxy: oxygenDays.includes(k), today: k === today };
    });
  }, [items, oxygenDays]);
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {days.map((d) => (
        <View key={d.k} style={{ alignItems: 'center', gap: space.xs, minWidth: 32 }}>
          <Txt variant="caption2" tone={d.today ? 'accent' : 'secondary'} weight="700">
            {d.label.slice(0, 3).toUpperCase()}
          </Txt>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: d.m > 0 ? c.accent : d.oxy ? c.oxygenSoft : c.tertiaryFill,
              borderWidth: d.today && d.m === 0 ? 2 : 0,
              borderColor: c.accent,
              borderStyle: 'dashed',
            }}
          />
        </View>
      ))}
    </View>
  );
}
