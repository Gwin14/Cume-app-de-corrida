/**
 * Live activity recorder. One singleton, subscribed to by the run screen,
 * the voice coach and the Live Activity bridge.
 *
 * Sources:
 *  - GPS (foreground watch; background task in dev builds)
 *  - Simulator (simulated GPS along a loop — for Expo Go / iOS Simulator)
 *  - Pedometer (treadmill), Barometer (stairs)
 */
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { Barometer, Pedometer } from 'expo-sensors';
import { useSyncExternalStore } from 'react';

import { getLandmark } from '@/data/landmarks';
import { commitActivities, type NewActivity } from '@/domain/engine';
import { dist, distUnit, FT, meters, pace as fmtPace, paceUnit } from '@/domain/format';
import { t } from '@/i18n';
import { computeSplits, downsample, estimateCalories, haversine } from '@/domain/geo';
import { creditFor, nextCheckpointIndex } from '@/domain/journey';
import type { Activity, ActivityPhoto, ActivityType, RoutePoint } from '@/domain/types';
import { deletePhotoFile } from '@/services/photos';
import { getActivity, useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';

import { DEMO_CENTER, generateLoop } from './demo';
import { isExpoGo, isIOS, isSimulator } from './env';
import { healthProvider, titleFor } from './health';
import * as Live from './liveActivity';
import { say, spokenDuration, spokenNumber } from './voice';

export const LOCATION_TASK = 'cume-location-task';

export type RunMode =
  | { kind: 'free' }
  | { kind: 'distance'; meters: number }
  | { kind: 'time'; seconds: number }
  | { kind: 'intervals'; runSec: number; walkSec: number; reps: number }
  | { kind: 'ghost'; activityId: string };

export type TrackerEvent =
  | { kind: 'split'; index: number; splitSec: number }
  | { kind: 'checkpoint'; landmarkId: string; index: number }
  | { kind: 'goal' }
  | { kind: 'interval'; phase: 'run' | 'walk'; rep: number }
  | { kind: 'ghost'; deltaM: number };

export interface TrackerState {
  status: 'idle' | 'running' | 'paused' | 'finished';
  type: ActivityType;
  mode: RunMode;
  source: 'gps' | 'simulated' | 'pedometer' | 'barometer';
  startedAt: number;
  elapsedMs: number;
  distanceM: number;
  elevGainM: number;
  points: RoutePoint[];
  currentPaceSec: number | null;
  gps: 'searching' | 'good' | 'weak' | 'off';
  lastLocation: { lat: number; lng: number } | null;
  interval: { phase: 'run' | 'walk'; rep: number; remainingSec: number } | null;
  ghostDeltaM: number | null;
  /** journey units earned so far */
  credit: number;
  lastEvent: (TrackerEvent & { at: number }) | null;
  splitsCount: number;
  /** bumps whenever `points` (mutated in place) grows */
  pointCount: number;
  /** photos taken with the in-app camera during this activity */
  photos: ActivityPhoto[];
  /** steps since start (phone pedometer) */
  steps: number;
  /** live cadence, steps per minute */
  cadence: number | null;
}

const initial: TrackerState = {
  status: 'idle',
  type: 'run',
  mode: { kind: 'free' },
  source: 'gps',
  startedAt: 0,
  elapsedMs: 0,
  distanceM: 0,
  elevGainM: 0,
  points: [],
  currentPaceSec: null,
  gps: 'searching',
  lastLocation: null,
  interval: null,
  ghostDeltaM: null,
  credit: 0,
  lastEvent: null,
  splitsCount: 0,
  pointCount: 0,
  photos: [],
  steps: 0,
  cadence: null,
};

export interface PendingRun {
  type: ActivityType;
  mode: RunMode;
  simulate?: boolean;
}

class Tracker {
  state: TrackerState = initial;
  /** chosen on the setup screen, consumed by the live screen after the countdown */
  pending: PendingRun | null = null;
  private listeners = new Set<() => void>();
  private accumulatedMs = 0;
  private resumedAt = 0;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private watch: Location.LocationSubscription | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private simPath: RoutePoint[] = [];
  private simCursor = 0;
  private simTraveled = 0;
  private pedo: { remove: () => void } | null = null;
  private baro: { remove: () => void } | null = null;
  private baroRef: number | null = null;
  private altRef: number | null = null;
  private altEma: number | null = null;
  private lastGood: RoutePoint | null = null;
  private nextSplitAt = 1000;
  private lastSplitMs = 0;
  private journeyBase = 0;
  private nextCp = -1;
  private ghost: Activity | null = null;
  private lastGhostCall = 0;
  private bgActive = false;
  private stepsBase = 0;
  private pts: RoutePoint[] = [];
  private stepWatch: { remove: () => void } | null = null;
  private stepSeries: [number, number][] = [];
  private stepWindow: [number, number][] = [];
  private pauses: { from: number; to: number }[] = [];
  private pausedAt: number | null = null;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.state;

  private set(patch: Partial<TrackerState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private emit(e: TrackerEvent) {
    this.set({ lastEvent: { ...e, at: Date.now() } });
    const units = useProfile.getState().units;
    const hap = useProfile.getState().haptics;
    switch (e.kind) {
      case 'split': {
        say(
          t('voice.split', {
            dist: t(units === 'imperial' ? 'voice.miles' : 'voice.kms', { count: e.index }),
            total: spokenDuration(this.elapsedSec()),
            split: spokenDuration(e.splitSec),
          }),
        );
        if (hap) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      }
      case 'checkpoint': {
        const l = getLandmark(e.landmarkId);
        const cp = l?.checkpoints[e.index];
        if (cp && useProfile.getState().voice.landmarks) say(t('voice.checkpoint', { name: cp.name, fact: cp.fact }));
        if (hap) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      }
      case 'goal':
        say(t('voice.goal'));
        if (hap) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'interval':
        say(e.phase === 'run' ? t('voice.repRun', { n: e.rep }) : t('voice.repWalk'), { force: true });
        if (hap) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
      case 'ghost': {
        const abs = Math.abs(e.deltaM);
        const d = units === 'imperial' ? t('voice.feet', { count: Math.round(abs / FT) }) : t('voice.meters', { count: Math.round(abs) });
        say(e.deltaM >= 0 ? t('voice.ghostAhead', { d }) : t('voice.ghostBehind', { d }));
        break;
      }
    }
  }

  elapsedSec() {
    const live = this.state.status === 'running' ? Date.now() - this.resumedAt : 0;
    return (this.accumulatedMs + live) / 1000;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  async start(opts: { type: ActivityType; mode: RunMode; simulate?: boolean }) {
    this.reset();
    const p = useProfile.getState();
    const simulate = opts.simulate ?? (p.simulateGps || isSimulator);
    const source: TrackerState['source'] =
      opts.type === 'treadmill' ? (simulate ? 'simulated' : 'pedometer') : opts.type === 'stairs' ? 'barometer' : simulate ? 'simulated' : 'gps';
    // journey baseline for live checkpoint detection
    const j = useJourney.getState();
    const cur = j.currentId ? j.journeys[j.currentId] : undefined;
    const l = cur && !cur.completedAt ? getLandmark(cur.id) : undefined;
    this.journeyBase = cur?.progress ?? 0;
    this.nextCp = l ? nextCheckpointIndex(l, this.journeyBase) : -1;
    this.nextSplitAt = p.units === 'imperial' ? 1609.344 : 1000;
    if (opts.mode.kind === 'ghost') this.ghost = getActivity(opts.mode.activityId) ?? null;

    this.resumedAt = Date.now();
    this.set({
      ...initial,
      points: this.pts,
      status: 'running',
      type: opts.type,
      mode: opts.mode,
      source,
      startedAt: Date.now(),
      gps: source === 'gps' ? 'searching' : 'off',
      interval: opts.mode.kind === 'intervals' ? { phase: 'run', rep: 1, remainingSec: opts.mode.runSec } : null,
    });
    activateKeepAwakeAsync('run').catch(() => {});
    this.ticker = setInterval(() => this.tick(), 1000);

    if (source === 'simulated') this.startSimulation(opts.type);
    else if (source === 'gps') await this.startGps();
    else if (source === 'pedometer') this.startPedometer();
    else if (source === 'barometer') this.startBarometer();
    if (source !== 'pedometer') this.startStepCounter();

    say(opts.mode.kind === 'intervals' ? t('voice.startIntervals') : t('voice.start'));
    Live.startRun(this.liveProps());
  }

  pause() {
    if (this.state.status !== 'running') return;
    this.accumulatedMs += Date.now() - this.resumedAt;
    this.lastGood = null;
    this.pausedAt = Date.now() - this.state.startedAt;
    this.set({ status: 'paused', elapsedMs: this.accumulatedMs, currentPaceSec: null });
    say(t('voice.paused'));
    Live.updateRun(this.liveProps());
  }

  resume() {
    if (this.state.status !== 'paused') return;
    this.resumedAt = Date.now();
    if (this.pausedAt != null) this.pauses.push({ from: this.pausedAt, to: Date.now() - this.state.startedAt });
    this.pausedAt = null;
    this.set({ status: 'running' });
    say(t('voice.resumed'));
    Live.updateRun(this.liveProps());
  }

  /** A photo taken mid-activity; kept with the activity on finish. */
  addPhoto(photo: ActivityPhoto) {
    if (this.state.status === 'idle' || this.state.status === 'finished') return;
    this.set({ photos: [...this.state.photos, photo] });
  }

  /** Adjust distance manually (treadmill calibration). */
  nudge(meters: number) {
    this.set({ distanceM: Math.max(0, this.state.distanceM + meters) });
    this.afterDistanceChange();
  }

  async finish(): Promise<{ activityId: string } | null> {
    if (this.state.status === 'idle') return null;
    if (this.state.status === 'running') this.accumulatedMs += Date.now() - this.resumedAt;
    // a run finished while paused ends where the pause began
    const endT = this.pausedAt ?? Date.now() - this.state.startedAt;
    const pauses = this.pauses.filter((x) => x.to - x.from >= 1000 && x.to <= endT);
    this.recordSteps(this.state.steps, true);
    const stepSeries = this.stepSeries.filter(([t]) => t <= endT);
    const s = this.state;
    this.stopSources();
    const durationSec = this.accumulatedMs / 1000;
    this.set({ status: 'finished', elapsedMs: this.accumulatedMs });
    deactivateKeepAwake('run').catch(() => {});
    if (durationSec < 30) {
      s.photos.forEach(deletePhotoFile);
      Live.endRun(this.liveProps(), true);
      this.reset();
      return null;
    }
    const route = s.points.length > 1 ? downsample(s.points, 800) : undefined;
    const p = useProfile.getState();
    let ghost: Activity['ghost'];
    if (this.ghost) {
      const delta = this.state.ghostDeltaM ?? 0;
      const won = delta >= 0;
      ghost = { againstId: this.ghost.id, deltaSec: 0, won };
      if (won) useGame.getState().bump('ghostWins');
    }
    const n: NewActivity = {
      type: s.type,
      source: 'app',
      title: titleFor(s.type, s.startedAt),
      startedAt: s.startedAt,
      durationSec,
      distanceM: s.distanceM,
      elevationGainM: s.elevGainM,
      route,
      splits: s.points.length > 1 ? computeSplits(s.points, p.units === 'imperial' ? 1609.344 : 1000) : undefined,
      calories: estimateCalories(s.type, durationSec, s.distanceM, p.weightKg),
      ghost,
      photos: s.photos.length ? s.photos : undefined,
      pauses: pauses.length ? pauses : undefined,
      endedAt: s.startedAt + endT,
      steps: s.steps > 0 ? s.steps : undefined,
      stepSeries: s.steps > 0 ? stepSeries : undefined,
    };
    const { ids } = commitActivities([n]);
    Live.endRun({ ...this.liveProps(), status: t('liveActivity.done'), paused: true });
    if (p.health.enabled && p.health.writeBack) {
      const saved = getActivity(ids[0]);
      if (saved)
        healthProvider()
          .saveWorkout?.(saved)
          .then((hid) => hid && useActivities.getState().update(saved.id, { healthWorkoutId: hid }))
          .catch((e) => __DEV__ && console.warn('[cume] health write failed', e));
    }
    this.reset();
    return { activityId: ids[0] };
  }

  discard() {
    this.state.photos.forEach(deletePhotoFile);
    this.stopSources();
    deactivateKeepAwake('run').catch(() => {});
    Live.endRun(this.liveProps(), true);
    this.reset();
  }

  private reset() {
    this.stopSources();
    this.accumulatedMs = 0;
    this.altRef = null;
    this.altEma = null;
    this.baroRef = null;
    this.lastGood = null;
    this.ghost = null;
    this.simCursor = 0;
    this.simTraveled = 0;
    this.lastSplitMs = 0;
    this.stepsBase = 0;
    this.goalAnnounced = false;
    this.simDistCache = [];
    this.pts = [];
    this.lastGhostCall = 0;
    this.stepSeries = [];
    this.stepWindow = [];
    this.pauses = [];
    this.pausedAt = null;
    this.state = { ...initial, points: this.pts };
    this.listeners.forEach((l) => l());
  }

  private stopSources() {
    this.stepWatch?.remove();
    this.stepWatch = null;
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    this.watch?.remove();
    this.watch = null;
    if (this.simTimer) clearInterval(this.simTimer);
    this.simTimer = null;
    this.pedo?.remove();
    this.pedo = null;
    this.baro?.remove();
    this.baro = null;
    if (this.bgActive) {
      Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => {});
      this.bgActive = false;
    }
  }

  /* ------------------------------ sources ------------------------------ */

  private async startGps() {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') {
      this.set({ gps: 'off' });
      // graceful fallback so the session still works
      this.set({ source: 'simulated' });
      this.startSimulation(this.state.type);
      return;
    }
    if (!isExpoGo) {
      try {
        const bg = await Location.requestBackgroundPermissionsAsync();
        if (bg.status === 'granted') {
          await Location.startLocationUpdatesAsync(LOCATION_TASK, {
            accuracy: Location.Accuracy.BestForNavigation,
            distanceInterval: 3,
            timeInterval: 1000,
            activityType: Location.ActivityType.Fitness,
            pausesUpdatesAutomatically: false,
            showsBackgroundLocationIndicator: true,
            foregroundService: {
              notificationTitle: t('liveActivity.bgTitle'),
              notificationBody: t('liveActivity.bgBody'),
              notificationColor: '#D4FF3A',
            },
          });
          this.bgActive = true;
          return;
        }
      } catch {}
    }
    this.watch = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 3, timeInterval: 1000 },
      (loc) => this.ingest([loc]),
    );
  }

  /** Entry point for both foreground watch and background task. */
  ingest(locs: Location.LocationObject[]) {
    for (const loc of locs) {
      const { latitude, longitude, altitude, accuracy, altitudeAccuracy } = loc.coords;
      const acc = accuracy ?? 99;
      this.set({ lastLocation: { lat: latitude, lng: longitude }, gps: acc <= 20 ? 'good' : acc <= 40 ? 'weak' : 'searching' });
      if (this.state.status !== 'running' || acc > 40) continue;
      // iOS marks a fix without altitude with a negative accuracy and sends 0 m: that would read as a huge climb
      const alt = altitudeAccuracy != null && altitudeAccuracy < 0 ? undefined : (altitude ?? undefined);
      this.addPoint({ lat: latitude, lng: longitude, alt, t: Date.now() - this.state.startedAt });
    }
  }

  private addPoint(pt: RoutePoint) {
    const prev = this.lastGood;
    if (prev) {
      const d = haversine(prev, pt);
      const dt = Math.max(0.5, (pt.t - prev.t) / 1000);
      if (d < 2) return;
      if (d / dt > 12) return; // GPS jump
      this.set({ distanceM: this.state.distanceM + d });
    }
    // altitude smoothing + hysteresis
    if (pt.alt != null) {
      this.altEma = this.altEma == null ? pt.alt : this.altEma * 0.8 + pt.alt * 0.2;
      if (this.altRef == null) this.altRef = this.altEma;
      else if (this.altEma - this.altRef >= 3) {
        this.set({ elevGainM: this.state.elevGainM + (this.altEma - this.altRef) });
        this.altRef = this.altEma;
      } else if (this.altRef - this.altEma >= 3) this.altRef = this.altEma;
    }
    this.lastGood = pt;
    this.pts.push(pt);
    const points = this.pts;
    // rolling pace over last ~30 s
    let currentPaceSec: number | null = null;
    const cut = pt.t - 30000;
    let i = points.length - 1;
    while (i > 0 && points[i - 1].t >= cut) i--;
    if (i < points.length - 1) {
      let dsum = 0;
      for (let k = i + 1; k < points.length; k++) dsum += haversine(points[k - 1], points[k]);
      const tsec = (pt.t - points[i].t) / 1000;
      if (dsum > 15) currentPaceSec = tsec / (dsum / 1000);
    }
    this.set({ points, pointCount: points.length, currentPaceSec });
    this.afterDistanceChange();
  }

  private afterDistanceChange() {
    const s = this.state;
    const p = useProfile.getState();
    // splits
    if (s.distanceM >= this.nextSplitAt) {
      const idx = Math.round(this.nextSplitAt / (p.units === 'imperial' ? 1609.344 : 1000));
      const now = this.elapsedSec() * 1000;
      const splitSec = (now - this.lastSplitMs) / 1000;
      this.lastSplitMs = now;
      this.nextSplitAt += p.units === 'imperial' ? 1609.344 : 1000;
      this.set({ splitsCount: idx });
      if (p.voice.everyMeters <= 1000 || idx % 2 === 0) this.emit({ kind: 'split', index: idx, splitSec });
      Live.updateRun(this.liveProps());
    }
    // journey credit + checkpoints
    const j = useJourney.getState();
    const cur = j.currentId ? j.journeys[j.currentId] : undefined;
    const l = cur && !cur.completedAt ? getLandmark(cur.id) : undefined;
    if (l) {
      // stops at the top: the rest is not carried to another summit
      const credit = Math.min(l.total - this.journeyBase, creditFor({ distanceM: s.distanceM, elevationGainM: s.elevGainM, type: s.type }, l, p.scale));
      this.set({ credit });
      while (this.nextCp >= 0 && this.nextCp < l.checkpoints.length && this.journeyBase + credit >= l.checkpoints[this.nextCp].at) {
        this.emit({ kind: 'checkpoint', landmarkId: l.id, index: this.nextCp });
        this.nextCp++;
        Live.updateRun(this.liveProps());
      }
    }
    // goal
    if (s.mode.kind === 'distance' && s.distanceM >= s.mode.meters && !(s.lastEvent?.kind === 'goal')) {
      if (!this.goalAnnounced) {
        this.goalAnnounced = true;
        this.emit({ kind: 'goal' });
      }
    }
  }
  private goalAnnounced = false;

  private startSimulation(type: ActivityType) {
    const p = useProfile.getState();
    const paceSec = type === 'walk' ? 640 : type === 'hike' ? 720 : type === 'stairs' ? 900 : p.level === 'advanced' ? 300 : p.level === 'intermediate' ? 345 : 390;
    const center = this.state.lastLocation ?? DEMO_CENTER;
    this.simPath = generateLoop(center, 30000, paceSec, Math.floor(Math.random() * 1000));
    this.simCursor = 0;
    this.simTraveled = 0;
    const speed = 1000 / paceSec; // m/s
    this.set({ gps: 'good' });
    this.simTimer = setInterval(() => {
      if (this.state.status !== 'running') return;
      this.simTraveled += speed * (0.9 + Math.random() * 0.2);
      // walk along the path by distance
      while (this.simCursor < this.simPath.length - 1) {
        const a = this.simPath[this.simCursor];
        const b = this.simPath[this.simCursor + 1];
        const seg = haversine(a, b);
        const consumed = this.simPathDist(this.simCursor);
        if (consumed + seg >= this.simTraveled) break;
        this.simCursor++;
      }
      const pt = this.simPath[this.simCursor];
      if (type === 'treadmill') {
        this.set({ distanceM: this.state.distanceM + speed });
        this.afterDistanceChange();
        return;
      }
      this.addPoint({ lat: pt.lat, lng: pt.lng, alt: pt.alt, t: Date.now() - this.state.startedAt });
      this.set({ lastLocation: { lat: pt.lat, lng: pt.lng } });
    }, 1000);
  }
  private simDistCache: number[] = [];
  private simPathDist(i: number) {
    if (this.simDistCache.length !== this.simPath.length) {
      this.simDistCache = [0];
      for (let k = 1; k < this.simPath.length; k++)
        this.simDistCache.push(this.simDistCache[k - 1] + haversine(this.simPath[k - 1], this.simPath[k]));
    }
    return this.simDistCache[i];
  }

  private startPedometer() {
    const stride = this.state.type === 'walk' ? 0.72 : 0.95;
    Pedometer.isAvailableAsync()
      .then((ok) => {
        if (!ok) {
          this.set({ source: 'simulated' });
          this.startSimulation('treadmill');
          return;
        }
        this.pedo = Pedometer.watchStepCount((r) => {
          this.recordSteps(r.steps);
          if (this.state.status !== 'running') {
            this.stepsBase = r.steps - Math.round(this.state.distanceM / stride);
            return;
          }
          const d = (r.steps - this.stepsBase) * stride;
          if (d > this.state.distanceM) {
            this.set({ distanceM: d });
            this.afterDistanceChange();
          }
        });
      })
      .catch(() => {});
  }

  /** Steps and cadence from the phone's motion coprocessor (any activity). */
  private startStepCounter() {
    if (this.state.source === 'simulated') return;
    Pedometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || this.state.status === 'idle' || this.stepWatch) return;
        this.stepWatch = Pedometer.watchStepCount((r) => this.recordSteps(r.steps));
      })
      .catch(() => {});
  }

  /** `total` = steps since the counter started. Keeps a 10 s series and a 20 s cadence window. */
  private recordSteps(total: number, force = false) {
    if (this.state.status === 'idle') return;
    const now = Date.now();
    const ts = now - this.state.startedAt;
    const last = this.stepSeries[this.stepSeries.length - 1];
    if (force || !last || ts - last[0] >= 10_000) this.stepSeries.push([ts, total]);
    this.stepWindow.push([now, total]);
    while (this.stepWindow.length > 2 && now - this.stepWindow[0][0] > 20_000) this.stepWindow.shift();
    const first = this.stepWindow[0];
    const dt = (now - first[0]) / 60_000;
    const cadence = this.state.status === 'running' && dt > 0.1 ? Math.round((total - first[1]) / dt) : null;
    if (total !== this.state.steps || cadence !== this.state.cadence) this.set({ steps: total, cadence: cadence && cadence > 0 ? cadence : null });
  }

  private startBarometer() {
    Barometer.isAvailableAsync()
      .then((ok) => {
        if (!ok) {
          // simulate ~0.22 m/s of vertical (a steady stair pace)
          this.simTimer = setInterval(() => {
            if (this.state.status !== 'running') return;
            this.set({ elevGainM: this.state.elevGainM + 0.22, distanceM: this.state.distanceM + 0.55 });
            this.afterDistanceChange();
          }, 1000);
          return;
        }
        Barometer.setUpdateInterval(1000);
        this.baro = Barometer.addListener((r) => {
          if (this.state.status !== 'running') {
            this.baroRef = null;
            return;
          }
          // iOS gives relativeAltitude; otherwise derive from pressure (hPa)
          const alt =
            isIOS && r.relativeAltitude != null ? r.relativeAltitude : 44330 * (1 - Math.pow(r.pressure / 1013.25, 1 / 5.255));
          if (this.baroRef == null) this.baroRef = alt;
          else if (alt - this.baroRef >= 0.6) {
            const up = alt - this.baroRef;
            this.set({ elevGainM: this.state.elevGainM + up, distanceM: this.state.distanceM + up * 2.2 });
            this.baroRef = alt;
            this.afterDistanceChange();
          } else if (this.baroRef - alt >= 0.6) this.baroRef = alt;
        });
      })
      .catch(() => {});
  }

  /* ------------------------------ ticker ------------------------------ */

  private tick() {
    const s = this.state;
    if (s.status !== 'running') return;
    const elapsed = this.elapsedSec();
    const patch: Partial<TrackerState> = { elapsedMs: elapsed * 1000 };
    // intervals
    if (s.mode.kind === 'intervals' && s.interval) {
      const m = s.mode;
      const cycle = m.runSec + m.walkSec;
      const rep = Math.floor(elapsed / cycle) + 1;
      const within = elapsed % cycle;
      const phase: 'run' | 'walk' = within < m.runSec ? 'run' : 'walk';
      const remainingSec = phase === 'run' ? m.runSec - within : cycle - within;
      if (rep > m.reps) {
        if (!this.goalAnnounced) {
          this.goalAnnounced = true;
          this.emit({ kind: 'goal' });
        }
      } else if (phase !== s.interval.phase || rep !== s.interval.rep) {
        this.emit({ kind: 'interval', phase, rep });
      }
      patch.interval = { phase, rep: Math.min(rep, m.reps), remainingSec };
    }
    if (s.mode.kind === 'time' && elapsed >= s.mode.seconds && !this.goalAnnounced) {
      this.goalAnnounced = true;
      this.emit({ kind: 'goal' });
    }
    // ghost: compare distance at the same elapsed time
    if (this.ghost) {
      const g = this.ghost;
      let ghostDist = 0;
      if (g.route && g.route.length > 2) {
        const tMs = elapsed * 1000;
        let i = 0;
        let acc = 0;
        while (i < g.route.length - 1 && g.route[i + 1].t <= tMs) {
          acc += haversine(g.route[i], g.route[i + 1]);
          i++;
        }
        ghostDist = acc;
      } else ghostDist = Math.min(g.distanceM, (elapsed / g.durationSec) * g.distanceM);
      const delta = s.distanceM - ghostDist;
      patch.ghostDeltaM = delta;
      if (Date.now() - this.lastGhostCall > 120000 && elapsed > 60) {
        this.lastGhostCall = Date.now();
        this.emit({ kind: 'ghost', deltaM: delta });
      }
    }
    this.set(patch);
    if (Math.round(elapsed) % 10 === 0) Live.updateRun(this.liveProps());
  }

  liveProps(): Live.RunLiveProps {
    const s = this.state;
    const p = useProfile.getState();
    const j = useJourney.getState();
    const cur = j.currentId ? j.journeys[j.currentId] : undefined;
    const l = cur ? getLandmark(cur.id) : undefined;
    const progress = l ? Math.min(1, (this.journeyBase + s.credit) / l.total) : 0;
    const next = l && this.nextCp >= 0 && this.nextCp < l.checkpoints.length ? l.checkpoints[this.nextCp] : undefined;
    return {
      title: l ? l.name : t('liveActivity.free'),
      distance: `${dist(s.distanceM, p.units)} ${distUnit(p.units)}`,
      elapsed: formatClock(this.elapsedSec()),
      pace: s.currentPaceSec ? fmtPace(s.currentPaceSec, 1000, p.units) : fmtPace(this.elapsedSec(), s.distanceM, p.units),
      progress,
      next: next
        ? t(l?.kind === 'crossing' ? 'liveActivity.nextCross' : 'liveActivity.nextClimb', { name: next.name, m: meters(Math.max(0, next.at - this.journeyBase - s.credit), p.units) })
        : '',
      status: s.status === 'paused' ? t('liveActivity.paused') : t('liveActivity.running'),
      paused: s.status === 'paused',
      lDistance: t('liveActivity.distance'),
      lTime: t('liveActivity.time'),
      lPace: t('liveActivity.pace'),
      paceUnit: paceUnit(p.units),
      // timer anchor that excludes paused time
      startedAt: Date.now() - this.elapsedSec() * 1000,
    };
  }
}

function formatClock(sec: number) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export const tracker = new Tracker();

export function useTracker<T>(select: (s: TrackerState) => T): T {
  return useSyncExternalStore(tracker.subscribe, () => select(tracker.getSnapshot()));
}

export { spokenNumber };
