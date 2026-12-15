/**
 * Tiny typed i18n. Dictionaries live in ./locales (pt is the source; every other
 * language must have the same shape, so a missing key fails the typecheck).
 *
 * - `t('home.today')` / `t('home.kmLeft', { km: '2,4' })`
 * - plurals: a leaf `{ one, other }` picks by `count` → `t('common.days', { count: 3 })`
 *
 * The active language is module state: the root layout sets it before rendering
 * and remounts the tree when it changes, so plain `t()` calls are always fresh.
 */
import { getLocales } from 'expo-localization';

import de from './locales/de';
import en from './locales/en';
import es from './locales/es';
import fr from './locales/fr';
import it from './locales/it';
import pt from './locales/pt';

export const LANGS = ['pt', 'en', 'es', 'fr', 'de', 'it'] as const;
export type Lang = (typeof LANGS)[number];
export type LangPref = Lang | 'system';

/** Shown in each language's own name, as in iOS settings. */
export const LANG_NAMES: Record<Lang, string> = {
  pt: 'Português',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
};

/** Region used for number/date formats when the device region doesn't fit. */
const DEFAULT_REGION: Record<Lang, string> = { pt: 'BR', en: 'US', es: 'ES', fr: 'FR', de: 'DE', it: 'IT' };

type Plural = { one: string; other: string };
type Leaf = string | Plural;
type Tree = { [k: string]: Leaf | Tree };

/** Same shape as pt, any wording. */
export type Dict = Widen<typeof pt>;
type Widen<T> = T extends string ? string : T extends Plural ? Plural : { [K in keyof T]: Widen<T[K]> };

type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | Plural ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];
export type TKey = Paths<typeof pt>;
export type TParams = Record<string, string | number>;

export const DICTS: Record<Lang, Dict> = { pt, en, es, fr, de, it };

function device() {
  try {
    return getLocales()[0];
  } catch {
    return undefined;
  }
}

function isLang(x: unknown): x is Lang {
  return typeof x === 'string' && (LANGS as readonly string[]).includes(x);
}

/** Device language when supported, else English (pt for Portuguese variants). */
export function deviceLang(): Lang {
  for (const l of safeLocales()) {
    if (isLang(l.languageCode)) return l.languageCode;
  }
  return 'en';
}

function safeLocales() {
  try {
    return getLocales();
  } catch {
    return [];
  }
}

/** ISO 3166 region of the device (Settings › Region), e.g. "BR", "US". */
export function deviceRegion(): string | null {
  return device()?.regionCode?.toUpperCase() ?? null;
}

/** Units the region uses for running (US, Liberia, Myanmar, UK miles). */
export function deviceUnits(): 'metric' | 'imperial' {
  const m = device()?.measurementSystem;
  return m === 'us' || m === 'uk' ? 'imperial' : 'metric';
}

export function resolveLang(pref: LangPref | undefined): Lang {
  return pref && pref !== 'system' && isLang(pref) ? pref : deviceLang();
}

let lang: Lang = deviceLang();
let dict: Dict = DICTS[lang];
let tag = computeTag(lang);
const listeners = new Set<(l: Lang) => void>();

function computeTag(l: Lang) {
  const d = device();
  if (d?.languageCode === l && d.languageTag) return d.languageTag;
  return `${l}-${d?.regionCode ?? DEFAULT_REGION[l]}`;
}

export function getLang(): Lang {
  return lang;
}

/** BCP 47 tag for Intl / speech: language chosen in the app + device region. */
export function localeTag(): string {
  return tag;
}

export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  dict = DICTS[l];
  tag = computeTag(l);
  listeners.forEach((fn) => fn(l));
}

export function onLangChange(fn: (l: Lang) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** fr treats 0 and 1 as singular; the others only 1. */
function pluralOne(n: number) {
  return lang === 'fr' ? Math.abs(n) < 2 : Math.abs(n) === 1;
}

function lookup(d: Dict, key: string): Leaf | undefined {
  let node: Leaf | Tree | undefined = d as unknown as Tree;
  for (const part of key.split('.')) {
    if (!node || typeof node === 'string') return undefined;
    node = (node as Tree)[part];
  }
  return node as Leaf | undefined;
}

let numFmt: Intl.NumberFormat | null = null;
let numFmtTag = '';
function fmtParam(v: string | number) {
  if (typeof v !== 'number') return v;
  if (!numFmt || numFmtTag !== tag) {
    numFmt = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 });
    numFmtTag = tag;
  }
  return numFmt.format(v);
}

export function t(key: TKey, params?: TParams): string {
  let v = lookup(dict, key) ?? lookup(DICTS.en, key) ?? lookup(DICTS.pt, key);
  if (v == null) return key;
  if (typeof v !== 'string') {
    const n = Number(params?.count ?? 0);
    v = pluralOne(n) ? v.one : v.other;
  }
  if (!params) return v;
  return v.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] != null ? String(fmtParam(params[k])) : m));
}

/** For keys built at runtime (achievement ids, season ids…). */
export function tDyn(key: string, params?: TParams): string {
  return t(key as TKey, params);
}

export function hasKey(key: string) {
  return lookup(dict, key) != null;
}
