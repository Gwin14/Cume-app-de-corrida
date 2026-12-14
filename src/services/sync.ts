/**
 * Pulls workouts from Apple Health / Health Connect (or demo data in Expo Go)
 * and runs them through the reward engine.
 */
import { commitActivities, type Reward } from '@/domain/engine';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useProfile } from '@/store/profile';

import { dedupe, demoProvider, healthProvider, nativeHealthProvider } from './health';
import { t } from '@/i18n';

export type SyncResult = { imported: number; rewards: Reward[]; ids: string[]; error?: string };

let running = false;

export async function syncHealth(opts: { interactive?: boolean; demo?: boolean } = {}): Promise<SyncResult> {
  if (running) return { imported: 0, rewards: [], ids: [] };
  running = true;
  try {
    const p = useProfile.getState();
    const prov = opts.demo ? demoProvider : nativeHealthProvider() ?? (opts.interactive ? healthProvider() : null);
    if (!prov) return { imported: 0, rewards: [], ids: [], error: t('services.unavailableEnv') };
    if (!(await prov.available())) return { imported: 0, rewards: [], ids: [], error: t('services.unavailableDevice', { name: prov.name }) };
    if (opts.interactive) {
      const ok = await prov.requestAccess();
      if (!ok) return { imported: 0, rewards: [], ids: [], error: t('services.denied') };
    }
    const since = p.health.lastSync && !opts.demo ? new Date(p.health.lastSync - 2 * 86400000) : new Date(Date.now() - 21 * 86400000);
    const list = await prov.fetchWorkouts(since);
    const fresh = dedupe(list, useActivities.getState().items);
    const res = commitActivities(fresh);
    if (!opts.demo) {
      const h = useProfile.getState().health;
      // first connection: saving to Health comes on with it (can be turned off in Settings)
      useProfile.getState().set({ health: { ...h, enabled: true, lastSync: Date.now(), writeBack: h.enabled ? h.writeBack : true } });
    }
    if (fresh.length) useGame.getState().bump('imports', fresh.length);
    return { imported: fresh.length, ...res };
  } catch (e) {
    if (__DEV__) console.warn('[cume] health sync failed', e);
    return { imported: 0, rewards: [], ids: [], error: t('services.syncFailed') };
  } finally {
    running = false;
  }
}

/** Background-ish sync on app open/foreground — native providers only, throttled. */
export async function autoSync() {
  const p = useProfile.getState();
  if (!p.health.enabled || !nativeHealthProvider()) return null;
  if (p.health.lastSync && Date.now() - p.health.lastSync < 15 * 60000) return null;
  return syncHealth();
}
