import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { XMLParser } from 'fast-xml-parser';

import type { NewActivity } from '@/domain/engine';
import { computeSplits, cumulativeDistances, elevationGain, estimateCalories } from '@/domain/geo';
import type { ActivityType, RoutePoint } from '@/domain/types';

import { titleFor } from './health';
import { t } from '@/i18n';

const arr = <T,>(x: T | T[] | undefined | null): T[] => (x == null ? [] : Array.isArray(x) ? x : [x]);

function typeFromText(t?: string): ActivityType {
  const s = (t ?? '').toLowerCase();
  if (s.includes('walk') || s.includes('caminh')) return 'walk';
  if (s.includes('hik') || s.includes('trilh')) return 'hike';
  if (s.includes('treadmill') || s.includes('esteira')) return 'treadmill';
  if (s.includes('stair') || s.includes('escad')) return 'stairs';
  return 'run';
}

function finalize(
  points: RoutePoint[],
  startedAt: number,
  type: ActivityType,
  source: 'gpx' | 'tcx',
  name?: string,
  fallback?: { durationSec?: number; distanceM?: number },
): NewActivity | null {
  const route = points.length > 1 ? points : undefined;
  const cum = route ? cumulativeDistances(route) : [0];
  const distanceM = route ? cum[cum.length - 1] : fallback?.distanceM ?? 0;
  const durationSec = route && route[route.length - 1].t > 0 ? route[route.length - 1].t / 1000 : fallback?.durationSec ?? 0;
  if (distanceM < 50 && !durationSec) return null;
  const alts = (route ?? []).map((p) => p.alt).filter((a): a is number => a != null);
  return {
    type,
    source,
    title: name?.trim() || titleFor(type, startedAt),
    startedAt,
    durationSec,
    distanceM,
    elevationGainM: alts.length > 3 ? elevationGain(alts) : 0,
    route,
    splits: route ? computeSplits(route) : undefined,
    calories: estimateCalories(type, durationSec, distanceM),
    externalId: `${source}-${startedAt}-${Math.round(distanceM)}`,
  };
}

export function parseGPX(xml: string): NewActivity[] {
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', parseAttributeValue: true });
  const doc = p.parse(xml);
  const gpx = doc.gpx;
  if (!gpx) throw new Error(t('services.badGpx'));
  const out: NewActivity[] = [];
  for (const trk of arr(gpx.trk)) {
    const raw = arr(trk.trkseg).flatMap((seg: { trkpt?: unknown }) => arr(seg.trkpt as Record<string, unknown>[]));
    if (!raw.length) continue;
    const times = raw.map((pt) => (pt.time ? new Date(String(pt.time)).getTime() : NaN));
    const t0 = times.find((t) => !isNaN(t)) ?? Date.now();
    const pts: RoutePoint[] = raw.map((pt, i) => ({
      lat: Number(pt['@_lat']),
      lng: Number(pt['@_lon']),
      alt: pt.ele != null ? Number(pt.ele) : undefined,
      t: isNaN(times[i]) ? 0 : times[i] - t0,
    }));
    const a = finalize(pts, t0, typeFromText(String(trk.type ?? trk.name ?? '')), 'gpx', trk.name ? String(trk.name) : undefined);
    if (a) out.push(a);
  }
  return out;
}

export function parseTCX(xml: string): NewActivity[] {
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
  const doc = p.parse(xml);
  const acts = arr(doc?.TrainingCenterDatabase?.Activities?.Activity);
  if (!acts.length) throw new Error(t('services.badTcx'));
  const out: NewActivity[] = [];
  for (const act of acts) {
    const laps = arr(act.Lap);
    const tps = laps.flatMap((l: { Track?: unknown }) =>
      arr(l.Track as unknown).flatMap((tr) => arr((tr as { Trackpoint?: unknown }).Trackpoint as Record<string, any>[])),
    );
    const t0 = tps.length && tps[0].Time ? new Date(tps[0].Time).getTime() : new Date(act.Id ?? Date.now()).getTime();
    const pts: RoutePoint[] = tps
      .filter((tp) => tp.Position)
      .map((tp) => ({
        lat: Number(tp.Position.LatitudeDegrees),
        lng: Number(tp.Position.LongitudeDegrees),
        alt: tp.AltitudeMeters != null ? Number(tp.AltitudeMeters) : undefined,
        t: tp.Time ? new Date(tp.Time).getTime() - t0 : 0,
      }));
    const durationSec = laps.reduce((s: number, l: { TotalTimeSeconds?: number }) => s + Number(l.TotalTimeSeconds ?? 0), 0);
    const distanceM = laps.reduce((s: number, l: { DistanceMeters?: number }) => s + Number(l.DistanceMeters ?? 0), 0);
    const a = finalize(pts, t0, typeFromText(act['@_Sport']), 'tcx', undefined, { durationSec, distanceM });
    if (a) {
      // prefer device totals when present (treadmills, smoothed watches)
      if (distanceM > 0) a.distanceM = distanceM;
      if (durationSec > 0) a.durationSec = durationSec;
      out.push(a);
    }
  }
  return out;
}

/** Let the user pick GPX/TCX files (Strava, Garmin, Nike, Coros, Polar exports…). */
export async function pickAndParseFiles(): Promise<{ activities: NewActivity[]; errors: string[]; files: number }> {
  const res = await DocumentPicker.getDocumentAsync({
    multiple: true,
    copyToCacheDirectory: true,
    type: ['application/gpx+xml', 'application/vnd.garmin.tcx+xml', 'application/xml', 'text/xml', 'application/octet-stream', '*/*'],
  });
  if (res.canceled) return { activities: [], errors: [], files: 0 };
  const activities: NewActivity[] = [];
  const errors: string[] = [];
  for (const asset of res.assets) {
    try {
      const text = await new File(asset.uri).text();
      const lower = asset.name.toLowerCase();
      if (lower.endsWith('.tcx') || text.includes('TrainingCenterDatabase')) activities.push(...parseTCX(text));
      else if (lower.endsWith('.gpx') || text.includes('<gpx')) activities.push(...parseGPX(text));
      else errors.push(t('services.badFormat', { file: asset.name }));
    } catch (e) {
      errors.push(`${asset.name}: ${(e as Error).message}`);
    }
  }
  return { activities, errors, files: res.assets.length };
}
