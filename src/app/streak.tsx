import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { Button, Icon, Txt } from '@/components/ui';
import { addDays, dayKey, fromDayKey, plural } from '@/domain/format';
import { todayActivities } from '@/domain/gamification';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { radius, space, useColors } from '@/theme';

const DOW = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Streak details: 5-week calendar, best streak, oxygen cylinders. */
export default function StreakSheet() {
  const c = useColors();
  const streak = useGame((s) => s.streak);
  const oxygen = useGame((s) => s.oxygen);
  const oxyDays = useGame((s) => s.oxygenUsedDays);
  const items = useActivities((s) => s.items);
  const doneToday = useMemo(() => todayActivities(items).length > 0, [items]);

  const weeks = useMemo(() => {
    const active = new Set(items.map((a) => dayKey(a.startedAt)));
    const oxy = new Set(oxyDays);
    const today = dayKey();
    const dow = (fromDayKey(today).getDay() + 6) % 7;
    const start = addDays(today, -dow - 28);
    return Array.from({ length: 5 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const k = addDays(start, w * 7 + d);
        return { k, day: fromDayKey(k).getDate(), active: active.has(k), oxy: oxy.has(k), today: k === today, future: k > today };
      }),
    );
  }, [items, oxyDays]);

  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.xl, paddingTop: space.xxl, gap: space.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
        <Icon name="flame" size={56} color={doneToday ? c.accent : c.gray2} />
        <View style={{ flex: 1 }}>
          <Txt variant="largeTitle" tabular>
            {streak.current} {plural(streak.current, 'dia', 'dias')}
          </Txt>
          <Txt variant="subhead" tone="secondary">
            {doneToday ? 'Chama acesa hoje.' : streak.current ? 'Mexa-se hoje para manter a chama.' : 'Comece hoje uma nova sequência.'} Recorde: {streak.best}.
          </Txt>
        </View>
      </View>

      <View style={{ gap: space.s, backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l }}>
        <View style={{ flexDirection: 'row' }}>
          {DOW.map((d, i) => (
            <Txt key={i} variant="caption2" tone="secondary" weight="700" align="center" style={{ flex: 1 }}>
              {d}
            </Txt>
          ))}
        </View>
        {weeks.map((w, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            {w.map((d) => (
              <View key={d.k} style={{ flex: 1, alignItems: 'center', paddingVertical: 3 }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: d.active ? c.accent : d.oxy ? c.oxygenSoft : 'transparent',
                    borderWidth: d.today && !d.active ? 2 : 0,
                    borderColor: c.accent,
                  }}
                >
                  {d.oxy && !d.active ? (
                    <Icon name="oxygen" size={14} color={c.oxygen} />
                  ) : (
                    <Txt variant="footnote" weight={d.active ? '700' : '500'} tabular style={{ color: d.active ? '#FFFFFF' : d.future ? c.quaternaryLabel : c.label }}>
                      {d.day}
                    </Txt>
                  )}
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>

      <View style={{ gap: space.m, backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt variant="headline">Oxigênio</Txt>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: i < oxygen ? c.oxygenSoft : c.tertiaryFill, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="oxygen" size={13} color={i < oxygen ? c.oxygen : c.gray3} />
              </View>
            ))}
          </View>
        </View>
        <Txt variant="callout" tone="secondary">
          Cada cilindro protege sua sequência em um dia sem atividade. Ganhe um completando as 3 missões do dia ou a cada 7 dias seguidos. Máximo de 3.
        </Txt>
      </View>

      {!doneToday ? <Button label="Iniciar atividade" icon="play" onPress={() => router.push('/run/setup')} /> : null}
    </ScrollView>
  );
}
