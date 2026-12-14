import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Alert, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReplayMap, type MapLook } from '@/components/activity/Map3D';
import { TYPE_LABEL } from '@/components/activity/meta';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { noteShare } from '@/domain/engine';
import { dist, distLabel, distUnit, duration, meters, pace, paceUnit, shortDate } from '@/domain/format';
import { t } from '@/i18n';
import { buildTrack, metersAtTime } from '@/domain/replay';
import { screenRecorder, type RecordRegion } from '@/services/screenRecorder';
import { useActivities } from '@/store/activities';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { easeOut, space, useColors } from '@/theme';
import { displayTitle } from '@/services/health';

const W60 = 'rgba(255,255,255,0.6)';
const LOOKS: { id: MapLook; label: () => string }[] = [
  { id: 'satellite', label: () => t('replay.satellite') },
  { id: 'map', label: () => t('replay.map') },
];
/** space under the video frame for the "recording" line (never recorded) */
const REC_BAR = 56;
const PHOTO_MS = 2800;

/**
 * off → normal replay. arming → layout switched to a 9:16 frame, waiting for
 * ReplayKit to start. recording → the flyover plays inside the frame.
 * finishing → writing the MP4.
 */
type Rec = 'off' | 'arming' | 'recording' | 'finishing';

/** Relive-style flyover on a real 3D map while the stats tick; exports as video. */
export default function Replay() {
  const params = useLocalSearchParams<{ id: string; export?: string; look?: MapLook }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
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
  const [rec, setRec] = useState<Rec>(() => (params.export === '1' && screenRecorder.available ? 'arming' : 'off'));
  const [region, setRegion] = useState<RecordRegion | null>(null);
  const frameRef = useRef<ComponentRef<typeof View>>(null);
  const recRef = useRef(rec);
  useEffect(() => {
    recRef.current = rec;
  }, [rec]);
  const exporting = rec !== 'off';
  /** the finished MP4, watched (and re-watched) before it is shared */
  const [preview, setPreview] = useState<string | null>(null);

  const replay = useCallback(() => {
    setDone(false);
    setPlayId((n) => n + 1);
  }, []);

  const startExport = useCallback(() => {
    setRegion(null);
    setDone(false);
    setRec('arming');
  }, [setRegion, setDone, setRec]);

  const cancelExport = useCallback(() => {
    setRec('off');
    setDone(true);
    screenRecorder.cancel().catch(() => {});
  }, []);

  // the frame is laid out: start ReplayKit, give the tiles a moment, then fly
  useEffect(() => {
    if (rec !== 'arming' || !region) return;
    let alive = true;
    screenRecorder
      .start({ ...region, outputWidth: 1080 })
      .then(() => {
        setTimeout(() => {
          if (!alive || recRef.current !== 'arming') return;
          setRec('recording');
          setDone(false);
          setPlayId((n) => n + 1);
        }, 900);
      })
      .catch(() => {
        if (!alive) return;
        setRec('off');
        setDone(true);
        toast({ icon: 'info', tone: 'neutral', title: t('replay.notStarted'), message: t('replay.notStartedMsg') });
      });
    return () => {
      alive = false;
    };
  }, [rec, region]);

  // leaving mid-recording must not leave ReplayKit running
  useEffect(
    () => () => {
      if (recRef.current !== 'off') screenRecorder.cancel().catch(() => {});
    },
    [],
  );

  const finishExport = useCallback(async () => {
    setRec('finishing');
    try {
      const uri = await screenRecorder.stop();
      setRec('off');
      setPreview(uri);
    } catch {
      setRec('off');
      toast({ icon: 'info', tone: 'neutral', title: t('replay.videoFailed') });
    }
  }, [setRec, setPreview]);

  const sharePreview = useCallback(async (uri: string) => {
    try {
      await Sharing.shareAsync(uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: t('replay.shareTitle') });
      const unlocked = noteShare();
      if (unlocked.length) toast({ icon: 'trophy', title: t('replay.unlocked'), message: t('replay.unlockedMsg') });
    } catch {
      toast({ icon: 'info', tone: 'neutral', title: t('replay.shareFailed') });
    }
  }, []);

  const onDone = useCallback(() => {
    setDone(true);
    // hold the final overview on screen for a beat before cutting
    if (rec === 'recording') setTimeout(() => recRef.current === 'recording' && finishExport(), 1600);
  }, [rec, finishExport]);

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

  // 9:16 video frame, as big as fits above the recording line
  const availH = H - REC_BAR - insets.bottom;
  const fh = Math.min(W * (16 / 9), availH);
  const fw = fh * (9 / 16);
  const frameTop = Math.max(0, (availH - fh) / 2);
  const frameStyle = exporting
    ? { position: 'absolute' as const, top: frameTop, left: (W - fw) / 2, width: fw, height: fh, overflow: 'hidden' as const }
    : { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

  const autoHeadline = l && a.credit > 0 ? t('activityScreen.creditOn', { m: meters(a.credit, units), name: l.name }) : distLabel(a.distanceM, units);
  const headline = a.videoTitle?.trim() || autoHeadline;
  // the title is burned into the frames: changing it after recording means recording again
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
  const canEditTitle = Platform.OS === 'ios' && screenRecorder.available;
  const kicker = `${TYPE_LABEL[a.type].toUpperCase()} · ${shortDate(a.startedAt).toUpperCase()}`;
  const shown = done ? { mNow: a.distanceM, tNow: a.durationSec } : { mNow, tNow };

  return (
    <View style={{ flex: 1, backgroundColor: exporting ? '#000000' : c.night }}>
      <StatusBar style="light" hidden={exporting} />

      {/* the map stays mounted in this frame in both modes */}
      <View
        ref={frameRef}
        collapsable={false}
        style={frameStyle}
        onLayout={() => {
          if (rec !== 'arming') return;
          frameRef.current?.measureInWindow((x, y, w, h) => setRegion({ x, y, width: w, height: h }));
        }}
      >
        <ReplayMap
          track={track}
          look={look}
          playId={playId}
          duration={D}
          reduce={reduce}
          hold={rec === 'arming'}
          stops={reduce ? undefined : stops}
          stopMs={PHOTO_MS}
          onStop={onStop}
          onProgress={setM}
          onDone={onDone}
          legalInset={exporting ? fw * 0.3 : panelH}
          style={StyleSheet.absoluteFill}
        />

        {exporting ? (
          <>
            <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.75)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: fh * 0.34 }} />
            <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.88)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: fh * 0.34 }} />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { padding: fw * 0.075, justifyContent: 'space-between' }]}>
              <View style={{ gap: fw * 0.04 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: fw * 0.015 }}>
                    <View style={{ width: fw * 0.05, height: fw * 0.05, borderRadius: fw * 0.025, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="mountain" size={fw * 0.028} color={c.onAccent} />
                    </View>
                    <Txt weight="900" style={{ color: '#FFFFFF', fontSize: fw * 0.042, letterSpacing: -0.5 }}>
                      cume
                    </Txt>
                  </View>
                  <Txt mono weight="500" style={{ color: W60, fontSize: fw * 0.026, letterSpacing: 1 }} numberOfLines={1}>
                    {kicker}
                  </Txt>
                </View>
                <Txt weight="900" style={{ color: '#FFFFFF', fontSize: fw * 0.1, lineHeight: fw * 0.105, letterSpacing: -fw * 0.003 }} numberOfLines={2} adjustsFontSizeToFit>
                  {headline}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.18)', paddingTop: fw * 0.035 }}>
                {(
                  [
                    [t('stat.distance'), distLabel(shown.mNow, units, 2)],
                    [t('stat.time'), duration(shown.tNow)],
                    [t('stat.pace', { unit: paceUnit(units) }), pace(shown.tNow, shown.mNow, units)],
                  ] as const
                ).map(([k, v], j) => (
                  <View key={k} style={{ flex: 1, gap: fw * 0.01, paddingLeft: j ? fw * 0.03 : 0 }}>
                    <Txt mono weight="500" style={{ color: W60, fontSize: fw * 0.026, letterSpacing: 1, textTransform: 'uppercase' }} numberOfLines={1}>
                      {k}
                    </Txt>
                    <Txt mono weight="700" style={{ color: '#FFFFFF', fontSize: fw * 0.05, letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit>
                      {v}
                    </Txt>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}

        {popped && photos[popped.i] ? (
          <PhotoPop key={popped.key} photo={photos[popped.i]} frameW={exporting ? fw : W} frameH={exporting ? fh : H} />
        ) : null}
      </View>

      {exporting ? (
        // below the frame: never part of the video
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom, height: REC_BAR, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: rec === 'recording' ? '#FF453A' : W60 }} />
          <Txt variant="footnote" style={{ color: '#FFFFFF' }}>
            {rec === 'arming' ? t('replay.arming') : rec === 'recording' ? t('replay.recording') : t('replay.finishing')}
          </Txt>
          {rec !== 'finishing' ? (
            <PressableScale onPress={cancelExport} accessibilityLabel={t('replay.cancelVideo')} scaleTo={0.94} style={{ paddingHorizontal: space.m, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}>
              <Txt variant="footnote" weight="600" style={{ color: '#FFFFFF' }}>
                {t('common.cancel')}
              </Txt>
            </PressableScale>
          ) : null}
        </View>
      ) : (
        <>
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
            {done ? (
              <Animated.View entering={FadeInDown.duration(320).easing(easeOut)} style={{ gap: space.l }}>
                {l && a.credit > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m }}>
                    <LandmarkArt landmark={l} progress={jp ? Math.min(1, jp.progress / l.total) : 1} height={72} width={84} base="#2A2A2A" />
                    <View style={{ flex: 1 }}>
                      <Txt variant="caption" style={{ color: W60 }}>
                        E NA SUA JORNADA
                      </Txt>
                      <Txt variant="title2" tone="white">
                        {t('activityScreen.creditOn', { m: meters(a.credit, units), name: l.name })}
                      </Txt>
                    </View>
                  </View>
                ) : null}
                {canEditTitle ? (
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
                {screenRecorder.available ? <Button label={t('replay.shareVideo')} icon="share" onPress={startExport} /> : null}
                <View style={{ flexDirection: 'row', gap: space.m }}>
                  <Button label={t('replay.again')} icon="replay" variant="onDark" style={{ flex: 1 }} onPress={replay} />
                  <Button
                    label={screenRecorder.available ? t('replay.image') : t('common.share')}
                    icon={screenRecorder.available ? 'photo' : 'share'}
                    variant={screenRecorder.available ? 'onDark' : 'primary'}
                    style={{ flex: 1 }}
                    onPress={() => router.push({ pathname: '/share', params: { activity: a.id, template: '3d', look } })}
                  />
                </View>
              </Animated.View>
            ) : (
              <Animated.View entering={FadeIn.duration(300)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {[
                  [distUnit(units), dist(mNow, units, 2)],
                  ['tempo', duration(tNow)],
                  [paceUnit(units), pace(tNow, mNow, units)],
                  ['altitude', altNow != null ? `${Math.round(altNow)} m` : '—'],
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
        </>
      )}

      {preview ? (
        <VideoPreview
          uri={preview}
          onClose={() => setPreview(null)}
          onShare={() => sharePreview(preview)}
          onEditTitle={
            canEditTitle
              ? () =>
                  editTitle(() => {
                    setPreview(null);
                    startExport();
                  })
              : undefined
          }
        />
      ) : null}
    </View>
  );
}

/** The recorded MP4 before sharing: watch it, watch it again, retitle (re-records) or share. */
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
function PhotoPop({ photo, frameW, frameH }: { photo: { uri: string; width?: number; height?: number }; frameW: number; frameH: number }) {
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
