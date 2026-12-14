import { router } from 'expo-router';
import { TextInput, View } from 'react-native';

import { Choice, Shell } from '@/components/onboarding/Shell';
import { Txt } from '@/components/ui';
import { tDyn, t } from '@/i18n';
import { useProfile, type Goal } from '@/store/profile';
import { radius, space, type as typeScale, useColors } from '@/theme';

const GOALS: { id: Goal; icon: 'walk' | 'flame' | 'flag' | 'heart' | 'globe' }[] = [
  { id: 'start', icon: 'walk' },
  { id: 'consistency', icon: 'flame' },
  { id: 'race', icon: 'flag' },
  { id: 'health', icon: 'heart' },
  { id: 'explore', icon: 'globe' },
];

export default function ProfileStep() {
  const c = useColors();
  const name = useProfile((s) => s.name);
  const goal = useProfile((s) => s.goal);
  const set = useProfile((s) => s.set);
  return (
    <Shell step={1} title={t('onboarding.profileTitle')} subtitle={t('onboarding.profileSub')} onNext={() => router.push('/onboarding/rhythm')}>
      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.xs }}>
          {t('onboarding.nameQ')}
        </Txt>
        <TextInput
          defaultValue={name}
          onChangeText={(v) => set({ name: v.trim().slice(0, 24) })}
          placeholder={t('onboarding.namePh')}
          placeholderTextColor={c.tertiaryLabel}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          textContentType="givenName"
          style={{
            ...typeScale.title3,
            color: c.label,
            backgroundColor: c.card,
            borderRadius: radius.tile,
            borderCurve: 'continuous',
            borderWidth: 1,
            borderColor: c.hairline,
            paddingHorizontal: space.l,
            height: 60,
          }}
        />
      </View>
      <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.xs, marginTop: space.s }}>
        {t('onboarding.goalQ')}
      </Txt>
      {GOALS.map((g) => (
        <Choice key={g.id} icon={g.icon} title={tDyn(`onboarding.goal.${g.id}.title`)} subtitle={tDyn(`onboarding.goal.${g.id}.sub`)} selected={goal === g.id} onPress={() => set({ goal: g.id })} />
      ))}
    </Shell>
  );
}
