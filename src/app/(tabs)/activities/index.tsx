import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityRow } from '@/components/activity/ActivityRow';
import { Bars } from '@/components/charts/Bars';
import { ScreenHeader, WEB_TABS } from '@/components/app/ScreenHeader';
import { AccentTitle, ArrowButton, Button, Card, Divider, DotGrid, Kicker, Photo, Stat, Txt } from '@/components/ui';
import { PHOTOS } from '@/data/photos';
import { distanceValue, distLabel, distUnit, duration, meters, num, shortDate } from '@/domain/format';
import { currentWeekKey, weekKey, weeklyTotals } from '@/domain/stats';
import type { Activity } from '@/domain/types';
import { useActivities } from '@/store/activities';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

type Item = { kind: 'header'; key: string; label: string; meta: string } | { kind: 'row'; key: string; a: Activity; first: boolean; last: boolean };

export default function ActivitiesScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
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
    <View style={{ gap: space.xl, paddingBottom: space.m }}>
      <ScreenHeader
        kicker="Diário de bordo"
        title={'Cada passo\n*conta.*'}
        right={<ArrowButton icon="download" variant="glass" accessibilityLabel="Importar atividades" onPress={() => router.push('/import')} />}
      />
      <View style={{ paddingHorizontal: space.l }}>
        <Card style={{ gap: space.l }} onPress={() => router.push('/stats')}>
          <DotGrid gap={14} opacity={0.08} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Kicker>Esta semana</Kicker>
            <Txt variant="label" tone="tertiary">
              Estatísticas ↗
            </Txt>
          </View>
          <Stat value={num(distanceValue(thisWeek.m, units), 1)} unit={distUnit(units)} size="XL" />
          <View style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.separator, paddingTop: space.m }}>
            <View style={{ flex: 1 }}>
              <Stat label="Tempo" value={thisWeek.sec ? duration(thisWeek.sec) : '0:00'} size="S" />
            </View>
            <View style={{ flex: 1 }}>
              <Stat label="Subida" value={meters(thisWeek.climb, units)} size="S" />
            </View>
            <View style={{ flex: 1 }}>
              <Stat label="Média 8 sem" value={`${num(weeks.reduce((s, w) => s + w.m, 0) / 8000, 1)} km`} size="S" />
            </View>
          </View>
          <Bars values={weeks.map((w) => w.m / 1000)} labels={weeks.map((w) => `${w.start.getDate()}/${w.start.getMonth() + 1}`)} height={84} />
        </Card>
      </View>
    </View>
  );

  return (
    <>
      {items.length === 0 ? (
        <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
          <Photo source={PHOTOS.run} style={{ flex: 1 }} fade={1} fadeFrom={0.3} top={0.5}>
            <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.l, paddingBottom: insets.bottom + 110, paddingTop: insets.top + WEB_TABS, gap: space.l }}>
              <Kicker>Diário de bordo</Kicker>
              <AccentTitle text={'Sua primeira\nsubida começa\n*aqui.*'} variant="hero" />
              <Txt variant="callout" tone="secondary">
                Grave uma corrida ou caminhada com o GPS, ou traga seu histórico do Apple Saúde, Health Connect, Strava e Garmin.
              </Txt>
              <View style={{ gap: space.s }}>
                <Button label="Iniciar atividade" arrow onPress={() => router.push('/run/setup')} />
                <Button label="Importar atividades" icon="download" variant="secondary" onPress={() => router.push('/import')} />
              </View>
            </View>
          </Photo>
        </View>
      ) : (
        <FlashList
          data={data}
          keyExtractor={(i) => i.key}
          getItemType={(i) => i.kind}
          showsVerticalScrollIndicator={false}
          style={{ backgroundColor: c.groupedBackground }}
          contentContainerStyle={{ paddingBottom: 140 }}
          ListHeaderComponent={header}
          renderItem={({ item }) =>
            item.kind === 'header' ? (
              <View style={{ paddingHorizontal: space.l, paddingTop: space.xl, paddingBottom: space.m, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.m }}>
                <Txt variant="title3">{item.label}</Txt>
                <Txt variant="label" tone="tertiary" numberOfLines={1}>
                  {item.meta}
                </Txt>
              </View>
            ) : (
              <View
                style={{
                  marginHorizontal: space.l,
                  backgroundColor: c.card,
                  borderColor: c.hairline,
                  borderLeftWidth: StyleSheet.hairlineWidth,
                  borderRightWidth: StyleSheet.hairlineWidth,
                  borderTopWidth: item.first ? StyleSheet.hairlineWidth : 0,
                  borderBottomWidth: item.last ? StyleSheet.hairlineWidth : 0,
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
