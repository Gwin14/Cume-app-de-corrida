import { memo, useId, useMemo } from 'react';
import Svg, { ClipPath, Defs, G, LinearGradient, Polygon, Polyline, Rect, Stop } from 'react-native-svg';

import type { Landmark } from '@/domain/types';
import { useColors } from '@/theme';
import { silhouetteFor } from '@/three/silhouette';

type Props = {
  landmark: Landmark;
  /** 0..1 — the part already conquered is painted with the accent */
  progress?: number;
  height: number;
  width?: number;
  /** neutral, low-contrast (poster / backgrounds) */
  muted?: boolean;
  /** override colors (share cards on dark backgrounds) */
  base?: string;
  done?: string;
  /** padding as fraction of the box */
  pad?: number;
};

/** Flat silhouette of a landmark with the conquered part filled in. */
export const LandmarkArt = memo(function LandmarkArt({ landmark, progress = 0, height, width, muted, base, done, pad = 0.04 }: Props) {
  const c = useColors();
  const s = useMemo(() => silhouetteFor(landmark), [landmark]);
  const uid = useId().replace(/:/g, '');
  const w = s.maxX - s.minX;
  const h = s.maxY - s.minY;
  const px = w * pad;
  const py = h * pad;
  const vb = `${s.minX - px} ${-(s.maxY + py)} ${w + 2 * px} ${h + 2 * py}`;
  const boxW = width ?? (height * (w + 2 * px)) / (h + 2 * py);

  const baseColor = base ?? (muted ? (c.scheme === 'dark' ? '#2A313C' : '#D9DEE5') : c.scheme === 'dark' ? '#3A3A3C' : '#D1D1D6');
  const doneColor = done ?? c.accent;
  const pts = (arr: number[]) => {
    let out = '';
    for (let i = 0; i < arr.length; i += 2) out += `${arr[i].toFixed(4)},${(-arr[i + 1]).toFixed(4)} `;
    return out;
  };
  const p = Math.max(0, Math.min(1, progress));
  const front = s.from + (s.to - s.from) * p;
  const clip =
    s.axis === 'y'
      ? { x: s.minX - px, y: -front, width: w + 2 * px, height: front + py * 2 + 1 }
      : { x: s.minX - px, y: -(s.maxY + py), width: front - (s.minX - px), height: h + 2 * py + 1 };
  const strokeW = (k: number) => k;

  const shapes = (fill: string) => (
    <>
      {s.polys.map((poly, i) => (
        <Polygon key={i} points={pts(poly)} fill={fill} />
      ))}
      {s.strokes.map((st, i) => (
        <Polyline
          key={`s${i}`}
          points={pts(st.pts)}
          fill="none"
          stroke={fill}
          strokeWidth={strokeW(st.w)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={st.dash ? `${st.w * 1.6},${st.w * 1.4}` : undefined}
        />
      ))}
    </>
  );

  return (
    <Svg width={boxW} height={height} viewBox={vb}>
      <Defs>
        <ClipPath id={`clip${uid}`}>
          <Rect {...clip} />
        </ClipPath>
        {!muted && (
          <LinearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={doneColor} stopOpacity={1} />
            <Stop offset="1" stopColor={doneColor} stopOpacity={0.82} />
          </LinearGradient>
        )}
      </Defs>
      {shapes(baseColor)}
      {!muted && p > 0 && <G clipPath={`url(#clip${uid})`}>{shapes(`url(#g${uid})`)}</G>}
    </Svg>
  );
});
