import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Button, Txt } from '@/components/ui';
import { LANDMARK_BY_ID } from '@/data/landmarks';
import { space, useColors } from '@/theme';

/** Welcome — immersive, always night. */
export default function Welcome() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <LandmarkScene
        landmark={LANDMARK_BY_ID.everest}
        progress={0.62}
        from={0}
        height={height * 0.6}
        sky={['#06080C', c.night]}
        zoom={0.92}
        style={{ marginTop: insets.top }}
      />
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.xl }}>
        <Animated.View entering={FadeInDown.duration(500).delay(250)} style={{ gap: space.s }}>
          <Txt variant="caption" weight="700" style={{ color: c.accent, letterSpacing: 2 }}>
            CUME
          </Txt>
          <Txt variant="largeTitle" tone="white">
            Transforme cada passo em altitude.
          </Txt>
          <Txt variant="body" style={{ color: 'rgba(255,255,255,0.7)' }}>
            Corra ou caminhe e escale montanhas, arranha-céus e monumentos reais — no seu ritmo.
          </Txt>
        </Animated.View>
        <Animated.View entering={FadeInDown.duration(500).delay(380)}>
          <Button label="Começar" haptic="medium" onPress={() => router.push('/onboarding/profile')} />
        </Animated.View>
      </View>
    </View>
  );
}
