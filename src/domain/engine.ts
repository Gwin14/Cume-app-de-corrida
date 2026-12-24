import { create } from 'zustand';

import { getLandmark, LANDMARK_BY_ID } from '@/data/landmarks';
import { deletePhotoFile } from '@/services/photos';
import { autoGear } from '@/store/gear';
import { useActivities } from '@/store/activities';
import { useGame, type QuestItem } from '@/store/game';
import { useJourney, type JourneyProgress } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { uid } from '@/store/storage';

import { addDays, dayKey, daysBetween } from './format';
import {
  ACHIEVEMENTS,
  evaluateQuests,
  generateQuests,
  lifetimeAltitude,
  personalRecords,
  rankFor,
  todayActivities,
} from './gamification';
import { creditFor, reachedIndices } from './journey';
import { seasonLocked } from './access';
import { activeInstances, seasonProgress } from './seasons';
import type { Activity } from './types';

export type Reward =
  | { kind: 'progress'; landmarkId: string; from: number; to: number; credit: number }
  | { kind: 'checkpoint'; landmarkId: string; index: number }
  | { kind: 'summit'; landmarkId: string }
  | { kind: 'streak'; from: number; to: number }
  | { kind: 'dailyGoal' }
  | { kind: 'quest'; quest: Pick<QuestItem, 'kind' | 'target'> }
  | { kind: 'questsAll'; oxygenEarned: boolean }
  | { kind: 'achievement'; id: string }
  | { kind: 'rank'; level: number; title: string }
  | { kind: 'pr'; label: string; timeSec: number }
  | { kind: 'season'; seasonId: string; key: string }
  | { kind: 'seasonCheckpoint'; seasonId: string; landmarkId: string; index: number };

export type NewActivity = Omit<Activity, 'id' | 'credit' | 'landmarkId'> & { id?: string };

/** Transient: rewards of the last commit, read by the summary screen. */
export const useRewards = create<{ rewards: Reward[]; activityIds: string[] }>(() => ({
  rewards: [],
  activityIds: [],
}));

/* ------------------------------ Streak ------------------------------ */

export function computeStreak(activeDays: Set<string>, oxygenDays: Set<string>, today = dayKey()) {
  const covered = (d: string) => activeDays.has(d) || oxygenDays.has(d);
  let d = covered(today) ? today : addDays(today, -1);
  let n = 0;
  while (covered(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

function activeDaySet(acts: Activity[]) {
  return new Set(acts.map((a) => dayKey(a.startedAt)));
}

/**
 * Run on app open: if days were missed, spend oxygen cylinders to bridge the gap;
 * otherwise the streak resets. Returns a user-facing event when something happened.
 */
export function reconcileStreak(): { saved?: number; lost?: number } {
  const g = useGame.getState();
  const acts = useActivities.getState().items;
  const active = activeDaySet(acts);
  const oxy = new Set(g.oxygenUsedDays);
  const today = dayKey();
  const yesterday = addDays(today, -1);
  const covered = (d: string) => active.has(d) || oxy.has(d);

  // last covered day before today
  let last: string | null = null;
  for (let i = 1; i <= 400; i++) {
    const d = addDays(today, -i);
    if (covered(d)) {
      last = d;
      break;
    }
  }
  let event: { saved?: number; lost?: number } = {};
  if (last && last !== yesterday) {
    const gap = daysBetween(last, yesterday); // days missing
    const before = computeStreak(active, oxy, last);
    if (before > 0 && gap > 0 && gap <= g.oxygen) {
      const used: string[] = [];
      for (let i = 1; i <= gap; i++) used.push(addDays(last, i));
      used.forEach((d) => oxy.add(d));
      useGame.getState().set({ oxygen: g.oxygen - gap, oxygenUsedDays: [...g.oxygenUsedDays, ...used] });
      event = { saved: gap };
    } else if (before > 0 && g.streak.lastDay !== 'lost:' + last) {
      event = { lost: before };
      useGame.getState().set({ streak: { ...useGame.getState().streak, lastDay: 'lost:' + last } });
    }
  }
  const current = computeStreak(active, oxy);
  const s = useGame.getState().streak;
  useGame.getState().set({
    streak: { current, best: Math.max(s.best, current), lastDay: s.lastDay },
  });
  ensureQuests();
  return event;
}

export function ensureQuests() {
  const today = dayKey();
  const g = useGame.getState();
  if (g.quests?.day === today) return;
  const p = useProfile.getState();
  useGame.getState().set({ quests: { day: today, items: generateQuests(today, p), rewarded: false } });
}

/* ------------------------------ Journey ------------------------------ */

export function startJourney(id: string, opts: { deadline?: number; challenger?: string; restart?: boolean } = {}) {
  const l = getLandmark(id);
  if (!l) return;
  const j = useJourney.getState();
  const existing = j.journeys[id];
  if (existing && !existing.completedAt && !opts.restart) {
    useJourney.getState().set({
      currentId: id,
      journeys: { ...j.journeys, [id]: { ...existing, deadline: opts.deadline ?? existing.deadline, challenger: opts.challenger ?? existing.challenger } },
    });
    return;
  }
  // always from the ground: what was left over from the last summit is not carried here
  const fresh: JourneyProgress = {
    id,
    startedAt: Date.now(),
    progress: 0,
    reached: reachedIndices(l, 0),
    deadline: opts.deadline,
    challenger: opts.challenger,
  };
  useJourney.getState().set({ currentId: id, journeys: { ...j.journeys, [id]: fresh } });
}

/* ------------------------------ Commit ------------------------------ */

function achievementContext() {
  const acts = useActivities.getState().items;
  const g = useGame.getState();
  const j = useJourney.getState();
  const reachedCheckpoints = Object.values(j.journeys).reduce(
    (s, x) => s + x.reached.filter((i) => (LANDMARK_BY_ID[x.id]?.checkpoints[i]?.at ?? 0) > 0).length,
    0,
  );
  return {
    activities: acts,
    streak: g.streak.current,
    conquered: j.conquered,
    reachedCheckpoints,
    postcards: Object.keys(g.postcards).length,
    counters: g.counters,
    altitude: lifetimeAltitude(acts, useProfile.getState().scale),
    oxygenUsed: g.oxygenUsedDays.length,
    seasonsDone: Object.keys(g.seasons ?? {}).length,
  };
}

/** Check achievements that just unlocked (can be called after any state change). */
export function checkAchievements(last?: Activity): Reward[] {
  const ctx = { ...achievementContext(), last };
  const g = useGame.getState();
  const unlocked: Reward[] = [];
  const next = { ...g.achievements };
  for (const a of ACHIEVEMENTS) {
    if (next[a.id]) continue;
    if (a.check(ctx)) {
      next[a.id] = Date.now();
      unlocked.push({ kind: 'achievement', id: a.id });
    }
  }
  if (unlocked.length) useGame.getState().set({ achievements: next });
  return unlocked;
}

function dailyGoalMet(acts: Activity[]) {
  const p = useProfile.getState();
  const today = todayActivities(acts);
  if (p.dailyGoal.kind === 'distance') return today.reduce((s, a) => s + a.distanceM, 0) >= p.dailyGoal.value;
  return today.reduce((s, a) => s + a.durationSec, 0) >= p.dailyGoal.value * 60;
}

/**
 * The heart of the app: credit activities to the current journey and compute
 * every reward (checkpoints, summit, streak, quests, achievements, ranks, PRs).
 */
export function commitActivities(news: NewActivity[]): { rewards: Reward[]; ids: string[] } {
  if (!news.length) return { rewards: [], ids: [] };
  const profile = useProfile.getState();
  const actsBefore = useActivities.getState().items;
  const g0 = useGame.getState();
  const rewards: Reward[] = [];

  const rankBefore = rankFor(lifetimeAltitude(actsBefore, profile.scale));
  const prsBefore = personalRecords(actsBefore.filter((a) => a.type === 'run' || a.type === 'treadmill'));
  const goalBefore = dailyGoalMet(actsBefore);
  const streakBefore = g0.streak.current;

  const sorted = [...news].sort((a, b) => a.startedAt - b.startedAt);
  const created: Activity[] = [];

  for (const n of sorted) {
    const j = useJourney.getState();
    const cur = j.currentId ? j.journeys[j.currentId] : undefined;
    // Once a summit is conquered, the next one only counts what starts after it was picked:
    // a workout synced late can't finish it. The first one still welcomes imported history.
    const counts = !!cur && !cur.completedAt && (!j.conquered.length || n.startedAt >= cur.startedAt);
    const l = counts ? getLandmark(cur.id) : undefined;
    let credit = 0;
    if (l && cur) {
      const from = cur.progress;
      const to = Math.min(l.total, from + creditFor(n, l, profile.scale));
      credit = to - from; // what goes past the top is not credited
      const reachedNow = reachedIndices(l, to);
      const newly = reachedNow.filter((i) => !cur.reached.includes(i));
      const prog = rewards.find((r) => r.kind === 'progress' && r.landmarkId === l.id) as
        | Extract<Reward, { kind: 'progress' }>
        | undefined;
      if (prog) {
        prog.to = to;
        prog.credit += credit;
      } else rewards.push({ kind: 'progress', landmarkId: l.id, from, to, credit });
      const postcards = { ...useGame.getState().postcards };
      for (const i of newly) {
        rewards.push({ kind: 'checkpoint', landmarkId: l.id, index: i });
        postcards[`${l.id}:${i}`] = Date.now();
      }
      useGame.getState().set({ postcards });
      const updated: JourneyProgress = { ...cur, progress: to, reached: reachedNow };
      let conquered = j.conquered;
      if (to >= l.total) {
        updated.completedAt = Date.now();
        conquered = [...conquered.filter((x) => x !== l.id), l.id];
        rewards.push({ kind: 'summit', landmarkId: l.id });
      }
      useJourney.getState().set({ journeys: { ...j.journeys, [l.id]: updated }, conquered });
    }
    const a: Activity = { ...n, id: n.id ?? uid(), credit, landmarkId: l?.id, gearIds: n.gearIds ?? autoGear(n) };
    created.push(a);
    useActivities.getState().add(a);
  }

  const acts = useActivities.getState().items;
  // streak
  const g = useGame.getState();
  const current = computeStreak(activeDaySet(acts), new Set(g.oxygenUsedDays));
  if (current > streakBefore) rewards.push({ kind: 'streak', from: streakBefore, to: current });
  let oxygen = g.oxygen;
  // every completed week of streak earns a cylinder
  if (Math.floor(current / 7) > Math.floor(streakBefore / 7)) oxygen = Math.min(3, oxygen + 1);
  useGame.getState().set({
    streak: { ...g.streak, current, best: Math.max(g.streak.best, current) },
    oxygen,
  });

  // daily goal
  if (!goalBefore && dailyGoalMet(acts)) rewards.push({ kind: 'dailyGoal' });

  // quests
  ensureQuests();
  const q = useGame.getState().quests;
  if (q) {
    const evaluated = evaluateQuests(q.items, todayActivities(acts), { shares: 0, scale: profile.scale });
    for (const item of evaluated) {
      const was = q.items.find((x) => x.id === item.id);
      if (item.done && !was?.done) rewards.push({ kind: 'quest', quest: { kind: item.kind, target: item.target } });
    }
    let rewarded = q.rewarded;
    if (!rewarded && evaluated.every((x) => x.done)) {
      rewarded = true;
      const gg = useGame.getState();
      const earned = gg.oxygen < 3;
      useGame.getState().set({ oxygen: Math.min(3, gg.oxygen + 1) });
      useGame.getState().bump('questDays');
      rewards.push({ kind: 'questsAll', oxygenEarned: earned });
    }
    useGame.getState().set({ quests: { ...q, items: evaluated, rewarded } });
  }

  // ranks
  const rankAfter = rankFor(lifetimeAltitude(acts, profile.scale));
  if (rankAfter.level > rankBefore.level) rewards.push({ kind: 'rank', level: rankAfter.level, title: rankAfter.title });

  // PRs (only for new activities)
  const prsAfter = personalRecords(acts.filter((a) => a.type === 'run' || a.type === 'treadmill'));
  const ids = new Set(created.map((c) => c.id));
  prsAfter.forEach((pr, i) => {
    const before = prsBefore[i];
    if (pr.timeSec != null && pr.activityId && ids.has(pr.activityId) && (before.timeSec == null || pr.timeSec < before.timeSec - 0.5)) {
      rewards.push({ kind: 'pr', label: pr.label, timeSec: pr.timeSec });
    }
  });

  rewards.push(...checkSeasons(actsBefore, acts));

  rewards.push(...checkAchievements(created[created.length - 1]));

  useRewards.setState({ rewards, activityIds: created.map((c) => c.id) });
  return { rewards, ids: created.map((c) => c.id) };
}

/**
 * Seasons: progress is recomputed from the window's activities; new checkpoints
 * become postcards and finishing in time stores the edition as a reward.
 */
export function checkSeasons(before: Activity[], after: Activity[]): Reward[] {
  const out: Reward[] = [];
  const g = useGame.getState();
  const seasons = { ...(g.seasons ?? {}) };
  const postcards = { ...g.postcards };
  for (const inst of activeInstances()) {
    // a Pro season still counts the km: the rewards land when (if) the person subscribes
    if (seasonLocked(inst.season)) continue;
    const was = seasonProgress(inst, before);
    const now = seasonProgress(inst, after);
    for (const i of now.reached) {
      if (was.reached.includes(i)) continue;
      postcards[`${inst.landmark.id}:${i}`] ??= Date.now();
      if (i < inst.landmark.checkpoints.length - 1) out.push({ kind: 'seasonCheckpoint', seasonId: inst.season.id, landmarkId: inst.landmark.id, index: i });
    }
    if (now.done && !seasons[inst.key]) {
      seasons[inst.key] = Date.now();
      out.push({ kind: 'season', seasonId: inst.season.id, key: inst.key });
    }
  }
  useGame.getState().set({ seasons, postcards });
  return out;
}

/** Quests that depend on actions outside activities (sharing). */
export function noteShare() {
  useGame.getState().bump('shares');
  const q = useGame.getState().quests;
  if (q) {
    const items = q.items.map((x) => (x.kind === 'share' ? { ...x, progress: 1, done: true } : x));
    useGame.getState().set({ quests: { ...q, items } });
  }
  return checkAchievements();
}

/** Remove an activity and rebuild journey progress from scratch. */
export function deleteActivity(id: string) {
  const a = useActivities.getState().items.find((x) => x.id === id);
  if (!a) return;
  useActivities.getState().remove(id);
  a.photos?.forEach(deletePhotoFile);
  if (a.landmarkId) {
    const j = useJourney.getState();
    const jp = j.journeys[a.landmarkId];
    const l = getLandmark(a.landmarkId);
    if (jp && l && !jp.completedAt) {
      const progress = Math.max(0, jp.progress - a.credit);
      useJourney.getState().set({
        journeys: { ...j.journeys, [l.id]: { ...jp, progress, reached: reachedIndices(l, progress) } },
      });
    }
  }
  reconcileStreak();
}
