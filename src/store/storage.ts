import Storage from 'expo-sqlite/kv-store';
import { createJSONStorage } from 'zustand/middleware';

/** SQLite-backed key-value storage (works in Expo Go, sync reads available). */
export const kvStorage = createJSONStorage(() => ({
  getItem: (key: string) => Storage.getItem(key),
  setItem: (key: string, value: string) => Storage.setItem(key, value),
  removeItem: (key: string) => Storage.removeItem(key),
}));

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
