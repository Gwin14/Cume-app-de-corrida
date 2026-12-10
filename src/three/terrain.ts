/**
 * Procedural height functions for mountain / trail dioramas. Pure math so the
 * SVG silhouettes (lists, share cards) and the 3D meshes share one source.
 * Coordinates: x, z ∈ [-1, 1] on a disc of radius 1. Heights are normalized
 * so the summit is 1; multiply by `H` for scene units.
 */
import type { MountainStyle, ShapeSpec } from '@/domain/types';

import { makeNoise, smoothstep, type Noise } from './noise';

type MountainSpec = Extract<ShapeSpec, { kind: 'mountain' }>;
type TrailSpec = Extract<ShapeSpec, { kind: 'trail' }>;

export interface Terrain {
  h: (x: number, z: number) => number;
  H: number;
  peak: [number, number];
  water: boolean;
  noise: Noise;
}

const PI = Math.PI;
const TAU = PI * 2;

function angleDiff(a: number, b: number) {
  let d = a - b;
  while (d > PI) d -= TAU;
  while (d < -PI) d += TAU;
  return d;
}

const HEIGHT: Record<MountainStyle, number> = {
  pyramid: 0.95,
  volcano: 0.56,
  horn: 0.95,
  massif: 0.62,
  dome: 0.7,
  hills: 0.5,
  loaf: 0.66,
  table: 0.5,
};

interface Blob {
  x: number;
  z: number;
  h: number;
  s: number;
}

function blobs(list: Blob[], x: number, z: number) {
  let v = 0;
  for (const b of list) {
    const d2 = (x - b.x) ** 2 + (z - b.z) ** 2;
    v = Math.max(v, b.h * Math.exp(-d2 / b.s));
  }
  return v;
}

function normalize(raw: (x: number, z: number) => number, water: boolean) {
  let max = -Infinity;
  let px = 0;
  let pz = 0;
  const N = 72;
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= N; j++) {
      const x = -1 + (2 * i) / N;
      const z = -1 + (2 * j) / N;
      if (x * x + z * z > 1) continue;
      const v = raw(x, z);
      if (v > max) {
        max = v;
        px = x;
        pz = z;
      }
    }
  }
  const k = 1 / Math.max(0.0001, max);
  return { h: (x: number, z: number) => raw(x, z) * k, peak: [px, pz] as [number, number], water };
}

export function mountainTerrain(spec: MountainSpec): Terrain {
  const n = makeNoise(spec.seed);
  const r = n.rand;
  const style = spec.style;
  const rough = spec.rough;
  const centered = style === 'volcano' || style === 'loaf' || style === 'table';
  const px = centered ? 0 : (r() - 0.5) * 0.16;
  const pz = centered ? 0 : (r() - 0.5) * 0.16;
  const rot = r() * TAU;
  const ridgeAngles = Array.from({ length: style === 'dome' ? 4 : 3 }, (_, i) => rot + (i * TAU) / (style === 'dome' ? 4 : 3) + (r() - 0.5) * 0.5);

  const extra: Blob[] = [];
  if (style === 'pyramid') {
    const a = rot + 0.9;
    extra.push({ x: px + Math.cos(a) * 0.34, z: pz + Math.sin(a) * 0.34, h: 0.78, s: 0.018 });
    extra.push({ x: px + Math.cos(a + 0.7) * 0.5, z: pz + Math.sin(a + 0.7) * 0.5, h: 0.6, s: 0.02 });
  } else if (style === 'massif') {
    const a = rot;
    extra.push({ x: px + Math.cos(a) * 0.48, z: pz + Math.sin(a) * 0.48, h: 0.62, s: 0.02 });
    extra.push({ x: px + Math.cos(a + 2.3) * 0.42, z: pz + Math.sin(a + 2.3) * 0.42, h: 0.5, s: 0.03 });
  } else if (style === 'hills') {
    for (let i = 0; i < 5; i++) {
      const a = r() * TAU;
      const d = 0.32 + r() * 0.4;
      extra.push({ x: px + Math.cos(a) * d, z: pz + Math.sin(a) * d, h: 0.35 + r() * 0.35, s: 0.025 + r() * 0.035 });
    }
  }

  const raw = (x: number, z: number): number => {
    const dx = x - px;
    const dz = z - pz;
    const d = Math.hypot(dx, dz);
    const th = Math.atan2(dz, dx);
    const rr = Math.hypot(x, z);
    let v = 0;
    switch (style) {
      case 'pyramid': {
        let base = Math.pow(Math.max(0, 1 - d / 0.92), 1.25);
        let ridge = 0;
        for (const a of ridgeAngles) ridge += Math.exp(-(angleDiff(th, a) ** 2) / 0.06);
        base *= 0.8 + 0.3 * Math.min(1, ridge);
        v = Math.max(base, blobs(extra, x, z) * Math.pow(Math.max(0, 1 - d / 1.1), 0.6));
        v += (n.ridged(x * 2.6 + 5, z * 2.6) - 0.45) * rough * 0.55 * (0.25 + base);
        break;
      }
      case 'volcano': {
        const core = 0.085;
        if (d < core) v = 0.9 + 0.1 * (d / core) ** 2;
        else v = Math.pow(1 - Math.min(1, (d - core) / 0.86), 1.85);
        v += n.fbm(x * 3, z * 3) * rough * 0.4 * (1 - v * 0.5);
        break;
      }
      case 'horn': {
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        const u = dx * c - dz * s;
        const w = dx * s + dz * c;
        const m = Math.pow(Math.pow(Math.abs(u), 1.25) + Math.pow(Math.abs(w), 1.25), 1 / 1.25);
        v = Math.pow(Math.max(0, 1 - m / 0.9), 1.7);
        v += (n.ridged(x * 3 + 1, z * 3) - 0.5) * rough * 0.5 * (0.2 + v);
        break;
      }
      case 'massif': {
        v = Math.pow(Math.max(0, 1 - Math.pow(d / 0.9, 1.7)), 1.15);
        v = Math.max(v, blobs(extra, x, z));
        v += (n.ridged(x * 2.4, z * 2.4 + 2) - 0.5) * rough * 0.6 * (0.3 + v);
        break;
      }
      case 'dome': {
        const t = Math.min(1, d / 0.92);
        v = Math.pow(Math.cos((t * PI) / 2), 1.6);
        let ridge = 0;
        for (const a of ridgeAngles) ridge += Math.exp(-(angleDiff(th, a) ** 2) / 0.05);
        v += Math.min(1, ridge) * 0.12 * (1 - t);
        v += (n.ridged(x * 2.8, z * 2.8) - 0.5) * rough * 0.5 * (0.3 + v);
        break;
      }
      case 'hills': {
        v = Math.max(Math.exp(-(d * d) / 0.09), blobs(extra, x, z));
        v += n.fbm(x * 2.5, z * 2.5) * rough * 0.4;
        break;
      }
      case 'loaf': {
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        const u = (dx * c - dz * s) / 0.33;
        const w = (dx * s + dz * c) / 0.23;
        const m = Math.hypot(u, w);
        const rock = m < 1 ? Math.pow(1 - m * m, 0.42) : 0;
        const u2 = (dx * c - dz * s - 0.5) / 0.2;
        const w2 = (dx * s + dz * c + 0.08) / 0.17;
        const m2 = Math.hypot(u2, w2);
        const urca = m2 < 1 ? 0.3 * Math.pow(1 - m2 * m2, 0.6) : 0;
        const shore = -0.1 + Math.max(0, n.fbm(x * 2.4 + 4, z * 2.4) - 0.05) * 0.6;
        v = Math.max(rock + n.fbm(x * 6, z * 6) * rough * 0.12, urca, shore);
        return v;
      }
      case 'table': {
        const warp = n.fbm(x * 2.2 + 3, z * 2.2) * 0.12;
        const dd = d + warp;
        const top = smoothstep(0.58, 0.5, dd);
        const talus = Math.pow(Math.max(0, 1 - dd / 0.95), 1.4) * 0.3;
        v = talus + top * 0.7 + top * (n.ridged(x * 5, z * 5) - 0.5) * 0.05;
        break;
      }
    }
    return Math.max(0, v) * smoothstep(1.0, 0.84, rr);
  };

  const norm = normalize(raw, style === 'loaf' || !!spec.water);
  return { ...norm, H: HEIGHT[style], noise: n };
}

/* ------------------------------ trails ------------------------------ */

export const TRAIL_START_X = -0.86;
export const TRAIL_END_X = 0.46;
export const TRAIL_SITE: [number, number] = [0.66, 0];

export function trailZ(spec: TrailSpec) {
  const ph = (spec.seed % 7) * 0.9;
  return (x: number) => 0.32 * Math.sin((x - TRAIL_START_X) * 3.3 + ph) * (1 - smoothstep(0.05, TRAIL_END_X, x)) * smoothstep(-1.05, -0.6, x);
}

export function trailTerrain(spec: TrailSpec): Terrain {
  const n = makeNoise(spec.seed);
  const zf = trailZ(spec);
  const H = spec.palette === 'andes' ? 0.42 : spec.palette === 'mediterranean' ? 0.2 : 0.14;
  const raw = (x: number, z: number) => {
    const rr = Math.hypot(x, z);
    let v: number;
    if (spec.palette === 'andes') {
      v = 0.15 + Math.pow(n.ridged(x * 1.6 + 2, z * 1.6), 1.6) * 1.1 + Math.max(0, -z) * 0.5;
    } else if (spec.palette === 'mediterranean') {
      v = 0.45 + 0.55 * n.fbm(x * 1.8, z * 1.8 + 1);
    } else {
      v = 0.55 + 0.35 * n.fbm(x * 1.2 + 2, z * 1.2);
    }
    // valley along the trail, flat plaza at the destination
    const dz = Math.abs(z - zf(Math.min(TRAIL_END_X, Math.max(TRAIL_START_X, x))));
    v *= 0.3 + 0.7 * smoothstep(0.02, 0.4, dz);
    const ds = Math.hypot(x - TRAIL_SITE[0], z - TRAIL_SITE[1]);
    v *= smoothstep(0.12, 0.34, ds) * 0.85 + 0.15 * (spec.end === 'ruins' ? 1 : 0);
    return Math.max(0, v) * smoothstep(1.0, 0.84, rr);
  };
  const norm = normalize(raw, false);
  return { ...norm, H, noise: n };
}
