import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { kvStorage } from './storage';

export interface QuestItem {
  id: string;
  kind: 'distance' | 'climb' | 'time' | 'early' | 'walk' | 'pace' | 'share';
  /** legacy: titles are now built from kind + target in the current language (questTitle) */
  title?: string;
  target: number;
  progress: number;
  done: boolean;
}

export interface GameState {
  streak: { current: number; best: number; lastDay: string | null };
  /** streak freezes — themed as oxygen cylinders (max 3) */
  oxygen: number;
  oxygenUsedDays: string[];
  achievements: Record<string, number>;
  quests: { day: string; items: QuestItem[]; rewarded: boolean } | null;
  postcards: Record<string, number>;
  counters: { shares: number; imports: number; ghostWins: number; questDays: number };
  /** tips already dismissed */
  seenTips: string[];
  /** season editions finished in time (`<id>-<year>` → when) */
  seasons: Record<string, number>;
}

const defaults: GameState = {
  streak: { current: 0, best: 0, lastDay: null },
  oxygen: 1,
  oxygenUsedDays: [],
  achievements: {},
  quests: null,
  postcards: {},
  counters: { shares: 0, imports: 0, ghostWins: 0, questDays: 0 },
  seenTips: [],
  seasons: {},
};

type GameStore = GameState & {
  hydrated: boolean;
  set: (patch: Partial<GameState>) => void;
  bump: (k: keyof GameState['counters'], by?: number) => void;
  reset: () => void;
};

export const useGame = create<GameStore>()(
  persist(
    (set) => ({
      ...defaults,
      hydrated: false,
      set: (patch) => set(patch),
      bump: (k, by = 1) => set((s) => ({ counters: { ...s.counters, [k]: s.counters[k] + by } })),
      reset: () => set(defaults),
    }),
    {
      name: 'cume.game.v1',
      storage: kvStorage,
      partialize: ({ hydrated, set, bump, reset, ...rest }) => rest,
      onRehydrateStorage: () => () => {
        useGame.setState({ hydrated: true });
      },
    },
  ),
);
