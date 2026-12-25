// What people have sent up: stations and telescopes round Earth, the probes far beyond it, and every working satellite.
// The probes go where JPL's Horizons says they went, day by day since launch. Eight wear NASA's own models; the other
// two, which have none, are built in meters from published sizes.
import { cross, unit, rng } from './engine.js?v=8dbc65ad37';
import { compileAll, bind } from './gpu.js?v=4347bdabb9';

const D = Math.PI / 180, RE = 6378.137, J2 = 1.08262668e-3, add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = v => Math.hypot(...v), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const CRAFT = [
  { name: 'ISS', long: 'International Space Station', of: 'Earth', km: 0.058, craft: 'iss', turn: 'orbit', small: 'Space station', since: 1998.9, also: ['International Space Station', 'space station'], stats: [['Across', '109 m', 'as long as a football field'], ['Speed', '7.7 km/s', 'once round in 93 minutes'], ['Height', 'about 420 km'], ['Lived in', 'since November 2000', 'without a day’s break'], ['Weighs', '420 tonnes']], tle: [2461398, 15.49966089, 0.0006743, 51.6328, 82.4039, 159.3593, 200.7669, 2461398.13940718] },
  { name: 'Tiangong', of: 'Earth', km: 0.034, craft: 'tiangong', turn: 'orbit', small: 'Space station', since: 2021.3, also: ['Chinese Space Station', 'Tianhe'], stats: [['Across', '55 m'], ['Speed', '7.7 km/s', 'once round in 92 minutes'], ['Height', 'about 390 km'], ['Lived in', 'since June 2022']], tle: [2461398, 15.59395813, 0.00053751, 41.4694, 253.5119, 111.1292, 249.0121, 2461397.66855506] },
  { name: 'Hubble', of: 'Earth', km: 0.0082, craft: 'hubble', turn: 'sunward', small: 'Space telescope', since: 1990.3, also: ['Hubble Space Telescope', 'HST'], stats: [['Long', '13.2 m'], ['Mirror', '2.4 m wide'], ['Speed', '7.6 km/s', 'once round in 94 minutes'], ['Launched', 'April 1990']], tle: [2461398, 15.32678551, 0.000237, 28.4714, 223.1278, 90.7779, 269.3089, 2461398.24260367] },
  { name: 'Webb', of: 'Earth', km: 0.0118, craft: 'webb', flown: 'jwst', turn: 'sun', small: 'Space telescope', also: ['James Webb Space Telescope', 'JWST'], stats: [['Mirror', '6.5 m wide', '18 pieces, coated in gold'], ['Sunshield', '21 × 14 m', 'five sheets, each thin as a hair'], ['Keeps to', 'the far side of Earth from the Sun', '1.5 million km out'], ['Launched', 'December 2021']] },
  { name: 'Voyager 1', km: 0.0085, craft: 'voyager', flown: 'voyager1', turn: 'earth', small: 'Space probe', far: 1, stats: [['Launched', '5 September 1977'], ['Speed', '16.9 km/s'], ['Known for', 'the farthest thing people have made'], ['Carries', 'a golden record', 'greetings in 55 languages']] },
  { name: 'Voyager 2', km: 0.0085, craft: 'voyager', flown: 'voyager2', turn: 'earth', small: 'Space probe', far: 1, stats: [['Launched', '20 August 1977'], ['Speed', '15.3 km/s'], ['Known for', 'the only visitor to Uranus and Neptune'], ['Carries', 'a golden record', 'greetings in 55 languages']] },
  { name: 'Pioneer 10', km: 0.0052, craft: 'pioneer', flown: 'pioneer10', turn: 'earth', small: 'Space probe, silent', far: 1, stats: [['Launched', 'March 1972'], ['Known for', 'first through the asteroid belt, first to Jupiter'], ['Last heard', 'January 2003']] },
  { name: 'Pioneer 11', km: 0.0052, craft: 'pioneer', flown: 'pioneer11', turn: 'earth', small: 'Space probe, silent', far: 1, stats: [['Launched', 'April 1973'], ['Known for', 'first to Saturn, in 1979'], ['Last heard', 'September 1995']] },
  { name: 'New Horizons', km: 0.0019, craft: 'horizons', flown: 'newhorizons', turn: 'earth', small: 'Space probe', far: 1, stats: [['Launched', 'January 2006'], ['Speed', '13.6 km/s'], ['Known for', 'the only visitor to Pluto', 'July 2015']] },
  { name: 'Parker Solar Probe', km: 0.0021, craft: 'parker', flown: 'parker', turn: 'sun', small: 'Space probe', also: ['Parker'], stats: [['Launched', 'August 2018'], ['Top speed', '192 km/s', 'the fastest thing people have made'], ['Closest', '6.1 million km', 'from the Sun’s surface, in December 2024'], ['Shield', '11 cm of carbon foam', 'the front reaches about 1,000 °C']] },
  { name: 'Europa Clipper', km: 0.0162, craft: 'clipper', flown: 'clipper', turn: 'sun', small: 'Space probe', also: ['Clipper'], stats: [['Launched', 'October 2024'], ['Arrives', 'April 2030', 'to look for an ocean fit for life under Europa’s ice'], ['Across', '30 m', 'the largest probe sent to a planet']] },
  { name: 'Lucy', km: 0.0082, craft: 'lucy', flown: 'lucy', turn: 'sun', small: 'Space probe', also: ['Lucy probe'], stats: [['Launched', 'October 2021'], ['On its way to', 'Jupiter’s Trojan asteroids', 'the first in August 2027'], ['Across', '16 m']] },
];

/* ---------- where they are ---------- */
let FLOWN = null, asked = null;
export const flights = () => asked ??= fetch('data/craft.json').then(r => r.json()).then(d => { FLOWN = d; }).catch(err => console.warn('probes', err));
/** Its place on a day (km), between two tabled days along the smooth curve their speeds allow. Null before launch. */
function flown(name, jd) {
  const f = FLOWN?.[name]; if (!f) return null; const T = f.t, t = jd - 2451545, n = T.length; if (t < T[0]) return null;
  const P = i => [f.p[i * 3] * 1000, f.p[i * 3 + 1] * 1000, f.p[i * 3 + 2] * 1000], V = i => [f.v[i * 3] / 1000, f.v[i * 3 + 1] / 1000, f.v[i * 3 + 2] / 1000];
  if (t >= T[n - 1]) return add(P(n - 1), V(n - 1), (t - T[n - 1]) * 86400);
  let a = 0, b = n - 1; while (b - a > 1) { const m = a + b >> 1; if (T[m] <= t) a = m; else b = m; }
  const h = (T[b] - T[a]) * 86400, s = (t - T[a]) * 86400 / h, p = P(a), q = P(b), v = V(a), w = V(b), s2 = s * s, s3 = s2 * s;
  return p.map((x, i) => (2 * s3 - 3 * s2 + 1) * x + (s3 - 2 * s2 + s) * h * v[i] + (3 * s2 - 2 * s3) * q[i] + (s3 - s2) * h * w[i]);
}
/** A satellite's place round Earth, with the slow turning of its orbit that Earth's bulge brings about. */
function circling([, w, e, i, node, arg, M, at], jd) {
  const a = Math.cbrt(398600.4418 / (w * 2 * Math.PI / 86400) ** 2), c = Math.cos(i * D), k = 1.5 * J2 * w * 360 / ((a / RE) * (1 - e * e)) ** 2, d = jd - at, O = (node - k * c * d) * D, g = (arg + k * (2 - 2.5 * (1 - c * c)) * d) * D, m = ((M + (w * 360 + k * (1 - 1.5 * (1 - c * c))) * d) % 360) * D;
  const u = m + 2 * e * Math.sin(m) + g, r = a * (1 - e * Math.cos(m)), x = r * Math.cos(u), y = r * Math.sin(u), s = Math.sin(i * D); return [x * Math.cos(O) - y * c * Math.sin(O), x * Math.sin(O) + y * c * Math.cos(O), y * s];
}
/** Put one where it belongs, and turn it the way it flies. axes: its own three directions in space; joint: how far its wings are turned. */
export function steer(b, by, jd) {
  const E = by.Earth.p, year = (jd - 2451545) / 365.25 + 2000; let p, z, x;
  if (b.tle) {
    b.hidden = year < b.since; const r = circling(b.tle, jd), v = unit(add(circling(b.tle, jd + 1e-4), r, -1)); p = add(E, r);
    if (b.turn === 'orbit') { z = unit(r); x = v; } else { z = unit(p.map(q => -q)); x = unit([0.35, 0.8, 0.5]); }
  } else {
    const r = flown(b.flown, jd); b.hidden = !r; p = !r ? E.map((v, i) => v + (i === 2 ? 1e6 : 0)) : b.of ? add(E, r) : r;
    z = unit(b.turn === 'earth' ? add(E, p, -1) : p.map(q => -q)); x = [0, 0.3978, -0.9175];
  }
  const y = unit(cross(z, x)); x = cross(y, z); b.p = p; b.axes = [x, y, z]; b.pole = z; b.frame = [...x, ...y, ...z];
  const sun = unit(p.map(q => -q)); b.joint = Math.atan2(dot(sun, x), dot(sun, z));
}
/** The way it has come: 161 places, closer together where it turned. */
export function wake(b, by, jd) {
  if (b.tle) { const T = 1 / b.tle[1]; return Array.from({ length: 161 }, (_, i) => add(by.Earth.p, circling(b.tle, jd - T * (1 - i / 160)))); }
  const f = FLOWN?.[b.flown]; if (!f || b.hidden) return null; const t = jd - 2451545, T = f.t.filter(v => v < t); if (b.of) return Array.from({ length: 161 }, (_, i) => add(by.Earth.p, flown(b.flown, Math.max(f.t[0] + 2451545, jd - 180 * (1 - i / 160)))));
  if (b.flown === 'parker') while (T.length > 2 && T[0] < t - 170) T.shift();
  T.push(t); const n = T.length - 1; return Array.from({ length: 161 }, (_, i) => { const k = i / 160 * n, a = Math.min(n - 1, Math.floor(k)); return flown(b.flown, 2451545 + T[a] + (T[a + 1] - T[a]) * (k - a)); });
}

/* ---------- what they are made of ---------- */
const WHITE = 0, FOIL = 1, CELLS = 2, BLACK = 3, METAL = 4, MIRROR = 5, WING = 6, SHIELD = 7, SILVER = 8, BLANKET = 9;
class Build {
  v = [];
  joint = 0;
  tri(a, b, c, n, m, ua = [0, 0], ub = [0, 0], uc = [0, 0]) { const N = Array.isArray(n[0]) ? n : [n, n, n]; [[a, ua], [b, ub], [c, uc]].forEach(([p, u], i) => this.v.push(...p, ...N[i], ...u, m, this.joint)); return this; }
  /** Four corners in order; both faces show. */
  quad(a, b, c, d, m, back = m) { const n = unit(cross(add(b, a, -1), add(d, a, -1))), w = len(add(b, a, -1)), h = len(add(d, a, -1)), U = [[0, 0], [w, 0], [w, h], [0, h]], o = n.map(v => -v), e = n.map(v => v * 0.01); this.tri(a, b, c, n, m, U[0], U[1], U[2]).tri(a, c, d, n, m, U[0], U[2], U[3]); const [A, B, C, Q] = [a, b, c, d].map(p => add(p, e, -1)); return this.tri(A, C, B, o, back, U[0], U[2], U[1]).tri(A, Q, C, o, back, U[0], U[3], U[2]); }
  face(a, b, c, d, m) { const n = unit(cross(add(b, a, -1), add(d, a, -1))), w = len(add(b, a, -1)), h = len(add(d, a, -1)); return this.tri(a, b, c, n, m, [0, 0], [w, 0], [w, h]).tri(a, c, d, n, m, [0, 0], [w, h], [0, h]); }
  box(c, s, m) { const [x, y, z] = c, [a, b, d] = s.map(v => v / 2), P = (i, j, k) => [x + i * a, y + j * b, z + k * d]; this.face(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), m).face(P(-1, 1, -1), P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), m).face(P(1, 1, -1), P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), m).face(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), m); return this.face(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), m).face(P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), P(-1, -1, -1), m); }
  /** Round, from a to b. flat: with corners, like a six-sided bus. */
  tube(a, b, r, q = r, m = WHITE, n = 20, caps = true, flat = false) {
    const L = len(add(b, a, -1)), w = unit(add(b, a, -1)), s = unit(cross(w, Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), t = cross(w, s), D_ = i => { const g = i / n * 2 * Math.PI; return s.map((v, k) => v * Math.cos(g) + t[k] * Math.sin(g)); }, lean = (r - q) / L;
    for (let i = 0; i < n; i++) { const d = D_(i), e = D_(i + 1), h = D_(i + 0.5), N = v => unit(add(v, w, lean)), A = add(a, d, r), B = add(a, e, r), C = add(b, e, q), E = add(b, d, q), u0 = i / n * 6.283 * r, u1 = (i + 1) / n * 6.283 * r, N0 = N(flat ? h : d), N1 = N(flat ? h : e);
      this.tri(A, B, C, [N0, N1, N1], m, [u0, 0], [u1, 0], [u1, L]).tri(A, C, E, [N0, N1, N0], m, [u0, 0], [u1, L], [u0, L]); if (caps) { this.tri(a, B, A, w.map(v => -v), m, [0, 0], [r, 0], [0, r]).tri(b, E, C, w, m, [0, 0], [q, 0], [0, q]); } }
    return this;
  }
  rod(a, b, r = 0.05, m = METAL) { return this.tube(a, b, r, r, m, 5, false); }
  /** An open framework, as light as it can be made. */
  truss(a, b, w, step, r, m = METAL) {
    const L = len(add(b, a, -1)), z = unit(add(b, a, -1)), x = unit(cross(z, Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), y = cross(z, x), K = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => add(x.map(v => v * i * w / 2), y, j * w / 2)), n = Math.max(1, Math.round(L / step));
    for (const k of K) this.rod(add(a, k), add(b, k), r, m); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const p = add(a, z, L * i / n), q = add(a, z, L * (i + 1) / n); this.rod(add(p, K[k]), add(q, K[(k + 1) % 4]), r * 0.7, m).rod(add(p, K[k]), add(p, K[(k + 1) % 4]), r * 0.7, m); } return this;
  }
  /** A dish antenna, open along +w. */
  dish(c, w, R, deep, m = WHITE, back = m) {
    const s = unit(cross(w, Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), t = cross(w, s), n = 40, K = 7, at = (k, i) => { const r = k / K * R, g = i / n * 2 * Math.PI; return add(add(add(c, s, r * Math.cos(g)), t, r * Math.sin(g)), w, deep * (r / R) ** 2); }, up = (k, i) => { const r = k / K * R, g = i / n * 2 * Math.PI, q = 2 * deep * r / R / R; return unit(add(add(w, s, -q * Math.cos(g)), t, -q * Math.sin(g))); };
    for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) { const A = at(k, i), B = at(k + 1, i), C = at(k + 1, i + 1), E = at(k, i + 1), N = [up(k, i), up(k + 1, i), up(k + 1, i + 1), up(k, i + 1)], o = N.map(v => v.map(q => -q)), low = p => add(p, w, -0.025); this.tri(A, B, C, [N[0], N[1], N[2]], m).tri(A, C, E, [N[0], N[2], N[3]], m).tri(low(A), low(C), low(B), [o[0], o[2], o[1]], back).tri(low(A), low(E), low(C), [o[0], o[3], o[2]], back); } return this;
  }
}
const SHAPES = {
  tiangong(b) {
    const T = (a, c, r, q = r, m = WHITE) => b.tube(a, c, r, q, m, 28); T([1.6, 0, 0], [8.2, 0, 0], 1.4, 1.4, WHITE); T([8.2, 0, 0], [15.4, 0, 0], 2.1, 2.1, WHITE); T([-2, 0, 0], [1.6, 0, 0], 1.35, 1.35, SILVER); T([15.7, 0, 0], [24.5, 0, 0], 1.6, 1.68, WHITE); T([-2, 0, 0], [-10.5, 0, 0], 1.2, 1.4, WHITE);
    for (const s of [-1, 1]) { T([0, s * 1.4, 0], [0, s * 10, 0], 2.1, 2.1); T([0, s * 10, 0], [0, s * 18.5, 0], 1.3, 1.1, SILVER); b.quad([5, s * 1.4, 0], [6.8, s * 1.4, 0], [6.8, s * 12.5, 0], [5, s * 12.5, 0], CELLS); b.quad([21, s * 1.7, 0], [22.8, s * 1.7, 0], [22.8, s * 7.4, 0], [21, s * 7.4, 0], CELLS); b.quad([-8.9, s * 1.4, 0], [-7.2, s * 1.4, 0], [-7.2, s * 8, 0], [-8.9, s * 8, 0], CELLS); b.joint = 1; for (const w of [-1, 1]) { b.rod([0, s * 19, 0], [w * 27, s * 19, 0], 0.13); b.quad([Math.min(w * 1.6, w * 27), s * 19 - 2.2, 0], [Math.max(w * 1.6, w * 27), s * 19 - 2.2, 0], [Math.max(w * 1.6, w * 27), s * 19 + 2.2, 0], [Math.min(w * 1.6, w * 27), s * 19 + 2.2, 0], WING, BLANKET); } b.joint = 0; }
    b.rod([3, 0.6, 1.5], [6, 1.5, 4], 0.15, WHITE).rod([6, 1.5, 4], [10.5, 1, 2.4], 0.15, WHITE);
  },
  lucy(b) {
    b.box([0, 0, 0], [1.6, 1.8, 2.4], FOIL).dish([0, 0, 1.25], [0, 0, 1], 1, 0.28, WHITE, SILVER).box([0, -1, -0.9], [0.8, 0.5, 0.7], SILVER).tube([0, -1.3, -0.9], [0, -1.9, -0.9], 0.14, 0.14, WHITE, 14); const n = 10; for (const s of [-1, 1]) { b.rod([s * 0.8, 0, 0], [s * 1.2, 0, 0], 0.08); for (let i = 0; i < n; i++) { const P = k => [s * 4.6 + 3.6 * Math.cos((i + k) / n * 6.28319), 3.6 * Math.sin((i + k) / n * 6.28319), 0], c = [s * 4.6, 0, 0], u = p => [p[0], p[1]]; b.tri(c, P(0), P(1), [0, 0, 1], CELLS, u(c), u(P(0)), u(P(1))).tri(add(c, [0, 0, -0.02]), add(P(1), [0, 0, -0.02]), add(P(0), [0, 0, -0.02]), [0, 0, -1], BLACK); b.rod(c, P(0), 0.025, SILVER); } }
  },
};

/* ---------- drawing them ---------- */
// NASA's models: which way each one's own right, up and front point here (x: ahead, z: what the craft keeps facing).
const OFFICIAL = { voyager: [1, 0, 0, 0, 0, -1, 0, 1, 0], horizons: [1, 0, 0, 0, 0, -1, 0, 1, 0], pioneer: [1, 0, 0, 0, -1, 0, 0, 0, -1], parker: [1, 0, 0, 0, -1, 0, 0, 0, -1], hubble: [0, 1, 0, -1, 0, 0, 0, 0, 1], clipper: [1, 0, 0, 0, 1, 0, 0, 0, 1], iss: [0, 0, 1, 1, 0, 0, 0, 1, 0], webb: [1, 0, 0, 0, 0, 1, 0, -1, 0] };
// Years in the open leave marks: paint chips along the edges, hairline scratches, stains baked in by the Sun, pits from flying dust.
const WEAR = `uniform sampler2D uWear; uniform float uOld, uMeter;
vec4 worn(vec3 p, vec3 n, float F, vec3 off) { vec3 w = pow(abs(n), vec3(8.0)); w /= w.x + w.y + w.z; return w.x * texture(uWear, p.yz * F + off.xy) + w.y * texture(uWear, p.zx * F + off.yz) + w.z * texture(uWear, p.xy * F + off.zx); }
void age(vec3 at, vec3 an, float edge, float film, inout vec3 base, inout float metal, inout float rough, inout vec3 N) {
  vec4 a = worn(at, an, 0.31 / uMeter, vec3(0.13, 0.57, 0.31)), b = worn(at, an, 1.7 / uMeter, vec3(0.71, 0.05, 0.43)), c = worn(at, an, 0.07 / uMeter, vec3(0.33, 0.21, 0.87)); float near = 1.0 - smoothstep(0.012, 0.09, uFoot / uMeter), mid = 1.0 - smoothstep(0.04, 0.4, uFoot / uMeter), lum = dot(base, vec3(0.33));
  // Stains and sun-browned paint, in broad drifts and in finer blots.
  float dirt = clamp((c.g - 0.42) * 1.7 + (a.g - 0.5) * 1.1 + (b.g - 0.5) * 0.4 * mid, -0.25, 1.0) * uOld; base *= mix(vec3(1.0), mix(vec3(0.78, 0.72, 0.62), vec3(0.62, 0.58, 0.54), metal), clamp(dirt * 1.35, 0.0, 1.0) * mix(0.35, 1.0, smoothstep(0.03, 0.2, lum))); base *= 1.0 - 0.16 * clamp(-dirt, 0.0, 1.0); rough = clamp(rough + dirt * 0.22 + (b.a - 0.5) * 0.14 * mid, 0.05, 1.0);
  // Hairlines. On paint they show the metal beneath; on metal they scatter the light.
  float hair = max(a.r * mid, b.r * near) * uOld * (1.0 - film); base = mix(base, metal > 0.5 ? base * 0.72 : mix(vec3(0.6, 0.6, 0.62), base * 0.5, step(0.45, lum) * 0.6), hair * 0.62); metal = mix(metal, max(metal, 0.45), hair * 0.7); rough = mix(rough, 0.34, hair * 0.5);
  // Paint gives way first where parts are bumped: along their edges, in chips.
  float wide = uMeter * (0.004 + 0.034 * smoothstep(0.35, 0.75, a.g)), chip = min(1.0, wide / max(uFoot, 1e-6)) * smoothstep(0.03, 0.12, lum) * (1.0 - 0.7 * film) * smoothstep(wide + uFoot, wide * 0.35, edge * (0.45 + 1.4 * b.a)) * smoothstep(0.32, 0.6, b.g * 0.6 + a.a * 0.5) * mid * uOld; base = mix(base, vec3(0.56, 0.55, 0.54), chip * 0.85); metal = mix(metal, 0.85, chip * 0.9); rough = mix(rough, 0.38, chip);
  base *= 1.0 - 0.3 * uOld * mid * (1.0 - chip) * smoothstep(uMeter * 0.09, 0.0, edge) * smoothstep(0.35, 0.7, a.g);
  // Pits: a dark speck, and a bright rim where the skin was thrown back.
  float pit = b.b * near + a.b * mid * 0.7; base *= 1.0 - 0.75 * smoothstep(0.55, 0.9, pit) * uOld; base += 0.18 * smoothstep(0.2, 0.45, pit) * (1.0 - smoothstep(0.45, 0.6, pit)) * uOld; 
  vec3 dx = dFdx(at), dy = dFdy(at); float h = (a.a * 0.5 - a.r * 0.35 + (b.a * 0.3 - b.r * 0.2) * near - pit * 0.3) * 0.006 * uMeter * uOld * mid * (1.0 - 0.6 * film); vec3 r1 = cross(dy, an), r2 = cross(an, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); if (abs(det) > 1e-14) { vec3 tilt = g / abs(det); tilt *= min(1.0, 0.35 / max(length(tilt), 1e-4)); N = normalize(N - uBack * tilt); }
}
`;
/** Scratches, blots, pits and grain on one square that joins up on every side, drawn stroke by stroke. */
function wearSheet(gl) {
  const S = 512, next = rng(977), at = () => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); return x; }, wrap_ = (x, y, r, f) => { for (const i of [-S, 0, S]) for (const j of [-S, 0, S]) if (x + i > -r && x + i < S + r && y + j > -r && y + j < S + r) f(x + i, y + j); };
  const hair = at(); hair.lineCap = 'round'; for (let k = 0; k < 330; k++) { const x = next() * S, y = next() * S, a = (next() < 0.6 ? 0.5 : next() * 6.3) + (next() - 0.5) * 0.7, l = 6 + 150 * next() ** 3, bend = (next() - 0.5) * l * 0.25, v = 0.2 + 0.8 * next() ** 2; wrap_(x, y, l + 4, (X, Y) => { const q = 7; for (let i = 0; i < q; i++) { const t0 = i / q - 0.5, t1 = (i + 1) / q - 0.5, P = t => [X + Math.cos(a) * l * t - Math.sin(a) * bend * (1 - 4 * t * t), Y + Math.sin(a) * l * t + Math.cos(a) * bend * (1 - 4 * t * t)], [x0, y0] = P(t0), [x1, y1] = P(t1); hair.strokeStyle = `rgba(255,255,255,${v * (1 - (2 * Math.abs((t0 + t1) / 2)) ** 2) * (0.6 + 0.4 * ((k * 7 + i * 5) % 9) / 9)})`; hair.lineWidth = 0.45 + 0.9 * v * ((k * 13) % 7) / 7; hair.beginPath(); hair.moveTo(x0, y0); hair.lineTo(x1, y1); hair.stroke(); } }); }
  const blot = at(); blot.fillStyle = '#808080'; blot.fillRect(0, 0, S, S); for (let k = 0; k < 900; k++) { const x = next() * S, y = next() * S, r = 5 + 80 * next() ** 3.2, up = next() < 0.5 ? 255 : 0, v = 0.04 + 0.14 * next(), sq = 0.3 + 0.7 * next(), a = next() * 6.3; wrap_(x, y, r, (X, Y) => { blot.save(); blot.translate(X, Y); blot.rotate(a); blot.scale(1, sq); const g = blot.createRadialGradient(0, 0, r * 0.2 * next(), 0, 0, r); g.addColorStop(0, `rgba(${up},${up},${up},${v})`); g.addColorStop(0.7, `rgba(${up},${up},${up},${v * 0.8})`); g.addColorStop(1, `rgba(${up},${up},${up},0)`); blot.fillStyle = g; blot.beginPath(); blot.arc(0, 0, r, 0, 6.3); blot.fill(); blot.restore(); }); }
  const pit = at(); for (let k = 0; k < 520; k++) { const x = next() * S, y = next() * S, r = 0.8 + 5 * next() ** 6; wrap_(x, y, r + 2, (X, Y) => { const g = pit.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, '#fff'); g.addColorStop(0.55, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); pit.fillStyle = g; pit.beginPath(); pit.arc(X, Y, r, 0, 6.3); pit.fill(); }); }
  const [h, b, p] = [hair, blot, pit].map(x => x.getImageData(0, 0, S, S).data), out = new Uint8Array(S * S * 4), raw = Float32Array.from({ length: S * S }, next); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let g = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) g += raw[((y + j + S) % S) * S + (x + i + S) % S]; const i = (y * S + x) * 4; out[i] = h[i]; out[i + 1] = b[i]; out[i + 2] = p[i]; out[i + 3] = 255 * Math.max(0, Math.min(1, 0.5 + (g / 9 - 0.5) * 2.6 + (b[i] / 255 - 0.5) * 0.3)); }
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.activeTexture(gl.TEXTURE0); return t;
}
/** How hard the years have been on each. */
const AGE = { iss: 1, hubble: 1, voyager: 0.9, pioneer: 0.95, horizons: 0.7, parker: 1.15, webb: 0.45, clipper: 0.45, tiangong: 0.65, lucy: 0.6 };
const LIGHT = `  if (dot(N, V) < 0.0) N = normalize(N - 1.02 * dot(N, V) * V);
  float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.02), lit = 0.0; vec3 s = vS; s.z -= 0.0022 + 0.004 * (1.0 - nl); for (int i = 0; i < 4; i++) lit += texture(uDeep, s + vec3(vec2(i & 1, i >> 1) - 0.5, 0.0) * vec3(vec2(0.0011), 1.0)); lit *= 0.25; if (dot(normalize(vN), uSun) <= 0.0 && dot(normalize(vN), V) > 0.0) lit = 0.0; lit *= uDay;
  vec3 H = normalize(uSun + V), F = mix(f0, base, metal); float nh = max(dot(N, H), 0.0), a = rough * rough, a2 = a * a, q = nh * nh * (a2 - 1.0) + 1.0; vec3 fr = F + (1.0 - F) * pow(1.0 - max(dot(H, V), 0.0), 5.0); float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  vec3 spec = fr * a2 / (3.14159 * q * q) / (4.0 * (nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)), c = (base * (1.0 - metal) * 0.68 + min(spec, vec3(18.0)) * 0.85) * nl * lit * 1.05;
  // Polished parts mirror their neighbors: sunlit ones on the bright side, black sky on the other.
  { vec3 R = reflect(-V, N); float s_ = smoothstep(-0.5, 0.9, dot(R, uSun)); c += (F + (1.0 - F) * pow(1.0 - nv, 5.0) * (1.0 - rough)) * (0.025 + 0.2 * s_ * s_) * uDay * mix(0.55, 1.0, lit) * mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.96, 0.9), s_); }
  // Light thrown back by the planet below, and its image in whatever shines.
  if (uHomeR > 0.0) { float fill = max(0.0, 0.5 + 0.5 * dot(N, uHome)); vec3 R = reflect(-V, N), glow = uHomeTone * uHomeLit; float sees = smoothstep(uHomeR - 0.25 * rough - 0.02, uHomeR + 0.25 * rough + 0.02, dot(R, uHome)); c += base * (1.0 - metal) * glow * fill * fill * 0.42 + (F + (1.0 - F) * pow(1.0 - nv, 5.0)) * glow * sees * 0.7; }
  c += base * (0.03 + 0.03 * (0.5 + 0.5 * dot(N, uSun)) * uDay); o = vec4(c, 1.0);
`;
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aN; layout(location=2) in vec4 aMore;
uniform mat3 uAxes; uniform vec3 uFrom, uRight, uUp, uLook; uniform vec2 uTan, uNear, uTurn; uniform mat3 uLight; uniform float uUnit, uWide;
out vec3 vP, vN, vAt; out vec2 vUv; out vec3 vS; flat out int vM;
vec3 swing(vec3 v) { return aMore.w > 0.5 ? vec3(v.x * uTurn.x + v.z * uTurn.y, v.y, v.z * uTurn.x - v.x * uTurn.y) : v; }
void main() {
  vec3 p = uAxes * (swing(aPos) * uUnit), r = p + uFrom; vP = r; vAt = aPos; vN = uAxes * swing(aN); vUv = aMore.xy; vM = int(aMore.z + 0.5); vS = uLight * p * uWide * 0.5 + 0.5; float z = dot(r, uLook);
  gl_Position = vec4(dot(r, uRight) / uTan.x, dot(r, uUp) / uTan.y, z * uNear.x + uNear.y, z);
}`, DEEP_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=2) in vec4 aMore; uniform mat3 uAxes, uLight; uniform vec2 uTurn; uniform float uUnit, uWide;
void main() { vec3 v = aMore.w > 0.5 ? vec3(aPos.x * uTurn.x + aPos.z * uTurn.y, aPos.y, aPos.z * uTurn.x - aPos.x * uTurn.y) : aPos; gl_Position = vec4(uLight * (uAxes * (v * uUnit)) * uWide, 1.0); }`, DEEP_FS = `#version 300 es
precision mediump float; void main() {}`, FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP, vN, vAt; in vec2 vUv; in vec3 vS; flat in int vM; out vec4 o;
uniform sampler2DShadow uDeep; uniform vec3 uSun, uHome, uHomeTone; uniform float uDay, uHomeR, uHomeLit, uFoot;
vec3 hash3(vec2 p) { uvec3 q = uvec3(ivec3(ivec2(p), 7)) * uvec3(1664525u, 1013904223u, 2654435761u); q.x += q.y * 1597334677u; q.y ^= q.x >> 15; q.z += q.x * q.y; q.x ^= q.z >> 13; q.y += q.z * 3812015801u; q ^= q >> 16; return vec3(q & 65535u) / 65535.0; }
// Crumpled foil: flat little facets, each tipped its own way.
vec3 crumple(vec2 p, vec3 n, float much) {
  vec2 c = floor(p), best = vec2(0.0); float near = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = c + vec2(x, y), f = q + hash3(q + 4000.0).xy; float d = dot(p - f, p - f); if (d < near) { near = d; best = q; } }
  return normalize(n + (hash3(best + 9000.0) - 0.5) * much);
}
uniform mat3 uAxes;
#define uBack uAxes
${WEAR}
float line(float x, float every, float wide) { float w = fwidth(x) / every, d = abs(fract(x / every + 0.5) - 0.5), k = wide / every * 0.5; return clamp((k - d) / max(w, 1e-5) + 0.5, 0.0, 1.0) * min(1.0, k * 2.0 / max(w, 1e-5) + step(w, k * 2.0)); }
void main() {
  vec3 N = normalize(vN), V = normalize(-vP), base = vec3(0.78), f0 = vec3(0.04); float rough = 0.55, metal = 0.0, fade = clamp(0.12 / max(uFoot, 1e-5) - 0.4, 0.0, 1.0);
  if (vM == 0) { base = vec3(0.8, 0.8, 0.77) * (1.0 - 0.22 * max(line(vUv.x, 1.1, 0.03), line(vUv.y, 1.4, 0.03))); vec3 h = hash3(floor(vUv / vec2(1.1, 1.4)) + 500.0); base *= 0.9 + 0.14 * h.x; }
  else if (vM == 1) { base = vec3(0.98, 0.64, 0.2); metal = 1.0; rough = 0.3; N = crumple(vUv * 9.0 + 300.0, N, 0.75 * fade); }
  else if (vM == 2) { float g = max(line(vUv.x, 0.55, 0.03), line(vUv.y, 0.4, 0.02)); vec3 h = hash3(floor(vUv / vec2(0.55, 0.4)) + 700.0); base = mix(vec3(0.02, 0.035, 0.1) * (0.8 + 0.5 * h.x), vec3(0.4, 0.42, 0.45), g * 0.75); rough = 0.16; f0 = vec3(0.07); }
  else if (vM == 3) { base = vec3(0.028); rough = 0.5; N = crumple(vUv * 6.0 + 100.0, N, 0.3 * fade); }
  else if (vM == 4) { base = vec3(0.62, 0.62, 0.64); metal = 0.8; rough = 0.42; }
  else if (vM == 5) { base = vec3(1.0, 0.72, 0.3); metal = 1.0; rough = 0.09; }
  else if (vM == 6) { float g = max(line(vUv.x, 0.42, 0.03), line(vUv.y, 0.29, 0.02)); vec3 h = hash3(floor(vUv / vec2(0.42, 0.29)) + 900.0); base = mix(vec3(0.045, 0.045, 0.085) * (0.8 + 0.4 * h.x), vec3(0.5, 0.33, 0.13), 0.25 + g * 0.6); rough = 0.24; f0 = vec3(0.07); }
  else if (vM == 7) { base = vec3(0.72, 0.6, 0.7); metal = 0.85; rough = 0.3; N = crumple(vAt.xy * 3.1 + 60.0, N, 0.05 * fade); }
  else if (vM == 8) { base = vec3(0.8, 0.81, 0.83); metal = 0.75; rough = 0.34; N = crumple(vUv * 4.0 + vAt.xy * 0.7 + 200.0, N, 0.3 * fade); }
  else { base = vec3(0.33, 0.29, 0.22); rough = 0.6; N = crumple(vUv * 5.0 + 50.0, N, 0.35 * fade); }
  age(vAt, normalize(cross(dFdx(vAt), dFdy(vAt)) + 1e-9), 50.0, 0.0, base, metal, rough, N);
${LIGHT}}`, COPY_VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0; gl_Position = vec4(p, 0.0, 1.0); }`, COPY_FS = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform float uShow; out vec4 o; void main() { o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0) * uShow; }`;

// The official ones: sizes packed into small whole numbers, one picture per material, lit just like the rest.
const REAL_HEAD = `#version 300 es
precision highp float;
layout(location=0) in vec3 aAt; layout(location=1) in uvec2 aMat; layout(location=4) in uint aBits; layout(location=2) in vec3 aNor; layout(location=3) in vec2 aUv;
uniform vec3 uLow; uniform float uSpan, uUnit, uWide; uniform mat3 uWay, uAxes, uLight;`, REAL_VS = `${REAL_HEAD}
uniform vec3 uFrom, uRight, uUp, uLook; uniform vec2 uTan, uNear; out vec3 vP, vN, vS, vAt, vAn, vEdge; out vec2 vUv; flat out int vM; uniform float uLog;
void main() { vAt = aAt * uSpan + uLow; vAn = aNor; { int k = gl_VertexID % 3; float own = aMat.y > 0u ? (exp(float(aMat.y - 1u) / 254.0 * uLog) - 1.0) / 200.0 : 50.0; vEdge = vec3((aBits & 1u) > 0u ? 0.0 : 50.0, (aBits & 2u) > 0u ? 0.0 : 50.0, (aBits & 4u) > 0u ? 0.0 : 50.0); vEdge[k] = own; } vec3 p = uAxes * (uWay * (aAt * uSpan + uLow) * uUnit), r = p + uFrom; vP = r; vN = uAxes * (uWay * aNor); vUv = aUv; vM = int(aMat.x); vS = uLight * p * uWide * 0.5 + 0.5; float z = dot(r, uLook); gl_Position = vec4(dot(r, uRight) / uTan.x, dot(r, uUp) / uTan.y, z * uNear.x + uNear.y, z); }`, REAL_DEEP = `${REAL_HEAD}
void main() { gl_Position = vec4(uLight * (uAxes * (uWay * (aAt * uSpan + uLow) * uUnit)) * uWide, 1.0); }`, REAL_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
in vec3 vP, vN, vS, vAt, vAn, vEdge; in vec2 vUv; flat in int vM; out vec4 o; uniform mat3 uAxes, uWay;
uniform sampler2DShadow uDeep; uniform sampler2DArray uSkins; uniform sampler2D uFoil; uniform vec4 uMatA[48], uMatB[48]; uniform vec3 uSun, uHome, uHomeTone; uniform float uDay, uHomeR, uHomeLit, uFoot;
#define uBack (uAxes * uWay)
${WEAR}
void main() {
  vec4 A = uMatA[vM], B = uMatB[vM]; vec3 N = normalize(vN), V = normalize(-vP), base = A.rgb, f0 = vec3(0.04); float metal = A.a, rough = B.x;
  if (B.y >= 0.0) { vec4 t = texture(uSkins, vec3(vUv, B.y)); if (B.w > 0.5 && t.a < 0.45) discard; base = pow(t.rgb, vec3(2.2)) * (metal > 0.9 ? 1.25 : 1.0); if (metal > 0.9 && max(base.r, max(base.g, base.b)) < 0.05) metal = 0.3; }
  if (!gl_FrontFacing && dot(N, V) < 0.0) N = -N;
  // Thermal blankets are thin film, creased by hand: the creases are NASA's own.
  if (B.z > 0.5) { vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vUv), uy = dFdy(vUv); vec3 a = cross(dy, N), b = cross(N, dx), T = a * ux.x + b * uy.x, S = a * ux.y + b * uy.y; float k = inversesqrt(max(max(dot(T, T), dot(S, S)), 1e-20)); vec3 m = texture(uFoil, vUv).xyz * 2.0 - 1.0; N = normalize(T * k * m.x * 0.9 + S * k * m.y * 0.9 + N * m.z); }
  age(vAt, normalize(vAn), min(vEdge.x, min(vEdge.y, vEdge.z)), B.z, base, metal, rough, N);
${LIGHT}}`;
/* ---------- every working satellite ---------- */
const SAT_VS = `#version 300 es
precision highp float;
layout(location=0) in float aA; layout(location=1) in vec4 aOrb; layout(location=2) in float aM; layout(location=3) in vec2 aSort;
uniform vec3 uFrom, uSun, uRight, uUp, uLook; uniform vec2 uTan; uniform float uDays, uYear, uShow, uDpr, uFocal; out vec3 col;
const float T = 6.28318531;
void main() {
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; col = vec3(0.0); if (aSort.x + 1950.0 > uYear) return;
  float e = aOrb.x, c = cos(aOrb.y * T * 0.5), s = sin(aOrb.y * T * 0.5), w = 17.0436 / pow(aA, 1.5), p2 = aA * (1.0 - e * e), k = 1.62394e-3 * w / (p2 * p2);
  // Whole turns are dropped before they are multiplied out, or the sum would lose its last digits.
  float turns = fract(fract(w) * fract(uDays) + fract(floor(uDays) * fract(w)) + floor(w) * fract(uDays) + k * (1.0 - 1.5 * s * s) * uDays), M = T * (aM + turns), O = T * (aOrb.z - fract(k * c * uDays)), g = T * (aOrb.w + fract(k * (2.0 - 2.5 * s * s) * uDays)), u = M + 2.0 * e * sin(M) + 1.25 * e * e * sin(2.0 * M), r = p2 / (1.0 + e * cos(u)), x = r * cos(u + g), y = r * sin(u + g);
  vec3 q = vec3(x * cos(O) - y * c * sin(O), x * sin(O) + y * c * cos(O), y * s), d = q + uFrom; float z = dot(d, uLook), l = length(d); if (z <= 0.0) return;
  // Behind the Earth, or in its shadow: gone.
  float b = dot(uFrom, d) / l, m2 = dot(uFrom, uFrom) - b * b; if (b > 0.0 && m2 < 0.995 && l > b) return; float al = dot(q, uSun), dark = al < 0.0 ? smoothstep(0.985, 1.01, length(q - uSun * al)) : 1.0;
  gl_Position = vec4(dot(d, uRight) / z / uTan.x, dot(d, uUp) / z / uTan.y, 0.0, 1.0); float big = clamp(0.03 * uFocal / uDpr / l / 900.0 * 30.0, 0.75, 2.2); gl_PointSize = big * 2.0 * uDpr;
  vec3 tone = aSort.y < 0.5 ? vec3(1.0, 0.86, 0.66) : aSort.y < 1.5 ? vec3(0.62, 0.8, 1.0) : aSort.y < 2.5 ? vec3(0.7, 0.95, 0.88) : aSort.y < 3.5 ? vec3(1.0, 0.72, 0.5) : vec3(1.0, 0.95, 0.8); col = tone * uShow * dark * (aA > 2.0 ? 0.55 : 0.24);
}`, SAT_FS = `#version 300 es
precision highp float; in vec3 col; out vec4 o; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; o = vec4(col * exp(-r * 2.4), 0.0); }`;

/** How much sunlight reaches a satellite at some time: 0 in Earth's shadow. */
export const sunlit = (b, by, jd) => { if (!b.tle) return true; const p = circling(b.tle, jd), s = unit(by.Earth.p.map(v => -v)), a = dot(p, s); return a > 0 || len(add(p, s, -a)) > RE + 40; };
export class Crafts {
  constructor(e) { this.e = e; this.meshes = new Map(); compileAll(e.gl, { ship: [VS, FS], deep: [DEEP_VS, DEEP_FS], copy: [COPY_VS, COPY_FS], sats: [SAT_VS, SAT_FS], real: [REAL_VS, REAL_FS], realDeep: [REAL_DEEP, DEEP_FS] }).then(p => Object.assign(this, p)).catch(err => console.warn('spacecraft', err)); }
  /** One of NASA's models, fetched when it is first visited. */
  async fetch(kind) {
    const m = { real: true, ready: false }; this.meshes.set(kind, m); try {
      const buf = await (await fetch(`assets/craft/${kind}.bin`)).arrayBuffer(), long = new Uint32Array(buf, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, long))); let at = 4 + long; const cs = new Uint8Array(buf, at, h.corners * 16); at += cs.length; const ix = h.wide === 4 ? new Uint32Array(buf, at, h.points) : new Uint16Array(buf, at, h.points); at += h.ib; const ed = new Uint8Array(buf, at, h.points); at += h.edges;
      // Each triangle gets corners of its own, so that every point of it can tell how far it is from a sharp edge.
      const own = new Uint32Array(h.points * 4), all = new Uint32Array(cs.buffer, cs.byteOffset, h.corners * 4), bytes = new Uint8Array(own.buffer); for (let i = 0; i < h.points; i += 3) { if (i % 60000 === 0) await new Promise(r => setTimeout(r)); const bits = (ed[i] ? 1 : 0) | (ed[i + 1] ? 2 : 0) | (ed[i + 2] ? 4 : 0); for (let k = 0; k < 3; k++) { const f = ix[i + k] * 4, t = (i + k) * 4; own[t] = all[f]; own[t + 1] = all[f + 1]; own[t + 2] = all[f + 2]; own[t + 3] = all[f + 3]; bytes[t * 4 + 7] = ed[i + k]; bytes[t * 4 + 11] = bits; } }
      const small = Math.min(innerWidth, innerHeight) < 500 || (window.Pace?.level ?? 0) > 0 ? 512 : 1024, read = b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: small, resizeHeight: small }), pics = await Promise.all(h.pics.map(n => { const b = new Blob([new Uint8Array(buf, at, n)], { type: 'image/webp' }); at += n; return read(b); })), foil = this.foil ? null : await createImageBitmap(await (await fetch('assets/craft/foil.webp')).blob(), { colorSpaceConversion: 'none' });
      const gl = this.e.gl, way = OFFICIAL[kind], paint = (kind_, t) => { gl.generateMipmap(kind_); gl.texParameteri(kind_, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(kind_, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
      gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (foil) { this.foil = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.foil); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, foil); paint(gl.TEXTURE_2D); }
      m.skins = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, m.skins); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, pics.length ? Math.log2(small) + 1 : 1, gl.RGBA8, pics.length ? small : 1, pics.length ? small : 1, Math.max(1, pics.length)); pics.forEach((p, i) => { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, small, small, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); p.close(); }); paint(gl.TEXTURE_2D_ARRAY); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      m.vao = gl.createVertexArray(); gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, own, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_BYTE, 16, 6); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.BYTE, true, 16, 8); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.HALF_FLOAT, false, 16, 12); gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_BYTE, 16, 11); gl.bindVertexArray(this.e.none);
      const P = new Uint16Array(cs.buffer.slice(cs.byteOffset, cs.byteOffset + cs.length)); let R = 0; for (let i = 0; i < P.length; i += 8) R = Math.max(R, Math.hypot(P[i] / 65535 * h.size + h.lo[0], P[i + 1] / 65535 * h.size + h.lo[1], P[i + 2] / 65535 * h.size + h.lo[2]));
      const a = new Float32Array(192), b = new Float32Array(192); h.mats.forEach((q, i) => { a.set([...q.c, q.m], i * 4); b.set([q.r, q.t, q.f, q.a], i * 4); }); Object.assign(m, { low: h.lo, span: h.size, n: h.points, log: Math.log(1 + 200 * h.size), a, b, R, way: way, ready: true });
    } catch (err) { console.warn('model', kind, err); setTimeout(() => this.meshes.delete(kind), 8000); }
  }
  mesh(kind) {
    let m = this.meshes.get(kind); if (m) return m; if (OFFICIAL[kind]) { this.fetch(kind); return this.meshes.get(kind); } const b = new Build(); SHAPES[kind](b); const gl = this.e.gl, data = new Float32Array(b.v), vao = gl.createVertexArray(), buf = gl.createBuffer(); let R = 0; for (let i = 0; i < data.length; i += 10) R = Math.max(R, Math.hypot(data[i], data[i + 1], data[i + 2]));
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); [[3, 0], [3, 12], [4, 24]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); }); gl.bindVertexArray(this.e.none); this.meshes.set(kind, m = { vao, n: data.length / 10, R }); return m;
  }
  /** Its own small picture with depth and smoothed edges, laid over the rest. */
  room() {
    const e = this.e, gl = e.gl; if (this.w === e.W && this.h === e.H) return; this.w = e.W; this.h = e.H; for (const x of this.bufs ?? []) gl.deleteRenderbuffer(x); if (this.tex) gl.deleteTexture(this.tex);
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = f => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, e.W, e.H); return b; }, c = rb(gl.RGBA16F), d = rb(gl.DEPTH_COMPONENT24); this.bufs = [c, d];
    this.fb ??= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    this.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, e.W, e.H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); this.out ??= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.out); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    if (!this.shade) { const S = this.S = 2048, t = this.shade = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); this.sfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); }
  }
  /** b: which; from: it, as the camera sees it, km; sys: the planets, for the light they lend. */
  draw(b, from, cam, sys, show) {
    if (!this.ship) return; const e = this.e, gl = e.gl, m = this.mesh(b.craft); if (m.real && (!m.ready || !this.real)) return; const unit_ = m.real ? 0.001 / b.km : 1 / m.R, reach = m.R * unit_, S = b.p.map(v => -v), away = Math.hypot(...S), sun = S.map(v => v / away), f = from.map(v => v / b.km), l = Math.hypot(...f), axes = b.axes.flat(), turn = [Math.cos(b.joint), Math.sin(b.joint)];
    this.room(); let near = null, best = 0; for (const h of sys.bodies) if (!h.craft && !h.el) { const d = add(h.p, b.p, -1), r = Math.hypot(...d), a = h.km / r; if (a > best) { best = a; near = { h, d: d.map(v => v / r), a, r }; } }
    let day = 1; if (best > 0.004) { const g = Math.acos(Math.max(-1, Math.min(1, dot(near.d, sun)))), A = Math.asin(Math.min(1, near.a)), s = 695700 / away, k = (g - A) / Math.max(s, 1e-4) * 0.5 + 0.5; day = near.r < away ? Math.max(0, Math.min(1, k)) : 1; }
    // What the Sun sees of it decides what lies in shade.
    const z = sun, x = unit(cross(z, Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), y = cross(z, x), L = [x[0], y[0], -z[0], x[1], y[1], -z[1], x[2], y[2], -z[2]];
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(m.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sfb); gl.viewport(0, 0, this.S, this.S); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); const shape = m.real ? this.realDeep : this.deep, own = u => { gl.uniform1f(u.uWide, 1 / reach); if (m.real) { gl.uniform3fv(u.uLow, m.low); gl.uniform1f(u.uSpan, m.span); gl.uniformMatrix3fv(u.uWay, true, m.way); } }, go = () => gl.drawArrays(gl.TRIANGLES, 0, m.n); gl.useProgram(shape.p); let u = shape.u; own(u); gl.uniformMatrix3fv(u.uAxes, false, axes); gl.uniformMatrix3fv(u.uLight, false, L); if (u.uTurn) gl.uniform2fv(u.uTurn, turn); gl.uniform1f(u.uUnit, unit_); go();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, e.W, e.H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); u = e.use(m.real ? this.real : this.ship, cam); own(u); bind(gl, m.real ? this.real : this.ship, 'uWear', 3, this.wear ??= wearSheet(gl)); gl.uniform1f(u.uOld, AGE[b.craft] ?? 0.8); gl.uniform1f(u.uMeter, Math.max(0.3, Math.min(1.6, b.km * 1000 / 7))); if (m.real) { gl.uniform1f(u.uLog, m.log); gl.uniform4fv(u.uMatA, m.a); gl.uniform4fv(u.uMatB, m.b); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, m.skins); gl.uniform1i(u.uSkins, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.foil); gl.uniform1i(u.uFoil, 2); }
    const n = Math.max(0.004, l - reach * 1.05), F = l + reach * 1.05; gl.uniform2f(u.uNear, (F + n) / (F - n), -2 * F * n / (F - n)); gl.uniformMatrix3fv(u.uAxes, false, axes); gl.uniformMatrix3fv(u.uLight, false, L); if (u.uTurn) gl.uniform2fv(u.uTurn, turn); gl.uniform1f(u.uUnit, unit_); gl.uniform3fv(u.uFrom, f); gl.uniform3fv(u.uSun, sun); gl.uniform1f(u.uDay, day); gl.uniform1f(u.uFoot, l / unit_ / e.focal);
    const earthy = near && best > 0.03, lit = earthy ? Math.max(0, 0.5 - 0.62 * dot(near.d, sun)) : 0, T = { Earth: [0.42, 0.55, 0.8], Jupiter: [0.75, 0.62, 0.48], Neptune: [0.4, 0.58, 0.75] }[near?.h.name] ?? [0.6, 0.55, 0.5]; gl.uniform3fv(u.uHome, near?.d ?? [0, 0, 1]); gl.uniform1f(u.uHomeR, earthy ? Math.max(0.001, Math.cos(Math.asin(Math.min(1, best)))) : 0); gl.uniform1f(u.uHomeLit, Math.min(1, best * best * 1.2) * lit); gl.uniform3fv(u.uHomeTone, T);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shade); gl.uniform1i(u.uDeep, 0); go(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.out); gl.blitFramebuffer(0, 0, e.W, e.H, 0, 0, e.W, e.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    e.toHdr(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(this.copy.p); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.copy.u.uSrc, 0); gl.uniform1f(this.copy.u.uShow, show); gl.bindVertexArray(e.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  async load() { this.fleet = { n: 0 }; await new Promise(r => setTimeout(r, 1200)); try { const buf = await (await fetch('data/sats.bin')).arrayBuffer(), gl = this.e.gl, vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 8), gl.STATIC_DRAW); [[1, gl.FLOAT, false, 0], [4, gl.UNSIGNED_SHORT, true, 4], [1, gl.UNSIGNED_SHORT, true, 12], [2, gl.UNSIGNED_BYTE, false, 14]].forEach(([n, t, norm, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 16, o); }); gl.bindVertexArray(this.e.none); this.fleet = { vao, n: (buf.byteLength - 8) / 16, at: new Float64Array(buf.slice(0, 8))[0] }; } catch (err) { console.warn('satellites', err); } }
  /** from: Earth's middle as the camera sees it, km. */
  swarm(from, sun, cam, ms, show) {
    if (!this.sats || show < 0.01) return; if (!this.fleet) { this.load(); return; } const s = this.fleet; if (!s.n) return; const e = this.e, gl = e.gl, u = e.use(this.sats, cam), jd = ms / 864e5 + 2440587.5; gl.uniform3fv(u.uFrom, from.map(v => v / RE)); gl.uniform3fv(u.uSun, sun); gl.uniform1f(u.uDays, jd - s.at); gl.uniform1f(u.uYear, (jd - 2451545) / 365.25 + 2000); gl.uniform1f(u.uShow, show); e.add(); gl.bindVertexArray(s.vao); gl.drawArrays(gl.POINTS, 0, s.n); gl.bindVertexArray(e.none); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}
