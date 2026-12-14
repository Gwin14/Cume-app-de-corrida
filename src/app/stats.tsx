import { useMemo, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { FitnessCard } from '@/components/activity/HealthCards';
import { TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { Bars } from '@/components/charts/Bars';
import { Card, Divider, Icon, ProgressBar, SectionHeader, SegmentedControl, Txt } from '@/components/ui';
import { heightEquivalent } from '@/domain/compare';
import { addDays, dayKey, dayMonth, distanceValue, distLabel, duration, durationWords, fromDayKey, meters, monthShort, num, pct, shortDate } from '@/domain/format';
import { lifetimeAltitude, personalRecords } from '@/domain/gamification';
import { totals, weeklyTotals } from '@/domain/stats';
import type { ActivityType } from '@/domain/types';
import { t } from '@/i18n';
import { useActivities } from '@/store/activities';
import { useProfile } from '@/store/profile';
import { space, useColors } from '@/theme';

export default function StatsScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const items = useActivities((s) => s.items);
  const units = useProfile((s) => s.units);
  const scale = useProfile((s) => s.scale);
  const [range, setRange] = useState(0);

  const weeks = useMemo(() => weeklyTotals(items, 12), [items]);
  const months = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const m = items.filter((a) => {
        const x = new Date(a.startedAt);
        return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth();
      });
      return { label: monthShort(d), ...totals(m) };
    });
  }, [items]);
  const all = useMemo(() => totals(items), [items]);
  const alt = useMemo(() => lifetimeAltitude(items, scale), [items, scale]);
  const prs = useMemo(() => personalRecords(items.filter((a) => a.type === 'run' || a.type === 'treadmill')), [items]);
  const byType = useMemo(() => {
    const map = new Map<ActivityType, { n: number; m: number }>();
    for (const a of items) {
      const cur = map.get(a.type) ?? { n: 0, m: 0 };
      map.set(a.type, { n: cur.n + 1, m: cur.m + a.distanceM });
    }
    return [...map.entries()].sort((a, b) => b[1].m - a[1].m);
  }, [items]);

  // 18-week heatmap
  const heat = useMemo(() => {
    const per = new Map<string, number>();
    for (const a of items) {
      const k = dayKey(a.startedAt);
      per.set(k, (per.get(k) ?? 0) + a.distanceM);
    }
    const today = dayKey();
    const dow = (fromDayKey(today).getDay() + 6) % 7;
    const start = addDays(today, -dow - 7 * 17);
    const max = Math.max(1, ...per.values());
    return Array.from({ length: 18 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const k = addDays(start, w * 7 + d);
        return { k, v: (per.get(k) ?? 0) / max, future: k > today };
      }),
    );
  }, [items]);
  const cellSize = Math.floor((width - space.l * 4 - 17 * 4) / 18);

  const series = range === 0 ? weeks.map((w) => distanceValue(w.m, units)) : months.map((m) => distanceValue(m.m, units));
  const labels = range === 0 ? weeks.map((w, i) => (i % 2 === 1 ? dayMonth(w.start) : '')) : months.map((m) => m.label);
  const cur = range === 0 ? weeks[weeks.length - 1] : months[months.length - 1];
  const prev = range === 0 ? weeks[weeks.length - 2] : months[months.length - 2];
  const delta = prev.m > 0 ? (cur.m - prev.m) / prev.m : 0;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 60 }}>
      <SegmentedControl values={[t('stats.weeks'), t('stats.months')]} selectedIndex={range} onChange={(e) => setRange(e.nativeEvent.selectedSegmentIndex)} />
      <Card style={{ gap: space.l }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View>
            <Txt variant="label" tone="tertiary">
              {range === 0 ? t('stats.thisWeek') : t('stats.thisMonth')}
            </Txt>
            <Txt variant="statL">
              {distLabel(cur.m, units, 1)}
            </Txt>
          </View>
          {prev.m > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name={delta >= 0 ? 'arrowUp' : 'arrowUpRight'} size={12} color={delta >= 0 ? c.accent : c.secondaryLabel} />
              <Txt variant="statS" tone={delta >= 0 ? 'accent' : 'secondary'} style={{ fontSize: 13 }}>
                {t(range === 0 ? 'stats.vsWeek' : 'stats.vsMonth', { pct: `${delta >= 0 ? '+' : '−'}${pct(Math.abs(delta))}` })}
              </Txt>
            </View>
          ) : null}
        </View>
        <Bars key={range} values={series} labels={labels} height={110} />
      </Card>

      <View style={{ gap: space.m }}>
        <SectionHeader title={t('stats.consistency')} />
        <Card style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {heat.map((w, i) => (
              <View key={i} style={{ gap: 4 }}>
                {w.map((d) => (
                  <View
                    key={d.k}
                    style={{
                      width: cellSize,
                      height: cellSize,
                      borderRadius: 3,
                      backgroundColor: d.future ? 'transparent' : d.v > 0 ? c.accent : c.tertiaryFill,
                      opacity: d.v > 0 ? 0.3 + d.v * 0.7 : 1,
                    }}
                  />
                ))}
              </View>
            ))}
          </View>
          <Txt variant="footnote" tone="secondary">
            {t('stats.heatHint')}
          </Txt>
        </Card>
      </View>

      <View style={{ gap: space.m }}>
        <SectionHeader title={t('stats.sinceStart')} />
        <Card style={{ gap: space.l }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {[
              [t('stat.distance'), distLabel(all.m, units, 0)],
              [t('stat.time'), durationWords(all.sec)],
              [t('stats.activities'), num(all.n)],
            ].map(([k, v]) => (
              <View key={k} style={{ gap: 2 }}>
                <Txt variant="label" tone="tertiary">
                  {k}
                </Txt>
                <Txt variant="statM">
                  {v}
                </Txt>
              </View>
            ))}
          </View>
          <Divider />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name="mountain" size={22} color={c.accent} />
            <View style={{ flex: 1 }}>
              <Txt variant="headline">{t('stats.lifetime', { m: meters(alt, units) })}</Txt>
              <Txt variant="footnote" tone="secondary">
                {t('stats.equals', { what: heightEquivalent(alt), m: meters(all.elev, units) })}
              </Txt>
            </View>
          </View>
        </Card>
      </View>

      {byType.length ? (
        <View style={{ gap: space.m }}>
          <SectionHeader title={t('stats.byType')} />
          <Card style={{ gap: space.l }}>
            {byType.map(([k, v]) => (
              <View key={k} style={{ gap: space.s }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <Icon name={TYPE_ICON[k]} size={16} color={c.accent} />
                  <Txt variant="subhead" weight="600" style={{ flex: 1 }}>
                    {TYPE_LABEL[k]}
                  </Txt>
                  <Txt variant="footnote" tone="secondary" tabular>
                    {num(v.n)} · {distLabel(v.m, units, 0)}
                  </Txt>
                </View>
                <ProgressBar value={all.m ? v.m / all.m : 0} height={6} />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <FitnessCard />

      <View style={{ gap: space.m }}>
        <SectionHeader title={t('stats.records')} />
        <Card padded={false}>
          {prs.map((r, i) => (
            <View key={r.key}>
              <View style={{ flexDirection: 'row', alignItems: 'center', padding: space.l, gap: space.m }}>
                <View style={{ flex: 1 }}>
                  <Txt variant="body">{r.label}</Txt>
                  {r.date ? (
                    <Txt variant="label" tone="tertiary">
                      {shortDate(r.date)}
                    </Txt>
                  ) : null}
                </View>
                <Txt variant="statS" tone={r.timeSec ? 'label' : 'tertiary'}>
                  {r.timeSec ? duration(r.timeSec) : '—'}
                </Txt>
              </View>
              {i < prs.length - 1 ? <Divider inset={space.l} /> : null}
            </View>
          ))}
        </Card>
      </View>
    </ScrollView>
  );
}
