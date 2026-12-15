/**
 * Procedural 3D dioramas for every landmark. Low-poly, flat-shaded, vertex
 * colored — no textures (cheap, crisp, and safe on expo-gl).
 *
 * Every builder returns the same contract so the scene can animate progress,
 * a "you are here" marker and checkpoints without knowing the landmark kind.
 */
import * as THREE from 'three';

import type { Extra, Landmark, LoftPart, ShapeSpec } from '@/domain/types';

import { pathMaterial, progressMaterial, type SceneUniforms } from './materials';
import { mulberry32 } from './noise';
import { mountainTerrain, trailTerrain, trailZ, TRAIL_END_X, TRAIL_SITE, TRAIL_START_X, type Terrain } from './terrain';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

export interface Built {
  root: THREE.Group;
  /** framing box: width (footprint diameter) and height, plus camera target */
  frame: { w: number; h: number; target: THREE.Vector3; elev: number; az: number };
  setProgress(p: number): void;
  tick(t: number): void;
  dispose(): void;
}

interface Ctx {
  u: SceneUniforms;
  accent: string;
  checkpoints: number[]; // fractions 0..1
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

function col(hex: string) {
  return new THREE.Color(hex);
}

/** Non-indexed triangle soup with per-face colors. */
class Soup {
  pos: number[] = [];
  colr: number[] = [];
  t: number[] | null = null;

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, want?: THREE.Vector3, ta = 0, tb = 0, tc = 0) {
    if (want) {
      tmpA.subVectors(b, a);
      tmpB.subVectors(c, a);
      tmpC.crossVectors(tmpA, tmpB);
      if (tmpC.dot(want) < 0) {
        const s = b;
        b = c;
        c = s;
        const st = tb;
        tb = tc;
        tc = st;
      }
    }
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) this.colr.push(color.r, color.g, color.b);
    if (this.t) this.t.push(ta, tb, tc);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colr, 3));
    if (this.t) g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 1));
    g.computeVertexNormals();
    return g;
  }
}

/** Merge non-indexed geometries that all have position + color. */
function mergeSoup(geos: THREE.BufferGeometry[]) {
  const pos: number[] = [];
  const colr: number[] = [];
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const p = g.getAttribute('position');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      colr.push(c.getX(i), c.getY(i), c.getZ(i));
    }
    if (g !== g0) g.dispose();
    g0.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  out.computeVertexNormals();
  return out;
}

function paint(g: THREE.BufferGeometry, hex: string, jitter = 0, seed = 1) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  const c = col(hex);
  const r = mulberry32(seed);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    const k = 1 - jitter / 2 + r() * jitter;
    for (let j = 0; j < 3; j++) {
      arr[(i + j) * 3] = c.r * k;
      arr[(i + j) * 3 + 1] = c.g * k;
      arr[(i + j) * 3 + 2] = c.b * k;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Box with a different color on top (terraces, plinths). */
function colorBox(w: number, h: number, d: number, top: string, side: string) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const ct = col(top);
  const cs = col(side);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const face = Math.floor(i / 6); // +x,-x,+y,-y,+z,-z
    const c = face === 2 ? ct : cs;
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function tubeWithT(curve: THREE.Curve<THREE.Vector3>, segs: number, radius: number, radial = 5) {
  const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const n = g.getAttribute('position').count;
  const t = new Float32Array(n);
  for (let i = 0; i <= segs; i++) for (let j = 0; j <= radial; j++) t[i * (radial + 1) + j] = i / segs;
  g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  return g;
}

function vertexMat(extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, ...extra });
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}

/* ------------------------- marker + checkpoints ------------------------- */

function makeMarker(accent: string) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial({ color: accent }));
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.02, 16, 12),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
  core.position.set(0.006, 0.006, 0.012);
  g.add(head, halo, core);
  return {
    group: g,
    tick(t: number) {
      const s = 1.6 + 0.9 * (0.5 + 0.5 * Math.sin(t * 3.2));
      halo.scale.setScalar(s);
      (halo.material as THREE.MeshBasicMaterial).opacity = 0.34 - 0.12 * (s - 1.6);
      head.position.y = 0.006 * Math.sin(t * 2.4);
    },
  };
}

function makeDots(n: number) {
  const group = new THREE.Group();
  const dots: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    group.add(m);
    dots.push(m);
  }
  return { group, dots };
}

function makeFlag(accent: string) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.075, 6), new THREE.MeshStandardMaterial({ color: '#E9E6E1' }));
  pole.position.y = 0.0375;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.045, -0.012);
  shape.lineTo(0, -0.024);
  shape.lineTo(0, 0);
  const flagMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide });
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(shape), flagMat);
  flag.position.y = 0.075;
  g.add(pole, flag);
  return {
    group: g,
    set(done: boolean) {
      flagMat.color.set(done ? accent : '#FFFFFF');
    },
    tick(t: number) {
      flag.rotation.y = 0.25 * Math.sin(t * 2.1);
    },
  };
}

/* ------------------------------------------------------------------ */
/* terrain                                                             */
/* ------------------------------------------------------------------ */

type Pal = { low: string; mid: string; rock: string; snow: string; earth: string; sand: string; tree: string };
const PALETTES: Record<string, Pal> = {
  alpine: { low: '#6F8D4F', mid: '#7E7A6C', rock: '#8C8782', snow: '#F2F5F8', earth: '#6A5544', sand: '#CDB98F', tree: '#3F6B3A' },
  tropical: { low: '#5A9A4C', mid: '#3F7D3E', rock: '#8F887E', snow: '#F2F5F8', earth: '#6E5342', sand: '#E3D3A6', tree: '#2F6B35' },
  desert: { low: '#C9A46B', mid: '#A9805A', rock: '#8B6C55', snow: '#F2F3F2', earth: '#7A5A44', sand: '#D9BE8A', tree: '#6B7A3E' },
  volcanic: { low: '#6D8752', mid: '#76665D', rock: '#544B48', snow: '#F4F6F9', earth: '#4E4140', sand: '#B9A88A', tree: '#3B5E35' },
  savanna: { low: '#B9A45F', mid: '#7F8E4C', rock: '#6F635A', snow: '#F4F6F9', earth: '#6B5444', sand: '#D1BE87', tree: '#5C7436' },
  andes: { low: '#86A85C', mid: '#6F7F4E', rock: '#80776D', snow: '#F3F6F9', earth: '#6B5444', sand: '#CDB98F', tree: '#3E6A38' },
  mediterranean: { low: '#B5B06E', mid: '#929C5A', rock: '#A39582', snow: '#F3F6F9', earth: '#7A6250', sand: '#D9C79B', tree: '#6E8048' },
  meseta: { low: '#D6B870', mid: '#BFA15F', rock: '#9C8466', snow: '#F3F6F9', earth: '#7C6148', sand: '#E0C98F', tree: '#6F7B3F' },
};

const SKIRT = 0.11;

function terrainMesh(T: Terrain, pal: Pal, snowLine: number, seed: number) {
  const R = 44;
  const S = 96;
  const H = T.H;
  const rand = mulberry32(seed + 99);
  const verts: THREE.Vector3[] = [new THREE.Vector3(0, T.h(0, 0) * H, 0)];
  const idx = (i: number, j: number) => (i === 0 ? 0 : 1 + (i - 1) * S + (((j % S) + S) % S));
  for (let i = 1; i <= R; i++) {
    const r = i / R;
    for (let j = 0; j < S; j++) {
      const a = (j / S) * TAU + (i % 2) * (Math.PI / S);
      let x = Math.cos(a) * r;
      let z = Math.sin(a) * r;
      if (i < R) {
        x += ((rand() - 0.5) * 0.4) / R;
        z += ((rand() - 0.5) * 0.4) / R;
      }
      verts.push(new THREE.Vector3(x, T.h(x, z) * H, z));
    }
  }
  const soup = new Soup();
  const c = new THREE.Color();
  const cLow = col(pal.low);
  const cMid = col(pal.mid);
  const cRock = col(pal.rock);
  const cSnow = col(pal.snow);
  const cSand = col(pal.sand);
  const n = new THREE.Vector3();
  const face = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) => {
    tmpA.subVectors(b, a);
    tmpB.subVectors(d, a);
    n.crossVectors(tmpA, tmpB).normalize();
    if (n.y < 0) n.negate();
    const cy = (a.y + b.y + d.y) / 3;
    const cx = (a.x + b.x + d.x) / 3;
    const cz = (a.z + b.z + d.z) / 3;
    const t = cy / H;
    const slope = Math.sqrt(Math.max(0, 1 - n.y * n.y)) / Math.max(0.05, n.y);
    if (T.water && cy < 0.012) c.copy(cSand);
    else if (t > snowLine + T.noise.fbm(cx * 4, cz * 4) * 0.08 && slope < 1.6) c.copy(cSnow);
    else if (slope > 1.15 || t > 0.8) c.copy(cRock);
    else if (t < 0.22) c.copy(cLow);
    else c.copy(cLow).lerp(cMid, Math.min(1, (t - 0.22) / 0.35));
    if (slope > 0.75 && slope <= 1.15 && !(t > snowLine)) c.lerp(cRock, 0.45);
    const k = 0.94 + rand() * 0.1;
    c.multiplyScalar(k);
    soup.tri(a, b, d, c, UP);
  };
  for (let j = 0; j < S; j++) face(verts[0], verts[idx(1, j)], verts[idx(1, j + 1)]);
  for (let i = 1; i < R; i++) {
    for (let j = 0; j < S; j++) {
      const shift = i % 2;
      const a = verts[idx(i, j)];
      const b = verts[idx(i, j + 1)];
      const o1 = verts[idx(i + 1, j + shift)];
      const o0 = verts[idx(i + 1, j + shift - 1)];
      face(a, o1, b);
      face(a, o0, o1);
    }
  }
  // skirt (diorama side)
  const e1 = col(pal.earth);
  const e2 = col(pal.earth).multiplyScalar(0.78);
  for (let j = 0; j < S; j++) {
    const a = verts[idx(R, j)];
    const b = verts[idx(R, j + 1)];
    const a2 = new THREE.Vector3(a.x, -SKIRT, a.z);
    const b2 = new THREE.Vector3(b.x, -SKIRT, b.z);
    const out = new THREE.Vector3(a.x + b.x, 0, a.z + b.z).normalize();
    soup.tri(a, b, b2, e1, out);
    soup.tri(a, b2, a2, e2, out);
  }
  return soup.geometry();
}

function scatterTrees(T: Terrain, pal: Pal, count: number, seed: number, avoid: THREE.Vector3[], kind: 'pine' | 'round' | 'umbrella') {
  const rand = mulberry32(seed + 7);
  const geos: THREE.BufferGeometry[] = [];
  let tries = 0;
  let placed = 0;
  while (placed < count && tries < count * 25) {
    tries++;
    const a = rand() * TAU;
    const r = Math.sqrt(rand()) * 0.93;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = T.h(x, z);
    if (h < 0.015 || h > 0.42) continue;
    const e = 0.02;
    const sl = (Math.hypot(T.h(x + e, z) - T.h(x - e, z), T.h(x, z + e) - T.h(x, z - e)) * T.H) / (2 * e);
    if (sl > 0.9) continue;
    if (avoid.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 0.0016)) continue;
    const y = h * T.H;
    const s = 0.75 + rand() * 0.6;
    const trunk = paint(new THREE.CylinderGeometry(0.0035 * s, 0.0045 * s, 0.018 * s, 5), '#6B4E37');
    trunk.translate(x, y + 0.009 * s, z);
    let crown: THREE.BufferGeometry;
    if (kind === 'pine') {
      crown = new THREE.ConeGeometry(0.018 * s, 0.05 * s, 6);
      crown.translate(x, y + 0.016 * s + 0.025 * s, z);
    } else if (kind === 'umbrella') {
      crown = new THREE.ConeGeometry(0.026 * s, 0.014 * s, 7);
      crown.translate(x, y + 0.024 * s, z);
    } else {
      crown = new THREE.IcosahedronGeometry(0.018 * s, 0);
      crown.translate(x, y + 0.03 * s, z);
    }
    geos.push(trunk, paint(crown, pal.tree, 0.25, placed + seed));
    placed++;
  }
  if (!geos.length) return null;
  return new THREE.Mesh(mergeSoup(geos), vertexMat({ roughness: 0.9 }));
}

function waterMesh(radius: number) {
  const g = new THREE.CylinderGeometry(radius, radius, SKIRT + 0.004, 96, 1);
  g.translate(0, -SKIRT / 2 + 0.002, 0);
  return new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ color: '#3F92C2', roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.86 }),
  );
}

/** samples a path, returns a monotonic height → path-t map */
function heightMap(curve: THREE.Curve<THREE.Vector3>, N = 400) {
  const ys: number[] = [];
  let m = -Infinity;
  for (let i = 0; i <= N; i++) {
    m = Math.max(m, curve.getPointAt(i / N).y);
    ys.push(m);
  }
  return (y: number) => {
    if (y <= ys[0]) return 0;
    for (let i = 1; i <= N; i++) if (ys[i] >= y) return i / N;
    return 1;
  };
}

/* ------------------------------------------------------------------ */
/* mountains                                                           */
/* ------------------------------------------------------------------ */

function christStatue(mat: THREE.Material) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, y: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    g.add(m);
  };
  add(new THREE.BoxGeometry(0.018, 0.014, 0.018), 0.007);
  add(new THREE.CylinderGeometry(0.0055, 0.0085, 0.044, 8), 0.014 + 0.022);
  add(new THREE.BoxGeometry(0.064, 0.0065, 0.0065), 0.052);
  add(new THREE.SphereGeometry(0.0058, 10, 8), 0.0625);
  return { group: g, height: 0.069 };
}

function buildMountain(spec: Extract<ShapeSpec, { kind: 'mountain' }>, ctx: Ctx): Built {
  const T = mountainTerrain(spec);
  const pal = PALETTES[spec.palette];
  const root = new THREE.Group();
  // contour line + light tint below the current altitude
  const tMat = progressMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }, ctx.u, {
    mode: 'y',
    mix: 0.12,
    line: 0.0045,
  });
  root.add(new THREE.Mesh(terrainMesh(T, pal, spec.snow, spec.seed), tMat));
  if (T.water) root.add(waterMesh(0.999));

  // trail: spiral switchbacks to the summit
  const [sx, sz] = T.peak;
  const peakY = T.h(sx, sz) * T.H;
  const rand = mulberry32(spec.seed + 3);
  const a0 = rand() * TAU;
  const pts: THREE.Vector3[] = [];
  const N = 240;
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    const rr = 0.86 * Math.pow(1 - t, 0.9);
    const ang = a0 + t * 2.35 * Math.PI + 0.22 * Math.sin(t * 20) * (1 - t);
    let x = sx + Math.cos(ang) * rr;
    let z = sz + Math.sin(ang) * rr;
    const m = Math.hypot(x, z);
    if (m > 0.9) {
      x *= 0.9 / m;
      z *= 0.9 / m;
    }
    pts.push(new THREE.Vector3(x, Math.max(0.012, T.h(x, z) * T.H + 0.011), z));
  }
  pts[pts.length - 1].set(sx, peakY + 0.011, sz);

  let top = peakY;
  let statueTop: THREE.Group | null = null;
  if (spec.statue === 'christ') {
    const sMat = progressMaterial({ color: '#EEE9E0', roughness: 0.7 }, ctx.u, { mode: 'y', mix: 0.55, line: 0.003 });
    const st = christStatue(sMat);
    st.group.position.set(sx, peakY - 0.004, sz);
    root.add(st.group);
    statueTop = st.group;
    top = peakY - 0.004 + st.height;
  }

  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const path = new THREE.Mesh(tubeWithT(curve, 520, 0.0062, 5), pathMaterial(ctx.u, ctx.accent));
  root.add(path);
  const tFor = heightMap(curve);

  const kind = spec.palette === 'savanna' ? 'umbrella' : spec.palette === 'tropical' ? 'round' : 'pine';
  const count = spec.palette === 'tropical' ? 70 : spec.palette === 'desert' ? 8 : spec.palette === 'volcanic' ? 30 : 40;
  const trees = scatterTrees(T, pal, count, spec.seed, pts, kind);
  if (trees) root.add(trees);

  const marker = makeMarker(ctx.accent);
  root.add(marker.group);
  const dots = makeDots(ctx.checkpoints.length);
  root.add(dots.group);
  ctx.checkpoints.forEach((f, i) => {
    const t = tFor(f * top);
    dots.dots[i].position.copy(curve.getPointAt(Math.min(1, t))).add(new THREE.Vector3(0, 0.008, 0));
    if (f >= 0.999) dots.dots[i].visible = false;
  });
  const flag = makeFlag(ctx.accent);
  flag.group.position.set(sx, peakY, sz);
  flag.group.visible = !statueTop;
  root.add(flag.group);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), shadowMat());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -SKIRT - 0.002;
  root.add(shadow);

  return {
    root,
    frame: { w: 2.05, h: top + SKIRT + 0.05, target: new THREE.Vector3(0, top * 0.38, 0), elev: 0.44, az: Math.PI / 2 - a0 + 0.6 },
    setProgress(p) {
      const y = p * top;
      ctx.u.uProg.value = p <= 0 ? 0 : y;
      const t = p >= 0.999 ? 1 : tFor(y);
      ctx.u.uPathT.value = p <= 0 ? 0 : t;
      marker.group.position.copy(curve.getPointAt(t)).add(new THREE.Vector3(0, 0.03, 0));
      if (p >= 0.999 && statueTop) marker.group.position.set(sx, top + 0.03, sz);
      ctx.checkpoints.forEach((f, i) => {
        (dots.dots[i].material as THREE.MeshBasicMaterial).color.set(p >= f - 0.0001 ? ctx.accent : '#FFFFFF');
      });
      flag.set(p >= 0.999);
    },
    tick(t) {
      marker.tick(t);
      flag.tick(t);
    },
    dispose() {
      disposeTree(root);
    },
  };
}

function shadowMat() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
    fragmentShader: `varying vec2 vUv; void main(){ float r = length(vUv-0.5)*2.0; float a = (1.0 - smoothstep(0.55, 1.0, r)) * 0.22; gl_FragColor = vec4(0.0,0.0,0.0,a);} `,
  });
}

/* ------------------------------------------------------------------ */
/* lofted buildings                                                    */
/* ------------------------------------------------------------------ */

function lobeFactor(theta: number, lobes: number, amp: number) {
  if (!lobes) return 1;
  return 1 - amp * (0.5 - 0.5 * Math.cos(lobes * theta));
}

function partGeometry(part: LoftPart, dense: boolean) {
  const sides = part.lobes ? Math.max(48, part.lobes * 12) : part.sides ?? 40;
  const rot = part.rot ?? 0;
  const aspect = part.aspect ?? 1;
  const y0 = part.profile[0][0];
  const y1 = part.profile[part.profile.length - 1][0];
  const span = Math.max(1e-6, y1 - y0);
  const pos: number[] = [];
  const index: number[] = [];
  let base = 0;
  const ringAt = (y: number, r: number) => {
    const t = (y - y0) / span;
    const tw = (part.twist ?? 0) * t;
    let ox = 0;
    let oz = 0;
    if (part.offset) {
      ox = part.offset[0][0] + (part.offset[1][0] - part.offset[0][0]) * t;
      oz = part.offset[0][1] + (part.offset[1][1] - part.offset[0][1]) * t;
    }
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * TAU;
      const rr = r * lobeFactor(th, part.lobes ?? 0, part.lobeAmp ?? 0);
      const a = th + rot + tw;
      pos.push(Math.cos(a) * rr * aspect + ox, y, Math.sin(a) * rr + oz);
    }
  };
  const strip = (ra: number, rb: number) => {
    for (let j = 0; j < sides; j++) {
      const a = ra + j;
      const b = ra + ((j + 1) % sides);
      const c = rb + j;
      const d = rb + ((j + 1) % sides);
      index.push(a, c, b, b, c, d);
    }
  };
  for (let k = 0; k < part.profile.length - 1; k++) {
    const [ya, ra] = part.profile[k];
    const [yb, rb] = part.profile[k + 1];
    const steps = (part.twist || dense) && yb - ya > 0.001 ? Math.max(1, Math.ceil(((yb - ya) / span) * (dense ? 26 : 30))) : 1;
    const startRing = base;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      ringAt(ya + (yb - ya) * f, ra + (rb - ra) * f);
    }
    for (let s = 0; s < steps; s++) strip(startRing + s * sides, startRing + (s + 1) * sides);
    base += (steps + 1) * sides;
  }
  // caps
  const cap = (y: number, r: number, up: boolean) => {
    if (r < 0.0015) return;
    const start = base;
    ringAt(y, r);
    let ox = 0;
    let oz = 0;
    if (part.offset) {
      const t = (y - y0) / span;
      ox = part.offset[0][0] + (part.offset[1][0] - part.offset[0][0]) * t;
      oz = part.offset[0][1] + (part.offset[1][1] - part.offset[0][1]) * t;
    }
    pos.push(ox, y, oz);
    const center = start + sides;
    for (let j = 0; j < sides; j++) {
      const a = start + j;
      const b = start + ((j + 1) % sides);
      if (up) index.push(center, b, a);
      else index.push(center, a, b);
    }
    base += sides + 1;
  };
  cap(y0, part.profile[0][1], false);
  cap(y1, part.profile[part.profile.length - 1][1], true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return { geometry: g, flat: !part.lobes && (part.sides ?? 40) <= 8 };
}

function radiusAt(parts: LoftPart[], y: number) {
  let best = 0;
  for (const p of parts) {
    const pr = p.profile;
    if (y < pr[0][0] - 1e-4 || y > pr[pr.length - 1][0] + 1e-4) continue;
    for (let k = 0; k < pr.length - 1; k++) {
      const [ya, ra] = pr[k];
      const [yb, rb] = pr[k + 1];
      if (y >= ya - 1e-4 && y <= yb + 1e-4) {
        const f = yb - ya < 1e-6 ? 1 : (y - ya) / (yb - ya);
        let r = (ra + (rb - ra) * f) * (p.aspect ?? 1);
        if (p.offset) {
          const t = (y - pr[0][0]) / Math.max(1e-6, pr[pr.length - 1][0] - pr[0][0]);
          const ox = p.offset[0][0] + (p.offset[1][0] - p.offset[0][0]) * t;
          const oz = p.offset[0][1] + (p.offset[1][1] - p.offset[0][1]) * t;
          r += Math.hypot(ox, oz);
        }
        best = Math.max(best, r);
      }
    }
  }
  return best;
}

function clockFaces(e: Extra) {
  const group = new THREE.Group();
  const r = e.r ?? 0.04;
  const d = e.d ?? 0.06;
  const face = new THREE.MeshStandardMaterial({ color: e.color ?? '#F3EAD3', roughness: 0.5, emissive: '#3A2F1A', emissiveIntensity: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2B2620', roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: '#C9A24A', roughness: 0.35, metalness: 0.4 });
  const disc = new THREE.CylinderGeometry(r, r, 0.004, 32);
  disc.rotateX(Math.PI / 2);
  const rim = new THREE.TorusGeometry(r, r * 0.09, 6, 32);
  const hourHand = new THREE.BoxGeometry(r * 0.1, r * 0.55, 0.003);
  hourHand.translate(0, r * 0.27, 0);
  const minuteHand = new THREE.BoxGeometry(r * 0.07, r * 0.8, 0.003);
  minuteHand.translate(0, r * 0.4, 0);
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group();
    side.add(new THREE.Mesh(disc, face));
    const rm = new THREE.Mesh(rim, gold);
    rm.position.z = 0.002;
    side.add(rm);
    const hh = new THREE.Mesh(hourHand, dark);
    hh.position.z = 0.004;
    hh.rotation.z = -0.9;
    side.add(hh);
    const mh = new THREE.Mesh(minuteHand, dark);
    mh.position.z = 0.005;
    mh.rotation.z = 0.35;
    side.add(mh);
    side.position.set(Math.sin((i * Math.PI) / 2) * d, e.y, Math.cos((i * Math.PI) / 2) * d);
    side.rotation.y = (i * Math.PI) / 2;
    group.add(side);
  }
  return group;
}

/** Gable roof: triangular prism, ridge along z. */
function roofGeometry(w: number, h: number, d: number) {
  const x = w / 2;
  const z = d / 2;
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  const A = [-x, 0, z];
  const B = [x, 0, z];
  const C = [0, h, z];
  const D = [-x, 0, -z];
  const E = [x, 0, -z];
  const F = [0, h, -z];
  tri(A, B, C); // front gable
  tri(E, D, F); // back gable
  tri(A, C, F); // left slope
  tri(A, F, D);
  tri(B, E, F); // right slope
  tri(B, F, C);
  tri(A, D, E); // underside
  tri(A, E, B);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Concatenate geometries (position only, flat normals). */
function mergePlain(geos: THREE.BufferGeometry[]) {
  const pos: number[] = [];
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i));
    if (g !== g0) g.dispose();
    g0.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

function primitive(type: 'cyl' | 'cone' | 'box', h: number, r: number, w: number, d: number, seg: number) {
  let g: THREE.BufferGeometry;
  if (type === 'cyl') g = new THREE.CylinderGeometry(r, r, h, seg);
  else if (type === 'cone') g = new THREE.ConeGeometry(r, h, seg);
  else g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  return g;
}

function extraMesh(e: Extra, mat: THREE.Material): THREE.Object3D {
  if (e.type === 'clock') return clockFaces(e);
  let g: THREE.BufferGeometry;
  const h = e.h ?? 0.02;
  switch (e.type) {
    case 'roof':
      g = roofGeometry(e.w ?? 0.1, h, e.d ?? 0.1);
      break;
    case 'ring': {
      const n = e.n ?? 8;
      const s = e.w ?? 0.006;
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const p = primitive(e.of ?? 'cyl', h, s, s * 2, s * 2, e.seg ?? 6);
        p.rotateY(-a);
        p.translate(Math.cos(a) * (e.r ?? 0.05), 0, Math.sin(a) * (e.r ?? 0.05));
        parts.push(p);
      }
      g = mergePlain(parts);
      break;
    }
    case 'cyl':
      g = new THREE.CylinderGeometry(e.r ?? 0.05, e.r ?? 0.05, h, e.seg ?? 24);
      g.translate(0, h / 2, 0);
      break;
    case 'cone':
      g = new THREE.ConeGeometry(e.r ?? 0.01, h, e.seg ?? 8);
      g.translate(0, h / 2, 0);
      break;
    case 'box':
      g = new THREE.BoxGeometry(e.w ?? 0.05, h, e.d ?? 0.05);
      g.translate(0, h / 2, 0);
      break;
    case 'torus':
      g = new THREE.TorusGeometry(e.r ?? 0.05, h, 8, e.seg ?? 32);
      g.rotateX(Math.PI / 2);
      break;
  }
  const m = new THREE.Mesh(g, e.color ? new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.45, metalness: 0.3 }) : mat);
  m.position.set(e.x ?? 0, e.y, e.z ?? 0);
  if (e.rotY) m.rotation.y = e.rotY;
  return m;
}

function plinth(radius: number, top: string, side: string) {
  const g = new THREE.CylinderGeometry(radius, radius * 1.03, 0.035, 72, 1);
  g.translate(0, -0.0175, 0);
  const geo = g.toNonIndexed();
  g.dispose();
  const ct = col(top);
  const cs = col(side);
  const nrm = (geo.computeVertexNormals(), geo.getAttribute('normal'));
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = nrm.getY(i) > 0.9 ? ct : cs;
    arr.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return new THREE.Mesh(geo, vertexMat({ flatShading: false, roughness: 0.85 }));
}

function makeRing(accent: string) {
  const mat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.95 });
  const group = new THREE.Group();
  let mesh: THREE.Mesh | null = null;
  let lastR = -1;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
  group.add(orb);
  let radius = 0.05;
  return {
    group,
    set(r: number) {
      radius = r;
      if (Math.abs(r - lastR) / Math.max(r, 0.001) < 0.03 && mesh) return;
      lastR = r;
      if (mesh) {
        group.remove(mesh);
        mesh.geometry.dispose();
      }
      const g = new THREE.TorusGeometry(r, 0.0045, 6, 64);
      g.rotateX(Math.PI / 2);
      mesh = new THREE.Mesh(g, mat);
      group.add(mesh);
    },
    tick(t: number) {
      const a = t * 1.4;
      orb.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    },
    dispose() {
      mesh?.geometry.dispose();
      mat.dispose();
    },
  };
}

function nextRing() {
  const mat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.5, depthWrite: false });
  const g = new THREE.TorusGeometry(1, 0.025, 4, 64);
  g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat);
  return m;
}

/** Extras placed once in twin-tower shapes: explicit `shared`, or (legacy) boxes without x. */
const isShared = (e: Extra) => e.shared || (e.type === 'box' && e.x == null);

function buildLoft(spec: Extract<ShapeSpec, { kind: 'loft' }>, l: Landmark, ctx: Ctx): Built {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const bands = l.kind === 'building' ? Math.round(l.total / 4.2) / 1 : 0; // ≈ floors of 4.2 m over a unit-high model
  const makeMat = (flat: boolean) =>
    progressMaterial(
      { color: spec.color, roughness: spec.rough ?? 0.6, metalness: Math.min(0.25, spec.metal ?? 0), flatShading: flat },
      ctx.u,
      { mode: 'y', mix: 0.55, line: 0.004, bands: Math.min(bands, 140) },
    );
  const matFlat = makeMat(true);
  const matSmooth = makeMat(false);
  const wireMat = spec.wire
    ? new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.color).multiplyScalar(0.55), wireframe: true, transparent: true, opacity: 0.55 })
    : null;

  const towers = spec.twin ? [-spec.twin, spec.twin] : [0];
  const built = spec.parts.map((p) => partGeometry(p, !!spec.wire));
  for (const x of towers) {
    for (const b of built) {
      const m = new THREE.Mesh(b.geometry, b.flat ? matFlat : matSmooth);
      m.position.x = x;
      model.add(m);
      if (wireMat) {
        const w = new THREE.Mesh(b.geometry, wireMat);
        w.position.x = x;
        w.scale.setScalar(1.004);
        model.add(w);
      }
    }
    for (const e of spec.extras ?? []) {
      if (spec.twin && isShared(e)) continue;
      const m = extraMesh(e, matSmooth);
      m.position.x += x;
      model.add(m);
    }
  }
  if (spec.twin) for (const e of spec.extras ?? []) if (isShared(e)) model.add(extraMesh(e, matSmooth));
  if (spec.tilt) model.rotation.z = -spec.tilt;

  // footprint from the real model bounds (naves, ramparts and wide bases included),
  // so the plinth and the camera framing never crop anything
  const box = new THREE.Box3().setFromObject(model);
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  let reach = 0;
  const v = new THREE.Vector3();
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    const p = g?.getAttribute('position');
    if (!p) return;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      reach = Math.max(reach, Math.hypot(v.x - cx, v.z - cz));
    }
  });
  const foot = Math.max(...spec.parts.map((p) => radiusAt([p], p.profile[0][0]))) + (spec.twin ?? 0);
  const pr = Math.max(Math.min(0.62, Math.max(0.3, foot * 2.4)), reach * 1.08);
  const base = plinth(pr, '#D3CEC5', '#A7A196');
  base.position.set(cx, 0, cz);
  root.add(base);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(pr * 3, pr * 3), shadowMat());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(cx, -0.036, cz);
  root.add(shadow);

  // model top (extras like antennas count)
  let top = 0;
  for (const p of spec.parts) top = Math.max(top, p.profile[p.profile.length - 1][0]);
  for (const e of spec.extras ?? []) top = Math.max(top, e.y + (e.h ?? 0));

  const rings = towers.map(() => makeRing(ctx.accent));
  rings.forEach((r, i) => {
    r.group.position.x = towers[i];
    root.add(r.group);
  });
  const nr = towers.map(() => nextRing());
  nr.forEach((m, i) => {
    m.position.x = towers[i];
    root.add(m);
  });

  const ringR = (y: number) => {
    let r = radiusAt(spec.parts, Math.min(y, top));
    if (r < 0.004) r = 0.012;
    return r + 0.022;
  };

  return {
    root,
    frame: {
      w: Math.max(pr * 2.06, 0.5),
      // wide, low models (pyramids) are seen from above: the near plinth edge needs room too
      // + the crown's own width (it sits closer to the camera) and any lean
      h: top + 0.05 + Math.max(0, pr - top) * 0.5 + radiusAt(spec.parts, top * 0.95) * 0.8 + (spec.tilt ?? 0),
      target: new THREE.Vector3(cx, top * 0.47, cz),
      elev: pr > top * 0.9 ? 0.3 : 0.16,
      az: 0.55,
    },
    setProgress(p) {
      const y = p * top;
      ctx.u.uProg.value = p <= 0 ? 0 : y;
      const r = ringR(Math.max(0.001, y));
      const lean = Math.tan(spec.tilt ?? 0);
      rings.forEach((ring, i) => {
        ring.set(r);
        ring.group.position.set(towers[i] + lean * y, y, 0);
        ring.group.visible = p > 0.001 && p < 0.999;
      });
      const next = ctx.checkpoints.find((f) => f > p + 0.0001);
      nr.forEach((m, i) => {
        if (next == null || next >= 0.999) {
          m.visible = false;
          return;
        }
        m.visible = true;
        const ny = next * top;
        const rr = ringR(ny);
        m.position.set(towers[i] + lean * ny, ny, 0);
        m.scale.set(rr, 1, rr);
      });
    },
    tick(t) {
      rings.forEach((r) => r.tick(t));
    },
    dispose() {
      rings.forEach((r) => r.dispose());
      disposeTree(root);
      built.forEach((b) => b.geometry.dispose());
    },
  };
}

/* ------------------------------------------------------------------ */
/* Statue of Liberty                                                   */
/* ------------------------------------------------------------------ */

function buildLiberty(ctx: Ctx): Built {
  const root = new THREE.Group();
  const stone = progressMaterial({ color: '#D8CDB8', roughness: 0.85, flatShading: true }, ctx.u, { mode: 'y', mix: 0.5, line: 0.004 });
  const patina = progressMaterial({ color: '#7DBBA5', roughness: 0.75, flatShading: true }, ctx.u, { mode: 'y', mix: 0.5, line: 0.004 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };
  // star fort
  const star = new THREE.Shape();
  const P = 11;
  for (let i = 0; i < P * 2; i++) {
    const a = (i / (P * 2)) * TAU;
    const r = i % 2 === 0 ? 0.3 : 0.22;
    if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const fort = new THREE.ExtrudeGeometry(star, { depth: 0.07, bevelEnabled: false });
  fort.rotateX(-Math.PI / 2);
  add(fort, stone);
  // pedestal
  const ped = partGeometry({ profile: [[0.07, 0.15], [0.12, 0.13], [0.12, 0.115], [0.42, 0.1], [0.42, 0.118], [0.46, 0.118], [0.46, 0.09], [0.5, 0.085]], sides: 4, rot: Math.PI / 4 }, false);
  add(ped.geometry, stone);
  // robe
  const robe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.075, 0.5),
      new THREE.Vector2(0.074, 0.53),
      new THREE.Vector2(0.062, 0.66),
      new THREE.Vector2(0.05, 0.78),
      new THREE.Vector2(0.036, 0.835),
      new THREE.Vector2(0.012, 0.86),
      new THREE.Vector2(0.0, 0.862),
    ],
    9,
  );
  add(robe, patina);
  add(new THREE.SphereGeometry(0.023, 10, 8), patina, 0, 0.875, 0.004);
  for (let i = 0; i < 7; i++) {
    const phi = Math.PI * (0.12 + (0.76 * i) / 6);
    const g = new THREE.ConeGeometry(0.0035, 0.03, 4);
    g.translate(0, 0.015 + 0.018, 0);
    const m = add(g, patina, 0, 0.885, 0.004);
    m.quaternion.setFromUnitVectors(UP, new THREE.Vector3(Math.cos(phi), 0.55, Math.sin(phi)).normalize());
  }
  // raised arm + torch
  const arm = new THREE.CylinderGeometry(0.009, 0.012, 0.13, 6);
  arm.translate(0, 0.065, 0);
  const armM = add(arm, patina, 0.035, 0.82, 0);
  armM.rotation.z = -0.22;
  add(new THREE.CylinderGeometry(0.014, 0.009, 0.022, 7), patina, 0.064, 0.955, 0);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.035, 7), new THREE.MeshBasicMaterial({ color: '#F6B13B' }));
  flame.position.set(0.064, 0.982, 0);
  root.add(flame);
  // tablet arm
  const tab = add(new THREE.BoxGeometry(0.022, 0.05, 0.012), patina, -0.05, 0.745, 0.02);
  tab.rotation.z = 0.25;

  root.add(plinth(0.42, '#9CB98A', '#7F8C70'));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), shadowMat());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.036;
  root.add(shadow);

  const ring = makeRing(ctx.accent);
  root.add(ring.group);
  const top = 1.0;
  const rAt = (y: number) => (y < 0.07 ? 0.32 : y < 0.5 ? 0.17 : y < 0.86 ? 0.09 : 0.05);

  return {
    root,
    frame: { w: 0.85, h: 1.05, target: new THREE.Vector3(0, 0.48, 0), elev: 0.18, az: 0.4 },
    setProgress(p) {
      const y = p * top;
      ctx.u.uProg.value = p <= 0 ? 0 : y;
      ring.set(rAt(y));
      ring.group.position.y = y;
      ring.group.visible = p > 0.001 && p < 0.999;
      (flame.material as THREE.MeshBasicMaterial).color.set(p >= 0.999 ? ctx.accent : '#F6B13B');
    },
    tick(t) {
      ring.tick(t);
      flame.scale.set(1, 1 + 0.12 * Math.sin(t * 9), 1);
    },
    dispose() {
      ring.dispose();
      disposeTree(root);
    },
  };
}

/* ------------------------------------------------------------------ */
/* bridges                                                             */
/* ------------------------------------------------------------------ */

function island(x: number, z: number, r: number, h: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const rand = mulberry32(seed);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 0.9 + rand() * 0.2;
    p.setXYZ(i, p.getX(i) * k, Math.max(-0.05, y) * (h / r), p.getZ(i) * k);
  }
  const geo = g.toNonIndexed();
  g.dispose();
  geo.computeVertexNormals();
  const n = geo.getAttribute('normal');
  const pos = geo.getAttribute('position');
  const arr = new Float32Array(pos.count * 3);
  const green = col('#5E9550');
  const rock = col('#8C8378');
  const sand = col('#DCCB9F');
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const ny = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
    const c = (y < 0.012 ? sand : ny < 0.55 ? rock : green).clone().multiplyScalar(0.93 + rand() * 0.12);
    for (let j = 0; j < 3; j++) arr.set([c.r, c.g, c.b], (i + j) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  const m = new THREE.Mesh(geo, vertexMat());
  m.position.set(x, 0, z);
  return m;
}

function buildSuspension(ctx: Ctx): Built {
  const root = new THREE.Group();
  const L = 1.18;
  const deckY = 0.16;
  const towerX = 0.56;
  const towerH = 0.52;
  const orange = '#C0412E';
  const steel = new THREE.MeshStandardMaterial({ color: orange, roughness: 0.6, flatShading: true });
  const deck = progressMaterial({ color: '#6F6B67', roughness: 0.8 }, ctx.u, { mode: 'x', mix: 0.85, line: 0.01 });
  const d = new THREE.Mesh(new THREE.BoxGeometry(2 * L, 0.018, 0.075), deck);
  d.position.y = deckY;
  root.add(d);
  const truss = new THREE.Mesh(new THREE.BoxGeometry(2 * L, 0.028, 0.07), steel);
  truss.position.y = deckY - 0.022;
  root.add(truss);
  for (const sx of [-towerX, towerX]) {
    for (const sz of [-0.042, 0.042]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.024, towerH, 0.022), steel);
      leg.position.set(sx, towerH / 2, sz);
      root.add(leg);
    }
    for (const y of [0.24, 0.36, 0.46, towerH - 0.01]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.1), steel);
      beam.position.set(sx, y, 0);
      root.add(beam);
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), new THREE.MeshStandardMaterial({ color: '#B9B3A9', flatShading: true }));
    base.position.set(sx, 0.0, 0);
    root.add(base);
  }
  const cableY = (x: number) => {
    const ax = Math.abs(x);
    if (ax <= towerX) return 0.205 + (towerH - 0.205) * (ax / towerX) ** 2;
    const t = (ax - towerX) / (L - towerX);
    return towerH + (deckY + 0.012 - towerH) * t - 0.05 * Math.sin(Math.PI * t);
  };
  const segs: number[] = [];
  for (const sz of [-0.042, 0.042]) {
    const pts: THREE.Vector3[] = [];
    for (let x = -L; x <= L + 1e-6; x += 0.02) pts.push(new THREE.Vector3(x, cableY(x), sz));
    const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.0045, 5, false), steel);
    root.add(c);
    for (let x = -L + 0.04; x < L - 0.02; x += 0.035) {
      if (Math.abs(Math.abs(x) - towerX) < 0.02) continue;
      segs.push(x, deckY + 0.009, sz, x, cableY(x), sz);
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  root.add(new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: '#D9634F' })));
  root.add(island(-1.05, 0.05, 0.3, 0.17, 3));
  root.add(island(1.05, -0.05, 0.3, 0.2, 5));
  root.add(waterMesh(1.3));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), shadowMat());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -SKIRT - 0.002;
  root.add(shadow);

  const marker = makeMarker(ctx.accent);
  root.add(marker.group);
  const dots = makeDots(ctx.checkpoints.length);
  root.add(dots.group);
  ctx.checkpoints.forEach((f, i) => {
    dots.dots[i].position.set(-L + f * 2 * L, deckY + 0.02, 0);
    if (f >= 0.999) dots.dots[i].visible = false;
  });
  return {
    root,
    frame: { w: 2.5, h: 0.75, target: new THREE.Vector3(0, 0.2, 0), elev: 0.38, az: 0.35 },
    setProgress(p) {
      const x = -L + p * 2 * L;
      ctx.u.uProg.value = p <= 0 ? 0 : x + 10;
      marker.group.position.set(x, deckY + 0.045, 0);
      ctx.checkpoints.forEach((f, i) => (dots.dots[i].material as THREE.MeshBasicMaterial).color.set(p >= f - 0.0001 ? ctx.accent : '#FFFFFF'));
    },
    tick(t) {
      marker.tick(t);
    },
    dispose() {
      disposeTree(root);
    },
  };
}

function ribbon(curve: THREE.Curve<THREE.Vector3>, N: number, w: number, th: number, color: string) {
  const soup = new Soup();
  soup.t = [];
  const c = col(color);
  const cSide = col(color).multiplyScalar(0.8);
  const corners: THREE.Vector3[][] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const p = curve.getPointAt(u);
    const tg = curve.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(tg, UP).normalize().multiplyScalar(w / 2);
    const up = new THREE.Vector3(0, th / 2, 0);
    corners.push([
      p.clone().add(side).add(up),
      p.clone().sub(side).add(up),
      p.clone().sub(side).sub(up),
      p.clone().add(side).sub(up),
    ]);
  }
  for (let i = 0; i < N; i++) {
    const ua = i / N;
    const ub = (i + 1) / N;
    for (let f = 0; f < 4; f++) {
      const a = corners[i][f];
      const b = corners[i][(f + 1) % 4];
      const a2 = corners[i + 1][f];
      const b2 = corners[i + 1][(f + 1) % 4];
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const ctr = curve.getPointAt(ua);
      const out = mid.sub(ctr);
      const cc = f === 0 ? c : cSide;
      soup.tri(a, b, b2, cc, out, ua, ua, ub);
      soup.tri(a, b2, a2, cc, out, ua, ub, ub);
    }
  }
  return soup.geometry();
}

function buildBeam(ctx: Ctx): Built {
  const root = new THREE.Group();
  const L = 1.15;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = -L + (2 * L * i) / 60;
    pts.push(new THREE.Vector3(x, 0.075 + 0.11 * Math.exp(-((x / 0.32) ** 2)), 0.2 * Math.sin(x * 1.5)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const deckMat = progressMaterial({ vertexColors: true, roughness: 0.8 }, ctx.u, { mode: 'attr', mix: 0.85, line: 0.004 });
  root.add(new THREE.Mesh(ribbon(curve, 240, 0.06, 0.018, '#BDB8AF'), deckMat));
  const pierMat = new THREE.MeshStandardMaterial({ color: '#A9A39A', roughness: 0.9, flatShading: true });
  for (let u = 0.02; u < 0.99; u += 0.028) {
    const p = curve.getPointAt(u);
    const big = Math.abs(p.x) < 0.3;
    const h = p.y + 0.02;
    const g = big ? new THREE.BoxGeometry(0.026, h, 0.05) : new THREE.CylinderGeometry(0.007, 0.009, h, 6);
    const m = new THREE.Mesh(g, pierMat);
    m.position.set(p.x, h / 2 - 0.02, p.z);
    root.add(m);
  }
  root.add(island(-1.05, -0.15, 0.32, 0.22, 7));
  root.add(island(1.05, 0.2, 0.3, 0.14, 11));
  root.add(waterMesh(1.3));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), shadowMat());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -SKIRT - 0.002;
  root.add(shadow);
  const marker = makeMarker(ctx.accent);
  root.add(marker.group);
  const dots = makeDots(ctx.checkpoints.length);
  root.add(dots.group);
  ctx.checkpoints.forEach((f, i) => {
    dots.dots[i].position.copy(curve.getPointAt(Math.min(1, f))).add(new THREE.Vector3(0, 0.02, 0));
    if (f >= 0.999) dots.dots[i].visible = false;
  });
  return {
    root,
    frame: { w: 2.5, h: 0.5, target: new THREE.Vector3(0, 0.08, 0), elev: 0.5, az: 0.25 },
    setProgress(p) {
      ctx.u.uPathT.value = p <= 0 ? 0 : p;
      marker.group.position.copy(curve.getPointAt(Math.min(1, Math.max(0, p)))).add(new THREE.Vector3(0, 0.035, 0));
      ctx.checkpoints.forEach((f, i) => (dots.dots[i].material as THREE.MeshBasicMaterial).color.set(p >= f - 0.0001 ? ctx.accent : '#FFFFFF'));
    },
    tick(t) {
      marker.tick(t);
    },
    dispose() {
      disposeTree(root);
    },
  };
}

/* ------------------------------------------------------------------ */
/* trails                                                              */
/* ------------------------------------------------------------------ */

function siteRuins(y0: number) {
  const g = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const b = colorBox(0.36 - k * 0.06, 0.026, 0.28 - k * 0.05, '#7FA65A', '#A2998C');
    b.translate(0, 0.013 + k * 0.026, 0);
    geos.push(b);
  }
  const rand = mulberry32(5);
  for (let i = 0; i < 9; i++) {
    const w = 0.022 + rand() * 0.02;
    const b = colorBox(w, 0.022, 0.026, '#B7AE9F', '#9E9587');
    b.translate(-0.09 + (i % 3) * 0.07 + rand() * 0.01, 0.104 + 0.011, -0.05 + Math.floor(i / 3) * 0.045);
    geos.push(b);
  }
  const peak = paint(new THREE.ConeGeometry(0.11, 0.4, 7), '#4F7D3E', 0.2, 9);
  peak.translate(0.2, 0.2, -0.2);
  geos.push(peak);
  const m = new THREE.Mesh(mergeSoup(geos), vertexMat());
  m.position.y = y0;
  g.add(m);
  return g;
}

function siteStadium(y0: number) {
  const geos: THREE.BufferGeometry[] = [];
  const marble = '#F2EFE9';
  const marbleSide = '#D9D4CA';
  const floor = colorBox(0.4, 0.006, 0.15, '#C9A87C', '#B39368');
  floor.translate(0.02, 0.003, 0);
  geos.push(floor);
  for (let k = 0; k < 5; k++) {
    const h = 0.012 * (k + 1);
    const off = 0.085 + k * 0.018;
    for (const s of [-1, 1]) {
      const b = colorBox(0.34, h, 0.018, marble, marbleSide);
      b.translate(-0.0, h / 2, s * off);
      geos.push(b);
    }
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI;
      const b = colorBox(0.018, h, (Math.PI * off) / 10 + 0.004, marble, marbleSide);
      b.rotateY(-a);
      b.translate(0.17 + Math.cos(a) * off, h / 2, Math.sin(a) * off);
      geos.push(b);
    }
  }
  const m = new THREE.Mesh(mergeSoup(geos), vertexMat({ flatShading: true }));
  m.position.y = y0;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

function siteCathedral(y0: number) {
  const geos: THREE.BufferGeometry[] = [];
  const stone = '#CDB896';
  const stoneSide = '#B9A27F';
  const nave = colorBox(0.26, 0.1, 0.09, stone, stoneSide);
  nave.translate(0.03, 0.05, 0);
  geos.push(nave);
  const tr = colorBox(0.07, 0.09, 0.2, stone, stoneSide);
  tr.translate(0.08, 0.045, 0);
  geos.push(tr);
  const roof = paint(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 3), '#A0674A');
  roof.rotateZ(Math.PI / 2);
  roof.rotateX(Math.PI / 6);
  roof.translate(0.03, 0.125, 0);
  geos.push(roof);
  for (const z of [-0.035, 0.035]) {
    const t = colorBox(0.05, 0.25, 0.05, stone, stoneSide);
    t.translate(-0.12, 0.125, z);
    geos.push(t);
    const sp = paint(new THREE.ConeGeometry(0.034, 0.1, 4), '#8C7A62');
    sp.rotateY(Math.PI / 4);
    sp.translate(-0.12, 0.3, z);
    geos.push(sp);
  }
  const dome = paint(new THREE.SphereGeometry(0.03, 8, 6, 0, TAU, 0, Math.PI / 2), '#9C8466');
  dome.translate(0.08, 0.1, 0);
  geos.push(dome);
  const m = new THREE.Mesh(mergeSoup(geos), vertexMat());
  m.position.y = y0;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

function buildTrail(spec: Extract<ShapeSpec, { kind: 'trail' }>, ctx: Ctx): Built {
  const T = trailTerrain(spec);
  const pal = PALETTES[spec.palette];
  const root = new THREE.Group();
  const tMat = vertexMat();
  root.add(new THREE.Mesh(terrainMesh(T, pal, spec.palette === 'andes' ? 0.8 : 2, spec.seed), tMat));
  const zf = trailZ(spec);
  const pts: THREE.Vector3[] = [];
  const N = 200;
  for (let i = 0; i <= N; i++) {
    const x = TRAIL_START_X + ((TRAIL_END_X - TRAIL_START_X) * i) / N;
    const z = zf(x);
    pts.push(new THREE.Vector3(x, T.h(x, z) * T.H + 0.01, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  root.add(new THREE.Mesh(tubeWithT(curve, 420, 0.007, 5), pathMaterial(ctx.u, ctx.accent)));

  const sy = T.h(TRAIL_SITE[0], TRAIL_SITE[1]) * T.H;
  const site = spec.end === 'ruins' ? siteRuins(sy) : spec.end === 'stadium' ? siteStadium(sy) : siteCathedral(sy);
  site.position.set(TRAIL_SITE[0], 0, TRAIL_SITE[1]);
  site.rotation.y = spec.end === 'stadium' ? 0 : 0;
  root.add(site);

  const kind = spec.palette === 'mediterranean' ? 'round' : 'pine';
  const trees = scatterTrees(T, pal, spec.palette === 'meseta' ? 18 : 45, spec.seed, [...pts, new THREE.Vector3(TRAIL_SITE[0], 0, TRAIL_SITE[1])], kind);
  if (trees) root.add(trees);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), shadowMat());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -SKIRT - 0.002;
  root.add(shadow);

  const marker = makeMarker(ctx.accent);
  root.add(marker.group);
  const dots = makeDots(ctx.checkpoints.length);
  root.add(dots.group);
  ctx.checkpoints.forEach((f, i) => {
    dots.dots[i].position.copy(curve.getPointAt(Math.min(1, f))).add(new THREE.Vector3(0, 0.01, 0));
    if (f >= 0.999) dots.dots[i].visible = false;
  });
  const flag = makeFlag(ctx.accent);
  flag.group.position.set(TRAIL_SITE[0] - 0.12, sy, TRAIL_SITE[1] + 0.1);
  root.add(flag.group);

  return {
    root,
    frame: { w: 2.05, h: T.H + 0.3, target: new THREE.Vector3(0, 0.06, 0), elev: 0.62, az: 0.15 },
    setProgress(p) {
      ctx.u.uPathT.value = p <= 0 ? 0 : p;
      marker.group.position.copy(curve.getPointAt(Math.min(1, Math.max(0, p)))).add(new THREE.Vector3(0, 0.03, 0));
      ctx.checkpoints.forEach((f, i) => (dots.dots[i].material as THREE.MeshBasicMaterial).color.set(p >= f - 0.0001 ? ctx.accent : '#FFFFFF'));
      flag.set(p >= 0.999);
    },
    tick(t) {
      marker.tick(t);
      flag.tick(t);
    },
    dispose() {
      disposeTree(root);
    },
  };
}

/* ------------------------------------------------------------------ */

export function buildLandmark(l: Landmark, u: SceneUniforms, accent: string): Built {
  const ctx: Ctx = { u, accent, checkpoints: l.checkpoints.map((c) => Math.min(1, c.at / l.total)) };
  const s = l.shape;
  switch (s.kind) {
    case 'mountain':
      return buildMountain(s, ctx);
    case 'loft':
      return buildLoft(s, l, ctx);
    case 'statue':
      return buildLiberty(ctx);
    case 'bridge':
      return s.variant === 'suspension' ? buildSuspension(ctx) : buildBeam(ctx);
    case 'trail':
      return buildTrail(s, ctx);
  }
}

