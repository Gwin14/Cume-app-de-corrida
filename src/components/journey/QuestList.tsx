import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Icon, ProgressBar, Txt } from '@/components/ui';
import { num } from '@/domain/format';
import type { QuestItem } from '@/store/game';
import { space, useColors } from '@/theme';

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
    if (done && !was.current) s.set(withSequence(withTiming(1.25, { duration: 140 }), withSpring(1, { damping: 12, stiffness: 260 })));
    was.current = done;
  }, [done, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Animated.View
      style={[
        {
          width: 28,
          height: 28,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: done ? c.accent : c.tertiaryFill,
        },
        st,
      ]}
    >
      <Icon name={done ? 'check' : 'target'} size={done ? 13 : 14} color={done ? '#FFFFFF' : c.secondaryLabel} weight="bold" />
    </Animated.View>
  );
}

export function QuestList({ items }: { items: QuestItem[] }) {
  return (
    <View style={{ gap: space.l }}>
      {items.map((q) => (
        <View key={q.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Check done={q.done} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
              <Txt variant="subhead" weight="600" style={{ flexShrink: 1 }} numberOfLines={2}>
                {q.title}
              </Txt>
              <Txt variant="footnote" tone="secondary" tabular numberOfLines={1} style={{ flexShrink: 0 }}>
                {fmt(q)}
              </Txt>
            </View>
            <ProgressBar value={q.target ? q.progress / q.target : q.done ? 1 : 0} height={6} />
          </View>
        </View>
      ))}
    </View>
  );
}
