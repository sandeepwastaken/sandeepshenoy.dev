// Moons of other stars' planets. None is surely known yet, so they are drawn from what our own giants keep, from how
// moons form (Canup & Ward 2006), and from how far out a planet can hold on to one (Domingos+ 2006). Also the
// lumpy shapes of the small ones: below a few hundred kilometers rock is stronger than its own weight, and stays as it broke.
import { rockyChem } from './chem.js?v=5c4b3de096';
import { rng, cross, unit } from './engine.js?v=86b263817c';

const AU = 149597870.7, EARTH_KM = 6371;
const roman = n => [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((s, [v, c]) => { while (n >= v) { s += c; n -= v; } return s; }, ''), ROMAN = Array.from({ length: 16 }, (_, i) => roman(i + 1));
/** How many crumbs circle a giant far out. Every giant that was searched well turned out to have a crowd of them: Saturn 274
 * moons in all, Jupiter 97, Uranus 29, Neptune 16. They need room, which a planet close to its star does not have. */
const crowd = (R, hill, luck) => R < 1.75 ? 0 : Math.min(420, Math.floor((R > 5.5 ? 150 : 22) * (hill / (R > 5.5 ? 5.8e7 : 9e7)) ** 0.8 * Math.exp((R > 5.5 ? 0.6 : 0.45) * luck)));
/** Smaller than this in radius (km), a moon is a lump. */
const ROUND = 210;
// The two that astronomers have argued over: [size in Earths, distance in km, what is said].
const SUSPECTED = { 'Kepler-1625 b': [4.9, 3.0e6, 'Hubble saw a hint of it in 2017; later studies doubt it is there'], 'Kepler-1708 b': [2.6, 8.8e5, 'Kepler saw a hint of it, reported in 2022; later studies doubt it is there'] };
// Captured rock: near black, rusty, gray, olive.
const LUMP = [[0.15, 0.135, 0.125], [0.25, 0.165, 0.115], [0.27, 0.255, 0.235], [0.2, 0.185, 0.14], [0.33, 0.295, 0.255]];

/** planet: a body from system.js. M: what it circles, in Suns. looks: how a round world of some size and warmth looks. */
export function moonsOf(planet, M, star, looks) {
  const next = rng((planet.seed * 104729 + 77) | 0), bell = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next()); for (let i = 0; i < 3; i++) next();
  const { R, T, km, name, short } = planet, mass = planet.mass ?? (R < 1.6 ? R ** 3.6 : R < 9 ? 2.7 * R ** 1.3 : 318), told = SUSPECTED[name];
  const hill = planet.a * (1 - planet.e) * AU * Math.cbrt(mass / (3 * M * 332946)), edge = 0.42 * hill, icy = T < 190, list = [];
  if (edge < 3.4 * km && !told) return [];                                           // too close in: the star would pull them away
  // Closer than the Roche limit a round moon, held together by its own weight alone, is pulled to pieces; a lump is solid
  // rock and may come closer. Then tides: each moon raises a bulge that drags it in or drives it off, the faster the
  // nearer and heavier it is. Only those that last a billion years are kept (Barnes & O'Brien 2002).
  const thick = (icy ? 0.35 : 0.6), tight = km * Math.cbrt(mass / R ** 3 / thick), soft = R < 1.75 ? 0.008 : R < 5.5 ? 3e-5 : 2.5e-6;
  const lasts = (r, a) => { const k = (r < ROUND ? 1.26 : 2.44) * tight; return (a * 1e3) ** 6.5 - (k * 1e3) ** 6.5 > 19.5 * soft * (km * 1e3) ** 5 * thick * (r / EARTH_KM) ** 3 * 5.972e24 * Math.sqrt(6.674e-11 / (mass * 5.972e24)) * 3.2e16; };
  const put = (r, a, sort, e = 0, tip = 0) => { if (a < edge * 1.02 && (sort === 'big' && told || a * (1 - e) > (r < ROUND ? 1.45 : 2.6) * tight && lasts(r, a)) && !list.some(m => m.sort !== 'far' && sort !== 'far' && Math.abs(Math.log(m.a / a)) < 0.16 * Math.min(1, (m.r + r) / 900 + 0.35))) list.push({ r, a, sort, e, tip }); };
  if (told) put(told[0] * EARTH_KM, told[1], 'big');
  // A disc of leftovers round a young giant turns into a family of moons, about a ten-thousandth of its weight all told.
  else if (R >= 1.75) {
    const n = R > 5.5 ? 1 + Math.floor(next() * 6) : Math.floor(next() * 4.2), all = mass * 1e-4 * Math.exp(bell() * 0.7), share = Array.from({ length: n }, () => 0.06 + next() ** 2), sum = share.reduce((a, b) => a + b, 0); let a = km * (4.2 + 3.5 * next());
    for (const s of share) { const m = all * s / sum, r = EARTH_KM * Math.cbrt(m * 5.51 / (icy ? 1.9 : 3.2)); put(Math.max(70, Math.min(r, 0.22 * km)), a, 'big', 0.01 * next(), 0.02 * bell()); a *= 1.45 + 0.75 * next(); }
  } else if (R > 0.45 && next() < 0.34) put(km * (0.14 + 0.2 * next()), Math.min(edge * 0.8, km * (12 + 50 * next())), 'big', 0.05 * next(), 0.09 * bell());      // knocked off in a crash, as ours was
  // Rubble: shepherds close in, and wanderers caught far out, on tipped, drawn-out paths, often going backwards.
  const inner = R > 5.5 ? Math.floor(next() * 3.4) : next() < 0.22 ? 1 : 0; for (let i = 0; i < inner; i++) put(9 + 110 * next() ** 2, km * (planet.rings ? planet.rings[1] * (1.02 + 0.25 * next()) : 1.9 + 1.6 * next()), 'near', 0.004, 0.01 * bell());
  const far = R > 5.5 ? Math.floor(next() * 5.5) : R > 1.75 ? Math.floor(next() * 2.6) : next() < 0.3 ? 1 + Math.floor(next() * 2) : 0;
  for (let i = 0; i < far; i++) put(5 + 105 * next() ** 2.4, Math.max(km * 5, edge * (0.2 + 0.7 * next())), 'far', 0.08 + 0.35 * next(), next() < 0.55 ? 2.4 + 0.5 * bell() * 0.4 : 0.6 * next());
  list.sort((p, q) => p.a - q.a);
  const pole = planet.pole, side = unit(cross(pole, Math.abs(pole[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), front = cross(pole, side);
  const known = list.slice(0, 14).map((m, k) => {
    const seed = Math.floor(next() * 1e6) + 11, node = next() * 6.283, x = side.map((v, i) => v * Math.cos(node) + front[i] * Math.sin(node)), y0 = cross(pole, x), z = unit(pole.map((v, i) => v * Math.cos(m.tip) + y0[i] * Math.sin(m.tip))), y = cross(z, x), r = m.r / EARTH_KM, lump = m.r < ROUND;
    const weight = r ** 3 * thick, P = 365.25 * Math.sqrt((m.a / AU) ** 3 / (mass / 332946)), hot = !lump && k === 0 && m.sort === 'big' && list.length > 2 && next() < 0.45;
    const face = lump ? { kind: 'rock', craters: 1, tint: LUMP[Math.floor(next() * LUMP.length)].map(v => v * (icy && next() < 0.3 ? 1.6 : 1)), say: '', lump: seed }
      : told ? looks(r, T, next, name + ' i', star)
      // Squeezed and stretched by its planet and its sisters, the innermost can melt inside, like Io.
      : hot ? { kind: 'rock', craters: 0.05, tint: [1, 1, 1], volcanic: true, chem: { ...rockyChem(Math.max(r, 0.05), weight, T, { T: star.T }, `${name} ${ROMAN[k]}`, 'bare'), ground: ['sulfur', 'basalt'], air: [], thin: 'only a breath of sulfur dioxide from its volcanoes' }, say: 'drawn here like Io: kneaded by its planet’s pull until it melts inside', crust: { tone: [0.62, 0.5, 0.16], other: [0.34, 0.16, 0.06], grain: 0.8, molten: 0.02 + 0.05 * next() }, lava: 0.35 }
      : r > 0.25 ? looks(r, T, next, `${name} ${ROMAN[k]}`, { T: star.T, locked: false, M: weight }) : { ...looks(Math.min(r, 0.3), icy ? T : 360, next, `${name} ${ROMAN[k]}`, { T: star.T, locked: false, M: weight, bare: true }), sky: null, haze: null, cloud: null, craters: icy ? 0.25 + 0.7 * next() : 1 };
    return { name: told ? `${name} i` : `${name} ${ROMAN[k]}`, short: told ? `${short} i` : `${short} ${ROMAN[k]}`, of: name, parent: planet, exo: true, told: told?.[2], km: m.r, R: r, mass: weight, P, a: m.a / AU, e: m.e, T, year: planet.year, x, y, z, turn: next() * 6.283, start: next(), seed, wild: m.sort === 'far', back: m.tip > 1.57, ...face, p: [0, 0, 0], frame: null, pole: z };
  });
  // The crowd rolls its own dice, so the moons above stay as they were. Crumbs come in families: pieces of one caught
  // rock, broken by a crash, that still share its path. Many small ones for each large one.
  const die = rng((planet.seed * 7907 + 1313) | 0), curve = () => Math.sqrt(-2 * Math.log(die() + 1e-9)) * Math.cos(6.28318 * die()); die(); die(); const total = told ? 0 : crowd(R, hill, Math.max(-2.2, Math.min(2.2, curve())));
  if (total < 1) return known; const kin = Array.from({ length: 3 + Math.floor(die() * 7) }, () => { const back = die() < 0.68; return { a: edge * (back ? 0.32 + 0.6 * die() : 0.22 + 0.42 * die()), e: 0.1 + 0.3 * die(), tip: back ? 2.45 + 0.55 * die() : 0.5 + 0.35 * die(), w: 0.15 + die() ** 2, tint: LUMP[Math.floor(die() * LUMP.length)] }; }), heft = kin.reduce((n, f) => n + f.w, 0);
  for (let i = 0; i < total; i++) {
    let t = die() * heft; const f = kin.find(f => (t -= f.w) <= 0) ?? kin[0], stray = die() < 0.2, a = Math.min(edge, f.a * Math.exp((stray ? 0.2 : 0.035) * curve())), e = Math.min(0.62, Math.max(0.02, f.e + (stray ? 0.12 : 0.035) * curve())), tip = f.tip + (stray ? 0.2 : 0.03) * curve(), km_ = Math.min(60, 1.4 * (1 - die()) ** -0.42);
    if (a * (1 - e) < km * 4) continue; const k = known.length, node = die() * 6.283, x = side.map((v, i) => v * Math.cos(node) + front[i] * Math.sin(node)), y0 = cross(pole, x), z = unit(pole.map((v, i) => v * Math.cos(tip) + y0[i] * Math.sin(tip))), r = km_ / EARTH_KM, seed = Math.floor(die() * 1e6) + 11, shade = 0.85 + 0.3 * die();
    known.push({ name: `${name} ${roman(k + 1)}`, short: `${short} ${roman(k + 1)}`, of: name, parent: planet, exo: true, mini: true, km: km_, R: r, mass: r ** 3 * thick, P: 365.25 * Math.sqrt((a / AU) ** 3 / (mass / 332946)), a: a / AU, e, T, year: planet.year, x, y: cross(z, x), z, turn: die() * 6.283, start: die(), seed, wild: true, back: tip > 1.57, kind: 'rock', craters: 1, tint: f.tint.map(v => v * shade), say: '', lump: seed, p: [0, 0, 0], frame: null, pole: z });
  }
  return known;
}

/** The shape of a lump: how far its ground lies from its middle, and which way that ground faces, for every direction.
 * Built the way they are made: a few pieces settled together, flattened where other pieces broke away, then struck again and again. */
export function lumpShape(seed, form) {
  const next = rng(seed * 7919 + 3), W = 512, H = 256, dir = () => { const z = next() * 2 - 1, a = next() * 6.283, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; }, double = next() < 0.16;
  // The long axis lies along x, which is the end it turns to its planet.
  const balls = double ? [[0.42, 0.02, 0, 0.56], [-0.46, -0.04, 0.03, 0.48]] : [[0, 0, 0, 0.66 + 0.12 * next()]];
  if (!double) for (let i = 2 + Math.floor(next() * 3); i > 0; i--) { const d = dir(), l = 0.16 + 0.2 * next(); balls.push([d[0] * l * 1.5, d[1] * l, d[2] * l * 0.7, 0.42 + 0.2 * next()]); }
  if (form?.balls) balls.splice(0, 99, ...form.balls);
  const flats = Array.from({ length: form ? form.bare ? 0 : 6 + Math.floor(next() * 4) : 7 + Math.floor(next() * 8) }, () => [...dir(), form ? 0.66 + 0.3 * next() : 0.52 + 0.34 * next() ** 0.7]);
  // Many small strikes for every large one, as on every old surface; the oldest are worn almost flat.
  const pits = Array.from({ length: 900 }, (_, i) => { const w = i < 2 ? 0.4 + 0.3 * next() : Math.min(0.34, 0.016 * (1 - next()) ** -0.62), fresh = (0.15 + 0.85 * next() ** 1.7) * (form?.calm ?? 1); return [...dir(), w, w * (0.2 + 0.12 * next()) * fresh, 0.82 + 0.3 * next()]; });
  if (form?.pit) { const [x, y, z, w] = form.pit, l = Math.hypot(x, y, z); pits.unshift([x / l, y / l, z / l, w, w * 0.28, 1]); }
  const at = (x, y, z) => {
    let r = 0;
    for (const [a, b, c, q] of balls) { const t = x * a + y * b + z * c, D = q * q - a * a - b * b - c * c + t * t; if (D <= 0) continue; const v = t + Math.sqrt(D), k = 0.09, h = Math.max(k - Math.abs(r - v), 0) / k; r = Math.max(r, v) + h * h * k * 0.25; }
    r = Math.max(r, form ? 0.1 : 0.2);
    for (const [a, b, c, q] of flats) { const t = x * a + y * b + z * c; if (t < 0.3) continue; const v = q / t, k = 0.05, h = Math.max(k - Math.abs(r - v), 0) / k; r = Math.min(r, v) - h * h * k * 0.25; }
    return r;
  };
  const far = new Float32Array(W * H), out = new Float32Array(W * H * 4); let most = 0;
  const spot = (i, j) => { const a = ((i + 0.5) / W - 0.5) * 6.2831853, b = (0.5 - (j + 0.5) / H) * Math.PI; return [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) far[j * W + i] = at(...spot(i, j));
  // Each strike is stamped only where it reaches.
  for (const [a, b, c, w, deep, round] of pits) {
    const lat = Math.asin(c), lon = Math.atan2(b, a), reach = Math.min(3, w * 1.75), j0 = Math.max(0, Math.floor((0.5 - (lat + reach) / Math.PI) * H)), j1 = Math.min(H - 1, Math.ceil((0.5 - (lat - reach) / Math.PI) * H)), level = at(a, b, c);
    for (let j = j0; j <= j1; j++) {
      const y = (0.5 - (j + 0.5) / H) * Math.PI, cy = Math.cos(y), sy = Math.sin(y), k = (Math.cos(reach) - sy * c) / Math.max(1e-6, cy * Math.cos(lat)), half = k <= -1 ? W >> 1 : k >= 1 ? 1 : Math.ceil(Math.acos(k) / 6.2831853 * W) + 1, mid = Math.floor((lon / 6.2831853 + 0.5) * W);
      for (let q = -half; q < (half >= W >> 1 ? half : half + 1); q++) {
        const i = (mid + q + W * 2) % W, x = ((i + 0.5) / W - 0.5) * 6.2831853, t = cy * Math.cos(lat) * Math.cos(x - lon) + sy * c, u = Math.acos(Math.min(1, t)) / w; if (u > 1.75) continue;
        far[j * W + i] += level * (u < 1 ? deep * (Math.max(u ** (2 * round), 0.1) * 1.2 - 1) : deep * 0.2 * Math.exp(-(u - 1) * 5) - deep * 0.2 * Math.exp(-3.75));
      }
    }
  }
  for (const v of far) if (v > most) most = v;
  const ground_ = (i, j) => { if (j < 0) { j = -1 - j; i += W / 2; } else if (j >= H) { j = 2 * H - 1 - j; i += W / 2; } i = (i + W) % W; const d = spot(i, j), l = far[j * W + i]; return [d[0] * l, d[1] * l, d[2] * l]; }, less = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  for (let j = 0; j < H; j++) { const wide = Math.max(1, Math.min(W / 8, Math.round(0.8 / Math.max(0.02, Math.cos((0.5 - (j + 0.5) / H) * Math.PI))))); for (let i = 0; i < W; i++) out.set([...unit(cross(less(ground_(i + wide, j), ground_(i - wide, j)), less(ground_(i, j - 1), ground_(i, j + 1)))), far[j * W + i] / most * 0.998], (j * W + i) * 4); }
  return { width: W, height: H, data: out };
}
