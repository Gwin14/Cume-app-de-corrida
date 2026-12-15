import * as Haptics from 'expo-haptics';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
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
import { DotGrid, Icon, Kicker, PressableScale, ProgressBar, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { altitude, altitudeValue, altUnit, dist, distLabel, distUnit, duration, meters, num, pace, paceUnit } from '@/domain/format';
import { t } from '@/i18n';
import { takeActivityPhoto } from '@/services/photos';
import { tracker, useTracker } from '@/services/tracker';
import { stopSpeaking } from '@/services/voice';
import { useCurrentJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { easeOut, easePop, radius, space, useColors } from '@/theme';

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
      <Animated.View key={n} entering={ZoomIn.duration(420).easing(easePop)} exiting={ZoomOut.duration(160)}>
        <Txt mono weight="700" style={{ fontSize: 220, lineHeight: 230, color: c.onAccent, letterSpacing: -8 }}>
          {n}
        </Txt>
      </Animated.View>
      <Txt variant="script" style={{ color: c.onAccent, position: 'absolute', top: 120, transform: [{ rotate: '-6deg' }] }}>
        {t('live.breathe')}
      </Txt>
      <Txt variant="label" style={{ color: c.onAccent, position: 'absolute', bottom: 120 }}>
        {t('live.getReady')}
      </Txt>
    </View>
  );
}

/** Hold to finish: a ring fills while pressed; release early to cancel. */
function HoldToFinish({ onDone }: { onDone: () => void }) {
  const c = useColors();
  const size = 84;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(0);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.get()) }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('live.holdToFinish')}
      accessibilityHint={t('live.holdHint')}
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
            stroke={c.accent}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circ} ${circ}`}
            animatedProps={props}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={{ width: size - 18, height: size - 18, borderRadius: size, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="stop" size={26} color="#FFFFFF" />
        </View>
      </View>
      <Txt variant="label" align="center" style={{ color: WHITE60 }}>
        Segure p/ fim
      </Txt>
    </Pressable>
  );
}

function LiveStat({ label, value, unit, first }: { label: string; value: string; unit?: string; first?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 6, paddingLeft: first ? 0 : space.m, borderLeftWidth: first ? 0 : StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' }}>
      <Txt variant="label" style={{ color: WHITE60 }} numberOfLines={1}>
        {label}
      </Txt>
      <Txt variant="statM" tone="white" numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? (
          <Txt variant="statS" style={{ color: WHITE60, fontSize: 13 }}>
            {' '}
            {unit}
          </Txt>
        ) : null}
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
  const photoCount = useTracker((s) => s.photos.length);
  const steps = useTracker((s) => s.steps);
  const cadence = useTracker((s) => s.cadence);
  const [snapping, setSnapping] = useState(false);
  // the route keeps recording while the camera is open (background location)
  const snap = useCallback(async () => {
    setSnapping(true);
    try {
      const photo = await takeActivityPhoto(tracker.state.startedAt, tracker.state.lastLocation);
      if (photo) tracker.addPhoto(photo);
    } catch {
      Alert.alert(t('live.noCamera'), t('live.noCameraMsg'));
    } finally {
      setSnapping(false);
    }
  }, []);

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
      return cp ? { key: lastEvent.at, title: t('live.newCheckpoint', { name: cp.name }), sub: cp.fact } : null;
    }
    if (lastEvent.kind === 'goal') return { key: lastEvent.at, title: t('live.goalDone'), sub: t('live.goalDoneSub') };
    if (lastEvent.kind === 'split') return { key: lastEvent.at, title: `${num(lastEvent.index)} ${distUnit(units)}`, sub: t('live.splitIn', { time: duration(lastEvent.splitSec) }) };
    return null;
  }, [lastEvent, units]);
  const [hiddenKey, setHiddenKey] = useState<number | null>(() => tracker.state.lastEvent?.at ?? null);
  useEffect(() => {
    if (!banner) return;
    const h = setTimeout(() => setHiddenKey(banner.key), 5000);
    return () => clearTimeout(h);
  }, [banner]);
  const showBanner = banner && banner.key !== hiddenKey ? banner : null;

  if (phase === 'none' && !finishing) return <Redirect href="/run/setup" />;
  if (phase === 'countdown') return <Countdown onDone={begin} />;

  const elapsedSec = elapsedMs / 1000;
  const avgPace = pace(elapsedSec, distanceM, units);
  const curPace = currentPace ? pace(currentPace, 1000, units) : avgPace;
  const progress = journey ? Math.min(1, (journey.base + credit) / journey.l.total) : 0;

  const goal =
    mode.kind === 'distance'
      ? { p: distanceM / mode.meters, label: t('live.xOfY', { x: distLabel(distanceM, units, 2), y: distLabel(mode.meters, units, 1) }) }
      : mode.kind === 'time'
        ? { p: elapsedSec / mode.seconds, label: t('live.xOfY', { x: duration(elapsedSec), y: duration(mode.seconds) }) }
        : null;

  const finish = async () => {
    setFinishing(true);
    stopSpeaking();
    const r = await tracker.finish();
    if (r) router.replace({ pathname: '/run/summary/[id]', params: { id: r.activityId } });
    else {
      Alert.alert(t('live.tooShort'), t('live.tooShortMsg'));
      router.back();
    }
  };

  const discard = () =>
    Alert.alert(t('live.discardQ'), t('live.discardMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('live.discard'),
        style: 'destructive',
        onPress: () => {
          setFinishing(true);
          tracker.discard();
          router.back();
        },
      },
    ]);

  const paused = status === 'paused';
  const gpsLabel =
    source === 'simulated'
      ? t('live.gpsSim')
      : source === 'pedometer'
        ? t('live.pedometer')
        : source === 'barometer'
          ? t('live.barometer')
          : gps === 'good'
            ? t('live.gpsGood')
            : gps === 'weak'
              ? t('live.gpsWeak')
              : gps === 'off'
                ? t('live.gpsOff')
                : t('live.gpsSearching');
  const gpsColor = source !== 'gps' || gps === 'good' ? c.accent : gps === 'weak' ? '#FFB547' : WHITE60;
  const canMap = type !== 'treadmill' && type !== 'stairs';

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <DotGrid gap={18} opacity={0.07} />
      {/* top bar */}
      <View style={{ paddingTop: insets.top + space.s, paddingHorizontal: space.l, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: space.m, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: gpsColor }} />
          <Txt variant="label" style={{ color: '#FFFFFF' }}>
            {gpsLabel}
          </Txt>
        </View>
        <Kicker>{paused ? t('live.paused') : TYPE_LABEL[type]}</Kicker>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {canMap ? (
            <PressableScale
              onPress={() => setView(view === 'map' ? 'stats' : 'map')}
              accessibilityLabel={view === 'map' ? t('live.showStats') : t('live.showMap')}
              scaleTo={0.9}
              style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name={view === 'map' ? 'chart' : 'map'} size={16} color="#FFFFFF" />
            </PressableScale>
          ) : null}
          <PressableScale
            onPress={() => setProfile({ voice: { ...voice, enabled: !voice.enabled } })}
            accessibilityLabel={voice.enabled ? t('live.muteCoach') : t('live.unmuteCoach')}
            scaleTo={0.9}
            style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={voice.enabled ? 'speaker' : 'speakerOff'} size={16} color="#FFFFFF" />
          </PressableScale>
        </View>
      </View>

      {/* journey strip */}
      {journey ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m, paddingHorizontal: space.xl, marginTop: space.l }}>
          <LandmarkArt landmark={journey.l} progress={progress} height={Math.min(110, height * 0.12)} width={120} base="#2A2A2A" />
          <View style={{ flex: 1, gap: 4, paddingBottom: 4 }}>
            <Txt variant="label" style={{ color: WHITE60 }} numberOfLines={1}>
              {journey.l.name}
            </Txt>
            <Txt variant="statM" tone="white">
              {meters(journey.base + credit, units)}
            </Txt>
            <Txt variant="statS" style={{ color: c.accent, fontSize: 13 }}>
              {t('live.now', { m: meters(credit, units) })}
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
          <Txt mono weight="700" style={{ fontSize: 112, lineHeight: 120, color: '#FFFFFF', letterSpacing: -6 }} adjustsFontSizeToFit numberOfLines={1}>
            {dist(distanceM, units, 2)}
          </Txt>
          <Txt variant="label" style={{ color: c.accent }}>
            {units === 'imperial' ? t('live.miles') : t('live.kilometers')}
          </Txt>
        </View>
        <View style={{ flexDirection: 'row', marginTop: view === 'map' && canMap ? 0 : space.xxxl, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)', paddingTop: space.l }}>
          <LiveStat first label={t('stat.time')} value={duration(elapsedSec)} />
          <LiveStat label={t('stat.pace', { unit: paceUnit(units) })} value={curPace} />
          <LiveStat label={type === 'stairs' ? t('stat.climb') : t('stat.elevation')} value={num(altitudeValue(elevGainM, units))} unit={altUnit(units)} />
        </View>
        {steps > 0 && type !== 'stairs' ? (
          <View style={{ flexDirection: 'row', gap: space.l, marginTop: space.m }}>
            <Txt mono variant="footnote" style={{ color: WHITE60 }}>
              {t('live.cadence')} <Txt mono variant="footnote" tone="white" weight="700">{cadence ?? '—'}</Txt> spm
            </Txt>
            <Txt mono variant="footnote" style={{ color: WHITE60 }}>
              {t('live.steps')} <Txt mono variant="footnote" tone="white" weight="700">{num(steps)}</Txt>
            </Txt>
          </View>
        ) : null}

        {interval && mode.kind === 'intervals' ? (
          <View
            style={{
              marginTop: space.xl,
              borderRadius: radius.card,
              borderCurve: 'continuous',
              padding: space.l,
              backgroundColor: interval.phase === 'run' ? c.accent : 'rgba(255,255,255,0.08)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View>
              <Txt variant="label" style={{ color: interval.phase === 'run' ? c.onAccent : WHITE60 }}>
                {t('live.rep', { x: interval.rep, y: mode.reps })}
              </Txt>
              <Txt variant="title1" style={{ color: interval.phase === 'run' ? c.onAccent : '#FFFFFF' }}>
                {interval.phase === 'run' ? t('live.run') : t('live.walk')}
              </Txt>
            </View>
            <Txt variant="statL" style={{ color: interval.phase === 'run' ? c.onAccent : '#FFFFFF' }}>
              {duration(interval.remainingSec)}
            </Txt>
          </View>
        ) : null}

        {mode.kind === 'ghost' && ghostDelta != null ? (
          <View style={{ marginTop: space.xl, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name="people" size={22} color={ghostDelta >= 0 ? c.accent : '#FF5A4E'} />
            <Txt variant="headline" tone="white" style={{ flex: 1 }}>
              {ghostDelta >= 0 ? t('live.ahead') : t('live.behind')}
            </Txt>
            <Txt variant="statM" style={{ color: ghostDelta >= 0 ? c.accent : '#FF5A4E' }}>
              {ghostDelta >= 0 ? '+' : '−'}
              {altitude(Math.abs(ghostDelta), units)}
            </Txt>
          </View>
        ) : null}

        {goal ? (
          <View style={{ marginTop: space.xl, gap: space.s }}>
            <ProgressBar value={Math.min(1, goal.p)} track="rgba(255,255,255,0.14)" duration={400} />
            <Txt variant="label" style={{ color: goal.p >= 1 ? c.accent : WHITE60 }} align="center">
              {goal.p >= 1 ? t('live.goalReached') : goal.label}
            </Txt>
          </View>
        ) : null}

        {type === 'treadmill' ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.m, marginTop: space.xl }}>
            {[-100, 100].map((d) => (
              <PressableScale
                key={d}
                onPress={() => tracker.nudge(d)}
                accessibilityLabel={d > 0 ? t('live.add100', { d: altitude(100, 'metric') }) : t('live.sub100', { d: altitude(100, 'metric') })}
                haptic="selection"
                style={{ height: 38, paddingHorizontal: space.l, borderRadius: 19, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', flexDirection: 'row', alignItems: 'center', gap: 6 }}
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
                  accessibilityLabel={t('live.discard')}
                  style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="trash" size={20} color={WHITE60} />
                </PressableScale>
              </View>
              <Txt variant="label" style={{ color: WHITE60 }}>
                {t('live.discard')}
              </Txt>
            </View>
            <View style={{ flex: 1, alignItems: 'center', gap: space.s }}>
              <PressableScale
                onPress={() => tracker.resume()}
                haptic="medium"
                accessibilityLabel={t('live.resume')}
                style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 40px rgba(212,255,58,0.35)' }}
              >
                <Icon name="play" size={30} color={c.onAccent} />
              </PressableScale>
              <Txt variant="label" style={{ color: WHITE60 }}>
                {t('live.resume')}
              </Txt>
            </View>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <HoldToFinish onDone={finish} />
            </View>
          </Animated.View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ flex: 1 }} />
            <PressableScale
              onPress={() => tracker.pause()}
              haptic="medium"
              accessibilityLabel={t('live.pause')}
              disabled={finishing}
              style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 48px rgba(212,255,58,0.35)' }}
            >
              <Icon name="pause" size={32} color={c.onAccent} />
            </PressableScale>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <PressableScale
                onPress={snap}
                haptic="light"
                disabled={finishing || snapping}
                accessibilityLabel={photoCount ? t('live.photoN', { n: photoCount }) : t('live.photo')}
                style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', opacity: snapping ? 0.5 : 1 }}
              >
                <Icon name="camera" size={20} color="#FFFFFF" />
                {photoCount ? (
                  <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt mono weight="700" style={{ color: c.onAccent, fontSize: 11 }}>
                      {photoCount}
                    </Txt>
                  </View>
                ) : null}
              </PressableScale>
            </View>
          </View>
        )}
      </View>

      {showBanner ? (
        <Animated.View
          key={showBanner.key}
          entering={FadeInDown.duration(380).easing(easeOut)}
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
          <Icon name="flag" size={22} color={c.onAccent} />
          <View style={{ flex: 1 }}>
            <Txt variant="headline" tone="onAccent" numberOfLines={1}>
              {showBanner.title}
            </Txt>
            <Txt variant="footnote" style={{ color: 'rgba(10,10,10,0.72)' }} numberOfLines={2}>
              {showBanner.sub}
            </Txt>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
