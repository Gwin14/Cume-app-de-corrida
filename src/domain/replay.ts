import { bearing, bounds, cumulativeDistances, haversine } from './geo';
import type { RoutePoint } from './types';

/** Camera shape shared by Apple Maps (altitude) and Google Maps (zoom). */
export interface ReplayCamera {
  center: { latitude: number; longitude: number };
  heading: number;
  pitch: number;
  altitude: number;
  zoom: number;
}

export interface ReplayTrack {
  /** resampled + smoothed route, evenly spaced */
  points: RoutePoint[];
  /** cumulative meters per point */
  cum: number[];
  total: number;
  /** horizontal extent of the route, meters */
  extent: number;
  center: { latitude: number; longitude: number };
  /** dominant direction start → end, degrees */
  mainHeading: number;
  /** camera heading per point: the general trend ahead, not each switchback */
  headings: number[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** Evenly spaced points every `step` meters, interpolating every field. */
function resample(route: RoutePoint[], step: number): RoutePoint[] {
  const cum = cumulativeDistances(route);
  const total = cum[cum.length - 1];
  const out: RoutePoint[] = [];
  let i = 0;
  for (let d = 0; d < total; d += step) {
    while (i < route.length - 2 && cum[i + 1] < d) i++;
    const a = route[i];
    const b = route[i + 1];
    const f = clamp((d - cum[i]) / (cum[i + 1] - cum[i] || 1), 0, 1);
    out.push({
      lat: a.lat + (b.lat - a.lat) * f,
      lng: a.lng + (b.lng - a.lng) * f,
      alt: a.alt != null && b.alt != null ? a.alt + (b.alt - a.alt) * f : (a.alt ?? b.alt),
      t: a.t + (b.t - a.t) * f,
    });
  }
  out.push(route[route.length - 1]);
  return out;
}

/** Gaussian blur of lat/lng along the path; GPS wobble becomes a clean curve. */
function smooth(points: RoutePoint[], sigmaPts: number): RoutePoint[] {
  if (sigmaPts < 0.5 || points.length < 5) return points;
  const r = Math.ceil(sigmaPts * 2.5);
  const w = Array.from({ length: r * 2 + 1 }, (_, k) => Math.exp(-((k - r) ** 2) / (2 * sigmaPts * sigmaPts)));
  const out = points.map((p, i) => {
    let lat = 0;
    let lng = 0;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      const q = points[i + k];
      if (!q) continue;
      lat += q.lat * w[k + r];
      lng += q.lng * w[k + r];
      sum += w[k + r];
    }
    return { ...p, lat: lat / sum, lng: lng / sum };
  });
  // keep the real start and finish
  out[0] = points[0];
  out[out.length - 1] = points[points.length - 1];
  return out;
}

/**
 * Heading of the overall trend: sum of segment directions over a long window
 * (mostly ahead). Zig-zags cancel out, so a switchback trail reads as "uphill".
 */
function trendHeadings(points: RoutePoint[], step: number, windowM: number, fallback: number): number[] {
  const n = points.length;
  const ex: number[] = [];
  const ny: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = (b.lng - a.lng) * mLng(a.lat);
    const dy = (b.lat - a.lat) * M_LAT;
    const len = Math.hypot(dx, dy) || 1;
    ex.push(dx / len);
    ny.push(dy / len);
  }
  const fwd = Math.max(1, Math.round(windowM / step));
  const back = Math.round(fwd * 0.3);
  const out: number[] = [];
  let prev = fallback;
  for (let i = 0; i < n; i++) {
    let x = 0;
    let y = 0;
    for (let j = Math.max(0, i - back); j < Math.min(n - 1, i + fwd); j++) {
      // weight fades towards the far end of the window
      const wgt = j < i ? 0.5 : 1 - (j - i) / (fwd + 1);
      x += ex[j] * wgt;
      y += ny[j] * wgt;
    }
    if (Math.hypot(x, y) > 0.5) prev = ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
    out.push(prev);
  }
  return out;
}

export function buildTrack(route: RoutePoint[]): ReplayTrack {
  const raw = cumulativeDistances(route);
  const rawTotal = raw[raw.length - 1] || 0;
  // ~4 m spacing on short trails, coarser on long runs (≤ ~1000 points)
  const step = clamp(rawTotal / 1000, 4, 30);
  const points = route.length > 2 && rawTotal > 20 ? smooth(resample(route, step), clamp(rawTotal * 0.008, 6, 40) / step) : route;
  const cum = cumulativeDistances(points);
  const total = cum[cum.length - 1] || 0;
  const b = bounds(points);
  const midLat = (b.minLat + b.maxLat) / 2;
  const midLng = (b.minLng + b.maxLng) / 2;
  const ns = haversine({ lat: b.minLat, lng: midLng }, { lat: b.maxLat, lng: midLng });
  const ew = haversine({ lat: midLat, lng: b.minLng }, { lat: midLat, lng: b.maxLng });
  const first = points[0];
  const last = points[points.length - 1];
  // loops (start ≈ end) look best seen from the south; otherwise look along the route
  const mainHeading = first && last && haversine(first, last) > Math.max(ns, ew) * 0.35 ? bearing(first, last) : 0;
  return {
    points,
    cum,
    total,
    extent: Math.max(ns, ew, 150),
    center: { latitude: midLat, longitude: midLng },
    mainHeading,
    headings: points.length > 1 ? trendHeadings(points, step, clamp(total * 0.3, 150, 700), mainHeading) : [mainHeading],
  };
}

/** Index of the last point at or before `m` meters. */
function indexAt(cum: number[], m: number) {
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= m) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Interpolated position along the track at `m` meters. */
export function positionAt(t: ReplayTrack, m: number) {
  const { points, cum } = t;
  if (points.length < 2) return { lat: points[0]?.lat ?? 0, lng: points[0]?.lng ?? 0, idx: 0, f: 0 };
  const d = Math.min(t.total, Math.max(0, m));
  const i = indexAt(cum, d);
  const j = Math.min(points.length - 1, i + 1);
  const seg = cum[j] - cum[i] || 1;
  const f = Math.min(1, Math.max(0, (d - cum[i]) / seg));
  return {
    lat: points[i].lat + (points[j].lat - points[i].lat) * f,
    lng: points[i].lng + (points[j].lng - points[i].lng) * f,
    idx: i,
    f,
  };
}

/** Camera heading at `m` meters, from the precomputed trend. */
export function headingAt(t: ReplayTrack, m: number) {
  if (t.points.length < 2) return t.mainHeading;
  const { idx, f } = positionAt(t, m);
  const a = t.headings[idx] ?? t.mainHeading;
  const b = t.headings[Math.min(t.headings.length - 1, idx + 1)] ?? a;
  return lerpAngle(a, b, f);
}

/**
 * Eases `from` towards `to` over time: exponential approach (time constant
 * `tau` s) with a cap on turn rate, so the camera glides instead of swinging.
 */
export function turnTowards(from: number, to: number, dtSec: number, tau = 1.6, maxDegPerSec = 20) {
  const diff = ((to - from + 540) % 360) - 180;
  const stepDeg = clamp(diff * (1 - Math.exp(-dtSec / tau)), -maxDegPerSec * dtSec, maxDegPerSec * dtSec);
  return (from + stepDeg + 360) % 360;
}

/** Shortest-path angle interpolation. */
export function lerpAngle(from: number, to: number, k: number) {
  const diff = ((to - from + 540) % 360) - 180;
  return (from + diff * k + 360) % 360;
}

/** Google Maps zoom that shows roughly `meters` across `widthPt` points. */
export function zoomFor(meters: number, lat: number, widthPt: number) {
  const z = Math.log2((156543.03 * Math.cos((lat * Math.PI) / 180) * widthPt) / Math.max(1, meters));
  return Math.min(19, Math.max(3, z));
}

/** Whole route in view, tilted. */
export function overviewCamera(t: ReplayTrack, widthPt: number, pitch = 50): ReplayCamera {
  const span = t.extent * 1.45;
  return {
    center: t.center,
    heading: t.mainHeading,
    pitch,
    altitude: span * 2.3,
    zoom: zoomFor(span, t.center.latitude, widthPt),
  };
}

/** Close chase camera behind the runner. */
export function followCamera(t: ReplayTrack, pos: { lat: number; lng: number }, heading: number, widthPt: number): ReplayCamera {
  const span = Math.min(1400, Math.max(320, t.extent * 0.45));
  return {
    center: { latitude: pos.lat, longitude: pos.lng },
    heading,
    pitch: 62,
    altitude: span * 1.6,
    zoom: zoomFor(span, pos.lat, widthPt),
  };
}

/** Meters along the track at a moment of the activity (`t`, ms since start). */
export function metersAtTime(track: ReplayTrack, t: number): number {
  const pts = track.points;
  if (pts.length < 2) return 0;
  if (t <= pts[0].t) return 0;
  let lo = 0;
  let hi = pts.length - 1;
  if (t >= pts[hi].t) return track.total;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const span = pts[hi].t - pts[lo].t;
  const f = span > 0 ? (t - pts[lo].t) / span : 0;
  return track.cum[lo] + (track.cum[hi] - track.cum[lo]) * f;
}
