import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { RoutePoint } from '@/domain/types';
import { useColors } from '@/theme';

import { RouteThumb } from './RouteThumb';

/** Web preview: no native map, draw the route instead. */
export function RouteMap({ route, style, dark }: { route: RoutePoint[]; live?: boolean; current?: { lat: number; lng: number } | null; dark?: boolean; style?: StyleProp<ViewStyle>; interactive?: boolean }) {
  const c = useColors();
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      style={[{ flex: 1, backgroundColor: dark ? c.nightSoft : c.tertiaryFill, alignItems: 'center', justifyContent: 'center' }, style]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {size.w > 0 ? <RouteThumb route={route} width={size.w} height={size.h} stroke={4} /> : null}
    </View>
  );
}
