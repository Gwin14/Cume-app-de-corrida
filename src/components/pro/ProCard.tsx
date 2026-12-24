import { StyleSheet, View } from 'react-native';

import { AccentTitle, ArrowButton, Kicker, Photo, PressableScale, Txt } from '@/components/ui';
import { PHOTOS } from '@/data/photos';
import { PRO_COUNT } from '@/domain/access';
import { t } from '@/i18n';
import { showPaywall } from '@/services/pro';
import { useHasPro } from '@/store/pro';
import { radius, space, useColors } from '@/theme';

/** Quiet invitation to Cume Pro. Renders nothing for subscribers or where Pro isn't sold. */
export function ProCard() {
  const c = useColors();
  if (useHasPro()) return null;
  return (
    <PressableScale
      onPress={() => showPaywall('settings')}
      haptic="light"
      scaleTo={0.98}
      accessibilityLabel={t('pro.cardBody')}
      style={{ height: 168, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' }}
    >
      <Photo source={PHOTOS.heroRidge} style={StyleSheet.absoluteFill} fade={0.92} fadeFrom={0} />
      <View style={{ flex: 1, justifyContent: 'space-between', padding: space.l + 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Kicker tone="white">Cume Pro</Kicker>
          <ArrowButton size={36} />
        </View>
        <View style={{ gap: space.xs }}>
          <AccentTitle text={t('pro.cardTitle', { n: PRO_COUNT })} variant="title1" />
          <Txt variant="footnote" style={{ color: 'rgba(255,255,255,0.72)' }}>
            {t('pro.cardBody')}
          </Txt>
        </View>
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }]} />
    </PressableScale>
  );
}
