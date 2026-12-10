import { addDays, dayKey, fromDayKey } from './format';
import type { Activity } from './types';

/** Monday-based week key. */
export function weekKey(ts: number) {
  const d = new Date(ts);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return dayKey(d);
}

export function currentWeekKey() {
  return weekKey(Date.now());
}

export function weeklyTotals(acts: Activity[], weeks = 8) {
  const thisWeek = weekKey(Date.now());
  const keys = Array.from({ length: weeks }, (_, i) => addDays(thisWeek, (i - weeks + 1) * 7));
  const map = new Map<string, { m: number; sec: number; n: number; climb: number }>();
  for (const a of acts) {
    const k = weekKey(a.startedAt);
    const cur = map.get(k) ?? { m: 0, sec: 0, n: 0, climb: 0 };
    cur.m += a.distanceM;
    cur.sec += a.durationSec;
    cur.n += 1;
    cur.climb += Math.max(0, a.elevationGainM);
    map.set(k, cur);
  }
  return keys.map((k) => ({ key: k, start: fromDayKey(k), ...(map.get(k) ?? { m: 0, sec: 0, n: 0, climb: 0 }) }));
}

export function totals(acts: Activity[]) {
  return acts.reduce(
    (s, a) => ({ m: s.m + a.distanceM, sec: s.sec + a.durationSec, n: s.n + 1, elev: s.elev + Math.max(0, a.elevationGainM), credit: s.credit + a.credit }),
    { m: 0, sec: 0, n: 0, elev: 0, credit: 0 },
  );
}
