/**
 * What is free and what is Cume Pro — the only place that decides.
 *
 * The free app is complete on its own: unlimited recording, GPS, voice, streaks,
 * quests, medals, share cards, data export and enough summits for months.
 * Pro adds more mountains and more depth. Two promises, enforced here:
 *  - nothing the person already started or conquered is ever locked;
 *  - what a friend shares (challenge or expedition) is always free to join.
 */
import { CATALOG } from '@/data/landmarks';
import type { Season } from '@/data/seasons';
import { hasPro, usePro, useHasPro } from '@/store/pro';
import { useExpeditions } from '@/store/expeditions';
import { useJourney, type JourneyProgress } from '@/store/journey';
import { useReplayVideos } from '@/store/replayVideos';

/** At least one icon per region and per level, from an afternoon to a year of training. */
const FREE_SUMMITS = new Set([
  'paodeacucar',
  'cristo',
  'liberdade',
  'halfdome',
  'goldengate',
  'bigben',
  'snowdon',
  'eiffel',
  'puydedome',
  'sagradafamilia',
  'colonia',
  'pisa',
  'vesuvio',
  'piramidesol',
  'kilimanjaro',
  'maratona',
]);

export const FREE_COUNT = CATALOG.filter((l) => FREE_SUMMITS.has(l.id)).length;
export const PRO_COUNT = CATALOG.length - FREE_COUNT;
/** The catalog offered on day one, before any paywall. */
export const FREE_CATALOG = CATALOG.filter((l) => FREE_SUMMITS.has(l.id));

type JourneyState = { journeys: Record<string, JourneyProgress>; conquered: string[] };

function locked(id: string, pro: boolean, j: JourneyState) {
  if (pro || FREE_SUMMITS.has(id)) return false;
  return !j.journeys[id] && !j.conquered.includes(id);
}

/** Reactive check, for lists: `const isLocked = useSummitLock(); isLocked(l.id)`. */
export function useSummitLock() {
  const pro = useHasPro();
  const journeys = useJourney((s) => s.journeys);
  const conquered = useJourney((s) => s.conquered);
  return (id: string) => locked(id, pro, { journeys, conquered });
}

/** Sending a challenge or creating a group for a summit needs the summit itself. */
export function summitIncluded(id: string, pro = hasPro()) {
  return pro || FREE_SUMMITS.has(id);
}

export function seasonLocked(s: Pick<Season, 'pro'>, pro = hasPro()) {
  return !!s.pro && !pro;
}

/** The first 3D video is on the house; remaking that same one is free too. */
export function videoIncluded(activityId: string) {
  if (hasPro()) return true;
  const { freeVideoId } = usePro.getState();
  if (freeVideoId) return freeVideoId === activityId;
  // it is only spent once it is ready, so one still rendering holds the place
  return !Object.entries(useReplayVideos.getState().jobs).some(([id, j]) => id !== activityId && j.status === 'rendering');
}

/** Free plan: one expedition of your own at a time (joining is unlimited). */
export function canCreateExpedition(now = Date.now()) {
  if (hasPro()) return true;
  return !Object.values(useExpeditions.getState().items).some((e) => e.mine && e.endAt > now && !e.completedAt);
}
