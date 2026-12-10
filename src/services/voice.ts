import * as Speech from 'expo-speech';

import { useProfile } from '@/store/profile';

let lastSpoke = 0;

/** Speak in pt-BR without stepping on itself. */
export function say(text: string, { force = false }: { force?: boolean } = {}) {
  const p = useProfile.getState();
  if (!p.voice.enabled && !force) return;
  const now = Date.now();
  if (now - lastSpoke < 600 && !force) return;
  lastSpoke = now;
  Speech.speak(text, { language: 'pt-BR', rate: 1.02, pitch: 1.0 });
}

export function stopSpeaking() {
  Speech.stop();
}

/** "5:32" -> "5 minutos e 32 segundos" */
export function spokenDuration(sec: number) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} ${h === 1 ? 'hora' : 'horas'}`);
  if (m) parts.push(`${m} ${m === 1 ? 'minuto' : 'minutos'}`);
  if (s || !parts.length) parts.push(`${s} ${s === 1 ? 'segundo' : 'segundos'}`);
  return parts.join(' e ');
}

export function spokenNumber(n: number, decimals = 1) {
  const fixed = n.toFixed(decimals).replace(/\.0+$/, '');
  return fixed.replace('.', ' vírgula ');
}
