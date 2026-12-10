/**
 * Local reminders. Instead of one repeating notification with the same line,
 * we schedule the next 7 days individually so the copy can reference the
 * journey (next checkpoint, streak) — and we reschedule whenever the app
 * opens or an activity is saved. Works in Expo Go (local notifications only).
 */
import * as Notifications from 'expo-notifications';

import { getLandmark } from '@/data/landmarks';
import { addDays, dayKey, fromDayKey, meters } from '@/domain/format';
import { todayActivities } from '@/domain/gamification';
import { nextCheckpointIndex } from '@/domain/journey';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';

const TAG = 'cume-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (!cur.canAskAgain) return false;
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function lines(dayOffset: number): { title: string; body: string }[] {
  const j = useJourney.getState();
  const g = useGame.getState();
  const name = useProfile.getState().name;
  const cur = j.currentId ? j.journeys[j.currentId] : undefined;
  const l = cur ? getLandmark(cur.id) : undefined;
  const streak = g.streak.current + (dayOffset > 0 ? dayOffset : 0);
  const hi = name ? `${name}, ` : '';
  const out: { title: string; body: string }[] = [];

  if (l && cur && !cur.completedAt) {
    const next = l.checkpoints[nextCheckpointIndex(l, cur.progress)];
    if (next) {
      out.push({
        title: `${l.name} está te esperando`,
        body: `Faltam ${meters(Math.max(0, next.at - cur.progress))} até ${next.name}. Bora?`,
      });
      out.push({
        title: `Próxima parada: ${next.name}`,
        body: `${hi}uma volta no quarteirão já te deixa mais perto.`,
      });
    }
    const pct = Math.round((cur.progress / l.total) * 100);
    out.push({ title: `${pct}% de ${l.name}`, body: 'Cada passo de hoje conta lá em cima.' });
  }
  if (streak > 1) {
    out.push({
      title: `${streak} dias seguidos`,
      body: 'Não deixa a sequência esfriar — 10 minutos resolvem.',
    });
  }
  out.push(
    { title: 'Hora de subir', body: `${hi}seu tênis está olhando pra você.` },
    { title: 'A montanha não vai se escalar sozinha', body: 'Que tal um trote leve hoje?' },
    { title: 'Missões do dia liberadas', body: 'Três missões novas te esperando no Cume.' },
  );
  return out;
}

/** Reschedules the next 7 reminders (and today's streak-saver, if needed). */
export async function rescheduleReminders() {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => (n.content.data as { tag?: string } | undefined)?.tag === TAG)
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    const p = useProfile.getState();
    if (!p.reminder.enabled) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;

    const now = new Date();
    const movedToday = todayActivities(useActivities.getState().items).length > 0;
    const seed = Number(dayKey(now).replace(/-/g, ''));

    for (let d = 0; d < 7; d++) {
      const day = fromDayKey(addDays(dayKey(now), d));
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), p.reminder.hour, p.reminder.minute);
      if (at.getTime() <= now.getTime() + 60_000) continue;
      if (d === 0 && movedToday) continue;
      const msg = pick(lines(d), seed + d * 7);
      await Notifications.scheduleNotificationAsync({
        content: { title: msg.title, body: msg.body, data: { tag: TAG, url: 'cume://' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    }

    // Streak saver: 20:30 today if the streak is alive and nothing logged yet.
    const g = useGame.getState();
    const saver = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 20, 30);
    if (!movedToday && g.streak.current > 0 && saver.getTime() > now.getTime() + 60_000) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Sua sequência de ${g.streak.current} dias está em risco`,
          body: g.oxygen > 0 ? 'Você tem cilindro de oxigênio, mas que tal guardar ele? 10 min já salvam o dia.' : 'Ainda dá tempo: 10 minutos de caminhada salvam o dia.',
          data: { tag: TAG, url: 'cume://run' },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: saver },
      });
    }
  } catch (e) {
    if (__DEV__) console.warn('[cume] reminders unavailable', e);
  }
}
