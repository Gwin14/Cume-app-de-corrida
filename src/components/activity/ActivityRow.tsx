import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Card, DotGrid, Icon, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { distLabel, duration, meters, pace, paceUnit, relativeDay } from '@/domain/format';
import type { Activity } from '@/domain/types';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

import { TYPE_ICON } from './meta';
import { RouteThumb } from './RouteThumb';
import { displayTitle } from '@/services/health';

export function ActivityRow({ activity: a, card }: { activity: Activity; card?: boolean }) {
  const c = useColors();
  const units = useProfile((s) => s.units);
  const l = getLandmark(a.landmarkId);
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.tile,
          borderCurve: 'continuous',
          backgroundColor: c.elevated,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <DotGrid gap={7} dot={0.7} opacity={0.18} />
        {a.route && a.route.length > 4 ? <RouteThumb route={a.route} width={56} height={56} stroke={2.4} /> : <Icon name={TYPE_ICON[a.type]} size={24} color={c.accent} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="headline" numberOfLines={1}>
          {displayTitle(a)}
        </Txt>
        <Txt variant="footnote" tone="secondary" mono numberOfLines={1} style={{ letterSpacing: -0.2 }}>
          {distLabel(a.distanceM, units)} · {duration(a.durationSec)}
          {a.type !== 'stairs' && a.distanceM > 200 ? ` · ${pace(a.durationSec, a.distanceM, units)} ${paceUnit(units)}` : ''}
        </Txt>
        <Txt variant="label" tone="tertiary" numberOfLines={1}>
          {relativeDay(a.startedAt)}
        </Txt>
      </View>
      {a.credit > 0 ? (
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Icon name="arrowUp" size={11} color={c.accent} weight="bold" />
            <Txt variant="statS" tone="accent">
              {meters(a.credit, units)}
            </Txt>
          </View>
          {l ? (
            <Txt variant="caption2" tone="tertiary" numberOfLines={1} style={{ maxWidth: 96 }}>
              {l.name}
            </Txt>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  if (card) return <Card onPress={() => router.push(`/activity/${a.id}`)}>{body}</Card>;
  return (
    <Pressable
      onPress={() => router.push(`/activity/${a.id}`)}
      accessibilityRole="button"
      style={({ pressed }) => ({ paddingVertical: space.m, paddingHorizontal: space.l, backgroundColor: pressed ? c.tertiaryFill : 'transparent' })}
    >
      {body}
    </Pressable>
  );
}
