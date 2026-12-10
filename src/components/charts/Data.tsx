import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { addDays, dayKey, fromDayKey } from '@/domain/format';
import type { Activity } from '@/domain/types';
import { useColors } from '@/theme';

/** Half-circle gauge made of ticks — the filled share is volt. */
export function ArcGauge({ value, size = 220, ticks = 36, label, caption }: { value: number; size?: number; ticks?: number; label?: string; caption?: string }) {
  const c = useColors();
  const v = Math.max(0, Math.min(1, value));
  const r = size / 2 - 10;
  const cx = size / 2;
  const cy = size / 2;
  const on = Math.round(v * ticks);
  return (
    <View style={{ width: size, height: size / 2 + 24, alignItems: 'center' }} accessibilityLabel={`${label ?? ''} ${Math.round(v * 100)} de 100`}>
      <Svg width={size} height={size / 2 + 8}>
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const a = Math.PI + (i / ticks) * Math.PI;
          const inner = r - (i % 6 === 0 ? 18 : 13);
          return (
            <Line
              key={i}
              x1={cx + Math.cos(a) * inner}
              y1={cy + Math.sin(a) * inner}
              x2={cx + Math.cos(a) * r}
              y2={cy + Math.sin(a) * r}
              stroke={i <= on && on > 0 ? c.accent : 'rgba(255,255,255,0.14)'}
              strokeWidth={i % 6 === 0 ? 3.2 : 2.4}
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
      <View style={{ position: 'absolute', bottom: 0, alignItems: 'center' }}>
        <Txt variant="statL">
          {Math.round(v * 100)}
          <Txt variant="statS" tone="tertiary">
            /100
          </Txt>
        </Txt>
        {caption ? (
          <Txt variant="label" tone="tertiary">
            {caption}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

/** Dot-matrix activity map: one dot per day, newest column on the right. */
export function DotMatrix({ items, weeks = 16, width }: { items: Activity[]; weeks?: number; width: number }) {
  const c = useColors();
  const { cells, max } = useMemo(() => {
    const by = new Map<string, number>();
    for (const a of items) {
      const k = dayKey(a.startedAt);
      by.set(k, (by.get(k) ?? 0) + a.distanceM);
    }
    const today = dayKey();
    const dow = (fromDayKey(today).getDay() + 6) % 7; // monday = 0
    const start = addDays(today, -(weeks - 1) * 7 - dow);
    const out: { k: string; m: number; future: boolean }[] = [];
    for (let i = 0; i < weeks * 7; i++) {
      const k = addDays(start, i);
      out.push({ k, m: by.get(k) ?? 0, future: k > today });
    }
    return { cells: out, max: Math.max(1, ...out.map((o) => o.m)) };
  }, [items, weeks]);
  const gap = width / weeks;
  const r = Math.min(gap * 0.32, 5);
  const h = gap * 7;
  return (
    <Svg width={width} height={h}>
      {cells.map((cell, i) => {
        const col = Math.floor(i / 7);
        const row = i % 7;
        const t = cell.m / max;
        return (
          <Circle
            key={cell.k}
            cx={col * gap + gap / 2}
            cy={row * gap + gap / 2}
            r={cell.m > 0 ? r * (0.75 + 0.35 * t) : r * 0.55}
            fill={cell.future ? 'transparent' : cell.m > 0 ? c.accent : 'rgba(255,255,255,0.12)'}
            fillOpacity={cell.m > 0 ? 0.45 + 0.55 * t : 1}
          />
        );
      })}
    </Svg>
  );
}
