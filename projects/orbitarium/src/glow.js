// Light and vapor that stand above a world: Earth's auroras, and what Enceladus and Io throw into space.
import { rng, cross, unit } from './engine.js?v=8dbc65ad37';
import { compileAll } from './gpu.js?v=4347bdabb9';

const D = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Uneven folds: places picked at random and joined smoothly, coarse ones carrying finer ones. */
function folds(next, n) { const out = new Float32Array(n + 1); for (const [k, much] of [[9, 1], [31, 0.5], [83, 0.26], [211, 0.12]]) { const v = Array.from({ length: k }, () => next() * 2 - 1); for (let i = 0; i <= n; i++) { const f = i / n * k, a = Math.floor(f), g = f - a, h = g * g * (3 - 2 * g); out[i] += much * (v[a % k] * (1 - h) + v[(a + 1) % k] * h); } } return out; }

const CURTAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aAt; layout(location=1) in vec4 aRay;      // way round from midnight, off the oval, height, which sort; brightness, its other brightness, pace, along
uniform vec3 uFrom, uPole, uNight, uSide, uSun, uRight, uUp, uLook; uniform vec2 uTan; uniform float uTime; out vec3 vD; out vec2 vH; out float vB;
void main() {
  float g = aAt.x, away = radians(18.6 + 4.4 * cos(g) + aAt.y); vec3 out_ = uNight * cos(g) + uSide * sin(g), p = uPole * cos(away) + out_ * sin(away);
  float k = fract(uTime * 0.03 + aRay.z * 7.0), w = abs(k * 2.0 - 1.0), h = aAt.w > 0.5 ? 0.0175 : mix(0.0155, 0.03 + 0.03 * mix(aRay.x, aRay.y, w), aAt.z);
  vB = mix(aRay.x, aRay.y, w * w * (3.0 - 2.0 * w)) * smoothstep(0.02, -0.2, dot(p, uSun)) * (0.35 + 0.65 * smoothstep(-0.9, 0.7, cos(g))); vH = vec2(aAt.z, aAt.w); vD = p * (1.0 + h) + uFrom; float z = dot(vD, uLook);
  gl_Position = vec4(dot(vD, uRight) / uTan.x, dot(vD, uUp) / uTan.y, 0.0, z);
}`, CURTAIN_FS = `#version 300 es
precision highp float; in vec3 vD; in vec2 vH; in float vB; uniform vec3 uFrom; uniform float uShow; out vec4 o;
void main() {
  float l = length(vD), b = dot(uFrom, vD) / l, m = dot(uFrom, uFrom) - b * b; if (b > 0.0 && m < 1.0 && l > b) discard;
  vec3 c; if (vH.y > 0.5) { float q = vH.x * 2.0 - 1.0; c = vec3(0.12, 0.8, 0.38) * exp(-q * q * 5.0) * 0.042; }
  else { float h = vH.x; c = (vec3(0.16, 1.0, 0.42) * smoothstep(0.0, 0.12, h) * exp(-h * 4.2) * (1.0 - h) + vec3(0.95, 0.12, 0.2) * 0.2 * smoothstep(0.1, 0.45, h) * (1.0 - h) + vec3(0.6, 0.2, 0.9) * 0.3 * exp(-h * 22.0) * smoothstep(0.0, 0.03, h)) * 0.62; }
  o = vec4(c * vB * uShow, 0.0);
}`, SPRAY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aFrom; layout(location=1) in vec4 aGo;      // where it leaves, when; which way and how fast
uniform vec3 uFrom, uSun, uRight, uUp, uLook, uTone, uX, uY, uZ; uniform vec2 uTan; uniform float uTime, uPull, uSpan, uShow, uFocal, uWide; out vec4 col;
void main() {
  float t = fract(uTime / uSpan + aFrom.w) * uSpan; vec3 p = aFrom.xyz + aGo.xyz * t - normalize(aFrom.xyz) * 0.5 * uPull * t * t, q = uX * p.x + uY * p.y + uZ * p.z, d = q + uFrom; float z = dot(d, uLook), l = length(d), r = length(p); col = vec4(0.0); gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; if (z <= 0.0 || r < 1.0) return;
  float b = dot(uFrom, d) / l, m = dot(uFrom, uFrom) - b * b; if (b > 0.0 && m < 0.998 && l > b) return;
  gl_Position = vec4(dot(d, uRight) / z / uTan.x, dot(d, uUp) / z / uTan.y, 0.0, 1.0); float s = (0.006 + (r - 1.0) * uWide) / l * uFocal; gl_PointSize = clamp(s * 2.0, 2.0, 220.0);
  float al = dot(q, uSun), dark = al < 0.0 ? smoothstep(0.97, 1.02, length(q - uSun * al)) : 1.0, toward = max(dot(d / l, uSun), 0.0), life = t / uSpan; col = vec4(uTone * uShow * dark * aGo.w * (0.3 + 5.0 * pow(toward, 5.0)) * smoothstep(0.0, 0.03, life) * (1.0 - life) * min(1.0, 60.0 / max(s, 1.0)), 1.0);
}`, SPRAY_FS = `#version 300 es
precision highp float; in vec4 col; out vec4 o; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float k = 1.0 - r; o = vec4(col.rgb * k * k, 0.0); }`;

/** Sources: latitude, longitude west, height it reaches (km), how much of it all. */
const SPRAYS = {
  Io: { tone: [0.62, 0.74, 1], pull: 1.796e-3, size: 0.24, from: [[-18.7, 255.3, 300, 1], [61, 119, 360, 1], [18, 303, 180, 0.6], [-2, 153, 90, 0.5], [-28, 210, 110, 0.4], [-16, 77, 70, 0.3]] },
  Enceladus: { tone: [0.86, 0.94, 1], pull: 1.13e-4, size: 0.13, stripes: 4 },
};
export class Glow {
  constructor(e) { this.e = e; this.sets = new Map(); compileAll(e.gl, { curtain: [CURTAIN_VS, CURTAIN_FS], spray: [SPRAY_VS, SPRAY_FS] }).then(p => Object.assign(this, p)).catch(err => console.warn('auroras', err)); }
  buffer(data) { const gl = this.e.gl, vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(this.e.none); return { vao, n: data.length / 8 }; }
  hang() {
    const next = rng(77), out = [], N = 1500; let arc = 0;
    for (const [off, long, part, sort] of [[0, 1, 1, 0], [1.5, 0.62, 0.8, 0], [-1.6, 0.5, 0.55, 0], [2.9, 0.3, 0.6, 0], [0.4, 1, 0.8, 1]]) {
      const f = folds(next, N), a = folds(next, N), b = folds(next, N), gaps = folds(next, N), start = (next() - 0.5) * 1.6 - Math.PI * long, raw = Array.from({ length: N }, () => next()), pace = folds(next, N), ray = Array.from({ length: N + 1 }, (_, i) => { let s = 0, w = 0; for (let k = -7; k <= 7; k++) { const g = Math.exp(-k * k / 14); s += g * raw[(i + k + N) % N]; w += g; } return Math.max(0, Math.min(1, 0.5 + (s / w - 0.5) * 2.2)); }); arc++;      // rays stand in soft bundles, never as single lines
      const col = i => { const end = Math.min(1, Math.min(i, N - i) / N * (long < 1 ? 9 : 1e9)), k = part * end * Math.max(0, 0.5 + 0.7 * gaps[i]) * (sort ? 1 : 0.35 + 0.8 * ray[i] ** 2); return { g: start + i / N * 6.2831853 * long, y: off + f[i % N] * 1.1, r: [k * Math.max(0.05, 0.6 + 0.6 * a[i]), k * Math.max(0.05, 0.6 + 0.6 * b[i]), arc * 0.37 + pace[i % N] * 0.22, i / N] }; };
      for (let i = 0; i < N; i++) { const p = col(i), q = col(i + 1), put = (c, h) => out.push(c.g, sort ? c.y + (h - 0.5) * 4.5 : c.y, h, sort, ...c.r); put(p, 0); put(q, 0); put(q, 1); put(p, 0); put(q, 1); put(p, 1); }
    }
    return this.buffer(out);
  }
  /** from: the middle of the Earth as the camera sees it, in Earth radii. */
  aurora(b, from, sun, cam, show) {
    if (!this.curtain || show < 0.01) return; this.veil ??= this.hang(); const e = this.e, gl = e.gl, u = e.use(this.curtain, cam), F = b.frame, la = 80.8 * D, lo = -72.8 * D, m = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], N = [0, 1, 2].map(i => F[i] * m[0] + F[i + 3] * m[1] + F[i + 6] * m[2]);
    e.add(); gl.bindVertexArray(this.veil.vao); gl.uniform3fv(u.uFrom, from); gl.uniform3fv(u.uSun, sun); gl.uniform1f(u.uTime, e.time); gl.uniform1f(u.uShow, show);
    for (const s of [1, -1]) { const pole = N.map(v => v * s), night = unit(sun.map((v, i) => -(v - pole[i] * dot(sun, pole)))); gl.uniform3fv(u.uPole, pole); gl.uniform3fv(u.uNight, night); gl.uniform3fv(u.uSide, cross(pole, night)); gl.drawArrays(gl.TRIANGLES, 0, this.veil.n); }
    gl.bindVertexArray(e.none); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  sow(b, S) {
    const next = rng(b.name.length * 91), out = [], bell = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next()), R = b.km, all = S.from?.reduce((s, f) => s + f[3], 0), n = 14000;
    if (S.stripes) { for (let i = 0; i < n; i++) { const k = Math.floor(next() * 4), along = (next() - 0.5) * 130 / R, jet = Math.floor((along + 1) * 38), off = ((k - 1.5) * 35 + 5 * Math.cos(jet * 12.9)) / R, p = unit([along, off, -1]), strong = (Math.abs(jet * 0.618 + k * 0.27) % 1) ** 2, v = (0.13 + 0.32 * next() ** 1.6) / R, side = unit([Math.cos(jet * 7.7) * 0.25 + bell() * 0.07, Math.cos(jet * 3.1 + k) * 0.25 + bell() * 0.07, -1]); out.push(...p, next(), ...side.map(x => x * v), 0.011 * (0.12 + 1.9 * strong)); } S.span = 2600; }
    else { for (let i = 0; i < n; i++) { let r = next() * all, f = S.from[0]; for (const x of S.from) { if ((r -= x[3]) < 0) { f = x; break; } } const la = f[0] * D, lo = -f[1] * D, p = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], s = unit(cross(p, [0, 0, 1])), t = cross(p, s), v = Math.sqrt(2 * S.pull * f[2]) * (0.9 + 0.1 * next()), lean = Math.sqrt(next()) * 0.72, g = next() * 6.28318, d = [0, 1, 2].map(k => (p[k] * Math.cos(lean) + (s[k] * Math.cos(g) + t[k] * Math.sin(g)) * Math.sin(lean)) * v / R); out.push(...p, next(), ...d, 0.014); } S.span = 2 * Math.sqrt(2 * 330 / S.pull); }
    return this.buffer(out);
  }
  /** A geyser or volcano, seen sixty times faster than it is. */
  erupt(b, from, sun, cam, show) {
    const S = SPRAYS[b.name]; if (!S || !this.spray || show < 0.01) return; let s = this.sets.get(b.name); if (!s) this.sets.set(b.name, s = this.sow(b, S)); const e = this.e, gl = e.gl, u = e.use(this.spray, cam), F = b.frame;
    gl.uniform3fv(u.uFrom, from); gl.uniform3fv(u.uSun, sun); gl.uniform3fv(u.uTone, S.tone); gl.uniform3fv(u.uX, F.slice(0, 3)); gl.uniform3fv(u.uY, F.slice(3, 6)); gl.uniform3fv(u.uZ, F.slice(6, 9)); gl.uniform1f(u.uTime, e.time * 60 % (S.span * 64)); gl.uniform1f(u.uPull, S.pull / b.km); gl.uniform1f(u.uSpan, S.span); gl.uniform1f(u.uWide, S.size); gl.uniform1f(u.uShow, show); e.add(); gl.bindVertexArray(s.vao); gl.drawArrays(gl.POINTS, 0, s.n); gl.bindVertexArray(e.none); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}
