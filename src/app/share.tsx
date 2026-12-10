import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { RouteThumb } from '@/components/activity/RouteThumb';
import { TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, Chip, Icon, PressableScale, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { noteShare } from '@/domain/engine';
import { distLabel, duration, meters, pace, paceUnit, shortDate } from '@/domain/format';
import type { Activity, Landmark } from '@/domain/types';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

type Template = 'journey' | 'route' | 'sticker';
type Bg = 'night' | 'accent' | 'light' | 'photo';
type Format = 'story' | 'post' | 'square';
const RATIO: Record<Format, number> = { story: 16 / 9, post: 5 / 4, square: 1 };
const FORMAT_LABEL: Record<Format, string> = { story: 'Story', post: 'Post', square: 'Quadrado' };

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
      headline: l && a.credit > 0 ? `+${meters(a.credit, units)} no ${l.name}` : distLabel(a.distanceM, units),
      stats: [
        ['Distância', distLabel(a.distanceM, units)],
        ['Tempo', duration(a.durationSec)],
        a.type === 'stairs' ? ['Subida', `${Math.round(a.elevationGainM)} m`] : [`Ritmo ${paceUnit(units)}`, pace(a.durationSec, a.distanceM, units)],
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
      kicker: cp ? 'CARTÃO-POSTAL' : done ? 'CUME CONQUISTADO' : 'EM JORNADA',
      headline: cp ? cp.name : done ? l.name : `${Math.round(((jp?.progress ?? 0) / l.total) * 100)}% do ${l.name}`,
      stats: [
        [l.kind === 'crossing' ? 'Distância' : 'Altura', meters(cp ? cp.at : l.total, units)],
        ['Lugar', l.place],
        ['Sequência', `${streak} ${streak === 1 ? 'dia' : 'dias'}`],
      ],
    };
  }
  return null;
}

function ShareCard({ data, template, bg, photo, w, h }: { data: CardData; template: Template; bg: Bg; photo: string | null; w: number; h: number }) {
  const c = useColors();
  const dark = bg !== 'light';
  const fg = dark ? '#FFFFFF' : '#101318';
  const sub = dark ? 'rgba(255,255,255,0.7)' : 'rgba(16,19,24,0.6)';
  const background = template === 'sticker' ? 'transparent' : bg === 'night' ? c.night : bg === 'accent' ? c.accent : bg === 'light' ? '#F4EFE9' : '#000000';
  const pad = w * 0.075;
  const art = data.landmark;
  const tall = h / w > 1.4;
  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {data.stats.map(([k, v]) => (
        <View key={k} style={{ gap: 2, flexShrink: 1 }}>
          <Txt style={{ color: sub, fontSize: w * 0.032, fontWeight: '600' }} numberOfLines={1}>
            {k}
          </Txt>
          <Txt style={{ color: fg, fontSize: w * 0.058, fontWeight: '700', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
            {v}
          </Txt>
        </View>
      ))}
    </View>
  );
  const brand = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name="mountain" size={w * 0.045} color={bg === 'accent' ? '#FFFFFF' : c.accent} />
      <Txt style={{ color: fg, fontSize: w * 0.04, fontWeight: '800', letterSpacing: 2 }}>CUME</Txt>
    </View>
  );

  if (template === 'sticker') {
    return (
      <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center', gap: w * 0.04 }}>
        {art ? <LandmarkArt landmark={art} progress={data.progress} height={h * 0.3} width={w * 0.7} base="rgba(255,255,255,0.35)" done={c.accent} /> : null}
        <Txt style={{ color: '#FFFFFF', fontSize: w * 0.085, fontWeight: '800', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8 }} numberOfLines={2}>
          {data.headline}
        </Txt>
        <View style={{ flexDirection: 'row', gap: w * 0.06 }}>
          {data.stats.map(([k, v]) => (
            <View key={k} style={{ alignItems: 'center' }}>
              <Txt style={{ color: '#FFFFFF', fontSize: w * 0.06, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6 }} numberOfLines={1}>
                {v}
              </Txt>
              <Txt style={{ color: 'rgba(255,255,255,0.85)', fontSize: w * 0.032, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6 }}>{k}</Txt>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="mountain" size={w * 0.045} color="#FFFFFF" />
          <Txt style={{ color: '#FFFFFF', fontSize: w * 0.04, fontWeight: '800', letterSpacing: 2 }}>CUME</Txt>
        </View>
      </View>
    );
  }

  return (
    <View style={{ width: w, height: h, backgroundColor: background, overflow: 'hidden' }}>
      {bg === 'photo' && photo ? (
        <>
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.32)' }]} />
        </>
      ) : null}
      <View style={{ flex: 1, padding: pad, justifyContent: 'space-between' }}>
        <View style={{ gap: w * 0.015 }}>
          {brand}
          <Txt style={{ color: bg === 'accent' ? 'rgba(255,255,255,0.85)' : c.accent, fontSize: w * 0.034, fontWeight: '700', letterSpacing: 1.4, marginTop: w * 0.04 }} numberOfLines={1}>
            {data.kicker}
          </Txt>
          <Txt style={{ color: fg, fontSize: w * (tall ? 0.1 : 0.085), fontWeight: '800', letterSpacing: -0.5 }} numberOfLines={2} adjustsFontSizeToFit>
            {data.headline}
          </Txt>
        </View>
        <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
          {data.activity?.route && data.activity.route.length > 4 && (template === 'route' || !art) ? (
            <RouteThumb route={data.activity.route} width={w - pad * 2} height={h * (tall ? 0.42 : 0.34)} color={bg === 'accent' ? '#FFFFFF' : c.accent} stroke={w * 0.014} />
          ) : art ? (
            <LandmarkArt
              landmark={art}
              progress={data.progress}
              height={h * (tall ? 0.36 : 0.32)}
              width={w - pad * 2}
              base={dark ? 'rgba(255,255,255,0.16)' : 'rgba(16,19,24,0.12)'}
              done={bg === 'accent' ? '#FFFFFF' : c.accent}
            />
          ) : (
            <Icon name={data.activity ? TYPE_ICON[data.activity.type] : 'run'} size={w * 0.3} color={fg} />
          )}
        </View>
        {stats}
      </View>
    </View>
  );
}

export default function ShareScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const data = useCardData();
  const hasRoute = !!data?.activity?.route && data.activity.route.length > 4;
  const [template, setTemplate] = useState<Template>('journey');
  const [bg, setBg] = useState<Bg>('night');
  const [format, setFormat] = useState<Format>('story');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const ref = useRef<ComponentRef<typeof View>>(null);

  if (!data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.groupedBackground }}>
        <Txt tone="secondary">Nada para compartilhar.</Txt>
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

  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, allowsEditing: false });
    if (!r.canceled && r.assets[0]) {
      setPhoto(r.assets[0].uri);
      setBg('photo');
    }
  };

  const capture = () => captureRef(ref, { format: 'png', quality: 1, width: 1080, height: Math.round(1080 * RATIO[format]) });

  const share = async () => {
    setBusy('share');
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Compartilhar conquista' });
      const unlocked = noteShare();
      if (unlocked.length) toast({ icon: 'trophy', title: 'Conquista desbloqueada', message: 'Inspiração: você compartilhou sua primeira conquista.' });
    } catch {
      toast({ icon: 'info', tone: 'neutral', title: 'Não foi possível compartilhar' });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    try {
      const perm = await requestPermissionsAsync(true);
      if (!perm.granted) {
        toast({ icon: 'photo', tone: 'neutral', title: 'Sem acesso às fotos', message: 'Permita nos Ajustes para salvar imagens.' });
        return;
      }
      const uri = await capture();
      await Asset.create(uri);
      toast({ icon: 'checkCircle', title: 'Salvo na galeria' });
      noteShare();
    } catch {
      toast({ icon: 'info', tone: 'neutral', title: 'Não foi possível salvar' });
    } finally {
      setBusy(null);
    }
  };

  const templates: { id: Template; label: string; icon: 'mountain' | 'route' | 'sticker' }[] = [
    { id: 'journey', label: 'Jornada', icon: 'mountain' },
    ...(hasRoute ? [{ id: 'route' as const, label: 'Rota', icon: 'route' as const }] : []),
    { id: 'sticker', label: 'Adesivo', icon: 'sticker' },
  ];
  const bgs: { id: Bg; label: string }[] = [
    { id: 'night', label: 'Noite' },
    { id: 'accent', label: 'Laranja' },
    { id: 'light', label: 'Claro' },
    { id: 'photo', label: photo ? 'Sua foto' : 'Foto…' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <View style={{ paddingTop: space.l, paddingHorizontal: space.l, flexDirection: 'row', alignItems: 'center' }}>
        <Txt variant="headline" style={{ flex: 1 }} align="center">
          Compartilhar
        </Txt>
        <PressableScale
          onPress={() => router.back()}
          accessibilityLabel="Fechar"
          scaleTo={0.9}
          style={{ position: 'absolute', right: space.l, top: space.l - 4, width: 32, height: 32, borderRadius: 16, backgroundColor: c.tertiaryFill, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={12} color={c.secondaryLabel} weight="bold" />
        </PressableScale>
      </View>

      <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1, paddingVertical: space.l }}>
        <Animated.View
          key={`${template}${format}`}
          entering={FadeIn.duration(200)}
          style={{
            borderRadius: radius.card,
            borderCurve: 'continuous',
            overflow: 'hidden',
            boxShadow: '0 8px 30px rgba(0,0,0,0.18)',
            backgroundColor: template === 'sticker' ? (photo ? '#000' : '#5A6270') : undefined,
          }}
        >
          {template === 'sticker' && photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View ref={ref} collapsable={false} style={{ backgroundColor: 'transparent' }}>
            <ShareCard data={data} template={template} bg={bg} photo={photo} w={w} h={h} />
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
          {templates.map((t) => (
            <Chip key={t.id} label={t.label} icon={t.icon} selected={template === t.id} onPress={() => setTemplate(t.id)} />
          ))}
          <View style={{ width: 1, backgroundColor: c.separator, marginHorizontal: space.xs }} />
          {(Object.keys(RATIO) as Format[]).map((f) => (
            <Chip key={f} label={FORMAT_LABEL[f]} selected={format === f} onPress={() => setFormat(f)} />
          ))}
        </ScrollView>
        {template !== 'sticker' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
            {bgs.map((b) => (
              <Chip key={b.id} label={b.label} icon={b.id === 'photo' ? 'photo' : undefined} selected={bg === b.id} onPress={() => (b.id === 'photo' ? pickPhoto() : setBg(b.id))} />
            ))}
          </ScrollView>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
            <Chip label={photo ? 'Trocar foto de prévia' : 'Prévia com sua foto'} icon="photo" onPress={pickPhoto} />
          </ScrollView>
        )}
        <View style={{ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, marginTop: space.xs }}>
          <Button label="Salvar" icon="download" variant="secondary" style={{ flex: 1 }} loading={busy === 'save'} onPress={save} />
          <Button label="Compartilhar" icon="share" style={{ flex: 1.4 }} loading={busy === 'share'} onPress={share} />
        </View>
      </View>
    </View>
  );
}

