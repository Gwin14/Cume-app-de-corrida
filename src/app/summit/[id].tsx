import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Annotation, Button, DotGrid, Glow, Icon, Kicker, Photo, PressableScale, Scribble, Stat, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { hasLandmarkPhoto, landmarkPhoto } from '@/data/photos';
import { daysBetween, dayKey, distanceValue, distUnit, durationWords, meters, num, pct, shortDate } from '@/domain/format';
import { t } from '@/i18n';
import { useActivities } from '@/store/activities';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { easePop, radius, space, useColors } from '@/theme';

/** Summit certificate: a medal card for any conquered landmark. */
export default function Summit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const l = getLandmark(id);
  const jp = useJourney((s) => (id ? s.journeys[id] : undefined));
  const conquered = useJourney((s) => s.conquered);
  const items = useActivities((s) => s.items);
  const acts = useMemo(() => items.filter((a) => a.landmarkId === id), [items, id]);

  if (!l) return null;
  const m = acts.reduce((s, a) => s + a.distanceM, 0);
  const sec = acts.reduce((s, a) => s + a.durationSec, 0);
  const days = jp?.completedAt ? Math.max(1, daysBetween(dayKey(jp.startedAt), dayKey(jp.completedAt)) + 1) : 0;
  const order = conquered.indexOf(l.id) + 1;
  const heroH = Math.min(height * 0.56, width * 1.2);
  const done = !!jp?.completedAt;

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }} showsVerticalScrollIndicator={false}>
        <Photo source={landmarkPhoto(l)} style={{ height: heroH }} fade={1} fadeFrom={0.3} top={0.4}>
          {!hasLandmarkPhoto(l.id) ? (
            <View style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 50, alignItems: 'center' }}>
              <LandmarkArt landmark={l} progress={done ? 1 : (jp?.progress ?? 0) / l.total} height={heroH * 0.45} width={width * 0.8} base="rgba(255,255,255,0.85)" />
            </View>
          ) : null}
          <View style={{ position: 'absolute', left: space.xl, right: space.xl, bottom: space.l, gap: space.s }}>
            <Kicker>{done ? t('summit.certificate') : t('summit.inProgress')}</Kicker>
            <Txt variant="hero" tone="white" numberOfLines={3}>
              {l.name}
            </Txt>
            <Txt variant="label" style={{ color: 'rgba(255,255,255,0.62)' }}>
              {l.place} · {meters(l.total, units)}
            </Txt>
          </View>
        </Photo>

        <View style={{ paddingHorizontal: space.l, marginTop: space.m }}>
          <Animated.View
            entering={FadeInDown.duration(500).delay(250)}
            style={{ borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: c.nightSoft, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline, padding: space.l + 2, gap: space.l }}
          >
            <DotGrid gap={14} opacity={0.1} />
            <Glow size={width} opacity={0.2} style={{ left: -width * 0.5, top: -width * 0.6 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
              <Animated.View entering={ZoomIn.duration(420).easing(easePop).delay(450)} style={{ width: 104, height: 96, alignItems: 'center', justifyContent: 'center' }}>
                {done ? (
                  <View style={{ position: 'absolute' }}>
                    <Scribble kind="circle" width={104} height={96} stroke={7} delay={900} />
                  </View>
                ) : null}
                <View
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 38,
                    backgroundColor: done ? c.accent : 'transparent',
                    borderWidth: done ? 6 : 1,
                    borderColor: done ? 'rgba(212,255,58,0.28)' : 'rgba(255,255,255,0.2)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: done ? '0 0 48px rgba(212,255,58,0.4)' : undefined,
                  }}
                >
                  <Icon name="flag" size={28} color={done ? c.onAccent : c.gray2} />
                </View>
              </Animated.View>
              <View style={{ flex: 1, gap: 4 }}>
                <Txt variant="label" tone="tertiary">
                  {done ? t('summit.number', { n: String(order).padStart(2, '0') }) : t('summit.stillClimbing')}
                </Txt>
                <Txt variant="statM" tone={done ? 'accent' : 'white'}>
                  {done ? shortDate(jp!.completedAt!) : pct((jp?.progress ?? 0) / l.total)}
                </Txt>
                {done ? <Annotation rotate={-3}>{t('summit.done')}</Annotation> : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.separator, paddingTop: space.l }}>
              {(
                [
                  [t('summit.days'), days ? num(days) : '—', ''],
                  [t('summit.activities'), num(acts.length), ''],
                  [t('stat.distance'), num(distanceValue(m, units), 0), distUnit(units)],
                  [t('stat.time'), sec ? durationWords(sec) : '—', ''],
                ] as const
              ).map(([k, v, u]) => (
                <View key={k} style={{ width: '50%' }}>
                  <Stat label={k} value={v} unit={u || undefined} size="M" />
                </View>
              ))}
            </View>
          </Animated.View>
        </View>
      </ScrollView>
      <PressableScale
        onPress={() => router.back()}
        accessibilityLabel={t('common.close')}
        scaleTo={0.9}
        style={{ position: 'absolute', top: insets.top + space.s, right: space.l, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="close" size={14} color="#FFFFFF" weight="bold" />
      </PressableScale>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), backgroundColor: c.night }}>
        <PressableScale
          onPress={() => router.push({ pathname: '/share', params: { landmark: l.id } })}
          accessibilityLabel={t('common.share')}
          style={{ width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="share" size={20} color="#FFFFFF" />
        </PressableScale>
        <Button label={t('summit.next')} arrow style={{ flex: 1 }} onPress={() => router.dismissTo('/summits')} />
      </View>
    </View>
  );
}
