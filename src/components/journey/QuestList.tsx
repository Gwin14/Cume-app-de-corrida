import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { Icon, ProgressBar, Txt, type IconName } from '@/components/ui';
import { num } from '@/domain/format';
import { questTitle } from '@/domain/gamification';
import { useProfile } from '@/store/profile';
import type { QuestItem } from '@/store/game';
import { radius, space, useColors } from '@/theme';

function fmt(q: QuestItem) {
  switch (q.kind) {
    case 'distance':
      return `${num(q.progress / 1000, 1)} / ${num(q.target / 1000, 1)} km`;
    case 'climb':
      return `${num(q.progress)} / ${num(q.target)} m`;
    case 'time':
    case 'walk':
      return `${Math.floor(q.progress / 60)} / ${Math.round(q.target / 60)} min`;
    default:
      return q.done ? 'Feito' : 'Pendente';
  }
}

function Check({ done }: { done: boolean }) {
  const c = useColors();
  const s = useSharedValue(1);
  const was = useRef(done);
  useEffect(() => {
    if (done && !was.current) s.set(withSequence(withTiming(1.1, { duration: 120 }), withTiming(1, { duration: 200 })));
    was.current = done;
  }, [done, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Animated.View
      style={[
        {
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: done ? c.accent : 'transparent',
          borderWidth: done ? 0 : 1,
          borderColor: 'rgba(255,255,255,0.2)',
        },
        st,
      ]}
    >
      <Icon name={done ? 'check' : 'arrowUpRight'} size={14} color={done ? c.onAccent : c.label} weight="bold" />
    </Animated.View>
  );
}

const KIND_ICON: Record<string, IconName> = {
  distance: 'route',
  climb: 'mountain',
  time: 'timer',
  walk: 'walk',
  early: 'sunrise',
  pace: 'speed',
  share: 'share',
};

/** Daily challenges: icon tile · title + mono progress · round action. */
export function QuestList({ items }: { items: QuestItem[] }) {
  const c = useColors();
  const units = useProfile((s) => s.units);
  return (
    <View style={{ gap: space.s }}>
      {items.map((q) => (
        <View
          key={q.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.m,
            padding: space.m,
            borderRadius: radius.tile + 4,
            borderCurve: 'continuous',
            backgroundColor: q.done ? c.accentSoft : c.tertiaryFill,
          }}
        >
          <View style={{ width: 44, height: 44, borderRadius: radius.tile - 4, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: q.done ? c.accent : c.elevated }}>
            <Icon name={KIND_ICON[q.kind] ?? 'bolt'} size={20} color={q.done ? c.onAccent : c.accent} />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Txt variant="subhead" weight="600" numberOfLines={2}>
              {/* built from kind + target in the current language; q.title is legacy and empty on new quests */}
              {questTitle(q, units)}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <ProgressBar value={q.target ? q.progress / q.target : q.done ? 1 : 0} height={4} style={{ flex: 1 }} />
              <Txt variant="label" tone="secondary" numberOfLines={1} style={{ flexShrink: 0, letterSpacing: 0 }}>
                {fmt(q)}
              </Txt>
            </View>
          </View>
          <Check done={q.done} />
        </View>
      ))}
    </View>
  );
}
