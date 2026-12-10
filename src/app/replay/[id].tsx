import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReplayMap, type MapLook } from '@/components/activity/Map3D';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { dist, distUnit, duration, meters, pace, paceUnit } from '@/domain/format';
import { buildTrack } from '@/domain/replay';
import { useActivities } from '@/store/activities';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { easeOut, space, useColors } from '@/theme';

const W60 = 'rgba(255,255,255,0.6)';
const LOOKS: { id: MapLook; label: string }[] = [
  { id: 'satellite', label: 'Satélite' },
  { id: 'map', label: 'Mapa' },
];

/** Relive-style flyover on a real 3D map while the stats tick. */
export default function Replay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const units = useProfile((s) => s.units);
  const a = useActivities((s) => s.items.find((x) => x.id === id));
  const l = getLandmark(a?.landmarkId);
  const jp = useJourney((s) => (a?.landmarkId ? s.journeys[a.landmarkId] : undefined));

  const rawRoute = a?.route;
  const track = useMemo(() => buildTrack(rawRoute ?? []), [rawRoute]);
  const D = Math.min(20000, Math.max(11000, track.total * 2.2));
  // keeps the Apple Maps logo / Legal link above the stats panel
  const [panelH, setPanelH] = useState(0);

  const [look, setLook] = useState<MapLook>('satellite');
  const [playId, setPlayId] = useState(0);
  const [m, setM] = useState(0);
  const [done, setDone] = useState(false);

  const replay = useCallback(() => {
    setDone(false);
    setPlayId((n) => n + 1);
  }, []);
  const onDone = useCallback(() => setDone(true), []);

  if (!a || track.points.length < 2) {
    return (
      <View style={{ flex: 1, backgroundColor: c.night, alignItems: 'center', justifyContent: 'center', gap: space.l }}>
        <Txt tone="white">Esta atividade não tem rota para o replay.</Txt>
        <Button label="Fechar" full={false} variant="onDark" onPress={() => router.back()} />
      </View>
    );
  }

  // stats follow the real route timeline, scaled to the distance drawn
  let i = 0;
  while (i < track.cum.length - 1 && track.cum[i + 1] <= m) i++;
  const p = track.points[i];
  const ratio = track.total ? m / track.total : 0;
  const mNow = ratio * a.distanceM;
  const tNow = p ? p.t / 1000 : 0;
  const altNow = p?.alt;

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <ReplayMap track={track} look={look} playId={playId} duration={D} reduce={reduce} onProgress={setM} onDone={onDone} legalInset={panelH} style={StyleSheet.absoluteFill} />

      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 120 }} />
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 300 }} />

      <View style={{ position: 'absolute', top: insets.top + space.s, left: space.l, right: space.l, gap: space.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PressableScale
            onPress={() => router.back()}
            accessibilityLabel="Fechar"
            scaleTo={0.94}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={14} color="#FFFFFF" weight="bold" />
          </PressableScale>
          <Txt variant="headline" tone="white" numberOfLines={1} style={{ flex: 1, marginHorizontal: space.m }} align="center">
            {a.title}
          </Txt>
          <View style={{ width: 36 }} />
        </View>
        <View style={{ flexDirection: 'row', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, padding: 3 }}>
          {LOOKS.map((o) => {
            const on = look === o.id;
            return (
              <PressableScale
                key={o.id}
                onPress={() => setLook(o.id)}
                haptic="selection"
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ paddingHorizontal: space.m, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? c.accent : 'transparent' }}
              >
                <Txt variant="footnote" weight="600" style={{ color: on ? c.onAccent : '#FFFFFF' }}>
                  {o.label}
                </Txt>
              </PressableScale>
            );
          })}
        </View>
      </View>

      <View onLayout={(e) => setPanelH(Math.round(e.nativeEvent.layout.height))} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l) + space.s, gap: space.l }}>
        {done ? (
          <Animated.View entering={FadeInDown.duration(320).easing(easeOut)} style={{ gap: space.l }}>
            {l && a.credit > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m }}>
                <LandmarkArt landmark={l} progress={jp ? Math.min(1, jp.progress / l.total) : 1} height={72} width={84} base="#2A2A2A" />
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
              <Button label="Repetir" icon="replay" variant="onDark" style={{ flex: 1 }} onPress={replay} />
              <Button
                label="Compartilhar"
                icon="share"
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/share', params: { activity: a.id, template: '3d', look } })}
              />
            </View>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(300)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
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
