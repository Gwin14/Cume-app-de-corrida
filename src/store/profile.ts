import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Units } from '@/domain/format';
import { deviceUnits, t, type LangPref } from '@/i18n';

import { kvStorage } from './storage';

export type Goal = 'start' | 'consistency' | 'race' | 'health' | 'explore';
export type Level = 'beginner' | 'intermediate' | 'advanced';
export type Scale = 'light' | 'standard' | 'epic';
export type PreferredActivity = 'run' | 'walk' | 'both';

export const SCALE_M_PER_KM: Record<Scale, number> = { light: 20, standard: 10, epic: 5 };
export const scaleLabel = (s: Scale) => t(`profile.scale.${s}`);

export interface Profile {
  onboarded: boolean;
  name: string;
  /** local file (or data URI on web) — display only */
  avatarUri?: string;
  goal: Goal;
  level: Level;
  activity: PreferredActivity;
  weeklyKm: number;
  daysPerWeek: number;
  dailyGoal: { kind: 'distance' | 'time'; value: number };
  scale: Scale;
  units: Units;
  /** 'system' follows the device language */
  language: LangPref;
  voice: { enabled: boolean; everyMeters: number; landmarks: boolean };
  haptics: boolean;
  appearance: 'system' | 'light' | 'dark';
  reminder: { enabled: boolean; hour: number; minute: number };
  health: { enabled: boolean; lastSync?: number; writeBack: boolean };
  simulateGps: boolean;
  weightKg: number;
  /** max heart rate for zones; unset = highest seen in activities */
  maxHr?: number;
  /** day (dayKey) the animated opening last played — it plays on the first open of each day,
   *  except the install day, where onboarding already carries the welcome */
  introDay?: string;
  createdAt: number;
}

const defaults: Profile = {
  onboarded: false,
  name: '',
  goal: 'consistency',
  level: 'beginner',
  activity: 'run',
  weeklyKm: 10,
  daysPerWeek: 3,
  dailyGoal: { kind: 'distance', value: 2000 },
  scale: 'standard',
  // the region decides km/mi on first launch; changeable in settings
  units: deviceUnits(),
  language: 'system',
  voice: { enabled: true, everyMeters: 1000, landmarks: true },
  haptics: true,
  appearance: 'system',
  reminder: { enabled: false, hour: 7, minute: 0 },
  health: { enabled: false, writeBack: true },
  simulateGps: false,
  weightKg: 70,
  createdAt: Date.now(),
};

type ProfileStore = Profile & {
  hydrated: boolean;
  set: (patch: Partial<Profile>) => void;
  reset: () => void;
};

export const useProfile = create<ProfileStore>()(
  persist(
    (set) => ({
      ...defaults,
      hydrated: false,
      set: (patch) => set(patch),
      reset: () => set({ ...defaults, avatarUri: undefined, createdAt: Date.now() }),
    }),
    {
      name: 'cume.profile.v1',
      storage: kvStorage,
      partialize: ({ hydrated, set, reset, ...rest }) => rest,
      onRehydrateStorage: () => () => {
        useProfile.setState({ hydrated: true });
      },
    },
  ),
);

/** Alias used by low-level UI (haptics preference etc). */
export const usePrefs = useProfile;

export function metersPerKm() {
  return SCALE_M_PER_KM[useProfile.getState().scale];
}
