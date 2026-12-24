import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentTitle, Button, Icon, Kicker, PressableScale, ProgressBar, Txt } from '@/components/ui';
import { radius, space, useColors } from '@/theme';
import { t } from '@/i18n';

export const ONBOARDING_STEPS = 6;

/** Story-style segmented progress. */
function Segments({ step }: { step: number }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: ONBOARDING_STEPS }, (_, i) => (
        <View key={i} style={{ flex: 1 }}>
          {i === step - 1 ? (
            <ProgressBar value={1} from={0} height={4} duration={500} />
          ) : (
            <View style={{ height: 4, borderRadius: 2, backgroundColor: i < step ? c.accent : c.tertiaryFill }} />
          )}
        </View>
      ))}
    </View>
  );
}

/** Shared chrome for onboarding steps: back + progress, title, content, sticky CTA. */
export function Shell({
  step,
  title,
  subtitle,
  children,
  cta = t('common.continue'),
  onNext,
  disabled,
  secondary,
  onSecondary,
}: {
  step: number;
  /** wrap the highlighted word in *asterisks* */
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
          accessibilityLabel={t('common.back')}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'rgba(255,255,255,0.2)',
          }}
        >
          <Icon name="chevronLeft" size={16} color={c.label} weight="semibold" />
        </PressableScale>
        <Segments step={step} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.xl, paddingTop: space.xxl, paddingBottom: space.xxxl, gap: space.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(380)} style={{ gap: space.m }}>
          <Kicker>{t('onboarding.stepOf', { step, total: ONBOARDING_STEPS })}</Kicker>
          <AccentTitle text={title} variant="largeTitle" />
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
        <Button label={cta} onPress={onNext} disabled={disabled} haptic="medium" arrow />
        {secondary ? <Button label={secondary} variant="plain" size="md" onPress={onSecondary} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Large selectable option (single choice). Selected = solid volt. */
export function Choice({
  icon,
  photo,
  title,
  subtitle,
  selected,
  onPress,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  /** optional B&W photo instead of the icon tile */
  photo?: number;
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const fg = selected ? c.onAccent : c.label;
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
        padding: space.m,
        paddingRight: space.l,
        borderRadius: radius.card,
        borderCurve: 'continuous',
        backgroundColor: selected ? c.accent : c.card,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: selected ? c.accent : c.hairline,
      }}
    >
      {photo ? (
        <Image source={photo} style={{ width: 56, height: 56, borderRadius: radius.tile }} contentFit="cover" />
      ) : (
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: radius.tile,
            borderCurve: 'continuous',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: selected ? c.onAccent : c.tertiaryFill,
          }}
        >
          <Icon name={icon} size={24} color={selected ? c.accent : c.label} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="headline" rounded weight="700" style={{ color: fg }}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt variant="footnote" style={{ color: selected ? 'rgba(10,10,10,0.66)' : c.secondaryLabel }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          borderWidth: selected ? 0 : 1.5,
          borderColor: 'rgba(255,255,255,0.25)',
          backgroundColor: selected ? c.onAccent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? <Icon name="check" size={13} color={c.accent} weight="bold" /> : null}
      </View>
    </PressableScale>
  );
}
