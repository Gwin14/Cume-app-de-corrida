import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Button, IconTile, PressableScale, Txt } from '@/components/ui';
import { getLandmark } from '@/data/landmarks';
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
          style={{ width: cell, borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: c.night, overflow: 'hidden', padding: space.m, gap: space.s }}
        >
          <View style={{ alignItems: 'center', height: cell * 0.62, justifyContent: 'flex-end' }}>
            <LandmarkArt landmark={p.l} progress={p.cp.at / p.l.total} height={cell * 0.58} width={cell - space.m * 2} base="#2A313C" />
          </View>
          <View style={{ gap: 2 }}>
            <Txt variant="caption2" style={{ color: 'rgba(255,255,255,0.55)' }} numberOfLines={1}>
              {p.l.name.toUpperCase()} · {meters(p.cp.at, units)}
            </Txt>
            <Txt variant="subhead" weight="600" tone="white" numberOfLines={2}>
              {p.cp.name}
            </Txt>
            <Txt variant="caption2" style={{ color: 'rgba(255,255,255,0.45)' }}>
              {shortDate(p.at)}
            </Txt>
          </View>
        </PressableScale>
      ))}
    </ScrollView>
  );
}
