/**
 * Health integration with three providers:
 *  - Apple Health (HealthKit) — dev/production builds on iOS
 *  - Health Connect — dev/production builds on Android
 *  - Demo — Expo Go / simulator: realistic sample workouts so the flow can be tested
 *
 * Native modules are required lazily so Expo Go never crashes.
 */
import { elevationGain, estimateCalories } from '@/domain/geo';
import type { NewActivity } from '@/domain/engine';
import type { Activity, ActivityType, RoutePoint } from '@/domain/types';
import { DICTS, LANGS, t, tDyn } from '@/i18n';

import { isAndroid, isExpoGo, isIOS, optionalRequire } from './env';
import { demoWorkouts } from './demo';
import { activityEnd, writeWorkout } from './healthWriter';

export type HealthProviderId = 'apple-health' | 'health-connect' | 'demo';

export interface HealthProvider {
  id: HealthProviderId;
  name: string;
  available: () => Promise<boolean>;
  requestAccess: () => Promise<boolean>;
  fetchWorkouts: (since: Date) => Promise<NewActivity[]>;
  /** resolves with the id of the saved workout, or false */
  saveWorkout?: (a: Activity) => Promise<string | false>;
}

/* ------------------------------ Apple Health ------------------------------ */

type HKModule = typeof import('@kingstinct/react-native-healthkit');
let hk: HKModule | null | undefined;
export function HK(): HKModule | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy: native module absent in Expo Go
  if (hk === undefined) hk = isIOS ? optionalRequire(() => require('@kingstinct/react-native-healthkit') as HKModule) : null;
  return hk;
}

function toMeters(q?: { unit: string; quantity: number }) {
  if (!q) return 0;
  const u = q.unit.toLowerCase();
  if (u === 'km') return q.quantity * 1000;
  if (u === 'mi') return q.quantity * 1609.344;
  if (u === 'ft') return q.quantity * 0.3048;
  return q.quantity;
}
function toSeconds(q?: { unit: string; quantity: number }) {
  if (!q) return 0;
  const u = q.unit.toLowerCase();
  if (u === 'min') return q.quantity * 60;
  if (u === 'hr' || u === 'h') return q.quantity * 3600;
  return q.quantity;
}

const appleHealth: HealthProvider = {
  id: 'apple-health',
  get name() {
    return t('health.apple');
  },
  async available() {
    const m = HK();
    if (!m) return false;
    try {
      return await m.isHealthDataAvailableAsync();
    } catch {
      return false;
    }
  },
  async requestAccess() {
    const m = HK();
    if (!m) return false;
    return m.requestAuthorization({
      toRead: [
        'HKWorkoutTypeIdentifier',
        'HKWorkoutRouteTypeIdentifier',
        'HKQuantityTypeIdentifierDistanceWalkingRunning',
        'HKQuantityTypeIdentifierActiveEnergyBurned',
        'HKQuantityTypeIdentifierStepCount',
        'HKQuantityTypeIdentifierFlightsClimbed',
        // from a watch or chest strap
        'HKQuantityTypeIdentifierHeartRate',
        'HKQuantityTypeIdentifierRestingHeartRate',
        'HKQuantityTypeIdentifierVO2Max',
        'HKQuantityTypeIdentifierHeartRateRecoveryOneMinute',
        'HKQuantityTypeIdentifierRunningPower',
        'HKQuantityTypeIdentifierRunningStrideLength',
        'HKQuantityTypeIdentifierRunningVerticalOscillation',
        'HKQuantityTypeIdentifierRunningGroundContactTime',
      ],
      toShare: [
        'HKWorkoutTypeIdentifier',
        'HKWorkoutRouteTypeIdentifier',
        'HKQuantityTypeIdentifierDistanceWalkingRunning',
        'HKQuantityTypeIdentifierActiveEnergyBurned',
        'HKQuantityTypeIdentifierStepCount',
        'HKQuantityTypeIdentifierFlightsClimbed',
      ],
    } as never);
  },
  async fetchWorkouts(since) {
    const m = HK();
    if (!m) return [];
    const T = m.WorkoutActivityType;
    const typeMap = new Map<number, ActivityType>([
      [T.running, 'run'],
      [T.walking, 'walk'],
      [T.hiking, 'hike'],
      [T.stairClimbing, 'stairs'],
      [T.stairs, 'stairs'],
    ]);
    const workouts = await m.queryWorkoutSamples({
      limit: 200,
      ascending: false,
      filter: { date: { startDate: since } },
    } as never);
    const out: NewActivity[] = [];
    for (const w of workouts) {
      const type = typeMap.get(w.workoutActivityType as number);
      if (!type) continue;
      let route: RoutePoint[] | undefined;
      let gain = 0;
      try {
        const routes = await w.getWorkoutRoutes();
        const locs = routes.flatMap((r) => r.locations);
        if (locs.length > 1) {
          const t0 = new Date(locs[0].date).getTime();
          route = locs.map((l) => ({
            lat: l.latitude,
            lng: l.longitude,
            alt: l.altitude,
            t: new Date(l.date).getTime() - t0,
          }));
          gain = elevationGain(locs.map((l) => l.altitude));
        }
      } catch {}
      const start = new Date(w.startDate).getTime();
      const durationSec = toSeconds(w.duration) || (new Date(w.endDate).getTime() - start) / 1000;
      const distanceM = toMeters(w.totalDistance);
      out.push({
        type,
        source: 'apple-health',
        title: titleFor(type, start),
        startedAt: start,
        durationSec,
        distanceM,
        elevationGainM: gain,
        route,
        externalId: w.uuid,
        device: w.device?.name || w.sourceRevision?.source?.name || undefined,
        calories: w.totalEnergyBurned ? Math.round(w.totalEnergyBurned.quantity) : estimateCalories(type, durationSec, distanceM),
      });
    }
    return out;
  },
  async saveWorkout(a) {
    const m = HK();
    if (!m) return false;
    // ask again: new types (steps, heart rate…) were added after some users connected
    await this.requestAccess().catch(() => false);
    // complete workout (pauses, laps, per-minute samples, elevation, route speed)
    const id = await writeWorkout(a);
    if (id) return id;
    // fallback when the local module isn't in this build: summary only
    const T = m.WorkoutActivityType;
    const kind =
      a.type === 'walk' ? T.walking : a.type === 'hike' ? T.hiking : a.type === 'stairs' ? T.stairClimbing : T.running;
    const start = new Date(a.startedAt);
    const end = new Date(activityEnd(a));
    const w = await m.saveWorkoutSample(kind, [], start, end, { distance: a.distanceM, energyBurned: a.calories }, {
      HKIndoorWorkout: a.type === 'treadmill' || a.type === 'stairs',
      HKExternalUUID: a.id,
    } as never);
    if (a.route && a.route.length > 1) {
      await w.saveWorkoutRoute(
        a.route.map((p) => ({
          latitude: p.lat,
          longitude: p.lng,
          altitude: p.alt ?? 0,
          date: new Date(a.startedAt + p.t),
          course: -1,
          speed: -1,
          horizontalAccuracy: 5,
          verticalAccuracy: 5,
        })),
      );
    }
    return w.uuid;
  },
};

/* ------------------------------ Health Connect ------------------------------ */

type HCModule = typeof import('react-native-health-connect');
let hc: HCModule | null | undefined;
function HC(): HCModule | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy: native module absent in Expo Go
  if (hc === undefined) hc = isAndroid ? optionalRequire(() => require('react-native-health-connect') as HCModule) : null;
  return hc;
}

const healthConnect: HealthProvider = {
  id: 'health-connect',
  name: 'Health Connect',
  async available() {
    const m = HC();
    if (!m) return false;
    try {
      const status = await m.getSdkStatus();
      return status === m.SdkAvailabilityStatus.SDK_AVAILABLE;
    } catch {
      return false;
    }
  },
  async requestAccess() {
    const m = HC();
    if (!m) return false;
    await m.initialize();
    const granted = await m.requestPermission([
      { accessType: 'read', recordType: 'ExerciseSession' },
      { accessType: 'read', recordType: 'Distance' },
      { accessType: 'read', recordType: 'ElevationGained' },
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
      { accessType: 'write', recordType: 'ExerciseSession' },
      { accessType: 'write', recordType: 'Distance' },
    ] as never);
    return granted.length > 0;
  },
  async fetchWorkouts(since) {
    const m = HC();
    if (!m) return [];
    await m.initialize();
    const E = m.ExerciseType;
    const typeMap = new Map<number, ActivityType>([
      [E.RUNNING, 'run'],
      [E.RUNNING_TREADMILL, 'treadmill'],
      [E.WALKING, 'walk'],
      [E.HIKING, 'hike'],
      [E.STAIR_CLIMBING, 'stairs'],
    ]);
    const range = { operator: 'between', startTime: since.toISOString(), endTime: new Date().toISOString() } as const;
    const { records } = await m.readRecords('ExerciseSession', { timeRangeFilter: range });
    const out: NewActivity[] = [];
    for (const r of records) {
      const type = typeMap.get(r.exerciseType);
      if (!type) continue;
      const sessionRange = { operator: 'between', startTime: r.startTime, endTime: r.endTime } as const;
      let distanceM = 0;
      let gain = 0;
      try {
        const agg = await m.aggregateRecord({ recordType: 'Distance', timeRangeFilter: sessionRange });
        distanceM = agg.DISTANCE?.inMeters ?? 0;
      } catch {}
      try {
        const agg = await m.aggregateRecord({ recordType: 'ElevationGained', timeRangeFilter: sessionRange });
        gain = agg.ELEVATION_GAINED_TOTAL?.inMeters ?? 0;
      } catch {}
      const start = new Date(r.startTime).getTime();
      const durationSec = (new Date(r.endTime).getTime() - start) / 1000;
      let route: RoutePoint[] | undefined;
      const ex = r.exerciseRoute as { route?: { latitude: number; longitude: number; altitude?: { inMeters: number }; time: string }[] } | undefined;
      if (ex?.route?.length) {
        route = ex.route.map((p) => ({
          lat: p.latitude,
          lng: p.longitude,
          alt: p.altitude?.inMeters,
          t: new Date(p.time).getTime() - start,
        }));
        if (!gain) gain = elevationGain(route.map((p) => p.alt ?? 0));
      }
      out.push({
        type,
        source: 'health-connect',
        title: r.title || titleFor(type, start),
        startedAt: start,
        durationSec,
        distanceM,
        elevationGainM: gain,
        route,
        externalId: r.metadata?.id,
        calories: estimateCalories(type, durationSec, distanceM),
      });
    }
    return out;
  },
  async saveWorkout(a) {
    const m = HC();
    if (!m) return false;
    const E = m.ExerciseType;
    const start = new Date(a.startedAt).toISOString();
    const end = new Date(activityEnd(a)).toISOString();
    const exerciseType =
      a.type === 'walk' ? E.WALKING : a.type === 'hike' ? E.HIKING : a.type === 'stairs' ? E.STAIR_CLIMBING : a.type === 'treadmill' ? E.RUNNING_TREADMILL : E.RUNNING;
    await m.insertRecords([
      { recordType: 'ExerciseSession', startTime: start, endTime: end, exerciseType, title: a.title },
      { recordType: 'Distance', startTime: start, endTime: end, distance: { value: a.distanceM, unit: 'meters' } },
    ] as never);
    return `hc:${a.id}`;
  },
};

/* ------------------------------ Demo ------------------------------ */

export const demoProvider: HealthProvider = {
  id: 'demo',
  get name() {
    return t('services.demoName');
  },
  available: async () => true,
  requestAccess: async () => true,
  fetchWorkouts: async (since) => demoWorkouts(since),
};

/* ------------------------------ Public API ------------------------------ */

export function nativeHealthProvider(): HealthProvider | null {
  if (isExpoGo) return null;
  if (isIOS) return appleHealth;
  if (isAndroid) return healthConnect;
  return null;
}

export function healthProvider(): HealthProvider {
  return nativeHealthProvider() ?? demoProvider;
}

/** "Apple Saúde" / "Apple Health" / "Health Connect" in the current language. */
export function healthName() {
  return isIOS ? t('health.apple') : t('health.connect');
}

function partOfDay(ts: number) {
  const h = new Date(ts).getHours();
  return h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
}

/** Auto title ("Corrida matinal" / "Morning run"), in the current language. */
export function titleFor(type: ActivityType, ts: number) {
  return tDyn(`activityTitle.${type}.${partOfDay(ts)}`);
}

/**
 * Titles are stored with the activity. Auto titles saved in Portuguese by older
 * versions (or in another language before a switch) are shown in the current one;
 * a title the user or the source app wrote is kept as is.
 */
export function displayTitle(a: Pick<Activity, 'title' | 'type' | 'startedAt'>) {
  const part = partOfDay(a.startedAt);
  const auto = LANGS.some((l) => {
    const v = (DICTS[l].activityTitle as Record<string, Record<string, string>>)[a.type]?.[part];
    return v === a.title;
  });
  return auto ? titleFor(a.type, a.startedAt) : a.title;
}

/** Remove activities already imported (same external id or same start ±2 min). */
export function dedupe(incoming: NewActivity[], existing: Activity[]) {
  return incoming.filter(
    (n) =>
      !existing.some(
        (e) =>
          (n.externalId && (e.externalId === n.externalId || e.healthWorkoutId === n.externalId)) ||
          (Math.abs(e.startedAt - n.startedAt) < 120000 && Math.abs(e.distanceM - n.distanceM) < 300),
      ),
  );
}
