import type { IconName } from '@/components/ui/Icon';

/**
 * Time-limited seasons. To add one, append an entry here and its copy under
 * `seasons.list.<id>` in every src/i18n/locales file — no logic to touch.
 *
 * - `window`: 'MM-DD' dates repeat every year (an end before the start wraps
 *   into the next year); 'YYYY-MM-DD' dates run once. Both ends inclusive, local time.
 * - `landmarkId`: what you climb. Usually an exclusive landmark (data/landmarks.ts
 *   with `season: '<id>'`), but any landmark works.
 * - `goalKm`: the whole landmark fits in this many km of movement inside the
 *   window (plus real elevation gain), whatever the user's journey scale.
 */
export interface Season {
  id: string;
  landmarkId: string;
  window: { from: string; to: string };
  goalKm: number;
  icon: IconName;
  /** part of Cume Pro (domain/access); the others are free for everyone */
  pro?: boolean;
}

export const SEASONS: Season[] = [
  { id: 'andes', landmarkId: 'ojosdelsalado', window: { from: '01-01', to: '01-31' }, goalKm: 60, icon: 'mountain' },
  { id: 'alpes', landmarkId: 'eiger', window: { from: '04-01', to: '04-30' }, goalKm: 40, icon: 'flag', pro: true },
  { id: 'caucaso', landmarkId: 'elbrus', window: { from: '07-01', to: '07-31' }, goalKm: 50, icon: 'sun' },
  { id: 'denali', landmarkId: 'denali', window: { from: '12-01', to: '12-31' }, goalKm: 50, icon: 'sparkles', pro: true },
];

export const SEASON_BY_ID: Record<string, Season> = Object.fromEntries(SEASONS.map((s) => [s.id, s]));
