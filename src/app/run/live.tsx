import * as Haptics from 'expo-haptics';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { RouteMap } from '@/components/activity/RouteMap';
import { TYPE_LABEL } from '@/components/activity/meta';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Icon, PressableScale, ProgressBar, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { dist, distLabel, distUnit, duration, meters, pace, paceUnit } from '@/domain/format';
import { tracker, useTracker } from '@/services/tracker';
import { stopSpeaking } from '@/services/voice';
import { useCurrentJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const WHITE60 = 'rgba(255,255,255,0.6)';

function Countdown({ onDone }: { onDone: () => void }) {
  const c = useColors();
  const [n, setN] = useState(3);
  useEffect(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const t = setTimeout(() => {
      if (n > 1) setN(n - 1);
      else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onDone();
      }
    }, 900);
    return () => clearTimeout(t);
  }, [n, onDone]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
      <Animated.View key={n} entering={ZoomIn.springify().damping(14)} exiting={ZoomOut.duration(160)}>
        <Txt style={{ fontSize: 180, lineHeight: 200, fontWeight: '800', color: '#FFFFFF' }} tabular rounded>
          {n}
        </Txt>
      </Animated.View>
      <Txt variant="headline" style={{ color: 'rgba(255,255,255,0.85)', position: 'absolute', bottom: 120 }}>
        Prepare-se
      </Txt>
    </View>
  );
}

/** Hold to finish: a ring fills while pressed; release early to cancel. */
function HoldToFinish({ onDone }: { onDone: () => void }) {
  const size = 84;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(0);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.get()) }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Segure para finalizar"
      accessibilityHint="Mantenha pressionado por um segundo"
      delayLongPress={900}
      onPressIn={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        p.set(withTiming(1, { duration: 900 }));
      }}
      onPressOut={() => {
        p.set(withTiming(0, { duration: 200 }));
      }}
      onLongPress={() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onDone();
      }}
      style={{ alignItems: 'center', gap: space.s }}
    >
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.16)" strokeWidth={stroke} fill="none" />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="#FFFFFF"
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circ} ${circ}`}
            animatedProps={props}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={{ width: size - 18, height: size - 18, borderRadius: size, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="stop" size={26} color="#FFFFFF" />
        </View>
      </View>
      <Txt variant="caption" align="center" style={{ color: WHITE60 }}>
        Segure para finalizar
      </Txt>
    </Pressable>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Txt variant="title2" tone="white" tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? (
          <Txt variant="footnote" style={{ color: WHITE60 }}>
            {' '}
            {unit}
          </Txt>
        ) : null}
      </Txt>
      <Txt variant="caption" style={{ color: WHITE60 }}>
        {label}
      </Txt>
    </View>
  );
}

export default function LiveRun() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const voice = useProfile((s) => s.voice);
  const setProfile = useProfile((s) => s.set);
  const jp = useCurrentJourney();
  const l = getLandmark(jp?.id);
  const journey = l && jp && !jp.completedAt ? { l, base: jp.progress } : null;

  const status = useTracker((s) => s.status);
  const type = useTracker((s) => s.type);
  const mode = useTracker((s) => s.mode);
  const source = useTracker((s) => s.source);
  const gps = useTracker((s) => s.gps);
  const elapsedMs = useTracker((s) => s.elapsedMs);
  const distanceM = useTracker((s) => s.distanceM);
  const elevGainM = useTracker((s) => s.elevGainM);
  const credit = useTracker((s) => s.credit);
  const currentPace = useTracker((s) => s.currentPaceSec);
  const interval = useTracker((s) => s.interval);
  const ghostDelta = useTracker((s) => s.ghostDeltaM);
  const lastEvent = useTracker((s) => s.lastEvent);
  const pointCount = useTracker((s) => s.pointCount);
  const lastLocation = useTracker((s) => s.lastLocation);

  // countdown → live; with nothing pending and nothing recording, go back to setup
  const [phase, setPhase] = useState<'countdown' | 'live' | 'none'>(() =>
    tracker.state.status !== 'idle' ? 'live' : tracker.pending ? 'countdown' : 'none',
  );
  const [view, setView] = useState<'stats' | 'map'>('stats');
  const [finishing, setFinishing] = useState(false);

  const begin = useCallback(() => {
    const pending = tracker.pending;
    if (!pending) return;
    tracker.pending = null;
    setPhase('live');
    tracker.start(pending);
  }, []);

  // banner for checkpoint / goal / split events (hidden again after 5 s)
  const banner = useMemo(() => {
    if (!lastEvent) return null;
    if (lastEvent.kind === 'checkpoint') {
      const cp = getLandmark(lastEvent.landmarkId)?.checkpoints[lastEvent.index];
      return cp ? { key: lastEvent.at, title: `Novo marco: ${cp.name}`, sub: cp.fact } : null;
    }
    if (lastEvent.kind === 'goal') return { key: lastEvent.at, title: 'Meta concluída!', sub: 'Continue ou finalize quando quiser.' };
    if (lastEvent.kind === 'split') return { key: lastEvent.at, title: `${lastEvent.index} ${distUnit(units)}`, sub: `Parcial em ${duration(lastEvent.splitSec)}` };
    return null;
  }, [lastEvent, units]);
  const [hiddenKey, setHiddenKey] = useState<number | null>(() => tracker.state.lastEvent?.at ?? null);
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setHiddenKey(banner.key), 5000);
    return () => clearTimeout(t);
  }, [banner]);
  const showBanner = banner && banner.key !== hiddenKey ? banner : null;

  if (phase === 'none' && !finishing) return <Redirect href="/run/setup" />;
  if (phase === 'countdown') return <Countdown onDone={begin} />;

  const elapsedSec = elapsedMs / 1000;
  const avgPace = pace(elapsedSec, distanceM, units);
  const curPace = currentPace ? pace(currentPace, 1000, 'metric') : avgPace;
  const progress = journey ? Math.min(1, (journey.base + credit) / journey.l.total) : 0;

  const goal =
    mode.kind === 'distance'
      ? { p: distanceM / mode.meters, label: `${distLabel(distanceM, units, 2)} de ${distLabel(mode.meters, units, 1)}` }
      : mode.kind === 'time'
        ? { p: elapsedSec / mode.seconds, label: `${duration(elapsedSec)} de ${duration(mode.seconds)}` }
        : null;

  const finish = async () => {
    setFinishing(true);
    stopSpeaking();
    const r = await tracker.finish();
    if (r) router.replace({ pathname: '/run/summary/[id]', params: { id: r.activityId } });
    else {
      Alert.alert('Atividade muito curta', 'Não salvamos atividades com menos de 30 segundos.');
      router.back();
    }
  };

  const discard = () =>
    Alert.alert('Descartar atividade?', 'Nada desta atividade será salvo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          setFinishing(true);
          tracker.discard();
          router.back();
        },
      },
    ]);

  const paused = status === 'paused';
  const gpsLabel = source === 'simulated' ? 'GPS simulado' : source === 'pedometer' ? 'Pedômetro' : source === 'barometer' ? 'Barômetro' : gps === 'good' ? 'GPS forte' : gps === 'weak' ? 'GPS fraco' : gps === 'off' ? 'Sem GPS' : 'Buscando GPS';
  const gpsColor = source !== 'gps' || gps === 'good' ? '#34C759' : gps === 'weak' ? '#FFCC00' : WHITE60;
  const canMap = type !== 'treadmill' && type !== 'stairs';

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      {/* top bar */}
      <View style={{ paddingTop: insets.top + space.s, paddingHorizontal: space.l, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: space.m, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.1)' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: gpsColor }} />
          <Txt variant="caption" weight="600" style={{ color: '#FFFFFF' }}>
            {gpsLabel}
          </Txt>
        </View>
        <Txt variant="subhead" weight="600" style={{ color: WHITE60 }}>
          {paused ? 'Pausada' : TYPE_LABEL[type]}
        </Txt>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {canMap ? (
            <PressableScale
              onPress={() => setView(view === 'map' ? 'stats' : 'map')}
              accessibilityLabel={view === 'map' ? 'Mostrar números' : 'Mostrar mapa'}
              scaleTo={0.9}
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name={view === 'map' ? 'chart' : 'map'} size={16} color="#FFFFFF" />
            </PressableScale>
          ) : null}
          <PressableScale
            onPress={() => setProfile({ voice: { ...voice, enabled: !voice.enabled } })}
            accessibilityLabel={voice.enabled ? 'Silenciar treinador' : 'Ativar treinador'}
            scaleTo={0.9}
            style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={voice.enabled ? 'speaker' : 'speakerOff'} size={16} color="#FFFFFF" />
          </PressableScale>
        </View>
      </View>

      {/* journey strip */}
      {journey ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m, paddingHorizontal: space.xl, marginTop: space.l }}>
          <LandmarkArt landmark={journey.l} progress={progress} height={Math.min(110, height * 0.12)} width={120} base="#2A313C" />
          <View style={{ flex: 1, gap: 2, paddingBottom: 4 }}>
            <Txt variant="caption" style={{ color: WHITE60 }} numberOfLines={1}>
              {journey.l.name.toUpperCase()}
            </Txt>
            <Txt variant="title3" tone="white" tabular>
              {meters(journey.base + credit, units)}
            </Txt>
            <Txt variant="footnote" weight="600" style={{ color: c.accent }} tabular>
              +{meters(credit, units)} nesta atividade
            </Txt>
          </View>
        </View>
      ) : null}

      {/* main */}
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: space.xl }}>
        {view === 'map' && canMap ? (
          <View style={{ flex: 1, marginVertical: space.l, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' }}>
            <RouteMap key={pointCount > 1 ? 'r' : 'e'} route={tracker.state.points} live current={lastLocation} dark />
          </View>
        ) : null}
        <View style={{ alignItems: 'center', gap: space.xs, display: view === 'map' && canMap ? 'none' : 'flex' }}>
          <Txt style={{ fontSize: 104, lineHeight: 112, fontWeight: '800', color: '#FFFFFF', letterSpacing: -3 }} tabular rounded adjustsFontSizeToFit numberOfLines={1}>
            {dist(distanceM, units, 2)}
          </Txt>
          <Txt variant="headline" style={{ color: WHITE60 }}>
            {units === 'imperial' ? 'milhas' : 'quilômetros'}
          </Txt>
        </View>
        <View style={{ flexDirection: 'row', marginTop: view === 'map' && canMap ? 0 : space.xxxl }}>
          <Stat label="Tempo" value={duration(elapsedSec)} />
          <Stat label={`Ritmo ${paceUnit(units)}`} value={curPace} />
          <Stat label={type === 'stairs' ? 'Subida' : 'Elevação'} value={`${Math.round(elevGainM)}`} unit="m" />
        </View>

        {interval && mode.kind === 'intervals' ? (
          <View
            style={{
              marginTop: space.xl,
              borderRadius: radius.card,
              borderCurve: 'continuous',
              padding: space.l,
              backgroundColor: interval.phase === 'run' ? c.accent : 'rgba(255,255,255,0.1)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View>
              <Txt variant="caption" weight="700" style={{ color: 'rgba(255,255,255,0.8)' }}>
                SÉRIE {interval.rep} DE {mode.reps}
              </Txt>
              <Txt variant="title2" tone="white">
                {interval.phase === 'run' ? 'Corra' : 'Caminhe'}
              </Txt>
            </View>
            <Txt variant="title1" tone="white" tabular>
              {duration(interval.remainingSec)}
            </Txt>
          </View>
        ) : null}

        {mode.kind === 'ghost' && ghostDelta != null ? (
          <View style={{ marginTop: space.xl, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, backgroundColor: 'rgba(255,255,255,0.08)', flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name="people" size={22} color={ghostDelta >= 0 ? '#34C759' : c.accent} />
            <Txt variant="headline" tone="white" style={{ flex: 1 }}>
              {ghostDelta >= 0 ? 'À frente do fantasma' : 'Atrás do fantasma'}
            </Txt>
            <Txt variant="title3" tabular style={{ color: ghostDelta >= 0 ? '#34C759' : c.accent }}>
              {ghostDelta >= 0 ? '+' : '−'}
              {Math.round(Math.abs(ghostDelta))} m
            </Txt>
          </View>
        ) : null}

        {goal ? (
          <View style={{ marginTop: space.xl, gap: space.s }}>
            <ProgressBar value={Math.min(1, goal.p)} track="rgba(255,255,255,0.14)" duration={400} />
            <Txt variant="footnote" style={{ color: WHITE60 }} align="center" tabular>
              {goal.p >= 1 ? 'Meta concluída' : goal.label}
            </Txt>
          </View>
        ) : null}

        {type === 'treadmill' ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.m, marginTop: space.xl }}>
            {[-100, 100].map((d) => (
              <PressableScale
                key={d}
                onPress={() => tracker.nudge(d)}
                accessibilityLabel={d > 0 ? 'Somar 100 metros' : 'Tirar 100 metros'}
                haptic="selection"
                style={{ height: 36, paddingHorizontal: space.l, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <Icon name={d > 0 ? 'plus' : 'minus'} size={13} color="#FFFFFF" />
                <Txt variant="subhead" tone="white">
                  100 m
                </Txt>
              </PressableScale>
            ))}
          </View>
        ) : null}
      </View>

      {/* controls */}
      <View style={{ paddingBottom: Math.max(insets.bottom, space.l) + space.s, paddingHorizontal: space.xl, minHeight: 150, justifyContent: 'center' }}>
        {paused ? (
          <Animated.View entering={FadeIn.duration(180)} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, alignItems: 'center', gap: space.s }}>
              <View style={{ height: 84, justifyContent: 'center' }}>
                <PressableScale
                  onPress={discard}
                  accessibilityLabel="Descartar"
                  style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="trash" size={20} color={WHITE60} />
                </PressableScale>
              </View>
              <Txt variant="caption" style={{ color: WHITE60 }}>
                Descartar
              </Txt>
            </View>
            <View style={{ flex: 1, alignItems: 'center', gap: space.s }}>
              <PressableScale
                onPress={() => tracker.resume()}
                haptic="medium"
                accessibilityLabel="Retomar"
                style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="play" size={30} color="#FFFFFF" />
              </PressableScale>
              <Txt variant="caption" style={{ color: WHITE60 }}>
                Retomar
              </Txt>
            </View>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <HoldToFinish onDone={finish} />
            </View>
          </Animated.View>
        ) : (
          <View style={{ alignItems: 'center' }}>
            <PressableScale
              onPress={() => tracker.pause()}
              haptic="medium"
              accessibilityLabel="Pausar"
              disabled={finishing}
              style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="pause" size={30} color={c.night} />
            </PressableScale>
          </View>
        )}
      </View>

      {showBanner ? (
        <Animated.View
          key={showBanner.key}
          entering={FadeInDown.springify().damping(18)}
          exiting={FadeOut.duration(200)}
          style={{
            position: 'absolute',
            top: insets.top + 52,
            left: space.l,
            right: space.l,
            borderRadius: radius.card,
            borderCurve: 'continuous',
            backgroundColor: c.accent,
            padding: space.l,
            flexDirection: 'row',
            gap: space.m,
            alignItems: 'center',
          }}
        >
          <Icon name="flag" size={22} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Txt variant="headline" tone="white" numberOfLines={1}>
              {showBanner.title}
            </Txt>
            <Txt variant="footnote" style={{ color: 'rgba(255,255,255,0.85)' }} numberOfLines={2}>
              {showBanner.sub}
            </Txt>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
