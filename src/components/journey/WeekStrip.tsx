import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { addDays, dayKey, fromDayKey, weekdayShort } from '@/domain/format';
import type { Activity } from '@/domain/types';
import { radius, space, useColors } from '@/theme';
import { t } from '@/i18n';

/**
 * Last 7 days as pills: today is solid volt, active days carry a volt dot,
 * days saved by oxygen carry an ice dot.
 */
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
      const d = fromDayKey(k);
      return { k, label: weekdayShort(d), date: d.getDate(), m: active.get(k) ?? 0, oxy: oxygenDays.includes(k), today: k === today };
    });
  }, [items, oxygenDays]);
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {days.map((d) => {
        const fg = d.today ? c.onAccent : c.label;
        return (
          <View
            key={d.k}
            accessibilityLabel={`${d.label} ${d.date}${d.m > 0 ? t('misc.dayActive') : d.oxy ? t('misc.daySaved') : ''}`}
            style={{
              flex: 1,
              height: 66,
              borderRadius: radius.tile,
              borderCurve: 'continuous',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              backgroundColor: d.today ? c.accent : d.m > 0 ? c.elevated : 'transparent',
              borderWidth: d.today ? 0 : StyleSheet.hairlineWidth,
              borderColor: c.hairline,
            }}
          >
            <Txt variant="label" style={{ fontSize: 9, color: d.today ? 'rgba(10,10,10,0.6)' : c.tertiaryLabel }}>
              {d.label.slice(0, 3)}
            </Txt>
            <Txt variant="statS" style={{ color: fg }}>
              {d.date}
            </Txt>
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: d.m > 0 ? (d.today ? c.onAccent : c.accent) : d.oxy ? c.oxygen : 'transparent',
              }}
            />
          </View>
        );
      })}
    </View>
  );
}

/** Same week as compact dots (for sheets). */
export function WeekDots({ items }: { items: Activity[] }) {
  const c = useColors();
  const set = useMemo(() => new Set(items.map((a) => dayKey(a.startedAt))), [items]);
  const today = dayKey();
  return (
    <View style={{ flexDirection: 'row', gap: space.xs }}>
      {Array.from({ length: 7 }, (_, i) => {
        const k = addDays(today, i - 6);
        return <View key={k} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: set.has(k) ? c.accent : c.tertiaryFill }} />;
      })}
    </View>
  );
}
