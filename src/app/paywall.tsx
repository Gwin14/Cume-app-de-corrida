import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import Animated, { Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentTitle, Annotation, Button, Icon, Kicker, Photo, PressableScale, Scribble, Txt } from '@/components/ui';
import type { IconName } from '@/components/ui/Icon';
import { CATALOG, getLandmark } from '@/data/landmarks';
import { landmarkPhoto, PHOTOS } from '@/data/photos';
import { SEASONS } from '@/data/seasons';
import { FREE_COUNT, PRO_COUNT } from '@/domain/access';
import { meters } from '@/domain/format';
import { localeTag, t, tDyn } from '@/i18n';
import { ensureNotificationPermission, scheduleTrialReminder } from '@/services/notifications';
import { afterPaywall, loadOffering, privacyUrl, purchase, restore, TERMS_URL, trialDays, type ProTrigger } from '@/services/pro';
import { usePro } from '@/store/pro';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { easeOut, radius, space, useColors } from '@/theme';

const W72 = 'rgba(255,255,255,0.72)';

const HERO: Record<ProTrigger, number> = {
  summit: PHOTOS.heroRidge,
  season: PHOTOS.peak,
  video: PHOTOS.run,
  analysis: PHOTOS.stairs,
  expedition: PHOTOS.ridges,
  onboarding: landmarkPhoto({ id: 'everest', kind: 'mountain' }),
  settings: PHOTOS.heroRidge,
};

type FeatureId = 'summits' | 'seasons' | 'video' | 'analysis' | 'expedition';
const FEATURES: { id: FeatureId; mark: string; match?: ProTrigger }[] = [
  { id: 'summits', mark: `+${PRO_COUNT}`, match: 'summit' },
  { id: 'seasons', mark: `${SEASONS.length}/${SEASONS.length}`, match: 'season' },
  { id: 'video', mark: '3D', match: 'video' },
  { id: 'analysis', mark: 'Z5', match: 'analysis' },
  { id: 'expedition', mark: '×∞', match: 'expedition' },
];

/** The most wanted Pro summits drift by under the plans. */
const PARADE = ['everest', 'fuji', 'matterhorn', 'burj', 'piramide', 'montblanc', 'empire', 'aconcagua', 'etna', 'skytree']
  .map((id) => getLandmark(id))
  .filter((l) => !!l);
const TILE = 112;
const GAP = space.m;

function Parade() {
  const units = useProfile((s) => s.units);
  const reduce = useReducedMotion();
  const loop = PARADE.length * (TILE + GAP);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!reduce) x.set(withRepeat(withTiming(-loop, { duration: PARADE.length * 3600, easing: Easing.linear }), -1, false));
  }, [x, loop, reduce]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const tiles = reduce ? PARADE : [...PARADE, ...PARADE];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ marginHorizontal: -space.l, overflow: 'hidden' }}>
      <Animated.View style={[{ flexDirection: 'row', gap: GAP, paddingLeft: space.l, width: tiles.length * (TILE + GAP) + space.l }, style]}>
        {tiles.map((l, i) => (
          <View key={`${l.id}${i}`} style={styles.tile}>
            <Photo source={landmarkPhoto(l)} style={StyleSheet.absoluteFill} fade={0.95} fadeFrom={0.3} />
            <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, gap: 1 }}>
              <Txt variant="footnote" rounded weight="700" tone="white" numberOfLines={1}>
                {l.name}
              </Txt>
              <Txt mono variant="caption2" tone="accent" numberOfLines={1}>
                {meters(l.total, units)}
              </Txt>
            </View>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

function perMonthPrice(p: PurchasesPackage) {
  if (p.product.pricePerMonthString) return p.product.pricePerMonthString;
  try {
    return new Intl.NumberFormat(localeTag(), { style: 'currency', currency: p.product.currencyCode }).format(p.product.price / 12);
  } catch {
    return `${p.product.currencyCode} ${(p.product.price / 12).toFixed(2)}`;
  }
}

function PlanCard({ on, onPress, label, children }: { on: boolean; onPress: () => void; label: string; children: ReactNode }) {
  const c = useColors();
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      scaleTo={0.985}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={{
        flex: 1,
        padding: space.l,
        borderRadius: radius.card,
        borderCurve: 'continuous',
        backgroundColor: on ? '#161A08' : c.card,
        borderWidth: 1.5,
        borderColor: on ? c.accent : 'rgba(255,255,255,0.1)',
      }}
    >
      {children}
    </PressableScale>
  );
}

function Radio({ on }: { on: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 0 : 1.5, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: on ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {on ? <Icon name="check" size={11} color={c.onAccent} weight="bold" /> : null}
    </View>
  );
}

export default function Paywall() {
  const { from: rawFrom, landmark } = useLocalSearchParams<{ from?: ProTrigger; landmark?: string }>();
  const from: ProTrigger = rawFrom && rawFrom in HERO ? rawFrom : 'settings';
  const l = getLandmark(landmark);
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const offering = usePro((s) => s.offering);
  const eligible = usePro((s) => s.trialEligible);
  const [loading, setLoading] = useState(!offering);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const [pick, setPick] = useState<'ANNUAL' | 'MONTHLY' | 'LIFETIME'>('ANNUAL');

  const { annual, monthly, lifetime } = useMemo(() => {
    const all = offering?.availablePackages ?? [];
    const by = (type: string) => all.find((p) => p.packageType === type);
    return { annual: by('ANNUAL'), monthly: by('MONTHLY'), lifetime: by('LIFETIME') };
  }, [offering]);
  const selected = { ANNUAL: annual, MONTHLY: monthly, LIFETIME: lifetime }[pick] ?? annual ?? monthly ?? lifetime;
  const days = selected && eligible[selected.product.identifier] !== false ? trialDays(selected) : 0;
  const annualDays = annual && eligible[annual.product.identifier] !== false ? trialDays(annual) : 0;
  const save = annual && monthly ? Math.round((1 - annual.product.price / (monthly.product.price * 12)) * 100) : 0;

  useEffect(() => {
    const { set } = usePro.getState();
    set({ paywallOpen: true });
    Purchases.trackCustomPaywallImpression({ paywallId: `cume-${from}` }).catch(() => {});
    return () => set({ paywallOpen: false });
  }, [from]);

  const load = () => loadOffering().finally(() => setLoading(false));
  useEffect(() => {
    if (!offering) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  // slow push-in on the photo, like the climb is about to start
  const zoom = useSharedValue(reduce ? 1 : 1.14);
  useEffect(() => {
    if (!reduce) zoom.set(withTiming(1, { duration: 3200, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
  }, [zoom, reduce]);
  const zoomStyle = useAnimatedStyle(() => ({ transform: [{ scale: zoom.get() }] }));

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const finish = (title: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    afterPaywall(() => toast({ icon: 'crown', title, message: t('pro.welcomeMsg', { n: PRO_COUNT }) }));
    close();
  };

  const buy = async () => {
    if (!selected || busy) return;
    setBusy('buy');
    const res = await purchase(selected);
    setBusy(null);
    if (res.outcome === 'purchased') {
      finish(t('pro.welcome'));
      // the timeline promises a heads-up before the first charge
      const { inTrial, willRenew, expiresAt } = usePro.getState();
      if (inTrial && willRenew && (await ensureNotificationPermission())) scheduleTrialReminder(expiresAt);
    } else if (res.outcome === 'pending') Alert.alert(t('pro.pending'), t('pro.pendingMsg'));
    else if (res.outcome === 'failed') Alert.alert(t('pro.failed'), t('pro.tryAgain'));
  };

  const doRestore = async () => {
    if (busy) return;
    setBusy('restore');
    const res = await restore();
    setBusy(null);
    if (res === 'restored') finish(t('pro.restored'));
    else if (res === 'nothing') Alert.alert(t('pro.nothing'), t('pro.nothingMsg'));
    else Alert.alert(t('pro.restoreError'), t('pro.tryAgain'));
  };

  const open = (url: string) => WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });

  // a summit pitch without its summit (old link) falls back to the general one
  const pitch = from === 'summit' && !l ? 'settings' : from;
  const words = { name: l?.name ?? '', n: PRO_COUNT, others: PRO_COUNT - 1, free: FREE_COUNT };
  const features = [...FEATURES].sort((a, b) => Number(b.match === from) - Number(a.match === from));

  const isLife = selected?.packageType === 'LIFETIME';
  const isYear = selected?.packageType === 'ANNUAL';
  const price = selected?.product.priceString ?? '';
  const cta = isLife ? t('pro.cta.lifetime') : days ? t('pro.cta.trial', { days }) : t('pro.cta.subscribe');
  const fine = !selected
    ? ''
    : isLife
      ? t('pro.fine.lifetime', { price })
      : isYear
        ? days
          ? t('pro.fine.trialYearly', { days, price })
          : t('pro.fine.yearly', { price })
        : t('pro.fine.monthly', { price });

  const heroH = Math.round(Math.min(460, height * 0.5));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <StatusBar style="light" />
      <ScrollView contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space.xxl }}>
        <View style={{ height: heroH, overflow: 'hidden' }}>
          <Animated.View style={[StyleSheet.absoluteFill, zoomStyle]}>
            <Photo source={l ? landmarkPhoto(l) : HERO[from]} style={StyleSheet.absoluteFill} fade={1} fadeFrom={0.22} top={0.5} />
          </Animated.View>
          <Animated.View pointerEvents="none" entering={FadeIn.duration(400).delay(700)} style={{ position: 'absolute', top: insets.top + 52, right: space.xl, alignItems: 'flex-end' }}>
            <Annotation rotate={-6}>{t('pro.note')}</Annotation>
            <Scribble kind="swoosh" width={96} height={30} stroke={9} delay={900} duration={700} />
          </Animated.View>
          <View style={{ position: 'absolute', left: space.l, right: space.l, bottom: space.l, gap: space.s }}>
            <Animated.View entering={FadeInDown.duration(460).easing(easeOut)}>
              <Kicker tone="white">Cume Pro</Kicker>
            </Animated.View>
            <Animated.View entering={FadeInDown.duration(460).easing(easeOut).delay(70)}>
              <AccentTitle text={tDyn(`pro.headline.${pitch}`, words)} variant="hero" />
            </Animated.View>
            <Animated.View entering={FadeInDown.duration(460).easing(easeOut).delay(140)}>
              <Txt variant="subhead" style={{ color: W72 }}>
                {tDyn(`pro.sub.${pitch}`, words)}
              </Txt>
            </Animated.View>
          </View>
        </View>

        <View style={{ paddingHorizontal: space.l, gap: space.xxl }}>
          {/* plans */}
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={c.accent} />
            </View>
          ) : !selected ? (
            <View style={styles.center}>
              <Txt variant="subhead" tone="secondary" align="center">
                {t('pro.unavailable')}
              </Txt>
              <Button
                label={t('pro.retry')}
                variant="secondary"
                size="md"
                full={false}
                onPress={() => {
                  setLoading(true);
                  load();
                }}
              />
            </View>
          ) : (
            <Animated.View entering={FadeInDown.duration(460).easing(easeOut).delay(200)} accessibilityRole="radiogroup" style={{ gap: space.m }}>
              {annual ? (
                <View style={{ flexDirection: 'row' }}>
                  <PlanCard on={selected === annual} onPress={() => setPick('ANNUAL')} label={`${t('pro.plans.yearly')}, ${annual.product.priceString} ${t('pro.plans.perYear')}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                      <Radio on={selected === annual} />
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                          <Txt variant="title3">{t('pro.plans.yearly')}</Txt>
                          {save > 0 ? (
                            <View style={{ paddingHorizontal: 7, height: 20, borderRadius: radius.pill, backgroundColor: c.accent, justifyContent: 'center' }}>
                              <Txt mono variant="caption2" weight="700" tone="onAccent">
                                {t('pro.plans.save', { pct: `${save}%` })}
                              </Txt>
                            </View>
                          ) : null}
                        </View>
                        <Txt variant="footnote" tone="secondary">
                          {annualDays ? t('pro.plans.trial', { days: annualDays }) : t('pro.plans.equals', { price: perMonthPrice(annual) })}
                        </Txt>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 1 }}>
                        <Txt variant="statM">{annual.product.priceString}</Txt>
                        <Txt variant="caption" tone="secondary">
                          {t('pro.plans.perYear')}
                        </Txt>
                      </View>
                    </View>
                    {annualDays ? (
                      <Txt variant="caption" tone="tertiary" style={{ marginTop: space.s, marginLeft: 22 + space.m }}>
                        {t('pro.plans.equals', { price: perMonthPrice(annual) })}
                      </Txt>
                    ) : null}
                  </PlanCard>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: space.m }}>
                {(
                  [
                    ['MONTHLY', monthly, t('pro.plans.monthly'), t('pro.plans.perMonth')],
                    ['LIFETIME', lifetime, t('pro.plans.lifetime'), t('pro.plans.once')],
                  ] as const
                ).map(([id, p, name, per]) =>
                  p ? (
                    <PlanCard key={id} on={selected === p} onPress={() => setPick(id)} label={`${name}, ${p.product.priceString} ${per}`}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.m }}>
                        <Txt variant="headline" rounded>
                          {name}
                        </Txt>
                        <Radio on={selected === p} />
                      </View>
                      <Txt variant="statM" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 20, lineHeight: 24 }}>
                        {p.product.priceString}
                      </Txt>
                      <Txt variant="caption" tone="secondary">
                        {per}
                      </Txt>
                    </PlanCard>
                  ) : null,
                )}
              </View>
            </Animated.View>
          )}

          {/* what the trial does, day by day */}
          {days && isYear ? (
            <Animated.View entering={FadeIn.duration(260)} layout={LinearTransition.duration(260)}>
              {(
                [
                  ['check', t('pro.timeline.today'), t('pro.timeline.todayBody')],
                  ['bell', t('pro.timeline.day', { n: Math.max(1, days - 2) }), t('pro.timeline.remindBody')],
                  ['flag', t('pro.timeline.day', { n: days }), t('pro.timeline.chargeBody', { price })],
                ] as [IconName, string, string][]
              ).map(([icon, title, body], i, a) => (
                <View key={icon} style={{ flexDirection: 'row', gap: space.m }}>
                  <View style={{ alignItems: 'center', width: 30 }}>
                    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: i === 0 ? c.accent : c.elevated, borderWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={icon} size={12} color={i === 0 ? c.onAccent : '#FFFFFF'} weight="bold" />
                    </View>
                    {i < a.length - 1 ? <View style={{ flex: 1, width: 2, minHeight: 14, backgroundColor: i === 0 ? c.accent : c.gray4 }} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 1, paddingTop: 4, paddingBottom: i < a.length - 1 ? space.l : 0 }}>
                    <Txt variant="subhead" weight="600">
                      {title}
                    </Txt>
                    <Txt variant="footnote" tone="secondary">
                      {body}
                    </Txt>
                  </View>
                </View>
              ))}
            </Animated.View>
          ) : null}

          {/* what opens */}
          <View style={{ gap: space.l }}>
            <Kicker>{t('pro.whatYouGet')}</Kicker>
            <Parade />
            <View>
              {features.map((f, i) => (
                <View key={f.id} style={{ flexDirection: 'row', gap: space.l, paddingVertical: space.l, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.separator }}>
                  <Txt variant="statM" tone="accent" style={{ width: 58 }} numberOfLines={1} adjustsFontSizeToFit>
                    {f.mark}
                  </Txt>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Txt variant="title3">{t(`pro.features.${f.id}.title`)}</Txt>
                    <Txt variant="footnote" tone="secondary">
                      {t(`pro.features.${f.id}.body`, { n: CATALOG.length })}
                    </Txt>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View style={{ gap: space.s, padding: space.l, borderRadius: radius.card, borderCurve: 'continuous', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderStyle: 'dashed' }}>
            <Kicker>{t('pro.alwaysTitle')}</Kicker>
            <Txt variant="footnote" tone="secondary">
              {t('pro.always', { free: FREE_COUNT })}
            </Txt>
          </View>
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.m), gap: space.s, backgroundColor: c.background, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.separator }}>
        <Button label={cta} arrow haptic="medium" loading={busy === 'buy'} disabled={!selected || busy === 'restore'} onPress={buy} />
        {fine ? (
          <Txt variant="caption" tone="secondary" align="center">
            {fine}
          </Txt>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.l }}>
          {(
            [
              [busy === 'restore' ? t('pro.restoring') : t('pro.restore'), doRestore],
              [t('pro.terms'), () => open(TERMS_URL)],
              [t('pro.privacy'), () => open(privacyUrl())],
            ] as const
          ).map(([label, fn]) => (
            <PressableScale key={label} onPress={fn} hitSlop={12} accessibilityLabel={label}>
              <Txt variant="caption" tone="secondary" style={{ textDecorationLine: 'underline' }}>
                {label}
              </Txt>
            </PressableScale>
          ))}
        </View>
      </View>

      <PressableScale
        onPress={close}
        accessibilityLabel={t('common.close')}
        hitSlop={12}
        scaleTo={0.9}
        style={{ position: 'absolute', top: insets.top + space.s, left: space.l, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(5,5,5,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="close" size={13} color="#FFFFFF" weight="bold" />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: TILE, height: 148, borderRadius: radius.tile, borderCurve: 'continuous', overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.m, minHeight: 190 },
});
