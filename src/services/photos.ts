import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { AssetField, MediaType, Query, getPermissionsAsync, requestPermissionsAsync } from 'expo-media-library';

import type { Activity, ActivityPhoto } from '@/domain/types';
import { uid } from '@/store/storage';

/** Photos taken in the app live here (not in the cache, which iOS may purge). */
function photoDir() {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/**
 * Opens the camera during an activity. Returns the photo with `t` relative to
 * `startedAt`, or null when cancelled / not allowed.
 */
export async function takeActivityPhoto(startedAt: number, at: { lat: number; lng: number } | null): Promise<ActivityPhoto | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('camera-denied');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: false, exif: false });
  if (r.canceled || !r.assets[0]) return null;
  const shot = r.assets[0];
  const id = uid();
  const dest = new File(photoDir(), `${id}.jpg`);
  new File(shot.uri).copySync(dest);
  return {
    id,
    uri: dest.uri,
    t: Date.now() - startedAt,
    lat: at?.lat,
    lng: at?.lng,
    width: shot.width,
    height: shot.height,
    source: 'camera',
  };
}

export function deletePhotoFile(p: ActivityPhoto) {
  if (p.source !== 'camera') return;
  try {
    const f = new File(p.uri);
    if (f.exists) f.delete();
  } catch {}
}

/** ms the activity spans, wall clock (pauses included, like route `t`). */
export function activitySpanMs(a: Activity) {
  const last = a.route?.length ? a.route[a.route.length - 1].t : 0;
  return Math.max(a.durationSec * 1000, last);
}

/**
 * Photos in the library taken while the activity was going on (what the
 * native Camera app shot mid-run), oldest first. Asks for library access.
 */
export async function suggestedPhotos(a: Activity): Promise<ActivityPhoto[] | 'denied'> {
  let perm = await getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await requestPermissionsAsync();
  if (!perm.granted) return 'denied';
  const from = a.startedAt - 60_000;
  const to = a.startedAt + activitySpanMs(a) + 60_000;
  const found = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.IMAGE)
    .gte(AssetField.CREATION_TIME, from)
    .lte(AssetField.CREATION_TIME, to)
    .orderBy(AssetField.CREATION_TIME)
    .limit(60)
    .exeForMetadata();
  const span = activitySpanMs(a);
  return found
    .filter((m) => m.creationTime != null)
    .map((m) => ({
      id: m.id,
      // ph:// identifiers render directly in expo-image
      uri: m.id,
      t: Math.max(0, Math.min(span, (m.creationTime as number) - a.startedAt)),
      width: m.width ?? undefined,
      height: m.height ?? undefined,
      source: 'library' as const,
    }));
}
