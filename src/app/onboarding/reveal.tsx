import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentTitle, Annotation, Button, Icon, Kicker, Photo, PressableScale, Scribble, Txt } from '@/components/ui';
import { getLandmark, LANDMARK_BY_ID } from '@/data/landmarks';
import { landmarkPhoto } from '@/data/photos';
import { startJourney } from '@/domain/engine';
import { distLabel, meters } from '@/domain/format';
import { journeyKm } from '@/domain/journey';
import { t } from '@/i18n';
import { afterPaywall, showPaywall } from '@/services/pro';
import { syncHealth } from '@/services/sync';
import { useOnboarding } from '@/store/onboarding';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { space, useColors } from '@/theme';

const now = () => Date.now();

/** The one-way door: after this, onboarding leaves the stack for good. */
export default function Reveal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const l = getLandmark(id) ?? LANDMARK_BY_ID.paodeacucar;
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scale = useProfile((s) => s.scale);
  const name = useProfile((s) => s.name);
  const units = useProfile((s) => s.units);
  const [ready, setReady] = useState(false);
  // Slow push-in on the photo: the climb starts here.
  const zoom = useSharedValue(1.12);
  useEffect(() => {
    zoom.set(withTiming(1, { duration: 2400, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
    const h = setTimeout(() => setReady(true), 1100);
    return () => clearTimeout(h);
  }, [zoom]);
  const zoomStyle = useAnimatedStyle(() => ({ transform: [{ scale: zoom.get() }] }));

  const go = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    startJourney(l.id);
    const { importHealth, importDemo } = useOnboarding.getState();
    useProfile.getState().set({ onboarded: true, createdAt: now() });
    router.replace('/');
    // the first summit is already theirs; Pro is introduced once, and closing it is one tap
    setTimeout(() => showPaywall('onboarding'), 700);
    if (importHealth || importDemo) {
      setTimeout(async () => {
        const r = await syncHealth(importDemo ? { demo: true } : {});
        if (r.imported) {
          const climbed = r.rewards.find((x) => x.kind === 'progress');
          afterPaywall(() => toast({
            icon: 'mountain',
            title: t('onboardingReveal.imported', { count: r.imported }),
            message: climbed && climbed.kind === 'progress' ? t('onboardingReveal.head', { m: meters(climbed.to, units) }) : t('onboardingReveal.tap'),
            href: `/run/summary/${r.ids[r.ids.length - 1]}?batch=1`,
          }));
        }
      }, 900);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, zoomStyle]}>
        <Photo source={landmarkPhoto(l)} style={{ height: height * 0.78 }} fade={1} fadeFrom={0.3} top={0.55} />
      </Animated.View>
      <PressableScale
        onPress={() => router.back()}
        accessibilityLabel={t('common.back')}
        hitSlop={12}
        scaleTo={0.9}
        style={{
          position: 'absolute',
          top: insets.top + space.s,
          left: space.l,
          width: 36,
          height: 36,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.2)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="chevronLeft" size={16} color="#FFFFFF" />
      </PressableScale>
      <Animated.View entering={FadeIn.duration(500).delay(1400)} pointerEvents="none" style={{ position: 'absolute', top: insets.top + height * 0.08, right: space.xl }}>
        <Annotation rotate={-7}>{t('onboardingReveal.note')}</Annotation>
        <View style={{ alignSelf: 'flex-end', marginTop: 2, marginRight: space.xl }}>
          <Scribble kind="arrow" width={90} height={60} stroke={14} delay={1500} style={{ transform: [{ scaleX: -1 }] }} />
        </View>
      </Animated.View>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.xl }}>
        <Animated.View entering={FadeInDown.duration(600).delay(700)} style={{ gap: space.s }}>
          <Kicker tone="accent">{name ? t('onboardingReveal.kickerName', { name }) : t('onboardingReveal.kicker')}</Kicker>
          <AccentTitle text={t('onboardingReveal.title', { name: l.name })} variant="hero" />
          <Txt variant="body" style={{ color: 'rgba(255,255,255,0.72)' }}>
            {t('onboardingReveal.body', { m: meters(l.total, units), d: distLabel(journeyKm(l, scale) * 1000, units, 1) })}
          </Txt>
        </Animated.View>
        <Animated.View entering={FadeIn.duration(400).delay(ready ? 0 : 1100)}>
          <Button label={t('onboardingReveal.go')} haptic={false} arrow onPress={go} />
        </Animated.View>
      </View>
    </View>
  );
}
