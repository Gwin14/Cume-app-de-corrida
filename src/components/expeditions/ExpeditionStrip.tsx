import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { Card, Icon, Kicker, ProgressBar, SectionHeader, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { groupTotal, myContribution } from '@/domain/expeditions';
import { pct } from '@/domain/format';
import { countdownLabel } from '@/domain/seasons';
import { t } from '@/i18n';
import { expeditionsSupported } from '@/services/cloudGroups';
import { useActivities } from '@/store/activities';
import { useExpeditions } from '@/store/expeditions';
import { space, useColors } from '@/theme';

import { MemberAvatar } from './MemberAvatar';
import { useNow } from '@/hooks/useNow';

/** Home: the groups still climbing. Hidden on Android / Expo Go and when there are none. */
export function ExpeditionStrip() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const items = useExpeditions((s) => s.items);
  const acts = useActivities((s) => s.items);
  const now = useNow();
  const open = useMemo(() => Object.values(items).filter((e) => now <= e.endAt).sort((a, b) => a.endAt - b.endAt), [items, now]);
  if (!expeditionsSupported() || !open.length) return null;
  const cardW = open.length > 1 ? width * 0.74 : width - space.l * 2;

  return (
    <View style={{ gap: space.m, marginHorizontal: -space.l }}>
      <View style={{ paddingHorizontal: space.l }}>
        <SectionHeader title={t('home.groups')} action={t('common.seeAll')} onAction={() => router.push('/expeditions')} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.m }}>
        {open.map((e) => {
          const l = getLandmark(e.landmarkId);
          if (!l) return null;
          const mine = myContribution(e, acts).climbed;
          const frac = Math.min(1, groupTotal(e, mine) / l.total);
          return (
            <Card key={e.code} onPress={() => router.push(`/expeditions/${e.code}`)} style={{ width: cardW, gap: space.m }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <Icon name="people" size={13} color={c.accent} />
                <Kicker>{`${l.name} · ${countdownLabel(e.endAt)}`}</Kicker>
              </View>
              <Txt variant="title3" numberOfLines={1}>
                {e.name}
              </Txt>
              <ProgressBar value={frac} height={5} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row' }}>
                  {e.members.slice(0, 5).map((m, i) => (
                    <View key={m.id} style={{ marginLeft: i ? -8 : 0 }}>
                      <MemberAvatar name={m.name} uri={m.avatarUri} size={26} ring={m.isMe} />
                    </View>
                  ))}
                </View>
                <Txt variant="statS" tone="accent">
                  {pct(frac)}
                </Txt>
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}
