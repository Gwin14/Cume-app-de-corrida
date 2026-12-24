/**
 * Interactive 3D diorama of a landmark, rendered with three.js on expo-gl
 * (works in Expo Go). Drag horizontally to orbit; vertical drags fall through
 * to the parent ScrollView. Progress animates as a "fill" with a glowing front.
 */
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PanResponder, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import * as THREE from 'three';

import type { Landmark } from '@/domain/types';
import { useColors } from '@/theme';
import { buildLandmark, type Built } from '@/three/builders';
import { makeUniforms, noir, skyMaterial, type SceneUniforms } from '@/three/materials';

import { LandmarkArt } from './LandmarkArt';

export type LandmarkSceneProps = {
  landmark: Landmark;
  /** 0..1 */
  progress: number;
  /** animate the fill from this value on mount (defaults to 0 when `intro`) */
  from?: number;
  height?: number;
  interactive?: boolean;
  autoRotate?: boolean;
  intro?: boolean;
  /** [top, horizon] */
  sky?: [string, string];
  /** >1 = further away */
  zoom?: number;
  /** push the model down by this fraction of the view (room for overlaid text) */
  shiftY?: number;
  style?: ViewStyle;
  paused?: boolean;
  /** called once the fill animation reaches the target */
  onFilled?: () => void;
};

const FOV = 30;

/**
 * three r163+ refuses any context that is `instanceof WebGLRenderingContext`.
 * expo-gl's GLES3 context inherits from that class, so a real WebGL2 context is
 * rejected. When the context does expose WebGL2 (vertex array objects), hide the
 * WebGL1 global just for the constructor; a true GLES2 context still throws and
 * falls back to the 2D art.
 */
function createRenderer(canvas: HTMLCanvasElement, gl: ExpoWebGLRenderingContext) {
  const g = globalThis as { WebGLRenderingContext?: unknown };
  const isWebGL2 = typeof (gl as unknown as { createVertexArray?: unknown }).createVertexArray === 'function';
  const saved = g.WebGLRenderingContext;
  if (isWebGL2) g.WebGLRenderingContext = undefined;
  try {
    return new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true });
  } finally {
    if (isWebGL2) g.WebGLRenderingContext = saved;
  }
}
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type Runtime = {
  gl: ExpoWebGLRenderingContext;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  u: SceneUniforms;
  built: Built | null;
  sky: THREE.Mesh;
  raf: number;
  t: number;
  last: number;
  frame: number;
  az: number;
  elev: number;
  vel: number;
  dragging: boolean;
  dragAz: number;
  dragElev: number;
  dist: number;
  baseDist: number;
  introT: number;
  prog: number;
  progFrom: number;
  progTo: number;
  progT: number;
  progDelay: number;
  active: boolean;
};

export function LandmarkScene({
  landmark,
  progress,
  from,
  height = 320,
  interactive = true,
  autoRotate = true,
  intro = true,
  sky,
  zoom = 1,
  shiftY = 0,
  style,
  paused,
  onFilled,
}: LandmarkSceneProps) {
  const c = useColors();
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  const [failed, setFailed] = useState(false);
  const cover = useSharedValue(1);
  const rt = useRef<Runtime | null>(null);
  const props = useRef({ autoRotate, interactive, zoom, onFilled, reduce });

  // depend on the two color strings, not the array identity (callers pass inline arrays)
  const skyTop = sky?.[0];
  const skyBottom = sky?.[1];
  const skyColors = useMemo<[string, string]>(
    () => (skyTop && skyBottom ? [skyTop, skyBottom] : ['#000000', '#111111']),
    [skyTop, skyBottom],
  );
  const skyRef = useRef(skyColors);
  const target = Math.max(0, Math.min(1, progress));
  const targetRef = useRef(target);
  // keep the render loop's view of the latest props in sync (refs are written after commit)
  useEffect(() => {
    props.current = { autoRotate, interactive, zoom, onFilled, reduce };
    skyRef.current = skyColors;
    targetRef.current = target;
  });

  /* ------------------------- gestures ------------------------- */
  const responder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- the handlers read refs only while a gesture runs, never during render
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          props.current.interactive && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          const r = rt.current;
          if (!r) return;
          r.dragging = true;
          r.dragAz = r.az;
          r.dragElev = r.elev;
          r.vel = 0;
        },
        onPanResponderMove: (_, g) => {
          const r = rt.current;
          if (!r) return;
          r.az = r.dragAz - g.dx * 0.0075;
          r.elev = Math.max(0.04, Math.min(1.15, r.dragElev + g.dy * 0.003));
        },
        onPanResponderRelease: (_, g) => {
          const r = rt.current;
          if (!r) return;
          r.dragging = false;
          r.vel = -g.vx * 7.5;
        },
        onPanResponderTerminate: () => {
          if (rt.current) rt.current.dragging = false;
        },
      }),
    [],
  );

  /* ------------------------- lifecycle ------------------------- */
  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.get() }));

  const fit = (r: Runtime) => {
    if (!r.built) return;
    const { w, h } = r.built.frame;
    const aspect = r.camera.aspect;
    const tanH = Math.tan(((FOV / 2) * Math.PI) / 180);
    const dH = h / 2 / tanH;
    const dW = w / 2 / (tanH * aspect);
    // tall, thin models get more headroom so spires never touch the edge
    const margin = h > w * 1.6 ? 1.2 : 1.08;
    r.baseDist = Math.max(dH / (1 - shiftY), dW) * margin;
  };

  const mountModel = (r: Runtime, l: Landmark, startFrom: number) => {
    if (r.built) {
      r.scene.remove(r.built.root);
      r.built.dispose();
    }
    r.built = buildLandmark(l, r.u, c.accent);
    noir(r.built.root, c.accent);
    r.scene.add(r.built.root);
    r.az = r.built.frame.az;
    r.elev = r.built.frame.elev;
    fit(r);
    const animate = intro && !props.current.reduce;
    r.introT = animate ? 0 : 1;
    r.prog = animate ? startFrom : targetRef.current;
    r.progFrom = r.prog;
    r.progTo = targetRef.current;
    r.progT = animate ? 0 : 1;
    r.progDelay = animate ? 0.55 : 0;
    r.built.setProgress(r.prog);
  };

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    try {
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const canvas = {
        width: w,
        height: h,
        style: {},
        addEventListener: () => {},
        removeEventListener: () => {},
        clientWidth: w,
        clientHeight: h,
        getContext: () => gl,
      } as unknown as HTMLCanvasElement;
      const renderer = createRenderer(canvas, gl);
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      renderer.setClearColor(new THREE.Color(skyRef.current[1]), 1);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV, w / h, 0.02, 120);
      if (shiftY) camera.setViewOffset(w, h, 0, -h * shiftY, w, h);
      scene.add(new THREE.HemisphereLight('#FFFFFF', '#4A4A4A', 1.45));
      const sun = new THREE.DirectionalLight('#FFFFFF', 2.9);
      sun.position.set(3, 5, 2.2);
      scene.add(sun);
      const fill = new THREE.DirectionalLight('#D9D9D9', 0.55);
      fill.position.set(-3, 1.6, -2.5);
      scene.add(fill);
      const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyMaterial(skyRef.current[0], skyRef.current[1]));
      scene.add(skyMesh);
      scene.fog = new THREE.Fog(new THREE.Color(skyRef.current[1]), 9, 30);

      const r: Runtime = {
        gl,
        renderer,
        scene,
        camera,
        u: makeUniforms(c.accent),
        built: null,
        sky: skyMesh,
        raf: 0,
        t: 0,
        last: 0,
        frame: 0,
        az: 0,
        elev: 0.4,
        vel: 0,
        dragging: false,
        dragAz: 0,
        dragElev: 0,
        dist: 4,
        baseDist: 4,
        introT: 1,
        prog: 0,
        progFrom: 0,
        progTo: 0,
        progT: 1,
        progDelay: 0,
        active: true,
      };
      rt.current = r;
      mountModel(r, landmark, from ?? 0);

      let first = true;
      // expo-gl queues frames without limit, and iOS freezes the app until the queue is drained
      // whenever it loses focus (system alert, home gesture). So every few frames wait for the
      // queue (getError blocks until it is empty) and, on a GPU that can't keep up, draw less.
      let queued = 0;
      let slow = false;
      let restUntil = 0;
      const loop = (now: number) => {
        r.raf = requestAnimationFrame(loop);
        if (!r.active) {
          r.last = now;
          return;
        }
        if (performance.now() < restUntil) return;
        const dt = r.last ? Math.min(0.05, (now - r.last) / 1000) : 1 / 60;
        r.last = now;
        r.t += dt;
        r.frame++;
        const p = props.current;
        let busy = r.dragging || Math.abs(r.vel) > 0.01;

        // intro camera swoop
        if (r.introT < 1) {
          r.introT = Math.min(1, r.introT + dt / 1.7);
          busy = true;
        }
        const ie = easeOutCubic(r.introT);

        // progress fill
        if (r.progT < 1) {
          if (r.progDelay > 0) r.progDelay -= dt;
          else {
            const span = Math.abs(r.progTo - r.progFrom);
            const dur = Math.min(2.2, 0.9 + span * 2.2);
            r.progT = Math.min(1, r.progT + dt / dur);
            r.prog = r.progFrom + (r.progTo - r.progFrom) * easeInOut(r.progT);
            r.built?.setProgress(r.prog);
            if (r.progT >= 1) p.onFilled?.();
          }
          busy = true;
        } else if (Math.abs(targetRef.current - r.progTo) > 1e-4) {
          r.progFrom = r.prog;
          r.progTo = targetRef.current;
          r.progT = p.reduce ? 1 : 0;
          if (p.reduce) {
            r.prog = r.progTo;
            r.built?.setProgress(r.prog);
          }
        }

        // orbit
        if (!r.dragging) {
          if (Math.abs(r.vel) > 0.001) {
            r.az += r.vel * dt;
            r.vel *= Math.exp(-dt * 3.2);
          } else if (p.autoRotate && !p.reduce) r.az += dt * 0.14;
        }
        const dist = r.baseDist * p.zoom * (1 + (1 - ie) * 0.65);
        const az = r.az - (1 - ie) * 0.9;
        const elev = r.elev + (1 - ie) * 0.25;
        const tgt = r.built?.frame.target ?? new THREE.Vector3();
        camera.position.set(
          tgt.x + Math.sin(az) * Math.cos(elev) * dist,
          tgt.y + Math.sin(elev) * dist,
          tgt.z + Math.cos(az) * Math.cos(elev) * dist,
        );
        camera.lookAt(tgt);
        r.u.uTime.value = r.t;
        r.built?.tick(r.t);

        // 30 fps when idle (slow auto-rotate), 60 when anything moves
        if (!busy && r.frame % 2 === 1 && !first) return;
        renderer.render(scene, camera);
        gl.endFrameEXP();
        if (++queued >= (slow ? 1 : 10)) {
          queued = 0;
          const from = performance.now();
          gl.getError();
          const wait = performance.now() - from;
          slow = wait > 32;
          if (slow) restUntil = performance.now() + Math.min(wait, 500);
        }
        if (first) {
          first = false;
          cover.set(withTiming(0, { duration: 320 }));
        }
      };
      r.raf = requestAnimationFrame(loop);
    } catch (e) {
      if (__DEV__) console.warn('[cume] 3D unavailable', e);
      setFailed(true);
    }
  };

  // landmark change → rebuild
  const lid = landmark.id;
  useEffect(() => {
    const r = rt.current;
    if (!r || !r.built) return;
    mountModel(r, landmark, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lid]);

  // theme change → sky
  useEffect(() => {
    const r = rt.current;
    if (!r) return;
    r.sky.material = skyMaterial(skyColors[0], skyColors[1]);
    r.renderer.setClearColor(new THREE.Color(skyColors[1]), 1);
    (r.scene.fog as THREE.Fog).color.set(skyColors[1]);
  }, [skyColors]);

  // pause when hidden / backgrounded (GL calls in background crash on iOS)
  useEffect(() => {
    const update = (state = AppState.currentState) => {
      if (rt.current) rt.current.active = state === 'active' && focused && !paused;
    };
    update();
    const sub = AppState.addEventListener('change', update);
    return () => sub.remove();
  }, [focused, paused]);

  useEffect(
    () => () => {
      const r = rt.current;
      if (!r) return;
      cancelAnimationFrame(r.raf);
      r.active = false;
      r.built?.dispose();
      r.renderer.dispose();
      rt.current = null;
    },
    [],
  );

  if (failed) {
    return (
      <View style={[{ height, alignItems: 'center', justifyContent: 'flex-end' }, style]}>
        <LandmarkArt landmark={landmark} progress={target} height={height * 0.85} />
      </View>
    );
  }

  return (
    <View style={[{ height }, style]} {...responder.panHandlers}>
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} msaaSamples={4} />
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: skyColors[1], alignItems: 'center', justifyContent: 'flex-end' }, coverStyle]}
      >
        <LandmarkArt landmark={landmark} progress={from ?? target} height={height * 0.7} muted />
      </Animated.View>
    </View>
  );
}
