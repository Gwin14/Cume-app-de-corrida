import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { getLandmark, LANDMARK_BY_ID } from '@/data/landmarks';
import { startJourney } from '@/domain/engine';
import { meters, num, plural } from '@/domain/format';
import { journeyKm } from '@/domain/journey';
import { syncHealth } from '@/services/sync';
import { useOnboarding } from '@/store/onboarding';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { space, useColors } from '@/theme';

/** The one-way door: after this, onboarding leaves the stack for good. */
export default function Reveal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const l = getLandmark(id) ?? LANDMARK_BY_ID.paodeacucar;
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scale = useProfile((s) => s.scale);
  const name = useProfile((s) => s.name);
  const [ready, setReady] = useState(false);

  const go = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    startJourney(l.id);
    const { importHealth, importDemo } = useOnboarding.getState();
    useProfile.getState().set({ onboarded: true, createdAt: Date.now() });
    router.replace('/');
    if (importHealth || importDemo) {
      setTimeout(async () => {
        const r = await syncHealth(importDemo ? { demo: true } : {});
        if (r.imported) {
          const climbed = r.rewards.find((x) => x.kind === 'progress');
          toast({
            icon: 'mountain',
            title: `${r.imported} ${plural(r.imported, 'treino importado', 'treinos importados')}`,
            message: climbed && climbed.kind === 'progress' ? `Você já começou ${meters(climbed.to)} acima do chão. Toque para ver.` : 'Toque para ver suas conquistas.',
            href: `/run/summary/${r.ids[r.ids.length - 1]}?batch=1`,
          });
        }
      }, 900);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />
      <LandmarkScene
        landmark={l}
        progress={0}
        height={height * 0.66}
        sky={['#06080C', c.night]}
        style={{ marginTop: insets.top }}
        onFilled={() => setReady(true)}
      />
      <PressableScale
        onPress={() => router.back()}
        accessibilityLabel="Voltar"
        hitSlop={12}
        scaleTo={0.9}
        style={{
          position: 'absolute',
          top: insets.top + space.s,
          left: space.l,
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: 'rgba(255,255,255,0.14)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="chevronLeft" size={16} color="#FFFFFF" />
      </PressableScale>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.xl }}>
        <Animated.View entering={FadeInDown.duration(600).delay(700)} style={{ gap: space.s }}>
          <Txt variant="caption" weight="700" style={{ color: c.accent, letterSpacing: 1.6 }}>
            {(name ? `${name}, ` : '').toUpperCase()}SUA EXPEDIÇÃO COMEÇA AQUI
          </Txt>
          <Txt variant="title1" tone="white">
            {l.name}
          </Txt>
          <Txt variant="body" style={{ color: 'rgba(255,255,255,0.72)' }}>
            {meters(l.total)} até o topo · {num(journeyKm(l, scale), 1)} km de movimento. Cada atividade te leva mais alto.
          </Txt>
        </Animated.View>
        <Animated.View entering={FadeIn.duration(400).delay(ready ? 0 : 1100)}>
          <Button label="Vamos subir" icon="arrowUp" haptic={false} onPress={go} />
        </Animated.View>
      </View>
    </View>
  );
}
