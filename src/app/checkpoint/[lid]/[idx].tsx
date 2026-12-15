import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Icon, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { meters, shortDate } from '@/domain/format';
import { useGame } from '@/store/game';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';
import { t } from '@/i18n';

/** Postcard for a reached checkpoint (form sheet). */
export default function CheckpointSheet() {
  const { lid, idx } = useLocalSearchParams<{ lid: string; idx: string }>();
  const c = useColors();
  const { width } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const l = getLandmark(lid);
  const i = Number(idx);
  const cp = l?.checkpoints[i];
  const at = useGame((s) => s.postcards[`${lid}:${i}`]);
  if (!l || !cp) return null;
  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.xl, gap: space.l, paddingTop: space.xxl }}>
      <View style={{ borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: c.night, padding: space.xl, gap: space.l, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="postcard" size={14} color={c.accent} />
            <Txt variant="caption" weight="700" style={{ color: c.accent, letterSpacing: 1.2 }}>
              {t('postcards.caps')}
            </Txt>
          </View>
          {at ? (
            <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.6)' }}>
              {shortDate(at)}
            </Txt>
          ) : null}
        </View>
        <View style={{ alignItems: 'center' }}>
          <LandmarkArt landmark={l} progress={cp.at / l.total} height={150} width={width - space.xl * 4} base="#2A2A2A" />
        </View>
        <View style={{ gap: space.xs }}>
          <Txt variant="title2" tone="white">
            {cp.name}
          </Txt>
          <Txt variant="subhead" style={{ color: 'rgba(255,255,255,0.65)' }}>
            {l.name} · {meters(cp.at, units)}
          </Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <Icon name="bulb" size={18} color={c.accent} />
        <Txt variant="body" style={{ flex: 1 }} selectable>
          {cp.fact}
        </Txt>
      </View>
      <Button label={t('postcards.share')} icon="share" variant="tinted" onPress={() => router.push({ pathname: '/share', params: { checkpoint: `${l.id}:${i}` } })} />
    </ScrollView>
  );
}
