import { SegmentedControl } from '@/components/ui/Segmented';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Choice, Shell } from '@/components/onboarding/Shell';
import { Card, Chip, Txt } from '@/components/ui';
import { LANDMARK_BY_ID } from '@/data/landmarks';
import { journeyKm } from '@/domain/journey';
import { altitude, distLabel, distUnit, MI } from '@/domain/format';
import { t } from '@/i18n';
import { SCALE_M_PER_KM, scaleLabel, useProfile, type Scale } from '@/store/profile';
import { space } from '@/theme';

const DIST = [1000, 2000, 3000, 5000, 8000];
const TIME = [10, 15, 20, 30, 45];
const SCALES: { id: Scale; icon: 'walk' | 'mountain' | 'flame' }[] = [
  { id: 'light', icon: 'walk' },
  { id: 'standard', icon: 'mountain' },
  { id: 'epic', icon: 'flame' },
];

export default function DailyStep() {
  const p = useProfile();
  const isDist = p.dailyGoal.kind === 'distance';
  const perUnit = p.units === 'imperial' ? MI / 1000 : 1;
  return (
    <Shell step={3} title={t('onboarding.dailyTitle')} subtitle={t('onboarding.dailySub')} onNext={() => router.push('/onboarding/connect')}>
      <Card style={{ gap: space.l }}>
        <SegmentedControl
          values={[t('onboarding.distance'), t('onboarding.time')]}
          selectedIndex={isDist ? 0 : 1}
          onChange={(e) =>
            p.set({ dailyGoal: e.nativeEvent.selectedSegmentIndex === 0 ? { kind: 'distance', value: 2000 } : { kind: 'time', value: 20 } })
          }
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {(isDist ? DIST : TIME).map((v) => (
            <Chip
              key={v}
              label={isDist ? distLabel(v, p.units, 1) : t('common.min', { n: v })}
              selected={p.dailyGoal.value === v}
              onPress={() => p.set({ dailyGoal: { kind: p.dailyGoal.kind, value: v } })}
            />
          ))}
        </View>
      </Card>
      <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.xs, marginTop: space.s }}>
        {t('onboarding.scaleLabel')}
      </Txt>
      {SCALES.map((s) => (
        <Choice
          key={s.id}
          icon={s.icon}
          title={t('onboarding.scaleRow', { scale: scaleLabel(s.id), unit: distUnit(p.units), m: altitude(SCALE_M_PER_KM[s.id] * perUnit, p.units) })}
          subtitle={t('onboarding.scaleEverest', { d: distLabel(journeyKm(LANDMARK_BY_ID.everest, s.id) * 1000, p.units, 0) })}
          selected={p.scale === s.id}
          onPress={() => p.set({ scale: s.id })}
        />
      ))}
      <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs }}>
        {t('onboarding.realClimb')}
      </Txt>
    </Shell>
  );
}
