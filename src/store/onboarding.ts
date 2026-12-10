import { create } from 'zustand';

/** Choices made during onboarding that only act after the first journey exists. */
export const useOnboarding = create<{ importHealth: boolean; importDemo: boolean; set: (p: Partial<{ importHealth: boolean; importDemo: boolean }>) => void }>((set) => ({
  importHealth: false,
  importDemo: false,
  set: (p) => set(p),
}));
