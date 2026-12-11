import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, type MapType } from 'react-native-maps';

import { buildTrack, followCamera, headingAt, overviewCamera, positionAt, turnTowards, type ReplayTrack } from '@/domain/replay';
import type { RoutePoint } from '@/domain/types';
import { Icon } from '@/components/ui/Icon';
import { useColors } from '@/theme';

export type MapLook = 'map' | 'satellite';

// Not 'hybridFlyover': flyover drapes overlays onto the 3D photo mesh, whose
// tiles stream in at varying detail as the camera moves, so the route line
// came out thicker and thinner along the replay. Plain 'hybrid' still tilts
// in 3D but keeps polylines as flat vectors with a constant width.
const MAP_TYPE: Record<MapLook, MapType> = Platform.select({
  ios: { map: 'mutedStandard', satellite: 'hybrid' },
  default: { map: 'standard', satellite: 'hybrid' },
});

/** Google Maps has no dark mode switch: a compact Noir style. */
const DARK_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#151515' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a8a8a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#101010' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a2a2a' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0b0b0b' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

function lookProps(look: MapLook) {
  return {
    mapType: MAP_TYPE[look],
    userInterfaceStyle: 'dark' as const,
    customMapStyle: Platform.OS === 'android' && look === 'map' ? DARK_STYLE : undefined,
  };
}

const toLatLng = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng });

function Dot({ size, color, border }: { size: number; color: string; border: string }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: 3, borderColor: border }} />;
}

/**
 * Relive-style flyover on a real map: overview → swoop to the start → chase
 * camera follows the runner → pull back to the whole route.
 * `playId` restarts it; progress is reported in meters.
 */
export function ReplayMap({
  track,
  look,
  playId,
  duration,
  reduce,
  legalInset = 0,
  hold,
  stops,
  stopMs = 2600,
  onStop,
  onProgress,
  onDone,
  style,
}: {
  track: ReplayTrack;
  look: MapLook;
  playId: number;
  duration: number;
  reduce?: boolean;
  /** bottom space taken by overlays, so the map's legal label stays visible */
  legalInset?: number;
  /** keep the camera on the overview and don't start until released */
  hold?: boolean;
  /** meters along the track where the flyover pauses (photos), ascending */
  stops?: number[];
  stopMs?: number;
  onStop?: (index: number) => void;
  onProgress: (meters: number) => void;
  onDone: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const ref = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [head, setHead] = useState(0);
  const [done, setDone] = useState(false);
  const coords = useMemo(() => track.points.map(toLatLng), [track]);
  // MapKit rasterizes a polyline when it is added; lines added while the
  // camera moves every frame came out with inconsistent widths. So nothing is
  // added during playback: the full lime trail is laid down first, covered by
  // the grey route in small pieces, and pieces are only *removed* as the dot
  // passes, revealing the lime underneath.
  const chunk = Math.max(1, Math.ceil(coords.length / 300));
  const pieces = useMemo(() => {
    const out: (typeof coords)[] = [];
    for (let i = 0; i < coords.length - 1; i += chunk) out.push(coords.slice(i, Math.min(coords.length, i + chunk + 1)));
    return out;
  }, [coords, chunk]);

  // the dot moves every frame; the stats overlay only needs ~10 updates/s
  const report = useEffectEvent((m: number, stats = true) => {
    setHead(m);
    if (stats) onProgress(m);
  });
  const reset = useEffectEvent(() => {
    setDone(false);
    report(0);
  });
  const finish = useEffectEvent(() => {
    setDone(true);
    onDone();
  });
  const stopAt = useEffectEvent((i: number) => onStop?.(i));
  const stopKey = stops?.join(',') ?? '';

  useEffect(() => {
    const map = ref.current;
    if (!ready || hold || !map || track.points.length < 2) return;
    let cancelled = false;
    let raf = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(() => !cancelled && fn(), ms));

    reset();
    map.setCamera(overviewCamera(track, width));

    if (reduce) {
      later(() => {
        report(track.total);
        finish();
      }, 0);
      return () => timers.forEach(clearTimeout);
    }

    let hd = headingAt(track, 0);
    later(() => map.animateCamera(followCamera(track, positionAt(track, 0), hd, width), { duration: 1800 }), 700);
    later(() => {
      let t0 = performance.now();
      let last = t0;
      let lastStats = 0;
      const marks = stopKey ? stopKey.split(',').map(Number) : [];
      let si = 0;
      let holdUntil = 0;
      const tick = () => {
        if (cancelled) return;
        const now = performance.now();
        // paused on a photo: the clock doesn't advance
        if (now < holdUntil) {
          t0 += now - last;
          last = now;
          raf = requestAnimationFrame(tick);
          return;
        }
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const k = Math.min(1, (now - t0) / duration);
        // gentle start and end, constant speed in between
        const e = k < 0.12 ? (k * k) / 0.2112 : k > 0.88 ? 1 - ((1 - k) * (1 - k)) / 0.2112 : (k - 0.06) / 0.88;
        const m = e * track.total;
        hd = turnTowards(hd, headingAt(track, m), dt);
        map.setCamera(followCamera(track, positionAt(track, m), hd, width));
        const stats = now - lastStats > 100 || k >= 1;
        if (stats) lastStats = now;
        report(m, stats);
        if (si < marks.length && m >= marks[si] && k < 1) {
          report(m, true);
          stopAt(si);
          si++;
          holdUntil = now + stopMs;
          raf = requestAnimationFrame(tick);
          return;
        }
        if (k < 1) raf = requestAnimationFrame(tick);
        else {
          map.animateCamera(overviewCamera(track, width), { duration: 2200 });
          later(finish, 1400);
        }
      };
      raf = requestAnimationFrame(tick);
    }, 2600);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
  }, [ready, hold, playId, track, width, duration, reduce, stopKey, stopMs]);

  const pos = positionAt(track, head);
  const passed = head >= track.total ? pieces.length : Math.min(pieces.length, Math.floor(pos.idx / chunk));
  const cover = look === 'satellite' ? '#E4E4E4' : '#5A5A5A';
  const ov = overviewCamera(track, width);

  return (
    <MapView
      ref={ref}
      provider={PROVIDER_DEFAULT}
      style={style}
      initialCamera={ov}
      legalLabelInsets={{ top: 0, left: 0, right: 0, bottom: legalInset }}
      {...lookProps(look)}
      showsPointsOfInterests={false}
      showsCompass={false}
      showsScale={false}
      toolbarEnabled={false}
      pitchEnabled={done}
      rotateEnabled={done}
      scrollEnabled={done}
      zoomEnabled={done}
      onMapReady={() => setReady(true)}
    >
      {/* order matters (no z-index for overlays on iOS): lime first, covers on top */}
      <Polyline coordinates={coords} strokeColor={c.accent} strokeWidth={6} lineJoin="round" lineCap="round" />
      {pieces.slice(passed).map((piece, j) => (
        <Polyline key={passed + j} coordinates={piece} strokeColor={cover} strokeWidth={8} lineJoin="round" lineCap="round" />
      ))}
      <Marker coordinate={coords[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
        <Dot size={14} color="#FFFFFF" border={c.accent} />
      </Marker>
      {(stops ?? []).map((sm, j) => (
        <Marker key={`photo${j}`} coordinate={toLatLng(positionAt(track, sm))} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={2}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="camera" size={11} color="#0A0A0A" />
          </View>
        </Marker>
      ))}
      <Marker coordinate={toLatLng(pos)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={3}>
        <Dot size={20} color={c.accent} border="#FFFFFF" />
      </Marker>
    </MapView>
  );
}

/** Static tilted 3D view of the whole route — used by share cards. */
export function RouteMap3D({
  route,
  look,
  width,
  height,
  onLoaded,
}: {
  route: RoutePoint[];
  look: MapLook;
  width: number;
  height: number;
  onLoaded?: () => void;
}) {
  const c = useColors();
  const track = useMemo(() => buildTrack(route), [route]);
  const loaded = useEffectEvent(() => onLoaded?.());
  // tiles can fail to report "loaded" (offline, missing key): never block sharing
  useEffect(() => {
    const t = setTimeout(loaded, 4000);
    return () => clearTimeout(t);
  }, []);
  const coords = useMemo(() => track.points.map(toLatLng), [track]);
  const cam = overviewCamera(track, width, 55);
  // the card can be narrower than tall; fit the route to the narrower side
  const fit = { ...cam, altitude: cam.altitude * Math.max(1, height / width) * 0.85 };
  return (
    <MapView
      provider={PROVIDER_DEFAULT}
      style={{ width, height }}
      camera={fit}
      {...lookProps(look)}
      showsPointsOfInterests={false}
      showsCompass={false}
      showsScale={false}
      toolbarEnabled={false}
      pitchEnabled={false}
      rotateEnabled={false}
      scrollEnabled={false}
      zoomEnabled={false}
      onMapLoaded={() => setTimeout(() => onLoaded?.(), 350)}
    >
      <Polyline coordinates={coords} strokeColor={c.accent} strokeWidth={5} lineJoin="round" lineCap="round" />
      <Marker coordinate={coords[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
        <Dot size={14} color="#FFFFFF" border={c.accent} />
      </Marker>
      <Marker coordinate={coords[coords.length - 1]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
        <Dot size={18} color={c.accent} border="#FFFFFF" />
      </Marker>
    </MapView>
  );
}
