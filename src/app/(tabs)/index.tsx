import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityRow } from '@/components/activity/ActivityRow';
import { QuestList } from '@/components/journey/QuestList';
import { StreakPill } from '@/components/journey/StreakPill';
import { WeekStrip } from '@/components/journey/WeekStrip';
import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Button, Card, Icon, PressableScale, ProgressBar, Ring, SectionHeader, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { daysUntil, distLabel, meters, num, partOfDayGreeting, pct } from '@/domain/format';
import { todayActivities } from '@/domain/gamification';
import { etaLabel, kmForUnits, nextCheckpointIndex } from '@/domain/journey';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useCurrentJourney, useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

export default function JourneyScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const name = useProfile((s) => s.name);
  const units = useProfile((s) => s.units);
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const dailyGoal = useProfile((s) => s.dailyGoal);
  const items = useActivities((s) => s.items);
  const quests = useGame((s) => s.quests);
  const oxygenDays = useGame((s) => s.oxygenUsedDays);
  const carryKm = useJourney((s) => s.carryKm);
  const jp = useCurrentJourney();
  const l = getLandmark(jp?.id);
  const active = l && jp && !jp.completedAt;

  const today = useMemo(() => todayActivities(items), [items]);
  const todayM = today.reduce((s, a) => s + a.distanceM, 0);
  const todaySec = today.reduce((s, a) => s + a.durationSec, 0);
  const goalP = dailyGoal.kind === 'distance' ? todayM / dailyGoal.value : todaySec / 60 / dailyGoal.value;
  const sky: [string, string] = c.scheme === 'dark' ? ['#000000', '#141A23'] : ['#F2F2F7', '#FBEEE3'];

  const progress = l && jp ? Math.min(1, jp.progress / l.total) : 0;
  const ni = l && jp ? nextCheckpointIndex(l, jp.progress) : -1;
  const next = l && ni >= 0 ? l.checkpoints[ni] : undefined;
  const remainingToNext = next && jp ? Math.max(0, next.at - jp.progress) : 0;
  const remainingKm = l && jp ? kmForUnits(l.total - jp.progress, l, scale) : 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.groupedBackground }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
      showsVerticalScrollIndicator={false}
    >
      {/* hero */}
      <View>
        {l && jp ? (
          <LandmarkScene landmark={l} progress={progress} height={Math.min(500, width * 1.18)} sky={sky} shiftY={0.12} />
        ) : (
          <View style={{ height: Math.min(420, width), backgroundColor: sky[1] }} />
        )}
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: insets.top + space.s, left: space.l, right: space.l, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Txt variant="subhead" tone="secondary" weight="600">
            {partOfDayGreeting(name)}
          </Txt>
          <StreakPill />
        </View>
        {l && jp ? (
          <PressableScale
            onPress={() => router.push(`/landmark/${l.id}`)}
            scaleTo={0.98}
            style={{ position: 'absolute', left: space.l, top: insets.top + 56 }}
            accessibilityLabel={`${l.name}, ${pct(progress)} concluído`}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Txt variant="title1">{l.name}</Txt>
              <Icon name="chevronRight" size={15} color={c.tertiaryLabel} weight="bold" />
            </View>
            <Txt variant="subhead" tone="secondary">
              {l.place}
            </Txt>
          </PressableScale>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: space.l, gap: space.xl, marginTop: -space.l }}>
        {/* progress card */}
        {active && l && jp ? (
          <Card style={{ gap: space.m }} onPress={() => router.push(`/landmark/${l.id}`)}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <Txt variant="title1" tabular>
                  {meters(jp.progress, units)}
                </Txt>
                <Txt variant="footnote" tone="secondary">
                  de {meters(l.total, units)} · faltam ≈ {num(remainingKm, remainingKm < 10 ? 1 : 0)} km
                </Txt>
              </View>
              <Txt variant="title2" tone="accent" tabular>
                {pct(progress)}
              </Txt>
            </View>
            <ProgressBar value={progress} height={10} />
            {jp.deadline ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="swords" size={13} color={c.accent} />
                <Txt variant="footnote" tone="secondary">
                  {jp.challenger ? `Desafio de ${jp.challenger}` : 'Desafio'} · {daysUntil(jp.deadline) > 0 ? `faltam ${daysUntil(jp.deadline)} ${daysUntil(jp.deadline) === 1 ? 'dia' : 'dias'}` : 'prazo encerrado'}
                </Txt>
              </View>
            ) : null}
            {next ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, marginTop: space.xs }}>
                <View style={{ width: 36, height: 36, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="flag" size={17} color={c.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="caption" tone="secondary">
                    PRÓXIMO MARCO · {etaLabel(kmForUnits(remainingToNext, l, scale), weeklyKm)}
                  </Txt>
                  <Txt variant="headline" numberOfLines={1}>
                    {next.name}
                  </Txt>
                </View>
                <Txt variant="headline" tone="accent" tabular>
                  {meters(remainingToNext, units)}
                </Txt>
              </View>
            ) : null}
          </Card>
        ) : (
          <Card style={{ gap: space.m }}>
            <Txt variant="title2">{l && jp?.completedAt ? `Você conquistou ${l.name}!` : 'Escolha sua próxima montanha'}</Txt>
            <Txt variant="callout" tone="secondary">
              {carryKm > 0
                ? `Você tem ${num(carryKm, 1)} km guardados de sobra — eles entram direto na próxima jornada.`
                : 'Montanhas, arranha-céus, monumentos e travessias reais esperando por você.'}
            </Txt>
            <Button label="Explorar cumes" icon="flag" onPress={() => router.push('/summits')} />
          </Card>
        )}

        {/* primary action */}
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Button label="Iniciar atividade" icon="play" haptic="medium" style={{ flex: 1 }} onPress={() => router.push('/run/setup')} />
          <PressableScale
            onPress={() => router.push('/import')}
            haptic="light"
            accessibilityLabel="Importar atividades"
            style={{ width: 56, height: 56, borderRadius: radius.pill, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="download" size={20} color={c.accent} />
          </PressableScale>
        </View>

        {/* today */}
        <View style={{ gap: space.m }}>
          <SectionHeader title="Hoje" />
          <Card style={{ gap: space.l }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
              <Ring value={Math.min(1, goalP)} size={64} stroke={8}>
                <Icon name={goalP >= 1 ? 'check' : 'target'} size={20} color={goalP >= 1 ? c.accent : c.secondaryLabel} weight="bold" />
              </Ring>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="caption" tone="secondary">
                  META DIÁRIA
                </Txt>
                <Txt variant="title3" tabular>
                  {dailyGoal.kind === 'distance'
                    ? `${distLabel(todayM, units, 1)} de ${distLabel(dailyGoal.value, units, 1)}`
                    : `${Math.floor(todaySec / 60)} de ${dailyGoal.value} min`}
                </Txt>
                <Txt variant="footnote" tone="secondary">
                  {goalP >= 1 ? 'Meta batida. Sequência garantida hoje!' : 'Bata a meta para manter a chama acesa.'}
                </Txt>
              </View>
            </View>
            <WeekStrip items={items} oxygenDays={oxygenDays} />
          </Card>
          {quests ? (
            <Card style={{ gap: space.l }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Txt variant="headline">Missões do dia</Txt>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name="oxygen" size={13} color={c.oxygen} />
                  <Txt variant="footnote" tone="secondary">
                    {quests.rewarded ? 'Bônus recebido' : 'Complete as 3: +1 oxigênio'}
                  </Txt>
                </View>
              </View>
              <QuestList items={quests.items} />
            </Card>
          ) : null}
        </View>

        {/* recent */}
        {items.length ? (
          <View style={{ gap: space.m }}>
            <SectionHeader title="Última atividade" action="Ver todas" onAction={() => router.push('/activities')} />
            <ActivityRow activity={items[0]} card />
          </View>
        ) : (
          <Card style={{ gap: space.s, alignItems: 'flex-start' }}>
            <Txt variant="headline">Ainda sem atividades</Txt>
            <Txt variant="callout" tone="secondary">
              Comece uma corrida ou caminhada aqui, ou importe do Apple Saúde, Health Connect, Strava (GPX) e outros.
            </Txt>
          </Card>
        )}
      </View>
    </ScrollView>
  );
}
