import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { cumulativeDistances, downsample } from '@/domain/geo';
import { altitude } from '@/domain/format';
import type { RoutePoint } from '@/domain/types';
import { t } from '@/i18n';
import { useProfile } from '@/store/profile';
import { space, useColors } from '@/theme';

/** Elevation profile (area) from a GPS route. Returns null when altitude is missing. */
export function ElevationChart({ route, width, height = 120, color, onDark }: { route: RoutePoint[]; width: number; height?: number; color?: string; onDark?: boolean }) {
  const units = useProfile((s) => s.units);
  const c = useColors();
  const data = useMemo(() => {
    const pts = downsample(route.filter((p) => p.alt != null), 240);
    if (pts.length < 8) return null;
    const d = cumulativeDistances(pts);
    const alts = pts.map((p) => p.alt as number);
    const min = Math.min(...alts);
    const max = Math.max(...alts);
    const span = Math.max(8, max - min);
    const total = d[d.length - 1] || 1;
    const xy = pts.map((_, i) => [(d[i] / total) * width, height - 4 - ((alts[i] - min) / span) * (height - 12)] as const);
    const line = 'M' + xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L');
    return { line, area: `${line}L${width},${height}L0,${height}Z`, min, max };
  }, [route, width, height]);
  if (!data) return null;
  const col = color ?? c.accent;
  const sub = onDark ? 'rgba(255,255,255,0.6)' : c.secondaryLabel;
  return (
    <View style={{ gap: space.xs }}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="elev" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={col} stopOpacity={0.35} />
            <Stop offset="1" stopColor={col} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        <Path d={data.area} fill="url(#elev)" />
        <Path d={data.line} stroke={col} strokeWidth={2} fill="none" strokeLinejoin="round" />
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="caption" style={{ color: sub }} tabular>
          {t('misc.elevMin', { v: altitude(data.min, units) })}
        </Txt>
        <Txt variant="caption" style={{ color: sub }} tabular>
          {t('misc.elevMax', { v: altitude(data.max, units) })}
        </Txt>
      </View>
    </View>
  );
}
