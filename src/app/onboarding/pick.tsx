import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { Shell } from '@/components/onboarding/Shell';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Chip, Txt } from '@/components/ui';
import { LANDMARKS } from '@/data/landmarks';
import { meters, num } from '@/domain/format';
import { difficulty, etaLabel, isVertical, journeyKm, recommendFirst } from '@/domain/journey';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

export default function PickStep() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const rec = useMemo(() => recommendFirst(LANDMARKS, scale, weeklyKm), [scale, weeklyKm]);
  const others = useMemo(
    () =>
      LANDMARKS.filter((l) => l.id !== rec.id && isVertical(l))
        .sort((a, b) => Math.abs(journeyKm(a, scale) - weeklyKm) - Math.abs(journeyKm(b, scale) - weeklyKm))
        .slice(0, 7),
    [rec, scale, weeklyKm],
  );
  const [id, setId] = useState(rec.id);
  const sel = LANDMARKS.find((l) => l.id === id) ?? rec;
  const km = journeyKm(sel, scale);
  const heroW = width - space.xl * 2;

  return (
    <Shell
      step={5}
      title="Sua primeira conquista"
      subtitle="Escolhemos um cume que dá pra alcançar em cerca de uma semana no seu ritmo."
      cta={`Escalar ${sel.name}`}
      onNext={() => router.push({ pathname: '/onboarding/reveal', params: { id: sel.id } })}
    >
      <View style={{ borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: c.night, overflow: 'hidden', padding: space.l, gap: space.m }}>
        <View style={{ alignItems: 'center', height: 170, justifyContent: 'flex-end' }}>
          <LandmarkArt landmark={sel} height={150} width={heroW - space.l * 2} base="#2A313C" />
        </View>
        <View style={{ gap: space.xs }}>
          {sel.id === rec.id ? (
            <View style={{ flexDirection: 'row' }}>
              <Chip label="Recomendado pra você" icon="star" tone="accent" />
            </View>
          ) : null}
          <Txt variant="title2" tone="white">
            {sel.name}
          </Txt>
          <Txt variant="subhead" style={{ color: 'rgba(255,255,255,0.7)' }}>
            {sel.place} · {meters(sel.total)}
          </Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: space.l }}>
          {[
            ['Jornada', `${num(km, km < 10 ? 1 : 0)} km`],
            ['No seu ritmo', etaLabel(km, weeklyKm)],
            ['Nível', difficulty(sel, scale).label],
          ].map(([k, v]) => (
            <View key={k} style={{ gap: 2 }}>
              <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.55)' }}>
                {k}
              </Txt>
              <Txt variant="headline" tone="white" tabular>
                {v}
              </Txt>
            </View>
          ))}
        </View>
      </View>
      <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs, marginTop: space.s }}>
        OU ESCOLHA OUTRO DESAFIO
      </Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.m }}>
        {[rec, ...others].map((l) => (
          <LandmarkTile key={l.id} landmark={l} width={138} height={176} selected={l.id === id} caption={etaLabel(journeyKm(l, scale), weeklyKm)} onPress={() => setId(l.id)} />
        ))}
      </ScrollView>
    </Shell>
  );
}
