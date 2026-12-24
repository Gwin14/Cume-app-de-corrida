import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { ProTag } from '@/components/pro/ProLock';
import { Card, Icon, Kicker, ProgressBar, Txt } from '@/components/ui';
import { seasonLocked } from '@/domain/access';
import { longDate, meters, shortDate } from '@/domain/format';
import { allInstances, countdownLabel, seasonBlurb, seasonProgress, seasonTitle } from '@/domain/seasons';
import { t } from '@/i18n';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useHasPro } from '@/store/pro';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

/** Every season: the running one first, then the upcoming ones, with past medals. */
export default function SeasonsScreen() {
  const c = useColors();
  const items = useActivities((s) => s.items);
  const done = useGame((s) => s.seasons);
  const units = useProfile((s) => s.units);
  const pro = useHasPro();
  const list = useMemo(() => allInstances(), []);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.m, paddingBottom: 80 }}>
      <Txt variant="callout" tone="secondary" style={{ paddingHorizontal: space.xs, marginBottom: space.s }}>
        {t('seasons.intro')}
      </Txt>
      {list.map((inst) => {
        const p = seasonProgress(inst, items);
        const medals = Object.keys(done ?? {}).filter((k) => k.startsWith(`${inst.season.id}-`)).sort();
        const active = inst.status === 'active';
        const finished = !!done?.[inst.key];
        return (
          <Card key={inst.season.id} onPress={() => router.push(`/seasons/${inst.season.id}`)} style={{ gap: space.m }}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <View style={{ width: 72, height: 84, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: '#0D0D0D', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
                <LandmarkArt landmark={inst.landmark} progress={finished ? 1 : active ? p.frac : 0} height={68} width={66} base="rgba(255,255,255,0.8)" done={c.accent} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Icon name={active ? 'hourglass' : 'calendar'} size={11} color={active ? c.accent : c.secondaryLabel} />
                  <Kicker>
                    {active
                      ? t('seasons.endsIn', { left: countdownLabel(inst.end) })
                      : inst.status === 'upcoming'
                        ? t('seasons.window', { from: shortDate(inst.start), to: shortDate(inst.end) })
                        : t('seasons.endedOn', { date: longDate(inst.end) })}
                  </Kicker>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <Txt variant="title3" style={{ flexShrink: 1 }}>
                    {seasonTitle(inst.season.id)}
                  </Txt>
                  {!finished && seasonLocked(inst.season, pro) ? <ProTag /> : null}
                </View>
                <Txt variant="footnote" tone="secondary" numberOfLines={2}>
                  {seasonBlurb(inst.season, units)}
                </Txt>
                <Txt variant="footnote" tone="tertiary">
                  {`${inst.landmark.name} · ${meters(inst.landmark.total, units)}`}
                </Txt>
              </View>
            </View>
            {active ? <ProgressBar value={finished ? 1 : p.frac} height={5} /> : null}
            {medals.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                {medals.map((k) => (
                  <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 26, borderRadius: radius.pill, backgroundColor: c.accent }}>
                    <Icon name="medal" size={11} color={c.onAccent} />
                    <Txt variant="label" style={{ color: c.onAccent, fontSize: 11 }}>
                      {k.split('-').pop()}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}
