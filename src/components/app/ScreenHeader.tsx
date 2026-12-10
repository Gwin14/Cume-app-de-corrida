import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentTitle, Kicker } from '@/components/ui';
import { space } from '@/theme';

/** on web the tab bar sits on top of the screen */
export const WEB_TABS = process.env.EXPO_OS === 'web' ? 64 : 0;

/** Big editorial header for tab roots: kicker, headline with one volt word, optional right slot. */
export function ScreenHeader({ kicker, title, right, children }: { kicker?: string; title: string; right?: ReactNode; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + space.m + WEB_TABS, paddingHorizontal: space.l, gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
        <View style={{ flex: 1, gap: space.s }}>
          {kicker ? <Kicker>{kicker}</Kicker> : null}
          <AccentTitle text={title} variant="hero" />
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}
