import Storage from 'expo-sqlite/kv-store';
import { createJSONStorage } from 'zustand/middleware';

/**
 * Writes are serialized per key and coalesced: zustand fires one async write per
 * state change, and a burst of them (e.g. importing several workouts) could land
 * out of order or fail on a busy database, silently keeping a stale snapshot.
 * Here only one write per key is in flight, and it always carries the newest value.
 */
const pending = new Map<string, string | null>();
const inflight = new Map<string, Promise<void>>();

async function flush(key: string) {
  let failures = 0;
  try {
    while (pending.has(key)) {
      const value = pending.get(key) ?? null;
      pending.delete(key);
      try {
        if (value === null) await Storage.removeItem(key);
        else await Storage.setItem(key, value);
      } catch (e) {
        if (++failures > 5) throw e;
        // keep the newest value queued unless a newer one already replaced it
        if (!pending.has(key)) pending.set(key, value);
        await new Promise((r) => setTimeout(r, 120));
        if (__DEV__) console.warn(`[storage] write failed for ${key}, retrying`, e);
      }
    }
  } finally {
    inflight.delete(key);
  }
}

function write(key: string, value: string | null) {
  pending.set(key, value);
  let p = inflight.get(key);
  if (!p) {
    p = flush(key);
    inflight.set(key, p);
  }
  return p;
}

/** SQLite-backed key-value storage (works in Expo Go, sync reads available). */
export const kvStorage = createJSONStorage(() => ({
  getItem: (key: string) => Storage.getItem(key),
  setItem: (key: string, value: string) => write(key, value),
  removeItem: (key: string) => write(key, null),
}));

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
