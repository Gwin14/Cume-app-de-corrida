import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Annotation, Button, Card, DotGrid, Icon, Kicker, PressableScale, ProgressBar, SectionHeader, Stat, Txt } from '@/components/ui';
import { seasonLocked } from '@/domain/access';
import { distLabel, longDate, meters, pct, shortDate } from '@/domain/format';
import { seasonBadge, seasonBlurb, seasonInstanceById, seasonProgress, seasonTitle, timeLeft } from '@/domain/seasons';
import { t } from '@/i18n';
import { showPaywall } from '@/services/pro';
import { shareSeason } from '@/services/share';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useHasPro } from '@/store/pro';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';
import { useNow } from '@/hooks/useNow';

/** Ticks every second while visible, so the countdown is live. */

function Countdown({ to }: { to: number }) {
  const c = useColors();
  const now = useNow(1000);
  const { days, hours, minutes, ms } = timeLeft(to, now);
  const seconds = Math.floor((ms % 60000) / 1000);
  const cells: [number, string][] = [
    [days, t('seasons.unitDays')],
    [hours, t('seasons.unitHours')],
    [minutes, t('seasons.unitMinutes')],
    [seconds, t('seasons.unitSeconds')],
  ];
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {cells.map(([v, label]) => (
        <View key={label} style={{ flex: 1, alignItems: 'center', paddingVertical: space.m, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}>
          <Txt variant="statM" tone="accent">
            {String(v).padStart(2, '0')}
          </Txt>
          <Txt variant="label" tone="tertiary">
            {label}
          </Txt>
        </View>
      ))}
    </View>
  );
}

export default function SeasonDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const items = useActivities((s) => s.items);
  const done = useGame((s) => s.seasons);
  const units = useProfile((s) => s.units);
  const pro = useHasPro();
  const inst = seasonInstanceById(id);

  if (!inst) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.groupedBackground }}>
        <Txt tone="secondary">{t('landmark.notFound')}</Txt>
      </View>
    );
  }
  const l = inst.landmark;
  const p = seasonProgress(inst, items);
  const finished = !!done?.[inst.key];
  const active = inst.status === 'active';
  const locked = !finished && seasonLocked(inst.season, pro);
  const frac = finished ? 1 : active ? p.frac : 0;
  const sceneH = Math.min(460, width * 1.05);
  const medals = Object.entries(done ?? {}).filter(([k]) => k.startsWith(`${inst.season.id}-`));

  return (
    <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: sceneH + insets.top, backgroundColor: '#000' }}>
          <DotGrid gap={16} opacity={0.08} />
          <LandmarkScene landmark={l} progress={frac} height={sceneH} sky={['#000000', '#101010']} shiftY={0.04} autoRotate={finished} style={{ position: 'absolute', top: insets.top, left: 0, right: 0 }} />
          <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 56, right: space.l }}>
            <Annotation rotate={-6}>{t('seasons.exclusive')}</Annotation>
          </View>
        </View>
        <View style={{ paddingHorizontal: space.l, gap: space.xl, marginTop: -space.xxl }}>
          <View style={{ gap: space.s }}>
            <Kicker>{`${t('home.season')} · ${shortDate(inst.start)} – ${shortDate(inst.end)}`}</Kicker>
            <Txt variant="hero">{seasonTitle(inst.season.id)}</Txt>
            <Txt variant="body" tone="secondary">
              {seasonBlurb(inst.season, units)}
            </Txt>
          </View>

          {active ? (
            <View style={{ gap: space.s }}>
              <Txt variant="label" tone="tertiary">
                {t('seasons.endsInLabel')}
              </Txt>
              <Countdown to={inst.end} />
            </View>
          ) : inst.status === 'upcoming' ? (
            <View style={{ gap: space.s }}>
              <Txt variant="label" tone="tertiary">
                {t('seasons.startsInLabel')}
              </Txt>
              <Countdown to={inst.start} />
            </View>
          ) : null}

          <Card style={{ gap: space.m }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <Stat label={l.name} value={meters(finished ? l.total : p.progress, units)} size="L" style={{ flexShrink: 1 }} />
              <Txt variant="statM" tone="accent">
                {pct(frac)}
              </Txt>
            </View>
            <ProgressBar value={frac} />
            <Txt variant="footnote" tone="secondary">
              {finished
                ? t('seasons.doneOn', { date: longDate(done![inst.key]) })
                : active
                  ? t('seasons.progressLine', { km: distLabel(p.km * 1000, units, 1), goal: distLabel(inst.season.goalKm * 1000, units, 0), left: distLabel(p.remainingKm * 1000, units, 1) })
                  : t('seasons.goalLine', { goal: distLabel(inst.season.goalKm * 1000, units, 0), h: meters(l.total, units) })}
            </Txt>
            {locked && active ? (
              <Txt variant="footnote" tone="accent">
                {t('pro.seasonKm')}
              </Txt>
            ) : null}
          </Card>

          <Card style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: finished ? c.accent : c.elevated, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={inst.season.icon} size={22} color={finished ? c.onAccent : c.secondaryLabel} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="label" tone="tertiary">
                {t('seasons.reward')}
              </Txt>
              <Txt variant="headline">{seasonBadge(inst.season.id)}</Txt>
              <Txt variant="footnote" tone="secondary">
                {finished ? t('seasons.rewardGot') : t('seasons.rewardHow')}
              </Txt>
            </View>
          </Card>

          <View style={{ gap: space.m }}>
            <SectionHeader title={t('landmark.checkpoints')} />
            <Card padded={false} style={{ paddingVertical: space.s }}>
              {l.checkpoints.map((cp, i) => {
                const reached = active && !locked && p.reached.includes(i);
                return (
                  <PressableScale
                    key={`${cp.name}${i}`}
                    disabled={!reached}
                    onPress={() => router.push(`/checkpoint/${l.id}/${i}`)}
                    style={{ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m, alignItems: 'center' }}
                  >
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: reached ? c.accent : 'transparent', borderWidth: reached ? 0 : 2, borderColor: c.gray3, alignItems: 'center', justifyContent: 'center' }}>
                      {reached ? <Icon name="check" size={10} color={c.onAccent} weight="bold" /> : null}
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt variant="headline" tone={reached ? 'label' : 'secondary'}>
                        {cp.name}
                      </Txt>
                      <Txt variant="footnote" tone="secondary" numberOfLines={2}>
                        {cp.fact}
                      </Txt>
                    </View>
                    <Txt variant="statS" tone="secondary" style={{ fontSize: 14 }}>
                      {meters(cp.at, units)}
                    </Txt>
                  </PressableScale>
                );
              })}
            </Card>
          </View>

          <View style={{ gap: space.m }}>
            <SectionHeader title={t('landmark.facts')} />
            {l.facts.map((f, i) => (
              <Card key={i} style={{ flexDirection: 'row', gap: space.m }}>
                <Txt variant="statS" tone="accent">
                  {String(i + 1).padStart(2, '0')}
                </Txt>
                <Txt variant="callout" style={{ flex: 1 }}>
                  {f}
                </Txt>
              </Card>
            ))}
          </View>

          {medals.length ? (
            <Txt variant="footnote" tone="tertiary" align="center">
              {t('seasons.medals', { years: medals.map(([k]) => k.split('-').pop()).join(', ') })}
            </Txt>
          ) : null}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), backgroundColor: c.groupedBackground }}>
        {locked && inst.status !== 'ended' ? (
          <Button label={t('pro.seasonCta')} icon="lock" haptic="medium" onPress={() => showPaywall('season')} />
        ) : active && !finished ? (
          <Button label={t('home.start')} arrow haptic="medium" onPress={() => router.push('/run/setup')} />
        ) : (
          <Button label={t('common.share')} icon="share" variant="secondary" onPress={() => shareSeason(inst.season.id)} />
        )}
      </View>
    </View>
  );
}
