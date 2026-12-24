import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { t } from '@/i18n';
import { showPaywall, type ProTrigger } from '@/services/pro';
import { radius, space, useColors } from '@/theme';

/** Says what is behind the lock, in one line, and opens the paywall on it. */
export function ProLock({ text, from }: { text: string; from: ProTrigger }) {
  const c = useColors();
  return (
    <PressableScale
      onPress={() => showPaywall(from)}
      haptic="light"
      scaleTo={0.98}
      accessibilityLabel={`${text}. ${t('pro.see')}`}
      style={{
        alignSelf: 'stretch',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        padding: space.m,
        borderRadius: radius.tile,
        borderCurve: 'continuous',
        backgroundColor: c.elevated,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.hairline,
      }}
    >
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="lock" size={14} color={c.onAccent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="footnote" tone="secondary">
          {text}
        </Txt>
        <Txt variant="footnote" weight="600" tone="accent">
          {t('pro.see')}
        </Txt>
      </View>
      <Icon name="chevronRight" size={12} color={c.tertiaryLabel} weight="bold" />
    </PressableScale>
  );
}

/** Small "PRO" tag for cards and rows. */
export function ProTag() {
  const c = useColors();
  return (
    <View style={{ height: 20, paddingHorizontal: 7, borderRadius: radius.pill, backgroundColor: c.accent, justifyContent: 'center' }}>
      <Txt variant="label" tone="onAccent" style={{ fontSize: 10, letterSpacing: 0.6 }}>
        PRO
      </Txt>
    </View>
  );
}
