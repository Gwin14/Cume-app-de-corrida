import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, PressableScale, ProgressBar, Txt } from '@/components/ui';
import { space, useColors } from '@/theme';

export const ONBOARDING_STEPS = 6;

/** Shared chrome for onboarding steps: back + progress, title, content, sticky CTA. */
export function Shell({
  step,
  title,
  subtitle,
  children,
  cta = 'Continuar',
  onNext,
  disabled,
  secondary,
  onSecondary,
}: {
  step: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
  cta?: string;
  onNext: () => void;
  disabled?: boolean;
  secondary?: string;
  onSecondary?: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <View style={{ paddingTop: insets.top + space.s, paddingHorizontal: space.l, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <PressableScale
          onPress={() => router.back()}
          hitSlop={12}
          scaleTo={0.9}
          accessibilityLabel="Voltar"
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tertiaryFill }}
        >
          <Icon name="chevronLeft" size={16} color={c.label} weight="semibold" />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <ProgressBar value={step / ONBOARDING_STEPS} from={(step - 1) / ONBOARDING_STEPS} height={6} />
        </View>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.xl, paddingBottom: space.xxxl, gap: space.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(380)} style={{ gap: space.s }}>
          <Txt variant="title1">{title}</Txt>
          {subtitle ? (
            <Txt variant="body" tone="secondary">
              {subtitle}
            </Txt>
          ) : null}
        </Animated.View>
        <Animated.View entering={FadeInDown.duration(420).delay(70)} style={{ gap: space.m }}>
          {children}
        </Animated.View>
      </ScrollView>
      <View style={{ paddingHorizontal: space.xl, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), gap: space.s }}>
        <Button label={cta} onPress={onNext} disabled={disabled} haptic="medium" />
        {secondary ? <Button label={secondary} variant="plain" size="md" onPress={onSecondary} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Large selectable option (single choice). */
export function Choice({
  icon,
  title,
  subtitle,
  selected,
  onPress,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        padding: space.l,
        borderRadius: 22,
        borderCurve: 'continuous',
        backgroundColor: c.card,
        borderWidth: 2,
        borderColor: selected ? c.accent : 'transparent',
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          borderCurve: 'continuous',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? c.accent : c.accentSoft,
        }}
      >
        <Icon name={icon} size={22} color={selected ? '#FFFFFF' : c.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="headline">{title}</Txt>
        {subtitle ? (
          <Txt variant="footnote" tone="secondary">
            {subtitle}
          </Txt>
        ) : null}
      </View>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          borderWidth: selected ? 0 : 2,
          borderColor: c.gray3,
          backgroundColor: selected ? c.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? <Icon name="check" size={13} color="#FFFFFF" weight="bold" /> : null}
      </View>
    </PressableScale>
  );
}
