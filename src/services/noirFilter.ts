import { GLView } from 'expo-gl';

/**
 * "Noir" look for user photos, matching the app's own photography
 * (data/photos.ts): neutral monochrome, crushed near-black shadows, soft
 * highlights that never clip, darker midtones, a light vignette and fine
 * 35mm-like grain. Baked into a new JPEG so the share card capture (view-shot)
 * sees exactly what the preview shows, on every platform.
 */
export const NOIR_FRAGMENT = `
precision highp float;
varying vec2 v;
uniform sampler2D img;
uniform vec2 res;
uniform float seed;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 c = texture2D(img, v).rgb;
  // blue weighted up from Rec.601: skies stay bright and milky, foliage drops
  float l = dot(c, vec3(0.24, 0.56, 0.20));
  // a strong toe so shadows fall to near black; mids slightly darker
  l = smoothstep(0.07, 0.98, l);
  l = pow(l, 1.12);
  // gentle S for punch in the midtones
  l = mix(l, l * l * (3.0 - 2.0 * l), 0.45);
  // soft shoulder: highlights roll off instead of clipping (milky skies)
  l = 0.02 + 0.92 * (1.0 - exp(-2.4 * l)) / (1.0 - exp(-2.4));
  // light vignette
  vec2 q = v - 0.5;
  l *= 1.0 - dot(q, q) * 0.35;
  // grain, strongest in the midtones, ~1.5px cells
  float g = hash(floor(v * res / 1.5) + seed) - 0.5;
  l += g * 0.085 * (1.0 - abs(l - 0.5) * 1.1);
  gl_FragColor = vec4(vec3(clamp(l, 0.0, 1.0)), 1.0);
}
`;

const VERTEX = `
attribute vec2 pos;
varying vec2 v;
void main() {
  v = (pos + 1.0) * 0.5;
  // the snapshot comes out bottom-up relative to the uploaded rows: flip here
  v.y = 1.0 - v.y;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

/** Long side of the output: plenty for a 1080px card, light enough to process fast. */
const MAX_SIDE = 2048;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
  return s;
}

/**
 * Returns the file:// URI of a new JPEG with the Noir look applied.
 * `uri` must be a JPEG/PNG with its rotation already applied: expo-gl decodes
 * with stb_image (no HEIC, ignores EXIF orientation).
 */
export async function applyNoir(uri: string, width: number, height: number): Promise<string> {
  // expo-gl only loads "file://" URIs and silently uploads nothing otherwise
  // (a black texture); view-shot's tmpfile result is a bare path.
  if (uri.startsWith('/')) uri = `file://${uri}`;
  if (!uri.startsWith('file://')) throw new Error(`applyNoir: unsupported uri ${uri}`);
  const k = Math.min(1, MAX_SIDE / Math.max(width || MAX_SIDE, height || MAX_SIDE));
  const w = Math.max(1, Math.round((width || MAX_SIDE) * k));
  const h = Math.max(1, Math.round((height || MAX_SIDE) * k));

  const gl = await GLView.createContextAsync();
  try {
    // render target of the output size
    const target = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, w, h);

    // the photo (the vertex shader flips v so the result comes out upright)
    const src = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, { localUri: uri } as never);

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, NOIR_FRAGMENT));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(prog, 'pos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'img'), 0);
    gl.uniform2f(gl.getUniformLocation(prog, 'res'), w, h);
    gl.uniform1f(gl.getUniformLocation(prog, 'seed'), Math.random() * 100);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.endFrameEXP();

    const snap = await GLView.takeSnapshotAsync(gl, { framebuffer: fb!, rect: { x: 0, y: 0, width: w, height: h }, format: 'jpeg', compress: 0.92 });
    return typeof snap.uri === 'string' ? snap.uri : snap.localUri;
  } finally {
    GLView.destroyContextAsync(gl).catch(() => {});
  }
}
