import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Txt } from '@/components/ui';
import { easeOut, radius, space, useColors } from '@/theme';

function Bar({ v, max, h, i, highlight }: { v: number; max: number; h: number; i: number; highlight: boolean }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const s = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) s.set(withDelay(i * 40, withTiming(1, { duration: 520, easing: easeOut })));
  }, [s, i, reduce]);
  const bh = Math.max(8, (v / Math.max(max, 1e-6)) * h);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - s.get()) * bh }] }));
  if (v <= 0) {
    return (
      <View style={{ height: h, justifyContent: 'flex-end', alignItems: 'center' }}>
        <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: highlight ? c.accent : 'rgba(255,255,255,0.18)' }} />
      </View>
    );
  }
  return (
    <View style={{ height: h, justifyContent: 'flex-end', overflow: 'hidden' }}>
      <Animated.View style={[{ height: bh, borderRadius: radius.pill, borderCurve: 'continuous', backgroundColor: highlight ? c.accent : c.gray4 }, st]} />
    </View>
  );
}

/** Simple animated bar chart (weekly volume etc). Bars grow via translate, never height. */
export function Bars({ values, labels, height = 96, highlightLast = true }: { values: number[]; labels?: string[]; height?: number; highlightLast?: boolean }) {
  const max = Math.max(...values, 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s }}>
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, gap: space.xs }}>
          <Bar v={v} max={max} h={height} i={i} highlight={highlightLast && i === values.length - 1} />
          {labels ? (
            <Txt variant="label" tone={highlightLast && i === values.length - 1 ? 'label' : 'tertiary'} align="center" numberOfLines={1} style={{ fontSize: 9, letterSpacing: 0 }}>
              {values.length > 8 && (values.length - 1 - i) % 2 ? ' ' : labels[i]}
            </Txt>
          ) : null}
        </View>
      ))}
    </View>
  );
}
