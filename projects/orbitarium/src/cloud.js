// Things made of many lights: star clusters, nebulae, and the resolved stars of galaxies.
// Lengths are in the object's own radius.
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';
import { rng, cross, unit } from './engine.js?v=86b263817c';
import { FS as SMOKE, load, paint } from './smoke.js?v=913c30258a';
import { blackbody } from './physics.js?v=6eb61a9070';

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aLook;   // color, brightness
layout(location=2) in float aSize;                                   // 0 for a star, else radius of a puff
uniform vec3 uRight, uUp, uLook, uCam; uniform vec2 uTan; uniform float uFocal, uDpr, uGain, uTurn, uNear;
uniform mat3 uFrame;
out vec3 col; flat out float soft; flat out vec2 grain;
void main() {
  vec3 p = aPos;
  if (uTurn != 0.0) { float r = length(p.xy), a = uTurn / (r + 0.12), c = cos(a), s = sin(a); p.xy = mat2(c, s, -s, c) * p.xy; }
  vec3 d = uFrame * p - uCam;
  grain = fract(aPos.xy * 7.31 + aPos.z * 3.17);
  float z = dot(d, uLook), r2 = dot(d, d);
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; col = vec3(0.0); soft = 0.0;
  if (z < 0.002) return;
  gl_Position = vec4(dot(d, uRight) / z / uTan.x, dot(d, uUp) / z / uTan.y, 0.0, 1.0);
  if (aSize > 0.0) {
    float px = aSize * uFocal / z, big = 170.0 * uDpr;
    gl_PointSize = clamp(px * 2.0, 2.0, big * 2.0);
    // Puffs right in front of the lens thin out, as fog does when it surrounds you.
    col = aLook.rgb * aLook.a * uGain * min(1.0, px * px) * smoothstep(0.02, 0.35, z / aSize * 0.2) * min(1.0, big / px);
    soft = 1.0;
  } else {
    float f = aLook.a * uGain * uNear / max(r2, 1e-6) , s = clamp(1.3 + 0.8 * pow(f, 0.3), 1.5, 13.0);
    gl_PointSize = s * 2.4 * uDpr;
    col = aLook.rgb * min(f * 0.6, 0.35 + 0.22 * log(f + 1.0));
  }
}`;
const FS = `#version 300 es
precision highp float;
in vec3 col; flat in float soft; flat in vec2 grain; out vec4 o; uniform float uDark; uniform sampler2D uHeat;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
  if (r > 1.0) discard;
  float a = soft > 0.5 ? (1.0 - r) * (1.0 - r) * exp(-r * 1.5) : exp(-r * 13.0) + 0.1 * exp(-r * 3.5);
  // Each puff is torn, not round: hot gas from the same simulation that boils the stars.
  if (soft > 0.5) { float n = texture(uHeat, gl_PointCoord * 0.19 + grain).r * 0.6 + texture(uHeat, gl_PointCoord * 0.63 + grain.yx).r * 0.4; a *= 0.12 + 2.1 * smoothstep(0.28, 0.78, n); }
  o = uDark > 0.5 ? vec4(1.0 - exp(-col * a), 1.0 - exp(-dot(col, vec3(0.333)) * a)) : vec4(col * a, 1.0);
}`;

/** A growing list of lights that ends up on the GPU. */
export class Lights {
  constructor() { this.p = []; this.c = []; this.s = []; this.n = 0; }
  add(x, y, z, c, a, size = 0) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2], a); this.s.push(size); this.n++; }
  pack() { return { p: new Float32Array(this.p), c: new Float32Array(this.c), s: new Float32Array(this.s), n: this.n }; }
}
export const onSphere = next => { const z = 2 * next() - 1, a = next() * 6.28318, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; };
export const normal = next => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next());

/** A star drawn at birth, then aged: mass from Salpeter's law, light and heat from its mass. */
export function starOf(next, age, least = 0.35) {
  const top = Math.min(60, Math.pow(10 / age, 1 / 2.5));       // Gyr: heavier stars are already gone
  let m = least * Math.pow(1 - next() * (1 - Math.pow(top / least, -1.35)), -1 / 1.35), L, T;
  if (m > top * 0.985 && age > 0.3) {                          // swelling into a red giant
    const k = next() ** 2; L = 6 * Math.pow(10, 2.5 * k); T = 5100 - 1500 * k;
    if (next() < 0.25) { L = 50; T = 6000 + 5000 * next(); }   // the horizontal branch
  } else { L = m < 0.5 ? 0.23 * m ** 2.3 : Math.pow(m, 3.6); T = Math.min(38000, 5772 * Math.pow(m, m > 1.5 ? 0.6 : 0.52)); }
  return { L, T, m };
}
const COLORS = new Map();
export function colorOf(T) {
  const k = Math.round(T / 200) * 200;
  if (!COLORS.has(k)) { const c = blackbody(k); COLORS.set(k, c.map((v, i) => Math.pow(v, 1.25))); }
  return COLORS.get(k);
}

/* ---------- clusters ---------- */
export function cluster(o, next) {
  const L = new Lights(), globular = o.type === 'gc', n = globular ? 26000 : o.count ?? 420, core = globular ? 0.07 : 0.28;
  for (let i = 0; i < n; i++) {
    // King's profile: a crowded core thinning to nothing at the tidal edge.
    let r; do r = core * Math.sqrt(Math.pow(1 - next(), globular ? -1.15 : -0.9) - 1); while (r > 1.05);
    const d = onSphere(next), s = starOf(next, o.age, globular ? 0.45 : 0.25);
    L.add(d[0] * r, d[1] * r, d[2] * r * 0.94, colorOf(s.T), Math.pow(s.L, 0.8) * (globular ? 1.5 : 3.4 * Math.min(1, 6 * o.age + 0.3)));
  }
  // Dust that the young stars happen to be passing through, combed by their light.
  if (o.veil) for (const p of clumps(next, [8, 6, 6, 5, 4], 0.36)) {
    const r = Math.hypot(...p); if (r > 0.95) continue;
    L.add(p[0] * 1.35 + p[1] * 0.4, p[1] * 0.7, p[2] * 0.8, [0.3, 0.5, 1], 0.0011 / (0.2 + r * r), 0.02 + 0.06 * next());
  }
  return { lights: L };
}

/* ---------- nebulae ---------- */
export const GAS = { oxygen: [0.16, 0.86, 0.72], hydrogen: [1, 0.24, 0.25], nitrogen: [1, 0.18, 0.1], sulfur: [0.85, 0.3, 0.12], electrons: [0.45, 0.62, 1], helium: [0.35, 0.5, 1] };
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Filaments: fast thin gas pushing slow dense gas breaks it into a cage of threads. */
export function cage(L, next, { cells, shape, tint, count, bright, size, fray }) {
  const seeds = Array.from({ length: cells }, () => onSphere(next)), near = seeds.map(() => 0.86 + 0.28 * next());
  for (let i = 0; i < count; i++) {
    let p = onSphere(next);
    const d = seeds.map((s, k) => [s[0] * p[0] + s[1] * p[1] + s[2] * p[2], k]).sort((a, b) => b[0] - a[0]);
    // Slide each parcel toward the border between its two nearest bubbles.
    const A = seeds[d[0][1]], B = seeds[d[1][1]], n = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], nl = Math.hypot(...n) || 1;
    const off = (d[0][0] - d[1][0]) / nl, slide = 1 - 0.34 * next() ** 4;
    p = unit(p.map((v, k) => v - n[k] / nl * off * slide));
    const gap = d[0][0] - d[2][0], knot = Math.exp(-gap * 26);
    const r = (near[d[0][1]] + near[d[1][1]]) / 2 - 0.2 * knot * next() + normal(next) * fray * 0.4;
    const q = shape(p, r, next);
    L.add(...q, tint(r, next, knot, ((d[0][1] * 31 + d[1][1] * 17) % 97) / 97), bright * (0.4 + 1.8 * knot + 0.5 * next()), size * (0.5 + next()));
  }
}
/** A star-forming cloud is clumps of clumps of clumps, down to the smallest scale seen. */
export function clumps(next, levels, spread) {
  let pts = [[0, 0, 0]], s = spread;
  for (const k of levels) {
    const out = [];
    for (const p of pts) for (let i = 0; i < k; i++) out.push([p[0] + normal(next) * s, p[1] + normal(next) * s, p[2] + normal(next) * s * 0.75]);
    pts = out; s *= 0.47;
  }
  return pts;
}
export function nebula(o, next) {
  const L = new Lights(), dark = new Lights();
  if (o.type === 'pn') {
    const waist = o.waist ?? 0.5, thick = o.thick ?? 0.16;
    const shape = (p, r) => { const lat = Math.abs(p[2]), k = r * (waist + (1 - waist) * lat * lat) * 0.72; return [p[0] * k, p[1] * k, p[2] * r * (o.tall ?? 0.85) * 0.72]; };
    // Nearest the hot star, helium and oxygen are stripped of electrons; farther out only hydrogen and nitrogen glow.
    cage(L, next, { cells: 70, count: 9000, bright: 0.02, size: 0.034, fray: thick, shape, tint: (r, n, k) => mix(GAS.oxygen, GAS.hydrogen, Math.min(1, Math.max(0, (r - 0.78) * 3.4))) });
    cage(L, next, { cells: 190, count: 8000, bright: 0.02, size: 0.018, fray: thick * 0.5, shape: (p, r) => shape(p, r * 1.17), tint: (r, n) => mix(GAS.hydrogen, GAS.nitrogen, n()) });
    for (let i = 0; i < 1500; i++) { const p = onSphere(next), r = 0.6 * Math.cbrt(next()); L.add(...shape(p, r), mix(GAS.helium, GAS.oxygen, r * 1.4), 0.0042, 0.16); }
    for (let i = 0; i < 1500; i++) { const p = onSphere(next), r = 1 + 0.35 * next(); L.add(...shape(p, r * 1.25), GAS.hydrogen, 0.0011, 0.13); }
    L.add(0, 0, 0, [0.6, 0.75, 1], 0.7);
  } else if (o.type === 'snr') {
    const shape = (p, r) => [p[0] * r * 0.92, p[1] * r * 0.66, p[2] * r * 0.66];
    cage(L, next, { cells: 60, count: 21000, bright: 0.03, size: 0.011, fray: 0.07, shape, tint: (r, n, k, id) => mix(mix(GAS.hydrogen, GAS.sulfur, id), GAS.oxygen, id > 0.7 ? 0.75 : 0.06) });
    cage(L, next, { cells: 110, count: 11000, bright: 0.022, size: 0.01, fray: 0.17, shape: (p, r) => shape(p, r * 0.72), tint: (r, n, k, id) => mix(GAS.nitrogen, GAS.oxygen, id * 0.8) });
    for (const p of clumps(next, [9, 6, 5, 4, 4], 0.3)) { const r = Math.hypot(...p); if (r < 0.8) L.add(p[0] * 1.1, p[1] * 0.8, p[2] * 0.8, GAS.electrons, 0.0021 * (1.2 - r), 0.03 + 0.1 * next()); }   // light of electrons in the pulsar's wind
    L.add(0, 0, 0, [0.7, 0.8, 1], 0.5);
  } else if (o.type !== 'rn') {                                // star-forming regions: the stars, and gas for their light to carve
    for (let i = 0; i < (o.count ?? 260); i++) { const d = onSphere(next), r = 0.55 * next() ** 1.7, s = starOf(next, 0.003, 0.5); L.add(d[0] * r, d[1] * r, d[2] * r, colorOf(s.T), Math.min(1.6, Math.pow(s.L, 0.5) * 0.014)); }
    return { lights: L, dark, gas: 'region' };
  } else {
    const pts = clumps(next, [8, 6, 6, 6, 5, 3], 0.42), hollow = o.hollow ?? 0.3, blue = o.type === 'rn';
    const mood = Array.from({ length: 8 * 36 }, () => 0.25 + 1.9 * next() ** 2.2), group = pts.length / mood.length;
    pts.forEach((p, i) => {
      let r = Math.hypot(...p);
      if (r < hollow) { const k = hollow * (0.85 + 0.3 * next()) / (r + 1e-3); p[0] *= k; p[1] *= k; p[2] *= k; r = hollow; }
      if (r > 1.25) return;
      const lit = 1 / (0.12 + r * r);                          // starlight thins with the square of distance
      const c = blue ? [0.35, 0.55, 1] : mix(GAS.oxygen, next() < 0.8 ? GAS.hydrogen : GAS.sulfur, Math.min(1, Math.max(0, (r - hollow * 0.85) * 3.2)));
      L.add(...p, c, 0.0115 * lit * mood[Math.floor(i / group)] * (0.4 + 1.2 * next() ** 2), 0.01 + 0.045 * next() ** 3);
    });
    for (const p of clumps(next, [7, 6, 6, 5], 0.5)) dark.add(p[0] * 1.15, p[1] * 1.15, p[2] * 1.15, [0.5, 0.75, 1], 0.04, 0.015 + 0.045 * next());
    for (let i = 0; i < (o.count ?? 260); i++) {
      const d = onSphere(next), r = hollow * 1.7 * next() ** 1.6, s = starOf(next, 0.003, 0.5);
      L.add(d[0] * r, d[1] * r, d[2] * r, colorOf(s.T), Math.min(1.6, Math.pow(s.L, 0.5) * 0.014));
    }
  }
  return { lights: L, dark };
}

let forge, tasks = 0; const waiting = new Map();
/** Build something big on another thread. */
export function make(kind, object, seed, light) {
  if (!forge) {
    forge = new Worker(new URL('./forge.js?v=dae9b0255d', import.meta.url), { type: 'module' });
    forge.onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); };
  }
  return new Promise((yes, no) => { const id = ++tasks; waiting.set(id, yes); forge.onerror = e => no(new Error(e.message)); forge.postMessage({ id, kind, object, seed, light }); });
}
export const upload = (e, set) => ({ vao: e.points([[set.p, e.gl.FLOAT, 3], [set.c, e.gl.FLOAT, 4], [set.s]]), n: set.n });

export const FLAT = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
/** Axes for something whose pole points along z: columns of a rotation. */
export function frameOf(z) { const x = unit(cross(Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], z)), y = cross(z, x); return new Float32Array([...x, ...y, ...z]); }

export class Cloud {
  static async create(e) { return Object.assign(new Cloud(), { e }, await compileAll(e.gl, { pass: [VS, FS], smoke: [FULL_VS, SMOKE] })); }
  async open({ object, at, seed, axis }) {
    const made = await make('cloud', object, seed, (window.Pace?.level ?? 0) > 0);
    this.e.scrap(this.lights?.vao); this.e.scrap(this.dark?.vao);
    this.at = at; this.frame = axis ? frameOf(axis) : FLAT; this.gain = object.gain ?? 1;
    this.lights = upload(this.e, made.lights); this.dark = made.dark ? upload(this.e, made.dark) : null; if (this.gas) this.e.gl.deleteTexture(this.gas.tex); this.gas = made.gas ? { ...made.gas, bytes: null, tex: load(this.e.gl, made.gas) } : null; this.look = object.look ?? seed % 5;
  }
  lightsPass(cam, set, { gain = 1, dark = false, turn = 0, frame = this.frame } = {}) {
    const e = this.e, gl = e.gl, u = e.use(this.pass, cam);
    gl.uniform3fv(u.uCam, cam.n.map(v => v * cam.alt)); gl.uniform1f(u.uGain, gain); gl.uniform1f(u.uNear, e.plain ? 60 : 1);   // a long lens gathers more
    gl.uniform1f(u.uTurn, turn); gl.uniform1f(u.uDark, dark ? 1 : 0);
    gl.uniformMatrix3fv(u.uFrame, false, frame); bind(gl, this.pass, 'uHeat', 3, e.gas.temperature);
    e.add(); if (dark) gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(set.vao); gl.drawArrays(gl.POINTS, 0, set.n);
  }
  draw(cam) {
    const e = this.e;
    if (this.gas) { const draw = () => paint(e, this.smoke, cam, this.gas, this.frame, this.look, this.gain); draw.of = this; const near = Math.min(1, Math.max(0, cam.alt / 1.1)); this.lightsPass(cam, this.lights, { gain: this.gain }); if (e.plain) draw(); else e.soft(cam, 0.5, draw); return { bloom: 0.8, exposure: 0.62 + 0.38 * near }; }
    this.lightsPass(cam, this.lights, { gain: this.gain });
    if (this.dark) this.lightsPass(cam, this.dark, { dark: true, gain: 1 });
    return { bloom: 1, exposure: this.dark && !e.plain ? 0.3 + 0.7 * Math.min(1, cam.alt / 2) : 1 };
  }
}
