import type { NewActivity } from '@/domain/engine';
import { computeSplits, elevationGain, estimateCalories } from '@/domain/geo';
import type { ActivityType, RoutePoint } from '@/domain/types';
import { t } from '@/i18n';

/** Parque Ibirapuera, São Paulo — default stage for simulated routes. */
export const DEMO_CENTER = { lat: -23.5874, lng: -46.6576 };

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/**
 * A believable closed loop: a wobbly ellipse with gentle hills,
 * sampled every ~10 m with timestamps at the given pace.
 */
export function generateLoop(
  center: { lat: number; lng: number },
  distanceM: number,
  paceSecPerKm: number,
  seed = 1,
): RoutePoint[] {
  const r = rng(seed);
  const laps = distanceM > 6000 ? 2 : 1;
  const lapLen = distanceM / laps;
  // ellipse perimeter approx → radius
  const radius = lapLen / (2 * Math.PI) / 1.05;
  const stretch = 0.7 + r() * 0.6;
  const phase = r() * Math.PI * 2;
  const wobA = 0.08 + r() * 0.1;
  const wobF = 3 + Math.floor(r() * 4);
  const baseAlt = 760 + r() * 40;
  const hillAmp = 4 + r() * 18;
  const step = 10;
  const n = Math.max(20, Math.round(distanceM / step));
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((center.lat * Math.PI) / 180);
  const pts: RoutePoint[] = [];
  let t = 0;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const ang = phase + k * laps * Math.PI * 2;
    const wob = 1 + wobA * Math.sin(ang * wobF);
    const x = Math.cos(ang) * radius * wob * stretch;
    const y = Math.sin(ang) * radius * wob;
    const alt = baseAlt + Math.sin(ang * 2 + phase) * hillAmp + Math.sin(ang * 5) * 1.5;
    if (i > 0) {
      const jitter = 1 + (r() - 0.5) * 0.12;
      t += (step / 1000) * paceSecPerKm * jitter * 1000;
    }
    pts.push({ lat: center.lat + y / mPerDegLat, lng: center.lng + x / mPerDegLng, alt, t });
  }
  return pts;
}

export function demoActivity(
  type: ActivityType,
  startedAt: number,
  distanceM: number,
  paceSecPerKm: number,
  seed: number,
  source: NewActivity['source'] = 'demo',
): NewActivity {
  const route = generateLoop(DEMO_CENTER, distanceM, paceSecPerKm, seed);
  const durationSec = route[route.length - 1].t / 1000;
  const gain = elevationGain(route.map((p) => p.alt ?? 0));
  const names: Record<ActivityType, string> = {
    run: t('services.demoRun'),
    walk: t('services.demoWalk'),
    hike: t('services.demoHike'),
    treadmill: t('activity.type.treadmill'),
    stairs: t('activity.type.stairs'),
  };
  return {
    type,
    source,
    title: names[type],
    startedAt,
    durationSec,
    distanceM,
    elevationGainM: gain,
    route,
    splits: computeSplits(route),
    calories: estimateCalories(type, durationSec, distanceM),
    externalId: `demo-${seed}-${startedAt}`,
  };
}

/** A couple of weeks of plausible training, used when no health app is reachable. */
export function demoWorkouts(since: Date): NewActivity[] {
  const now = Date.now();
  const day = 86400000;
  const plan: [number, ActivityType, number, number][] = [
    [13, 'run', 4200, 372],
    [11, 'walk', 3100, 640],
    [9, 'run', 5600, 360],
    [6, 'run', 3800, 355],
    [4, 'hike', 7400, 690],
    [2, 'run', 6100, 349],
    [1, 'walk', 2600, 655],
  ];
  return plan
    .map(([ago, type, dist, pace], i) => {
      const d = new Date(now - ago * day);
      d.setHours(i % 2 ? 18 : 7, 10 + i * 3, 0, 0);
      return demoActivity(type, d.getTime(), dist, pace, 100 + i);
    })
    .filter((a) => a.startedAt >= since.getTime());
}
