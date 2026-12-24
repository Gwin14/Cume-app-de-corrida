import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { CloudGroup, CloudMember } from '@/services/cloudGroups';

import { kvStorage } from './storage';

export interface Expedition extends CloudGroup {
  joinedAt: number;
  /** created on this device (the free plan allows one at a time) */
  mine?: boolean;
  /** last members snapshot from CloudKit (shown offline) */
  members: CloudMember[];
  syncedAt?: number;
  /** finished together before the deadline */
  completedAt?: number;
}

type ExpeditionsStore = {
  items: Record<string, Expedition>;
  hydrated: boolean;
  upsert: (e: Expedition) => void;
  patch: (code: string, p: Partial<Expedition>) => void;
  remove: (code: string) => void;
  reset: () => void;
};

export const useExpeditions = create<ExpeditionsStore>()(
  persist(
    (set) => ({
      items: {},
      hydrated: false,
      upsert: (e) => set((s) => ({ items: { ...s.items, [e.code]: e } })),
      patch: (code, p) => set((s) => (s.items[code] ? { items: { ...s.items, [code]: { ...s.items[code], ...p } } } : s)),
      remove: (code) =>
        set((s) => {
          const items = { ...s.items };
          delete items[code];
          return { items };
        }),
      reset: () => set({ items: {} }),
    }),
    {
      name: 'cume.expeditions.v1',
      storage: kvStorage,
      partialize: ({ hydrated, upsert, patch, remove, reset, ...rest }) => rest,
      onRehydrateStorage: () => () => {
        useExpeditions.setState({ hydrated: true });
      },
    },
  ),
);
