import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RouteThumb } from '@/components/activity/RouteThumb';
import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Annotation, Button, CountUp, DotGrid, Icon, Kicker, ProgressBar, Ring, Scribble, Stat, Txt } from '@/components/ui';
import type { IconName } from '@/components/ui/Icon';
import { getLandmark } from '@/data/landmarks';
import { useRewards, type Reward } from '@/domain/engine';
import { distLabel, duration, durationWords, meters, num, pace, paceUnit, plural, shortDate, time } from '@/domain/format';
import { ACHIEVEMENT_BY_ID } from '@/domain/gamification';
import { isVertical, kmForUnits } from '@/domain/journey';
import { useActivities } from '@/store/activities';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { easeOut, easePop, radius, space, useColors } from '@/theme';

const W60 = 'rgba(255,255,255,0.62)';
const SKY_TOP = '#000000';

type Step =
  | { kind: 'progress'; r: Extract<Reward, { kind: 'progress' }>; checkpoints: number[] }
  | { kind: 'summit'; landmarkId: string }
  | { kind: 'streak'; from: number; to: number }
  | { kind: 'goals'; daily: boolean; quests: string[]; all?: { oxygenEarned: boolean } }
  | { kind: 'awards'; achievements: string[]; rank?: { level: number; title: string }; prs: { label: string; timeSec: number }[] }
  | { kind: 'stats' };

function buildSteps(rewards: Reward[]): Step[] {
  const steps: Step[] = [];
  for (const r of rewards) {
    if (r.kind === 'progress' && r.credit > 0)
      steps.push({ kind: 'progress', r, checkpoints: rewards.filter((x): x is Extract<Reward, { kind: 'checkpoint' }> => x.kind === 'checkpoint' && x.landmarkId === r.landmarkId).map((x) => x.index) });
  }
  for (const r of rewards) if (r.kind === 'summit') steps.push({ kind: 'summit', landmarkId: r.landmarkId });
  const streak = rewards.find((r) => r.kind === 'streak');
  if (streak && streak.kind === 'streak') steps.push({ kind: 'streak', from: streak.from, to: streak.to });
  const daily = rewards.some((r) => r.kind === 'dailyGoal');
  const quests = rewards.flatMap((r) => (r.kind === 'quest' ? [r.title] : []));
  const all = rewards.find((r) => r.kind === 'questsAll');
  if (daily || quests.length) steps.push({ kind: 'goals', daily, quests, all: all && all.kind === 'questsAll' ? { oxygenEarned: all.oxygenEarned } : undefined });
  const achievements = rewards.flatMap((r) => (r.kind === 'achievement' ? [r.id] : []));
  const rank = rewards.find((r) => r.kind === 'rank');
  const prs = rewards.flatMap((r) => (r.kind === 'pr' ? [{ label: r.label, timeSec: r.timeSec }] : []));
  if (achievements.length || rank || prs.length) steps.push({ kind: 'awards', achievements, rank: rank && rank.kind === 'rank' ? rank : undefined, prs });
  steps.push({ kind: 'stats' });
  return steps;
}

/* ------------------------------ steps ------------------------------ */

function ProgressStep({ step, height }: { step: Extract<Step, { kind: 'progress' }>; height: number }) {
  const c = useColors();
  const units = useProfile((s) => s.units);
  const scale = useProfile((s) => s.scale);
  const l = getLandmark(step.r.landmarkId)!;
  const vertical = isVertical(l);
  const from = step.r.from / l.total;
  const to = step.r.to / l.total;
  const remaining = l.total - step.r.to;
  return (
    <View style={{ flex: 1 }}>
      <LandmarkScene
        landmark={l}
        from={from}
        progress={to}
        height={step.checkpoints.length ? height * 0.8 : height}
        sky={[SKY_TOP, c.night]}
        onFilled={() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)}
      />
      <View style={{ paddingHorizontal: space.xl, gap: space.l, marginTop: -space.xxl }}>
        <Animated.View entering={FadeInDown.duration(500).delay(300)} style={{ gap: space.xs }}>
          <Kicker>{vertical ? 'Você subiu' : 'Você avançou'}</Kicker>
          <CountUp
            to={Math.max(0, step.r.to - step.r.from)}
            delay={550}
            duration={1600}
            format={(n) => `+${meters(n, units)}`}
            mono
            weight="700"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ fontSize: 72, lineHeight: 80, color: '#FFFFFF', letterSpacing: -4 }}
          />
          <Txt variant="body" style={{ color: W60 }}>
            {step.r.to >= l.total
              ? `Você chegou ao topo do ${l.name}!`
              : `no ${l.name}. Faltam ${meters(remaining, units)} (≈ ${num(kmForUnits(remaining, l, scale), 1)} km).`}
          </Txt>
        </Animated.View>
        <ProgressBar value={to} from={from} delay={550} duration={1600} track="rgba(255,255,255,0.12)" height={6} />
        {step.checkpoints.length ? (
          <View style={{ gap: space.s }}>
            {step.checkpoints.slice(0, 2).map((i, k) => (
              <Animated.View
                key={i}
                entering={FadeInDown.duration(380).easing(easeOut).delay(1700 + k * 220)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.nightSoft, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}
              >
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="flag" size={15} color={c.onAccent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="label" style={{ color: W60 }} numberOfLines={1}>
                    Novo marco · cartão-postal
                  </Txt>
                  <Txt variant="headline" tone="white" numberOfLines={1}>
                    {l.checkpoints[i].name}
                  </Txt>
                </View>
              </Animated.View>
            ))}
            {step.checkpoints.length > 2 ? (
              <Animated.View entering={FadeInDown.duration(380).easing(easeOut).delay(1700 + 2 * 220)}>
                <Txt variant="footnote" style={{ color: W60, paddingHorizontal: space.xs }}>
                  {`+ ${step.checkpoints.length - 2} ${plural(step.checkpoints.length - 2, 'outro marco', 'outros marcos')} nesta subida`}
                </Txt>
              </Animated.View>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function SummitStep({ id, height }: { id: string; height: number }) {
  const c = useColors();
  const units = useProfile((s) => s.units);
  const carryKm = useJourney((s) => s.carryKm);
  const l = getLandmark(id)!;
  useEffect(() => {
    const t = setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <LandmarkScene landmark={l} progress={1} height={height} sky={[SKY_TOP, c.night]} autoRotate />
      <View style={{ paddingHorizontal: space.xl, gap: space.m, alignItems: 'center', marginTop: -space.xxxl }}>
        <Animated.View entering={ZoomIn.duration(420).easing(easePop).delay(400)} style={{ alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute' }}>
            <Scribble kind="circle" width={150} height={110} delay={900} />
          </View>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: 'rgba(212,255,58,0.28)', boxShadow: '0 0 60px rgba(212,255,58,0.45)' }}>
            <Icon name="flag" size={32} color={c.onAccent} />
          </View>
        </Animated.View>
        <Animated.View entering={FadeInDown.duration(500).delay(700)} style={{ alignItems: 'center', gap: space.s }}>
          <Kicker>Cume conquistado</Kicker>
          <Txt variant="hero" tone="white" align="center">
            {l.name}
          </Txt>
          <Annotation rotate={-4}>você chegou lá!</Annotation>
          <Txt variant="body" style={{ color: W60 }} align="center">
            {meters(l.total, units)} conquistados passo a passo.
            {carryKm > 0 ? ` Os ${num(carryKm, 1)} km de sobra vão direto para a próxima jornada.` : ''}
          </Txt>
        </Animated.View>
      </View>
    </View>
  );
}

function StreakStep({ from, to }: { from: number; to: number }) {
  const c = useColors();
  const nextOxy = 7 - (to % 7);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, gap: space.l }}>
      <Animated.View entering={ZoomIn.duration(420).easing(easePop).delay(150)}>
        <Icon name="flame" size={132} color={c.accent} />
      </Animated.View>
      <CountUp
        to={to}
        from={from}
        delay={500}
        duration={700}
        format={(n) => `${Math.round(n)}`}
        mono
        weight="700"
        style={{ fontSize: 120, lineHeight: 128, color: '#FFFFFF', letterSpacing: -6 }}
      />
      <Animated.View entering={FadeInDown.duration(500).delay(700)} style={{ alignItems: 'center', gap: space.s }}>
        <Txt variant="title2" tone="white" align="center">
          {to === 1 ? 'Sua sequência começou!' : `${to} dias seguidos`}
        </Txt>
        <Txt variant="body" style={{ color: W60 }} align="center">
          {to === 1
            ? 'Volte amanhã para acender a chama de novo.'
            : nextOxy === 7
              ? 'Semana completa! Você ganhou um cilindro de oxigênio para proteger a sequência.'
              : `Mais ${nextOxy} ${plural(nextOxy, 'dia', 'dias')} e você ganha um cilindro de oxigênio.`}
        </Txt>
      </Animated.View>
      <Animated.View entering={FadeIn.duration(400).delay(900)} style={{ flexDirection: 'row', gap: space.s }}>
        {Array.from({ length: 7 }, (_, i) => {
          const filled = i < (to % 7 === 0 ? 7 : to % 7);
          return <View key={i} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: filled ? c.accent : 'rgba(255,255,255,0.1)' }} />;
        })}
      </Animated.View>
    </View>
  );
}

function Line({ icon, title, sub, delay, color }: { icon: IconName; title: string; sub?: string; delay: number; color?: string }) {
  const c = useColors();
  return (
    <Animated.View
      entering={FadeInDown.duration(380).easing(easeOut).delay(delay)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l, borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: c.nightSoft, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color ?? c.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={c.onAccent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="headline" tone="white">
          {title}
        </Txt>
        {sub ? (
          <Txt variant="footnote" style={{ color: W60 }}>
            {sub}
          </Txt>
        ) : null}
      </View>
    </Animated.View>
  );
}

function GoalsStep({ step }: { step: Extract<Step, { kind: 'goals' }> }) {
  const c = useColors();
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.m }}>
      <Animated.View entering={ZoomIn.duration(420).easing(easePop)} style={{ alignSelf: 'center', marginBottom: space.l }}>
        <Ring value={1} from={0} size={120} stroke={12} delay={250} track="rgba(255,255,255,0.12)">
          <Icon name="check" size={44} color={c.accent} weight="bold" />
        </Ring>
      </Animated.View>
      <Txt variant="hero" tone="white" align="center" style={{ marginBottom: space.l }}>
        {step.daily ? 'Meta do dia\nbatida!' : 'Missão\ncumprida!'}
      </Txt>
      {step.daily ? <Line icon="target" title="Meta diária" sub="Sua chama está protegida hoje." delay={500} /> : null}
      {step.quests.map((q, i) => (
        <Line key={q} icon="checkCircle" title={q} sub="Missão do dia" delay={650 + i * 180} />
      ))}
      {step.all ? (
        <Line
          icon="oxygen"
          color={c.oxygen}
          title={step.all.oxygenEarned ? '+1 cilindro de oxigênio' : 'Todas as missões!'}
          sub={step.all.oxygenEarned ? 'Ele salva sua sequência num dia sem atividade.' : 'Seu estoque de oxigênio já está cheio.'}
          delay={1200}
        />
      ) : null}
    </ScrollView>
  );
}

function AwardsStep({ step }: { step: Extract<Step, { kind: 'awards' }> }) {
  const c = useColors();
  const lines: { key: string; icon: IconName; title: string; sub: string; color?: string }[] = [
    ...(step.rank ? [{ key: 'rank', icon: 'mountain' as IconName, title: `Nível ${step.rank.level}: ${step.rank.title}`, sub: 'Você subiu de nível' }] : []),
    ...step.prs.map((p) => ({ key: p.label, icon: 'bolt' as IconName, title: `Recorde: ${p.label}`, sub: `Seu melhor tempo agora é ${duration(p.timeSec)}` })),
    ...step.achievements.flatMap((id) => {
      const a = ACHIEVEMENT_BY_ID[id];
      return a ? [{ key: id, icon: a.icon, title: a.title, sub: a.desc }] : [];
    }),
  ];
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.m }}>
      <Animated.View entering={ZoomIn.duration(420).easing(easePop)} style={{ alignSelf: 'center', marginBottom: space.m }}>
        <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 60px rgba(212,255,58,0.4)' }}>
          <Icon name="trophy" size={52} color={c.onAccent} />
        </View>
      </Animated.View>
      <Txt variant="hero" tone="white" align="center" style={{ marginBottom: space.l }}>
        {lines.length > 1 ? 'Novas\nmedalhas' : 'Nova\nmedalha'}
      </Txt>
      {lines.map((x, i) => (
        <Line key={x.key} icon={x.icon} color={x.color} title={x.title} sub={x.sub} delay={480 + i * 180} />
      ))}
    </ScrollView>
  );
}

function StatsStep({ ids }: { ids: string[] }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const all = useActivities((s) => s.items);
  const acts = useMemo(() => all.filter((a) => ids.includes(a.id)), [all, ids]);
  if (!acts.length) return null;
  const a = acts[0];
  const batch = acts.length > 1;
  const sum = acts.reduce((s, x) => ({ m: s.m + x.distanceM, sec: s.sec + x.durationSec, elev: s.elev + x.elevationGainM, credit: s.credit + x.credit, cal: s.cal + (x.calories ?? 0) }), { m: 0, sec: 0, elev: 0, credit: 0, cal: 0 });
  const cells: [string, string][] = [
    ['Tempo', batch ? durationWords(sum.sec) : duration(sum.sec)],
    [`Ritmo ${paceUnit(units)}`, pace(sum.sec, sum.m, units)],
    ['Elevação', `${Math.round(sum.elev)} m`],
    ['Na jornada', sum.credit > 0 ? `+${meters(sum.credit, units)}` : '—'],
    ['Calorias', sum.cal ? `${Math.round(sum.cal)} kcal` : '—'],
  ];
  const cellW = (width - space.xl * 2 - space.m) / 2;
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.xl }}>
      <Animated.View entering={FadeInDown.duration(400)} style={{ gap: space.s }}>
        <Kicker>{batch ? 'Importação concluída' : 'Atividade salva'}</Kicker>
        <Txt variant="largeTitle" tone="white">
          {batch ? `${acts.length} atividades` : a.title}
        </Txt>
        <Txt variant="label" style={{ color: W60 }}>
          {batch ? `De ${shortDate(acts[acts.length - 1].startedAt)} a ${shortDate(acts[0].startedAt)}` : `${shortDate(a.startedAt)}, ${time(a.startedAt)}`}
        </Txt>
      </Animated.View>
      <Animated.View entering={FadeInDown.duration(450).delay(120)}>
        <Txt mono weight="700" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 96, lineHeight: 100, color: '#FFFFFF', letterSpacing: -6 }}>
          {distLabel(sum.m, units).replace(/\s.*$/, '')}
          <Txt variant="statM" style={{ color: c.accent }}>
            {' '}
            {distLabel(sum.m, units).replace(/^\S+\s?/, '')}
          </Txt>
        </Txt>
      </Animated.View>
      {!batch && a.route && a.route.length > 4 ? (
        <Animated.View entering={FadeIn.duration(500).delay(150)} style={{ alignItems: 'center', borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: c.nightSoft, paddingVertical: space.l, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}>
          <DotGrid gap={14} opacity={0.1} />
          <RouteThumb route={a.route} width={width - space.xl * 4} height={170} stroke={4} />
        </Animated.View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {cells.filter(([, v]) => v !== '—').map(([k, v], i, arr) => (
          <Animated.View key={k} entering={FadeInDown.duration(400).delay(200 + i * 60)} style={{ width: arr.length % 2 && i === arr.length - 1 ? '100%' : cellW, padding: space.m, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.nightSoft, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}>
            <Stat label={k} value={v} size="S" tone={k === 'Na jornada' && v !== '—' ? 'accent' : undefined} />
          </Animated.View>
        ))}
      </View>
    </ScrollView>
  );
}

/* ------------------------------ screen ------------------------------ */

export default function Summary() {
  const { id, batch } = useLocalSearchParams<{ id: string; batch?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [snap] = useState(() => {
    const r = useRewards.getState();
    return r.activityIds.includes(id) ? r : { rewards: [] as Reward[], activityIds: [id] };
  });
  const ids = batch ? snap.activityIds : [id];
  const steps = useMemo(() => buildSteps(snap.rewards), [snap]);
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;

  const done = () => {
    useRewards.setState({ rewards: [], activityIds: [] });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const sceneH = Math.min(height * 0.52, 480);
  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <DotGrid gap={18} opacity={0.06} />
      {steps.length > 1 ? (
        <View style={{ position: 'absolute', top: insets.top + space.s, left: space.xl, right: space.xl, flexDirection: 'row', gap: 6, zIndex: 2 }}>
          {steps.map((s, k) => (
            <View key={k} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: k <= i ? c.accent : 'rgba(255,255,255,0.16)' }} />
          ))}
        </View>
      ) : null}
      <Animated.View key={i} entering={FadeIn.duration(260)} style={{ flex: 1, overflow: 'hidden', paddingTop: step.kind === 'progress' || step.kind === 'summit' ? insets.top + space.l : insets.top + space.xl }}>
        {step.kind === 'progress' ? <ProgressStep step={step} height={sceneH} /> : null}
        {step.kind === 'summit' ? <SummitStep id={step.landmarkId} height={sceneH} /> : null}
        {step.kind === 'streak' ? <StreakStep from={step.from} to={step.to} /> : null}
        {step.kind === 'goals' ? <GoalsStep step={step} /> : null}
        {step.kind === 'awards' ? <AwardsStep step={step} /> : null}
        {step.kind === 'stats' ? <StatsStep ids={ids} /> : null}
      </Animated.View>
      <View style={{ paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l), paddingTop: space.m, gap: space.s }}>
        {last ? (
          <>
            <Button
              label="Compartilhar"
              icon="share"
              variant="onDark"
              onPress={() => router.push({ pathname: '/share', params: { activity: ids[0] } })}
            />
            <Button label="Concluir" arrow onPress={done} />
          </>
        ) : (
          <Button label="Continuar" arrow haptic="light" onPress={() => setI(i + 1)} />
        )}
      </View>
    </View>
  );
}
