import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Alert, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReplayMap, type MapLook } from '@/components/activity/Map3D';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Icon, PressableScale, ProgressBar, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { altitude, dist, distUnit, duration, meters, pace, paceUnit } from '@/domain/format';
import { t } from '@/i18n';
import { buildTrack, metersAtTime } from '@/domain/replay';
import { cancelReplayVideo, readyVideo, shareReplayVideo, replayVideoAvailable, videoHeadline, videoKey, watchReplayVideo } from '@/services/replayVideo';
import { requestReplayVideo } from '@/services/pro';
import { useActivities } from '@/store/activities';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { useReplayVideos } from '@/store/replayVideos';
import { easeOut, space, useColors } from '@/theme';
import { displayTitle } from '@/services/health';

const W60 = 'rgba(255,255,255,0.6)';
const LOOKS: { id: MapLook; label: () => string }[] = [
  { id: 'satellite', label: () => t('replay.satellite') },
  { id: 'map', label: () => t('replay.map') },
];
const PHOTO_MS = 2800;

/**
 * Relive-style flyover on a real 3D map while the stats tick. The shareable
 * video is rendered offline in the background (services/replayVideo), so the
 * user can leave this screen while it is made.
 */
export default function Replay() {
  const params = useLocalSearchParams<{ id: string; video?: string; look?: MapLook }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const units = useProfile((s) => s.units);
  const a = useActivities((s) => s.items.find((x) => x.id === params.id));
  const updateActivity = useActivities((s) => s.update);
  const l = getLandmark(a?.landmarkId);
  const jp = useJourney((s) => (a?.landmarkId ? s.journeys[a.landmarkId] : undefined));

  const rawRoute = a?.route;
  const track = useMemo(() => buildTrack(rawRoute ?? []), [rawRoute]);
  const D = Math.min(20000, Math.max(11000, track.total * 2.2));
  // photos pause the flyover where (and when) they were taken
  const rawPhotos = a?.photos;
  const photos = useMemo(() => [...(rawPhotos ?? [])].sort((x, y) => x.t - y.t).slice(0, 12), [rawPhotos]);
  const stops = useMemo(() => photos.map((ph) => Math.min(track.total * 0.995, Math.max(1, metersAtTime(track, ph.t)))), [photos, track]);
  const [popped, setPopped] = useState<{ i: number; key: number } | null>(null);
  const onStop = useCallback((i: number) => {
    const key = Date.now();
    setPopped({ i, key });
    setTimeout(() => setPopped((cur) => (cur?.key === key ? null : cur)), PHOTO_MS - 300);
  }, []);
  // keeps the Apple Maps logo / Legal link above the stats panel
  const [panelH, setPanelH] = useState(0);

  const [look, setLook] = useState<MapLook>(params.look === 'map' ? 'map' : 'satellite');
  const [playId, setPlayId] = useState(0);
  const [m, setM] = useState(0);
  const [done, setDone] = useState(false);

  // the video: rendered in the background, opened here when it is ready
  const job = useReplayVideos((s) => (a ? s.jobs[a.id] : undefined));
  const key = a ? videoKey(a, look, units) : '';
  const current = job?.key === key ? job : undefined;
  const rendering = current?.status === 'rendering';
  const readyUri = current?.status === 'ready' ? readyVideo(a, look) : undefined;
  /** the user asked to see the video: it opens as soon as it is ready */
  const [wantVideo, setWantVideo] = useState(params.video === '1');
  const preview = wantVideo ? readyUri : undefined;

  useEffect(() => (a ? watchReplayVideo(a.id) : undefined), [a]);
  // opened from the share sheet / home card with nothing made yet: start it
  useEffect(() => {
    if (params.video === '1' && a && !job) requestReplayVideo(a.id, look);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  const makeVideo = useCallback(() => {
    if (!a) return;
    if (readyUri || requestReplayVideo(a.id, look)) setWantVideo(true);
  }, [a, look, readyUri]);

  const replay = useCallback(() => {
    setDone(false);
    setPlayId((n) => n + 1);
  }, []);

  if (!a || track.points.length < 2) {
    return (
      <View style={{ flex: 1, backgroundColor: c.night, alignItems: 'center', justifyContent: 'center', gap: space.l }}>
        <Txt tone="white">{t('replay.noRoute')}</Txt>
        <Button label={t('common.close')} full={false} variant="onDark" onPress={() => router.back()} />
      </View>
    );
  }

  // stats follow the real route timeline, scaled to the distance drawn
  let i = 0;
  while (i < track.cum.length - 1 && track.cum[i + 1] <= m) i++;
  const p = track.points[i];
  const ratio = track.total ? m / track.total : 0;
  const mNow = ratio * a.distanceM;
  const tNow = p ? p.t / 1000 : 0;
  const altNow = p?.alt;

  const { headline, auto: autoHeadline } = videoHeadline(a, units);
  // the title is burned into the frames: changing it means rendering again
  const editTitle = (then?: () => void) =>
    Alert.prompt(
      t('replay.videoTitle'),
      t('replay.videoTitleHint'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        ...(a.videoTitle
          ? [{ text: t('replay.restore'), onPress: () => (updateActivity(a.id, { videoTitle: undefined }), then?.()) }]
          : []),
        {
          text: t('common.save'),
          isPreferred: true,
          onPress: (input?: string) => {
            const v = input?.trim().slice(0, 60);
            updateActivity(a.id, { videoTitle: v && v !== autoHeadline ? v : undefined });
            then?.();
          },
        },
      ],
      'plain-text',
      headline,
    );
  const canEditTitle = Platform.OS === 'ios' && replayVideoAvailable;

  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style="light" />

      <ReplayMap
        track={track}
        look={look}
        playId={playId}
        duration={D}
        reduce={reduce}
        stops={reduce ? undefined : stops}
        stopMs={PHOTO_MS}
        onStop={onStop}
        onProgress={setM}
        onDone={() => setDone(true)}
        legalInset={panelH}
        style={StyleSheet.absoluteFill}
      />

      {popped && photos[popped.i] ? <PhotoPop key={popped.key} photo={photos[popped.i]} /> : null}

      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 120 }} />
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 300 }} />

      <View style={{ position: 'absolute', top: insets.top + space.s, left: space.l, right: space.l, gap: space.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PressableScale
            onPress={() => router.back()}
            accessibilityLabel={t('common.close')}
            scaleTo={0.94}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={14} color="#FFFFFF" weight="bold" />
          </PressableScale>
          <Txt variant="headline" tone="white" numberOfLines={1} style={{ flex: 1, marginHorizontal: space.m }} align="center">
            {displayTitle(a)}
          </Txt>
          <View style={{ width: 36 }} />
        </View>
        <View style={{ flexDirection: 'row', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, padding: 3 }}>
          {LOOKS.map((o) => {
            const on = look === o.id;
            return (
              <PressableScale
                key={o.id}
                onPress={() => setLook(o.id)}
                haptic="selection"
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ paddingHorizontal: space.m, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? c.accent : 'transparent' }}
              >
                <Txt variant="footnote" weight="600" style={{ color: on ? c.onAccent : '#FFFFFF' }}>
                  {o.label()}
                </Txt>
              </PressableScale>
            );
          })}
        </View>
      </View>

      <View onLayout={(e) => setPanelH(Math.round(e.nativeEvent.layout.height))} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.l) + space.s, gap: space.l }}>
        {done || rendering ? (
          <Animated.View entering={FadeInDown.duration(320).easing(easeOut)} style={{ gap: space.l }}>
            {l && a.credit > 0 && !rendering ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m }}>
                <LandmarkArt landmark={l} progress={jp ? Math.min(1, jp.progress / l.total) : 1} height={72} width={84} base="#2A2A2A" />
                <View style={{ flex: 1 }}>
                  <Txt variant="caption" style={{ color: W60 }}>
                    {t('replay.inJourney')}
                  </Txt>
                  <Txt variant="title2" tone="white">
                    {t('activityScreen.creditOn', { m: meters(a.credit, units), name: l.name })}
                  </Txt>
                </View>
              </View>
            ) : null}
            {canEditTitle && !rendering ? (
              <PressableScale onPress={() => editTitle()} accessibilityRole="button" accessibilityLabel={t('replay.editTitleA11y', { title: headline })} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="caption" style={{ color: W60 }}>
                    {t('replay.videoTitleCaps')}
                  </Txt>
                  <Txt variant="headline" tone="white" numberOfLines={1}>
                    {headline}
                  </Txt>
                </View>
                <Icon name="pencil" size={16} color="#FFFFFF" />
              </PressableScale>
            ) : null}
            {rendering ? (
              <View style={{ gap: space.m, padding: space.l, borderRadius: 20, borderCurve: 'continuous', backgroundColor: 'rgba(20,20,20,0.82)' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                  <Txt variant="headline" tone="white" style={{ flex: 1 }}>
                    {t('replay.generating')}
                  </Txt>
                  <Txt mono weight="700" tone="white">
                    {Math.round((current?.progress ?? 0) * 100)}%
                  </Txt>
                </View>
                <ProgressBar value={current?.progress ?? 0} height={6} duration={300} track="rgba(255,255,255,0.12)" />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                  <Txt variant="footnote" style={{ color: W60, flex: 1 }}>
                    {t('replay.generatingHint')}
                  </Txt>
                  <PressableScale onPress={() => (setWantVideo(false), cancelReplayVideo(a.id))} accessibilityLabel={t('replay.cancelVideo')} scaleTo={0.94} style={{ paddingHorizontal: space.m, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}>
                    <Txt variant="footnote" weight="600" style={{ color: '#FFFFFF' }}>
                      {t('common.cancel')}
                    </Txt>
                  </PressableScale>
                </View>
              </View>
            ) : replayVideoAvailable ? (
              <Button label={readyUri ? t('replay.watch') : t('replay.shareVideo')} icon={readyUri ? 'play' : 'share'} onPress={makeVideo} />
            ) : null}
            {done ? (
              <View style={{ flexDirection: 'row', gap: space.m }}>
                <Button label={t('replay.again')} icon="replay" variant="onDark" style={{ flex: 1 }} onPress={replay} />
                <Button
                  label={replayVideoAvailable ? t('replay.image') : t('common.share')}
                  icon={replayVideoAvailable ? 'photo' : 'share'}
                  variant={replayVideoAvailable ? 'onDark' : 'primary'}
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/share', params: { activity: a.id, template: '3d', look } })}
                />
              </View>
            ) : null}
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(300)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {[
              [distUnit(units), dist(mNow, units, 2)],
              [t('replay.time'), duration(tNow)],
              [paceUnit(units), pace(tNow, mNow, units)],
              [t('replay.altitude'), altNow != null ? altitude(Math.round(altNow) || 0, units) : '—'],
            ].map(([k2, v]) => (
              <View key={k2} style={{ alignItems: 'center', gap: 2, flex: 1 }}>
                <Txt variant="title2" tone="white" tabular numberOfLines={1} adjustsFontSizeToFit>
                  {v}
                </Txt>
                <Txt variant="caption" style={{ color: W60 }}>
                  {k2}
                </Txt>
              </View>
            ))}
          </Animated.View>
        )}
      </View>

      {preview ? (
        <VideoPreview
          uri={preview}
          onClose={() => setWantVideo(false)}
          onShare={() => shareReplayVideo(preview)}
          onEditTitle={
            canEditTitle
              ? () =>
                  editTitle(() => {
                    // the title is part of the key: this renders a new video
                    setTimeout(() => requestReplayVideo(a.id, look), 0);
                  })
              : undefined
          }
        />
      ) : null}
    </View>
  );
}

/** The rendered MP4 before sharing: watch it, watch it again, retitle (renders again) or share. */
function VideoPreview({ uri, onClose, onShare, onEditTitle }: { uri: string; onClose: () => void; onShare: () => void; onEditTitle?: () => void }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const controlsH = 150;
  const vh = Math.min((W - space.xl * 2) * (16 / 9), H - insets.top - insets.bottom - controlsH - 64);
  const vw = vh * (9 / 16);
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[StyleSheet.absoluteFill, { backgroundColor: '#000000', paddingTop: insets.top + space.s, paddingBottom: Math.max(insets.bottom, space.l) + space.s }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.l, height: 44 }}>
        <PressableScale onPress={onClose} accessibilityLabel={t('replay.discard')} scaleTo={0.94} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={14} color="#FFFFFF" weight="bold" />
        </PressableScale>
        <Txt variant="headline" tone="white" align="center" style={{ flex: 1 }}>
          {t('replay.yours')}
        </Txt>
        <View style={{ width: 36 }} />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <PressableScale
          onPress={() => (isPlaying ? player.pause() : player.currentTime >= player.duration - 0.1 ? player.replay() : player.play())}
          accessibilityLabel={isPlaying ? t('replay.pause') : t('replay.play')}
          scaleTo={0.99}
          style={{ width: vw, height: vh, borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: '#111111' }}
        >
          <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
          {!isPlaying ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' }]}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="play" size={24} color="#FFFFFF" />
              </View>
            </View>
          ) : null}
        </PressableScale>
      </View>
      <View style={{ paddingHorizontal: space.xl, gap: space.m }}>
        <Button label={t('common.share')} icon="share" onPress={onShare} />
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Button label={t('replay.watchAgain')} icon="replay" variant="onDark" style={{ flex: 1 }} onPress={() => player.replay()} />
          {onEditTitle ? <Button label={t('replay.editTitle')} icon="pencil" variant="onDark" style={{ flex: 1 }} onPress={onEditTitle} /> : null}
        </View>
      </View>
    </Animated.View>
  );
}

/** Gentle pop: a short scale-up that settles without overshooting. */
const photoIn = () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.82 }] },
    animations: {
      opacity: withTiming(1, { duration: 200 }),
      transform: [{ scale: withSpring(1, { damping: 26, stiffness: 220, mass: 1 }) }],
    },
  };
};

/** A photo popping over the map while the flyover holds on its spot. */
function PhotoPop({ photo }: { photo: { uri: string; width?: number; height?: number } }) {
  const { width: frameW, height: frameH } = useWindowDimensions();
  const ratio = photo.width && photo.height ? photo.width / photo.height : 3 / 4;
  let w = frameW * 0.78;
  let h = w / ratio;
  if (h > frameH * 0.6) {
    h = frameH * 0.6;
    w = h * ratio;
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <Animated.View entering={photoIn} exiting={FadeOut.duration(220)}>
        <View style={{ padding: 6, backgroundColor: '#FFFFFF', borderRadius: 18, borderCurve: 'continuous', transform: [{ rotate: '-2deg' }], boxShadow: '0 18px 40px rgba(0,0,0,0.45)' }}>
          <Image source={{ uri: photo.uri }} style={{ width: w, height: h, borderRadius: 13 }} contentFit="cover" transition={120} />
        </View>
      </Animated.View>
    </View>
  );
}
