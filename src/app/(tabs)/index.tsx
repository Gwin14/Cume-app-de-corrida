import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/app/Avatar';
import { Bars } from '@/components/charts/Bars';
import { ActivityRow } from '@/components/activity/ActivityRow';
import { ReplayVideoCard } from '@/components/activity/ReplayVideoCard';
import { QuestList } from '@/components/journey/QuestList';
import { StreakPill } from '@/components/journey/StreakPill';
import { WeekStrip } from '@/components/journey/WeekStrip';
import { LandmarkScene } from '@/components/three/LandmarkScene';
import {
  AccentTitle,
  ArrowButton,
  Button,
  Card,
  DotGrid,
  Icon,
  Kicker,
  Photo,
  PressableScale,
  ProgressBar,
  Ring,
  SectionHeader,
  Stat,
  Txt,
} from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { PHOTOS } from '@/data/photos';
import { SeasonCard } from '@/components/seasons/SeasonCard';
import { ExpeditionStrip } from '@/components/expeditions/ExpeditionStrip';
import { addDays, dayKey, daysUntil, distanceValue, distLabel, distUnit, fromDayKey, meters, num, partOfDayGreeting, pct, weekdayShort } from '@/domain/format';
import { isVertical , etaLabel, kmForUnits, nextCheckpointIndex } from '@/domain/journey';
import { t } from '@/i18n';
import { todayActivities } from '@/domain/gamification';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useCurrentJourney, useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

const SCENE_SKY: [string, string] = ['#000000', '#101010'];
/** on web the tab bar sits on top of the screen */
const WEB_TABS = process.env.EXPO_OS === 'web' ? 64 : 0;

export default function JourneyScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const name = useProfile((s) => s.name);
  const avatarUri = useProfile((s) => s.avatarUri);
  const units = useProfile((s) => s.units);
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const dailyGoal = useProfile((s) => s.dailyGoal);
  const items = useActivities((s) => s.items);
  const quests = useGame((s) => s.quests);
  const oxygenDays = useGame((s) => s.oxygenUsedDays);
  const carryKm = useJourney((s) => s.carryKm);
  const jp = useCurrentJourney();
  const l = getLandmark(jp?.id);
  const active = l && jp && !jp.completedAt;

  const today = useMemo(() => todayActivities(items), [items]);
  const todayM = today.reduce((s, a) => s + a.distanceM, 0);
  const todaySec = today.reduce((s, a) => s + a.durationSec, 0);
  const goalP = dailyGoal.kind === 'distance' ? todayM / dailyGoal.value : todaySec / 60 / dailyGoal.value;

  const week = useMemo(() => {
    const t = dayKey();
    const by = new Map<string, number>();
    for (const a of items) {
      const k = dayKey(a.startedAt);
      by.set(k, (by.get(k) ?? 0) + a.distanceM);
    }
    const keys = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
    return {
      values: keys.map((k) => distanceValue(by.get(k) ?? 0, units)),
      labels: keys.map((k) => weekdayShort(fromDayKey(k)).slice(0, 1)),
    };
  }, [items, units]);
  const weekKm = week.values.reduce((s, v) => s + v, 0);

  const progress = l && jp ? Math.min(1, jp.progress / l.total) : 0;
  const ni = l && jp ? nextCheckpointIndex(l, jp.progress) : -1;
  const next = l && ni >= 0 ? l.checkpoints[ni] : undefined;
  const remainingToNext = next && jp ? Math.max(0, next.at - jp.progress) : 0;

  const greet = partOfDayGreeting();
  const heroW = width - space.l * 2;
  const heroH = Math.min(560, heroW * 1.32);
  const tileW = (heroW - space.m) / 2;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.groupedBackground }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingTop: insets.top + space.s + WEB_TABS, paddingBottom: insets.bottom + 110, paddingHorizontal: space.l, gap: space.xl }}
      showsVerticalScrollIndicator={false}
    >
      {/* header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <PressableScale
          onPress={() => router.push('/profile')}
          scaleTo={0.92}
          accessibilityLabel={t('home.profileA11y')}
          style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}
        >
          {avatarUri ? (
            <Avatar size={46} />
          ) : (
            <Txt variant="title2" style={{ color: c.onAccent }}>
              {(name || 'C').slice(0, 1).toUpperCase()}
            </Txt>
          )}
        </PressableScale>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label" tone="tertiary">
            {greet}
          </Txt>
          <Txt variant="title2" numberOfLines={1}>
            {name || t('common.explorer')}
          </Txt>
        </View>
        <StreakPill />
      </View>

      <WeekStrip items={items} oxygenDays={oxygenDays} />

      {/* journey hero */}
      {active && l && jp ? (
        <PressableScale
          onPress={() => router.push(`/landmark/${l.id}`)}
          scaleTo={0.985}
          accessibilityLabel={t('home.heroA11y', { name: l.name, pct: pct(progress) })}
          style={{ height: heroH, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: SCENE_SKY[1] }}
        >
          <LandmarkScene landmark={l} progress={progress} height={heroH} sky={SCENE_SKY} shiftY={0.06} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
          <DotGrid gap={16} opacity={0.08} />
          <View pointerEvents="box-none" style={{ position: 'absolute', top: space.l, left: space.l, right: space.l, flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Kicker>{t('home.yourJourney')}</Kicker>
              <Txt variant="title1" numberOfLines={2}>
                {l.name}
              </Txt>
              <Txt variant="footnote" tone="secondary">
                {l.place}
              </Txt>
            </View>
            <ArrowButton variant="glass" />
          </View>

          <View style={[styles.glass, { borderColor: c.hairline }]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.m }}>
              <Stat label={isVertical(l) ? t('home.climbed') : t('home.travelled')} value={meters(jp.progress, units)} size="L" style={{ flexShrink: 1 }} />
              <Stat label={t('common.of', { total: meters(l.total, units) })} value={pct(progress)} size="M" tone="accent" style={{ alignItems: 'flex-end' }} />
            </View>
            <ProgressBar value={progress} height={6} track="rgba(255,255,255,0.12)" />
            {next ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="flag" size={15} color={c.onAccent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="label" tone="tertiary" numberOfLines={1}>
                    {t('home.next', { eta: etaLabel(kmForUnits(remainingToNext, l, scale), weeklyKm) })}
                  </Txt>
                  <Txt variant="headline" numberOfLines={1}>
                    {next.name}
                  </Txt>
                </View>
                <Txt variant="statS" tone="accent">
                  {meters(remainingToNext, units)}
                </Txt>
              </View>
            ) : null}
            {jp.deadline ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="swords" size={12} color={c.accent} />
                <Txt variant="label" tone="secondary">
                  {jp.challenger ? t('home.challengeBy', { name: jp.challenger }) : t('home.challenge')} ·{' '}
                  {daysUntil(jp.deadline) > 0 ? t('common.days', { count: daysUntil(jp.deadline) }) : t('home.ended')}
                </Txt>
              </View>
            ) : null}
          </View>
        </PressableScale>
      ) : (
        <View style={{ height: heroW * 1.08, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' }}>
          <Photo source={PHOTOS.peak} style={StyleSheet.absoluteFill} fade={0.95} fadeFrom={0.2} />
          <View style={{ position: 'absolute', left: space.l, right: space.l, bottom: space.l, gap: space.m }}>
            <Kicker>{l && jp?.completedAt ? t('home.conquered', { name: l.name }) : t('home.newExpedition')}</Kicker>
            <AccentTitle text={t('home.pickNext')} variant="largeTitle" />
            <Txt variant="callout" tone="secondary">
              {carryKm > 0
                ? t('home.carry', { dist: distLabel(carryKm * 1000, units, 1) })
                : t('home.pickHint')}
            </Txt>
            <Button label={t('home.explore')} variant="light" arrow onPress={() => router.push('/summits')} />
          </View>
        </View>
      )}

      {/* primary action */}
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <Button label={t('home.start')} haptic="medium" arrow style={{ flex: 1 }} onPress={() => router.push('/run/setup')} />
        <PressableScale
          onPress={() => router.push('/import')}
          haptic="light"
          accessibilityLabel={t('home.importA11y')}
          style={{ width: 58, height: 58, borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="download" size={20} color={c.label} />
        </PressableScale>
      </View>

      <ReplayVideoCard />

      <SeasonCard />

      <ExpeditionStrip />

      {/* today */}
      <View style={{ gap: space.m }}>
        <SectionHeader title={t('home.today')} />
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Card style={{ width: tileW, gap: space.m }}>
            <Txt variant="label" tone="tertiary">
              {t('home.dailyGoal')}
            </Txt>
            <View style={{ alignItems: 'center' }}>
              <Ring value={Math.min(1, goalP)} size={tileW * 0.58} stroke={9} track="rgba(255,255,255,0.08)">
                {goalP >= 1 ? (
                  <Icon name="check" size={26} color={c.accent} weight="bold" />
                ) : (
                  <Txt variant="statS">{pct(Math.min(1, goalP))}</Txt>
                )}
              </Ring>
            </View>
            <Txt variant="statS" align="center" numberOfLines={1} adjustsFontSizeToFit>
              {dailyGoal.kind === 'distance'
                ? `${num(distanceValue(todayM, units), 1)}/${num(distanceValue(dailyGoal.value, units), 1)} ${distUnit(units)}`
                : `${Math.floor(todaySec / 60)}/${t('common.min', { n: dailyGoal.value })}`}
            </Txt>
          </Card>
          <Card style={{ width: tileW, gap: space.s }}>
            <Txt variant="label" tone="tertiary">
              {t('home.thisWeek')}
            </Txt>
            <Stat value={num(weekKm, weekKm < 10 ? 1 : 0)} unit={distUnit(units)} size="M" />
            <View style={{ flex: 1, justifyContent: 'flex-end' }}>
              <Bars values={week.values} labels={week.labels} height={tileW * 0.4} />
            </View>
          </Card>
        </View>
        <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs }}>
          {goalP >= 1 ? t('home.goalMet') : t('home.goalHint')}
        </Txt>
      </View>

      {quests ? (
        <View style={{ gap: space.m }}>
          <SectionHeader title={t('home.quests')} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -space.s, paddingHorizontal: space.xs }}>
            <Icon name="oxygen" size={13} color={c.oxygen} />
            <Txt variant="footnote" tone="secondary">
              {quests.rewarded ? t('home.oxygenGot') : t('home.oxygenHint')}
            </Txt>
          </View>
          <QuestList items={quests.items} />
        </View>
      ) : null}

      {/* recent */}
      {items.length ? (
        <View style={{ gap: space.m }}>
          <SectionHeader title={t('home.lastActivity')} action={t('common.seeAll')} onAction={() => router.push('/activities')} />
          <ActivityRow activity={items[0]} card />
        </View>
      ) : (
        <Card style={{ gap: space.s, alignItems: 'flex-start' }}>
          <Txt variant="title3">{t('home.noActivities')}</Txt>
          <Txt variant="callout" tone="secondary">
            {t('home.noActivitiesHint')}
          </Txt>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  glass: {
    position: 'absolute',
    left: space.m,
    right: space.m,
    bottom: space.m,
    padding: space.l,
    gap: space.m,
    borderRadius: radius.card - 6,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(12,12,12,0.8)',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
