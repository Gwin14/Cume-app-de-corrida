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
import { distLabel, duration, meters, pace, paceUnit, shortDate, time, weekday } from '@/domain/format';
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
        <Txt tone="secondary">Atividade não encontrada.</Txt>
      </View>
    );
  }

  const hasRoute = !!a.route && a.route.length > 4;
  const more = () =>
    showActions(a.title, [
      { label: 'Compartilhar', onPress: () => router.push({ pathname: '/share', params: { activity: a.id } }) },
      ...(a.distanceM > 400 && a.type !== 'stairs' ? [{ label: 'Correr contra este fantasma', onPress: () => router.push({ pathname: '/run/setup', params: { ghost: a.id } }) }] : []),
      {
        label: 'Apagar atividade',
        destructive: true,
        onPress: () =>
          Alert.alert('Apagar atividade?', a.credit > 0 && l ? `Os ${meters(a.credit, units)} que ela somou no ${l.name} também saem da jornada.` : 'Essa ação não pode ser desfeita.', [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Apagar',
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
    ['Distância', distLabel(a.distanceM, units)],
    ['Tempo', duration(a.durationSec)],
    [`Ritmo médio ${paceUnit(units)}`, a.type === 'stairs' ? '—' : pace(a.durationSec, a.distanceM, units)],
    ['Elevação', `${Math.round(a.elevationGainM)} m`],
    ['Calorias', a.calories ? `${Math.round(a.calories)} kcal` : '—'],
    ['Na jornada', a.credit > 0 ? `+${meters(a.credit, units)}` : '—'],
    ...(a.hr ? ([['FC média', `${a.hr.avg} bpm`]] as [string, string][]) : []),
    ...(a.steps && a.durationSec > 60 && a.type !== 'stairs'
      ? ([
          ['Cadência', `${Math.round(a.steps / (a.durationSec / 60))} spm`],
          ['Passos', a.steps.toLocaleString('pt-BR')],
        ] as [string, string][])
      : []),
    ...(a.pauses?.length ? ([['Parado', duration(a.pauses.reduce((t, p) => t + (p.to - p.from), 0) / 1000)]] as [string, string][]) : []),
  ];
  const cellW = (width - space.l * 2 - space.l * 2 - space.m * 2) / 3;

  return (
    <>
      <Stack.Screen
        options={{
          title: TYPE_LABEL[a.type],
          headerRight: () => (
            <PressableScale onPress={more} hitSlop={10} scaleTo={0.9} accessibilityLabel="Mais ações" style={{ padding: 6 }}>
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
              {a.title}
            </Txt>
            <Txt variant="subhead" tone="secondary">
              {weekday(new Date(a.startedAt))}, {shortDate(a.startedAt)} às {time(a.startedAt)} · {SOURCE_LABEL[a.source]}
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
            hasRoute ? { icon: 'replay' as const, label: 'Replay 3D', go: () => router.push(`/replay/${a.id}`) } : null,
            { icon: 'share' as const, label: 'Compartilhar', go: () => router.push({ pathname: '/share', params: { activity: a.id } }) },
            a.distanceM > 400 && a.type !== 'stairs' ? { icon: 'people' as const, label: 'Fantasma', go: () => router.push({ pathname: '/run/setup', params: { ghost: a.id } }) } : null,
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
                CONTRIBUIÇÃO PARA A JORNADA
              </Txt>
              <Txt variant="title3" tone="white">
                +{meters(a.credit, units)} no {l.name}
              </Txt>
            </View>
            <Icon name="chevronRight" size={14} color="rgba(255,255,255,0.4)" />
          </Card>
        ) : null}

        {a.ghost ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <IconTile name="people" size={40} />
            <View style={{ flex: 1 }}>
              <Txt variant="headline">{a.ghost.won ? 'Você venceu o fantasma' : 'O fantasma venceu desta vez'}</Txt>
              <Txt variant="footnote" tone="secondary">
                {ghostOf ? `Contra ${ghostOf.title.toLowerCase()} de ${shortDate(ghostOf.startedAt)}` : 'Corrida contra você mesmo'}
              </Txt>
            </View>
          </Card>
        ) : null}

        <Card onPress={() => router.push({ pathname: '/photos/[id]', params: { id: a.id } })} style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="label" tone="tertiary" style={{ flex: 1 }}>
              FOTOS DO REPLAY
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
              Adicione fotos: o Cume sugere as que você tirou durante a atividade.
            </Txt>
          )}
        </Card>

        <Card onPress={() => router.push({ pathname: '/gear/pick', params: { activity: a.id } })} style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="label" tone="tertiary" style={{ flex: 1 }}>
              EQUIPAMENTOS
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
              Toque para marcar tênis, relógio e outros.
            </Txt>
          )}
          {a.device ? (
            <Txt variant="footnote" tone="tertiary">
              Gravado por {a.device}
            </Txt>
          ) : null}
        </Card>

        {a.hr ? <HeartRateCard hr={a.hr} width={width - space.l * 4} maxHr={maxHr} /> : null}
        {a.dynamics ? <DynamicsCard d={a.dynamics} /> : null}
        <BestEffortsCard a={a} units={units} />

        {hasRoute && a.route!.some((p) => p.alt != null) ? (
          <View style={{ gap: space.m }}>
            <SectionHeader title="Elevação" />
            <Card>
              <ElevationChart route={a.route!} width={width - space.l * 4} />
            </Card>
          </View>
        ) : null}

        {splits.length > 1 ? (
          <View style={{ gap: space.m }}>
            <SectionHeader title="Parciais" />
            <Card style={{ gap: space.m }}>
              <View style={{ flexDirection: 'row' }}>
                <Txt variant="label" tone="tertiary" style={{ width: 36 }}>
                  {units === 'imperial' ? 'MI' : 'KM'}
                </Txt>
                <Txt variant="label" tone="tertiary" style={{ flex: 1 }}>
                  RITMO
                </Txt>
                <Txt variant="label" tone="tertiary" style={{ width: 52, textAlign: 'right' }}>
                  ELEV.
                </Txt>
              </View>
              {splits.map((s) => {
                const ratio = fastest / (s.durationSec / Math.max(1, s.meters));
                const isBest = Math.abs(ratio - 1) < 1e-6;
                return (
                  <View key={s.index} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Txt mono variant="subhead" style={{ width: 36 }}>
                      {s.meters < 950 ? `${(s.meters / 1000).toFixed(1).replace('.', ',')}` : s.index}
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
                      {Math.round(s.elevGainM)} m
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
