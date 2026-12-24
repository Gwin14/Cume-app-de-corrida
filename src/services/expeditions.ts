/**
 * Expedition flows: create, join by code/link, sync my contribution, leave.
 * Everything is best-effort: offline, the last snapshot keeps showing.
 */
import { getLandmark } from '@/data/landmarks';
import { myContribution } from '@/domain/expeditions';
import { t } from '@/i18n';
import { useActivities } from '@/store/activities';
import { useExpeditions, type Expedition } from '@/store/expeditions';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';

import { cloud, expeditionsSupported, newGroupCode, type AccountStatus } from './cloudGroups';

export class ExpeditionError extends Error {
  constructor(public kind: 'noAccount' | 'notFound' | 'network' | 'unsupported') {
    super(kind);
  }
}

export function errorMessage(e: unknown) {
  const kind = e instanceof ExpeditionError ? e.kind : 'network';
  return t(`expeditions.errors.${kind}`);
}

async function ensureAccount() {
  if (!expeditionsSupported()) throw new ExpeditionError('unsupported');
  let status: AccountStatus;
  try {
    status = await cloud.accountStatus();
  } catch {
    throw new ExpeditionError('network');
  }
  if (status !== 'available') throw new ExpeditionError('noAccount');
}

function me() {
  const p = useProfile.getState();
  return { name: p.name.trim() || t('common.explorer'), avatarUri: p.avatarUri?.startsWith('file://') ? p.avatarUri : undefined };
}

export async function createExpedition(input: { name: string; landmarkId: string; days: number; metersPerKm: number }) {
  await ensureAccount();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + input.days);
  end.setMilliseconds(-1);
  const base = {
    name: input.name.trim(),
    landmarkId: input.landmarkId,
    startAt: start.getTime(),
    endAt: end.getTime(),
    metersPerKm: input.metersPerKm,
    ownerName: me().name,
  };
  // retry on the (very unlikely) code collision
  for (let i = 0; i < 3; i++) {
    const code = newGroupCode();
    try {
      await cloud.createGroup({ ...base, code });
      const e: Expedition = { ...base, code, ownerId: await cloud.userId().catch(() => undefined), joinedAt: Date.now(), mine: true, members: [] };
      useExpeditions.getState().upsert(e);
      await syncExpedition(code);
      return code;
    } catch (err) {
      if (i === 2) throw err instanceof ExpeditionError ? err : new ExpeditionError('network');
    }
  }
  throw new ExpeditionError('network');
}

/** Fetches the group by code and starts contributing to it. */
export async function joinExpedition(code: string) {
  await ensureAccount();
  let g;
  try {
    g = await cloud.fetchGroup(code);
  } catch {
    throw new ExpeditionError('network');
  }
  if (!g || !getLandmark(g.landmarkId)) throw new ExpeditionError('notFound');
  const prev = useExpeditions.getState().items[code];
  useExpeditions.getState().upsert({ ...g, joinedAt: prev?.joinedAt ?? Date.now(), mine: prev?.mine, members: prev?.members ?? [] });
  await syncExpedition(code);
  return code;
}

/** Publishes my number and pulls everyone else's. */
export async function syncExpedition(code: string) {
  const e = useExpeditions.getState().items[code];
  if (!e || !expeditionsSupported()) return;
  const mine = myContribution(e, useActivities.getState().items);
  try {
    // after the deadline the numbers are frozen: only read
    if (Date.now() <= e.endAt + 86400000) await cloud.saveMember({ code, ...me(), ...mine });
    const members = await cloud.fetchMembers(code);
    const l = getLandmark(e.landmarkId);
    const total = members.reduce((s, m) => s + m.climbed, 0);
    const completedAt = e.completedAt ?? (l && total >= l.total && Date.now() <= e.endAt + 86400000 ? Date.now() : undefined);
    useExpeditions.getState().patch(code, { members, syncedAt: Date.now(), completedAt });
    if (completedAt && !e.completedAt && l) {
      toast({ icon: 'people', title: t('expeditions.wonToast', { name: e.name }), message: t('expeditions.wonToastMsg', { landmark: l.name }), href: `/expeditions/${code}` });
    }
  } catch (err) {
    if (__DEV__) console.warn('[cume] expedition sync failed', err);
  }
}

let running: Promise<void> | null = null;
/** All groups still open (plus a day of grace), throttled. */
export function syncAllExpeditions(force = false) {
  if (!expeditionsSupported()) return Promise.resolve();
  if (running) return running;
  running = (async () => {
    const now = Date.now();
    for (const e of Object.values(useExpeditions.getState().items)) {
      if (now > e.endAt + 3 * 86400000) continue;
      if (!force && e.syncedAt && now - e.syncedAt < 60_000) continue;
      // one unreachable group must not stop the others (offline, iCloud signed out…)
      await syncExpedition(e.code).catch(() => {});
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

export async function leaveExpedition(code: string) {
  const e = useExpeditions.getState().items[code];
  useExpeditions.getState().remove(code);
  if (!e || !expeditionsSupported()) return;
  try {
    // the group itself stays for the others, even when its creator leaves
    await cloud.leave(code);
  } catch {
    // offline: the member record stays; harmless (no location, just a number)
  }
}
