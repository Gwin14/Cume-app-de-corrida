import { StyleSheet, View } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import type { Achievement } from '@/domain/gamification';
import { space, useColors } from '@/theme';
import { t } from '@/i18n';

/** Achievement medal: volt disc + halo when unlocked, an outlined ghost when locked. */
export function Badge({ a, unlocked, size = 64, showTitle = true }: { a: Achievement; unlocked: boolean; size?: number; showTitle?: boolean }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', gap: space.s, width: size + 20 }} accessibilityLabel={unlocked ? t('misc.badgeOn', { title: a.title }) : t('misc.badgeOff', { title: a.title })}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: unlocked ? 1 : StyleSheet.hairlineWidth,
          borderColor: unlocked ? 'rgba(212,255,58,0.35)' : 'rgba(255,255,255,0.2)',
          borderStyle: unlocked ? 'solid' : 'dashed',
        }}
      >
        <View
          style={{
            width: size - 10,
            height: size - 10,
            borderRadius: (size - 10) / 2,
            backgroundColor: unlocked ? c.accent : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: unlocked ? '0 0 22px rgba(212,255,58,0.35)' : undefined,
          }}
        >
          <Icon name={unlocked ? a.icon : 'lock'} size={size * (unlocked ? 0.4 : 0.28)} color={unlocked ? c.onAccent : c.gray2} />
        </View>
      </View>
      {showTitle ? (
        <Txt variant="caption" weight="600" align="center" numberOfLines={2} tone={unlocked ? 'label' : 'tertiary'}>
          {a.title}
        </Txt>
      ) : null}
    </View>
  );
}
