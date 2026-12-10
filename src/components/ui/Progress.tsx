import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { easeOut, radius, useColors } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Horizontal progress. Animates transform only (never width). */
export function ProgressBar({
  value,
  height = 8,
  color,
  track,
  delay = 0,
  duration = 700,
  from,
  style,
}: {
  value: number;
  height?: number;
  color?: string;
  track?: string;
  delay?: number;
  duration?: number;
  /** animate from this value on mount (reward moments) */
  from?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const p = useSharedValue(from ?? value);
  useEffect(() => {
    const target = Math.max(0, Math.min(1, value));
    p.set(reduce ? target : withDelay(delay, withTiming(target, { duration, easing: easeOut })));
  }, [value, delay, duration, reduce, p]);
  const fill = useAnimatedStyle(() => ({
    transform: [{ translateX: -w + w * p.get() }],
  }));
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={[
        styles.track,
        { height, borderRadius: radius.pill, backgroundColor: track ?? c.tertiaryFill },
        style,
      ]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: color ?? c.accent, borderRadius: radius.pill },
          fill,
        ]}
      />
    </View>
  );
}

/** Circular progress ring (daily goal, quests). */
export function Ring({
  value,
  size = 56,
  stroke = 7,
  color,
  track,
  children,
  delay = 0,
  from,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
  delay?: number;
  from?: number;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(from ?? value);
  useEffect(() => {
    const target = Math.max(0, Math.min(1, value));
    p.set(reduce ? target : withDelay(delay, withTiming(target, { duration: 900, easing: easeOut })));
  }, [value, delay, reduce, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.get()) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.tertiaryFill} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? c.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circ} ${circ}`}
          animatedProps={props}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', width: '100%' },
});
