import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Activity } from '@/domain/types';

import { kvStorage } from './storage';

type ActivitiesStore = {
  items: Activity[];
  hydrated: boolean;
  add: (a: Activity) => void;
  addMany: (a: Activity[]) => void;
  remove: (id: string) => void;
  update: (id: string, patch: Partial<Activity>) => void;
  clear: () => void;
};

const sortDesc = (a: Activity[]) => [...a].sort((x, y) => y.startedAt - x.startedAt);

export const useActivities = create<ActivitiesStore>()(
  persist(
    (set) => ({
      items: [],
      hydrated: false,
      add: (a) => set((s) => ({ items: sortDesc([a, ...s.items]) })),
      addMany: (a) => set((s) => ({ items: sortDesc([...a, ...s.items]) })),
      remove: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
      update: (id, patch) => set((s) => ({ items: s.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: 'cume.activities.v1',
      storage: kvStorage,
      partialize: ({ items }) => ({ items }),
      onRehydrateStorage: () => () => {
        useActivities.setState({ hydrated: true });
      },
    },
  ),
);

export function getActivity(id: string) {
  return useActivities.getState().items.find((a) => a.id === id);
}
