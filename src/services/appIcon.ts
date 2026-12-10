/**
 * Home-screen icon switching (expo-alternate-app-icons).
 * iOS uses Icon Composer `.icon` bundles (assets/icons/*.icon), Android adaptive PNGs.
 * No-op in Expo Go and on web.
 */
import { isExpoGo, optionalRequire } from './env';

export type AppIconId = 'default' | 'Cume2';

export const APP_ICONS: { id: AppIconId; name: string; preview: number }[] = [
  { id: 'default', name: 'Cume', preview: require('../../assets/images/icon.png') },
  { id: 'Cume2', name: 'Noir', preview: require('../../assets/icons/icon-cume2.png') },
];

type M = {
  supportsAlternateIcons: boolean;
  setAlternateAppIcon: (name: string | null) => Promise<string | null>;
  getAppIconName: () => string | null;
};
let mod: M | null | undefined;
function getModule(): M | null {
  if (mod === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy: native module absent in Expo Go
    mod = isExpoGo || process.env.EXPO_OS === 'web' ? null : optionalRequire(() => require('expo-alternate-app-icons') as M);
  }
  return mod;
}

export const appIconSupported = () => !!getModule()?.supportsAlternateIcons;

export function currentAppIcon(): AppIconId {
  const name = getModule()?.getAppIconName();
  return name === 'Cume2' ? 'Cume2' : 'default';
}

export async function setAppIcon(id: AppIconId): Promise<boolean> {
  const m = getModule();
  if (!m?.supportsAlternateIcons) return false;
  try {
    await m.setAlternateAppIcon(id === 'default' ? null : id);
    return true;
  } catch {
    return false;
  }
}
