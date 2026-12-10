/**
 * Live Activity bridge (iOS). A no-op in Expo Go and on Android so the run flow
 * stays identical everywhere.
 */
import type { LiveActivity } from 'expo-widgets';

import { isExpoGo, isIOS, optionalRequire } from './env';
import type { RunActivityProps } from '@/widgets/RunActivity';

export type RunLiveProps = RunActivityProps;

type Factory = { start: (p: RunLiveProps, url?: string) => LiveActivity<RunLiveProps>; getInstances: () => LiveActivity<RunLiveProps>[] };

let factory: Factory | null | undefined;
function F(): Factory | null {
  if (factory === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy: native module absent in Expo Go
    factory = isIOS && !isExpoGo ? optionalRequire(() => require('@/widgets/RunActivity').default as Factory) : null;
  }
  return factory;
}

let current: LiveActivity<RunLiveProps> | null = null;
let lastUpdate = 0;

export const liveActivitiesSupported = () => !!F();

export function startRun(p: RunLiveProps) {
  const f = F();
  if (!f) return;
  try {
    // end stale ones from a previous process
    f.getInstances().forEach((i) => i.end('immediate').catch(() => {}));
    current = f.start(p, 'cume://run');
    lastUpdate = Date.now();
  } catch (e) {
    if (__DEV__) console.warn('[cume] live activity start failed', e);
  }
}

export function updateRun(p: RunLiveProps) {
  if (!current) return;
  const now = Date.now();
  if (now - lastUpdate < 4000) return;
  lastUpdate = now;
  current.update(p).catch(() => {});
}

export function endRun(p: RunLiveProps, immediate = false) {
  if (!current) return;
  const c = current;
  current = null;
  c.end(immediate ? 'immediate' : 'default', p).catch(() => {});
}
