import { requireOptionalNativeModule } from 'expo';

import { bearing, haversine } from '@/domain/geo';
import { distanceTimeline, inPause, lapTimes } from '@/domain/timeline';
import type { Activity } from '@/domain/types';
import { useProfile } from '@/store/profile';

import { activitySpanMs } from './photos';

/**
 * Complete workouts for Apple Health, built with HKWorkoutBuilder in the
 * local module /modules/health-writer: per-minute distance / energy / steps,
 * pause and lap events, elevation, indoor flag and the route with speed.
 */
type Interval = { from: number; to: number };
type Sample = Interval & { value: number };
interface WorkoutPayload {
  activityType: number;
  indoor: boolean;
  start: number;
  end: number;
  distanceM: number;
  energyKcal: number;
  elevationM: number;
  flights: number;
  pauses: Interval[];
  laps: Interval[];
  distance: Sample[];
  energy: Sample[];
  steps: Sample[];
  route: { lat: number; lng: number; alt?: number; t: number; speed: number; course: number }[];
  externalId: string;
}

interface HealthWriterNative {
  isAvailable(): boolean;
  saveWorkoutAsync(p: WorkoutPayload): Promise<string>;
}

const native = requireOptionalNativeModule<HealthWriterNative>('HealthWriter');
export const healthWriterAvailable = !!native;

// HKWorkoutActivityType raw values
const HK_TYPE = { run: 37, treadmill: 37, walk: 52, hike: 24, stairs: 44 } as const;
const BUCKET_MS = 60_000;

/** Wall-clock end of the activity, ms epoch. */
export function activityEnd(a: Activity) {
  if (a.endedAt) return a.endedAt;
  const paused = (a.pauses ?? []).reduce((s, p) => s + (p.to - p.from), 0);
  return a.startedAt + Math.max(activitySpanMs(a), a.durationSec * 1000 + paused);
}

/** Buckets a cumulative series into per-minute samples (epoch ms). */
function bucketize(series: [number, number][], startedAt: number): Sample[] {
  const map = new Map<number, number>();
  for (let i = 1; i < series.length; i++) {
    const d = series[i][1] - series[i - 1][1];
    if (d <= 0) continue;
    const b = Math.floor(series[i][0] / BUCKET_MS);
    map.set(b, (map.get(b) ?? 0) + d);
  }
  return [...map.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([b, value]) => ({ from: startedAt + b * BUCKET_MS, to: startedAt + (b + 1) * BUCKET_MS, value }));
}

export function buildWorkoutPayload(a: Activity): WorkoutPayload {
  const start = a.startedAt;
  const end = activityEnd(a);
  const pauses = a.pauses ?? [];
  const timeline = distanceTimeline(a);
  const distance = bucketize(timeline, start).map((s) => ({ ...s, to: Math.min(s.to, end) }));
  const totalD = distance.reduce((s, x) => s + x.value, 0);
  const energy = a.calories && totalD > 0 ? distance.map((s) => ({ ...s, value: (a.calories! * s.value) / totalD })) : [];
  const steps = a.stepSeries && a.stepSeries.length > 1 ? bucketize(a.stepSeries, start).map((s) => ({ ...s, to: Math.min(s.to, end) })) : [];
  const lapEvery = useProfile.getState().units === 'imperial' ? 1609.344 : 1000;
  const route = (a.route ?? []).map((p, i, arr) => {
    const q = arr[i - 1];
    const dt = q ? (p.t - q.t) / 1000 : 0;
    const ok = q && dt > 0 && !inPause(pauses, q.t, p.t);
    return {
      lat: p.lat,
      lng: p.lng,
      alt: p.alt,
      t: start + p.t,
      speed: ok ? haversine(q, p) / dt : -1,
      course: ok ? bearing(q, p) : -1,
    };
  });
  return {
    activityType: HK_TYPE[a.type],
    indoor: a.type === 'treadmill' || a.type === 'stairs',
    start,
    end,
    distanceM: a.distanceM,
    energyKcal: a.calories ?? 0,
    elevationM: a.elevationGainM,
    flights: a.type === 'stairs' ? a.elevationGainM / 3 : 0,
    pauses: pauses.map((p) => ({ from: start + p.from, to: start + p.to })),
    laps: timeline.length ? lapTimes(timeline, lapEvery).map((l) => ({ from: start + l.from, to: start + l.to })) : [],
    distance,
    energy,
    steps,
    route,
    externalId: a.id,
  };
}

/** Resolves with the HKWorkout UUID, or null when the module isn't in this build. */
export async function writeWorkout(a: Activity): Promise<string | null> {
  if (!native) return null;
  return native.saveWorkoutAsync(buildWorkoutPayload(a));
}
