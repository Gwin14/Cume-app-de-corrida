/**
 * Keeps the home-screen / lock-screen widget in sync with the journey.
 * No-op in Expo Go.
 */
import { getLandmark } from '@/data/landmarks';
import { distLabel, meters } from '@/domain/format';
import { todayActivities } from '@/domain/gamification';
import { nextCheckpointIndex } from '@/domain/journey';
import { t } from '@/i18n';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import type { JourneyWidgetProps } from '@/widgets/JourneyWidget';

import { isExpoGo, optionalRequire } from './env';

type W = { updateSnapshot: (p: JourneyWidgetProps) => void };
let widget: W | null | undefined;
function getWidget(): W | null {
  if (widget === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy: native module absent in Expo Go
    widget = isExpoGo || process.env.EXPO_OS === 'web' ? null : optionalRequire(() => require('@/widgets/JourneyWidget').default as W);
  }
  return widget;
}

export const widgetsSupported = () => !!getWidget();

const ICON: Record<string, string> = {
  mountain: 'mountain.2.fill',
  building: 'building.2.fill',
  monument: 'building.columns.fill',
  crossing: 'point.topleft.down.to.point.bottomright.curvepath.fill',
};

export function widgetProps(): JourneyWidgetProps {
  const j = useJourney.getState();
  const p = useProfile.getState();
  const g = useGame.getState();
  const cur = j.currentId ? j.journeys[j.currentId] : undefined;
  const l = cur ? getLandmark(cur.id) : undefined;
  const todays = todayActivities(useActivities.getState().items);
  const todayM = todays.reduce((s, a) => s + a.distanceM, 0);
  const todaySec = todays.reduce((s, a) => s + a.durationSec, 0);
  const goal =
    p.dailyGoal.kind === 'distance' ? todayM / p.dailyGoal.value : todaySec / 60 / p.dailyGoal.value;
  const labels = {
    streakLabel: t('common.days', { count: g.streak.current }),
    lPick: t('widget.pickTitle'),
    lTapToOpen: t('widget.tapToOpen'),
    lInlineEmpty: t('widget.inlineEmpty'),
    lTodayGoal: t('widget.todayGoal'),
  };
  const today = p.dailyGoal.kind === 'distance' ? distLabel(todayM, p.units, 1) : t('common.min', { n: Math.round(todaySec / 60) });
  if (!l || !cur || cur.completedAt) {
    return {
      ...labels,
      climbedLine: '',
      streakLine: '',
      landmark: l?.name ?? 'Cume',
      place: '',
      icon: 'mountain.2.fill',
      progress: cur?.completedAt ? 1 : 0,
      climbed: '',
      total: '',
      next: '',
      streak: g.streak.current,
      today,
      goal: Math.min(1, goal),
      empty: true,
    };
  }
  const ni = nextCheckpointIndex(l, cur.progress);
  const next = l.checkpoints[ni];
  const climbed = meters(cur.progress, p.units);
  const total = meters(l.total, p.units);
  return {
    ...labels,
    climbedLine: t('widget.climbedOf', { climbed, total }),
    streakLine: t('widget.streakLine', { climbed, total, days: labels.streakLabel }),
    landmark: l.name,
    place: l.place,
    icon: ICON[l.kind],
    progress: Math.min(1, cur.progress / l.total),
    climbed,
    total,
    next: next ? t('widget.next', { name: next.name, m: meters(Math.max(0, next.at - cur.progress), p.units) }) : '',
    streak: g.streak.current,
    today,
    goal: Math.min(1, goal),
    empty: false,
  };
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function syncWidgets() {
  const w = getWidget();
  if (!w) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      w.updateSnapshot(widgetProps());
    } catch (e) {
      if (__DEV__) console.warn('[cume] widget update failed', e);
    }
  }, 400);
}
