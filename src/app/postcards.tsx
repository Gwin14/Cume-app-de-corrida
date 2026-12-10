import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, IconTile, Photo, PressableScale, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
import { hasLandmarkPhoto, landmarkPhoto } from '@/data/photos';
import { meters, shortDate } from '@/domain/format';
import { useGame } from '@/store/game';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

export default function PostcardsScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const postcards = useGame((s) => s.postcards);
  const list = useMemo(
    () =>
      Object.entries(postcards)
        .map(([key, at]) => {
          const [lid, idx] = key.split(':');
          const l = getLandmark(lid);
          const cp = l?.checkpoints[Number(idx)];
          return l && cp ? { key, lid, idx: Number(idx), l, cp, at } : null;
        })
        .filter((x) => !!x)
        .sort((a, b) => b.at - a.at),
    [postcards],
  );
  const cell = (width - space.l * 2 - space.m) / 2;

  if (!list.length) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.l, backgroundColor: c.groupedBackground }}>
        <IconTile name="postcard" size={64} />
        <Txt variant="title3" align="center">
          Seu álbum de viagem
        </Txt>
        <Txt variant="callout" tone="secondary" align="center">
          Cada marco alcançado numa jornada vira um cartão-postal com uma curiosidade do lugar.
        </Txt>
        <Button label="Iniciar atividade" icon="play" full={false} onPress={() => router.push('/run/setup')} />
      </View>
    );
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, paddingBottom: 60, flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
      {list.map((p) => (
        <PressableScale
          key={p.key}
          onPress={() => router.push(`/checkpoint/${p.lid}/${p.idx}`)}
          style={{ width: cell, height: cell * 1.38, borderRadius: radius.tile + 4, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}
        >
          <Photo source={landmarkPhoto(p.l)} style={{ flex: 1 }} fade={0.95} fadeFrom={0.25} top={0}>
            {!hasLandmarkPhoto(p.l.id) ? (
              <View style={{ position: 'absolute', top: space.l, left: 0, right: 0, alignItems: 'center' }}>
                <LandmarkArt landmark={p.l} progress={p.cp.at / p.l.total} height={cell * 0.6} width={cell - space.m * 2} base="rgba(255,255,255,0.8)" />
              </View>
            ) : null}
            <View style={{ position: 'absolute', top: space.s, right: space.s, width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.accent, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-12deg' }] }}>
              <Txt mono weight="700" style={{ color: c.accent, fontSize: 12 }}>
                {String(p.idx + 1).padStart(2, '0')}
              </Txt>
            </View>
            <View style={{ flex: 1, justifyContent: 'flex-end', padding: space.m, gap: 3 }}>
              <Txt variant="label" style={{ color: 'rgba(255,255,255,0.62)', fontSize: 10 }} numberOfLines={1}>
                {p.l.name} · {meters(p.cp.at, units)}
              </Txt>
              <Txt variant="headline" tone="white" numberOfLines={2}>
                {p.cp.name}
              </Txt>
              <Txt variant="script" style={{ color: c.accent, fontSize: 18, lineHeight: 20 }}>
                {shortDate(p.at)}
              </Txt>
            </View>
          </Photo>
        </PressableScale>
      ))}
    </ScrollView>
  );
}
