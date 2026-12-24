import { LANDMARK_BY_ID } from '@/data/landmarks';
import type { IconName } from '@/components/ui/Icon';
import type { QuestItem } from '@/store/game';
import { SCALE_M_PER_KM, type Profile, type Scale } from '@/store/profile';

import { bestEffort } from './geo';
import { t, tDyn } from '@/i18n';

import { dayKey, distLabel, meters as metersLabel, type Units } from './format';
import type { Activity } from './types';

/* ------------------------------ Ranks ------------------------------ */

export const RANKS = [
  { min: 0, id: 'wanderer' },
  { min: 200, id: 'explorer' },
  { min: 1000, id: 'hiker' },
  { min: 3000, id: 'mountaineer' },
  { min: 8849, id: 'everest' },
  { min: 20000, id: 'alpinist' },
  { min: 50000, id: 'sherpa' },
  { min: 100000, id: 'legend' },
] as const;

export const rankTitle = (id: (typeof RANKS)[number]['id']) => t(`ranks.${id}`);

export function rankFor(altitude: number) {
  let i = 0;
  for (let k = 0; k < RANKS.length; k++) if (altitude >= RANKS[k].min) i = k;
  const cur = RANKS[i];
  const next = RANKS[i + 1];
  const progress = next ? (altitude - cur.min) / (next.min - cur.min) : 1;
  return { level: i + 1, title: rankTitle(cur.id), next, progress, current: cur };
}

/** “Altitude acumulada”: every km at your scale plus real elevation gain. */
export function lifetimeAltitude(acts: Activity[], scale: Scale) {
  const per = SCALE_M_PER_KM[scale];
  let t = 0;
  for (const a of acts) t += (a.distanceM / 1000) * per + Math.max(0, a.elevationGainM);
  return t;
}

/* --------------------------- Achievements --------------------------- */

export interface AchCtx {
  activities: Activity[];
  last?: Activity;
  streak: number;
  conquered: string[];
  reachedCheckpoints: number;
  postcards: number;
  counters: { shares: number; imports: number; ghostWins: number; questDays: number };
  altitude: number;
  oxygenUsed: number;
  seasonsDone: number;
}

export interface Achievement {
  id: string;
  title: string;
  desc: string;
  icon: IconName;
  check: (c: AchCtx) => boolean;
}

const maxDist = (c: AchCtx) => c.activities.reduce((m, a) => Math.max(m, a.distanceM), 0);
const totalDist = (c: AchCtx) => c.activities.reduce((m, a) => m + a.distanceM, 0);

const DEFS: Omit<Achievement, 'title' | 'desc'>[] = [
  { id: 'first_step', icon: 'walk', check: (c) => c.activities.length > 0 },
  { id: 'first_checkpoint', icon: 'flag', check: (c) => c.reachedCheckpoints > 0 },
  { id: 'first_summit', icon: 'mountain', check: (c) => c.conquered.length >= 1 },
  { id: 'summits_3', icon: 'trophy', check: (c) => c.conquered.length >= 3 },
  { id: 'summits_10', icon: 'globe', check: (c) => c.conquered.length >= 10 },
  {
    id: 'brasil_3',
    icon: 'star',
    check: (c) => c.conquered.filter((id) => LANDMARK_BY_ID[id]?.region === 'brasil').length >= 3,
  },
  { id: 'd5k', icon: 'medal', check: (c) => maxDist(c) >= 5000 },
  { id: 'd10k', icon: 'medal', check: (c) => maxDist(c) >= 10000 },
  { id: 'half', icon: 'medal', check: (c) => maxDist(c) >= 21097 },
  { id: 'full', icon: 'trophy', check: (c) => maxDist(c) >= 42195 },
  { id: 'streak_3', icon: 'flame', check: (c) => c.streak >= 3 },
  { id: 'streak_7', icon: 'flame', check: (c) => c.streak >= 7 },
  { id: 'streak_30', icon: 'flame', check: (c) => c.streak >= 30 },
  { id: 'streak_100', icon: 'flame', check: (c) => c.streak >= 100 },
  {
    id: 'early',
    icon: 'sunrise',
    check: (c) => !!c.last && new Date(c.last.startedAt).getHours() < 7,
  },
  {
    id: 'night',
    icon: 'moon',
    check: (c) => !!c.last && new Date(c.last.startedAt).getHours() >= 21,
  },
  {
    id: 'climb_100',
    icon: 'arrowsUpDown',
    check: (c) => c.activities.some((a) => a.elevationGainM >= 100),
  },
  {
    id: 'stairs_50',
    icon: 'stairs',
    check: (c) => c.activities.some((a) => a.type === 'stairs' && a.elevationGainM >= 50),
  },
  { id: 'everest_total', icon: 'mountain', check: (c) => c.altitude >= 8849 },
  { id: 'total_100', icon: 'route', check: (c) => totalDist(c) >= 100000 },
  { id: 'total_500', icon: 'route', check: (c) => totalDist(c) >= 500000 },
  { id: 'total_1000', icon: 'route', check: (c) => totalDist(c) >= 1000000 },
  { id: 'postcards_10', icon: 'postcard', check: (c) => c.postcards >= 10 },
  { id: 'importer', icon: 'fileImport', check: (c) => c.counters.imports > 0 },
  { id: 'sharer', icon: 'share', check: (c) => c.counters.shares > 0 },
  { id: 'ghost', icon: 'people', check: (c) => c.counters.ghostWins > 0 },
  { id: 'oxygen', icon: 'oxygen', check: (c) => c.oxygenUsed > 0 },
  { id: 'quests_all', icon: 'checkCircle', check: (c) => c.counters.questDays > 0 },
  { id: 'season_1', icon: 'hourglass', check: (c) => c.seasonsDone >= 1 },
  { id: 'season_4', icon: 'crown', check: (c) => c.seasonsDone >= 4 },
];

/** Titles and descriptions come from the active language (achievements.<id>). */
export const ACHIEVEMENTS: Achievement[] = DEFS.map((d) => ({
  ...d,
  get title() {
    return tDyn(`achievements.${d.id}.title`);
  },
  get desc() {
    return tDyn(`achievements.${d.id}.desc`);
  },
}));



export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

/* ------------------------------ Quests ------------------------------ */

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Three daily missions, deterministic per day and tuned to the user's goal. */
export function generateQuests(day: string, p: Pick<Profile, 'dailyGoal' | 'scale' | 'activity'>): QuestItem[] {
  const rnd = seeded(hash(day));
  const goalM = p.dailyGoal.kind === 'distance' ? p.dailyGoal.value : p.dailyGoal.value * 150;
  const per = SCALE_M_PER_KM[p.scale];
  const round = (v: number, step: number) => Math.max(step, Math.round(v / step) * step);
  const distTarget = round(goalM * (1 + rnd() * 0.6), 500);
  const climbTarget = round((goalM / 1000) * per * (0.8 + rnd() * 0.5), 5);
  const minutes = round((p.dailyGoal.kind === 'time' ? p.dailyGoal.value : goalM / 150) * (0.8 + rnd() * 0.5), 5);

  const pool: QuestItem[] = [
    { id: 'distance', kind: 'distance', target: distTarget, progress: 0, done: false },
    { id: 'climb', kind: 'climb', target: climbTarget, progress: 0, done: false },
    { id: 'time', kind: 'time', target: minutes * 60, progress: 0, done: false },
    { id: 'early', kind: 'early', target: 1, progress: 0, done: false },
    { id: 'walk', kind: 'walk', target: 15 * 60, progress: 0, done: false },
    { id: 'share', kind: 'share', target: 1, progress: 0, done: false },
  ];
  // Always one movement quest + two varied
  const first = rnd() > 0.5 ? pool[0] : pool[1];
  const rest = pool.filter((q) => q.id !== first.id && !(q.id === 'walk' && p.activity === 'walk'));
  const picks = [first];
  while (picks.length < 3) {
    const q = rest[Math.floor(rnd() * rest.length)];
    if (!picks.includes(q)) picks.push(q);
  }
  return picks;
}

/** Quest title in the current language and units. */
export function questTitle(q: Pick<QuestItem, 'kind' | 'target'>, units: Units = 'metric'): string {
  switch (q.kind) {
    case 'distance':
      return t('quests.distance', { d: distLabel(q.target, units, 1) });
    case 'climb':
      return t('quests.climb', { h: metersLabel(q.target, units) });
    case 'time':
      return t('quests.time', { min: Math.round(q.target / 60) });
    case 'early':
      return t('quests.early');
    case 'walk':
      return t('quests.walk', { min: Math.round(q.target / 60) });
    case 'share':
      return t('quests.share');
    case 'pace':
      return t('quests.pace');
  }
}

export function evaluateQuests(
  items: QuestItem[],
  today: Activity[],
  extra: { shares: number; scale: Scale },
): QuestItem[] {
  return items.map((q) => {
    let progress = 0;
    switch (q.kind) {
      case 'distance':
        progress = today.reduce((s, a) => s + a.distanceM, 0);
        break;
      case 'climb':
        // everything climbed today, even what went past the top of a summit
        progress = lifetimeAltitude(today, extra.scale);
        break;
      case 'time':
        progress = today.reduce((s, a) => s + a.durationSec, 0);
        break;
      case 'early':
        progress = today.some((a) => new Date(a.startedAt).getHours() < 9) ? 1 : 0;
        break;
      case 'walk':
        progress = today.filter((a) => a.type === 'walk' || a.type === 'hike').reduce((s, a) => s + a.durationSec, 0);
        break;
      case 'share':
        progress = extra.shares > 0 ? 1 : 0;
        break;
      case 'pace':
        progress = 0;
        break;
    }
    return { ...q, progress: Math.min(q.target, progress), done: q.done || progress >= q.target };
  });
}

/* --------------------------- Personal records --------------------------- */

export const PR_TARGETS = [
  { key: '1k', label: '1 km', meters: 1000 },
  { key: '5k', label: '5 km', meters: 5000 },
  { key: '10k', label: '10 km', meters: 10000 },
  { key: '21k', label: 'half', meters: 21097 },
  { key: '42k', label: 'full', meters: 42195 },
] as const;

/** "5 km" stays universal; the long ones are words. */
export function prLabel(key: string, fallback: string) {
  return key === '21k' ? t('records.half') : key === '42k' ? t('records.full') : fallback;
}

export interface PR {
  key: string;
  label: string;
  meters: number;
  timeSec: number | null;
  activityId?: string;
  date?: number;
}

/** Best efforts; uses the GPS route when available, else whole-activity pace as an estimate. */
export function personalRecords(acts: Activity[]): PR[] {
  return PR_TARGETS.map((tg) => {
    let best: PR = { ...tg, label: prLabel(tg.key, tg.label), timeSec: null };
    for (const a of acts) {
      if (a.type === 'stairs' || a.distanceM < tg.meters) continue;
      let sec: number | null = null;
      if (a.route && a.route.length > 10) sec = bestEffort(a.route, tg.meters);
      if (sec == null) sec = (a.durationSec * tg.meters) / a.distanceM;
      if (sec && (best.timeSec == null || sec < best.timeSec)) best = { ...best, timeSec: sec, activityId: a.id, date: a.startedAt };
    }
    return best;
  });
}

export function todayActivities(acts: Activity[]) {
  const k = dayKey();
  return acts.filter((a) => dayKey(a.startedAt) === k);
}
