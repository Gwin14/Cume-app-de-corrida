/**
 * Local reminders. Instead of one repeating notification with the same line,
 * we schedule the next 7 days individually so the copy can reference the
 * journey (next checkpoint, streak) — and we reschedule whenever the app
 * opens or an activity is saved. Works in Expo Go (local notifications only).
 */
import * as Notifications from 'expo-notifications';

import { getLandmark } from '@/data/landmarks';
import { seasonLocked } from '@/domain/access';
import { addDays, dayKey, distLabel, fromDayKey, meters, pct as fmtPct } from '@/domain/format';
import { todayActivities } from '@/domain/gamification';
import { nextCheckpointIndex } from '@/domain/journey';
import { activeInstances, countdownLabel, seasonProgress, seasonTitle } from '@/domain/seasons';
import { t } from '@/i18n';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';

const TAG = 'cume-reminder';
const TRIAL_ID = 'cume-trial-end';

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
  const { name, units } = useProfile.getState();
  const cur = j.currentId ? j.journeys[j.currentId] : undefined;
  const l = cur ? getLandmark(cur.id) : undefined;
  const streak = g.streak.current + (dayOffset > 0 ? dayOffset : 0);
  const out: { title: string; body: string }[] = [];

  // A season running out is the strongest nudge: put it first, twice, so it wins the draw more often.
  const when = Date.now() + dayOffset * 86400000;
  for (const inst of activeInstances(when)) {
    if (g.seasons[inst.key] || seasonLocked(inst.season)) continue;
    const sp = seasonProgress(inst, useActivities.getState().items);
    if (sp.done) continue;
    const msg = {
      title: t('notif.season', { title: seasonTitle(inst.season.id), left: countdownLabel(inst.end, when) }),
      body: t('notif.seasonBody', { d: distLabel(sp.remainingKm * 1000, units, 0) }),
    };
    out.push(msg, msg);
  }

  if (l && cur && !cur.completedAt) {
    const next = l.checkpoints[nextCheckpointIndex(l, cur.progress)];
    if (next) {
      out.push({
        title: t('notif.waiting', { name: l.name }),
        body: t('notif.waitingBody', { m: meters(Math.max(0, next.at - cur.progress), units), next: next.name }),
      });
      out.push({
        title: t('notif.nextStop', { name: next.name }),
        body: name ? t('notif.nextStopBodyName', { name }) : t('notif.nextStopBody'),
      });
    }
    out.push({ title: t('notif.pctOf', { pct: fmtPct(cur.progress / l.total), name: l.name }), body: t('notif.pctBody') });
  }
  if (streak > 1) {
    out.push({
      title: t('notif.streak', { days: t('common.days', { count: streak }) }),
      body: t('notif.streakBody'),
    });
  }
  out.push(
    { title: t('notif.climb'), body: name ? t('notif.climbBodyName', { name }) : t('notif.climbBody') },
    { title: t('notif.mountain'), body: t('notif.mountainBody') },
    { title: t('notif.quests'), body: t('notif.questsBody') },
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
          title: t('notif.risk', { days: t('common.days', { count: g.streak.current }) }),
          body: g.oxygen > 0 ? t('notif.riskOxygen') : t('notif.riskNoOxygen'),
          data: { tag: TAG, url: 'cume://run' },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: saver },
      });
    }
  } catch (e) {
    if (__DEV__) console.warn('[cume] reminders unavailable', e);
  }
}

/** One heads-up two days before the free trial turns into a charge (null cancels it). */
export async function scheduleTrialReminder(endsAt: number | null) {
  try {
    await Notifications.cancelScheduledNotificationAsync(TRIAL_ID).catch(() => {});
    if (!endsAt) return;
    const at = endsAt - 2 * 86400000;
    if (at <= Date.now() + 60_000) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.scheduleNotificationAsync({
      identifier: TRIAL_ID,
      content: { title: t('notif.trialEnds'), body: t('notif.trialEndsBody'), data: { url: 'cume://settings' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
    });
  } catch (e) {
    if (__DEV__) console.warn('[cume] trial reminder unavailable', e);
  }
}
