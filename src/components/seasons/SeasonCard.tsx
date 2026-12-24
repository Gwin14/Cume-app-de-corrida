import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { ProTag } from '@/components/pro/ProLock';
import { ArrowButton, Card, Icon, Kicker, ProgressBar, Txt } from '@/components/ui';
import { seasonLocked } from '@/domain/access';
import { meters } from '@/domain/format';
import { activeInstances, countdownLabel, nextInstance, seasonProgress, seasonTitle } from '@/domain/seasons';
import { t } from '@/i18n';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useHasPro } from '@/store/pro';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';
import { useNow } from '@/hooks/useNow';

/** The running season (or the next one) with its countdown. Renders nothing when there is none. */
export function SeasonCard({ compact }: { compact?: boolean }) {
  const c = useColors();
  const items = useActivities((s) => s.items);
  const done = useGame((s) => s.seasons);
  const units = useProfile((s) => s.units);
  const pro = useHasPro();
  const now = useNow();
  const inst = activeInstances(now)[0] ?? nextInstance(now);
  const p = useMemo(() => (inst ? seasonProgress(inst, items) : null), [inst, items]);
  if (!inst || !p) return null;
  const active = inst.status === 'active';
  const finished = !!done?.[inst.key];
  const locked = !finished && seasonLocked(inst.season, pro);
  // an upcoming season is only teased in the summits tab, close to its start
  if (!active && (!compact || inst.start - now > 21 * 86400000)) return null;

  return (
    <Card onPress={() => router.push(`/seasons/${inst.season.id}`)} accessibilityLabel={seasonTitle(inst.season.id)} style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ width: 64, height: 64, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: '#0D0D0D', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
          <LandmarkArt landmark={inst.landmark} progress={finished ? 1 : p.frac} height={52} width={58} base="rgba(255,255,255,0.8)" done={c.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="hourglass" size={11} color={c.accent} />
            <Kicker>
              {active
                ? t('seasons.endsIn', { left: countdownLabel(inst.end) })
                : t('seasons.startsIn', { left: countdownLabel(inst.start) })}
            </Kicker>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Txt variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
              {seasonTitle(inst.season.id)}
            </Txt>
            {locked ? <ProTag /> : null}
          </View>
          <Txt variant="footnote" tone="secondary" numberOfLines={1}>
            {finished ? t('seasons.doneShort') : `${inst.landmark.name} · ${meters(inst.landmark.total, units)}`}
          </Txt>
        </View>
        <ArrowButton size={34} variant="glass" />
      </View>
      {active ? <ProgressBar value={finished ? 1 : p.frac} height={5} /> : null}
    </Card>
  );
}
