import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { dist, distUnit, duration, meters, pace, paceUnit } from '@/domain/format';
import { cumulativeDistances, downsample, pathFromPoints, projectRoute } from '@/domain/geo';
import { useActivities } from '@/store/activities';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { space, useColors } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const W60 = 'rgba(255,255,255,0.6)';

/** Relive-style flyover: the route draws itself on a tilted plane while stats tick. */
export default function Replay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const units = useProfile((s) => s.units);
  const a = useActivities((s) => s.items.find((x) => x.id === id));
  const l = getLandmark(a?.landmarkId);
  const jp = useJourney((s) => (a?.landmarkId ? s.journeys[a.landmarkId] : undefined));

  const W = width;
  const H = Math.min(height * 0.62, width * 1.25);
  const rawRoute = a?.route;
  const geo = useMemo(() => {
    const route = rawRoute ? downsample(rawRoute, 420) : [];
    const pts = projectRoute(route, W, H, 36);
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { route, pts, cum, total: cum[cum.length - 1] || 1, meters: cumulativeDistances(route), d: pathFromPoints(pts) };
  }, [rawRoute, W, H]);

  const D = Math.min(16000, Math.max(9000, geo.pts.length * 30));
  const k = useSharedValue(0);
  const [kJS, setKJS] = useState(0);
  const [done, setDone] = useState(false);

  const play = useCallback(() => {
    setDone(false);
    k.set(0);
    k.set(
      withTiming(1, { duration: reduce ? 1 : D, easing: Easing.inOut(Easing.quad) }, (fin) => {
        if (fin) scheduleOnRN(setDone, true);
      }),
    );
  }, [k, D, reduce]);

  useEffect(() => {
    const t = setTimeout(play, 500);
    return () => clearTimeout(t);
  }, [play]);

  useAnimatedReaction(
    () => Math.round(k.get() * 200) / 200,
    (v, prev) => {
      if (v !== prev) scheduleOnRN(setKJS, v);
    },
  );

  const { cum, pts, total } = geo;
  const pathProps = useAnimatedProps(() => ({ strokeDashoffset: total * (1 - k.get()) }));
  const headProps = useAnimatedProps(() => {
    const L = k.get() * total;
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= L) lo = mid;
      else hi = mid;
    }
    const seg = cum[hi] - cum[lo] || 1;
    const f = Math.min(1, Math.max(0, (L - cum[lo]) / seg));
    const a0 = pts[lo] ?? [0, 0];
    const a1 = pts[hi] ?? a0;
    return { cx: a0[0] + (a1[0] - a0[0]) * f, cy: a0[1] + (a1[1] - a0[1]) * f };
  });
  const plane = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateX: '50deg' }, { rotateZ: `${-14 + k.get() * 26}deg` }, { scale: 0.92 + k.get() * 0.06 }],
  }));

  if (!a || geo.pts.length < 2) {
    return (
      <View style={{ flex: 1, backgroundColor: c.night, alignItems: 'center', justifyContent: 'center', gap: space.l }}>
        <Txt tone="white">Esta atividade não tem rota para o replay.</Txt>
        <Button label="Fechar" full={false} variant="onDark" onPress={() => router.back()} />
      </View>
    );
  }

  const idx = Math.min(geo.route.length - 1, Math.round(kJS * (geo.route.length - 1)));
  const mNow = geo.meters[idx] ?? 0;
  const tNow = (geo.route[idx]?.t ?? 0) / 1000;
  const altNow = geo.route[idx]?.alt;
  const grid: number[] = [];
  for (let g = -W; g <= W * 2; g += 44) grid.push(g);

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <View style={{ position: 'absolute', top: insets.top + space.s, left: space.l, right: space.l, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 3 }}>
        <PressableScale
          onPress={() => router.back()}
          accessibilityLabel="Fechar"
          scaleTo={0.9}
          style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={14} color="#FFFFFF" weight="bold" />
        </PressableScale>
        <Txt variant="headline" tone="white" numberOfLines={1} style={{ flex: 1, marginHorizontal: space.m }} align="center">
          {a.title}
        </Txt>
        <View style={{ width: 36 }} />
      </View>

      <View style={{ marginTop: insets.top + 40, height: H, overflow: 'visible' }}>
        <Animated.View style={[{ width: W, height: H }, plane]}>
          <Svg width={W} height={H}>
            <G opacity={0.12}>
              {grid.map((g) => (
                <Line key={`v${g}`} x1={g} y1={-H} x2={g} y2={H * 2} stroke="#FFFFFF" strokeWidth={1} />
              ))}
              {grid.map((g) => (
                <Line key={`h${g}`} x1={-W} y1={g} x2={W * 2} y2={g} stroke="#FFFFFF" strokeWidth={1} />
              ))}
            </G>
            <Path d={geo.d} stroke="rgba(255,255,255,0.14)" strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            <AnimatedPath
              d={geo.d}
              stroke={c.accent}
              strokeWidth={6}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={`${total} ${total}`}
              animatedProps={pathProps}
            />
            <AnimatedCircle r={16} fill={c.accent} opacity={0.25} animatedProps={headProps} />
            <AnimatedCircle r={8} fill="#FFFFFF" stroke={c.accent} strokeWidth={4} animatedProps={headProps} />
          </Svg>
        </Animated.View>
      </View>

      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l) + space.s, gap: space.l }}>
        {done ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} style={{ gap: space.l }}>
            {l && a.credit > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m }}>
                <LandmarkArt landmark={l} progress={jp ? Math.min(1, jp.progress / l.total) : 1} height={72} width={84} base="#2A313C" />
                <View style={{ flex: 1 }}>
                  <Txt variant="caption" style={{ color: W60 }}>
                    E NA SUA JORNADA
                  </Txt>
                  <Txt variant="title2" tone="white">
                    +{meters(a.credit, units)} no {l.name}
                  </Txt>
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <Button label="Repetir" icon="replay" variant="onDark" style={{ flex: 1 }} onPress={play} />
              <Button label="Compartilhar" icon="share" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/share', params: { activity: a.id } })} />
            </View>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(400)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {[
              [distUnit(units), dist(mNow, units, 2)],
              ['tempo', duration(tNow)],
              [paceUnit(units), pace(tNow, mNow, units)],
              ['altitude', altNow != null ? `${Math.round(altNow)} m` : '—'],
            ].map(([k2, v]) => (
              <View key={k2} style={{ alignItems: 'center', gap: 2, flex: 1 }}>
                <Txt variant="title2" tone="white" tabular numberOfLines={1} adjustsFontSizeToFit>
                  {v}
                </Txt>
                <Txt variant="caption" style={{ color: W60 }}>
                  {k2}
                </Txt>
              </View>
            ))}
          </Animated.View>
        )}
      </View>
    </View>
  );
}
