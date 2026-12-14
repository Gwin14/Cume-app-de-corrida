/**
 * Group expedition math, all local: each member computes their own climb from
 * their activities inside the group's window and publishes only the number.
 */
import { getLandmark } from '@/data/landmarks';
import type { Expedition } from '@/store/expeditions';

import { isVertical } from './journey';
import type { Activity, Landmark } from './types';

/** Same rule as journeys, with the group's fixed scale so everyone counts alike. */
export function groupCredit(a: Pick<Activity, 'distanceM' | 'elevationGainM'>, l: Landmark, metersPerKm: number) {
  if (!isVertical(l)) return a.distanceM;
  return (a.distanceM / 1000) * metersPerKm + Math.max(0, a.elevationGainM);
}

export function inWindow(a: Activity, e: Pick<Expedition, 'startAt' | 'endAt'>) {
  return a.startedAt >= e.startAt && a.startedAt <= e.endAt;
}

/** My contribution: journey units climbed (or travelled) inside the window. */
export function myContribution(e: Expedition, acts: Activity[]) {
  const l = getLandmark(e.landmarkId);
  if (!l) return { climbed: 0, activities: 0 };
  let climbed = 0;
  let n = 0;
  for (const a of acts) {
    if (!inWindow(a, e)) continue;
    climbed += groupCredit(a, l, e.metersPerKm);
    n++;
  }
  return { climbed, activities: n };
}

export type GroupStatus = 'active' | 'upcoming' | 'won' | 'ended';

export function groupStatus(e: Expedition, now = Date.now()): GroupStatus {
  const total = groupTotal(e);
  const l = getLandmark(e.landmarkId);
  if (l && total >= l.total) return 'won';
  if (now < e.startAt) return 'upcoming';
  if (now > e.endAt) return 'ended';
  return 'active';
}

/** Sum of every member; my own number is the fresh local one when given. */
export function groupTotal(e: Expedition, mine?: number) {
  let total = 0;
  let sawMe = false;
  for (const m of e.members) {
    sawMe ||= m.isMe;
    total += m.isMe && mine != null ? mine : m.climbed;
  }
  return total + (mine != null && !sawMe ? mine : 0);
}

/** Members sorted by contribution, with my local value merged in. */
export function ranking(e: Expedition, me: { name: string; climbed: number; avatarUri?: string }) {
  const list = e.members.map((m) => (m.isMe ? { ...m, climbed: me.climbed, name: me.name || m.name } : m));
  if (!list.some((m) => m.isMe)) {
    list.push({ id: 'me', name: me.name, climbed: me.climbed, activities: 0, updatedAt: Date.now(), avatarUri: me.avatarUri, isMe: true });
  }
  return list.sort((a, b) => b.climbed - a.climbed);
}
