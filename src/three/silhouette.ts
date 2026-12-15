/**
 * 2D silhouettes derived from the same shape specs as the 3D models — used in
 * lists, share cards, widgets previews and as the 3D loading poster.
 * Coordinates: x right, y up (model units). Pure math, memoized per landmark.
 */
import type { Extra, Landmark, LoftPart } from '@/domain/types';

import { mountainTerrain, trailTerrain, trailZ, TRAIL_END_X, TRAIL_SITE, TRAIL_START_X } from './terrain';

export interface Silhouette {
  polys: number[][];
  strokes: { pts: number[]; w: number; dash?: boolean }[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** progress axis */
  axis: 'x' | 'y';
  /** progress range along the axis */
  from: number;
  to: number;
}

const cache = new Map<string, Silhouette>();

function bounds(s: Omit<Silhouette, 'minX' | 'maxX' | 'minY' | 'maxY'>): Silhouette {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const eat = (arr: number[]) => {
    for (let i = 0; i < arr.length; i += 2) {
      minX = Math.min(minX, arr[i]);
      maxX = Math.max(maxX, arr[i]);
      minY = Math.min(minY, arr[i + 1]);
      maxY = Math.max(maxY, arr[i + 1]);
    }
  };
  s.polys.forEach(eat);
  s.strokes.forEach((st) => eat(st.pts));
  return { ...s, minX, maxX, minY, maxY };
}

function mountain(l: Landmark): Silhouette {
  const spec = l.shape as Extract<Landmark['shape'], { kind: 'mountain' }>;
  const T = mountainTerrain(spec);
  const pts: number[] = [-1, 0];
  const N = 120;
  let top = 0;
  let peakX = 0;
  for (let i = 0; i <= N; i++) {
    const x = -1 + (2 * i) / N;
    let m = 0;
    for (let j = 0; j <= 40; j++) {
      const z = -1 + (2 * j) / 40;
      if (x * x + z * z > 1) continue;
      m = Math.max(m, T.h(x, z));
    }
    const y = Math.max(0, m) * T.H;
    if (y > top) {
      top = y;
      peakX = x;
    }
    pts.push(x, y);
  }
  pts.push(1, 0);
  const polys = [pts];
  let to = top;
  if (spec.statue === 'christ') {
    const s = 0.069;
    const b = top - 0.004;
    polys.push([
      peakX - 0.006, b, peakX + 0.006, b, peakX + 0.005, b + 0.05, peakX + 0.032, b + 0.05, peakX + 0.032, b + 0.056,
      peakX + 0.006, b + 0.056, peakX + 0.006, b + s, peakX - 0.006, b + s, peakX - 0.006, b + 0.056,
      peakX - 0.032, b + 0.056, peakX - 0.032, b + 0.05, peakX - 0.005, b + 0.05,
    ]);
    to = b + s;
  }
  return bounds({ polys, strokes: [], axis: 'y', from: 0, to });
}

function partPoly(part: LoftPart, dx: number): number[] {
  const sides = part.lobes ? Math.max(48, part.lobes * 12) : part.sides ?? 40;
  const pr = part.profile;
  const y0 = pr[0][0];
  const y1 = pr[pr.length - 1][0];
  const span = Math.max(1e-6, y1 - y0);
  const left: number[] = [];
  const right: number[] = [];
  const sample = (y: number, r: number) => {
    const t = (y - y0) / span;
    const tw = (part.twist ?? 0) * t;
    let ox = 0;
    if (part.offset) ox = part.offset[0][0] + (part.offset[1][0] - part.offset[0][0]) * t;
    let mn = Infinity;
    let mx = -Infinity;
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * Math.PI * 2;
      const lf = part.lobes ? 1 - (part.lobeAmp ?? 0) * (0.5 - 0.5 * Math.cos(part.lobes * th)) : 1;
      const x = Math.cos(th + (part.rot ?? 0) + tw) * r * lf * (part.aspect ?? 1) + ox + dx;
      mn = Math.min(mn, x);
      mx = Math.max(mx, x);
    }
    left.push(mn, y);
    right.push(mx, y);
  };
  for (let k = 0; k < pr.length - 1; k++) {
    const [ya, ra] = pr[k];
    const [yb, rb] = pr[k + 1];
    const steps = part.twist ? 12 : 1;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      sample(ya + (yb - ya) * f, ra + (rb - ra) * f);
    }
  }
  const out: number[] = [...right];
  for (let i = left.length - 2; i >= 0; i -= 2) out.push(left[i], left[i + 1]);
  return out;
}

function extraPoly(e: Extra, dx: number): number[] {
  const x = (e.x ?? 0) + dx;
  const h = e.h ?? 0.02;
  // half-width of a footprint w × d seen from the front after a rotation around y
  const across = (w: number, d: number) => (Math.abs(Math.cos(e.rotY ?? 0)) * w + Math.abs(Math.sin(e.rotY ?? 0)) * d) / 2;
  if (e.type === 'cone') return [x - (e.r ?? 0.01), e.y, x + (e.r ?? 0.01), e.y, x, e.y + h];
  if (e.type === 'roof') {
    const hw = across(e.w ?? 0.1, e.d ?? 0.1);
    // gable faces the viewer only when the ridge runs front to back
    if (Math.abs(Math.sin(e.rotY ?? 0)) < 0.5) return [x - hw, e.y, x + hw, e.y, x, e.y + h];
    return [x - hw, e.y, x + hw, e.y, x + hw, e.y + h * 0.15, x - hw, e.y + h * 0.15];
  }
  if (e.type === 'ring') {
    const rr = (e.r ?? 0.05) + (e.w ?? 0.006);
    if (e.of === 'cone') return [x - rr, e.y, x + rr, e.y, x + rr * 0.6, e.y + h, x - rr * 0.6, e.y + h];
    return [x - rr, e.y, x + rr, e.y, x + rr, e.y + h, x - rr, e.y + h];
  }
  const w = e.type === 'box' ? across(e.w ?? 0.05, e.d ?? 0.05) : e.r ?? 0.05;
  const y0 = e.type === 'torus' ? e.y - h : e.y;
  const y1 = e.type === 'torus' ? e.y + h : e.y + h;
  return [x - w, y0, x + w, y0, x + w, y1, x - w, y1];
}

function loft(l: Landmark): Silhouette {
  const spec = l.shape as Extract<Landmark['shape'], { kind: 'loft' }>;
  const towers = spec.twin ? [-spec.twin, spec.twin] : [0];
  const polys: number[][] = [];
  for (const dx of towers) {
    for (const p of spec.parts) polys.push(partPoly(p, dx));
    for (const e of spec.extras ?? []) {
      if (spec.twin && (e.shared || (e.type === 'box' && e.x == null))) continue;
      polys.push(extraPoly(e, dx));
    }
  }
  if (spec.twin) for (const e of spec.extras ?? []) if (e.shared || (e.type === 'box' && e.x == null)) polys.push(extraPoly(e, 0));
  if (spec.tilt) {
    const c = Math.cos(-spec.tilt);
    const s = Math.sin(-spec.tilt);
    for (const poly of polys)
      for (let i = 0; i < poly.length; i += 2) {
        const x = poly[i];
        const y = poly[i + 1];
        poly[i] = x * c - y * s;
        poly[i + 1] = x * s + y * c;
      }
  }
  let top = 0;
  polys.forEach((p) => {
    for (let i = 1; i < p.length; i += 2) top = Math.max(top, p[i]);
  });
  return bounds({ polys, strokes: [], axis: 'y', from: 0, to: top });
}

function liberty(): Silhouette {
  const polys = [
    // fort + pedestal
    [-0.3, 0, 0.3, 0, 0.3, 0.07, 0.11, 0.07, 0.1, 0.42, 0.118, 0.42, 0.118, 0.46, 0.09, 0.46, 0.085, 0.5, -0.085, 0.5, -0.09, 0.46, -0.118, 0.46, -0.118, 0.42, -0.1, 0.42, -0.11, 0.07, -0.3, 0.07],
    // robe + body
    [-0.075, 0.5, 0.075, 0.5, 0.062, 0.66, 0.05, 0.78, 0.036, 0.835, 0.012, 0.86, -0.012, 0.86, -0.036, 0.835, -0.05, 0.78, -0.062, 0.66],
    // head + crown
    [-0.024, 0.86, 0.024, 0.86, 0.026, 0.885, 0.045, 0.905, 0.024, 0.9, 0.02, 0.92, 0.008, 0.905, 0, 0.928, -0.008, 0.905, -0.02, 0.92, -0.024, 0.9, -0.045, 0.905, -0.026, 0.885],
    // raised arm + torch + flame
    [0.025, 0.82, 0.045, 0.82, 0.073, 0.945, 0.078, 0.945, 0.08, 0.966, 0.064, 1.0, 0.05, 0.966, 0.052, 0.945, 0.058, 0.945],
    // tablet
    [-0.07, 0.72, -0.045, 0.715, -0.035, 0.77, -0.06, 0.775],
  ];
  return bounds({ polys, strokes: [], axis: 'y', from: 0, to: 1 });
}

function suspension(): Silhouette {
  const L = 1.18;
  const towerX = 0.56;
  const towerH = 0.52;
  const deckY = 0.16;
  const cable: number[] = [];
  for (let x = -L; x <= L + 1e-6; x += 0.02) {
    const ax = Math.abs(x);
    let y: number;
    if (ax <= towerX) y = 0.205 + (towerH - 0.205) * (ax / towerX) ** 2;
    else {
      const t = (ax - towerX) / (L - towerX);
      y = towerH + (deckY + 0.012 - towerH) * t - 0.05 * Math.sin(Math.PI * t);
    }
    cable.push(x, y);
  }
  const polys = [
    [-L, deckY - 0.035, L, deckY - 0.035, L, deckY + 0.01, -L, deckY + 0.01],
    ...[-towerX, towerX].map((x) => [x - 0.03, 0, x + 0.03, 0, x + 0.022, towerH, x - 0.022, towerH]),
  ];
  return bounds({ polys, strokes: [{ pts: cable, w: 0.012 }], axis: 'x', from: -L, to: L });
}

function beam(): Silhouette {
  const L = 1.15;
  const top: number[] = [];
  const bottom: number[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = -L + (2 * L * i) / 60;
    const y = 0.075 + 0.11 * Math.exp(-((x / 0.32) ** 2));
    top.push(x, y + 0.012);
    bottom.push(x, y - 0.012);
  }
  const deck = [...top];
  for (let i = bottom.length - 2; i >= 0; i -= 2) deck.push(bottom[i], bottom[i + 1]);
  const piers: number[][] = [];
  for (let x = -L + 0.05; x < L; x += 0.09) {
    const y = 0.075 + 0.11 * Math.exp(-((x / 0.32) ** 2));
    const w = Math.abs(x) < 0.3 ? 0.014 : 0.007;
    piers.push([x - w, 0, x + w, 0, x + w, y, x - w, y]);
  }
  return bounds({ polys: [deck, ...piers], strokes: [], axis: 'x', from: -L, to: L });
}

function trail(l: Landmark): Silhouette {
  const spec = l.shape as Extract<Landmark['shape'], { kind: 'trail' }>;
  const T = trailTerrain(spec);
  const ground: number[] = [-1, 0];
  for (let i = 0; i <= 80; i++) {
    const x = -1 + (2 * i) / 80;
    let m = 0;
    for (let j = 0; j <= 24; j++) {
      const z = -1 + (2 * j) / 24;
      if (x * x + z * z > 1) continue;
      m = Math.max(m, T.h(x, z));
    }
    ground.push(x, m * T.H * 0.7);
  }
  ground.push(1, 0);
  const zf = trailZ(spec);
  const path: number[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = TRAIL_START_X + ((TRAIL_END_X - TRAIL_START_X) * i) / 60;
    path.push(x, T.h(x, zf(x)) * T.H * 0.35 + 0.02);
  }
  const sx = TRAIL_SITE[0];
  const sy = T.h(sx, TRAIL_SITE[1]) * T.H * 0.35;
  const site: number[][] = [];
  if (spec.end === 'ruins') {
    site.push([sx - 0.18, sy, sx + 0.18, sy, sx + 0.15, sy + 0.03, sx + 0.12, sy + 0.06, sx + 0.09, sy + 0.09, sx - 0.09, sy + 0.09, sx - 0.12, sy + 0.06, sx - 0.15, sy + 0.03]);
    site.push([sx + 0.06, sy, sx + 0.32, sy, sx + 0.2, sy + 0.38]);
  } else if (spec.end === 'stadium') {
    site.push([sx - 0.2, sy, sx + 0.24, sy, sx + 0.24, sy + 0.07, sx + 0.16, sy + 0.07, sx + 0.16, sy + 0.035, sx - 0.12, sy + 0.035, sx - 0.12, sy + 0.07, sx - 0.2, sy + 0.07]);
  } else {
    site.push([sx - 0.15, sy, sx + 0.16, sy, sx + 0.16, sy + 0.1, sx + 0.03, sy + 0.155, sx - 0.1, sy + 0.1, sx - 0.1, sy + 0.25, sx - 0.12, sy + 0.34, sx - 0.145, sy + 0.25, sx - 0.145, sy + 0.1]);
  }
  return bounds({ polys: [ground, ...site], strokes: [{ pts: path, w: 0.018, dash: true }], axis: 'x', from: TRAIL_START_X, to: TRAIL_END_X });
}

export function silhouetteFor(l: Landmark): Silhouette {
  const hit = cache.get(l.id);
  if (hit) return hit;
  let s: Silhouette;
  switch (l.shape.kind) {
    case 'mountain':
      s = mountain(l);
      break;
    case 'loft':
      s = loft(l);
      break;
    case 'statue':
      s = liberty();
      break;
    case 'bridge':
      s = l.shape.variant === 'suspension' ? suspension() : beam();
      break;
    case 'trail':
      s = trail(l);
      break;
  }
  cache.set(l.id, s);
  return s;
}
