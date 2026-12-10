import * as Haptics from 'expo-haptics';
import type { ReactNode, Ref } from 'react';
import { Pressable, type PressableProps, type StyleProp, type View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { easeOut, motion } from '@/theme';
import { usePrefs } from '@/store/profile';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** 0.97 for buttons/cards (default). */
  scaleTo?: number;
  haptic?: 'light' | 'medium' | 'selection' | false;
  ref?: Ref<View>;
};

/** Press feedback lands on press-in: scale 0.97, strong ease-out, ~110 ms. */
export function PressableScale({
  style,
  children,
  scaleTo = 0.97,
  haptic = false,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ref,
  ...rest
}: PressableScaleProps) {
  const s = useSharedValue(1);
  const hapticsOn = usePrefs((p) => p.haptics);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <AnimatedPressable
      ref={ref as never}
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={(e) => {
        s.set(withTiming(scaleTo, { duration: motion.pressIn, easing: easeOut }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withTiming(1, { duration: motion.pressOut, easing: easeOut }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic && hapticsOn) {
          if (haptic === 'selection') Haptics.selectionAsync();
          else
            Haptics.impactAsync(
              haptic === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
            );
        }
        onPress?.(e);
      }}
      style={[style, aStyle, disabled ? { opacity: 0.45 } : null]}
      {...rest}>
      {children}
    </AnimatedPressable>
  );
}
