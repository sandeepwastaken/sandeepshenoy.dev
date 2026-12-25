// Vapor that stands above a world: what Enceladus and Io throw into space.
import { rng, cross, unit } from './engine.js?v=6b659f4db9';
import { compileAll } from './gpu.js?v=4347bdabb9';

const D = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const SPRAY_VS = `#version 300 es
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
  constructor(e) { this.e = e; this.sets = new Map(); compileAll(e.gl, { spray: [SPRAY_VS, SPRAY_FS] }).then(p => Object.assign(this, p)).catch(err => console.warn('geysers', err)); }
  buffer(data) { const gl = this.e.gl, vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(this.e.none); return { vao, n: data.length / 8 }; }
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
