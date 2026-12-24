import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BestEffortsCard, DynamicsCard, HeartRateCard } from '@/components/activity/HealthCards';
import { RouteMap } from '@/components/activity/RouteMap';
import { SOURCE_LABEL, TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { ElevationChart } from '@/components/charts/ElevationChart';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Card, Chip, Icon, IconTile, PressableScale, SectionHeader, Txt } from '@/components/ui';
import { showActions } from '@/components/ui/actions';
import { getLandmark } from '@/data/landmarks';
import { deleteActivity } from '@/domain/engine';
import { altitude, distanceValue, distLabel, duration, meters, num, pace, paceUnit, shortDate, time, weekday } from '@/domain/format';
import { t } from '@/i18n';
import { displayTitle } from '@/services/health';
import { getActivity, useActivities } from '@/store/activities';
import { GEAR_KIND_ICON, useGear } from '@/store/gear';
import { fetchActivityHealth, maxHeartRate, shouldCheckHealth } from '@/services/healthMetrics';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

export default function ActivityDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { width } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const a = useActivities((s) => s.items.find((x) => x.id === id));
  const gear = useGear((s) => s.items);
  const l = getLandmark(a?.landmarkId);
  const ghostOf = a?.ghost ? getActivity(a.ghost.againstId) : undefined;

  const allActs = useActivities((s) => s.items);
  const maxHr = useMemo(() => maxHeartRate(allActs), [allActs]);

  // heart rate / running metrics a watch saved to Apple Health for this time
  useEffect(() => {
    const act = getActivity(id);
    if (!act || !shouldCheckHealth(act)) return;
    let alive = true;
    fetchActivityHealth(act)
      .then((patch) => alive && patch && useActivities.getState().update(act.id, patch))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);

  const splits = a?.splits ?? [];
  const fastest = Math.min(...splits.filter((s) => s.meters > 200).map((s) => s.durationSec / s.meters));

  if (!a) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.groupedBackground }}>
        <Stack.Screen options={{ title: '' }} />
        <Txt tone="secondary">{t('activityScreen.notFound')}</Txt>
      </View>
    );
  }

  const hasRoute = !!a.route && a.route.length > 4;
  const more = () =>
    showActions(displayTitle(a), [
      { label: t('common.share'), onPress: () => router.push({ pathname: '/share', params: { activity: a.id } }) },
      ...(a.distanceM > 400 && a.type !== 'stairs' ? [{ label: t('activityScreen.raceGhost'), onPress: () => router.push({ pathname: '/run/setup', params: { ghost: a.id } }) }] : []),
      {
        label: t('activityScreen.delete'),
        destructive: true,
        onPress: () =>
          Alert.alert(t('activityScreen.deleteQ'), a.credit > 0 && l ? t('activityScreen.deleteMsg', { m: meters(a.credit, units), name: l.name }) : t('activityScreen.cantUndo'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('common.delete'),
              style: 'destructive',
              onPress: () => {
                router.back();
                setTimeout(() => deleteActivity(a.id), 350);
              },
            },
          ]),
      },
    ]);

  const gearUsed = (a.gearIds ?? []).map((id) => gear.find((g) => g.id === id)).filter((g) => !!g);
  const cells: [string, string][] = [
    [t('stat.distance'), distLabel(a.distanceM, units)],
    [t('stat.time'), duration(a.durationSec)],
    [t('stat.avgPace', { unit: paceUnit(units) }), a.type === 'stairs' ? '—' : pace(a.durationSec, a.distanceM, units)],
    [t('stat.elevation'), altitude(a.elevationGainM, units)],
    [t('stat.calories'), a.calories ? `${num(a.calories)} kcal` : '—'],
    [t('stat.inJourney'), a.credit > 0 ? `+${meters(a.credit, units)}` : '—'],
    ...(a.hr ? ([[t('stat.avgHr'), `${a.hr.avg} bpm`]] as [string, string][]) : []),
    ...(a.steps && a.durationSec > 60 && a.type !== 'stairs'
      ? ([
          [t('stat.cadence'), `${Math.round(a.steps / (a.durationSec / 60))} spm`],
          [t('stat.steps'), num(a.steps)],
        ] as [string, string][])
      : []),
    ...(a.pauses?.length ? ([[t('stat.stopped'), duration(a.pauses.reduce((acc, p) => acc + (p.to - p.from), 0) / 1000)]] as [string, string][]) : []),
  ];
  // two columns: with three, longer labels ("RITMO MÉDIO /KM") are cut. Minus the card's padding and border
  const cellW = Math.floor((width - space.l * 2 - (space.l + 2) * 2 - space.m - 2) / 2);

  return (
    <>
      <Stack.Screen
        options={{
          title: TYPE_LABEL[a.type],
          headerRight: () => (
            <PressableScale onPress={more} hitSlop={10} scaleTo={0.9} accessibilityLabel={t('activityScreen.more')} style={{ padding: 6 }}>
              <Icon name="more" size={20} color={c.accent} />
            </PressableScale>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 60 }}>
        {hasRoute ? (
          <View style={{ height: 260, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}>
            <RouteMap route={a.route!} style={{ flex: 1 }} />
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          {!hasRoute ? <IconTile name={TYPE_ICON[a.type]} size={52} /> : null}
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="title2" selectable>
              {displayTitle(a)}
            </Txt>
            <Txt variant="subhead" tone="secondary">
              {t('activityScreen.when', { day: weekday(new Date(a.startedAt)), date: shortDate(a.startedAt), time: time(a.startedAt) })} · {SOURCE_LABEL[a.source]}
            </Txt>
          </View>
        </View>

        <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m, rowGap: space.l }}>
          {cells.map(([k, v]) => (
            <View key={k} style={{ width: cellW, gap: 2 }}>
              <Txt variant="label" tone="tertiary" numberOfLines={1}>
                {k}
              </Txt>
              <Txt variant="statM" numberOfLines={1} adjustsFontSizeToFit selectable>
                {v}
              </Txt>
            </View>
          ))}
        </Card>

        <View style={{ flexDirection: 'row', gap: space.m }}>
          {[
            hasRoute ? { icon: 'replay' as const, label: t('activityScreen.replay3d'), go: () => router.push(`/replay/${a.id}`) } : null,
            { icon: 'share' as const, label: t('common.share'), go: () => router.push({ pathname: '/share', params: { activity: a.id } }) },
            a.distanceM > 400 && a.type !== 'stairs' ? { icon: 'people' as const, label: t('activityScreen.ghost'), go: () => router.push({ pathname: '/run/setup', params: { ghost: a.id } }) } : null,
          ]
            .filter((x) => !!x)
            .map((x) => (
              <PressableScale
                key={x.label}
                onPress={x.go}
                accessibilityLabel={x.label}
                style={{ flex: 1, alignItems: 'center', gap: space.s, paddingVertical: space.l, borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}
              >
                <Icon name={x.icon} size={20} color={c.accent} />
                <Txt variant="footnote" weight="600">
                  {x.label}
                </Txt>
              </PressableScale>
            ))}
        </View>

        {l && a.credit > 0 ? (
          <Card onPress={() => router.push(`/landmark/${l.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.l, backgroundColor: c.night }}>
            <LandmarkArt landmark={l} progress={1} height={64} width={72} base="#2A2A2A" />
            <View style={{ flex: 1 }}>
              <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.6)' }}>
                {t('activityScreen.contribution')}
              </Txt>
              <Txt variant="title3" tone="white">
                {t('activityScreen.creditOn', { m: meters(a.credit, units), name: l.name })}
              </Txt>
            </View>
            <Icon name="chevronRight" size={14} color="rgba(255,255,255,0.4)" />
          </Card>
        ) : null}

        {a.ghost ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <IconTile name="people" size={40} />
            <View style={{ flex: 1 }}>
              <Txt variant="headline">{a.ghost.won ? t('activityScreen.ghostWon') : t('activityScreen.ghostLost')}</Txt>
              <Txt variant="footnote" tone="secondary">
                {ghostOf ? t('activityScreen.ghostAgainst', { title: displayTitle(ghostOf), date: shortDate(ghostOf.startedAt) }) : t('activityScreen.ghostSelf')}
              </Txt>
            </View>
          </Card>
        ) : null}

        <Card onPress={() => router.push({ pathname: '/photos/[id]', params: { id: a.id } })} style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="label" tone="tertiary" style={{ flex: 1 }}>
              {t('activityScreen.photos')}
            </Txt>
            <Icon name="chevronRight" size={13} color={c.tertiaryLabel} weight="bold" />
          </View>
          {a.photos?.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
              {a.photos.map((p) => (
                <Image key={p.id} source={{ uri: p.uri }} style={{ width: 64, height: 64, borderRadius: radius.tag }} contentFit="cover" recyclingKey={p.id} />
              ))}
            </ScrollView>
          ) : (
            <Txt variant="subhead" tone="secondary">
              {t('activityScreen.photosHint')}
            </Txt>
          )}
        </Card>

        <Card onPress={() => router.push({ pathname: '/gear/pick', params: { activity: a.id } })} style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="label" tone="tertiary" style={{ flex: 1 }}>
              {t('activityScreen.gear')}
            </Txt>
            <Icon name="chevronRight" size={13} color={c.tertiaryLabel} weight="bold" />
          </View>
          {gearUsed.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {gearUsed.map((g) => (
                <Chip key={g.id} label={g.name} icon={GEAR_KIND_ICON[g.kind]} />
              ))}
            </View>
          ) : (
            <Txt variant="subhead" tone="secondary">
              {t('activityScreen.gearHint')}
            </Txt>
          )}
          {a.device ? (
            <Txt variant="footnote" tone="tertiary">
              {t('activityScreen.recordedBy', { device: a.device })}
            </Txt>
          ) : null}
        </Card>

        {a.hr ? <HeartRateCard hr={a.hr} width={width - space.l * 4} maxHr={maxHr} /> : null}
        {a.dynamics ? <DynamicsCard d={a.dynamics} /> : null}
        <BestEffortsCard a={a} units={units} />

        {hasRoute && a.route!.some((p) => p.alt != null) ? (
          <View style={{ gap: space.m }}>
            <SectionHeader title={t('activityScreen.elevation')} />
            <Card>
              <ElevationChart route={a.route!} width={width - space.l * 4} />
            </Card>
          </View>
        ) : null}

        {splits.length > 1 ? (
          <View style={{ gap: space.m }}>
            <SectionHeader title={t('activityScreen.splits')} />
            <Card style={{ gap: space.m }}>
              <View style={{ flexDirection: 'row' }}>
                <Txt variant="label" tone="tertiary" style={{ width: 36 }}>
                  {units === 'imperial' ? 'MI' : 'KM'}
                </Txt>
                <Txt variant="label" tone="tertiary" style={{ flex: 1 }}>
                  {t('activityScreen.paceCol')}
                </Txt>
                <Txt variant="label" tone="tertiary" style={{ width: 52, textAlign: 'right' }}>
                  {t('activityScreen.elevCol')}
                </Txt>
              </View>
              {splits.map((s) => {
                const ratio = fastest / (s.durationSec / Math.max(1, s.meters));
                const isBest = Math.abs(ratio - 1) < 1e-6;
                return (
                  <View key={s.index} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Txt mono variant="subhead" style={{ width: 36 }}>
                      {s.meters < 950 ? num(distanceValue(s.meters, units), 1, false) : s.index}
                    </Txt>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                      <View style={{ flex: 1, height: 22, justifyContent: 'center' }}>
                        <View style={{ width: `${Math.max(12, ratio * 100)}%`, height: 22, borderRadius: radius.tag, backgroundColor: isBest ? c.accent : c.accentSoft, justifyContent: 'center', paddingHorizontal: space.s }}>
                          <Txt mono variant="caption" weight="700" style={{ color: isBest ? c.onAccent : c.accent }}>
                            {pace(s.durationSec, s.meters, units)}
                          </Txt>
                        </View>
                      </View>
                    </View>
                    <Txt mono variant="subhead" tone="secondary" style={{ width: 52, textAlign: 'right' }}>
                      {altitude(s.elevGainM, units)}
                    </Txt>
                  </View>
                );
              })}
            </Card>
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}
