/**
 * Season instances and progress. Progress is never stored: it is recomputed
 * from the activities inside the window, so imports and deletions just work.
 * Only completions are stored (game.seasons), as the reward.
 */
import { getLandmark, LANDMARKS } from '@/data/landmarks';
import { SEASON_BY_ID, SEASONS, type Season } from '@/data/seasons';
import { t, tDyn } from '@/i18n';

import { distLabel, type Units } from './format';
import { isVertical } from './journey';
import type { Activity, Landmark } from './types';

export interface SeasonInstance {
  season: Season;
  landmark: Landmark;
  /** `<id>-<year of start>`: one reward per edition */
  key: string;
  start: number;
  end: number;
  status: 'active' | 'upcoming' | 'ended';
}

const DAY = 86400000;

function parse(d: string, year: number, endOfDay: boolean) {
  const parts = d.split('-').map(Number);
  const [y, m, day] = parts.length === 3 ? parts : [year, parts[0], parts[1]];
  return endOfDay ? new Date(y, m - 1, day, 23, 59, 59, 999).getTime() : new Date(y, m - 1, day).getTime();
}

function instanceFor(season: Season, startYear: number, now: number): SeasonInstance | null {
  const landmark = getLandmark(season.landmarkId);
  if (!landmark) return null;
  const once = season.window.from.length > 5;
  const start = parse(season.window.from, startYear, false);
  let end = parse(season.window.to, startYear, true);
  if (!once && end < start) end = parse(season.window.to, startYear + 1, true);
  const status = now < start ? 'upcoming' : now > end ? 'ended' : 'active';
  return { season, landmark, key: `${season.id}-${new Date(start).getFullYear()}`, start, end, status };
}

/** The edition that is running now, else the next one (else the last one, for one-offs). */
export function currentInstance(season: Season, now = Date.now()): SeasonInstance | null {
  if (season.window.from.length > 5) return instanceFor(season, 0, now);
  const y = new Date(now).getFullYear();
  const cands = [y - 1, y, y + 1].map((yy) => instanceFor(season, yy, now)).filter((x): x is SeasonInstance => !!x);
  return cands.find((c) => c.status === 'active') ?? cands.find((c) => c.status === 'upcoming') ?? cands[cands.length - 1] ?? null;
}

export function allInstances(now = Date.now()) {
  return SEASONS.map((s) => currentInstance(s, now))
    .filter((x): x is SeasonInstance => !!x)
    .sort((a, b) => order(a) - order(b) || a.start - b.start);
}

function order(i: SeasonInstance) {
  return i.status === 'active' ? 0 : i.status === 'upcoming' ? 1 : 2;
}

export function activeInstances(now = Date.now()) {
  return allInstances(now).filter((i) => i.status === 'active');
}

export function nextInstance(now = Date.now()) {
  return allInstances(now).find((i) => i.status === 'upcoming');
}

export function seasonForLandmark(landmarkId: string): Season | undefined {
  const l = getLandmark(landmarkId);
  return l?.season ? SEASON_BY_ID[l.season] : undefined;
}

export function seasonInstanceById(id: string, now = Date.now()) {
  const s = SEASON_BY_ID[id];
  return s ? currentInstance(s, now) : null;
}

/** Units per km for this season: the landmark fits in goalKm. */
export function seasonRate(i: SeasonInstance) {
  return isVertical(i.landmark) ? i.landmark.total / i.season.goalKm : 1000;
}

export function seasonCredit(a: Pick<Activity, 'distanceM' | 'elevationGainM'>, i: SeasonInstance) {
  const km = a.distanceM / 1000;
  return isVertical(i.landmark) ? km * seasonRate(i) + Math.max(0, a.elevationGainM) : a.distanceM;
}

export function seasonProgress(i: SeasonInstance, acts: Activity[]) {
  let units = 0;
  let km = 0;
  for (const a of acts) {
    if (a.startedAt < i.start || a.startedAt > i.end) continue;
    units += seasonCredit(a, i);
    km += a.distanceM / 1000;
  }
  const total = i.landmark.total;
  const progress = Math.min(total, units);
  return {
    progress,
    frac: Math.min(1, units / total),
    km,
    remainingKm: Math.max(0, (total - units) / seasonRate(i)),
    reached: i.landmark.checkpoints.map((c, idx) => (c.at <= progress + 1e-6 ? idx : -1)).filter((x) => x >= 0),
    done: units >= total - 1e-6,
  };
}

/** Days / hours left, for countdowns. */
export function timeLeft(to: number, now = Date.now()) {
  const ms = Math.max(0, to - now);
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return { ms, days, hours, minutes };
}

export function seasonTitle(id: string) {
  return tDyn(`seasons.list.${id}.title`);
}
export function seasonBlurb(season: Season, units: Units) {
  return tDyn(`seasons.list.${season.id}.blurb`, { d: distLabel(season.goalKm * 1000, units, 0) });
}
export function seasonBadge(id: string) {
  return tDyn(`seasons.list.${id}.badge`);
}

/** Season landmarks are excluded from the catalog but still exist for scenes/postcards. */
export function seasonLandmarks() {
  return LANDMARKS.filter((l) => !!l.season);
}

/** "18 dias" / "5 h" / "12 min" */
export function countdownLabel(to: number, now = Date.now()) {
  const { days, hours, minutes } = timeLeft(to, now);
  if (days >= 1) return t('common.days', { count: days });
  if (hours >= 1) return t('seasons.hoursLeft', { h: hours });
  return t('seasons.minutesLeft', { m: Math.max(1, minutes) });
}
