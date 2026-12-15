import * as Speech from 'expo-speech';

import { num } from '@/domain/format';
import { localeTag, t } from '@/i18n';
import { useProfile } from '@/store/profile';

let lastSpoke = 0;

/** Speak in the app's language (with the device's region accent) without stepping on itself. */
export function say(text: string, { force = false }: { force?: boolean } = {}) {
  const p = useProfile.getState();
  if (!p.voice.enabled && !force) return;
  const now = Date.now();
  if (now - lastSpoke < 600 && !force) return;
  lastSpoke = now;
  Speech.speak(text, { language: localeTag(), rate: 1.02, pitch: 1.0 });
}

export function stopSpeaking() {
  Speech.stop();
}

/** "5:32" -> "5 minutos e 32 segundos" / "5 minutes and 32 seconds" */
export function spokenDuration(sec: number) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts: string[] = [];
  if (h) parts.push(t('voice.hours', { count: h }));
  if (m) parts.push(t('voice.minutes', { count: m }));
  if (s || !parts.length) parts.push(t('voice.seconds', { count: s }));
  return parts.join(t('voice.and'));
}

/** Number written the local way ("5,2" / "5.2"); speech engines read it in their language. */
export function spokenNumber(n: number, decimals = 1) {
  return num(n, decimals);
}
