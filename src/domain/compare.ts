import { LANDMARK_BY_ID } from '@/data/landmarks';
import { t } from '@/i18n';

import { num, pct } from './format';

/** Playful equivalences: "3,2 × Torre Eiffel". Names come from the (translated) landmark data. */
export function heightEquivalent(m: number): string {
  for (const id of ['everest', 'burj', 'eiffel', 'cristo', 'liberdade']) {
    const l = LANDMARK_BY_ID[id];
    if (!l) continue;
    const k = m / l.total;
    if (k >= 1) return t('compare.times', { n: num(k, k < 10 ? 1 : 0), name: l.name });
  }
  const k = m / (LANDMARK_BY_ID.liberdade?.total ?? 93);
  return t('compare.statuePct', { pct: pct(k) });
}
