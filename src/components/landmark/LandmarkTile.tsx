import { View } from 'react-native';

import { LandmarkArt } from '@/components/three/LandmarkArt';
import { Icon, PressableScale, Txt } from '@/components/ui';
import { KIND_LABEL } from '@/data/landmarks';
import { meters } from '@/domain/format';
import type { Landmark } from '@/domain/types';
import { radius, space, useColors } from '@/theme';

/** Night tile with the landmark silhouette — used in grids and pickers. */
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
  const artH = height * 0.5;
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      accessibilityLabel={`${landmark.name}, ${meters(landmark.total)}`}
      accessibilityState={{ selected }}
      style={{
        width,
        height,
        borderRadius: radius.card,
        borderCurve: 'continuous',
        backgroundColor: c.night,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: selected ? c.accent : 'transparent',
      }}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: height * 0.36, alignItems: 'center' }}>
        <LandmarkArt landmark={landmark} progress={done ? 1 : progress} height={artH} width={width * 0.86} base="#2A313C" done={c.accent} />
      </View>
      <View style={{ position: 'absolute', left: space.m, right: space.m, bottom: space.m, gap: 2 }}>
        <Txt variant="caption2" style={{ color: 'rgba(255,255,255,0.55)', letterSpacing: 0.6 }} numberOfLines={1}>
          {width >= 160 ? `${KIND_LABEL[landmark.kind].toUpperCase()} · ${meters(landmark.total)}` : meters(landmark.total)}
        </Txt>
        <Txt variant="headline" tone="white" numberOfLines={1}>
          {landmark.name}
        </Txt>
        {caption ? (
          <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.7)' }} numberOfLines={1}>
            {caption}
          </Txt>
        ) : null}
      </View>
      {done || locked ? (
        <View
          style={{
            position: 'absolute',
            top: space.m,
            right: space.m,
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: done ? c.accent : 'rgba(255,255,255,0.14)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={done ? 'flag' : 'lock'} size={12} color="#FFFFFF" />
        </View>
      ) : null}
    </PressableScale>
  );
}
