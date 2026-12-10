import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { Chip, ProgressBar, Txt } from '@/components/ui';
import { LANDMARKS } from '@/data/landmarks';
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
  const tileW = (width - space.l * 2 - space.m) / 2;

  const list = useMemo(() => {
    const test = FILTERS.find((x) => x.id === f)!.test;
    return LANDMARKS.filter(test).sort((a, b) => journeyKm(a, scale) - journeyKm(b, scale));
  }, [f, scale]);

  const done = conquered.length;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ paddingBottom: 120, gap: space.l }}>
      <View style={{ paddingHorizontal: space.l, gap: space.s }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt variant="subhead" tone="secondary">
            {done} de {LANDMARKS.length} conquistados
          </Txt>
          <Txt variant="subhead" tone="accent" weight="600" tabular>
            {Math.round((done / LANDMARKS.length) * 100)}%
          </Txt>
        </View>
        <ProgressBar value={done / LANDMARKS.length} height={6} />
      </View>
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
              height={tileW * 1.22}
              progress={jp ? jp.progress / l.total : 0}
              done={isDone}
              selected={isCurrent}
              caption={caption}
              onPress={() => router.push(`/landmark/${l.id}`)}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}
