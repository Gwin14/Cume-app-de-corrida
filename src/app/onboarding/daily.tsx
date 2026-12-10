import { SegmentedControl } from '@/components/ui/Segmented';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Choice, Shell } from '@/components/onboarding/Shell';
import { Card, Chip, Txt } from '@/components/ui';
import { LANDMARK_BY_ID } from '@/data/landmarks';
import { journeyKm } from '@/domain/journey';
import { num } from '@/domain/format';
import { SCALE_M_PER_KM, useProfile, type Scale } from '@/store/profile';
import { space } from '@/theme';

const DIST = [1000, 2000, 3000, 5000, 8000];
const TIME = [10, 15, 20, 30, 45];
const SCALES: { id: Scale; title: string; icon: 'walk' | 'mountain' | 'flame' }[] = [
  { id: 'light', title: 'Leve', icon: 'walk' },
  { id: 'standard', title: 'Padrão', icon: 'mountain' },
  { id: 'epic', title: 'Épica', icon: 'flame' },
];

export default function DailyStep() {
  const p = useProfile();
  const isDist = p.dailyGoal.kind === 'distance';
  return (
    <Shell step={3} title="Sua meta diária" subtitle="Bater a meta mantém sua sequência acesa. Comece pequeno — dá pra aumentar." onNext={() => router.push('/onboarding/connect')}>
      <Card style={{ gap: space.l }}>
        <SegmentedControl
          values={['Distância', 'Tempo']}
          selectedIndex={isDist ? 0 : 1}
          onChange={(e) =>
            p.set({ dailyGoal: e.nativeEvent.selectedSegmentIndex === 0 ? { kind: 'distance', value: 2000 } : { kind: 'time', value: 20 } })
          }
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {(isDist ? DIST : TIME).map((v) => (
            <Chip
              key={v}
              label={isDist ? `${num(v / 1000, 1)} km` : `${v} min`}
              selected={p.dailyGoal.value === v}
              onPress={() => p.set({ dailyGoal: { kind: p.dailyGoal.kind, value: v } })}
            />
          ))}
        </View>
      </Card>
      <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs, marginTop: space.s }}>
        ESCALA DA AVENTURA
      </Txt>
      {SCALES.map((s) => (
        <Choice
          key={s.id}
          icon={s.icon}
          title={`${s.title} · 1 km = ${SCALE_M_PER_KM[s.id]} m`}
          subtitle={`Everest em ≈ ${num(journeyKm(LANDMARK_BY_ID.everest, s.id))} km`}
          selected={p.scale === s.id}
          onPress={() => p.set({ scale: s.id })}
        />
      ))}
      <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs }}>
        Subidas de verdade também contam: o desnível real das suas atividades sobe junto com você.
      </Txt>
    </Shell>
  );
}
