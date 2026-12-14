import { localeTag } from '.';

/** "🇧🇷" for "BR" */
export function flag(region: string) {
  return region
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
}

type DisplayNames = { of(code: string): string | undefined };
type DisplayNamesCtor = new (locales: string, opts: { type: 'region' }) => DisplayNames;

/** "🇧🇷 Brasil" when the engine knows region names, else "🇧🇷 BR". */
export function regionDisplayName(region: string) {
  let name: string | undefined;
  try {
    const Ctor = (Intl as unknown as { DisplayNames?: DisplayNamesCtor }).DisplayNames;
    if (Ctor) name = new Ctor(localeTag(), { type: 'region' }).of(region);
  } catch {
    name = undefined;
  }
  return `${flag(region)} ${name ?? region}`;
}
