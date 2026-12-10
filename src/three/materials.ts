import * as THREE from 'three';

export interface SceneUniforms {
  /** axis value (world y / x) of the progress front */
  uProg: { value: number };
  /** path parameter (0..1) of the progress front */
  uPathT: { value: number };
  uAccent: { value: THREE.Color };
  uTime: { value: number };
}

export function makeUniforms(accent: string): SceneUniforms {
  return {
    uProg: { value: 0 },
    uPathT: { value: 0 },
    uAccent: { value: new THREE.Color(accent) },
    uTime: { value: 0 },
  };
}

const f = (n: number) => n.toFixed(4);

export interface ProgressOpts {
  /** what drives the progress front */
  mode: 'y' | 'x' | 'attr';
  /** how much of the accent the "done" part receives (0..1) */
  mix: number;
  /** half-width of the glowing front line */
  line?: number;
  /** floors / bands per scene unit (0 = none) */
  bands?: number;
}

/**
 * MeshStandardMaterial + a progress front: everything "below" the front is
 * tinted with the accent, and a glowing line marks the exact position.
 */
export function progressMaterial(params: THREE.MeshStandardMaterialParameters, u: SceneUniforms, o: ProgressOpts) {
  const mat = new THREE.MeshStandardMaterial(params);
  const attr = o.mode === 'attr';
  // x is offset by +10 so that "0 = nothing done" holds for negative positions too
  const coord = attr ? 'vT' : o.mode === 'x' ? '(vWPos.x + 10.0)' : 'vWPos.y';
  const prog = attr ? 'uPathT' : 'uProg';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uProg = u.uProg;
    shader.uniforms.uPathT = u.uPathT;
    shader.uniforms.uAccent = u.uAccent;
    shader.uniforms.uTime = u.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWPos;\n${attr ? 'attribute float aT;\nvarying float vT;' : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n${attr ? 'vT = aT;' : ''}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWPos;\n${attr ? 'varying float vT;' : ''}\nuniform float uProg;\nuniform float uPathT;\nuniform vec3 uAccent;\nuniform float uTime;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float pd = ${coord} - ${prog};
  float pDone = 1.0 - smoothstep(-0.0015, 0.0015, pd);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uAccent, ${f(o.mix)}), pDone);
  ${o.bands ? `diffuseColor.rgb *= 0.9 + 0.1 * step(0.5, fract(vWPos.y * ${f(o.bands)}));` : ''}
  float pLine = (1.0 - smoothstep(0.0, ${f(o.line ?? 0.006)}, abs(pd))) * step(0.0005, ${prog});`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += uAccent * pLine * (0.85 + 0.35 * sin(uTime * 3.0));
  totalEmissiveRadiance += uAccent * pDone * ${f(o.mix * 0.16)};`,
      );
  };
  mat.customProgramCacheKey = () => `cume-${o.mode}-${o.mix}-${o.bands ?? 0}-${o.line ?? 0}`;
  return mat;
}

/** sRGB hex → [r,g,b] floats (used verbatim by unlit shaders). */
export function rgb(hex: string): THREE.Vector3 {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Unlit dashed trail with progress (done = accent, solid). */
export function pathMaterial(u: SceneUniforms, accent: string, todo = '#FFFFFF', dashes = 90) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uPathT: u.uPathT,
      uTime: u.uTime,
      uDone: { value: rgb(accent) },
      uTodo: { value: rgb(todo) },
    },
    vertexShader: `
      attribute float aT;
      varying float vT;
      void main() {
        vT = aT;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uPathT;
      uniform float uTime;
      uniform vec3 uDone;
      uniform vec3 uTodo;
      varying float vT;
      void main() {
        float done = step(vT, uPathT);
        float dash = step(0.42, fract(vT * ${f(dashes)}));
        vec3 c = mix(uTodo, uDone, done);
        float glow = 1.0 - smoothstep(0.0, 0.012, abs(vT - uPathT));
        c = mix(c, vec3(0.97, 1.0, 0.86), glow * 0.6 * step(0.0005, uPathT));
        float a = mix(0.82 * dash, 1.0, done);
        if (a < 0.05) discard;
        gl_FragColor = vec4(c, a);
      }`,
  });
}

/** Big inverted sphere with a vertical gradient — matches UI colors exactly. */
export function skyMaterial(top: string, bottom: string) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTop: { value: rgb(top) }, uBottom: { value: rgb(bottom) } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      varying vec3 vDir;
      void main() {
        float t = smoothstep(-0.15, 0.55, vDir.y);
        gl_FragColor = vec4(mix(uBottom, uTop, t), 1.0);
      }`,
  });
}

/** Soft round contact shadow. */
export function shadowMaterial(strength = 0.28) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uS: { value: strength } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uS;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.35, 1.0, r)) * uS;
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
      }`,
  });
}

/**
 * "Noir" pass: every surface of a built landmark becomes greyscale clay so the
 * only colour left in the scene is the accent (progress, trail, flag).
 * Shader materials (sky, trail) are left alone.
 */
export function noir(root: THREE.Object3D, accent: string) {
  const acc = new THREE.Color(accent);
  const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // lift the darks a little and keep highlights bright — reads like white clay
  const tone = (l: number) => 0.16 + 0.84 * Math.pow(Math.min(1, l * 1.08), 0.9);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.geometry) return;
    const g = m.geometry as THREE.BufferGeometry;
    const col = g.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (col && !g.userData.noir) {
      for (let i = 0; i < col.count; i++) {
        const l = tone(lum(col.getX(i), col.getY(i), col.getZ(i)));
        col.setXYZ(i, l, l, l);
      }
      col.needsUpdate = true;
      g.userData.noir = true;
    }
    const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.Material[];
    for (const mat of mats) {
      if (!mat || (mat as THREE.ShaderMaterial).isShaderMaterial || mat.userData.noir) continue;
      const cm = mat as THREE.MeshStandardMaterial;
      if (cm.color && !cm.color.equals(acc)) {
        const l = tone(lum(cm.color.r, cm.color.g, cm.color.b));
        cm.color.setRGB(l, l, l);
      }
      if (cm.emissive) {
        const l = lum(cm.emissive.r, cm.emissive.g, cm.emissive.b);
        cm.emissive.setRGB(l, l, l);
      }
      mat.userData.noir = true;
    }
  });
}
