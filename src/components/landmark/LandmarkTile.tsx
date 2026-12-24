import { StyleSheet, View } from 'react-native';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Icon, Photo, PressableScale, ProgressBar, Txt } from '@/components/ui';
import { kindLabel } from '@/data/landmarks';
import { hasLandmarkPhoto, landmarkPhoto } from '@/data/photos';
import { meters } from '@/domain/format';
import type { Landmark } from '@/domain/types';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

/** B&W photo tile of a landmark — used in grids and pickers. */
export function LandmarkTile({
  landmark,
  progress = 0,
  width,
  height = 196,
  caption,
  selected,
  done,
  locked,
  onPress,
}: {
  landmark: Landmark;
  progress?: number;
  width: number;
  height?: number;
  caption?: string;
  selected?: boolean;
  done?: boolean;
  locked?: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  const units = useProfile((s) => s.units);
  const own = hasLandmarkPhoto(landmark.id);
  const small = width < 160;
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      scaleTo={0.97}
      accessibilityLabel={`${landmark.name}, ${meters(landmark.total, units)}${locked ? ', Cume Pro' : ''}`}
      accessibilityState={{ selected }}
      style={{ width, height, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: c.card }}
    >
      <Photo source={landmarkPhoto(landmark)} style={StyleSheet.absoluteFill} fade={0.92} fadeFrom={own ? 0.3 : 0.1} />
      {!own ? (
        // category photo as texture + the landmark's own silhouette, so it is still recognisable
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: height * 0.34, alignItems: 'center', opacity: 0.95 }}>
          <LandmarkArt landmark={landmark} progress={done ? 1 : progress} height={height * 0.42} width={width * 0.8} base="rgba(255,255,255,0.82)" done={c.accent} />
        </View>
      ) : null}
      <View style={{ position: 'absolute', top: space.m, left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ height: 24, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: 'rgba(5,5,5,0.55)', justifyContent: 'center' }}>
          <Txt variant="label" tone="white" style={{ fontSize: 10 }} numberOfLines={1}>
            {small ? meters(landmark.total, units) : `${kindLabel(landmark.kind)} · ${meters(landmark.total, units)}`}
          </Txt>
        </View>
        {done || locked ? (
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: done ? c.accent : 'rgba(5,5,5,0.55)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={done ? 'flag' : 'lock'} size={12} color={done ? c.onAccent : '#FFFFFF'} />
          </View>
        ) : null}
      </View>
      <View style={{ position: 'absolute', left: space.m, right: space.m, bottom: space.m, gap: 4 }}>
        <Txt variant="title3" tone="white" numberOfLines={2}>
          {landmark.name}
        </Txt>
        {caption ? (
          <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.68)' }} numberOfLines={1}>
            {caption}
          </Txt>
        ) : null}
        {progress > 0 && !done ? <ProgressBar value={progress} height={4} track="rgba(255,255,255,0.18)" style={{ marginTop: 4 }} /> : null}
      </View>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius.card,
            borderCurve: 'continuous',
            borderWidth: selected ? 2.5 : StyleSheet.hairlineWidth,
            borderColor: selected ? c.accent : c.hairline,
          },
        ]}
      />
    </PressableScale>
  );
}
