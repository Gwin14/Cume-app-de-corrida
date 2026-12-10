import { memo, useMemo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { downsample, pathFromPoints, projectRoute } from '@/domain/geo';
import type { RoutePoint } from '@/domain/types';
import { useColors } from '@/theme';

/** Tiny route drawing for lists and cards (no map tiles needed). */
export const RouteThumb = memo(function RouteThumb({
  route,
  width,
  height,
  color,
  stroke = 3,
}: {
  route: RoutePoint[];
  width: number;
  height: number;
  color?: string;
  stroke?: number;
}) {
  const c = useColors();
  const pts = useMemo(() => projectRoute(downsample(route, 160), width, height, stroke * 2), [route, width, height, stroke]);
  if (pts.length < 2) return null;
  const end = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Path d={pathFromPoints(pts)} stroke={color ?? c.accent} strokeWidth={stroke} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={pts[0][0]} cy={pts[0][1]} r={stroke * 1.1} fill="#FFFFFF" stroke={color ?? c.accent} strokeWidth={stroke * 0.7} />
      <Circle cx={end[0]} cy={end[1]} r={stroke * 1.2} fill={color ?? c.accent} />
    </Svg>
  );
});
