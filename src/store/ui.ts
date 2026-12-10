import { create } from 'zustand';

import type { IconName } from '@/components/ui/Icon';

export interface ToastMsg {
  id: number;
  icon?: IconName;
  title: string;
  message?: string;
  /** route to open when tapped */
  href?: string;
  tone?: 'accent' | 'neutral';
}

type UI = {
  toast: ToastMsg | null;
  show: (t: Omit<ToastMsg, 'id'>) => void;
  hide: () => void;
};

let n = 0;
export const useUI = create<UI>((set) => ({
  toast: null,
  show: (t) => set({ toast: { ...t, id: ++n } }),
  hide: () => set({ toast: null }),
}));

export const toast = (t: Omit<ToastMsg, 'id'>) => useUI.getState().show(t);
