// A cluster of galaxies heavy enough to bend the light of everything behind it. Matter spread
// the way it is in such clusters (denser inward, flat rotation) bends light by the same angle
// wherever it passes: 4π(σ/c)². For every pixel that angle is undone, galaxy by galaxy, and
// what lies behind is drawn where its light really came from. So the arcs, the rings and the
// repeated images all follow from the masses. Lengths are in the cluster's radius.
import { compileAll, FULL_VS } from './gpu.js?v=4347bdabb9';
import { rng, cross } from './engine.js?v=86b263817c';
import { blackbody } from './physics.js?v=6eb61a9070';
import { normal } from './cloud.js?v=7f94d7301a';

const MOST = 40;
const FS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook, uN;
uniform vec2 uTan, uSize;
uniform vec4 uMember[${MOST}];        // place in view (cluster radii), Einstein radius, size
uniform vec4 uShape[${MOST}];         // stretch axis, warmth, brightness
uniform int uCount; uniform float uDist, uBend, uDepth, uSeed, uFocal, uQuasar;
uniform vec3 uOld;
out vec4 o;
vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// The young universe behind: small, ragged, blue, and redder the farther away.
vec3 behind(vec2 q, float cell, float layer, float px) {
  vec3 c = vec3(0.0); vec2 g = floor(q / cell);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 k = g + vec2(x, y); vec3 a = h3(vec3(k, layer + uSeed)), b = h3(vec3(k, layer + uSeed + 7.3));
    if (a.z < 0.3) continue;
    vec2 d = q - (k + a.xy) * cell; float t = b.x * 3.1416, s = cell * (0.07 + 0.17 * b.y * b.y);
    d = vec2(cos(t) * d.x + sin(t) * d.y, (-sin(t) * d.x + cos(t) * d.y) / mix(0.35, 1.0, b.z)) / s;
    float r = length(d), arm = 0.75 + 0.45 * cos(2.0 * atan(d.y, d.x) - 5.0 * log(r + 0.15) + a.x * 6.0) * smoothstep(0.2, 0.7, r);
    float fade = min(1.0, s / px * 0.7);
    vec3 young = mix(vec3(0.42, 0.62, 1.0), vec3(1.0, 0.5, 0.28), smoothstep(0.45, 1.0, a.z));
    c += fade * (young * exp(-r * 1.9) * arm * 1.1 + vec3(1.0, 0.8, 0.6) * exp(-r * r * 9.0) * 0.8) * (0.35 + b.z);
  }
  return c;
}
void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec2 q = v * uTan * uDist, moved = q; float px = uDist / uFocal;      // where this pixel cuts the cluster
  vec3 col = vec3(0.0);
  for (int i = 0; i < uCount; i++) {
    vec4 m = uMember[i], s = uShape[i]; vec2 d = q - m.xy;
    float e = 1.0 - length(s.xy); vec2 a = normalize(s.xy + 1e-5), w = vec2(dot(d, a), dot(d, vec2(-a.y, a.x)));
    // A slightly softened, slightly squashed isothermal mass.
    vec2 f = vec2(w.x * mix(1.0, e, 0.4), w.y); float l = sqrt(dot(f, f) + m.w * m.w * 0.02);
    moved -= m.z * uBend * (a * f.x + vec2(-a.y, a.x) * w.y) / l;
    float r = length(vec2(w.x * e, w.y)) / m.w;
    col += uOld * mix(vec3(0.75, 0.9, 1.25), vec3(1.0), s.z) * s.w * (1.6 * exp(-3.2 * pow(r, 0.42)) * 3.0 + 0.045 * exp(-r * 0.9)) * step(0.001, m.w);
  }
  vec3 far = vec3(0.0);
  far += behind(moved, 0.23, 1.0, px) * 0.8;
  far += behind(mix(q, moved, 1.18) + 3.7, 0.15, 2.0, px) * 0.65;       // farther still, bent more
  far += behind(mix(q, moved, 1.3) + 9.1, 0.09, 3.0, px) * 0.4;
  if (uQuasar > 0.0) { float r = length(moved - vec2(0.035, 0.02) * uQuasar) / (0.02 * uQuasar); far = far * 0.3 + vec3(0.75, 0.85, 1.2) * exp(-r * r) * 7.0; }
  // Past the cluster's reach the crowd behind it thins into the sky.
  far *= 1.0 - smoothstep(0.95, 1.9, length(q));
  o = vec4(col + far * 0.8, 0.0);
}`;

export class Lens {
  static async create(e) { return Object.assign(new Lens(), { e }, await compileAll(e.gl, { pass: [FULL_VS, FS] })); }
  /** object: { einstein: share of the radius at which the main mass makes a ring, seen from Earth }. from: starting distance. */
  open({ object: o, seed, from, z = 0 }) {
    const next = rng(seed * 9176 + 5);
    this.o = o; this.from = from; this.z = z; this.seed = seed % 97;
    this.axes = null; this.members = [{ p: [0, 0, 0], e: o.einstein, s: o.main ?? 0.11, stretch: 0.3, warm: 1, b: 1 }];
    if (o.second) this.members.push({ p: [o.second, o.second * 0.35, 0.2], e: o.einstein * 0.6, s: 0.09, stretch: 0.35, warm: 1, b: 0.9 });
    while (this.members.length < (o.count ?? 34)) {
      const r = 0.12 + 0.8 * next() ** 1.2, a = next() * 6.283, L = 0.12 + 0.9 * next() ** 3;
      this.members.push({ p: [r * Math.cos(a), r * Math.sin(a) * 0.75, normal(next) * 0.35], e: o.einstein * 0.13 * Math.sqrt(L), s: 0.016 + 0.05 * L, stretch: 0.6 * next(), turn: next() * 6.283, warm: next() < 0.8 ? 1 : 0, b: 0.45 + 0.5 * L });
    }
  }
  draw(cam) {
    const e = this.e, gl = e.gl, u = e.use(this.pass, cam), where = [], shape = [];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // The cluster faces Earth the way it is seen from here, and turns with the camera.
    this.axes ??= [cam.right, cam.up, cam.n];
    for (const m of this.members) {
      const w = [0, 1, 2].map(i => this.axes[0][i] * m.p[0] + this.axes[1][i] * m.p[1] + this.axes[2][i] * m.p[2]);
      const k = cam.alt / Math.max(0.05, cam.alt - dot(w, cam.n)), t = m.turn ?? 0.4;
      where.push(dot(w, cam.right) * k, dot(w, cam.up) * k, k > 12 ? 0 : m.e * k, k > 12 ? 0 : m.s * k);
      shape.push(Math.cos(t) * m.stretch, Math.sin(t) * m.stretch, m.warm, m.b);
    }
    const s = 1 + this.z * (cam.left ?? 0);
    gl.uniform4fv(u.uMember, where); gl.uniform4fv(u.uShape, shape); gl.uniform1i(u.uCount, this.members.length);
    gl.uniform1f(u.uDist, cam.alt); gl.uniform1f(u.uSeed, this.seed); gl.uniform1f(u.uQuasar, this.o.quasar ?? 0);
    // The bending angle stays the same as the cluster grows nearer, so the arcs shrink toward its heart.
    gl.uniform1f(u.uBend, cam.stretch ?? 1);
    gl.uniform3fv(u.uOld, blackbody(4500 / s).map(v => Math.pow(v, 1.3)));
    e.full();
    return { bloom: 0.8 };
  }
}
