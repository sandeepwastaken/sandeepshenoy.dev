// A galaxy, in three dimensions. The disc's pattern is not painted: stars are born in cells of
// a turning disc, their winds and explosions set off births next door, and the disc's uneven
// spin draws the chains out into arms (the model of Gerola & Seiden, 1978), helped in grand
// spirals by a density wave with that galaxy's own number of arms and winding. Light is then
// followed through stars and dust. Lengths are in the radius of the visible disc.
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';
import { rng, unit, cross } from './engine.js?v=cd27b04083';
import { blackbody } from './physics.js?v=67a626209c';
import { Cloud, Lights, frameOf, colorOf, normal, onSphere, make, upload } from './cloud.js?v=2dd4b44257';

const SIZE = 512, REACH = 1.35;

const FS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook, uCam;
uniform mat3 uFrame;
uniform vec2 uTan, uSize;
uniform vec3 uOld, uYoung, uGas;
uniform vec4 uBulge;       // core size, flattening, brightness, halo share
uniform float uDisc, uThick, uDust, uTurn, uFrameNo;
uniform sampler2D uDiscMap, uHeat;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Light of a round cloud of stars between two points on a ray, in closed form.
float through(vec3 c, vec3 d, float a, float t0, float t1) {
  float m = dot(c, d) / dot(d, d), k2 = max(dot(c, c) - m * m * dot(d, d), 0.0) + a * a, s = length(d), k = sqrt(k2);
  t0 = (t0 + m) * s; t1 = (t1 + m) * s;
  float A = t0 / (2.0 * k2 * (k2 + t0 * t0)) + atan(t0 / k) / (2.0 * k2 * k), B = t1 / (2.0 * k2 * (k2 + t1 * t1)) + atan(t1 / k) / (2.0 * k2 * k);
  return max(B - A, 0.0) * a * a * a / s;
}
vec3 bulge(vec3 c, vec3 d, float t0, float t1) {
  if (uBulge.z <= 0.0) return vec3(0.0);
  vec3 q = vec3(1.0, 1.0, 1.0 / uBulge.y);
  float i = through(c * q, d * q, uBulge.x, t0, t1) / uBulge.x + uBulge.w * through(c * q, d * q, uBulge.x * 2.8, t0, t1) / uBulge.x * 0.1;
  // Its light ends somewhere: fade by how far the ray passes from the middle.
  float m = dot(c, d) / dot(d, d), k2 = max(dot(c, c) - m * m * dot(d, d), 0.0);
  return uOld * i * uBulge.z * 0.85 * exp(-k2 * 2.6);
}
void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y);
  vec3 c = uCam * uFrame, d = rd * uFrame;      // into the galaxy's own axes
  vec3 col = vec3(0.0), clear = vec3(1.0);
  float far = 60.0 + length(c) * 2.0, cut = far;
  if (uDisc > 0.0) {
    float H = uThick * 4.5, dz = abs(d.z) < 1e-5 ? 1e-5 : d.z;
    float a = (-H - c.z) / dz, b = (H - c.z) / dz, t0 = max(min(a, b), 0.0), t1 = max(a, b);
    float A = dot(d.xy, d.xy), B = dot(c.xy, d.xy), C = dot(c.xy, c.xy) - ${(REACH * REACH).toFixed(4)}, D = B * B - A * C;
    if (D > 0.0) { D = sqrt(D); t0 = max(t0, (-B - D) / A); t1 = min(t1, (-B + D) / A); }
    if (D > 0.0 && t1 > t0) {
      cut = clamp(-c.z / dz, t0, t1);
      col += bulge(c, d, 0.0, cut);
      const int N = 34;
      float jump = hash(gl_FragCoord.xy + uFrameNo * 5.3);      // samples crowd toward the plane, where the detail is
      for (int i = 0; i < N; i++) {
        float s = (float(i) + jump) / float(N) * 2.0 - 1.0, room = s < 0.0 ? cut - t0 : t1 - cut, dt = room * 4.0 * max(abs(s), 0.03) / float(N);
        vec3 p = c + d * (cut + room * s * abs(s));
        float r = length(p.xy), turn = uTurn / (r + 0.12), cs = cos(turn), sn = sin(turn);
        float lod = log2(max(dt * length(d.xy) * 0.35, 0.0018) * ${(SIZE / (2 * REACH)).toFixed(1)});
        // Clouds lean and tower; none is a straight column.
        vec2 q = mat2(cs, -sn, sn, cs) * p.xy; q += (textureLod(uHeat, q * 0.8 + p.z * 1.7, 4.0).r - vec2(0.5, 0.46)) * p.z * 5.0 + vec2(p.z, -p.z * 0.6) * 0.5;
        vec4 m = textureLod(uDiscMap, q / ${(2 * REACH).toFixed(4)} + 0.5, clamp(lod, 0.0, 4.0));
        // Finer than the map can hold: bubbles blown in the gas by dying stars.
        float fine = clamp(lod + 0.6 + 2.2 * smoothstep(1.7, 0.7, length(c)), 0.0, 7.0);
        float f = textureLod(uHeat, q * 2.3, fine).r * 0.55 + textureLod(uHeat, q * 7.1 + 0.4, clamp(fine + 1.6, 0.0, 8.0)).r * 0.45;
        m.b *= 0.45 + 1.15 * smoothstep(0.62, 0.3, f); m.g *= 0.62 + 0.8 * smoothstep(0.3, 0.75, f); m.a *= 0.4 + 1.2 * f;
        float z = abs(p.z) / uThick, s1 = 1.0 / cosh(min(z, 20.0)), s2 = exp(-z * z * 3.5), s3 = exp(-z * z * 9.0);
        vec3 e = uOld * m.r * m.r * s1 * s1 * 2.3 + uYoung * m.g * m.g * s2 * 6.5 + uGas * m.a * m.a * s2 * 4.0;
        vec3 k = vec3(0.72, 1.0, 1.42) * m.b * m.b * s3 * uDust * 9.0;
        float n = dt / uThick;
        col += clear * e * n * uDisc * 0.5; clear *= exp(-k * n);
      }
    }
  }
  if (cut == far) col += bulge(c, d, 0.0, far); else col += clear * bulge(c, d, cut, far);
  o = vec4(col, 1.0 - dot(clear, vec3(0.333)));
}`;

/** Grow the disc. Returns RGBA bytes: old stars, young stars, dust, glowing gas. */
function grow(o, next) {
  if (o.belt) o = { ...o, scale: 0.05, star: 0.35, ring: 0.3, ragged: 0.2, dust: 3 };
  const RINGS = 96, STEPS = 90, arms = o.arms ?? 0, pitch = Math.tan((o.pitch ?? 15) * Math.PI / 180), wave = o.wave ?? 0, bar = o.bar ?? 0;
  const rings = Array.from({ length: RINGS }, (_, i) => { const n = Math.max(6, Math.round(2 * Math.PI * (i + 0.5))); return { n, age: new Float32Array(n).fill(99), now: new Uint8Array(n), a: 0 }; });
  for (const r of rings) for (let k = 0; k < r.n; k++) if (next() < 0.012) r.age[k] = 0;
  const gasOf = x => o.ring ? Math.exp(-(((x - o.ring) / 0.13) ** 2)) : Math.exp(-((Math.max(0, x - 0.72) / 0.2) ** 2)) * Math.min(1, x / (o.hole ?? 0.12));
  const spiral = (x, a) => arms ? Math.max(0, Math.cos(arms * (a - Math.log(Math.max(x, 0.04) / 0.2) / pitch))) ** 3 : 0;
  for (let t = 0; t < STEPS; t++) {
    rings.forEach((r, i) => { r.a += 0.9 / (i + 7); r.now.fill(0); });
    rings.forEach((r, i) => {
      const x = (i + 0.5) / RINGS, p = (o.catch ?? 0.235) * gasOf(x);
      for (let k = 0; k < r.n; k++) {
        const a = (k + 0.5) / r.n * 6.28318 + r.a;
        if (r.age[k] === 0) for (const [j, near] of [[i, 1], [i - 1, 0], [i + 1, 0]]) {
          const q = rings[j]; if (!q) continue;
          const c = Math.floor(((a - q.a) / 6.28318 % 1 + 1) % 1 * q.n);
          for (const m of near ? [c - 1, c + 1] : [c, c + 1]) { const w = (m + q.n) % q.n; if (q.age[w] > 9 && next() < p) q.now[w] = 1; }
        }
        // The density wave squeezes gas as it passes, and stars form there first.
        const s = wave * spiral(x, a - t * 0.004);
        if (r.age[k] > 7 && next() < (0.0016 + 0.12 * s) * gasOf(x)) r.now[k] = 1;
      }
    });
    for (const r of rings) for (let k = 0; k < r.n; k++) r.age[k] = r.now[k] ? 0 : r.age[k] + 1;
  }
  const out = new Uint8Array(SIZE * SIZE * 4), born = new Float32Array(SIZE * SIZE), lane = new Float32Array(SIZE * SIZE), warp = o.ragged ?? 0;
  const read = (x, a, f) => {                       // smooth between cells
    const g = Math.max(0, Math.min(RINGS - 1.001, x * RINGS - 0.5)), i = Math.floor(g), w = g - i;
    const one = r => { const h = (((a - r.a) / 6.28318 % 1 + 1) % 1) * r.n - 0.5, k = Math.floor(h), t = h - k; return f(r.age[(k + r.n) % r.n]) * (1 - t) + f(r.age[(k + 1) % r.n]) * t; };
    return one(rings[i]) * (1 - w) + one(rings[i + 1]) * w;
  };
  // Real edges are never drawn with a compass.
  const rough = Float32Array.from({ length: 64 * 64 * 2 }, next), coarse = (u, v, c) => { const x = (u + 2) * 12, y = (v + 2) * 12, i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j, g = (a, b) => rough[((b & 63) * 64 + (a & 63)) * 2 + c]; return (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t; };
  const lumps = Array.from({ length: 7 }, () => [next() - 0.5, next() - 0.5, 0.15 + 0.3 * next()]);
  const S = o.star ?? 1, scale = o.scale ?? 0.2;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let u = ((x + 0.5) / SIZE - 0.5) * 2 * REACH, v = ((y + 0.5) / SIZE - 0.5) * 2 * REACH;
    { const k = 0.05; u += k * (coarse(u, v, 0) - 0.5); v += k * (coarse(u, v, 1) - 0.5); }
    if (warp) for (const [lx, ly, s] of lumps) { const dx = u - lx * 1.4, dy = v - ly * 1.4, k = warp * Math.exp(-(dx * dx + dy * dy) / s / s); u += k * ly; v -= k * lx; }
    const r = Math.hypot(u, v), a = Math.atan2(v, u), g = gasOf(Math.min(r, 1.2)) * Math.max(0, Math.min(1, (1.25 - r) * 4));
    const arm = arms ? 1 - wave + wave * (0.1 + 1.7 * Math.sqrt(spiral(r, a - STEPS * 0.004))) : 1;
    const young = arm * (r < 1 ? read(r, a, t => Math.exp(-t / 7)) : 0), hot = r < 1 ? read(r, a, t => t < 1.5 ? 1 : 0) * arm : 0;
    const inner = spiral(r, a + 0.32 / (arms || 1) - STEPS * 0.004), sp = spiral(r, a - STEPS * 0.004);
    let old = Math.exp(-r / scale) * (o.ring ? 0.25 : 1) * (1 + 0.75 * wave * sp) + (o.ring ? 0.16 * g : 0);
    let dust = g * (0.14 + 0.8 * (r < 1 ? read(r, a, t => t > 4 && t < 16 ? 1 : 0.12) : 0) + 1.9 * wave * inner);
    if (bar) { const bx = u / bar, by = v / (bar * 0.3), m = Math.exp(-((bx * bx) ** 1.5 + by * by)); old += 0.55 * m; dust += 0.8 * Math.exp(-(((Math.abs(v) - 0.05 * Math.sign(u * v || 1)) / 0.02) ** 2)) * m * (Math.abs(u) > 0.04 ? 1 : 0); }
    if (r > 0.7) { const t = Math.max(0, 1 - (r - 0.7) / 0.6); old *= t * t; }
    const i = (y * SIZE + x) * 4, put = (k, w) => { out[i + k] = Math.min(255, 255 * Math.sqrt(Math.max(0, w))); };   // square roots keep faint light smooth
    const j = y * SIZE + x; put(0, old * 0.95); born[j] = young * S * (0.35 + 0.65 * g) * Math.exp(-r * 0.9); lane[j] = Math.max(0, dust - 0.1) * Math.exp(-r * 1.2); put(3, hot * S * g * 0.5 * Math.exp(-r * 0.6));
  }
  // Stars drift out of their nurseries, so each clump sits in a wider glow of its older children.
  const wide = blur(blur(born, 9), 9), mid = blur(born, 3), smoke = blur(blur(lane, 2), 2), haze = blur(blur(lane, 12), 12);
  for (let j = 0; j < born.length; j++) {
    out[j * 4 + 1] = Math.min(255, 255 * Math.sqrt(born[j] * 0.34 + mid[j] * 0.42 + wide[j] * 0.4));
    out[j * 4 + 2] = Math.min(255, 255 * Math.sqrt(Math.max(0, smoke[j] * 2.3 - haze[j] * 1.1) * 0.9));
  }
  return out;
}
function blur(a, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length), n = 2 * r + 1, at = v => Math.max(0, Math.min(SIZE - 1, v));
  for (let y = 0; y < SIZE; y++) { let s = 0; for (let k = -r; k <= r; k++) s += a[y * SIZE + at(k)]; for (let x = 0; x < SIZE; x++) { t[y * SIZE + x] = s / n; s += a[y * SIZE + at(x + r + 1)] - a[y * SIZE + at(x - r)]; } }
  for (let x = 0; x < SIZE; x++) { let s = 0; for (let k = -r; k <= r; k++) s += t[at(k) * SIZE + x]; for (let y = 0; y < SIZE; y++) { o[y * SIZE + x] = s / n; s += t[at(y + r + 1) * SIZE + x] - t[at(y - r) * SIZE + x]; } }
  return o;
}

/** Runs on a worker: the disc's map and its brightest stars. */
export function forgeGalaxy(o, next, light) {
  const flatDisc = !/^(e|sd)$/.test(o.type) || !!o.belt, bytes = flatDisc ? grow(o, next) : null;
  // Stars bright enough to be told apart, born where the map says stars are.
  const L = new Lights(), n = light ? 9000 : 22000, flat = o.flat ?? 0.7;
  for (let i = 0; i < n; i++) {
    if (flatDisc && i % 5) {
      let x, y, k, tries = 0; const want = i % 2 ? 1 : 0;
      do { x = Math.floor(next() * SIZE); y = Math.floor(next() * SIZE); k = bytes[(y * SIZE + x) * 4 + want] / 255; } while (next() > k * k && ++tries < 400);
      const s = want ? { T: 9000 + 16000 * next(), L: 1 + 5 * next() ** 5 } : { T: 3600 + 1500 * next(), L: 1 + next() ** 3 };
      L.add(((x + next()) / SIZE - 0.5) * 2 * REACH, ((y + next()) / SIZE - 0.5) * 2 * REACH, normal(next) * (want ? 0.4 : 0.9) * (o.thick ?? 0.022), colorOf(s.T), 2.2e-3 * s.L * (0.3 + next()));
    } else {
      const core = flatDisc ? (o.bulge ?? 0.1) : o.core ?? 0.08; let r; do r = core * 1.6 * Math.sqrt(Math.pow(1 - next(), -0.9) - 1); while (r > 1.3);
      const d = onSphere(next); L.add(d[0] * r, d[1] * r, d[2] * r * flat, colorOf(3700 + 1300 * next()), 1.6e-3 * (0.3 + next()));
    }
  }
  // Clouds of globular clusters ride around big galaxies.
  for (let i = 0; i < (o.swarm ?? 90); i++) { const r = 0.15 + 1.1 * next() ** 2, d = onSphere(next); L.add(d[0] * r, d[1] * r, d[2] * r, colorOf(4700), 5e-3); }
  if (o.jet) for (let i = 0; i < 1500; i++) {      // electrons at nearly the speed of light
    const t = next(), knot = 0.55 + 0.45 * Math.cos(Math.floor(t * 9) * 2.4), w = 0.004 + 0.022 * t;
    L.add(normal(next) * w, normal(next) * w, 0.03 + t * 0.62, [0.42, 0.6, 1], 0.012 * knot * (1.1 - t), 0.012 + 0.02 * t);
  }
  if (o.wind) for (let i = 0; i < 4200; i++) {     // gas thrown out by a burst of supernovae
    const s = next() < 0.5 ? -1 : 1, t = next() ** 1.4, a = Math.floor(next() * 26) / 26 * 6.283 + normal(next) * 0.05, w = 0.1 + t * 0.4;
    L.add(Math.cos(a) * w * (0.7 + 0.4 * next()), Math.sin(a) * w * (0.7 + 0.4 * next()), s * (0.05 + t * 0.75), [1, 0.2, 0.16], 0.006 * (1.15 - t), 0.02 + 0.035 * t);
  }
  return { flat: flatDisc, bytes, lights: L.pack() };
}

export class Galaxy {
  static async create(e) { const g = Object.assign(new Galaxy(), { e }, await compileAll(e.gl, { pass: [FULL_VS, FS] })); g.cloud = await Cloud.create(e); return g; }
  /** object: shape. axis: the way its pole points. z: how much its light is stretched on arrival. */
  async open({ object: o, seed, axis, z = 0 }) {
    const e = this.e, made = await make('galaxy', o, seed, (window.Pace?.level ?? 0) > 0);
    e.scrap(this.lights?.vao); if (this.map && this.map !== e.black) e.gl.deleteTexture(this.map);
    this.o = o; this.z = z; this.frame = frameOf(axis); this.born = e.time; this.flat = made.flat;
    this.map = made.flat ? e.picture(SIZE, SIZE, made.bytes) : e.black;
    this.lights = upload(e, made.lights);
  }
  draw(cam) {
    const e = this.e, gl = e.gl, o = this.o;
    // On arrival nothing is stretched any more; the share of the journey left carries the redshift.
    const s = 1 + this.z * (cam.left ?? 0), tone = (T, p) => blackbody(T / s).map(v => Math.pow(v, p) / s);
    const turn = (e.time - this.born) * 0.0016, paint = () => {
    const u = e.use(this.pass, cam);
    gl.uniform3fv(u.uCam, cam.n.map(v => v * cam.alt)); gl.uniformMatrix3fv(u.uFrame, false, this.frame);
    gl.uniform3fv(u.uOld, tone(4400, 1.55)); gl.uniform3fv(u.uYoung, tone(19000, 1.35)); gl.uniform3fv(u.uGas, [1 / s, 0.22, 0.3].map((v, i) => i ? v / s : v * Math.max(0, 1 - (s - 1) * 4)));
    gl.uniform4f(u.uBulge, this.flat ? o.bulge ?? 0.1 : o.core ?? 0.08, o.flat ?? 0.7, o.glow ?? 1, o.halo ?? (this.flat ? 0.25 : 1));
    gl.uniform1f(u.uDisc, this.flat ? 1 : 0); gl.uniform1f(u.uThick, o.thick ?? 0.022); gl.uniform1f(u.uDust, o.dust ?? 1); gl.uniform1f(u.uTurn, turn); gl.uniform1f(u.uFrameNo, e.frame % 64);
    bind(gl, this.pass, 'uDiscMap', 0, this.map); bind(gl, this.pass, 'uHeat', 3, e.gas.temperature);
    e.full(); }; paint.of = this;
    if (e.plain) paint(); else e.soft(cam, 0.5, paint);
    // The eye closes down as the disc fills the view; inside it, the stars are what is left to see.
    const eye = e.plain ? 1 : 0.02 + 0.98 * Math.min(1, Math.max(0, (cam.alt - 0.03) / 2.6)) ** 1.6;
    this.cloud.lightsPass(cam, this.lights, { frame: this.frame, turn: this.flat ? turn : 0, gain: e.plain ? 0.35 : 0.9 * Math.min(12, eye ** -0.85) });
    return { bloom: 0.6, exposure: eye };
  }
}
/** The pole of a disc seen with this axis ratio and position angle, given the way to it and north there. */
export function poleOf(toward, ratio, angle, thin = 0.18) {
  const north = unit([-toward[2] * toward[0], -toward[2] * toward[1], 1 - toward[2] ** 2]), east = cross(north, toward).map(v => v);
  const ci = Math.sqrt(Math.max(0, (ratio * ratio - thin * thin) / (1 - thin * thin))), si = Math.sqrt(1 - ci * ci), a = angle * Math.PI / 180;
  const minor = north.map((v, i) => -v * Math.sin(a) + east[i] * Math.cos(a));
  return unit(toward.map((v, i) => -v * ci + minor[i] * si));
}
