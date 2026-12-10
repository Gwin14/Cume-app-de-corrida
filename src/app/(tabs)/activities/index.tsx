import { FlashList } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ActivityRow } from '@/components/activity/ActivityRow';
import { Bars } from '@/components/charts/Bars';
import { Button, Card, Divider, Icon, IconTile, PressableScale, Txt } from '@/components/ui';
import { distLabel, durationWords, meters, num, shortDate } from '@/domain/format';
import { currentWeekKey, weekKey, weeklyTotals } from '@/domain/stats';
import type { Activity } from '@/domain/types';
import { useActivities } from '@/store/activities';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

type Item = { kind: 'header'; key: string; label: string; meta: string } | { kind: 'row'; key: string; a: Activity; first: boolean; last: boolean };

export default function ActivitiesScreen() {
  const c = useColors();
  const items = useActivities((s) => s.items);
  const units = useProfile((s) => s.units);
  const weeks = useMemo(() => weeklyTotals(items, 8), [items]);
  const thisWeek = weeks[weeks.length - 1];

  const data = useMemo(() => {
    const out: Item[] = [];
    const current = currentWeekKey();
    let lastKey = '';
    const groups = new Map<string, Activity[]>();
    for (const a of items) {
      const k = weekKey(a.startedAt);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(a);
    }
    for (const [k, list] of groups) {
      if (k !== lastKey) {
        const m = list.reduce((s, a) => s + a.distanceM, 0);
        const label = k === current ? 'Esta semana' : `Semana de ${shortDate(new Date(k + 'T12:00:00').getTime())}`;
        out.push({ kind: 'header', key: `h${k}`, label, meta: `${distLabel(m, units, 1)} · ${list.length} ${list.length === 1 ? 'atividade' : 'atividades'}` });
        lastKey = k;
      }
      list.forEach((a, i) => out.push({ kind: 'row', key: a.id, a, first: i === 0, last: i === list.length - 1 }));
    }
    return out;
  }, [items, units]);

  const header = (
    <View style={{ paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: space.l, gap: space.l }}>
      <Card style={{ gap: space.l }} onPress={() => router.push('/stats')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[
            ['Distância', distLabel(thisWeek.m, units, 1)],
            ['Tempo', durationWords(thisWeek.sec) || '0 min'],
            ['Subida', meters(thisWeek.climb, units)],
          ].map(([k, v]) => (
            <View key={k} style={{ gap: 2 }}>
              <Txt variant="caption" tone="secondary">
                {k}
              </Txt>
              <Txt variant="title3" tabular>
                {v}
              </Txt>
            </View>
          ))}
        </View>
        <Bars values={weeks.map((w) => w.m / 1000)} labels={weeks.map((w) => `${w.start.getDate()}/${w.start.getMonth() + 1}`)} height={72} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt variant="footnote" tone="secondary">
            Últimas 8 semanas · média {num(weeks.reduce((s, w) => s + w.m, 0) / 8000, 1)} km
          </Txt>
          <Icon name="chevronRight" size={13} color={c.tertiaryLabel} />
        </View>
      </Card>
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <PressableScale onPress={() => router.push('/import')} hitSlop={10} scaleTo={0.9} accessibilityLabel="Importar atividades" style={{ padding: 6 }}>
              <Icon name="download" size={20} color={c.accent} />
            </PressableScale>
          ),
        }}
      />
      {items.length === 0 ? (
        <View style={{ flex: 1, backgroundColor: c.groupedBackground, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.l }}>
          <IconTile name="run" size={64} />
          <View style={{ gap: space.s, alignItems: 'center' }}>
            <Txt variant="title2" align="center">
              Sua primeira subida começa aqui
            </Txt>
            <Txt variant="callout" tone="secondary" align="center">
              Grave uma corrida ou caminhada com o GPS, ou traga seu histórico do Apple Saúde, Health Connect, Strava e Garmin.
            </Txt>
          </View>
          <View style={{ alignSelf: 'stretch', gap: space.s }}>
            <Button label="Iniciar atividade" icon="play" onPress={() => router.push('/run/setup')} />
            <Button label="Importar atividades" icon="download" variant="secondary" onPress={() => router.push('/import')} />
          </View>
        </View>
      ) : (
        <FlashList
          data={data}
          keyExtractor={(i) => i.key}
          getItemType={(i) => i.kind}
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: c.groupedBackground }}
          contentContainerStyle={{ paddingBottom: 120 }}
          ListHeaderComponent={header}
          renderItem={({ item }) =>
            item.kind === 'header' ? (
              <View style={{ paddingHorizontal: space.xl, paddingTop: space.l, paddingBottom: space.s, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Txt variant="headline">{item.label}</Txt>
                <Txt variant="footnote" tone="secondary" tabular>
                  {item.meta}
                </Txt>
              </View>
            ) : (
              <View
                style={{
                  marginHorizontal: space.l,
                  backgroundColor: c.card,
                  overflow: 'hidden',
                  borderCurve: 'continuous',
                  borderTopLeftRadius: item.first ? radius.card : 0,
                  borderTopRightRadius: item.first ? radius.card : 0,
                  borderBottomLeftRadius: item.last ? radius.card : 0,
                  borderBottomRightRadius: item.last ? radius.card : 0,
                }}
              >
                <ActivityRow activity={item.a} />
                {!item.last ? <Divider inset={space.l + 56 + space.m} /> : null}
              </View>
            )
          }
        />
      )}
    </>
  );
}
