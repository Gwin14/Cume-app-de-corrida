import { Switch, type SwitchProps } from 'react-native';

import { useColors } from '@/theme';

/** Native switch in the app accent, with a visible off-track on every platform. */
export function Toggle(props: Omit<SwitchProps, 'trackColor' | 'thumbColor' | 'ios_backgroundColor'>) {
  const c = useColors();
  const off = c.scheme === 'dark' ? 'rgba(120,120,128,0.36)' : 'rgba(120,120,128,0.24)';
  return (
    <Switch
      {...props}
      trackColor={{ false: off, true: c.accent }}
      ios_backgroundColor={off}
      thumbColor={process.env.EXPO_OS === 'ios' ? undefined : '#FFFFFF'}
      // react-native-web colors the "on" thumb with its own prop
      {...(process.env.EXPO_OS === 'web' ? ({ activeThumbColor: '#FFFFFF' } as object) : null)}
    />
  );
}
