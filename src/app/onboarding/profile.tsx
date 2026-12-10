import { router } from 'expo-router';
import { TextInput, View } from 'react-native';

import { Choice, Shell } from '@/components/onboarding/Shell';
import { Txt } from '@/components/ui';
import { useProfile, type Goal } from '@/store/profile';
import { radius, space, type as typeScale, useColors } from '@/theme';

const GOALS: { id: Goal; icon: 'walk' | 'flame' | 'flag' | 'heart' | 'globe'; title: string; subtitle: string }[] = [
  { id: 'start', icon: 'walk', title: 'Começar a me mexer', subtitle: 'Passos pequenos, sem pressão' },
  { id: 'consistency', icon: 'flame', title: 'Criar constância', subtitle: 'Treinar mais dias da semana' },
  { id: 'race', icon: 'flag', title: 'Treinar para uma prova', subtitle: '5 km, 10 km, meia ou maratona' },
  { id: 'health', icon: 'heart', title: 'Saúde e bem-estar', subtitle: 'Mais energia no dia a dia' },
  { id: 'explore', icon: 'globe', title: 'Explorar o mundo', subtitle: 'Conhecer lugares incríveis correndo' },
];

export default function ProfileStep() {
  const c = useColors();
  const name = useProfile((s) => s.name);
  const goal = useProfile((s) => s.goal);
  const set = useProfile((s) => s.set);
  return (
    <Shell step={1} title="Vamos montar sua *expedição*" subtitle="Duas perguntas rápidas para personalizar tudo." onNext={() => router.push('/onboarding/rhythm')}>
      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.xs }}>
          Como podemos te chamar?
        </Txt>
        <TextInput
          defaultValue={name}
          onChangeText={(t) => set({ name: t.trim().slice(0, 24) })}
          placeholder="Seu nome (opcional)"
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
        Qual é o seu objetivo?
      </Txt>
      {GOALS.map((g) => (
        <Choice key={g.id} icon={g.icon} title={g.title} subtitle={g.subtitle} selected={goal === g.id} onPress={() => set({ goal: g.id })} />
      ))}
    </Shell>
  );
}
