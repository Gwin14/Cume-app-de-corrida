/**
 * Background location task (dev/production builds only). Must be imported at
 * module scope from the root layout so it is defined before the OS wakes us.
 */
import type * as Location from 'expo-location';

import { isExpoGo } from './env';
import { LOCATION_TASK, tracker } from './tracker';

if (!isExpoGo) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager = require('expo-task-manager') as typeof import('expo-task-manager');
    if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
      TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
        if (error || !data?.locations?.length) return;
        tracker.ingest(data.locations);
      });
    }
  } catch (e) {
    if (__DEV__) console.warn('[cume] background location unavailable', e);
  }
}
