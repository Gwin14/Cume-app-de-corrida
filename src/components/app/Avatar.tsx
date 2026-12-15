import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { useProfile } from '@/store/profile';
import { useColors } from '@/theme';
import { t } from '@/i18n';

/** The user's profile photo, or their initial on a neutral disc. Tap to edit when `onPress` is given. */
export function Avatar({ size = 56, onPress, editable }: { size?: number; onPress?: () => void; editable?: boolean }) {
  const c = useColors();
  const uri = useProfile((s) => s.avatarUri);
  const name = useProfile((s) => s.name);
  const initial = name.trim().charAt(0).toUpperCase();

  const disc = (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: c.elevated, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline, alignItems: 'center', justifyContent: 'center' }}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : initial ? (
        <Txt variant="title2" tone="secondary">
          {initial}
        </Txt>
      ) : (
        <Icon name="person" size={size * 0.5} color={c.tertiaryLabel} />
      )}
    </View>
  );

  if (!onPress) return disc;
  const badge = Math.max(18, size * 0.34);
  return (
    <PressableScale onPress={onPress} haptic="light" accessibilityLabel={uri ? t('misc.avatarChange') : t('misc.avatarAdd')}>
      {disc}
      {editable ? (
        <View style={{ position: 'absolute', right: -2, bottom: -2, width: badge, height: badge, borderRadius: badge / 2, backgroundColor: c.accent, borderWidth: 2, borderColor: c.groupedBackground, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={uri ? 'photo' : 'plus'} size={badge * 0.5} color={c.onAccent} weight="bold" />
        </View>
      ) : null}
    </PressableScale>
  );
}
