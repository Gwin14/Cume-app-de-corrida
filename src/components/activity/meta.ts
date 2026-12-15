import type { IconName } from '@/components/ui/Icon';
import type { ActivitySource, ActivityType } from '@/domain/types';
import { tDyn } from '@/i18n';

export const TYPE_ICON: Record<ActivityType, IconName> = {
  run: 'run',
  walk: 'walk',
  hike: 'hike',
  treadmill: 'treadmill',
  stairs: 'stairs',
};

/** Label maps backed by the i18n dictionary (getters, so they follow the current language). */
function labels<K extends string>(keys: K[], prefix: string): Record<K, string> {
  const o = {} as Record<K, string>;
  for (const k of keys) Object.defineProperty(o, k, { get: () => tDyn(`${prefix}.${k}`), enumerable: true });
  return o;
}

export const TYPE_LABEL = labels<ActivityType>(['run', 'walk', 'hike', 'treadmill', 'stairs'], 'activity.type');

export const SOURCE_LABEL = labels<ActivitySource>(['app', 'apple-health', 'health-connect', 'gpx', 'tcx', 'manual', 'demo'], 'activity.source');
