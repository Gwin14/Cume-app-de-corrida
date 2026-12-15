import { SegmentedControl } from '@/components/ui/Segmented';
import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Choice, Shell } from '@/components/onboarding/Shell';
import { Card, Txt } from '@/components/ui';
import { PHOTOS } from '@/data/photos';
import { distanceValue, distUnit, num } from '@/domain/format';
import { t, tDyn } from '@/i18n';
import { useProfile, type Level, type PreferredActivity } from '@/store/profile';
import { space, useColors } from '@/theme';

const ACTS: { id: PreferredActivity; icon: 'run' | 'walk' | 'hike'; photo: number }[] = [
  { id: 'run', icon: 'run', photo: PHOTOS.run },
  { id: 'walk', icon: 'walk', photo: PHOTOS.walk },
  { id: 'both', icon: 'hike', photo: PHOTOS.hike },
];
const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];
const LEVEL_KM: Record<Level, number> = { beginner: 6, intermediate: 15, advanced: 30 };

export default function RhythmStep() {
  const c = useColors();
  const p = useProfile();
  const haptics = p.haptics;
  return (
    <Shell step={2} title={t('onboarding.rhythmTitle')} subtitle={t('onboarding.rhythmSub')} onNext={() => router.push('/onboarding/daily')}>
      {ACTS.map((a) => (
        <Choice key={a.id} icon={a.icon} photo={a.photo} title={tDyn(`onboarding.act.${a.id}.title`)} subtitle={tDyn(`onboarding.act.${a.id}.sub`)} selected={p.activity === a.id} onPress={() => p.set({ activity: a.id })} />
      ))}
      <Card style={{ gap: space.l, marginTop: space.s }}>
        <View style={{ gap: space.s }}>
          <Txt variant="headline">{t('onboarding.experience')}</Txt>
          <SegmentedControl
            values={[t('onboarding.beginner'), t('onboarding.intermediate'), t('onboarding.advanced')]}
            selectedIndex={LEVELS.indexOf(p.level)}
            onChange={(e) => {
              const level = LEVELS[e.nativeEvent.selectedSegmentIndex];
              p.set({ level, weeklyKm: LEVEL_KM[level] });
            }}
          />
        </View>
        <View style={{ gap: space.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Txt variant="headline">{t('onboarding.weekly')}</Txt>
            <Txt variant="statM" tone="accent">
              {num(distanceValue(p.weeklyKm * 1000, p.units))} {distUnit(p.units)}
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
            {t('onboarding.weeklyHint')}
          </Txt>
        </View>
        <View style={{ gap: space.s }}>
          <Txt variant="headline">{t('onboarding.daysPerWeek')}</Txt>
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
