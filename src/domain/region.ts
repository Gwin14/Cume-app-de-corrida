/**
 * "Near you": landmarks of the device's region (Settings › Region, not the
 * language) come first and get highlighted. Every landmark stays available.
 */
import { deviceRegion } from '@/i18n';

import type { Landmark } from './types';

/** Neighbours that also count as "near" (own country always ranks first). */
const NEIGHBOURS: Record<string, string[]> = {
  US: ['CA', 'MX'],
  CA: ['US'],
  MX: ['US'],
  GB: ['IE'],
  IE: ['GB'],
  ES: ['PT', 'FR', 'AD'],
  PT: ['ES'],
  FR: ['BE', 'CH', 'IT', 'ES', 'MC', 'LU'],
  BE: ['FR', 'DE', 'NL'],
  DE: ['AT', 'CH', 'NL', 'BE', 'LU'],
  AT: ['DE', 'CH', 'IT'],
  CH: ['DE', 'AT', 'IT', 'FR', 'LI'],
  IT: ['CH', 'FR', 'AT', 'SM', 'VA'],
  BR: ['AR', 'PY', 'UY', 'VE'],
  AR: ['CL', 'UY', 'BR'],
  CL: ['AR', 'PE', 'BO'],
  PE: ['BO', 'EC', 'CL'],
  BO: ['PE', 'CL', 'AR'],
  EC: ['PE', 'CO'],
  CO: ['EC', 'VE', 'PE'],
  UY: ['AR', 'BR'],
  PY: ['AR', 'BR'],
  JP: ['KR', 'TW'],
  CN: ['NP', 'TW'],
  NP: ['CN', 'IN'],
};

export function homeRegion(): string | null {
  return deviceRegion();
}

/** 0 = own country, 1 = neighbour, 2 = elsewhere */
export function nearness(l: Landmark, region = homeRegion()): 0 | 1 | 2 {
  if (!region) return 2;
  if (l.countries.includes(region)) return 0;
  const n = NEIGHBOURS[region] ?? [];
  return l.countries.some((c) => n.includes(c)) ? 1 : 2;
}

export function isNear(l: Landmark, region = homeRegion()) {
  return nearness(l, region) < 2;
}

/** Stable sort that floats nearby landmarks to the top, keeping the given order otherwise. */
export function nearFirst<T extends Landmark>(list: T[], region = homeRegion()): T[] {
  return list
    .map((l, i) => ({ l, i, n: nearness(l, region) }))
    .sort((a, b) => a.n - b.n || a.i - b.i)
    .map((x) => x.l);
}
