import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { PixelRatio, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { RouteMap3D, type MapLook } from '@/components/activity/Map3D';
import { RouteThumb } from '@/components/activity/RouteThumb';
import { TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Chip, DotGrid, Icon, Kicker, PressableScale, Scribble, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { landmarkPhoto } from '@/data/photos';
import { noteShare } from '@/domain/engine';
import { altitude, distLabel, duration, meters, pace, pct, paceUnit, shortDate } from '@/domain/format';
import { t, tDyn } from '@/i18n';
import type { Activity, Landmark } from '@/domain/types';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { APP_ICONS, currentAppIcon } from '@/services/appIcon';
import { applyNoir } from '@/services/noirFilter';
import { requestReplayVideo } from '@/services/pro';
import { replayVideoAvailable } from '@/services/replayVideo';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

type Template = 'journey' | 'route' | '3d' | 'sticker';
type Bg = 'night' | 'accent' | 'landmark' | 'photo';
type Format = 'story' | 'post' | 'square';
const RATIO: Record<Format, number> = { story: 16 / 9, post: 5 / 4, square: 1 };

interface CardData {
  landmark?: Landmark;
  progress: number;
  headline: string;
  kicker: string;
  stats: [string, string][];
  activity?: Activity;
}

function useCardData(): CardData | null {
  const params = useLocalSearchParams<{ activity?: string; landmark?: string; checkpoint?: string }>();
  const units = useProfile((s) => s.units);
  const a = useActivities((s) => (params.activity ? s.items.find((x) => x.id === params.activity) : undefined));
  const journeys = useJourney((s) => s.journeys);
  const streak = useGame((s) => s.streak.current);
  if (a) {
    const l = getLandmark(a.landmarkId);
    const jp = l ? journeys[l.id] : undefined;
    return {
      landmark: l,
      progress: l && jp ? (jp.completedAt ? 1 : Math.min(1, jp.progress / l.total)) : 0,
      kicker: l ? `${TYPE_LABEL[a.type].toUpperCase()} · ${shortDate(a.startedAt).toUpperCase()}` : TYPE_LABEL[a.type].toUpperCase(),
      headline: a.videoTitle?.trim() || (l && a.credit > 0 ? t('activityScreen.creditOn', { m: meters(a.credit, units), name: l.name }) : distLabel(a.distanceM, units)),
      stats: [
        [t('stat.distance'), distLabel(a.distanceM, units)],
        [t('stat.time'), duration(a.durationSec)],
        a.type === 'stairs' ? [t('stat.climb'), altitude(a.elevationGainM, units)] : [t('stat.pace', { unit: paceUnit(units) }), pace(a.durationSec, a.distanceM, units)],
      ],
      activity: a,
    };
  }
  const lid = params.landmark ?? params.checkpoint?.split(':')[0];
  const l = getLandmark(lid);
  if (l) {
    const jp = journeys[l.id];
    const idx = params.checkpoint ? Number(params.checkpoint.split(':')[1]) : -1;
    const cp = idx >= 0 ? l.checkpoints[idx] : undefined;
    const done = !!jp?.completedAt;
    return {
      landmark: l,
      progress: cp ? cp.at / l.total : done ? 1 : jp ? jp.progress / l.total : 0,
      kicker: cp ? t('shareScreen.postcard') : done ? t('shareScreen.conquered') : t('shareScreen.onJourney'),
      headline: cp ? cp.name : done ? l.name : t('shareScreen.pctOf', { pct: pct((jp?.progress ?? 0) / l.total), name: l.name }),
      stats: [
        [l.kind === 'crossing' ? t('stat.distance') : t('stat.height'), meters(cp ? cp.at : l.total, units)],
        [t('stat.place'), l.place],
        [t('stat.streak'), t('common.days', { count: streak })],
      ],
    };
  }
  return null;
}

function ShareCard({
  data,
  template,
  bg,
  look,
  photo,
  w,
  h,
  onMapLoaded,
}: {
  data: CardData;
  template: Template;
  bg: Bg;
  look: MapLook;
  photo: string | null;
  w: number;
  h: number;
  onMapLoaded?: () => void;
}) {
  const c = useColors();
  // the brand mark is the app icon the user picked, not a generic glyph
  const [appIcon] = useState(() => (APP_ICONS.find((i) => i.id === currentAppIcon()) ?? APP_ICONS[0]).preview);
  const volt = bg === 'accent';
  const fg = volt ? c.onAccent : '#FFFFFF';
  const sub = volt ? 'rgba(10,10,10,0.62)' : 'rgba(255,255,255,0.62)';
  const hi = volt ? c.onAccent : c.accent;
  const background = template === 'sticker' ? 'transparent' : volt ? c.accent : '#050505';
  const pad = w * 0.075;
  const art = data.landmark;
  const tall = h / w > 1.4;
  const bgPhoto = bg === 'photo' && photo ? { uri: photo } : bg === 'landmark' && art ? landmarkPhoto(art) : null;
  const stats = (
    <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: volt ? 'rgba(10,10,10,0.18)' : 'rgba(255,255,255,0.18)', paddingTop: w * 0.035 }}>
      {data.stats.map(([k, v], i) => (
        <View key={k} style={{ flex: 1, gap: w * 0.01, paddingLeft: i ? w * 0.03 : 0 }}>
          <Txt mono weight="500" style={{ color: sub, fontSize: w * 0.026, letterSpacing: 1, textTransform: 'uppercase' }} numberOfLines={1}>
            {k}
          </Txt>
          <Txt mono weight="700" style={{ color: fg, fontSize: w * 0.05, letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit>
            {v}
          </Txt>
        </View>
      ))}
    </View>
  );
  const brand = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: w * 0.015 }}>
        <Image source={appIcon} style={{ width: w * 0.056, height: w * 0.056, borderRadius: w * 0.0125 }} />
        <Txt weight="900" style={{ color: fg, fontSize: w * 0.042, letterSpacing: -0.5 }}>
          cume
        </Txt>
      </View>
      <Txt mono weight="500" style={{ color: sub, fontSize: w * 0.026, letterSpacing: 1 }} numberOfLines={1}>
        {data.kicker}
      </Txt>
    </View>
  );

  if (template === '3d' && data.activity?.route) {
    return (
      <View style={{ width: w, height: h, backgroundColor: '#050505', overflow: 'hidden' }}>
        <RouteMap3D route={data.activity.route} look={look} width={w} height={h} onLoaded={onMapLoaded} />
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.75)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: h * 0.38 }} />
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.88)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: h * 0.4 }} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { padding: pad, justifyContent: 'space-between' }]}>
          <View style={{ gap: w * 0.04 }}>
            {brand}
            <Txt weight="900" style={{ color: '#FFFFFF', fontSize: w * (tall ? 0.1 : 0.085), lineHeight: w * (tall ? 0.105 : 0.09), letterSpacing: -w * 0.003 }} numberOfLines={2} adjustsFontSizeToFit>
              {data.headline}
            </Txt>
          </View>
          {stats}
        </View>
      </View>
    );
  }

  if (template === 'sticker') {
    return (
      <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center', gap: w * 0.04 }}>
        {art ? <LandmarkArt landmark={art} progress={data.progress} height={h * 0.3} width={w * 0.7} base="rgba(255,255,255,0.4)" done={c.accent} /> : null}
        <Txt
          weight="900"
          style={{ color: '#FFFFFF', fontSize: w * 0.09, lineHeight: w * 0.108, letterSpacing: -w * 0.002, textAlign: 'center', paddingHorizontal: w * 0.06, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 8 }}
          numberOfLines={2}
          adjustsFontSizeToFit
        >
          {data.headline}
        </Txt>
        <View style={{ flexDirection: 'row', gap: w * 0.06 }}>
          {data.stats.map(([k, v]) => (
            <View key={k} style={{ alignItems: 'center' }}>
              <Txt mono weight="700" style={{ color: '#FFFFFF', fontSize: w * 0.055, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 }} numberOfLines={1}>
                {v}
              </Txt>
              <Txt mono style={{ color: 'rgba(255,255,255,0.85)', fontSize: w * 0.026, letterSpacing: 1, textTransform: 'uppercase', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 }}>{k}</Txt>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Image source={appIcon} style={{ width: w * 0.06, height: w * 0.06, borderRadius: w * 0.0134 }} />
          <Txt weight="900" style={{ color: '#FFFFFF', fontSize: w * 0.04, lineHeight: w * 0.05 }}>
            cume
          </Txt>
        </View>
      </View>
    );
  }

  const showRoute = !!data.activity?.route && data.activity.route.length > 4 && (template === 'route' || !art);
  return (
    <View style={{ width: w, height: h, backgroundColor: background, overflow: 'hidden' }}>
      {bgPhoto ? (
        <>
          <Image source={bgPhoto} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.85)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        </>
      ) : (
        <DotGrid gap={w * 0.045} opacity={volt ? 0.14 : 0.1} color={volt ? '#000000' : '#FFFFFF'} />
      )}
      <View style={{ flex: 1, padding: pad, justifyContent: 'space-between' }}>
        <View style={{ gap: w * 0.02 }}>
          {brand}
          <View style={{ marginTop: w * 0.05 }}>
            <Txt weight="900" style={{ color: fg, fontSize: w * (tall ? 0.12 : 0.1), lineHeight: w * (tall ? 0.12 : 0.1), letterSpacing: -w * 0.004 }} numberOfLines={3} adjustsFontSizeToFit>
              {data.headline}
            </Txt>
            <View style={{ marginTop: -w * 0.01 }}>
              <Scribble kind="swoosh" width={w * 0.5} height={w * 0.08} color={hi} stroke={w * 0.012} delay={0} duration={0} />
            </View>
          </View>
        </View>
        <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
          {bgPhoto && !showRoute ? null : showRoute ? (
            <RouteThumb route={data.activity!.route!} width={w - pad * 2} height={h * (tall ? 0.4 : 0.32)} color={hi} stroke={w * 0.014} />
          ) : art ? (
            <LandmarkArt landmark={art} progress={data.progress} height={h * (tall ? 0.36 : 0.32)} width={w - pad * 2} base={volt ? 'rgba(10,10,10,0.14)' : 'rgba(255,255,255,0.16)'} done={hi} />
          ) : (
            <Icon name={data.activity ? TYPE_ICON[data.activity.type] : 'run'} size={w * 0.3} color={fg} />
          )}
        </View>
        <View style={{ gap: w * 0.03 }}>
          <Txt variant="script" style={{ color: hi, fontSize: w * 0.06, lineHeight: w * 0.07, transform: [{ rotate: '-4deg' }], alignSelf: 'flex-start' }}>
            {data.progress >= 1 ? t('shareScreen.noteTop') : t('shareScreen.noteCloser')}
          </Txt>
          {stats}
        </View>
      </View>
    </View>
  );
}

export default function ShareScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const data = useCardData();
  const params = useLocalSearchParams<{ template?: Template; look?: MapLook }>();
  const hasRoute = !!data?.activity?.route && data.activity.route.length > 4;
  const [template, setTemplate] = useState<Template>(params.template === '3d' && hasRoute ? '3d' : 'journey');
  const [look, setLook] = useState<MapLook>(params.look === 'map' ? 'map' : 'satellite');
  const [mapReady, setMapReady] = useState(false);
  const [bg, setBg] = useState<Bg>('night');
  const [format, setFormat] = useState<Format>('story');
  const [picked, setPicked] = useState<{ uri: string; w: number; h: number } | null>(null);
  // B&W treatment matching the app's own photography; on by default
  const [noir, setNoir] = useState(true);
  const [noirOut, setNoirOut] = useState<{ src: string; uri: string } | null>(null);
  /** the photo being baked into the filtered copy (see NoirBaker) */
  const [baking, setBaking] = useState<{ uri: string; w: number; h: number } | null>(null);
  const filtering = baking != null;
  const photo = picked ? (noir && noirOut?.src === picked.uri ? noirOut.uri : picked.uri) : null;
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const ref = useRef<ComponentRef<typeof View>>(null);

  if (!data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.groupedBackground }}>
        <Txt tone="secondary">{t('shareScreen.nothing')}</Txt>
      </View>
    );
  }

  const maxH = height - insets.top - 330;
  let w = width - space.xl * 2 * 2;
  let h = w * RATIO[format];
  if (h > maxH) {
    h = maxH;
    w = h / RATIO[format];
  }

  const runNoir = (p: { uri: string; w: number; h: number }) => setBaking(p);

  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, allowsEditing: false });
    if (!r.canceled && r.assets[0]) {
      const p = { uri: r.assets[0].uri, w: r.assets[0].width, h: r.assets[0].height };
      setPicked(p);
      setBg('photo');
      if (noir) runNoir(p);
    }
  };

  const toggleNoir = () => {
    const next = !noir;
    setNoir(next);
    if (next && picked && noirOut?.src !== picked.uri) runNoir(picked);
  };
  const noirChip = picked ? (
    <>
      <View style={{ width: 1, backgroundColor: c.separator, marginHorizontal: space.xs }} />
      <Chip label={filtering ? t('shareScreen.filtering') : t('shareScreen.noir')} icon="wand" selected={noir} onPress={toggleNoir} />
    </>
  ) : null;

  // only the sticker needs transparency; a photo-like card as PNG weighs tens of MB
  const transparent = template === 'sticker';
  const capture = () =>
    captureRef(ref, { format: transparent ? 'png' : 'jpg', quality: transparent ? 1 : 0.92, width: 1080, height: Math.round(1080 * RATIO[format]), handleGLSurfaceViewOnAndroid: template === '3d' });
  const waitingMap = template === '3d' && !mapReady;
  // never capture the color photo while its filtered copy is still being made
  const waitingPhoto = filtering && bg === 'photo' && template !== '3d' && template !== 'sticker';

  const share = async () => {
    setBusy('share');
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, transparent ? { mimeType: 'image/png', UTI: 'public.png', dialogTitle: t('shareScreen.dialog') } : { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: t('shareScreen.dialog') });
      const unlocked = noteShare();
      if (unlocked.length) toast({ icon: 'trophy', title: t('replay.unlocked'), message: t('replay.unlockedMsg') });
    } catch {
      toast({ icon: 'info', tone: 'neutral', title: t('shareScreen.failed') });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    try {
      const perm = await requestPermissionsAsync(true);
      if (!perm.granted) {
        toast({ icon: 'photo', tone: 'neutral', title: t('shareScreen.noPhotos'), message: t('shareScreen.noPhotosMsg') });
        return;
      }
      const uri = await capture();
      await Asset.create(uri);
      toast({ icon: 'checkCircle', title: t('shareScreen.saved') });
      noteShare();
    } catch {
      toast({ icon: 'info', tone: 'neutral', title: t('shareScreen.saveFailed') });
    } finally {
      setBusy(null);
    }
  };

  const templates: { id: Template; label: string; icon: 'mountain' | 'route' | 'layers' | 'sticker' }[] = [
    { id: 'journey', label: t('shareScreen.journey'), icon: 'mountain' },
    ...(hasRoute
      ? [
          { id: 'route' as const, label: t('shareScreen.route'), icon: 'route' as const },
          { id: '3d' as const, label: t('activityScreen.replay3d'), icon: 'layers' as const },
        ]
      : []),
    { id: 'sticker', label: t('shareScreen.sticker'), icon: 'sticker' },
  ];
  const bgs: { id: Bg; label: string }[] = [
    { id: 'night', label: t('shareScreen.bgNight') },
    { id: 'accent', label: t('shareScreen.bgAccent') },
    ...(data.landmark ? [{ id: 'landmark' as const, label: t('shareScreen.bgLandmark') }] : []),
    { id: 'photo', label: photo ? t('shareScreen.yourPhoto') : t('shareScreen.photo') },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      {baking ? (
        <NoirBaker
          key={baking.uri}
          src={baking}
          onDone={(uri) => {
            setNoirOut({ src: baking.uri, uri });
            setBaking(null);
          }}
          onFail={() => {
            setBaking(null);
            setNoir(false);
            toast({ icon: 'info', tone: 'neutral', title: t('shareScreen.filterFailed') });
          }}
        />
      ) : null}
      <View style={{ paddingTop: space.l, paddingHorizontal: space.l, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Kicker>{t('common.share')}</Kicker>
        </View>
        <PressableScale
          onPress={() => router.back()}
          accessibilityLabel={t('common.close')}
          scaleTo={0.9}
          style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={13} color={c.label} weight="bold" />
        </PressableScale>
      </View>

      <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1, paddingVertical: space.l }}>
        <Animated.View
          key={`${template}${format}${template === '3d' ? look : ''}`}
          entering={FadeIn.duration(200)}
          style={{
            borderRadius: radius.card,
            borderCurve: 'continuous',
            overflow: 'hidden',
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.hairline,
            backgroundColor: template === 'sticker' ? (photo ? '#000' : '#3A3A3A') : undefined,
          }}
        >
          {template === 'sticker' && photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View ref={ref} collapsable={false} style={{ backgroundColor: 'transparent' }}>
            <ShareCard data={data} template={template} bg={bg} look={look} photo={photo} w={w} h={h} onMapLoaded={() => setMapReady(true)} />
          </View>
        </Animated.View>
        {template === 'sticker' ? (
          <Txt variant="caption" tone="secondary" style={{ marginTop: space.s }}>
            Fundo transparente: cole por cima da sua foto nos stories.
          </Txt>
        ) : null}
      </View>

      <View style={{ gap: space.m, paddingBottom: Math.max(insets.bottom, space.l) }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
          {templates.map((tp) => (
            <Chip
              key={tp.id}
              label={tp.label}
              icon={tp.icon}
              selected={template === tp.id}
              onPress={() => {
                if (tp.id === '3d' && template !== '3d') setMapReady(false);
                setTemplate(tp.id);
              }}
            />
          ))}
          <View style={{ width: 1, backgroundColor: c.separator, marginHorizontal: space.xs }} />
          {(Object.keys(RATIO) as Format[]).map((f) => (
            <Chip
              key={f}
              label={tDyn(`shareScreen.${f}`)}
              selected={format === f}
              onPress={() => {
                if (template === '3d' && f !== format) setMapReady(false);
                setFormat(f);
              }}
            />
          ))}
        </ScrollView>
        {template === '3d' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
            {(
              [
                ['satellite', t('replay.satellite')],
                ['map', t('replay.map')],
              ] as const
            ).map(([id, label]) => (
              <Chip
                key={id}
                label={label}
                icon={id === 'satellite' ? 'globe' : 'map'}
                selected={look === id}
                onPress={() => {
                  if (id !== look) setMapReady(false);
                  setLook(id);
                }}
              />
            ))}
          </ScrollView>
        ) : template !== 'sticker' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
            {bgs.map((b) => (
              <Chip key={b.id} label={b.label} icon={b.id === 'photo' ? 'photo' : undefined} selected={bg === b.id} onPress={() => (b.id === 'photo' ? pickPhoto() : setBg(b.id))} />
            ))}
            {bg === 'photo' ? noirChip : null}
          </ScrollView>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
            <Chip label={photo ? t('shareScreen.changePreview') : t('shareScreen.previewPhoto')} icon="photo" onPress={pickPhoto} />
            {noirChip}
          </ScrollView>
        )}
        <View style={{ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, marginTop: space.xs }}>
          <PressableScale
            onPress={save}
            disabled={busy != null || waitingMap || waitingPhoto}
            accessibilityLabel={t('shareScreen.saveToGallery')}
            style={{ width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', opacity: busy === 'save' ? 0.5 : 1 }}
          >
            <Icon name="download" size={20} color="#FFFFFF" />
          </PressableScale>
          {template === '3d' && replayVideoAvailable && data.activity ? (
            // the 3D template is a flyover: render it as a video (in the background) and watch it on the replay screen
            <Button
              label={t('replay.shareVideo')}
              arrow
              style={{ flex: 1 }}
              onPress={() => {
                if (!requestReplayVideo(data.activity!.id, look)) return;
                router.push({ pathname: '/replay/[id]', params: { id: data.activity!.id, video: '1', look } });
              }}
            />
          ) : (
            <Button label={waitingMap ? t('shareScreen.loadingMap') : t('common.share')} arrow style={{ flex: 1 }} loading={busy === 'share' || waitingPhoto} disabled={waitingMap || waitingPhoto} onPress={share} />
          )}
        </View>
      </View>
    </View>
  );
}


/**
 * Bakes the B&W filter into a picked photo. Library photos may be HEIC and keep
 * their rotation in EXIF, neither of which expo-gl's decoder understands. So the
 * photo is first drawn by iOS/Android itself in an off-screen view (any format,
 * rotation applied) and captured as a plain JPEG, which then goes through the shader.
 */
function NoirBaker({ src, onDone, onFail }: { src: { uri: string; w: number; h: number }; onDone: (uri: string) => void; onFail: () => void }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [size, setSize] = useState(src.w > 0 && src.h > 0 ? { w: src.w, h: src.h } : null);
  const started = useRef(false);

  const bake = async (pw: number, ph: number) => {
    if (started.current) return;
    started.current = true;
    try {
      // let the decoded image reach the screen before snapshotting it
      await new Promise((r) => setTimeout(r, 150));
      const flat = await captureRef(ref, { format: 'jpg', quality: 0.95, width: pw, height: ph, result: 'tmpfile' });
      onDone(await applyNoir(flat, pw, ph));
    } catch {
      onFail();
    }
  };

  const k = size ? Math.min(1, 2048 / Math.max(size.w, size.h)) : 1;
  const pw = size ? Math.round(size.w * k) : 4;
  const ph = size ? Math.round(size.h * k) : 4;
  const dpr = PixelRatio.get();

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -20000, top: 0 }}>
      <View ref={ref} collapsable={false} style={{ width: pw / dpr, height: ph / dpr }}>
        <Image
          key={size ? `${size.w}x${size.h}` : 'probe'}
          source={{ uri: src.uri }}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
          onError={onFail}
          onLoad={(e) => {
            const { width: sw, height: sh } = e.source;
            // the picker's size may be missing or pre-rotation: trust the decoded one
            if (sw > 0 && sh > 0 && (!size || Math.abs(sw / sh - size.w / size.h) > 0.02)) {
              setSize({ w: sw, h: sh });
              return;
            }
            if (size) bake(pw, ph);
          }}
        />
      </View>
    </View>
  );
}
