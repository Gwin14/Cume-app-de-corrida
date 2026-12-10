import { useEffect, useEffectEvent, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { ReplayTrack } from '@/domain/replay';
import type { RoutePoint } from '@/domain/types';

import { RouteThumb } from './RouteThumb';

export type MapLook = 'map' | 'satellite';

/** Web preview: no native 3D map, draw the route flat and tick progress. */
export function ReplayMap({
  track,
  playId,
  duration,
  onProgress,
  onDone,
  style,
}: {
  track: ReplayTrack;
  look: MapLook;
  playId: number;
  duration: number;
  reduce?: boolean;
  legalInset?: number;
  onProgress: (meters: number) => void;
  onDone: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const report = useEffectEvent((m: number) => onProgress(m));
  const finish = useEffectEvent(() => onDone());
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / duration);
      report(k * track.total);
      if (k >= 1) {
        clearInterval(id);
        finish();
      }
    }, 80);
    return () => clearInterval(id);
  }, [playId, duration, track]);
  return (
    <View style={[{ backgroundColor: '#111', alignItems: 'center', justifyContent: 'center' }, style]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 ? <RouteThumb route={track.points} width={size.w * 0.8} height={size.h * 0.6} stroke={5} /> : null}
    </View>
  );
}

export function RouteMap3D({ route, width, height, onLoaded }: { route: RoutePoint[]; look: MapLook; width: number; height: number; onLoaded?: () => void }) {
  const loaded = useEffectEvent(() => onLoaded?.());
  useEffect(() => loaded(), []);
  return (
    <View style={{ width, height, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center' }}>
      <RouteThumb route={route} width={width * 0.8} height={height * 0.6} stroke={5} />
    </View>
  );
}
