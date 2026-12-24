import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/app/Avatar';
import { ScreenHeader } from '@/components/app/ScreenHeader';
import { ProCard } from '@/components/pro/ProCard';
import { ArcGauge, DotMatrix } from '@/components/charts/Data';
import { Badge } from '@/components/game/Badge';
import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { ArrowButton, Card, DotGrid, Divider, Glow, Group, Kicker, ListRow, ProgressBar, SectionHeader, Stat, Txt } from '@/components/ui';
import { CATALOG, getLandmark } from '@/data/landmarks';
import { heightEquivalent } from '@/domain/compare';
import { addDays, altitudeValue, altUnit, dayKey, distanceValue, distUnit, duration, durationWords, meters, num } from '@/domain/format';
import { ACHIEVEMENTS, lifetimeAltitude, personalRecords, rankFor, rankTitle } from '@/domain/gamification';
import { t } from '@/i18n';
import { expeditionsSupported } from '@/services/cloudGroups';
import { totals } from '@/domain/stats';
import { editAvatar } from '@/services/avatar';
import { healthName } from '@/services/health';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

/** 0..1 — how many of the last 28 days had movement, against the user's own plan. */
function consistency(items: { startedAt: number }[], daysPerWeek: number) {
  const today = dayKey();
  const from = addDays(today, -27);
  const days = new Set(items.map((a) => dayKey(a.startedAt)).filter((k) => k >= from && k <= today));
  return Math.min(1, days.size / Math.max(1, daysPerWeek * 4));
}

export default function ProfileScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const items = useActivities((s) => s.items);
  const p = useProfile();
  const achievements = useGame((s) => s.achievements);
  const best = useGame((s) => s.streak.best);
  const postcards = useGame((s) => s.postcards);
  const conquered = useJourney((s) => s.conquered);

  const alt = useMemo(() => lifetimeAltitude(items, p.scale), [items, p.scale]);
  const rank = rankFor(alt);
  const tot = useMemo(() => totals(items), [items]);
  const score = useMemo(() => consistency(items, p.daysPerWeek), [items, p.daysPerWeek]);
  const prs = useMemo(() => personalRecords(items.filter((a) => a.type === 'run' || a.type === 'treadmill')), [items]);
  const unlocked = ACHIEVEMENTS.filter((a) => achievements[a.id]).sort((a, b) => achievements[b.id] - achievements[a.id]);
  const preview = [...unlocked, ...ACHIEVEMENTS.filter((a) => !achievements[a.id])].slice(0, 4);
  const inner = width - space.l * 2;
  const tileW = (inner - space.m) / 2;

  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ paddingBottom: 140, gap: space.xl }} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        kicker={t('profile.kicker', { level: rank.level, name: p.name || t('profile.you') })}
        title={t('profile.title', { rank: rank.title })}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <ArrowButton icon="gear" variant="glass" accessibilityLabel={t('profile.settings')} onPress={() => router.push('/settings')} />
            <Avatar size={44} editable onPress={editAvatar} />
          </View>
        }
      />

      <View style={{ paddingHorizontal: space.l, gap: space.xl }}>
        {/* altitude */}
        <View style={{ borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline, padding: space.l + 2, gap: space.m }}>
          <DotGrid gap={14} opacity={0.1} />
          <Glow size={inner * 1.1} opacity={0.18} style={{ right: -inner * 0.45, top: -inner * 0.55 }} />
          <Kicker>{t('profile.lifetimeAlt')}</Kicker>
          <Stat value={num(altitudeValue(alt, p.units))} unit={altUnit(p.units)} size="XL" />
          <Txt variant="footnote" tone="secondary">
            {t('profile.equals', { what: heightEquivalent(alt) })}
          </Txt>
          <ProgressBar value={rank.progress} height={5} track="rgba(255,255,255,0.1)" />
          <Txt variant="label" tone="tertiary">
            {rank.next ? t('profile.toNext', { m: meters(rank.next.min - alt, p.units), rank: rankTitle(rank.next.id) }) : t('profile.topRank')}
          </Txt>
        </View>

        {/* consistency + activity map */}
        <Card style={{ gap: space.l, alignItems: 'center' }}>
          <View style={{ alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' }}>
            <Kicker>{t('profile.consistency')}</Kicker>
            <Txt variant="label" tone="tertiary">
              {t('profile.goal', { n: p.daysPerWeek })}
            </Txt>
          </View>
          <ArcGauge value={score} size={Math.min(260, inner - 40)} caption={score >= 0.8 ? t('profile.unstoppable') : score >= 0.5 ? t('profile.onPace') : t('profile.warmingUp')} />
          <View style={{ alignSelf: 'stretch', gap: space.s }}>
            <Txt variant="label" tone="tertiary">
              {t('profile.last16')}
            </Txt>
            <DotMatrix items={items} width={inner - (space.l + 2) * 2} />
          </View>
        </Card>

        {/* totals */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
          {(
            [
              [t('profile.distance'), num(distanceValue(tot.m, p.units)), distUnit(p.units)],
              [t('profile.activities'), num(tot.n), ''],
              [t('profile.time'), durationWords(tot.sec) || t('common.min', { n: 0 }), ''],
              [t('profile.bestStreak'), num(best), t('profile.dayUnit', { count: best })],
            ] as const
          ).map(([k, v, u]) => (
            <Card key={k} style={{ width: tileW }}>
              <Stat label={k} value={v} unit={u || undefined} size="M" />
            </Card>
          ))}
        </View>

        {/* conquered */}
        <View style={{ gap: space.m }}>
          <SectionHeader title={t('profile.conquered')} action={conquered.length ? undefined : t('profile.explore')} onAction={() => router.push('/summits')} />
          {conquered.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.m }}>
              {[...conquered].reverse().map((id) => {
                const l = getLandmark(id);
                return l ? <LandmarkTile key={id} landmark={l} width={140} height={184} done onPress={() => router.push(`/landmark/${id}`)} /> : null;
              })}
            </ScrollView>
          ) : (
            <Card>
              <Txt variant="callout" tone="secondary">
                {t('profile.firstSummit', { n: CATALOG.length })}
              </Txt>
            </Card>
          )}
        </View>

        {/* achievements */}
        <View style={{ gap: space.m }}>
          <SectionHeader title={t('profile.medals')} action={`${unlocked.length}/${ACHIEVEMENTS.length}`} onAction={() => router.push('/achievements')} />
          <Card onPress={() => router.push('/achievements')}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {preview.map((a) => (
                <Badge key={a.id} a={a} unlocked={!!achievements[a.id]} size={58} />
              ))}
            </View>
          </Card>
        </View>

        {/* records */}
        <View style={{ gap: space.m }}>
          <SectionHeader title={t('profile.records')} action={t('profile.stats')} onAction={() => router.push('/stats')} />
          <Card padded={false}>
            {prs.map((r, i) => (
              <View key={r.key}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.l }}>
                  <Txt variant="label" tone="secondary">
                    {r.label}
                  </Txt>
                  <Txt variant="statS" tone={r.timeSec ? 'label' : 'tertiary'}>
                    {r.timeSec ? duration(r.timeSec) : '—'}
                  </Txt>
                </View>
                {i < prs.length - 1 ? <Divider inset={space.l} /> : null}
              </View>
            ))}
          </Card>
        </View>

        <ProCard />

        <Group>
          <ListRow icon="postcard" title={t('profile.postcards')} value={`${Object.keys(postcards).length}`} chevron onPress={() => router.push('/postcards')} />
          <Divider inset={58} />
          <ListRow icon="hourglass" title={t('profile.seasons')} chevron onPress={() => router.push('/seasons')} />
          <Divider inset={58} />
          {expeditionsSupported() ? (
            <>
              <ListRow icon="cloud" title={t('expeditions.profileRow')} chevron onPress={() => router.push('/expeditions')} />
              <Divider inset={58} />
            </>
          ) : null}
          <ListRow icon="download" title={t('profile.import')} chevron onPress={() => router.push('/import')} />
          <Divider inset={58} />
          <ListRow icon="health" title={healthName()} value={p.health.enabled ? t('profile.connected') : t('profile.off')} chevron onPress={() => router.push('/settings')} />
          <Divider inset={58} />
          <ListRow icon="gear" title={t('profile.settings')} chevron onPress={() => router.push('/settings')} />
        </Group>
      </View>
    </ScrollView>
  );
}
