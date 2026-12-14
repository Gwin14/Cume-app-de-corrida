import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { useColors } from '@/theme';

/** A group member's photo, or their initial. */
export function MemberAvatar({ name, uri, size = 36, ring }: { name: string; uri?: string; size?: number; ring?: boolean }) {
  const c = useColors();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: c.elevated,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 2 : StyleSheet.hairlineWidth,
        borderColor: ring ? c.accent : c.hairline,
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <Txt variant="headline" tone="secondary" style={{ fontSize: size * 0.42 }}>
          {(name.trim().charAt(0) || '?').toUpperCase()}
        </Txt>
      )}
    </View>
  );
}
