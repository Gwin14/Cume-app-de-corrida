/**
 * Formatting like a product, not a database. pt-BR conventions
 * (comma decimals, dot thousands), with a km/mi switch.
 */

export type Units = 'metric' | 'imperial';

const MI = 1609.344;
const FT = 0.3048;

function group(intStr: string) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 1234.5 -> "1.234,5" ; trims trailing zeros */
export function num(n: number, decimals = 0, trim = true): string {
  if (!isFinite(n)) return '–';
  const neg = n < 0;
  const fixed = Math.abs(n).toFixed(decimals);
  let [i, d] = fixed.split('.');
  if (d && trim) d = d.replace(/0+$/, '');
  const out = group(i) + (d ? ',' + d : '');
  return neg ? '-' + out : out;
}

/** compact: 1,4 mil / 38 mil / 1,2 mi */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return num(n / 1e6, 1) + ' mi';
  if (a >= 1e4) return num(n / 1e3, 0) + ' mil';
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
    const ft = m / FT;
    if (ft < 5280 * 2) return `${num(ft)} ft`;
    return `${num(m / MI, 1)} mi`;
  }
  if (m < 10000) return `${num(m)} m`;
  return `${num(m / 1000, m < 100000 ? 1 : 0)} km`;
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

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WEEKDAYS_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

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

export function weekdayShort(d: Date) {
  return WEEKDAYS_SHORT[d.getDay()];
}

export function weekday(d: Date) {
  return WEEKDAYS[d.getDay()];
}

export function shortDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function time(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "Hoje, 07:12" · "Ontem, 18:40" · "terça, 07:12" · "3 mar, 07:12" */
export function relativeDay(ts: number): string {
  const today = dayKey();
  const key = dayKey(ts);
  const diff = daysBetween(key, today);
  const t = time(ts);
  if (diff === 0) return `Hoje, ${t}`;
  if (diff === 1) return `Ontem, ${t}`;
  if (diff < 7) return `${capitalize(weekday(new Date(ts)))}, ${t}`;
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${sameYear ? '' : ' ' + d.getFullYear()}, ${t}`;
}

export function monthName(m: number) {
  return ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][m];
}

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function pct(v: number) {
  return `${num(Math.max(0, Math.min(1, v)) * 100, v < 0.1 && v > 0 ? 1 : 0)}%`;
}

export function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

export function partOfDayGreeting(name?: string) {
  const h = new Date().getHours();
  const g = h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  return name ? `${g}, ${name}` : g;
}

/** Timestamp n days from now (kept out of render code). */
export function daysFromNow(n: number) {
  return Date.now() + n * 86400000;
}

/** Whole days left until a timestamp (0 when past). */
export function daysUntil(ts: number) {
  return Math.max(0, Math.ceil((ts - Date.now()) / 86400000));
}
