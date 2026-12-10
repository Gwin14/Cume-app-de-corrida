import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { AccentTitle, Button, Card, Chip, Divider, Group, Icon, Kicker, ListRow, Photo, PressableScale, Toggle, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { activityPhoto, landmarkPhoto } from '@/data/photos';
import { distLabel, duration, meters, relativeDay } from '@/domain/format';
import { isVertical, nextCheckpointIndex } from '@/domain/journey';
import type { ActivityType } from '@/domain/types';
import { isExpoGo, isSimulator } from '@/services/env';
import { tracker, type RunMode } from '@/services/tracker';
import { useActivities } from '@/store/activities';
import { useCurrentJourney } from '@/store/journey';
import { SCALE_M_PER_KM, useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

const TYPES: ActivityType[] = ['run', 'walk', 'hike', 'treadmill', 'stairs'];
type ModeKind = RunMode['kind'];
const MODES: { kind: ModeKind; label: string }[] = [
  { kind: 'free', label: 'Livre' },
  { kind: 'distance', label: 'Distância' },
  { kind: 'time', label: 'Tempo' },
  { kind: 'intervals', label: 'Intervalado' },
  { kind: 'ghost', label: 'Fantasma' },
];
const DISTANCES = [1000, 3000, 5000, 10000, 21097];
const TIMES = [15, 20, 30, 45, 60];
const INTERVALS = [
  { id: 'a', label: 'Primeiros passos', desc: '1 min correndo · 1 min caminhando · 8x', runSec: 60, walkSec: 60, reps: 8 },
  { id: 'b', label: 'Ganhando fôlego', desc: '2 min correndo · 1 min caminhando · 6x', runSec: 120, walkSec: 60, reps: 6 },
  { id: 'c', label: 'Ritmo de cume', desc: '4 min forte · 2 min leve · 5x', runSec: 240, walkSec: 120, reps: 5 },
];

export default function RunSetup() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ ghost?: string }>();
  const p = useProfile();
  const items = useActivities((s) => s.items);
  const jp = useCurrentJourney();
  const l = getLandmark(jp?.id);
  const activeJourney = l && jp && !jp.completedAt ? { l, jp } : null;

  const ghostSource = params.ghost ? items.find((a) => a.id === params.ghost) : undefined;
  const [type, setType] = useState<ActivityType>(ghostSource?.type ?? (p.activity === 'walk' ? 'walk' : 'run'));
  const [mode, setMode] = useState<ModeKind>(ghostSource ? 'ghost' : 'free');
  const [distance, setDistance] = useState(5000);
  const [minutes, setMinutes] = useState(30);
  const [intervalId, setIntervalId] = useState(INTERVALS[0].id);
  const [ghostId, setGhostId] = useState<string | undefined>(ghostSource?.id);

  const ghosts = useMemo(() => items.filter((a) => a.durationSec > 120 && a.distanceM > 400 && a.type !== 'stairs').slice(0, 6), [items]);

  const status = tracker.state.status;
  if (status === 'running' || status === 'paused') return <Redirect href="/run/live" />;

  const perKm = activeJourney && isVertical(activeJourney.l) ? `Cada km aqui vale +${SCALE_M_PER_KM[p.scale]} m de subida` : 'Cada metro percorrido avança na travessia';
  const ni = activeJourney ? nextCheckpointIndex(activeJourney.l, activeJourney.jp.progress) : -1;
  const next = activeJourney && ni >= 0 ? activeJourney.l.checkpoints[ni] : undefined;

  const canStart = mode !== 'ghost' || !!ghostId;
  const start = () => {
    const iv = INTERVALS.find((x) => x.id === intervalId)!;
    const m: RunMode =
      mode === 'distance'
        ? { kind: 'distance', meters: distance }
        : mode === 'time'
          ? { kind: 'time', seconds: minutes * 60 }
          : mode === 'intervals'
            ? { kind: 'intervals', runSec: iv.runSec, walkSec: iv.walkSec, reps: iv.reps }
            : mode === 'ghost' && ghostId
              ? { kind: 'ghost', activityId: ghostId }
              : { kind: 'free' };
    tracker.pending = { type, mode: m, simulate: p.simulateGps || isSimulator };
    router.replace('/run/live');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <View style={{ paddingTop: insets.top + space.s, paddingHorizontal: space.l, paddingBottom: space.s, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Kicker>Nova atividade</Kicker>
        <PressableScale
          onPress={() => router.back()}
          accessibilityLabel="Fechar"
          hitSlop={10}
          scaleTo={0.9}
          style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={14} color={c.label} weight="bold" />
        </PressableScale>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.l, paddingTop: space.s, gap: space.xl, paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <AccentTitle text={'Bora\n*subir?*'} variant="hero" />
        {activeJourney ? (
          <Photo source={landmarkPhoto(activeJourney.l)} style={{ height: 150, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }} fade={0.95} fadeFrom={0} top={0}>
            <View style={{ flex: 1, justifyContent: 'flex-end', padding: space.l, gap: 4 }}>
              <Kicker>Rumo ao topo</Kicker>
              <Txt variant="title2" numberOfLines={1}>
                {activeJourney.l.name}
              </Txt>
              <Txt variant="footnote" tone="secondary" numberOfLines={2}>
                {perKm}
                {next ? `. Próximo marco em ${meters(next.at - activeJourney.jp.progress, p.units)}.` : '.'}
              </Txt>
            </View>
          </Photo>
        ) : null}

        <View style={{ gap: space.m }}>
          <Txt variant="label" tone="tertiary">
            Tipo
          </Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.m }}>
            {TYPES.map((t) => {
              const on = type === t;
              return (
                <PressableScale
                  key={t}
                  onPress={() => setType(t)}
                  haptic="selection"
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={TYPE_LABEL[t]}
                  style={{ width: 118, height: 150, borderRadius: radius.tile + 4, borderCurve: 'continuous', overflow: 'hidden', borderWidth: on ? 2.5 : StyleSheet.hairlineWidth, borderColor: on ? c.accent : c.hairline }}
                >
                  <Photo source={activityPhoto(t)} style={{ flex: 1 }} fade={0.9} fadeFrom={0.2} top={0} tint={on}>
                    <View style={{ flex: 1, justifyContent: 'space-between', padding: space.m }}>
                      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : 'rgba(0,0,0,0.45)' }}>
                        <Icon name={on ? 'check' : TYPE_ICON[t]} size={14} color={on ? c.onAccent : '#FFFFFF'} weight="bold" />
                      </View>
                      <Txt variant="headline" numberOfLines={1}>
                        {TYPE_LABEL[t]}
                      </Txt>
                    </View>
                  </Photo>
                </PressableScale>
              );
            })}
          </ScrollView>
          {type === 'treadmill' ? (
            <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs }}>
              Na esteira usamos o pedômetro do celular. Você pode ajustar a distância durante a atividade.
            </Txt>
          ) : type === 'stairs' ? (
            <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs }}>
              O barômetro mede cada metro subido. Nas escadas, a subida conta direto na sua montanha.
            </Txt>
          ) : null}
        </View>

        <View style={{ gap: space.m }}>
          <Txt variant="label" tone="tertiary">
            Objetivo
          </Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
            {MODES.map((m) => (
              <Chip key={m.kind} label={m.label} selected={mode === m.kind} onPress={() => setMode(m.kind)} />
            ))}
          </ScrollView>

          {mode === 'free' ? (
            <Card>
              <Txt variant="callout" tone="secondary">
                Sem meta: vá no seu ritmo e finalize quando quiser. A gente avisa a cada {p.units === 'imperial' ? 'milha' : 'quilômetro'}.
              </Txt>
            </Card>
          ) : null}
          {mode === 'distance' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {DISTANCES.map((d) => (
                <Chip key={d} label={d === 21097 ? 'Meia (21,1 km)' : distLabel(d, p.units, 0)} selected={distance === d} onPress={() => setDistance(d)} />
              ))}
            </View>
          ) : null}
          {mode === 'time' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {TIMES.map((t) => (
                <Chip key={t} label={`${t} min`} selected={minutes === t} onPress={() => setMinutes(t)} />
              ))}
            </View>
          ) : null}
          {mode === 'intervals' ? (
            <Group>
              {INTERVALS.map((iv, i) => (
                <View key={iv.id}>
                  <ListRow
                    title={iv.label}
                    subtitle={iv.desc}
                    onPress={() => setIntervalId(iv.id)}
                    chevron={false}
                    right={intervalId === iv.id ? <Icon name="checkCircle" size={20} color={c.accent} /> : <View style={{ width: 20 }} />}
                  />
                  {i < INTERVALS.length - 1 ? <Divider inset={space.l} /> : null}
                </View>
              ))}
            </Group>
          ) : null}
          {mode === 'ghost' ? (
            ghosts.length ? (
              <Group footer="Seu fantasma refaz o percurso no mesmo tempo. A voz avisa se você está à frente ou atrás.">
                {ghosts.map((a, i) => (
                  <View key={a.id}>
                    <ListRow
                      icon={TYPE_ICON[a.type]}
                      title={a.title}
                      subtitle={`${distLabel(a.distanceM, p.units)} em ${duration(a.durationSec)} · ${relativeDay(a.startedAt)}`}
                      onPress={() => setGhostId(a.id)}
                      chevron={false}
                      right={ghostId === a.id ? <Icon name="checkCircle" size={20} color={c.accent} /> : <View style={{ width: 20 }} />}
                    />
                    {i < ghosts.length - 1 ? <Divider inset={58} /> : null}
                  </View>
                ))}
              </Group>
            ) : (
              <Card>
                <Txt variant="callout" tone="secondary">
                  Corra contra você mesmo: depois da sua primeira atividade, ela vira um fantasma para você bater.
                </Txt>
              </Card>
            )
          ) : null}
        </View>

        <Group>
          <ListRow
            icon="speaker"
            title="Treinador de voz"
            subtitle="Parciais, marcos e incentivo"
            right={<Toggle value={p.voice.enabled} onValueChange={(v) => p.set({ voice: { ...p.voice, enabled: v } })} />}
          />
          <Divider inset={58} />
          <ListRow
            icon="location"
            title="GPS simulado"
            subtitle={isSimulator ? 'Ligado automaticamente no simulador' : isExpoGo ? 'Útil para testar sem sair de casa' : 'Para testar o app parado'}
            right={<Toggle value={p.simulateGps || isSimulator} disabled={isSimulator} onValueChange={(v) => p.set({ simulateGps: v })} />}
          />
        </Group>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), backgroundColor: c.groupedBackground }}>
        <Button label="Iniciar" size="lg" arrow haptic="medium" disabled={!canStart} onPress={start} />
      </View>
    </View>
  );
}
