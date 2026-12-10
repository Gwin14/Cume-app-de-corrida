import { requireOptionalNativeModule } from 'expo';

/** Region of the window to keep, in points. */
export interface RecordRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  /** output width in pixels; the height follows the region's aspect */
  outputWidth?: number;
}

interface ScreenRecorderNative {
  isAvailable(): boolean;
  startAsync(region: RecordRegion): Promise<void>;
  /** resolves with the file:// URI of the MP4 */
  stopAsync(): Promise<string>;
  cancelAsync(): Promise<void>;
}

// local module in /modules/screen-recorder (iOS, ReplayKit). Missing in Expo Go,
// on Android and on web: callers fall back to the static image.
const native = requireOptionalNativeModule<ScreenRecorderNative>('ScreenRecorder');

export const screenRecorder = {
  available: (() => {
    try {
      return !!native?.isAvailable();
    } catch {
      return false;
    }
  })(),
  start: (region: RecordRegion) => native!.startAsync(region),
  stop: () => native!.stopAsync(),
  cancel: () => native?.cancelAsync() ?? Promise.resolve(),
};
