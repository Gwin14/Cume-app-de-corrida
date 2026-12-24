import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { PurchasesOffering } from 'react-native-purchases';

import { isExpoGo, isIOS } from '@/services/env';

import { kvStorage } from './storage';

/**
 * Where Cume Pro can be bought today. Everywhere else (Android, web, Expo Go) there is
 * no way to pay yet, so nothing is locked.
 */
export const PRO_SOLD = isIOS && !isExpoGo;

type ProStore = {
  /** last known entitlement, kept so a cold start offline never locks a subscriber out */
  isPro: boolean;
  /** 'lifetime' | product id of the active subscription */
  plan: string | null;
  willRenew: boolean;
  inTrial: boolean;
  expiresAt: number | null;
  /** the activity whose 3D video was made on the house (one per person) */
  freeVideoId: string | null;
  /** last time the App Store rating prompt was requested */
  reviewAskedAt: number;

  // session only
  offering: PurchasesOffering | null;
  /** product id → may start the free trial */
  trialEligible: Record<string, boolean>;
  paywallOpen: boolean;
  hydrated: boolean;
  set: (patch: Partial<Omit<ProStore, 'set' | 'hydrated'>>) => void;
};

export const usePro = create<ProStore>()(
  persist(
    (set) => ({
      isPro: false,
      plan: null,
      willRenew: false,
      inTrial: false,
      expiresAt: null,
      freeVideoId: null,
      reviewAskedAt: 0,
      offering: null,
      trialEligible: {},
      paywallOpen: false,
      hydrated: false,
      set: (patch) => set(patch),
    }),
    {
      name: 'cume.pro.v1',
      storage: kvStorage,
      partialize: ({ isPro, plan, willRenew, inTrial, expiresAt, freeVideoId, reviewAskedAt }) => ({
        isPro,
        plan,
        willRenew,
        inTrial,
        expiresAt,
        freeVideoId,
        reviewAskedAt,
      }),
      onRehydrateStorage: () => () => {
        usePro.setState({ hydrated: true });
      },
    },
  ),
);

/** True when every Pro feature is open (subscriber, or a platform where Pro isn't sold). */
export const hasPro = () => !PRO_SOLD || usePro.getState().isPro;
export const useHasPro = () => usePro((s) => !PRO_SOLD || s.isPro);
