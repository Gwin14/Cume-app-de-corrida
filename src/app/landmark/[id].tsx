import { router, useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkScene } from '@/components/three/LandmarkScene';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Annotation, ArrowButton, Button, Card, DotGrid, Icon, Kicker, Photo, PressableScale, ProgressBar, SectionHeader, Stat, Txt } from '@/components/ui';
import { getLandmark, kindLabel } from '@/data/landmarks';
import { summitIncluded, useSummitLock } from '@/domain/access';
import { seasonForLandmark } from '@/domain/seasons';
import { isNear } from '@/domain/region';
import { expeditionsSupported } from '@/services/cloudGroups';
import { t } from '@/i18n';
import { hasLandmarkPhoto, landmarkPhoto } from '@/data/photos';
import { startJourney } from '@/domain/engine';
import { distLabel, meters, pct, shortDate } from '@/domain/format';
import { difficulty, etaLabel, isVertical, journeyKm, kmForUnits, nextCheckpointIndex } from '@/domain/journey';
import { showPaywall } from '@/services/pro';
import { shareChallenge } from '@/services/share';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

export default function LandmarkDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const l = getLandmark(id);
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const jp = useJourney((s) => (id ? s.journeys[id] : undefined));
  const currentId = useJourney((s) => s.currentId);
  const current = useJourney((s) => (s.currentId ? s.journeys[s.currentId] : undefined));

  const isLocked = useSummitLock();

  if (!l) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.groupedBackground }}>
        <Txt tone="secondary">{t('landmark.notFound')}</Txt>
      </View>
    );
  }

  const season = seasonForLandmark(l.id);
  const locked = !season && isLocked(l.id);
  const isCurrent = currentId === l.id && !jp?.completedAt;
  const done = !!jp?.completedAt;
  const progress = jp ? jp.progress : 0;
  const frac = Math.min(1, progress / l.total);
  const km = journeyKm(l, scale);
  const remainingKm = kmForUnits(l.total - progress, l, scale);
  const ni = nextCheckpointIndex(l, progress);
  const heroH = Math.min(height * 0.62, width * 1.3);
  const sceneH = Math.min(420, width * 0.95);
  const vertical = isVertical(l);

  const begin = () => {
    const doStart = () => {
      startJourney(l.id, { restart: done });
      toast({ icon: 'flag', title: t('landmark.toastStart', { name: l.name }), message: t('landmark.toastStartMsg') });
      router.dismissTo('/');
    };
    const curL = getLandmark(current?.id);
    if (current && curL && !current.completedAt && current.id !== l.id && current.progress > 0) {
      Alert.alert(
        t('landmark.switchTitle'),
        t('landmark.switchMsg', { name: curL.name, pct: pct(current.progress / curL.total) }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('landmark.switch'), onPress: doStart },
        ],
      );
    } else doStart();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <Photo source={landmarkPhoto(l)} style={{ height: heroH }} fade={1} fadeFrom={0.35} top={0.55}>
          {!hasLandmarkPhoto(l.id) ? (
            <View style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 60, alignItems: 'center' }}>
              <LandmarkArt landmark={l} progress={done ? 1 : frac} height={heroH * 0.45} width={width * 0.8} base="rgba(255,255,255,0.85)" />
            </View>
          ) : null}
          <View style={{ position: 'absolute', top: insets.top + 56, right: space.l, alignItems: 'flex-end' }}>
            <Annotation rotate={-6}>{vertical ? t('landmark.pureClimb', { h: meters(l.total, units) }) : t('landmark.crossing', { d: meters(l.total, units) })}</Annotation>
          </View>
          <View style={{ position: 'absolute', left: space.l, right: space.l, bottom: space.l, gap: space.s }}>
            <Kicker>
              {season ? t('landmark.seasonOnly') : isNear(l) ? `${kindLabel(l.kind)} · ${t('landmark.near')}` : kindLabel(l.kind)} · {l.place}
            </Kicker>
            <Txt variant="hero" numberOfLines={3}>
              {l.name}
            </Txt>
          </View>
        </Photo>
        <View style={{ paddingHorizontal: space.l, gap: space.xl, marginTop: space.s }}>
          <Txt variant="body" tone="secondary">
            {l.blurb}
          </Txt>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.separator, paddingVertical: space.l }}>
            {[
              [vertical ? t('landmark.height') : t('landmark.distance'), meters(l.total, units)],
              [t('landmark.journey'), distLabel(km * 1000, units, km < 10 ? 1 : 0)],
              [t('landmark.yourPace'), etaLabel(km, weeklyKm)],
              [t('landmark.level'), difficulty(l, scale).label],
            ].map(([k, v], i) => (
              <View key={k} style={{ width: '50%', paddingLeft: i % 2 ? space.m : 0, borderLeftWidth: i % 2 ? StyleSheet.hairlineWidth : 0, borderColor: c.separator }}>
                <Stat label={k} value={v} size="M" />
              </View>
            ))}
          </View>

          <View style={{ height: sceneH, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: '#0D0D0D', borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}>
            <DotGrid gap={16} opacity={0.08} />
            <LandmarkScene landmark={l} progress={done ? 1 : frac} height={sceneH} sky={['#000000', '#0D0D0D']} shiftY={0.04} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
            <View pointerEvents="none" style={{ position: 'absolute', top: space.l, left: space.l }}>
              <Kicker>{t('landmark.model3d')}</Kicker>
            </View>
          </View>

          {jp && progress > 0 ? (
            <Card style={{ gap: space.m }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <View style={{ gap: 4 }}>
                  <Txt variant="label" tone="tertiary">{done ? t('landmark.conqueredOn', { date: shortDate(jp.completedAt!) }) : isCurrent ? t('landmark.yourClimb') : t('landmark.paused')}</Txt>
                  <Txt variant="statL">{meters(done ? l.total : progress, units)}</Txt>
                </View>
                <Txt variant="statM" tone="accent">
                  {pct(done ? 1 : frac)}
                </Txt>
              </View>
              <ProgressBar value={done ? 1 : frac} />
              {!done ? (
                <Txt variant="footnote" tone="secondary">
                  {t('landmark.remaining', { done: meters(progress, units), total: meters(l.total, units), dist: distLabel(remainingKm * 1000, units, 1) })}
                </Txt>
              ) : null}
            </Card>
          ) : null}

          {/* checkpoints */}
          <View style={{ gap: space.m }}>
            <SectionHeader title={t('landmark.checkpoints')} />
            <Card padded={false} style={{ paddingVertical: space.s }}>
              {[...l.checkpoints].reverse().map((cp, ri) => {
                const i = l.checkpoints.length - 1 - ri;
                const reached = progress >= cp.at - 1e-6 && progress > 0;
                const isNext = !done && i === ni && (isCurrent || progress > 0);
                const last = ri === l.checkpoints.length - 1;
                return (
                  <PressableScale
                    key={`${cp.name}${i}`}
                    scaleTo={reached ? 0.98 : 1}
                    disabled={!reached}
                    onPress={() => router.push(`/checkpoint/${l.id}/${i}`)}
                    style={{ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l }}
                  >
                    <View style={{ alignItems: 'center', width: 24 }}>
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          marginTop: 12,
                          backgroundColor: reached ? c.accent : 'transparent',
                          borderWidth: reached ? 0 : 2,
                          borderColor: isNext ? c.accent : c.gray3,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {reached ? <Icon name="check" size={10} color={c.onAccent} weight="bold" /> : null}
                      </View>
                      {!last ? <View style={{ flex: 1, width: 2, backgroundColor: reached ? c.accent : c.gray5, marginTop: 2 }} /> : null}
                    </View>
                    <View style={{ flex: 1, paddingVertical: space.m, gap: 2 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
                        <Txt variant="headline" style={{ flexShrink: 1 }} tone={reached || isNext ? 'label' : 'secondary'}>
                          {cp.name}
                        </Txt>
                        <Txt variant="statS" tone={isNext ? 'accent' : 'secondary'} numberOfLines={1} style={{ flexShrink: 0, fontSize: 14 }}>
                          {meters(cp.at, units)}
                        </Txt>
                      </View>
                      <Txt variant="footnote" tone="secondary" numberOfLines={reached ? 1 : 2}>
                        {reached ? t('landmark.tapPostcard') : isNext ? t('landmark.nextLeft', { d: meters(cp.at - progress, units) }) : cp.fact}
                      </Txt>
                    </View>
                  </PressableScale>
                );
              })}
            </Card>
          </View>

          {/* facts */}
          <View style={{ gap: space.m }}>
            <SectionHeader title={t('landmark.facts')} />
            {l.facts.map((f, i) => (
              <Card key={i} style={{ flexDirection: 'row', gap: space.m }}>
                <Txt variant="statS" tone="accent">
                  {String(i + 1).padStart(2, '0')}
                </Txt>
                <Txt variant="callout" style={{ flex: 1 }}>
                  {f}
                </Txt>
              </Card>
            ))}
          </View>

          {expeditionsSupported() && !season ? (
            <Card style={{ gap: space.m }} onPress={() => (summitIncluded(l.id) ? router.push({ pathname: '/expeditions/new', params: { landmark: l.id } }) : showPaywall('summit', l.id))}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
                <View style={{ width: 48, height: 48, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="people" size={20} color={c.onAccent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="headline">{t('landmark.groupTitle')}</Txt>
                  <Txt variant="footnote" tone="secondary">
                    {t('landmark.groupSub')}
                  </Txt>
                </View>
                <ArrowButton size={36} variant="glass" />
              </View>
            </Card>
          ) : null}

          {!season ? (
          <Card style={{ gap: space.m }} onPress={() => (summitIncluded(l.id) ? shareChallenge(l, 30) : showPaywall('summit', l.id))}>
            <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
              <View style={{ width: 48, height: 48, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="swords" size={20} color={c.onAccent} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="headline">{t('landmark.challengeTitle')}</Txt>
                <Txt variant="footnote" tone="secondary">
                  {t('landmark.challengeSub')}
                </Txt>
              </View>
              <ArrowButton size={36} variant="glass" />
            </View>
          </Card>
          ) : null}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), backgroundColor: c.groupedBackground }}>
        {season ? (
          <Button label={t('landmark.seeSeason')} arrow onPress={() => router.push(`/seasons/${season.id}`)} />
        ) : locked ? (
          <Button label={t('pro.unlock')} icon="lock" haptic="medium" onPress={() => showPaywall('summit', l.id)} />
        ) : isCurrent ? (
          <Button label={t('landmark.keepClimbing')} arrow onPress={() => router.push('/run/setup')} />
        ) : done ? (
          <Button label={t('landmark.again')} icon="repeat" variant="secondary" onPress={begin} />
        ) : (
          <Button label={jp && progress > 0 ? t('landmark.resume') : t('landmark.begin')} arrow haptic="medium" onPress={begin} />
        )}
      </View>
    </View>
  );
}
