import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { kvStorage } from './storage';

export type ReplayVideoStatus = 'rendering' | 'ready' | 'failed';

export interface ReplayVideoJob {
  status: ReplayVideoStatus;
  /** 0..1 */
  progress: number;
  /** file:// MP4, when ready */
  uri?: string;
  /** what the video was made from (title, look, units…): a different key means stale */
  key: string;
  look: 'satellite' | 'map';
}

type Store = {
  /** by activity id */
  jobs: Record<string, ReplayVideoJob>;
  /** activities whose home card was hidden */
  dismissed: string[];
  set: (id: string, job: ReplayVideoJob) => void;
  patch: (id: string, patch: Partial<ReplayVideoJob>) => void;
  drop: (id: string) => void;
  dismiss: (id: string) => void;
};

export const useReplayVideos = create<Store>()(
  persist(
    (set) => ({
      jobs: {},
      dismissed: [],
      set: (id, job) => set((s) => ({ jobs: { ...s.jobs, [id]: job } })),
      patch: (id, patch) => set((s) => (s.jobs[id] ? { jobs: { ...s.jobs, [id]: { ...s.jobs[id], ...patch } } } : s)),
      drop: (id) =>
        set((s) => {
          const jobs = { ...s.jobs };
          delete jobs[id];
          return { jobs };
        }),
      dismiss: (id) => set((s) => ({ dismissed: [...s.dismissed.filter((x) => x !== id).slice(-30), id] })),
    }),
    {
      name: 'cume.replayVideos.v1',
      storage: kvStorage,
      // a render in flight doesn't survive a relaunch; finished videos do
      partialize: ({ jobs, dismissed }) => ({
        jobs: Object.fromEntries(Object.entries(jobs).filter(([, j]) => j.status === 'ready')),
        dismissed,
      }),
    },
  ),
);
