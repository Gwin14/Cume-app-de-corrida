import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { Shell } from '@/components/onboarding/Shell';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Chip, Photo, Stat, Txt } from '@/components/ui';
import { hasLandmarkPhoto, landmarkPhoto } from '@/data/photos';
import { FREE_CATALOG } from '@/domain/access';
import { distanceValue, distUnit, meters, num } from '@/domain/format';
import { difficulty, etaLabel, isVertical, journeyKm, recommendFirst } from '@/domain/journey';
import { nearFirst } from '@/domain/region';
import { t } from '@/i18n';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

export default function PickStep() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const units = useProfile((s) => s.units);
  const rec = useMemo(() => recommendFirst(FREE_CATALOG, scale, weeklyKm), [scale, weeklyKm]);
  const others = useMemo(
    () =>
      nearFirst(
        FREE_CATALOG.filter((l) => l.id !== rec.id && isVertical(l))
          .sort((a, b) => Math.abs(journeyKm(a, scale) - weeklyKm) - Math.abs(journeyKm(b, scale) - weeklyKm))
          .slice(0, 10),
      ).slice(0, 7),
    [rec, scale, weeklyKm],
  );
  const [id, setId] = useState(rec.id);
  const sel = FREE_CATALOG.find((l) => l.id === id) ?? rec;
  const km = journeyKm(sel, scale);
  const heroW = width - space.xl * 2;

  return (
    <Shell
      step={5}
      title={t('onboardingPick.title')}
      subtitle={t('onboardingPick.sub')}
      cta={t('onboardingPick.cta', { name: sel.name })}
      onNext={() => router.push({ pathname: '/onboarding/reveal', params: { id: sel.id } })}
    >
      <View style={{ height: heroW * 1.08, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: c.card }}>
        <Photo source={landmarkPhoto(sel)} style={StyleSheet.absoluteFill} fade={0.95} fadeFrom={0.25} />
        {!hasLandmarkPhoto(sel.id) ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: space.xxxl, alignItems: 'center' }}>
            <LandmarkArt landmark={sel} height={heroW * 0.46} width={heroW * 0.8} base="rgba(255,255,255,0.85)" />
          </View>
        ) : null}
        {sel.id === rec.id ? (
          <View style={{ position: 'absolute', top: space.l, left: space.l, flexDirection: 'row' }}>
            <Chip label={t('onboardingPick.recommended')} icon="star" selected />
          </View>
        ) : null}
        <View style={{ position: 'absolute', left: space.l, right: space.l, bottom: space.l, gap: space.m }}>
          <View style={{ gap: 2 }}>
            <Txt variant="largeTitle" tone="white">
              {sel.name}
            </Txt>
            <Txt variant="subhead" style={{ color: 'rgba(255,255,255,0.7)' }}>
              {sel.place} · {meters(sel.total, units)}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: space.xl }}>
            <Stat label={t('onboardingPick.journey')} value={num(distanceValue(km * 1000, units), km < 10 ? 1 : 0)} unit={distUnit(units)} size="S" />
            <Stat label={t('onboardingPick.pace')} value={etaLabel(km, weeklyKm)} size="S" />
            <Stat label={t('onboardingPick.level')} value={difficulty(sel, scale).label} size="S" />
          </View>
        </View>
      </View>
      <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.xs, marginTop: space.s }}>
        {t('onboardingPick.other')}
      </Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.m }}>
        {[rec, ...others].map((l) => (
          <LandmarkTile key={l.id} landmark={l} width={140} height={184} selected={l.id === id} caption={etaLabel(journeyKm(l, scale), weeklyKm)} onPress={() => setId(l.id)} />
        ))}
      </ScrollView>
    </Shell>
  );
}
