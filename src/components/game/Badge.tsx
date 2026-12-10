import { View } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import type { Achievement } from '@/domain/gamification';
import { space, useColors } from '@/theme';

/** Achievement medallion: accent ring when unlocked, quiet grey when locked. */
export function Badge({ a, unlocked, size = 64, showTitle = true }: { a: Achievement; unlocked: boolean; size?: number; showTitle?: boolean }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', gap: space.s, width: size + 20 }} accessibilityLabel={`${a.title}${unlocked ? ', desbloqueada' : ', bloqueada'}`}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: unlocked ? c.accent : c.tertiaryFill,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: unlocked ? 4 : 0,
          borderColor: unlocked ? (c.scheme === 'dark' ? '#5A2412' : '#FFD9C9') : 'transparent',
        }}
      >
        <Icon name={unlocked ? a.icon : 'lock'} size={size * (unlocked ? 0.42 : 0.32)} color={unlocked ? '#FFFFFF' : c.gray2} />
      </View>
      {showTitle ? (
        <Txt variant="caption" weight="600" align="center" numberOfLines={2} tone={unlocked ? 'label' : 'secondary'}>
          {a.title}
        </Txt>
      ) : null}
    </View>
  );
}
