/**
 * Group expeditions over CloudKit (local module /modules/cloud-groups).
 * iOS only, and only in an installed build: on Android, web and Expo Go the
 * whole feature is hidden (expeditionsSupported() === false).
 *
 * What syncs: group code, name, landmark, dates; per member a display name, a
 * 128 px avatar and the climbed altitude. Never routes or locations.
 */
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { isExpoGo } from './env';

export type AccountStatus = 'available' | 'noAccount' | 'restricted' | 'temporarilyUnavailable' | 'couldNotDetermine';

export interface CloudGroup {
  code: string;
  name: string;
  landmarkId: string;
  startAt: number;
  endAt: number;
  metersPerKm: number;
  ownerName: string;
  ownerId?: string;
}

export interface CloudMember {
  id: string;
  name: string;
  climbed: number;
  activities: number;
  updatedAt: number;
  avatarUri?: string;
  isMe: boolean;
}

interface CloudGroupsNative {
  isAvailable(): boolean;
  accountStatusAsync(): Promise<AccountStatus>;
  userIdAsync(): Promise<string>;
  createGroupAsync(g: Omit<CloudGroup, 'ownerId'>): Promise<void>;
  fetchGroupAsync(code: string): Promise<CloudGroup | null>;
  saveMemberAsync(m: { code: string; name: string; avatarUri?: string; climbed: number; activities: number }): Promise<void>;
  fetchMembersAsync(code: string): Promise<CloudMember[]>;
  leaveGroupAsync(code: string): Promise<void>;
  deleteGroupAsync(code: string): Promise<void>;
}

const native: CloudGroupsNative | null =
  Platform.OS === 'ios' && !isExpoGo ? requireOptionalNativeModule<CloudGroupsNative>('CloudGroups') : null;

export function expeditionsSupported() {
  return !!native;
}

function need(): CloudGroupsNative {
  if (!native) throw new Error('unsupported');
  return native;
}

export const cloud = {
  accountStatus: () => need().accountStatusAsync(),
  userId: () => need().userIdAsync(),
  createGroup: (g: Omit<CloudGroup, 'ownerId'>) => need().createGroupAsync(g),
  fetchGroup: (code: string) => need().fetchGroupAsync(code),
  saveMember: (m: Parameters<CloudGroupsNative['saveMemberAsync']>[0]) => need().saveMemberAsync(m),
  fetchMembers: (code: string) => need().fetchMembersAsync(code),
  leave: (code: string) => need().leaveGroupAsync(code),
  deleteGroup: (code: string) => need().deleteGroupAsync(code),
};

/** Unambiguous 8-char code (no 0/O/1/I): ~10^12 combinations, unguessable enough for invites. */
export function newGroupCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

export function normalizeCode(input: string) {
  const m = input.toUpperCase().match(/[A-HJ-NP-Z2-9]{8}/);
  return m ? m[0] : null;
}

export function inviteLink(code: string) {
  return `cume://expeditions/${code}`;
}
