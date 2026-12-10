/** Tiny seeded PRNG + 2D gradient noise. Pure math, no three.js. */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export type Noise = ReturnType<typeof makeNoise>;

export function makeNoise(seed: number) {
  const rand = mulberry32(seed * 9973 + 17);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const grad = (h: number, x: number, y: number) => {
    switch (h & 7) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  };

  /** ≈ [-1, 1] */
  function noise(x: number, y: number) {
    const xf = Math.floor(x);
    const yf = Math.floor(y);
    const X = xf & 255;
    const Y = yf & 255;
    x -= xf;
    y -= yf;
    const u = fade(x);
    const v = fade(y);
    const a = perm[X] + Y;
    const b = perm[X + 1] + Y;
    const l1 = lerp(grad(perm[a], x, y), grad(perm[b], x - 1, y), u);
    const l2 = lerp(grad(perm[a + 1], x, y - 1), grad(perm[b + 1], x - 1, y - 1), u);
    return lerp(l1, l2, v) * 0.75;
  }

  /** ≈ [-1, 1] */
  function fbm(x: number, y: number, oct = 4) {
    let s = 0;
    let a = 0.5;
    let f = 1;
    let n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * noise(x * f, y * f);
      n += a;
      a *= 0.5;
      f *= 2.03;
    }
    return s / n;
  }

  /** [0, 1], sharp crests */
  function ridged(x: number, y: number, oct = 4) {
    let s = 0;
    let a = 0.5;
    let f = 1;
    let n = 0;
    for (let i = 0; i < oct; i++) {
      const r = 1 - Math.abs(noise(x * f + i * 3.1, y * f - i * 1.7));
      s += a * r * r;
      n += a;
      a *= 0.5;
      f *= 2.1;
    }
    return s / n;
  }

  return { noise, fbm, ridged, rand };
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
export { lerp };
