/**
 * Landmark copy per language. Portuguese lives next to the geometry in
 * data/landmarks.ts (the source); the other languages are in ./content/<lang>.ts,
 * keyed by landmark id, with checkpoints in the same order as the data.
 *
 * The landmark objects are shared everywhere (lists, engine, widgets), so the
 * text fields are swapped in place when the language changes; the root layout
 * remounts the tree right after, so every screen reads the new copy.
 */
import { LANDMARKS } from '@/data/landmarks';
import type { Landmark } from '@/domain/types';

import de from './content/de';
import en from './content/en';
import es from './content/es';
import fr from './content/fr';
import it from './content/it';
import { getLang, setLang, type Lang } from '.';

export interface LandmarkText {
  name: string;
  place: string;
  blurb: string;
  facts: string[];
  /** [name, fact] per checkpoint, same order as the data */
  cp: [string, string][];
}
export type LandmarkTexts = Record<string, LandmarkText>;

const CONTENT: Record<Exclude<Lang, 'pt'>, LandmarkTexts> = { en, es, fr, de, it };

function snapshot(l: Landmark): LandmarkText {
  return { name: l.name, place: l.place, blurb: l.blurb, facts: [...l.facts], cp: l.checkpoints.map((c) => [c.name, c.fact]) };
}

const PT: LandmarkTexts = Object.fromEntries(LANDMARKS.map((l) => [l.id, snapshot(l)]));

let applied: Lang = 'pt';

function apply(lang: Lang) {
  for (const l of LANDMARKS) {
    const tx = (lang === 'pt' ? undefined : CONTENT[lang][l.id] ?? CONTENT.en[l.id]) ?? PT[l.id];
    l.name = tx.name;
    l.place = tx.place;
    l.blurb = tx.blurb;
    l.facts = tx.facts;
    l.checkpoints.forEach((c, i) => {
      const [name, fact] = tx.cp[i] ?? PT[l.id].cp[i];
      c.name = name;
      c.fact = fact;
    });
  }
  applied = lang;
}

/** Sets the UI language and the landmark copy together. Cheap when unchanged. */
export function applyLanguage(lang: Lang) {
  setLang(lang);
  if (applied !== lang || getLang() !== applied) apply(lang);
}

/** Portuguese copy of a landmark (for tests and fallbacks). */
export function landmarkTextPt(id: string): LandmarkText | undefined {
  return PT[id];
}
