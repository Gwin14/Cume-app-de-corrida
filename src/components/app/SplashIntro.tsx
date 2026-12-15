import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentTitle, Annotation, DotGrid, Glow, Kicker, Photo, Scribble } from '@/components/ui/Brand';
import { CountUp } from '@/components/ui/CountUp';
import { Txt } from '@/components/ui/Txt';
import { PHOTOS } from '@/data/photos';
import { altitudeValue, altUnit, num } from '@/domain/format';
import { t } from '@/i18n';
import { useProfile } from '@/store/profile';
import { easeInOut, easeOut } from '@/theme';

/** Must match `imageWidth` of the expo-splash-screen plugin in app.json. */
const SPLASH_SIZE = 180;
const HOLD = 2350;

const thousands = (n: number) => num(n);

/**
 * Cold-start opening. Starts on the exact frame of the native splash (same mark, same spot),
 * then the mark gives way to a full editorial cover — B&W summit, dotted texture,
 * lime headline, altitude ticking up — and dissolves into the app. Tap to skip.
 */
export function SplashIntro({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const units = useProfile((s) => s.units);
  const insets = useSafeAreaInsets();
  const leaving = useRef(false);

  const markOut = useSharedValue(0);
  const photoIn = useSharedValue(0);
  const veil = useSharedValue(1);

  const finish = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    veil.set(
      withTiming(0, { duration: reduce ? 200 : 440, easing: easeOut }, (f) => {
        if (f) runOnJS(onDone)();
      }),
    );
  }, [onDone, reduce, veil]);

  useEffect(() => {
    // mounted on the native splash's exact frame: now it can cut away (no-op when resuming from background)
    SplashScreen.hideAsync().catch(() => {});
    markOut.set(withTiming(1, { duration: reduce ? 1 : 520, easing: easeInOut }));
    photoIn.set(withTiming(1, { duration: reduce ? 1 : 1900, easing: easeOut }));
    const t = setTimeout(finish, reduce ? 1200 : HOLD);
    return () => clearTimeout(t);
  }, [finish, markOut, photoIn, reduce]);

  const rootStyle = useAnimatedStyle(() => ({
    opacity: veil.get(),
    transform: [{ scale: 1 + (1 - veil.get()) * 0.06 }],
  }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: 1 - markOut.get(),
    transform: [{ scale: 1 + markOut.get() * 0.35 }],
  }));
  const photoStyle = useAnimatedStyle(() => ({
    opacity: photoIn.get(),
    transform: [{ scale: 1.14 - photoIn.get() * 0.14 }],
  }));

  const enter = (delay: number) => (reduce ? undefined : FadeInDown.delay(delay).duration(620).easing(easeOut));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, rootStyle]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={finish} accessibilityRole="button" accessibilityLabel={t('misc.skipIntro')}>
        {/* the cover */}
        <Animated.View style={[StyleSheet.absoluteFill, photoStyle]}>
          <Photo source={PHOTOS.summit} style={StyleSheet.absoluteFill} top={0.92} fade={0.95} fadeFrom={0.55} />
        </Animated.View>
        <DotGrid opacity={0.12} />
        <Glow size={520} opacity={0.22} style={{ top: -200, left: -160 }} />

        <View style={[styles.content, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 22 }]}>
          <Animated.View entering={enter(380)} style={styles.topRow}>
            <Kicker tone="white">{t('misc.splashKicker', { year: '2027' })}</Kicker>
            <Txt variant="label" tone="tertiary" tabular>
              N 01
            </Txt>
          </Animated.View>

          <Animated.View entering={enter(480)} style={{ marginTop: 18 }}>
            <AccentTitle text={t('misc.splashTitle')} variant="display" />
          </Animated.View>
          <Animated.View entering={enter(620)} style={{ marginTop: -6, marginLeft: 4 }}>
            <Scribble kind="swoosh" width={230} height={40} stroke={7} delay={reduce ? 0 : 900} duration={700} />
          </Animated.View>

          <View style={{ flex: 1 }} />

          {/* note pointing at the climber */}
          <Animated.View entering={reduce ? undefined : FadeIn.delay(1150).duration(500)} style={styles.note}>
            <Annotation rotate={-8} size={30}>
              {t('misc.splashNote')}
            </Annotation>
            <Scribble kind="arrow" width={92} height={50} stroke={6} delay={reduce ? 0 : 1250} duration={520} style={{ marginTop: -2, marginLeft: 36, transform: [{ rotate: '24deg' }] }} />
          </Animated.View>

          <View style={{ flex: 1.15 }} />

          <Animated.View entering={enter(700)} style={styles.bottomRow}>
            <View style={{ gap: 4 }}>
              <Txt variant="label" tone="tertiary">
                {t('misc.lifetimeAlt')}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <CountUp variant="statXL" tone="accent" to={Math.round(altitudeValue(8849, units))} duration={1500} delay={reduce ? 0 : 760} format={thousands} />
                <Txt variant="statM" tone="secondary">
                  {altUnit(units)}
                </Txt>
              </View>
            </View>
            <Image source={require('../../../assets/images/splash-icon.png')} style={{ width: 64, height: 64, marginBottom: -4 }} contentFit="contain" />
          </Animated.View>
        </View>

        {/* opening frame — identical to the native splash, then gives way */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, markStyle]}>
          <Image source={require('../../../assets/images/splash-icon.png')} style={styles.mark} contentFit="contain" />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#050505', zIndex: 1000 },
  center: { alignItems: 'center', justifyContent: 'center' },
  mark: { width: SPLASH_SIZE, height: SPLASH_SIZE },
  content: { flex: 1, paddingHorizontal: 22 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  note: { alignSelf: 'flex-start', marginLeft: '8%' },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
});
