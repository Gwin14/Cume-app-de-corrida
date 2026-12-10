import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { daysBetween, dayKey, distLabel, durationWords, meters, shortDate } from '@/domain/format';
import { useActivities } from '@/store/activities';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

const W60 = 'rgba(255,255,255,0.62)';

/** Summit certificate: revisit any conquered landmark. */
export default function Summit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const l = getLandmark(id);
  const jp = useJourney((s) => (id ? s.journeys[id] : undefined));
  const items = useActivities((s) => s.items);
  const acts = useMemo(() => items.filter((a) => a.landmarkId === id), [items, id]);

  if (!l) return null;
  const m = acts.reduce((s, a) => s + a.distanceM, 0);
  const sec = acts.reduce((s, a) => s + a.durationSec, 0);
  const days = jp?.completedAt ? Math.max(1, daysBetween(dayKey(jp.startedAt), dayKey(jp.completedAt)) + 1) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }} showsVerticalScrollIndicator={false}>
        <LandmarkScene landmark={l} progress={jp?.completedAt ? 1 : (jp?.progress ?? 0) / l.total} height={Math.min(height * 0.55, 500)} sky={['#06080C', c.night]} autoRotate style={{ marginTop: insets.top }} />
        <View style={{ paddingHorizontal: space.xl, gap: space.xl, alignItems: 'center', marginTop: -space.xxxl }}>
          <Animated.View
            entering={ZoomIn.springify().damping(12).delay(300)}
            style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#5A2412' }}
          >
            <Icon name="flag" size={30} color="#FFFFFF" />
          </Animated.View>
          <Animated.View entering={FadeInDown.duration(500).delay(500)} style={{ alignItems: 'center', gap: space.xs }}>
            <Txt variant="caption" weight="700" style={{ color: c.accent, letterSpacing: 2 }}>
              {jp?.completedAt ? `CONQUISTADO EM ${shortDate(jp.completedAt).toUpperCase()}` : 'EM ANDAMENTO'}
            </Txt>
            <Txt variant="largeTitle" tone="white" align="center">
              {l.name}
            </Txt>
            <Txt variant="body" style={{ color: W60 }} align="center">
              {l.place} · {meters(l.total, units)}
            </Txt>
          </Animated.View>
          <Animated.View entering={FadeInDown.duration(500).delay(700)} style={{ flexDirection: 'row', alignSelf: 'stretch', borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: c.nightSoft, padding: space.l }}>
            {[
              ['Dias', days ? `${days}` : '—'],
              ['Atividades', `${acts.length}`],
              ['Distância', distLabel(m, units, 0)],
              ['Tempo', sec ? durationWords(sec) : '—'],
            ].map(([k, v]) => (
              <View key={k} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Txt variant="headline" tone="white" tabular numberOfLines={1} adjustsFontSizeToFit>
                  {v}
                </Txt>
                <Txt variant="caption" style={{ color: W60 }}>
                  {k}
                </Txt>
              </View>
            ))}
          </Animated.View>
        </View>
      </ScrollView>
      <PressableScale
        onPress={() => router.back()}
        accessibilityLabel="Fechar"
        scaleTo={0.9}
        style={{ position: 'absolute', top: insets.top + space.s, right: space.l, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="close" size={14} color="#FFFFFF" weight="bold" />
      </PressableScale>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: space.m, paddingHorizontal: space.xl, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), backgroundColor: c.night }}>
        <Button label="Compartilhar" icon="share" variant="onDark" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/share', params: { landmark: l.id } })} />
        <Button label="Próximo cume" icon="flag" style={{ flex: 1 }} onPress={() => router.dismissTo('/summits')} />
      </View>
    </View>
  );
}
