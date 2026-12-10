import { SCALE_M_PER_KM, type Scale } from '@/store/profile';

import type { Activity, Landmark } from './types';

export function isVertical(l: Landmark) {
  return l.kind !== 'crossing';
}

/** Journey units an activity earns on a landmark. */
export function creditFor(
  a: Pick<Activity, 'distanceM' | 'elevationGainM' | 'type'>,
  l: Landmark,
  scale: Scale,
): number {
  if (!isVertical(l)) return a.distanceM;
  const perKm = SCALE_M_PER_KM[scale];
  return (a.distanceM / 1000) * perKm + Math.max(0, a.elevationGainM);
}

/** How many km of movement a landmark needs at the given scale. */
export function journeyKm(l: Landmark, scale: Scale): number {
  if (!isVertical(l)) return l.total / 1000;
  return l.total / SCALE_M_PER_KM[scale];
}

export function kmForUnits(units: number, l: Landmark, scale: Scale) {
  return isVertical(l) ? units / SCALE_M_PER_KM[scale] : units / 1000;
}

export function unitsForKm(km: number, l: Landmark, scale: Scale) {
  return isVertical(l) ? km * SCALE_M_PER_KM[scale] : km * 1000;
}

export function nextCheckpointIndex(l: Landmark, progress: number): number {
  const i = l.checkpoints.findIndex((c) => c.at > progress + 1e-6);
  return i === -1 ? l.checkpoints.length - 1 : i;
}

export function reachedIndices(l: Landmark, progress: number): number[] {
  return l.checkpoints.map((c, i) => (c.at <= progress + 1e-6 ? i : -1)).filter((i) => i >= 0);
}

/** Difficulty tier from journey km at the user's scale. */
export function difficulty(l: Landmark, scale: Scale): { tier: 1 | 2 | 3 | 4 | 5; label: string } {
  const km = journeyKm(l, scale);
  if (km <= 12) return { tier: 1, label: 'Rápida' };
  if (km <= 45) return { tier: 2, label: 'Moderada' };
  if (km <= 120) return { tier: 3, label: 'Desafiadora' };
  if (km <= 400) return { tier: 4, label: 'Expedição' };
  return { tier: 5, label: 'Épica' };
}

/** Weeks to finish at a given weekly volume. */
export function weeksToFinish(remainingKm: number, weeklyKm: number) {
  if (weeklyKm <= 0) return Infinity;
  return remainingKm / weeklyKm;
}

export function etaLabel(remainingKm: number, weeklyKm: number): string {
  const w = weeksToFinish(remainingKm, weeklyKm);
  if (!isFinite(w)) return '—';
  const days = Math.max(1, Math.round(w * 7));
  if (days <= 1) return 'hoje mesmo';
  if (days < 14) return `≈ ${days} dias`;
  const weeks = Math.round(w);
  if (weeks < 9) return `≈ ${weeks} semanas`;
  const months = Math.round(w / 4.345);
  return `≈ ${months} ${months === 1 ? 'mês' : 'meses'}`;
}

/** Pick a landmark that takes ~1 week at the user's volume — the first quick win. */
export function recommendFirst(all: Landmark[], scale: Scale, weeklyKm: number): Landmark {
  const target = Math.max(4, weeklyKm * 1.0);
  const candidates = all.filter((l) => isVertical(l));
  let best = candidates[0];
  let bestD = Infinity;
  for (const l of candidates) {
    const d = Math.abs(journeyKm(l, scale) - target);
    if (d < bestD) {
      bestD = d;
      best = l;
    }
  }
  return best;
}
