import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberAvatar } from '@/components/expeditions/MemberAvatar';
import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Button, Card, DotGrid, Icon, Kicker, ProgressBar, SectionHeader, Stat, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { groupStatus, groupTotal, myContribution, ranking } from '@/domain/expeditions';
import { longDate, meters, pct, relativeDay, shortDate } from '@/domain/format';
import { countdownLabel } from '@/domain/seasons';
import { t } from '@/i18n';
import { cloud, expeditionsSupported, type CloudGroup } from '@/services/cloudGroups';
import { errorMessage, joinExpedition, leaveExpedition, syncExpedition } from '@/services/expeditions';
import { shareExpeditionInvite } from '@/services/share';
import { useActivities } from '@/store/activities';
import { useExpeditions } from '@/store/expeditions';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';
import { useNow } from '@/hooks/useNow';

/** Group detail. Also the target of invite links: cume://expeditions/<code> */
export default function ExpeditionDetail() {
  const { code: raw, created } = useLocalSearchParams<{ code: string; created?: string }>();
  const code = (raw ?? '').toUpperCase();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const e = useExpeditions((s) => s.items[code]);
  const acts = useActivities((s) => s.items);
  const units = useProfile((s) => s.units);
  const name = useProfile((s) => s.name);
  const avatarUri = useProfile((s) => s.avatarUri);
  const [refreshing, setRefreshing] = useState(false);
  const [preview, setPreview] = useState<CloudGroup | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const now = useNow();

  // invited but not joined yet: show what it is first
  useEffect(() => {
    if (e || !expeditionsSupported()) return;
    cloud
      .fetchGroup(code)
      .then((g) => setPreview(g))
      .catch(() => setPreview(null));
  }, [code, e]);

  useEffect(() => {
    if (e) syncExpedition(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per open
  }, [code]);

  useEffect(() => {
    if (created && e) shareExpeditionInvite(code, e.name, e.landmarkId).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- right after creating
  }, [created]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await syncExpedition(code);
    setRefreshing(false);
  }, [code]);

  const mine = useMemo(() => (e ? myContribution(e, acts) : { climbed: 0, activities: 0 }), [e, acts]);

  if (!expeditionsSupported()) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, backgroundColor: c.groupedBackground }}>
        <Txt tone="secondary" align="center">
          {t('expeditions.errors.unsupported')}
        </Txt>
      </View>
    );
  }

  if (!e) {
    const l = preview ? getLandmark(preview.landmarkId) : undefined;
    const join = async () => {
      setBusy(true);
      try {
        await joinExpedition(code);
        toast({ icon: 'people', title: t('expeditions.joined') });
      } catch (err) {
        toast({ icon: 'info', tone: 'neutral', title: errorMessage(err) });
      } finally {
        setBusy(false);
      }
    };
    return (
      <View style={{ flex: 1, backgroundColor: c.groupedBackground, padding: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.l, justifyContent: 'center' }}>
        <Stack.Screen options={{ title: '' }} />
        <View style={{ alignItems: 'center', gap: space.m }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="people" size={28} color={c.onAccent} />
          </View>
          <Kicker>{t('expeditions.inviteKicker')}</Kicker>
          <Txt variant="title1" align="center">
            {preview === undefined ? '…' : preview && l ? preview.name : t('expeditions.errors.notFound')}
          </Txt>
          {preview && l ? (
            <Txt variant="body" tone="secondary" align="center">
              {t('expeditions.inviteBody', { owner: preview.ownerName, landmark: l.name, h: meters(l.total, units), date: longDate(preview.endAt) })}
            </Txt>
          ) : null}
        </View>
        {preview && l ? <Button label={t('expeditions.join')} icon="people" haptic="medium" loading={busy} onPress={join} /> : null}
        <Button label={t('challenge.notNow')} variant="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }

  const l = getLandmark(e.landmarkId);
  if (!l) return null;
  const total = groupTotal(e, mine.climbed);
  const frac = Math.min(1, total / l.total);
  const status = groupStatus(e, now);
  const rows = ranking(e, { name: name || t('common.explorer'), climbed: mine.climbed, avatarUri });
  const leader = rows[0]?.climbed ?? 0;
  const sceneH = Math.min(360, width * 0.85);

  const leave = () =>
    Alert.alert(t('expeditions.leaveTitle'), t('expeditions.leaveMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('expeditions.leave'),
        style: 'destructive',
        onPress: async () => {
          await leaveExpedition(code);
          router.back();
        },
      },
    ]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: c.groupedBackground }}
      contentContainerStyle={{ paddingBottom: insets.bottom + 60, gap: space.xl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.accent} />}
    >
      <Stack.Screen options={{ title: e.name }} />
      <View style={{ height: sceneH, backgroundColor: '#000' }}>
        <DotGrid gap={16} opacity={0.08} />
        <LandmarkScene landmark={l} progress={frac} height={sceneH} sky={['#000000', '#101010']} shiftY={0.04} autoRotate={!!e.completedAt} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
      </View>

      <View style={{ paddingHorizontal: space.l, gap: space.xl }}>
        <View style={{ gap: space.s }}>
          <Kicker>
            {e.completedAt
              ? t('expeditions.wonOn', { date: longDate(e.completedAt) })
              : status === 'ended'
                ? t('expeditions.endedOn', { date: longDate(e.endAt) })
                : `${shortDate(e.startAt)} – ${shortDate(e.endAt)} · ${t('seasons.endsIn', { left: countdownLabel(e.endAt) })}`}
          </Kicker>
          <Txt variant="hero">{l.name}</Txt>
        </View>

        <Card style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <Stat label={t('expeditions.together')} value={meters(Math.min(total, l.total), units)} size="L" style={{ flexShrink: 1 }} />
            <Txt variant="statM" tone="accent">
              {pct(frac)}
            </Txt>
          </View>
          <ProgressBar value={frac} />
          <Txt variant="footnote" tone="secondary">
            {frac >= 1 ? t('expeditions.reached') : t('expeditions.left', { h: meters(l.total - total, units) })}
          </Txt>
        </Card>

        <View style={{ gap: space.m }}>
          <SectionHeader title={t('expeditions.ranking')} />
          <Card padded={false} style={{ paddingVertical: space.s }}>
            {rows.map((m, i) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.separator }}>
                <Txt variant="statS" tone={i === 0 ? 'accent' : 'tertiary'} style={{ width: 22, fontSize: 15 }}>
                  {i + 1}
                </Txt>
                <MemberAvatar name={m.name} uri={m.avatarUri} size={38} ring={m.isMe} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Txt variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {m.isMe ? t('expeditions.you', { name: m.name }) : m.name}
                    </Txt>
                    {i === 0 && m.climbed > 0 ? <Icon name="crown" size={12} color={c.accent} /> : null}
                  </View>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: c.tertiaryFill, overflow: 'hidden' }}>
                    <View style={{ width: `${leader > 0 ? (m.climbed / leader) * 100 : 0}%`, height: 4, backgroundColor: m.isMe ? c.accent : c.gray2 }} />
                  </View>
                  <Txt variant="caption" tone="tertiary">
                    {m.isMe ? t('expeditions.activities', { count: mine.activities }) : t('expeditions.updated', { when: relativeDay(m.updatedAt) })}
                  </Txt>
                </View>
                <Txt variant="statS" style={{ fontSize: 15 }}>
                  {meters(m.climbed, units)}
                </Txt>
              </View>
            ))}
          </Card>
          <Txt variant="footnote" tone="tertiary" style={{ paddingHorizontal: space.xs }}>
            {e.syncedAt ? t('expeditions.synced', { when: relativeDay(e.syncedAt) }) : t('expeditions.notSynced')}
          </Txt>
        </View>

        <Card style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="label" tone="tertiary">
                {t('expeditions.codeLabel')}
              </Txt>
              <Txt mono weight="700" style={{ fontSize: 26, letterSpacing: 4, color: c.label }}>
                {code}
              </Txt>
            </View>
            <View style={{ width: 44, height: 44, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.elevated, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="link" size={18} color={c.label} />
            </View>
          </View>
          <Button label={t('expeditions.invite')} icon="share" onPress={() => shareExpeditionInvite(code, e.name, e.landmarkId)} />
        </Card>

        <Button label={t('expeditions.leave')} variant="plain" onPress={leave} />
      </View>
    </ScrollView>
  );
}
