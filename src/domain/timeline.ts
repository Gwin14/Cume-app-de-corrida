import { tDyn } from '@/i18n';

import { haversine } from './geo';
import type { Activity } from './types';

type Interval = { from: number; to: number };

export const inPause = (pauses: Interval[], a: number, b: number) => pauses.some((p) => p.from < b && p.to > a);

/**
 * Cumulative distance over time, [ms since start, meters], scaled so it ends
 * on the activity's distance. From the GPS route, else from the step series.
 */
export function distanceTimeline(a: Activity): [number, number][] {
  const pauses = a.pauses ?? [];
  const out: [number, number][] = [];
  if (a.route && a.route.length > 1) {
    let cum = 0;
    out.push([a.route[0].t, 0]);
    for (let i = 1; i < a.route.length; i++) {
      const p = a.route[i - 1];
      const q = a.route[i];
      // the jump across a pause is not distance run
      if (!inPause(pauses, p.t, q.t)) cum += haversine(p, q);
      out.push([q.t, cum]);
    }
  } else if (a.stepSeries && a.stepSeries.length > 1) {
    const s0 = a.stepSeries[0][1];
    for (const [t, s] of a.stepSeries) out.push([t, s - s0]);
  } else return [];
  const total = out[out.length - 1][1];
  if (total <= 0) return [];
  const k = a.distanceM / total;
  return out.map(([t, m]) => [t, m * k]);
}

/** Times the timeline crosses every `every` meters → laps. */
export function lapTimes(timeline: [number, number][], every: number): Interval[] {
  const laps: Interval[] = [];
  let next = every;
  let from = timeline[0]?.[0] ?? 0;
  for (let i = 1; i < timeline.length; i++) {
    const [t0, m0] = timeline[i - 1];
    const [t1, m1] = timeline[i];
    while (m1 >= next) {
      const f = m1 > m0 ? (next - m0) / (m1 - m0) : 0;
      const t = t0 + (t1 - t0) * f;
      laps.push({ from, to: t });
      from = t;
      next += every;
    }
  }
  return laps;
}

/** Moving time (ms) at activity time `t`: pauses before it don't count. */
function movingAt(t: number, pauses: Interval[]) {
  let paused = 0;
  for (const p of pauses) if (p.from < t) paused += Math.min(t, p.to) - p.from;
  return t - paused;
}

export const EFFORTS = [
  { m: 400, label: () => '400 m' },
  { m: 1000, label: () => '1 km' },
  { m: 1609.344, label: () => tDyn('records.mile') },
  { m: 5000, label: () => '5 km' },
  { m: 10000, label: () => '10 km' },
  { m: 21097.5, label: () => tDyn('records.half') },
  { m: 42195, label: () => tDyn('records.full') },
] as const;

/** Fastest stretch of each standard distance inside the activity (seconds, moving time). */
export function bestEfforts(a: Activity): { m: number; label: string; sec: number }[] {
  const tl = distanceTimeline(a);
  if (tl.length < 3) return [];
  const pauses = a.pauses ?? [];
  const mv = tl.map(([t, m]) => [movingAt(t, pauses), m] as [number, number]);
  const out: { m: number; label: string; sec: number }[] = [];
  for (const e of EFFORTS) {
    if (a.distanceM < e.m * 0.995) break;
    let best = Infinity;
    let j = 0;
    for (let i = 0; i < mv.length; i++) {
      // earliest j such that the stretch j..i covers the distance
      while (j < i && mv[i][1] - mv[j + 1][1] >= e.m) j++;
      const d = mv[i][1] - mv[j][1];
      if (d < e.m) continue;
      // interpolate the start so the stretch is exactly e.m
      const over = d - e.m;
      const segD = mv[j + 1][1] - mv[j][1];
      const t0 = segD > 0 ? mv[j][0] + ((mv[j + 1][0] - mv[j][0]) * over) / segD : mv[j][0];
      best = Math.min(best, (mv[i][0] - t0) / 1000);
    }
    if (Number.isFinite(best) && best > 0) out.push({ m: e.m, label: e.label(), sec: best });
  }
  return out;
}
