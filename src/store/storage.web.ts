import { createJSONStorage } from 'zustand/middleware';

const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);

/**
 * Web preview: localStorage instead of SQLite. Reads are async on purpose, like the
 * SQLite store on native, so stores finish creating before they mark themselves hydrated.
 */
export const kvStorage = createJSONStorage(() => ({
  getItem: async (key: string) => ls()?.getItem(key) ?? null,
  setItem: async (key: string, value: string) => ls()?.setItem(key, value),
  removeItem: async (key: string) => ls()?.removeItem(key),
}));

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
