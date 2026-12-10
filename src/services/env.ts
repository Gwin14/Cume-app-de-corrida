import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';

/** True inside Expo Go: native-only modules (HealthKit, widgets…) must not load. */
export const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const isIOS = process.env.EXPO_OS === 'ios';
export const isAndroid = process.env.EXPO_OS === 'android';

/** Simulators/emulators have no real GPS — default to the route simulator there. */
export const isSimulator = !Device.isDevice;

/** Safely require an optional native module. Returns null when unavailable. */
export function optionalRequire<T>(load: () => T): T | null {
  if (isExpoGo) return null;
  try {
    return load();
  } catch (e) {
    if (__DEV__) console.warn('[cume] optional native module unavailable', e);
    return null;
  }
}
