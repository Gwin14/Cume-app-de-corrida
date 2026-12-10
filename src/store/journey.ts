import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { kvStorage } from './storage';

export interface JourneyProgress {
  id: string;
  startedAt: number;
  /** journey units: meters climbed, or meters travelled for crossings */
  progress: number;
  /** indices of reached checkpoints */
  reached: number[];
  completedAt?: number;
  deadline?: number;
  challenger?: string;
}

type JourneyStore = {
  currentId: string | null;
  journeys: Record<string, JourneyProgress>;
  /** leftover distance (km) carried to the next journey after a summit */
  carryKm: number;
  /** ids in the order they were conquered */
  conquered: string[];
  hydrated: boolean;
  set: (patch: Partial<Omit<JourneyStore, 'set' | 'hydrated'>>) => void;
  reset: () => void;
};

export const useJourney = create<JourneyStore>()(
  persist(
    (set) => ({
      currentId: null,
      journeys: {},
      carryKm: 0,
      conquered: [],
      hydrated: false,
      set: (patch) => set(patch),
      reset: () => set({ currentId: null, journeys: {}, carryKm: 0, conquered: [] }),
    }),
    {
      name: 'cume.journey.v1',
      storage: kvStorage,
      partialize: ({ hydrated, set, reset, ...rest }) => rest,
      onRehydrateStorage: () => () => {
        useJourney.setState({ hydrated: true });
      },
    },
  ),
);

export function useCurrentJourney() {
  return useJourney((s) => (s.currentId ? s.journeys[s.currentId] : undefined));
}
