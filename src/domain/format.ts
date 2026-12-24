/**
 * Formatting like a product, not a database. Numbers and dates follow the
 * device region (Intl, via localeTag), words come from the active language,
 * and distances switch between km/m and mi/ft.
 */
import { getLang, localeTag, t, t as tr } from '@/i18n';

export type Units = 'metric' | 'imperial';

export const MI = 1609.344;
export const FT = 0.3048;

const numCache = new Map<string, Intl.NumberFormat>();
function nf(decimals: number, trim: boolean) {
  const key = `${localeTag()}|${decimals}|${trim}`;
  let f = numCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(localeTag(), { minimumFractionDigits: trim ? 0 : decimals, maximumFractionDigits: decimals });
    numCache.set(key, f);
  }
  return f;
}

/** 1234.5 -> "1.234,5" (pt-BR) / "1,234.5" (en-US); trims trailing zeros */
export function num(n: number, decimals = 0, trim = true): string {
  if (!isFinite(n)) return '–';
  return nf(decimals, trim).format(n);
}

/** compact: 1,4 mil / 38 mil / 1,2 mi (words per language) */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return t('format.million', { n: num(n / 1e6, 1) });
  if (a >= 1e4) return t('format.thousand', { n: num(n / 1e3, 0) });
  return num(n, 0);
}

export function distanceValue(meters: number, units: Units): number {
  return units === 'imperial' ? meters / MI : meters / 1000;
}

export function distUnit(units: Units) {
  return units === 'imperial' ? 'mi' : 'km';
}

/** "5,23" — always 2 decimals under 100, trimmed */
export function dist(meters: number, units: Units, decimals?: number): string {
  const v = distanceValue(meters, units);
  const d = decimals ?? (v < 10 ? 2 : v < 100 ? 1 : 0);
  return num(v, d, false);
}

export function distLabel(meters: number, units: Units, decimals?: number) {
  return `${dist(meters, units, decimals)} ${distUnit(units)}`;
}

/** short distance for landmark copy: "820 m" / "2,7 km" */
export function meters(m: number, units: Units = 'metric'): string {
  if (units === 'imperial') {
    // same cut-off as metric, so every height reads in feet (Everest is 29,032 ft, not 5.5 mi)
    if (m < 10000) return `${num(m / FT)} ft`;
    return `${num(m / MI, m < 100000 ? 1 : 0)} mi`;
  }
  if (m < 10000) return `${num(m)} m`;
  return `${num(m / 1000, m < 100000 ? 1 : 0)} km`;
}

export function altitudeValue(m: number, units: Units): number {
  return units === 'imperial' ? m / FT : m;
}

export function altUnit(units: Units) {
  return units === 'imperial' ? 'ft' : 'm';
}

export function altitude(m: number, units: Units): string {
  return units === 'imperial' ? `${num(m / FT)} ft` : `${num(m)} m`;
}

/** 3725 -> "1:02:05" ; 325 -> "5:25" */
export function duration(sec: number): string {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  return `${m}:${ss}`;
}

/** "1h 02min" / "34 min" */
export function durationWords(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  return `${m} min`;
}

/** pace per km (or mi): "5:32" ; returns "–:––" when undefined */
export function pace(sec: number, meters: number, units: Units): string {
  const d = distanceValue(meters, units);
  if (d < 0.01 || sec <= 0) return '–:––';
  const p = sec / d;
  if (p > 60 * 60) return '–:––';
  const m = Math.floor(p / 60);
  const s = Math.round(p % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
}

export function paceUnit(units: Units) {
  return units === 'imperial' ? '/mi' : '/km';
}

export function speedKmh(sec: number, meters: number, units: Units) {
  if (sec <= 0) return '0';
  const v = distanceValue(meters, units) / (sec / 3600);
  return num(v, 1, false);
}

const dtCache = new Map<string, Intl.DateTimeFormat>();
function df(opts: Intl.DateTimeFormatOptions) {
  const key = localeTag() + JSON.stringify(opts);
  let f = dtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(localeTag(), opts);
    dtCache.set(key, f);
  }
  return f;
}

/** pt "3 de mar." reads heavy in tight UI: keep it "3 mar" like the rest of the app. */
function tidy(s: string) {
  return getLang() === 'pt' ? s.replace(/ de /g, ' ').replace(/\./g, '') : s;
}

export function dayKey(ts: number | Date = Date.now()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((fromDayKey(b).getTime() - fromDayKey(a).getTime()) / 86400000);
}

export function addDays(key: string, n: number): string {
  const d = fromDayKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** one-letter weekday: D S T Q… / S M T W… */
export function weekdayShort(d: Date) {
  return capitalize(df({ weekday: 'narrow' }).format(d));
}

/** "14/12" / "12/14" — compact day + month for chart axes. */
export function dayMonth(d: Date) {
  return df({ day: 'numeric', month: 'numeric' }).format(d);
}

/** "dez" / "Dec" */
export function monthShort(d: Date) {
  return df({ month: 'short' }).format(d).replace('.', '');
}

/** "terça-feira" / "Tuesday" */
export function weekday(d: Date) {
  return df({ weekday: 'long' }).format(d);
}

/** "3 mar" / "Mar 3" / "3. März" */
export function shortDate(ts: number): string {
  return tidy(df({ day: 'numeric', month: 'short' }).format(new Date(ts)));
}

/** "3 mar 2025" / "Mar 3, 2025" */
export function longDate(ts: number): string {
  return tidy(df({ day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ts)));
}

/** "07:12" / "7:12 AM" (follows the region's clock) */
export function time(ts: number): string {
  return df({ hour: 'numeric', minute: '2-digit' }).format(new Date(ts));
}

/** "Hoje, 07:12" · "Ontem, 18:40" · "terça, 07:12" · "3 mar, 07:12" */
export function relativeDay(ts: number): string {
  const today = dayKey();
  const key = dayKey(ts);
  const diff = daysBetween(key, today);
  const hm = time(ts);
  if (diff === 0) return tr('format.todayAt', { time: hm });
  if (diff === 1) return tr('format.yesterdayAt', { time: hm });
  if (diff < 7) return `${capitalize(weekday(new Date(ts)))}, ${hm}`;
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${sameYear ? shortDate(ts) : longDate(ts)}, ${hm}`;
}

/** "janeiro" / "January" */
export function monthName(m: number) {
  return df({ month: 'long' }).format(new Date(2026, m, 15));
}

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

let pctFmt: { tag: string; f0: Intl.NumberFormat; f1: Intl.NumberFormat } | null = null;
/** "42%" / "42 %" (fr, de) — the region decides the spacing */
export function pct(v: number) {
  const x = Math.max(0, Math.min(1, v));
  if (!pctFmt || pctFmt.tag !== localeTag()) {
    pctFmt = {
      tag: localeTag(),
      f0: new Intl.NumberFormat(localeTag(), { style: 'percent', maximumFractionDigits: 0 }),
      f1: new Intl.NumberFormat(localeTag(), { style: 'percent', maximumFractionDigits: 1 }),
    };
  }
  return (x < 0.1 && x > 0 ? pctFmt.f1 : pctFmt.f0).format(x);
}

/** Greeting for the time of day (no name: the header shows it below). */
export function partOfDayGreeting() {
  const h = new Date().getHours();
  return h < 5 ? t('format.greetNight') : h < 12 ? t('format.greetMorning') : h < 18 ? t('format.greetAfternoon') : t('format.greetEvening');
}

/** Timestamp n days from now (kept out of render code). */
export function daysFromNow(n: number) {
  return Date.now() + n * 86400000;
}

/** Whole days left until a timestamp (0 when past). */
export function daysUntil(ts: number) {
  return Math.max(0, Math.ceil((ts - Date.now()) / 86400000));
}
