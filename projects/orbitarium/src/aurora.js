// Auroras: thin curtains of light along the ovals round a world's magnetic poles. One and the same curtain is seen from space and from the ground,
// where its folds, its rays and the air in front of it all show. Which gases glow, and how high up, depends on the world.
import { rng, cross, unit } from './engine.js?v=8dbc65ad37';
import { bind, compileAll } from './gpu.js?v=4347bdabb9';
import { auroraOf, GLOWS } from './lights.js?v=3367d80ee9';
import { tune } from './tune.js?v=c7bf265e6d';

const D = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], fract = x => x - Math.floor(x), WIDE = 8192, ROWS = 8;
/** Places picked at random and joined smoothly, coarse ones carrying finer ones; it closes on itself. */
function folds(next, n, list) { const out = new Float32Array(n); for (const [k, much] of list) { const v = Array.from({ length: k }, () => next() * 2 - 1); for (let i = 0; i < n; i++) { const f = i / n * k, a = Math.floor(f), g = f - a, h = g * g * (3 - 2 * g); out[i] += much * (v[a] * (1 - h) + v[(a + 1) % k] * h); } } return out; }

const VS = `#version 300 es
precision highp float; precision highp int;
uniform vec3 uFrom, uPole, uNight, uSide, uSun, uRight, uUp, uLook; uniform vec2 uTan; uniform vec4 uArcs[6], uDrift, uAim; uniform vec3 uHigh; uniform float uOval, uCols, uKm; uniform sampler2D uFolds; uniform int uLayers;
out vec3 vD, vN; out vec2 vS; out float vB, vAlt; flat out vec4 vArc; flat out float vWide;
// Where a curtain stands: way round from midnight, and degrees from the pole. It may fold back over itself.
vec2 lie(float g, vec4 arc) { float s = g / 6.2831853, row = (arc.w + 0.5) / ${ROWS}.0; vec2 a = texture(uFolds, vec2(s + uDrift.x, row)).xy, b = texture(uFolds, vec2(s - uDrift.y + 0.37, row)).zw, q = a + b; if (arc.z < 0.0) q = vec2(q.x * 0.5, 0.0); return vec2(g + radians(q.y) / sin(radians(uOval)), uOval * (1.0 + 0.236 * cos(g)) + arc.x + q.x); }
vec3 foot(vec2 q, out vec3 off) { float t = radians(q.y); vec3 o = uNight * cos(q.x) + uSide * sin(q.x), p = uPole * cos(t) + o * sin(t); off = o * cos(t) - uPole * sin(t); return p; }
void main() {
  int arc = gl_InstanceID / uLayers, layer = gl_InstanceID % uLayers; vec4 A = uArcs[arc]; float x = float(gl_VertexID >> 1) / uCols * 2.0 - 1.0, h = float(gl_VertexID & 1);
  // Columns crowd together where the eye is near.
  float ax = abs(x), g = uAim.x + sign(x) * 3.14159265 * (uAim.y * ax + (1.0 - uAim.y) * ax * ax * ax * ax), e = 0.0004; vec2 q = lie(g, A), q1 = lie(g + e, A); float side = uLayers > 1 ? float(layer) / float(uLayers - 1) * 2.0 - 1.0 : 0.0;
  bool flat_ = A.z < 0.0; float thick = flat_ ? max(2.2, 15000.0 / uKm) : uKm / 6371.0 * 0.028; q.y += flat_ ? (h * 2.0 - 1.0) * thick : side * thick; vec3 out_, o1, p = foot(q, out_), p1 = foot(q1, o1);
  // Rays stand along the field, which leans away from the pole.
  float t = radians(q.y); vec3 way = normalize(p * 2.0 * cos(t) + out_ * sin(t) * -1.0); float high = flat_ ? uHigh.x * 1.1 : mix(uHigh.x, uHigh.y, h); vec3 at = p + way * (high / max(dot(way, p), 0.3));
  vD = at + uFrom; vN = flat_ ? p : normalize(cross(p1 - p, way) + 1e-9); vS = vec2(g / 6.2831853, h); vAlt = high; vArc = A; vWide = flat_ ? 1.0 : exp(-side * side * 1.6) / float(uLayers);
  float m = abs(mod(g + 3.14159265, 6.2831853) - 3.14159265); vB = smoothstep(0.03, -0.17, dot(p, uSun)) * mix(1.0, 0.35 + 0.65 * smoothstep(-0.9, 0.7, cos(g)), uAim.z);
  float z = dot(vD, uLook); gl_Position = vec4(dot(vD, uRight) / uTan.x, dot(vD, uUp) / uTan.y, 0.0, z);
}`, FS = `#version 300 es
precision highp float; in vec3 vD, vN; in vec2 vS; in float vB, vAlt; flat in vec4 vArc; flat in float vWide; uniform vec3 uFrom, uHigh, uLow, uMid, uTop, uThick; uniform vec4 uDrift, uAim; uniform float uShow, uHasGround, uSharp; uniform sampler2D uRays, uGround; out vec4 o;
void main() {
  float l = length(vD), b = dot(uFrom, vD) / l, m = dot(uFrom, uFrom) - b * b; if (b > 0.0 && m < 1.0 && l > b) discard;
  if (uHasGround > 0.5) { float s = texelFetch(uGround, ivec2(gl_FragCoord.xy), 0).r; if (s > 0.0 && l > s) discard; }
  float row = (vArc.w + 0.5) / ${ROWS}.0, s = vS.x; vec3 c;
  // Bright stretches come and go along the curtain; within them, rays run sideways, bundles of finer and finer ones.
  vec4 slow = texture(uRays, vec2(s * 1.0 + uDrift.z * 0.31, row)), slow2 = texture(uRays, vec2(s * 2.0 - uDrift.w * 0.23 + 0.4, row)); float part = smoothstep(0.28, 0.72, 0.62 * slow.a + 0.38 * slow2.a) * 1.15 + 0.08;
  if (vArc.z < 0.0) {      // a glow without shape, broken into patches that swell and fade
    float y = vS.y * 2.0 - 1.0, p1 = texture(uRays, vec2(s * 3.0 + y * 0.004 + uDrift.w * 0.2, row)).a, p2 = texture(uRays, vec2(s * 5.0 - y * 0.011, row + 0.31 + y * 0.12)).a; c = uMid * (exp(-y * y * 4.5) - 0.011) * 0.011 * (0.25 + 2.2 * p1 * p2 + 0.4 * part);
    float look = abs(dot(vD / l, vN)); c *= uAim.w / max(look, 0.38);
  } else {
    float r1 = texture(uRays, vec2(s * 3.0 + uDrift.z, row)).r, r2 = texture(uRays, vec2(s * 11.0 - uDrift.w, row)).g, r3 = texture(uRays, vec2(s * 37.0 + uDrift.z * 2.0, row)).b, ray = mix(0.5, r1, 0.75) * 0.5 + r2 * 0.32 + r3 * 0.18; ray = smoothstep(0.22, 0.8, ray);
    float h = vS.y, tall = 0.3 + 0.7 * ray * (0.55 + 0.45 * slow2.r), k = h / tall, foot = smoothstep(0.0, 0.014 + 0.02 * (1.0 - r2), h);
    float low = exp(-h * 42.0) * foot, mid = foot * exp(-k * 4.6) * (1.0 - h), top = smoothstep(0.08, 0.42, h) * exp(-max(h - 0.4, 0.0) * 3.0) * smoothstep(1.0, 0.72, h);
    c = (uLow * low * smoothstep(0.55, 1.0, part) + uMid * mid) * (0.16 + 1.25 * ray * ray) + uTop * top * (0.35 + 0.65 * r1) * 0.085; c *= part * vArc.y;
    // Seen along its length a thin sheet is bright, seen flat on it is a veil.
    c *= vWide * 0.34 / (abs(dot(vD / l, normalize(vN))) * 0.85 + 0.15);
  }
  // Low over the horizon the light crosses far more air, which takes the blue first.
  if (uThick.b > 0.0) { float up = -b / length(uFrom), air = 1.0 / (max(up, 0.0) + 0.025 + 0.11 * exp(-max(up, 0.0) * 11.0)); c *= exp(-uThick * air); }
  o = vec4(c * vB * uShow, 0.0);
}`;

const CURTAINS = [[0, 1, 1, 0], [1.3, 0.8, 1, 1], [-1.5, 0.6, 1, 2], [2.7, 0.55, 1, 3], [0.3, 1, -1, 4]];

export class Aurora {
  constructor(e) { this.e = e; compileAll(e.gl, { sheet: [VS, FS] }).then(p => Object.assign(this, p)).catch(err => console.warn('auroras', err)); }
  weave() {
    const gl = this.e.gl, next = rng(77), F = new Float32Array(WIDE * ROWS * 4), R = new Uint8Array(WIDE * ROWS * 4);
    // Across, in degrees; and along, which is what makes a fold overhang and curl.
    const across = [[7, 0.85], [23, 0.42], [71, 0.24], [193, 0.3], [521, 0.13], [1400, 0.03]], along = [[71, 0.25], [193, 0.42], [521, 0.17], [1400, 0.035]];
    for (let y = 0; y < ROWS; y++) {
      const c = [folds(next, WIDE, across), folds(next, WIDE, along), folds(next, WIDE, across), folds(next, WIDE, along)]; c.forEach((v, k) => { for (let i = 0; i < WIDE; i++) F[(y * WIDE + i) * 4 + k] = v[i] * 0.7; });
      const r = [[[211, 0.6], [640, 0.5], [1777, 0.3]], [[307, 0.5], [900, 0.5], [2300, 0.4]], [[400, 0.4], [1300, 0.5], [3300, 0.5]], [[11, 0.6], [29, 0.45], [67, 0.25]]].map(l => folds(next, WIDE, l)); r.forEach((v, k) => { for (let i = 0; i < WIDE; i++) R[(y * WIDE + i) * 4 + k] = Math.max(0, Math.min(255, 128 + v[i] * 150)); });
    }
    const make = (f, type, data, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, f, WIDE, ROWS, 0, gl.RGBA, type, data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 11); gl.generateMipmap(gl.TEXTURE_2D); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8); } return t; };
    this.folds = make(gl.RGBA16F, gl.FLOAT, F); this.rays = make(gl.RGBA8, gl.UNSIGNED_BYTE, R, true);
  }
  /** from: the middle of the world as the camera sees it, in its radii. ground: how far away the ground is at each spot, if it is near. */
  draw(b, sys, from, sun, cam, show, ground) {
    const A = auroraOf(b, sys); if (!A || !this.sheet || show < 0.01) return; if (!this.folds) this.weave(); const e = this.e, gl = e.gl, u = e.use(this.sheet, cam), F = b.frame, G = GLOWS[A.gas], la = A.at[0] * D, lo = A.at[1] * D, m = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], N = [0, 1, 2].map(i => F[i] * m[0] + F[i + 3] * m[1] + F[i + 6] * m[2]);
    const l = Math.hypot(...from), n = from.map(v => -v / l), alt = Math.max(0, l - 1), t = e.time, drift = [2.2e-4, 1.6e-4, 9e-4, 6.5e-4].map(k => fract(t * k)), arcs = CURTAINS.filter(c => !A.one || c[3] === 0 || c[2] < 0), layers = tune.crowd < 0.5 ? 1 : 3, cols = Math.round((alt < 0.3 ? 2600 : 1800) * Math.max(0.35, tune.crowd));
    // It is never the same for long: hours of quiet glow in a few minutes, then a storm of it.
    const pulse = k => { const i = Math.floor(k), f = k - i, r = i => fract(Math.imul(i + 91, 2654435761) / 4294967296 + 1); return r(i) + (r(i + 1) - r(i)) * f * f * (3 - 2 * f); }, power = A.much * (0.7 + 0.65 * pulse(t / 23 + (b.seed ?? 0) % 50) + 0.15 * pulse(t / 3.1));
    e.add(); gl.bindVertexArray(e.none); gl.uniform3fv(u.uFrom, from); gl.uniform3fv(u.uSun, sun); gl.uniform4fv(u.uDrift, drift); gl.uniform1f(u.uShow, show * power); gl.uniform1f(u.uOval, A.oval); gl.uniform1f(u.uCols, cols); gl.uniform1f(u.uKm, b.km); gl.uniform1i(u.uLayers, layers); gl.uniform3f(u.uHigh, A.high[0] / b.km, A.high[1] / b.km, 0); gl.uniform3fv(u.uLow, G.low); gl.uniform3fv(u.uMid, G.mid); gl.uniform3fv(u.uTop, G.top);
    const air = Math.min(1.6, (b.sky?.[3] ?? 0.004) / 0.004) * Math.exp(-alt * b.km / 8); gl.uniform3fv(u.uThick, [0.045, 0.085, 0.17].map(v => v * air)); gl.uniform1f(u.uHasGround, ground ? 1 : 0); bind(gl, this.sheet, 'uFolds', 0, this.folds); bind(gl, this.sheet, 'uRays', 1, this.rays); bind(gl, this.sheet, 'uGround', 11, ground || e.black); gl.uniform4fv(u.uArcs, Array.from({ length: 6 }, (_, i) => arcs[i] ?? [0, 0, 1, 0]).flat());
    for (const s of A.one ? [1] : [1, -1]) {
      const pole = N.map(v => v * s), k = dot(sun, pole), night = unit(sun.map((v, i) => -(v - pole[i] * k))), side = cross(pole, night), away = Math.acos(Math.max(-1, Math.min(1, dot(n, pole)))) / D; if (alt < 0.05 && away > A.oval * 1.3 + 32) continue;      // below the horizon
      const g = Math.atan2(dot(n, side), dot(n, night)), off = Math.abs(away - A.oval) * D; gl.uniform3fv(u.uPole, pole); gl.uniform3fv(u.uNight, night); gl.uniform3fv(u.uSide, side); gl.uniform4f(u.uAim, g, Math.max(0.06, Math.min(1, (off + alt + 0.02) * 1.2)), A.even ? 0 : 1, 0.3 + 0.7 * Math.min(1, alt / 0.08));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (cols + 1), arcs.length * layers);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}
