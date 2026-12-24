import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, TextInput, View } from 'react-native';

import { MemberAvatar } from '@/components/expeditions/MemberAvatar';
import { Button, Card, Group, Icon, Kicker, ProgressBar, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { canCreateExpedition } from '@/domain/access';
import { groupStatus, groupTotal, myContribution } from '@/domain/expeditions';
import { longDate, pct } from '@/domain/format';
import { countdownLabel } from '@/domain/seasons';
import { t } from '@/i18n';
import { expeditionsSupported, normalizeCode } from '@/services/cloudGroups';
import { errorMessage, joinExpedition, syncAllExpeditions } from '@/services/expeditions';
import { showPaywall } from '@/services/pro';
import { useActivities } from '@/store/activities';
import { useExpeditions } from '@/store/expeditions';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';
import { useNow } from '@/hooks/useNow';

export default function ExpeditionsScreen() {
  const c = useColors();
  const items = useExpeditions((s) => s.items);
  const acts = useActivities((s) => s.items);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const list = useMemo(() => Object.values(items).sort((a, b) => b.joinedAt - a.joinedAt), [items]);

  useEffect(() => {
    syncAllExpeditions();
  }, []);

  if (!expeditionsSupported()) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, backgroundColor: c.groupedBackground }}>
        <Txt tone="secondary" align="center">
          {t('expeditions.errors.unsupported')}
        </Txt>
      </View>
    );
  }

  const refresh = async () => {
    setRefreshing(true);
    await syncAllExpeditions(true);
    setRefreshing(false);
  };

  const join = async () => {
    const norm = normalizeCode(code);
    if (!norm) {
      toast({ icon: 'info', tone: 'neutral', title: t('expeditions.badCode') });
      return;
    }
    setJoining(true);
    try {
      await joinExpedition(norm);
      setCode('');
      router.push(`/expeditions/${norm}`);
    } catch (e) {
      toast({ icon: 'info', tone: 'neutral', title: errorMessage(e) });
    } finally {
      setJoining(false);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="on-drag"
      style={{ backgroundColor: c.groupedBackground }}
      contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 80 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.accent} />}
    >
      <Txt variant="callout" tone="secondary" style={{ paddingHorizontal: space.xs }}>
        {t('expeditions.intro')}
      </Txt>

      <Button label={t('expeditions.create')} icon="plus" haptic="medium" onPress={() => (canCreateExpedition() ? router.push('/expeditions/new') : showPaywall('expedition'))} />

      <Group header={t('expeditions.joinHeader')} footer={t('expeditions.joinFooter')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m }}>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase())}
            placeholder={t('expeditions.codePlaceholder')}
            placeholderTextColor={c.tertiaryLabel}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={60}
            returnKeyType="go"
            onSubmitEditing={join}
            style={{ flex: 1, color: c.label, fontSize: 17, fontFamily: 'GeistMono_500Medium', letterSpacing: 2, paddingVertical: 6 }}
          />
          <Button label={t('expeditions.join')} full={false} variant="secondary" disabled={joining || !code.trim()} onPress={join} />
        </View>
      </Group>

      {list.map((e) => {
        const l = getLandmark(e.landmarkId);
        if (!l) return null;
        const mine = myContribution(e, acts).climbed;
        const frac = Math.min(1, groupTotal(e, mine) / l.total);
        const status = groupStatus(e, now);
        return (
          <Card key={e.code} onPress={() => router.push(`/expeditions/${e.code}`)} style={{ gap: space.m }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Icon name={e.completedAt ? 'trophy' : 'people'} size={13} color={c.accent} />
              <Kicker>
                {e.completedAt
                  ? t('expeditions.wonOn', { date: longDate(e.completedAt) })
                  : status === 'ended'
                    ? t('expeditions.endedOn', { date: longDate(e.endAt) })
                    : `${l.name} · ${t('seasons.endsIn', { left: countdownLabel(e.endAt) })}`}
              </Kicker>
            </View>
            <Txt variant="title3">{e.name}</Txt>
            <ProgressBar value={frac} height={5} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <View style={{ flexDirection: 'row' }}>
                  {e.members.slice(0, 6).map((m, i) => (
                    <View key={m.id} style={{ marginLeft: i ? -8 : 0 }}>
                      <MemberAvatar name={m.name} uri={m.avatarUri} size={26} ring={m.isMe} />
                    </View>
                  ))}
                </View>
                <Txt variant="footnote" tone="secondary">
                  {t('expeditions.members', { count: Math.max(1, e.members.length) })}
                </Txt>
              </View>
              <Txt variant="statS" tone="accent">
                {pct(frac)}
              </Txt>
            </View>
          </Card>
        );
      })}

      {!list.length ? (
        <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.xl, borderRadius: radius.card }}>
          <Icon name="people" size={34} color={c.tertiaryLabel} />
          <Txt variant="footnote" tone="tertiary" align="center">
            {t('expeditions.empty')}
          </Txt>
        </View>
      ) : null}

      <Txt variant="footnote" tone="tertiary" align="center">
        {t('expeditions.privacy')}
      </Txt>
    </ScrollView>
  );
}
