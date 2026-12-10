import { useEffect, useMemo, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';

import { downsample, regionFor } from '@/domain/geo';
import type { RoutePoint } from '@/domain/types';
import { useColors } from '@/theme';

/**
 * Native map with the route. Static (fits the whole route) or live (camera
 * follows the last point). Apple Maps on iOS; works inside Expo Go.
 */
export function RouteMap({
  route,
  live,
  current,
  dark,
  style,
  interactive = true,
}: {
  route: RoutePoint[];
  live?: boolean;
  current?: { lat: number; lng: number } | null;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
}) {
  const c = useColors();
  const ref = useRef<MapView>(null);
  // the live tracker grows `route` in place, so its length is part of the key
  const count = route.length;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const coords = useMemo(() => downsample(route, 600).map((p) => ({ latitude: p.lat, longitude: p.lng })), [route, count]);
  const region = useMemo(() => (route.length > 1 ? regionFor(route) : current ? { latitude: current.lat, longitude: current.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 } : undefined), [route, current]);

  useEffect(() => {
    if (!live || !current) return;
    ref.current?.animateCamera({ center: { latitude: current.lat, longitude: current.lng }, zoom: 16 }, { duration: 600 });
  }, [live, current]);

  if (!region) return <View style={[{ flex: 1, backgroundColor: c.tertiaryFill }, style]} />;
  const start = coords[0];
  const end = coords[coords.length - 1];
  return (
    <MapView
      ref={ref}
      provider={PROVIDER_DEFAULT}
      style={[{ flex: 1 }, style]}
      initialRegion={region}
      userInterfaceStyle={dark ? 'dark' : c.scheme}
      showsPointsOfInterests={false}
      showsCompass={false}
      showsScale={false}
      pitchEnabled={interactive}
      rotateEnabled={interactive}
      scrollEnabled={interactive}
      zoomEnabled={interactive}
      toolbarEnabled={false}
      onMapReady={() => {
        if (!live && coords.length > 1) ref.current?.fitToCoordinates(coords, { edgePadding: { top: 48, right: 40, bottom: 48, left: 40 }, animated: false });
      }}
    >
      {coords.length > 1 ? <Polyline coordinates={coords} strokeColor={c.accent} strokeWidth={5} lineJoin="round" lineCap="round" /> : null}
      {!live && start ? (
        <Marker coordinate={start} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: c.accent }} />
        </Marker>
      ) : null}
      {(live ? current : end) ? (
        <Marker
          coordinate={live && current ? { latitude: current.lat, longitude: current.lng } : end}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={false}
        >
          <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c.accent, borderWidth: 3, borderColor: '#FFFFFF' }} />
        </Marker>
      ) : null}
    </MapView>
  );
}
