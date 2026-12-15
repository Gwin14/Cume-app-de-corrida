import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

import { useProfile } from '@/store/profile';
import { t } from '@/i18n';

const isWeb = process.env.EXPO_OS === 'web';

/** Picker URIs live in the cache and can be wiped, so keep a copy in the app's documents. */
async function persist(asset: ImagePicker.ImagePickerAsset) {
  if (isWeb) return asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : asset.uri;
  const src = new File(asset.uri);
  const dest = new File(Paths.document, `avatar-${Date.now()}.jpg`);
  await src.copy(dest);
  return dest.uri;
}

function removeFile(uri?: string) {
  if (!uri || isWeb || uri.startsWith('data:')) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone — nothing to clean up
  }
}

export async function pickAvatar() {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
    base64: isWeb,
  });
  if (r.canceled || !r.assets[0]) return;
  const uri = await persist(r.assets[0]);
  const prev = useProfile.getState().avatarUri;
  useProfile.getState().set({ avatarUri: uri });
  removeFile(prev);
}

export function removeAvatar() {
  const prev = useProfile.getState().avatarUri;
  useProfile.getState().set({ avatarUri: undefined });
  removeFile(prev);
}

/** Choose / change / remove, as a native sheet. */
export function editAvatar() {
  if (!useProfile.getState().avatarUri) return void pickAvatar();
  if (isWeb) return void pickAvatar();
  Alert.alert(t('services.avatar'), undefined, [
    { text: t('services.avatarPick'), onPress: () => void pickAvatar() },
    { text: t('services.avatarRemove'), style: 'destructive', onPress: removeAvatar },
    { text: t('common.cancel'), style: 'cancel' },
  ]);
}
