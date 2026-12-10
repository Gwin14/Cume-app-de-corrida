/**
 * Reads what a watch or chest strap put in Apple Health and shows it next to
 * the activity: heart rate (series, zones), Apple Watch running metrics, and
 * fitness trends (VO2 max, resting heart rate, recovery).
 */
import type { Activity, HeartRateData, RunningDynamics } from '@/domain/types';
import { useProfile } from '@/store/profile';

import { HK, healthProvider } from './health';
import { activityEnd } from './healthWriter';

let accessAsked = false;
async function ready() {
  const m = HK();
  if (!m || !useProfile.getState().health.enabled) return null;
  if (!accessAsked) {
    accessAsked = true;
    // prompts only for the types added since the user connected
    await healthProvider()
      .requestAccess()
      .catch(() => false);
  }
  return m;
}

const avgOf = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

function thin<T>(xs: T[], max: number): T[] {
  if (xs.length <= max) return xs;
  const step = xs.length / max;
  return Array.from({ length: max }, (_, i) => xs[Math.floor(i * step)]);
}

/** Heart rate and running metrics recorded during the activity, if any. */
export async function fetchActivityHealth(a: Activity): Promise<Pick<Activity, 'hr' | 'dynamics' | 'healthCheckedAt'> | null> {
  const m = await ready();
  if (!m) return null;
  const startDate = new Date(a.startedAt);
  const endDate = new Date(activityEnd(a));
  const filter = { date: { startDate, endDate } };

  let hr: HeartRateData | undefined;
  try {
    const samples = await m.queryQuantitySamples('HKQuantityTypeIdentifierHeartRate', { limit: 0, ascending: true, unit: 'count/min' as never, filter });
    // pauses are not effort: leave them out
    const pauses = a.pauses ?? [];
    const pts = samples
      .map((x) => [new Date(x.startDate).getTime() - a.startedAt, Math.round(x.quantity)] as [number, number])
      .filter(([t, bpm]) => bpm > 30 && bpm < 240 && !pauses.some((p) => t >= p.from && t <= p.to));
    if (pts.length >= 3) {
      const bpms = pts.map((p) => p[1]);
      const sources = new Map<string, number>();
      for (const x of samples) {
        const n = x.sourceRevision?.source?.name;
        if (n) sources.set(n, (sources.get(n) ?? 0) + 1);
      }
      hr = {
        avg: Math.round(avgOf(bpms)),
        max: Math.max(...bpms),
        min: Math.min(...bpms),
        series: thin(pts, 300),
        source: [...sources.entries()].sort((x, y) => y[1] - x[1])[0]?.[0],
      };
    }
  } catch {}

  const dynamics: RunningDynamics = {};
  const avg = async (id: string, unit: string) => {
    try {
      const r = await m.queryStatisticsForQuantity(id as never, ['discreteAverage'], { unit: unit as never, filter });
      const q = r.averageQuantity?.quantity;
      return q && q > 0 ? q : undefined;
    } catch {
      return undefined;
    }
  };
  if (a.type === 'run' || a.type === 'treadmill' || a.type === 'hike' || a.type === 'walk') {
    const [power, stride, vo, gct] = await Promise.all([
      avg('HKQuantityTypeIdentifierRunningPower', 'W'),
      avg('HKQuantityTypeIdentifierRunningStrideLength', 'm'),
      avg('HKQuantityTypeIdentifierRunningVerticalOscillation', 'cm'),
      avg('HKQuantityTypeIdentifierRunningGroundContactTime', 'ms'),
    ]);
    if (power) dynamics.powerW = Math.round(power);
    if (stride) dynamics.strideM = Math.round(stride * 100) / 100;
    if (vo) dynamics.verticalOscillationCm = Math.round(vo * 10) / 10;
    if (gct) dynamics.groundContactMs = Math.round(gct);
  }
  return { hr, dynamics: Object.keys(dynamics).length ? dynamics : undefined, healthCheckedAt: Date.now() };
}

/**
 * Re-check while a watch may still be syncing (up to 2 days after the
 * activity), then only if nothing was found.
 */
export function shouldCheckHealth(a: Activity) {
  if (!HK() || !useProfile.getState().health.enabled) return false;
  if (!a.healthCheckedAt) return true;
  if (a.hr) return false;
  const end = activityEnd(a);
  return a.healthCheckedAt - end < 2 * 86400000 && Date.now() - a.healthCheckedAt > 10 * 60000;
}

export interface FitnessTrends {
  vo2max?: { value: number; at: number; series: [number, number][] };
  restingHr?: { value: number; at: number; avg30: number };
  recovery?: { value: number; at: number };
}

/** VO2 max (last 180 days), resting heart rate, heart rate recovery. */
export async function fetchFitnessTrends(): Promise<FitnessTrends | null> {
  const m = await ready();
  if (!m) return null;
  const since = (days: number) => ({ date: { startDate: new Date(Date.now() - days * 86400000), endDate: new Date() } });
  const out: FitnessTrends = {};
  try {
    const v = await m.queryQuantitySamples('HKQuantityTypeIdentifierVO2Max', { limit: 0, ascending: true, unit: 'ml/(kg*min)' as never, filter: since(180) });
    if (v.length) {
      const last = v[v.length - 1];
      out.vo2max = {
        value: Math.round(last.quantity * 10) / 10,
        at: new Date(last.startDate).getTime(),
        series: v.map((x) => [new Date(x.startDate).getTime(), Math.round(x.quantity * 10) / 10]),
      };
    }
  } catch {}
  try {
    const r = await m.queryQuantitySamples('HKQuantityTypeIdentifierRestingHeartRate', { limit: 0, ascending: true, unit: 'count/min' as never, filter: since(30) });
    if (r.length) {
      const last = r[r.length - 1];
      out.restingHr = { value: Math.round(last.quantity), at: new Date(last.startDate).getTime(), avg30: Math.round(avgOf(r.map((x) => x.quantity))) };
    }
  } catch {}
  try {
    const h = await m.queryQuantitySamples('HKQuantityTypeIdentifierHeartRateRecoveryOneMinute', { limit: 1, ascending: false, unit: 'count/min' as never, filter: since(90) });
    if (h[0]) out.recovery = { value: Math.round(h[0].quantity), at: new Date(h[0].startDate).getTime() };
  } catch {}
  return out.vo2max || out.restingHr || out.recovery ? out : null;
}

/* ------------------------------ zones ------------------------------ */

export const ZONES = [
  { name: 'Z1', label: 'Leve', from: 0.5 },
  { name: 'Z2', label: 'Aeróbico', from: 0.6 },
  { name: 'Z3', label: 'Moderado', from: 0.7 },
  { name: 'Z4', label: 'Limiar', from: 0.8 },
  { name: 'Z5', label: 'Máximo', from: 0.9 },
] as const;

/** Max heart rate: the profile's, else the highest seen in activities, else 190. */
export function maxHeartRate(acts: Activity[]) {
  const set = useProfile.getState().maxHr;
  if (set) return set;
  const seen = Math.max(0, ...acts.map((a) => a.hr?.max ?? 0));
  return seen >= 165 ? seen : 190;
}

/** Seconds spent in each zone (time-weighted between samples). */
export function zoneSeconds(hr: HeartRateData, maxHr: number): number[] {
  const out = ZONES.map(() => 0);
  const s = hr.series;
  for (let i = 1; i < s.length; i++) {
    const dt = (s[i][0] - s[i - 1][0]) / 1000;
    if (dt <= 0 || dt > 120) continue;
    const pct = s[i - 1][1] / maxHr;
    let z = -1;
    for (let k = ZONES.length - 1; k >= 0; k--)
      if (pct >= ZONES[k].from) {
        z = k;
        break;
      }
    if (z >= 0) out[z] += dt;
  }
  return out;
}
