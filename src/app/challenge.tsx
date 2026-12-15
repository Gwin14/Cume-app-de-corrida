import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Icon, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { startJourney } from '@/domain/engine';
import { daysFromNow, distLabel, meters } from '@/domain/format';
import { t } from '@/i18n';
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
  const units = useProfile((s) => s.units);
  const l = getLandmark(lid);
  const days = Math.max(1, Math.min(365, Number(d) || 30));
  const who = (from || t('share.aFriend')).slice(0, 40);

  if (!l) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.l, backgroundColor: c.groupedBackground, padding: space.xxl }}>
        <Txt variant="title3" align="center">
          {t('challenge.invalid')}
        </Txt>
        <Txt tone="secondary" align="center">
          {t('challenge.invalidMsg')}
        </Txt>
        <Button label={t('common.close')} full={false} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }
  const km = journeyKm(l, scale);
  const accept = () => {
    startJourney(l.id, { deadline: daysFromNow(days), challenger: who });
    toast({ icon: 'swords', title: t('challenge.accepted'), message: t('challenge.acceptedMsg', { days, name: l.name }) });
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
            {t('challenge.kicker')}
          </Txt>
          <Txt variant="title1" tone="white" align="center">
            {t('challenge.title', { who, name: l.name })}
          </Txt>
          <Txt variant="body" style={{ color: 'rgba(255,255,255,0.65)' }} align="center">
            {t('challenge.body', { h: meters(l.total, units), dist: distLabel(km * 1000, units, 1), days })}
          </Txt>
        </Animated.View>
        <LandmarkArt landmark={l} progress={0} height={170} width={width - space.xl * 2} base="#2A2A2A" />
      </View>
      <View style={{ gap: space.s }}>
        <Button label={t('challenge.accept')} icon="flag" haptic="medium" onPress={accept} />
        <Button label={t('challenge.notNow')} variant="plain" onPress={() => router.back()} />
      </View>
    </View>
  );
}
