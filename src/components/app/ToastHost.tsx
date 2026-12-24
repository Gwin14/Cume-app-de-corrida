import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOutUp, SlideInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { useUI } from '@/store/ui';
import { easeOut, radius, space, useColors } from '@/theme';

/** One transient banner at a time, under the Dynamic Island. */
export function ToastHost() {
  const t = useUI((s) => s.toast);
  const hide = useUI((s) => s.hide);
  const insets = useSafeAreaInsets();
  const c = useColors();

  useEffect(() => {
    if (!t) return;
    const id = setTimeout(hide, 3600);
    return () => clearTimeout(id);
  }, [t, hide]);

  if (!t) return null;
  const banner = (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 6, alignItems: 'center' }]}>
      <Animated.View key={t.id} entering={SlideInUp.duration(300).easing(easeOut)} exiting={FadeOutUp.duration(180)}>
        <PressableScale
          haptic={t.href ? 'light' : false}
          onPress={() => {
            hide();
            if (t.href) router.push(t.href as never);
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.m,
            paddingVertical: space.m,
            paddingLeft: space.m,
            paddingRight: space.l,
            borderRadius: radius.pill,
            borderCurve: 'continuous',
            backgroundColor: '#161616', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
            boxShadow: '0 8px 28px rgba(0,0,0,0.16)',
            maxWidth: 380,
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: t.tone === 'neutral' ? c.tertiaryFill : c.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={t.icon ?? 'checkCircle'} size={17} color={t.tone === 'neutral' ? c.label : c.onAccent} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <Txt variant="subhead" weight="600" numberOfLines={1}>
              {t.title}
            </Txt>
            {t.message ? (
              <Txt variant="footnote" tone="secondary" numberOfLines={2}>
                {t.message}
              </Txt>
            ) : null}
          </View>
        </PressableScale>
      </Animated.View>
    </View>
  );
  // native modals (replay, share, new expedition) are drawn over the root view: on iOS the
  // banner needs its own layer, otherwise it plays out underneath, unseen
  if (process.env.EXPO_OS !== 'ios') return banner;
  return <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{banner}</FullWindowOverlay>;
}
