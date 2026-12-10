import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Activity, ActivityType, Gear } from '@/domain/types';

import { kvStorage } from './storage';

type GearStore = {
  items: Gear[];
  upsert: (g: Gear) => void;
  remove: (id: string) => void;
};

export const useGear = create<GearStore>()(
  persist(
    (set) => ({
      items: [],
      upsert: (g) =>
        set((s) => {
          // one default per kind and activity type: a new default takes over
          const items = s.items.map((x) =>
            x.id === g.id ? g : x.kind === g.kind && x.kind !== 'other' ? { ...x, defaultFor: x.defaultFor.filter((t) => !g.defaultFor.includes(t)) } : x,
          );
          return { items: items.some((x) => x.id === g.id) ? items : [...items, g] };
        }),
      remove: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
    }),
    { name: 'cume.gear.v1', storage: kvStorage, partialize: ({ items }) => ({ items }) },
  ),
);

export const GEAR_KIND_LABEL: Record<Gear['kind'], string> = { shoes: 'Tênis', watch: 'Relógio', other: 'Outro' };
export const GEAR_KIND_ICON = { shoes: 'shoe', watch: 'watch', other: 'bag' } as const;

const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/**
 * Gear tagged automatically on a new activity: the defaults for its type in
 * use since before it started, plus the watch that recorded it.
 */
export function autoGear(a: Pick<Activity, 'type' | 'startedAt' | 'device'>, items = useGear.getState().items): string[] {
  const ids = new Set<string>();
  for (const g of items) {
    if (g.retired || a.startedAt < startOfDay(g.since)) continue;
    if (g.defaultFor.includes(a.type as ActivityType)) ids.add(g.id);
    if (g.kind === 'watch' && g.device && a.device === g.device) ids.add(g.id);
  }
  return [...ids];
}

/** Total distance and count per gear. */
export function gearUsage(acts: Activity[]) {
  const out: Record<string, { meters: number; count: number; last?: number }> = {};
  for (const a of acts) {
    for (const id of a.gearIds ?? []) {
      const u = (out[id] ??= { meters: 0, count: 0 });
      u.meters += a.distanceM;
      u.count += 1;
      u.last = Math.max(u.last ?? 0, a.startedAt);
    }
  }
  return out;
}
