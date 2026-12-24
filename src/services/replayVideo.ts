/**
 * 3D replay → MP4, rendered offline by the local ReplayVideo module
 * (modules/replay-video, iOS). No screen recording, no permission prompt:
 * the camera path is computed here, frame by frame, and the native side draws
 * map snapshots on a tilted ground plane with the stats burned in.
 *
 * Jobs live in store/replayVideos, so a render keeps going (and its progress
 * stays visible) while the user moves around the app.
 */
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { TYPE_LABEL } from '@/components/activity/meta';
import { getLandmark } from '@/data/landmarks';
import { noteShare } from '@/domain/engine';
import { distLabel, duration, meters as metersLabel, pace, paceUnit, shortDate, type Units } from '@/domain/format';
import { buildTrack, headingAt, lerpAngle, metersAtTime, positionAt, turnTowards, type ReplayTrack } from '@/domain/replay';
import type { Activity } from '@/domain/types';
import { t } from '@/i18n';
import { APP_ICONS, currentAppIcon } from '@/services/appIcon';
import { getActivity } from '@/store/activities';
import { hasPro, usePro } from '@/store/pro';
import { useProfile } from '@/store/profile';
import { useReplayVideos } from '@/store/replayVideos';
import { toast } from '@/store/ui';
import { dark } from '@/theme';

export type VideoLook = 'satellite' | 'map';

interface ReplayVideoNative {
  isAvailable(): boolean;
  renderAsync(spec: Record<string, unknown>): Promise<string>;
  cancelAsync(id: string): Promise<void>;
  addListener(event: 'onProgress', listener: (e: { id: string; progress: number }) => void): EventSubscription;
}

// Missing in Expo Go, on Android and on web: callers fall back to the image card.
const native = requireOptionalNativeModule<ReplayVideoNative>('ReplayVideo');

export const replayVideoAvailable = (() => {
  try {
    return !!native?.isAvailable();
  } catch {
    return false;
  }
})();

const FPS = 30;
const W = 1080;
const H = 1920;
const PHOTO_S = 2.4;
const MAX_PHOTOS = 12;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** zoom feels even when the span changes geometrically */
const lerpLog = (a: number, b: number, k: number) => Math.exp(lerp(Math.log(a), Math.log(b), k));

/** The big line on the video: the title the user typed, or what it earned. */
export function videoHeadline(a: Activity, units: Units) {
  const l = getLandmark(a.landmarkId);
  const auto = l && a.credit > 0 ? t('activityScreen.creditOn', { m: metersLabel(a.credit, units), name: l.name }) : distLabel(a.distanceM, units);
  return { headline: a.videoTitle?.trim() || auto, auto };
}

/** Everything that changes the picture; a ready video with another key is stale. */
export function videoKey(a: Activity, look: VideoLook, units: Units) {
  return [look, units, videoHeadline(a, units).headline, a.route?.length ?? 0, a.photos?.length ?? 0, currentAppIcon(), a.distanceM, a.durationSec].join('|');
}

export function canMakeVideo(a: Activity | undefined): a is Activity {
  return !!a && (a.route?.length ?? 0) >= 2;
}

interface Frame {
  lat: number;
  lng: number;
  heading: number;
  span: number;
  tilt: number;
  m: number;
  photo: number;
  photoK: number;
  outro: number;
}

/**
 * Overview → swoop to the start → chase camera with photo stops → pull back →
 * hold on the whole route → end card. The ground stays gently tilted the whole
 * time and the tilt breathes a little, so the picture reads as 3D.
 */
function timeline(track: ReplayTrack, stops: number[]): { frames: Frame[]; followSpan: number; overviewSpan: number } {
  const frames: Frame[] = [];
  const ov = track.extent * 1.45;
  const follow = clamp(track.extent * 0.45, 320, 1400);
  const c = { lat: track.center.latitude, lng: track.center.longitude };
  const start = positionAt(track, 0);
  const n = (sec: number) => Math.max(1, Math.round(sec * FPS));
  let time = 0;
  const push = (f: Omit<Frame, 'photo' | 'photoK' | 'outro'> & Partial<Frame>) => {
    frames.push({ photo: -1, photoK: 0, outro: 0, ...f });
    time += 1 / FPS;
  };
  /** slow breathing of the pitch, in degrees */
  const breathe = (amp: number) => amp * Math.sin((2 * Math.PI * time) / 7);

  // 1. overview, slowly turning into place
  const introN = n(1.1);
  for (let i = 0; i < introN; i++) {
    const k = easeInOut(i / introN);
    push({ ...c, heading: track.mainHeading - 12 * (1 - k), span: ov * lerp(1.1, 1, k), tilt: lerp(30, 36, k), m: 0 });
  }

  // 2. swoop down to the start
  const h0 = headingAt(track, 0);
  const swoopN = n(1.6);
  for (let i = 0; i < swoopN; i++) {
    const k = easeInOut((i + 1) / swoopN);
    push({
      lat: lerp(c.lat, start.lat, k),
      lng: lerp(c.lng, start.lng, k),
      heading: lerpAngle(track.mainHeading, h0, k),
      span: lerpLog(ov, follow, k),
      tilt: lerp(36, 44, k),
      m: 0,
    });
  }

  // 3. chase the runner (same pacing curve as the live replay)
  const D = clamp(track.total * 1.6, 8000, 15000) / 1000;
  const followN = n(D);
  let hd = h0;
  let si = 0;
  let last = { ...start, heading: h0, m: 0 };
  for (let i = 1; i <= followN; i++) {
    const k = i / followN;
    const e = k < 0.12 ? (k * k) / 0.2112 : k > 0.88 ? 1 - ((1 - k) * (1 - k)) / 0.2112 : (k - 0.06) / 0.88;
    const m = e * track.total;
    hd = turnTowards(hd, headingAt(track, m), 1 / FPS);
    const pos = positionAt(track, m);
    const sway = 2.5 * Math.sin((2 * Math.PI * time) / 9);
    push({ lat: pos.lat, lng: pos.lng, heading: hd + sway, span: follow, tilt: 44 + breathe(3), m });
    last = { lat: pos.lat, lng: pos.lng, idx: pos.idx, f: pos.f, heading: hd + sway, m };
    // a photo: hold here while it pops
    while (si < stops.length && m >= stops[si] && k < 1) {
      const holdN = n(PHOTO_S);
      const edge = n(0.3);
      for (let j = 0; j < holdN; j++) {
        const pk = Math.min(1, (j + 1) / edge, (holdN - j) / edge);
        push({ lat: pos.lat, lng: pos.lng, heading: hd + 2.5 * Math.sin((2 * Math.PI * time) / 9), span: follow, tilt: 44 + breathe(3), m, photo: si, photoK: pk });
      }
      si++;
    }
  }

  // 4. pull back to the whole route
  const backN = n(2);
  const tiltEnd = frames[frames.length - 1]?.tilt ?? 44;
  for (let i = 0; i < backN; i++) {
    const k = easeInOut((i + 1) / backN);
    push({
      lat: lerp(last.lat, c.lat, k),
      lng: lerp(last.lng, c.lng, k),
      heading: lerpAngle(last.heading, track.mainHeading, k),
      span: lerpLog(follow, ov, k),
      tilt: lerp(tiltEnd, 36, k),
      m: track.total,
    });
  }

  // 5. hold on the finished route, drifting a touch; 6. end card
  const holdN = n(1.5);
  const outroN = n(1.3);
  for (let i = 0; i < holdN + outroN; i++) {
    const k = i / (holdN + outroN);
    const o = i < holdN ? 0 : Math.min(1, (i - holdN + 1) / n(0.4));
    push({ ...c, heading: track.mainHeading + 6 * k, span: ov * lerp(1, 0.94, k), tilt: 36 + 2 * k, m: track.total, outro: o });
  }

  return { frames, followSpan: follow, overviewSpan: ov };
}

async function iconUri(): Promise<string> {
  try {
    const icon = APP_ICONS.find((i) => i.id === currentAppIcon()) ?? APP_ICONS[0];
    const asset = Asset.fromModule(icon.preview);
    await asset.downloadAsync();
    return asset.localUri ?? asset.uri;
  } catch {
    return '';
  }
}

async function buildSpec(a: Activity, look: VideoLook, units: Units, output: string) {
  const track = buildTrack(a.route ?? []);
  const photos = [...(a.photos ?? [])].sort((x, y) => x.t - y.t).slice(0, MAX_PHOTOS);
  const stops = photos.map((ph) => Math.min(track.total * 0.995, Math.max(1, metersAtTime(track, ph.t))));
  const { frames, followSpan, overviewSpan } = timeline(track, stops);

  // stats tick along the real timeline, scaled to the distance drawn
  const stats: string[] = [];
  let i = 0;
  for (const f of frames) {
    const final = f.m >= track.total;
    while (i < track.cum.length - 1 && track.cum[i + 1] <= f.m) i++;
    const ratio = track.total ? f.m / track.total : 0;
    const mNow = final ? a.distanceM : ratio * a.distanceM;
    const tNow = final ? a.durationSec : (track.points[i]?.t ?? 0) / 1000;
    stats.push(distLabel(mNow, units, 2), duration(tNow), pace(tNow, mNow, units));
  }

  const route: number[] = [];
  for (const p of track.points) route.push(p.lat, p.lng);
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

  return {
    id: a.id,
    look,
    width: W,
    height: H,
    fps: FPS,
    output,
    route,
    cum: track.cum,
    stops,
    center: [track.center.latitude, track.center.longitude],
    followSpan,
    overviewSpan,
    lat: frames.map((f) => f.lat),
    lng: frames.map((f) => f.lng),
    heading: frames.map((f) => r4(f.heading)),
    span: frames.map((f) => r4(f.span)),
    tilt: frames.map((f) => r4(f.tilt)),
    meters: frames.map((f) => r4(f.m)),
    photo: frames.map((f) => f.photo),
    photoK: frames.map((f) => r4(f.photoK)),
    outro: frames.map((f) => r4(f.outro)),
    stats,
    labels: [t('stat.distance'), t('stat.time'), t('stat.pace', { unit: paceUnit(units) })],
    kicker: `${TYPE_LABEL[a.type].toUpperCase()} · ${shortDate(a.startedAt).toUpperCase()}`,
    headline: videoHeadline(a, units).headline,
    brand: 'cume',
    iconUri: await iconUri(),
    photos: photos.map((p) => p.uri),
    accent: dark.accent,
  };
}

/** Screens showing this activity's replay: they open the video themselves. */
const watching = new Set<string>();
export function watchReplayVideo(id: string) {
  watching.add(id);
  return () => {
    watching.delete(id);
  };
}

let listening = false;
function listen() {
  if (listening || !native) return;
  listening = true;
  native.addListener('onProgress', ({ id, progress }) => {
    const job = useReplayVideos.getState().jobs[id];
    if (job?.status === 'rendering') useReplayVideos.getState().patch(id, { progress });
  });
}

function removeFile(uri?: string) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

/** The ready video for this activity, if it still matches and still exists. */
export function readyVideo(a: Activity | undefined, look?: VideoLook): string | undefined {
  if (!a) return undefined;
  const job = useReplayVideos.getState().jobs[a.id];
  if (job?.status !== 'ready' || !job.uri) return undefined;
  const units = useProfile.getState().units;
  if (job.key !== videoKey(a, look ?? job.look, units)) return undefined;
  try {
    if (!new File(job.uri).exists) return undefined;
  } catch {
    return undefined;
  }
  return job.uri;
}

/**
 * Starts rendering in the background (no-op if the same video is already being
 * made or is ready). Progress and the result land in store/replayVideos.
 */
export async function startReplayVideo(id: string, look: VideoLook = 'satellite') {
  const a = getActivity(id);
  if (!native || !canMakeVideo(a)) return;
  listen();
  const units = useProfile.getState().units;
  const key = videoKey(a, look, units);
  const store = useReplayVideos.getState();
  const prev = store.jobs[id];
  if (prev?.key === key && (prev.status === 'rendering' || readyVideo(a, look))) return;
  if (prev?.status === 'rendering') await native.cancelAsync(id).catch(() => {});
  if (prev?.uri) removeFile(prev.uri);

  store.set(id, { status: 'rendering', progress: 0, key, look });
  try {
    const output = new File(Paths.document, `replay-${id}-${Date.now()}.mp4`).uri;
    const spec = await buildSpec(a, look, units, output);
    const uri = await native.renderAsync(spec);
    // superseded (title changed, cancelled…) while rendering
    if (useReplayVideos.getState().jobs[id]?.key !== key) {
      removeFile(uri);
      return;
    }
    useReplayVideos.getState().set(id, { status: 'ready', progress: 1, uri, key, look });
    // the video on the house is spent only once it really exists
    if (!hasPro() && !usePro.getState().freeVideoId) usePro.getState().set({ freeVideoId: id });
    if (!watching.has(id)) {
      toast({ icon: 'replay', title: t('replay.ready'), message: t('replay.readyMsg'), href: `/replay/${id}?video=1&look=${look}` });
    }
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (useReplayVideos.getState().jobs[id]?.key !== key) return;
    if (code === 'E_CANCELLED') {
      useReplayVideos.getState().drop(id);
      return;
    }
    useReplayVideos.getState().patch(id, { status: 'failed' });
    toast({ icon: 'info', tone: 'neutral', title: t('replay.videoFailed') });
  }
}

export function cancelReplayVideo(id: string) {
  useReplayVideos.getState().drop(id);
  native?.cancelAsync(id).catch(() => {});
}

export async function shareReplayVideo(uri: string) {
  try {
    await Sharing.shareAsync(uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: t('replay.shareTitle') });
    const unlocked = noteShare();
    if (unlocked.length) toast({ icon: 'trophy', title: t('replay.unlocked'), message: t('replay.unlockedMsg') });
  } catch {
    toast({ icon: 'info', tone: 'neutral', title: t('replay.shareFailed') });
  }
}
