import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentTitle, Annotation, Button, Kicker, Photo, Scribble, Stat, Txt } from '@/components/ui';
import { CATALOG } from '@/data/landmarks';
import { altitudeValue, altUnit, num } from '@/domain/format';
import { t } from '@/i18n';
import { useProfile } from '@/store/profile';
import { PHOTOS } from '@/data/photos';
import { space, useColors } from '@/theme';

/** Welcome — full-bleed B&W photography, one volt word, a hand-drawn promise. */
export default function Welcome() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const photoH = height * 0.74;
  const units = useProfile((s) => s.units);
  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <Photo source={PHOTOS.heroRidge} style={[StyleSheet.absoluteFill, { height: photoH }]} fade={1} fadeFrom={0.45} top={0.5} />

      {/* hand-drawn note pointing at the runner on the ridge */}
      <Animated.View entering={FadeIn.duration(500).delay(900)} style={{ position: 'absolute', top: photoH * 0.2, right: space.l, alignItems: 'flex-end' }}>
        <Annotation rotate={-8} size={30}>
          {t('onboarding.welcomeNote')}
        </Annotation>
      </Animated.View>
      <Scribble kind="arrow" width={width * 0.42} height={70} stroke={4} delay={1100} duration={700} style={{ position: 'absolute', top: photoH * 0.2 + 34, right: width * 0.2, transform: [{ scaleX: -1 }] }} />

      <View style={{ position: 'absolute', top: insets.top + space.m, left: space.xl, right: space.xl, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt variant="title3" tone="white" style={{ letterSpacing: 2 }}>
          CUME
        </Txt>
        <Kicker tone="white">{t('onboarding.welcomeKicker')}</Kicker>
      </View>

      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.xxl }}>
        <Animated.View entering={FadeInDown.duration(600).delay(200)} style={{ gap: space.m }}>
          <View>
            <AccentTitle text={t('onboarding.welcomeTitle')} variant="display" />
            <Scribble kind="swoosh" width={width * 0.62} height={34} stroke={5} delay={700} style={{ marginTop: -6, marginLeft: width * 0.18 }} />
          </View>
          <Txt variant="body" style={{ color: 'rgba(255,255,255,0.7)' }}>
            {t('onboarding.welcomeBody')}
          </Txt>
        </Animated.View>
        <Animated.View entering={FadeInDown.duration(600).delay(380)} style={{ flexDirection: 'row', gap: space.xl }}>
          <Stat label={t('onboarding.statSummits')} value={num(CATALOG.length)} size="S" />
          <Stat label="Everest" value={num(altitudeValue(8849, units))} unit={altUnit(units)} size="S" />
          <Stat label={t('onboarding.statAccounts')} value={num(0)} size="S" />
        </Animated.View>
        <Animated.View entering={FadeInDown.duration(600).delay(520)} style={{ gap: space.s }}>
          <Button label={t('onboarding.start')} haptic="medium" arrow onPress={() => router.push('/onboarding/profile')} />
          <Txt variant="caption" tone="tertiary" align="center">
            {t('onboarding.noSignup')}
          </Txt>
        </Animated.View>
      </View>
    </View>
  );
}
