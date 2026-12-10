import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { ScreenHeader } from '@/components/app/ScreenHeader';
import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { Chip, PhotoCard, ProgressBar, Stat, Txt } from '@/components/ui';
import { LANDMARKS } from '@/data/landmarks';
import { landmarkPhoto } from '@/data/photos';
import { meters, pct } from '@/domain/format';
import { etaLabel, journeyKm } from '@/domain/journey';
import type { Landmark } from '@/domain/types';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { space, useColors } from '@/theme';

const FILTERS: { id: string; label: string; test: (l: Landmark) => boolean }[] = [
  { id: 'all', label: 'Todos', test: () => true },
  { id: 'mountain', label: 'Montanhas', test: (l) => l.kind === 'mountain' },
  { id: 'building', label: 'Arranha-céus', test: (l) => l.kind === 'building' },
  { id: 'monument', label: 'Monumentos', test: (l) => l.kind === 'monument' },
  { id: 'crossing', label: 'Travessias', test: (l) => l.kind === 'crossing' },
  { id: 'brasil', label: 'Brasil', test: (l) => l.region === 'brasil' },
];

export default function SummitsScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [f, setF] = useState('all');
  const journeys = useJourney((s) => s.journeys);
  const currentId = useJourney((s) => s.currentId);
  const conquered = useJourney((s) => s.conquered);
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const units = useProfile((s) => s.units);
  const tileW = (width - space.l * 2 - space.m) / 2;

  const list = useMemo(() => {
    const test = FILTERS.find((x) => x.id === f)!.test;
    return LANDMARKS.filter(test).sort((a, b) => journeyKm(a, scale) - journeyKm(b, scale));
  }, [f, scale]);

  const current = currentId ? LANDMARKS.find((l) => l.id === currentId) : undefined;
  const cur = current ? journeys[current.id] : undefined;
  const showCurrent = current && cur && !cur.completedAt;
  const done = conquered.length;

  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ paddingBottom: 120, gap: space.xl }} showsVerticalScrollIndicator={false}>
      <ScreenHeader kicker="Expedições" title={'Escolha seu\npróximo *cume*'}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.l }}>
          <Stat label="Conquistados" value={`${done}/${LANDMARKS.length}`} size="M" />
          <View style={{ flex: 1, paddingBottom: 8 }}>
            <ProgressBar value={done / LANDMARKS.length} height={4} />
          </View>
        </View>
      </ScreenHeader>

      {showCurrent && current && cur ? (
        <View style={{ paddingHorizontal: space.l }}>
          <PhotoCard
            source={landmarkPhoto(current)}
            height={width * 0.72}
            kicker="Em andamento"
            title={current.name}
            subtitle={`${meters(cur.progress, units)} de ${meters(current.total, units)} · ${pct(cur.progress / current.total)}`}
            footer={<ProgressBar value={cur.progress / current.total} height={5} track="rgba(255,255,255,0.18)" style={{ marginTop: space.s }} />}
            onPress={() => router.push(`/landmark/${current.id}`)}
          />
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
        {FILTERS.map((x) => (
          <Chip key={x.id} label={x.label} selected={f === x.id} onPress={() => setF(x.id)} />
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: space.l, flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {list.map((l) => {
          const jp = journeys[l.id];
          const isDone = conquered.includes(l.id);
          const isCurrent = currentId === l.id && !jp?.completedAt;
          const caption = isDone
            ? 'Conquistado'
            : isCurrent
              ? `Em andamento · ${Math.round(((jp?.progress ?? 0) / l.total) * 100)}%`
              : jp && jp.progress > 0
                ? `Pausado · ${Math.round((jp.progress / l.total) * 100)}%`
                : etaLabel(journeyKm(l, scale), weeklyKm);
          return (
            <LandmarkTile
              key={l.id}
              landmark={l}
              width={tileW}
              height={tileW * 1.32}
              progress={jp ? jp.progress / l.total : 0}
              done={isDone}
              selected={isCurrent}
              caption={caption}
              onPress={() => router.push(`/landmark/${l.id}`)}
            />
          );
        })}
        {list.length === 0 ? (
          <Txt variant="callout" tone="secondary">
            Nada por aqui ainda.
          </Txt>
        ) : null}
      </View>
    </ScrollView>
  );
}
