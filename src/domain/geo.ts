import type { RoutePoint, Split } from './types';

const R = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Elevation gain with hysteresis so GPS noise doesn't inflate climbing. */
export function elevationGain(alts: number[], threshold = 3): number {
  let gain = 0;
  let ref: number | null = null;
  // light smoothing
  const sm: number[] = alts.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let k = Math.max(0, i - 2); k <= Math.min(alts.length - 1, i + 2); k++) {
      s += alts[k];
      n++;
    }
    return s / n;
  });
  for (const a of sm) {
    if (ref === null) {
      ref = a;
      continue;
    }
    if (a - ref >= threshold) {
      gain += a - ref;
      ref = a;
    } else if (ref - a >= threshold) {
      ref = a;
    }
  }
  return gain;
}

export function cumulativeDistances(points: RoutePoint[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + haversine(points[i - 1], points[i]));
  return out;
}

export function computeSplits(points: RoutePoint[], every = 1000): Split[] {
  if (points.length < 2) return [];
  const cum = cumulativeDistances(points);
  const total = cum[cum.length - 1];
  const splits: Split[] = [];
  let next = every;
  let startIdx = 0;
  let startT = points[0].t;
  for (let i = 1; i < points.length; i++) {
    if (cum[i] >= next || i === points.length - 1) {
      const alts = points
        .slice(startIdx, i + 1)
        .map((p) => p.alt)
        .filter((a): a is number => a != null);
      const meters = i === points.length - 1 && cum[i] < next ? cum[i] - (next - every) : every;
      if (meters < 50 && splits.length) break;
      splits.push({
        index: splits.length + 1,
        meters,
        durationSec: (points[i].t - startT) / 1000,
        elevGainM: alts.length > 2 ? elevationGain(alts) : 0,
      });
      startIdx = i;
      startT = points[i].t;
      next += every;
      if (next > total + every) break;
    }
  }
  return splits;
}

/** Fastest time over `target` meters using a sliding window (best effort). */
export function bestEffort(points: RoutePoint[], target: number): number | null {
  if (points.length < 2) return null;
  const cum = cumulativeDistances(points);
  if (cum[cum.length - 1] < target) return null;
  let best = Infinity;
  let j = 0;
  for (let i = 0; i < points.length; i++) {
    while (j < points.length && cum[j] - cum[i] < target) j++;
    if (j >= points.length) break;
    // interpolate
    const over = cum[j] - cum[i] - target;
    const segD = cum[j] - cum[j - 1] || 1;
    const segT = points[j].t - points[j - 1].t;
    const t = points[j].t - (over / segD) * segT - points[i].t;
    if (t > 0 && t < best) best = t;
  }
  return isFinite(best) ? best / 1000 : null;
}

/** Douglas–Peucker-lite: keep every n-th point so stored routes stay small. */
export function downsample<T>(points: T[], max = 600): T[] {
  if (points.length <= max) return points;
  const step = points.length / max;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(points[Math.floor(i * step)]);
  out.push(points[points.length - 1]);
  return out;
}

export function bounds(points: { lat: number; lng: number }[]) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  return { minLat, maxLat, minLng, maxLng };
}

/** Project a route into an SVG box keeping aspect ratio. */
export function projectRoute(points: { lat: number; lng: number }[], w: number, h: number, pad = 8) {
  if (points.length < 2) return [] as [number, number][];
  const b = bounds(points);
  const midLat = toRad((b.minLat + b.maxLat) / 2);
  const kx = Math.cos(midLat);
  const spanX = Math.max(1e-9, (b.maxLng - b.minLng) * kx);
  const spanY = Math.max(1e-9, b.maxLat - b.minLat);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const ox = (w - spanX * scale) / 2;
  const oy = (h - spanY * scale) / 2;
  return points.map(
    (p) => [ox + (p.lng - b.minLng) * kx * scale, oy + (b.maxLat - p.lat) * scale] as [number, number],
  );
}

export function pathFromPoints(pts: [number, number][]) {
  if (!pts.length) return '';
  return 'M' + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L');
}

export function regionFor(points: { lat: number; lng: number }[], padding = 1.35) {
  const b = bounds(points);
  return {
    latitude: (b.minLat + b.maxLat) / 2,
    longitude: (b.minLng + b.maxLng) / 2,
    latitudeDelta: Math.max(0.004, (b.maxLat - b.minLat) * padding),
    longitudeDelta: Math.max(0.004, (b.maxLng - b.minLng) * padding),
  };
}

/** Estimated calories (MET-based, rough). */
export function estimateCalories(type: string, durationSec: number, distanceM: number, weightKg = 70) {
  const hours = durationSec / 3600;
  const kmh = hours > 0 ? distanceM / 1000 / hours : 0;
  let met = 3.5;
  if (type === 'run' || type === 'treadmill') met = Math.max(6, Math.min(14, kmh * 1.0));
  else if (type === 'hike') met = 6;
  else if (type === 'stairs') met = 8.8;
  else met = kmh > 6 ? 5 : 3.5;
  return Math.round(met * weightKg * hours);
}
