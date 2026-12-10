import { SegmentedControl } from '@/components/ui/Segmented';
import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Choice, Shell } from '@/components/onboarding/Shell';
import { Card, Txt } from '@/components/ui';
import { PHOTOS } from '@/data/photos';
import { useProfile, type Level, type PreferredActivity } from '@/store/profile';
import { space, useColors } from '@/theme';

const ACTS: { id: PreferredActivity; icon: 'run' | 'walk' | 'hike'; photo: number; title: string; subtitle: string }[] = [
  { id: 'run', icon: 'run', photo: PHOTOS.run, title: 'Correr', subtitle: 'Do trote leve ao tiro' },
  { id: 'walk', icon: 'walk', photo: PHOTOS.walk, title: 'Caminhar', subtitle: 'Cada passo conta igual' },
  { id: 'both', icon: 'hike', photo: PHOTOS.hike, title: 'Um pouco de cada', subtitle: 'Corrida, caminhada, trilha, escadas' },
];
const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];
const LEVEL_KM: Record<Level, number> = { beginner: 6, intermediate: 15, advanced: 30 };

export default function RhythmStep() {
  const c = useColors();
  const p = useProfile();
  const haptics = p.haptics;
  return (
    <Shell step={2} title="Qual é o seu *ritmo*?" subtitle="A gente ajusta as metas e o tamanho das montanhas pra você." onNext={() => router.push('/onboarding/daily')}>
      {ACTS.map((a) => (
        <Choice key={a.id} icon={a.icon} photo={a.photo} title={a.title} subtitle={a.subtitle} selected={p.activity === a.id} onPress={() => p.set({ activity: a.id })} />
      ))}
      <Card style={{ gap: space.l, marginTop: space.s }}>
        <View style={{ gap: space.s }}>
          <Txt variant="headline">Experiência</Txt>
          <SegmentedControl
            values={['Iniciante', 'Intermediário', 'Avançado']}
            selectedIndex={LEVELS.indexOf(p.level)}
            onChange={(e) => {
              const level = LEVELS[e.nativeEvent.selectedSegmentIndex];
              p.set({ level, weeklyKm: LEVEL_KM[level] });
            }}
          />
        </View>
        <View style={{ gap: space.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Txt variant="headline">Volume por semana</Txt>
            <Txt variant="statM" tone="accent">
              {p.weeklyKm} km
            </Txt>
          </View>
          <Slider
            minimumValue={2}
            maximumValue={80}
            step={1}
            value={p.weeklyKm}
            minimumTrackTintColor={c.accent}
            thumbTintColor={process.env.EXPO_OS === 'ios' ? undefined : c.accent}
            onValueChange={(v) => {
              if (haptics && Math.round(v) % 5 === 0) Haptics.selectionAsync();
              p.set({ weeklyKm: Math.round(v) });
            }}
          />
          <Txt variant="footnote" tone="secondary">
            Um chute honesto. Dá pra mudar depois.
          </Txt>
        </View>
        <View style={{ gap: space.s }}>
          <Txt variant="headline">Dias por semana</Txt>
          <SegmentedControl
            values={['2', '3', '4', '5', '6', '7']}
            selectedIndex={Math.max(0, p.daysPerWeek - 2)}
            onChange={(e) => p.set({ daysPerWeek: e.nativeEvent.selectedSegmentIndex + 2 })}
          />
        </View>
      </Card>
    </Shell>
  );
}
