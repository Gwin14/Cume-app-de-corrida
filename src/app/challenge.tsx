import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Icon, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { startJourney } from '@/domain/engine';
import { daysFromNow, meters, num } from '@/domain/format';
import { journeyKm } from '@/domain/journey';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { space, useColors } from '@/theme';

/** Opened from a friend's link: cume://challenge?l=everest&from=Ana&d=30 */
export default function Challenge() {
  const { l: lid, from, d } = useLocalSearchParams<{ l?: string; from?: string; d?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scale = useProfile((s) => s.scale);
  const l = getLandmark(lid);
  const days = Math.max(1, Math.min(365, Number(d) || 30));
  const who = (from || 'Um amigo').slice(0, 40);

  if (!l) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.l, backgroundColor: c.groupedBackground, padding: space.xxl }}>
        <Txt variant="title3" align="center">
          Desafio inválido
        </Txt>
        <Txt tone="secondary" align="center">
          Este link não aponta para um lugar que conhecemos.
        </Txt>
        <Button label="Fechar" full={false} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }
  const km = journeyKm(l, scale);
  const accept = () => {
    startJourney(l.id, { deadline: daysFromNow(days), challenger: who });
    toast({ icon: 'swords', title: 'Desafio aceito!', message: `${days} dias para chegar ao topo do ${l.name}.` });
    router.dismissTo('/');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.night, paddingTop: space.xxl, paddingBottom: Math.max(insets.bottom, space.l), paddingHorizontal: space.xl }}>
      <StatusBar style="light" />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="swords" size={28} color={c.onAccent} />
        </View>
        <Animated.View entering={FadeInDown.duration(500)} style={{ alignItems: 'center', gap: space.s }}>
          <Txt variant="caption" weight="700" style={{ color: c.accent, letterSpacing: 1.6 }}>
            DESAFIO
          </Txt>
          <Txt variant="title1" tone="white" align="center">
            {who} te desafiou a subir o {l.name}
          </Txt>
          <Txt variant="body" style={{ color: 'rgba(255,255,255,0.65)' }} align="center">
            {meters(l.total)} · {num(km, 1)} km de movimento em {days} dias. Quem chega primeiro?
          </Txt>
        </Animated.View>
        <LandmarkArt landmark={l} progress={0} height={170} width={width - space.xl * 2} base="#2A2A2A" />
      </View>
      <View style={{ gap: space.s }}>
        <Button label="Aceitar desafio" icon="flag" haptic="medium" onPress={accept} />
        <Button label="Agora não" variant="plain" onPress={() => router.back()} />
      </View>
    </View>
  );
}
