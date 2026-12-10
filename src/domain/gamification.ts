import { LANDMARK_BY_ID } from '@/data/landmarks';
import type { IconName } from '@/components/ui/Icon';
import type { QuestItem } from '@/store/game';
import { SCALE_M_PER_KM, type Profile, type Scale } from '@/store/profile';

import { bestEffort } from './geo';
import { dayKey, num } from './format';
import type { Activity } from './types';

/* ------------------------------ Ranks ------------------------------ */

export const RANKS = [
  { min: 0, title: 'Andarilho' },
  { min: 200, title: 'Explorador' },
  { min: 1000, title: 'Trilheiro' },
  { min: 3000, title: 'Montanhista' },
  { min: 8849, title: 'Everest Pessoal' },
  { min: 20000, title: 'Alpinista' },
  { min: 50000, title: 'Sherpa' },
  { min: 100000, title: 'Lenda das Alturas' },
] as const;

export function rankFor(altitude: number) {
  let i = 0;
  for (let k = 0; k < RANKS.length; k++) if (altitude >= RANKS[k].min) i = k;
  const cur = RANKS[i];
  const next = RANKS[i + 1];
  const progress = next ? (altitude - cur.min) / (next.min - cur.min) : 1;
  return { level: i + 1, title: cur.title, next, progress, current: cur };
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

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_step', title: 'Primeiro passo', desc: 'Registre sua primeira atividade.', icon: 'walk', check: (c) => c.activities.length > 0 },
  { id: 'first_checkpoint', title: 'Primeiro marco', desc: 'Alcance um checkpoint em uma jornada.', icon: 'flag', check: (c) => c.reachedCheckpoints > 0 },
  { id: 'first_summit', title: 'Primeiro cume', desc: 'Conquiste seu primeiro marco.', icon: 'mountain', check: (c) => c.conquered.length >= 1 },
  { id: 'summits_3', title: 'Colecionador de cumes', desc: 'Conquiste 3 marcos.', icon: 'trophy', check: (c) => c.conquered.length >= 3 },
  { id: 'summits_10', title: 'Lenda do mapa', desc: 'Conquiste 10 marcos.', icon: 'globe', check: (c) => c.conquered.length >= 10 },
  {
    id: 'brasil_3',
    title: 'Orgulho nacional',
    desc: 'Conquiste 3 marcos brasileiros.',
    icon: 'star',
    check: (c) => c.conquered.filter((id) => LANDMARK_BY_ID[id]?.region === 'brasil').length >= 3,
  },
  { id: 'd5k', title: '5K', desc: 'Complete 5 km em uma atividade.', icon: 'medal', check: (c) => maxDist(c) >= 5000 },
  { id: 'd10k', title: '10K', desc: 'Complete 10 km em uma atividade.', icon: 'medal', check: (c) => maxDist(c) >= 10000 },
  { id: 'half', title: 'Meia maratona', desc: 'Complete 21,1 km em uma atividade.', icon: 'medal', check: (c) => maxDist(c) >= 21097 },
  { id: 'full', title: 'Maratonista', desc: 'Complete 42,2 km em uma atividade.', icon: 'trophy', check: (c) => maxDist(c) >= 42195 },
  { id: 'streak_3', title: 'Pegando o ritmo', desc: 'Sequência de 3 dias.', icon: 'flame', check: (c) => c.streak >= 3 },
  { id: 'streak_7', title: 'Semana perfeita', desc: 'Sequência de 7 dias.', icon: 'flame', check: (c) => c.streak >= 7 },
  { id: 'streak_30', title: 'Hábito de aço', desc: 'Sequência de 30 dias.', icon: 'flame', check: (c) => c.streak >= 30 },
  { id: 'streak_100', title: 'Imparável', desc: 'Sequência de 100 dias.', icon: 'flame', check: (c) => c.streak >= 100 },
  {
    id: 'early',
    title: 'Madrugador',
    desc: 'Comece uma atividade antes das 7h.',
    icon: 'sunrise',
    check: (c) => !!c.last && new Date(c.last.startedAt).getHours() < 7,
  },
  {
    id: 'night',
    title: 'Coruja',
    desc: 'Comece uma atividade depois das 21h.',
    icon: 'moon',
    check: (c) => !!c.last && new Date(c.last.startedAt).getHours() >= 21,
  },
  {
    id: 'climb_100',
    title: 'Pernas de cabra',
    desc: 'Ganhe 100 m de elevação real em uma atividade.',
    icon: 'arrowsUpDown',
    check: (c) => c.activities.some((a) => a.elevationGainM >= 100),
  },
  {
    id: 'stairs_50',
    title: 'Escadaria',
    desc: 'Suba 50 m em uma atividade de escada.',
    icon: 'stairs',
    check: (c) => c.activities.some((a) => a.type === 'stairs' && a.elevationGainM >= 50),
  },
  { id: 'everest_total', title: 'Everest pessoal', desc: 'Acumule 8.849 m de altitude.', icon: 'mountain', check: (c) => c.altitude >= 8849 },
  { id: 'total_100', title: '100 km', desc: 'Percorra 100 km no total.', icon: 'route', check: (c) => totalDist(c) >= 100000 },
  { id: 'total_500', title: '500 km', desc: 'Percorra 500 km no total.', icon: 'route', check: (c) => totalDist(c) >= 500000 },
  { id: 'total_1000', title: '1.000 km', desc: 'Percorra 1.000 km no total.', icon: 'route', check: (c) => totalDist(c) >= 1000000 },
  { id: 'postcards_10', title: 'Álbum de viagem', desc: 'Colecione 10 cartões-postais.', icon: 'postcard', check: (c) => c.postcards >= 10 },
  { id: 'importer', title: 'Tudo num lugar só', desc: 'Importe uma atividade.', icon: 'fileImport', check: (c) => c.counters.imports > 0 },
  { id: 'sharer', title: 'Inspiração', desc: 'Compartilhe uma conquista.', icon: 'share', check: (c) => c.counters.shares > 0 },
  { id: 'ghost', title: 'Mais rápido que o fantasma', desc: 'Vença uma corrida contra você mesmo.', icon: 'people', check: (c) => c.counters.ghostWins > 0 },
  { id: 'oxygen', title: 'Fôlego extra', desc: 'Salve sua sequência com um cilindro de oxigênio.', icon: 'oxygen', check: (c) => c.oxygenUsed > 0 },
  { id: 'quests_all', title: 'Missão cumprida', desc: 'Complete as 3 missões de um dia.', icon: 'checkCircle', check: (c) => c.counters.questDays > 0 },
];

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
    { id: 'distance', kind: 'distance', title: `Percorra ${num(distTarget / 1000, 1)} km`, target: distTarget, progress: 0, done: false },
    { id: 'climb', kind: 'climb', title: `Suba ${num(climbTarget)} m na sua jornada`, target: climbTarget, progress: 0, done: false },
    { id: 'time', kind: 'time', title: `Mova-se por ${minutes} minutos`, target: minutes * 60, progress: 0, done: false },
    { id: 'early', kind: 'early', title: 'Comece uma atividade antes das 9h', target: 1, progress: 0, done: false },
    { id: 'walk', kind: 'walk', title: 'Faça uma caminhada de 15 min', target: 15 * 60, progress: 0, done: false },
    { id: 'share', kind: 'share', title: 'Compartilhe seu progresso', target: 1, progress: 0, done: false },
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

export function evaluateQuests(
  items: QuestItem[],
  today: Activity[],
  extra: { shares: number },
): QuestItem[] {
  return items.map((q) => {
    let progress = 0;
    switch (q.kind) {
      case 'distance':
        progress = today.reduce((s, a) => s + a.distanceM, 0);
        break;
      case 'climb':
        progress = today.reduce((s, a) => s + a.credit, 0);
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
  { key: '21k', label: 'Meia maratona', meters: 21097 },
  { key: '42k', label: 'Maratona', meters: 42195 },
] as const;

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
  return PR_TARGETS.map((t) => {
    let best: PR = { ...t, timeSec: null };
    for (const a of acts) {
      if (a.type === 'stairs' || a.distanceM < t.meters) continue;
      let sec: number | null = null;
      if (a.route && a.route.length > 10) sec = bestEffort(a.route, t.meters);
      if (sec == null) sec = (a.durationSec * t.meters) / a.distanceM;
      if (sec && (best.timeSec == null || sec < best.timeSec)) best = { ...t, timeSec: sec, activityId: a.id, date: a.startedAt };
    }
    return best;
  });
}

export function todayActivities(acts: Activity[]) {
  const k = dayKey();
  return acts.filter((a) => dayKey(a.startedAt) === k);
}
