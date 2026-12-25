// A galaxy, in three dimensions. The disc's pattern is not painted: stars are born in cells of
// a turning disc, their winds and explosions set off births next door, and the disc's uneven
// spin draws the chains out into arms (the model of Gerola & Seiden, 1978), helped in grand
// spirals by a density wave with that galaxy's own number of arms and winding. Light is then
// followed through stars and dust. Lengths are in the radius of the visible disc.
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';
import { rng, unit, cross } from './engine.js?v=86b263817c';
import { blackbody } from './physics.js?v=6eb61a9070';
import { Cloud, Lights, frameOf, colorOf, normal, onSphere, make, upload } from './cloud.js?v=7f94d7301a';

const SIZE = 512, REACH = 1.35;

export const FS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook, uCam;
uniform mat3 uFrame;
uniform vec2 uTan, uSize;
uniform vec3 uOld, uYoung, uGas;
uniform vec4 uBulge;       // core size, flattening, brightness, halo share
uniform float uDisc, uThick, uDust, uTurn, uFrameNo;
uniform vec2 uWarp;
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
        p.z -= dot(p.xy, uWarp) * smoothstep(0.5, 1.3, length(p.xy)) * 1.4;      // few discs are flat all the way out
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
  // No two arms of a galaxy match. Each winds at its own rate, kinks, fades, comes back, and throws off spurs and branches.
  const wild = arms ? o.chaos ?? 0.4 + 0.9 * next() ** 1.4 : 0, TR = 160, TA = 720, table = new Float32Array(TR * TA), lines = [], drift = (n, d) => { const k = Array.from({ length: n + 2 }, () => normal(next) * d); return x => { const g = Math.min(n, Math.max(0, x * n)), i = Math.floor(g), f = g - i, t = f * f * (3 - 2 * f); return k[i] * (1 - t) + k[i + 1] * t; }; };
  if (arms) {
    const most = arms > 3 ? arms - (next() < wild * 0.7 ? 1 : 0) : arms;
    for (let k = 0; k < most; k++) lines.push({ a0: k / most * 6.28318 + normal(next) * 0.17 * wild * 2 / Math.max(1.4, arms / 2), p: 1 / (pitch * (1 + normal(next) * 0.13 * wild)), bend: drift(6, 0.21 * wild), force: drift(9, 0.62 * wild), on: 1 - (k ? 0.38 * wild * next() : 0), from: 0, to: 1.05 + 0.2 * next() - (k ? 0.5 * wild * next() ** 2 : 0), wide: 1 + normal(next) * 0.18 * wild });
    for (let n = Math.round((0.6 + 2.6 * next()) * wild * Math.min(1.4, arms / 2)); n > 0; n--) { const m = lines[Math.floor(next() * most)], at = 0.22 + 0.5 * next(), p = m.p * (0.3 + 0.45 * next()) * (next() < 0.12 ? -0.6 : 1); lines.push({ a0: m.a0 + Math.log(at / 0.2) * (m.p - p) + m.bend(at), p, bend: drift(5, 0.06), force: drift(7, 0.4), on: 0.25 + 0.35 * next(), from: at, to: at + 0.12 + 0.26 * next(), wide: 1.5 }); }
    for (let i = 0; i < TR; i++) { const x = (i + 0.5) / TR * 1.3, l = Math.log(Math.max(x, 0.04) / 0.2); for (const m of lines) { if (x < m.from || x > m.to + 0.15) continue; const at = m.a0 + l * m.p + m.bend(x), s = m.on * Math.max(0.05, Math.min(1.3, 1 + m.force(x))) * Math.min(1, (m.to + 0.15 - x) / 0.2) * (m.from ? Math.min(1, (x - m.from) / 0.05 + 0.3) : 1), w = arms * m.wide; for (let j = 0; j < TA; j++) { let d = (j + 0.5) / TA * 6.28318 - at; d -= 6.28318 * Math.round(d / 6.28318); const v = s * Math.exp(-1.6 * (d * w) ** 2); if (v > table[i * TA + j]) table[i * TA + j] = v; } } }
  }
  const spiral = (x, a) => { if (!arms) return 0; const i = Math.min(TR - 1, Math.max(0, Math.floor(x / 1.3 * TR))), g = ((a / 6.28318 % 1) + 1) % 1 * TA - 0.5, j = Math.floor(g), f = g - j; return table[i * TA + (j + TA) % TA] * (1 - f) + table[i * TA + (j + 1) % TA] * f; };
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
  const S = o.star ?? 1, scale = o.scale ?? 0.2, lop = (o.chaos ?? 0.45) * (0.05 + 0.2 * next() ** 1.5), lopA = next() * 6.28318, oval = 1 + (o.chaos ?? 0.45) * 0.14 * next(), ovalA = next() * 3.14159, feather = 9 + Math.floor(14 * next()), nurseries = next() * 9;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let u = ((x + 0.5) / SIZE - 0.5) * 2 * REACH, v = ((y + 0.5) / SIZE - 0.5) * 2 * REACH;
    { const k = 0.05; u += k * (coarse(u, v, 0) - 0.5); v += k * (coarse(u, v, 1) - 0.5); }
    // The disc leans to one side and is not quite round; only its heart sits where the stars crowd.
    if (!o.belt) { const r0 = Math.hypot(u, v), k = 1 + lop * Math.cos(Math.atan2(v, u) - lopA) * Math.min(1, r0 * 1.6), c = Math.cos(ovalA), s = Math.sin(ovalA), p = (u * c + v * s) * k * oval, q = (v * c - u * s) * k / oval; u = p * c - q * s; v = p * s + q * c; }
    if (warp) for (const [lx, ly, s] of lumps) { const dx = u - lx * 1.4, dy = v - ly * 1.4, k = warp * Math.exp(-(dx * dx + dy * dy) / s / s); u += k * ly; v -= k * lx; }
    if (o.ring && !o.belt) { u += 0.1; u *= 1.06; v *= 0.95; const k = 0.16; u += k * (coarse(u * 0.3, v * 0.3, 0) - 0.5) * 1.6; v += k * (coarse(u * 0.3, v * 0.3, 1) - 0.5) * 1.6; }      // a splash is never centered
    const r = Math.hypot(u, v), a = Math.atan2(v, u), g = gasOf(Math.min(r, 1.2)) * Math.max(0, Math.min(1, (1.25 - r) * 4));
    const arm = arms ? 1 - wave + wave * (0.07 + 1.75 * spiral(r, a - STEPS * 0.004) ** 0.62) : 1;
    const young = arm * (r < 1 ? read(r, a, t => Math.exp(-t / 7)) : 0), hot = r < 1 ? read(r, a, t => t < 1.5 ? 1 : 0) * arm : 0;
    const inner = spiral(r, a + 0.32 / (arms || 1) - STEPS * 0.004), sp = spiral(r, a - STEPS * 0.004);
    let old = Math.exp(-r / scale) * (o.ring ? 0.25 : 1) * (1 + 0.75 * wave * sp) + (o.ring ? 0.16 * g * (0.4 + 1.3 * coarse(u * 0.5, v * 0.5, 1)) + (o.belt ? 0 : 0.05 * Math.exp(-(((r - 0.45) / 0.28) ** 2)) * Math.max(0, coarse(a * 0.9, r * 0.25, 0) * 2.6 - 1)) : 0);
    let dust = g * (0.14 + 0.8 * (r < 1 ? read(r, a, t => t > 4 && t < 16 ? 1 : 0.12) : 0) + 1.7 * wave * inner * Math.min(1, r / 0.16) * Math.min(1.4, 2.4 * coarse(u * 0.9 + 5, v * 0.9, 0) ** 1.3)) * (0.3 + 1.4 * coarse(a * feather / 6.28318 * 0.5 + Math.log(r + 0.05) * 2.2 + 3, Math.log(r + 0.05) * 1.6 + 7, 0));
    if (bar) { const bx = u / bar, by = v / (bar * 0.3), m = Math.exp(-((bx * bx) ** 1.5 + by * by)); old += 0.55 * m; dust += 0.8 * Math.exp(-(((Math.abs(v) - 0.05 * Math.sign(u * v || 1)) / 0.02) ** 2)) * m * (Math.abs(u) > 0.04 ? 1 : 0); }
    if (o.inner) old += 0.2 * Math.exp(-(((Math.hypot(u, v * 1.18) - o.inner) / 0.035) ** 2));
    if (r > 0.7) { const t = Math.max(0, 1 - (r - 0.7) / 0.6); old *= t * t; }
    const i = (y * SIZE + x) * 4, put = (k, w) => { out[i + k] = Math.min(255, 255 * Math.sqrt(Math.max(0, w))); };   // square roots keep faint light smooth
    const j = y * SIZE + x; put(0, old * 0.95); born[j] = (0.3 + 1.5 * coarse(u * 0.55 + nurseries, v * 0.55, 1) ** 1.5 + 0.5 * coarse(u * 1.7, v * 1.7 + nurseries, 0)) * (young + (o.inner ? 0.9 * Math.exp(-(((Math.hypot(u, v * 1.18) - o.inner) / 0.03) ** 2)) * (0.3 + 1.4 * coarse(u * 2.2, v * 2.2, 0) ** 2) : 0)) * S * (0.35 + 0.65 * g) * Math.exp(-r * 0.9) * (1 - Math.min(1, Math.max(0, (r + 0.34 * (coarse(u, v, 1) - 0.5) - 0.68) / 0.3)) ** 1.4 * (o.ring ? 0.2 : 1)); lane[j] = Math.max(0, dust - 0.1) * Math.exp(-r * 1.2); put(3, hot * S * g * 0.5 * Math.exp(-r * 0.6));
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
  if (o.warp) for (let i = 0; i < L.n; i++) { const x = L.p[i * 3], y = L.p[i * 3 + 1], t = Math.max(0, Math.min(1, (Math.hypot(x, y) - 0.5) / 0.8)); L.p[i * 3 + 2] += (x * o.warp[0] + y * o.warp[1]) * t * t * (3 - 2 * t) * 1.4; }
  adorn(L, o, next, light ? 0.5 : 1);
  return { flat: flatDisc, bytes, lights: L.pack() };
}

/** What passing, falling and swallowed neighbors leave around a galaxy. */
function adorn(L, o, next, k) {
  const blue = () => colorOf(8000 + 14000 * next()), old = () => colorOf(3900 + 1500 * next()), tilt = (p, a, b) => { const c = Math.cos(a), s = Math.sin(a), y = p[1] * c - p[2] * s, z = p[1] * s + p[2] * c, e = Math.cos(b), f = Math.sin(b); return [p[0] * e - y * f, p[0] * f + y * e, z]; };
  if (o.tails) for (const side of [0, 1]) {
    const from = next() * 0.5 + side * 3.14159, wind = 1.5 + 0.9 * next(), far = 1.3 + 1.5 * next(), lift = (next() - 0.5) * 0.9, knots = Array.from({ length: 6 }, () => next() ** 0.8), tip = t => { const a = from + wind * t, r = 0.62 + far * t ** 1.15; return [r * Math.cos(a), r * Math.sin(a), lift * t * t * far]; };
    for (let i = 0; i < 5200 * k; i++) { const in_ = next() < 0.22, t = in_ ? knots[Math.floor(next() * 6)] + normal(next) * 0.012 : next() ** 1.35; if (t < 0 || t > 1.04) continue; const p = tip(t), w = in_ ? 0.016 : 0.028 + 0.085 * t; L.add(p[0] + normal(next) * w, p[1] + normal(next) * w, p[2] + normal(next) * w * 0.7, next() < 0.45 ? blue() : old(), 9e-3 * (0.4 + next()) * (1.15 - 0.75 * t), 0); }
    for (let i = 0; i < 1700 * k; i++) { const t = next() ** 1.4, p = tip(t), w = 0.02 + 0.075 * t; L.add(p[0] + normal(next) * w, p[1] + normal(next) * w, p[2] + normal(next) * w * 0.7, next() < 0.5 ? [0.5, 0.62, 1] : [1, 0.8, 0.6], 0.0125 * (1.12 - t) ** 1.4 * (0.4 + 1.2 * next()), 0.028 + 0.06 * t); }
    if (side) { const p = tip(0.16 + 0.12 * next()); for (let i = 0; i < 3400 * k; i++) { const r = 0.055 * Math.sqrt((1 - next()) ** -0.9 - 1), d = onSphere(next); if (r < 0.5) L.add(p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r * 0.8, old(), 0.012 * (0.4 + next())); if (i % 6 === 0 && r < 0.3) L.add(p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r * 0.8, [1, 0.78, 0.52], 0.02, 0.035); } }      // the heart of the other one
  }
  if (o.shells) { const ax = next() * 6.28, up = (next() - 0.5) * 0.8; for (let s = 0; s < o.shells; s++) { const R = 0.42 * 1.27 ** s * (0.93 + 0.14 * next()), open = 0.45 + 0.45 * next(), side = s % 2 ? 1 : -1, lean = normal(next) * 0.16; for (let i = 0; i < 1500 * k; i++) { const a = normal(next) * open * 0.6, b = normal(next) * open * 0.6; if (Math.hypot(a, b) > open) continue; const r = R * (1 - 0.13 * next() ** 2.6), p = [side * r * Math.cos(a) * Math.cos(b), r * Math.sin(a + lean), r * Math.sin(b)]; L.add(...tilt(p, up, ax), i % 3 ? old() : [1, 0.8, 0.58], i % 3 ? 7e-3 * (0.5 + next()) / (0.6 + R) : 0.0085 / (0.5 + R) * (0.4 + next()), i % 3 ? 0 : 0.03 + 0.02 * R); } } }
  if (o.polar) { const lean = 1.35 + 0.25 * (next() - 0.5), way = next() * 6.28; for (let i = 0; i < 6500 * k; i++) { const a = next() * 6.28318, r = o.polar * (1 + 0.1 * normal(next)), p = tilt([r * Math.cos(a), r * Math.sin(a), normal(next) * 0.012], lean, way), hot = next() < 0.6; L.add(...p, i % 3 ? hot ? blue() : old() : hot ? [0.5, 0.64, 1] : [1, 0.8, 0.6], i % 3 ? 8e-3 * (0.4 + next()) : 0.011 * (0.3 + 1.3 * next()), i % 3 ? 0 : 0.03); } }
  if (o.jelly) { const a = next() * 6.28, slope = 0.5 + 0.6 * next(), way = [Math.cos(a) * Math.cos(slope), Math.sin(a) * Math.cos(slope), Math.sin(slope)]; for (let s = 0; s < 26; s++) { const b = a + (next() - 0.5) * 2.4, r0 = 0.35 + 0.55 * next(), root = [r0 * Math.cos(b), r0 * Math.sin(b), 0], long = 0.6 + 1.7 * next() ** 1.4, bend = [normal(next) * 0.13, normal(next) * 0.13, normal(next) * 0.13], lumps = Array.from({ length: 5 }, next); for (let i = 0; i < 190 * k; i++) { const knot = next() < 0.4, t = knot ? lumps[Math.floor(next() * 5)] + normal(next) * 0.01 : next() ** 1.3, w = 0.008 + 0.03 * Math.max(0, t), q = [0, 1, 2].map(j => root[j] + way[j] * long * t + bend[j] * t * t + normal(next) * w); L.add(...q, knot ? blue() : [0.9, 0.34, 0.5], (knot ? 0.014 : 0.0125) * (1.15 - t) * (0.4 + next()), knot ? 0 : 0.025 + 0.03 * next()); } } }
  for (let s = 0; s < (o.streams ?? 0); s++) {      // a rosette, as an orbit in a round halo draws it
    const lean = next() * 3.14, way = next() * 6.28, near = 0.55 + 0.35 * next(), far = 1.3 + 0.8 * next(), petals = 0.62 + 0.12 * next(), long = 5 + 6 * next(), a0 = next() * 6.28; for (let i = 0; i < 2600 * k; i++) { const t = next(), a = a0 + long * t, r = 1 / ((1 / near + 1 / far) / 2 + (1 / near - 1 / far) / 2 * Math.cos(a * petals)), w = 0.012 + 0.03 * Math.abs(t - 0.4); L.add(...tilt([r * Math.cos(a) + normal(next) * w, r * Math.sin(a) + normal(next) * w, normal(next) * w], lean, way), i % 3 ? old() : [0.95, 0.82, 0.68], (i % 3 ? 5e-3 : 0.0042) * (0.4 + next()) * (1 - 0.7 * Math.abs(t - 0.4)), i % 3 ? 0 : 0.03 + 0.03 * next()); }
  }
  if (o.lobes) { const lean = (next() - 0.5) * 0.7, way = next() * 6.28; for (const side of [-1, 1]) { const long = o.lobes * (0.85 + 0.3 * next()), curve = normal(next) * 0.12, lumps = Array.from({ length: 60 }, () => { const d = onSphere(next); return [d[0] * 0.75, d[1] * 0.75, d[2], 0.2 + next()]; });
    for (let i = 0; i < 900 * k; i++) { const t = next(), w = 0.008 + 0.022 * t; L.add(...tilt([normal(next) * w + curve * t * t, normal(next) * w, side * t * long * 0.8], lean, way), [0.55, 0.5, 1], 0.006 * (1.2 - t), 0.02 + 0.03 * t); }
    for (let i = 0; i < 3400 * k; i++) { const m = lumps[Math.floor(next() * 60)], R = long * 0.34, rim = next() < 0.6 ? 1 : next() ** 0.4, q = [m[0] * rim + normal(next) * 0.15, m[1] * rim + normal(next) * 0.15, m[2] * rim + normal(next) * 0.13]; L.add(...tilt([q[0] * R * 0.62 + curve, q[1] * R * 0.62, side * (long * 0.72 + q[2] * R)], lean, way), [0.6, 0.3, 0.78], 0.0034 * m[3], R * (0.05 + 0.11 * next())); } } }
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
    gl.uniform1f(u.uDisc, this.flat ? 1 : 0); gl.uniform1f(u.uThick, o.thick ?? 0.022); gl.uniform1f(u.uDust, o.dust ?? 1); gl.uniform1f(u.uTurn, turn); gl.uniform1f(u.uFrameNo, e.frame % 64); gl.uniform2f(u.uWarp, ...(o.warp ?? [0, 0]));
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
