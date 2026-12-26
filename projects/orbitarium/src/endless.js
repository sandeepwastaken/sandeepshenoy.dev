// Beyond the reach of every catalogue: about a thousand light-years out the lists thin, and most of the galaxy's 200 billion
// stars have never been picked out one by one. Here each grows from nothing but its number, so the same number always gives
// the same star, in the same place, with the same planets. How many there are of each kind, and where, follows what surveys find.
import { anyBang } from './bangs.js?v=a8962b391b';
import { rng } from './engine.js?v=86b263817c';
import { here as realm, own } from './universe.js?v=0aa567a5f6';
import { word as spoken, unword, pair, unpair, weave, unweave } from './names.js?v=d1a555749b';
import { KINDS, WORDS, extras } from './kinds.js?v=a97022b44f';
import { remnant, REMNANTS } from './remnants.js?v=4d8b0b58fe';
import { prime, bright } from './physics.js?v=6eb61a9070';

export const STARS = 2 ** 37, HOLES = 2 ** 35;      // 137 billion stars, 34 billion galaxies with a giant in the middle
const CODE = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', SHY = 300, PC = 8178;      // parsecs: nearer than SHY, real catalogues hold nearly every star
const read = s => [...s.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1')].reduce((n, c) => n * 32 + CODE.indexOf(c), 0);
/** Neighboring numbers must give nothing alike. */
const stir = (lo, hi) => { let h = Math.imul(lo ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(hi + 0x3c6ef372, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
const seedOf = (n, kind) => stir(n % 4294967296 >>> 0, Math.floor(n / 4294967296) * 7 + kind);

// The galaxy's own axes on our sky: toward its middle, along its turning, and up out of its disc (J2000).
const MID = [-0.0548756, -0.8734371, -0.4838350], TURN = [0.4941094, -0.4448296, 0.7469822], UP = [-0.8676661, -0.1980764, 0.4559838];
const bell = next => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318531 * next());
/** Somewhere in the galaxy, as crowded as it really is there: a thin disc, a thick one, the bar and a sparse halo. */
function place(next) {
  for (let i = 0; i < 40; i++) {
    const kind = next(), a = next() * 6.28318531; let x, y, z;
    if (kind < 0.76 || kind < 0.88) { const thin = kind < 0.76, h = thin ? 2600 : 2000; const r = -h * Math.log((next() + 1e-9) * (next() + 1e-9)); if (r > 16000) continue; x = r * Math.cos(a); y = r * Math.sin(a); z = (thin ? 260 : 850) * Math.log(1 / (next() + 1e-9)) * (next() < 0.5 ? -1 : 1); }
    else if (kind < 0.993) { const l = 1900 * bell(next), w = 620 * bell(next); x = l * 0.89 - w * 0.45; y = l * 0.45 + w * 0.89; z = 420 * bell(next); }
    else { const r = 9000 * next() ** 1.6 + 500, c = next() * 2 - 1, s = Math.sqrt(1 - c * c); x = r * s * Math.cos(a); y = r * s * Math.sin(a); z = r * c; }
    const d = [PC - x, y, z - 20], far = Math.hypot(...d); if (far < SHY) continue;
    return { pc: far, v: [0, 1, 2].map(k => (d[0] * MID[k] + d[1] * TURN[k] + d[2] * UP[k]) / far) };
  }
  return { pc: 5000, v: [...MID] };
}
/** What it is: mostly small and red, some already dead, a few swollen in old age. [R, T, M], spectrum. */
function nature(next) {
  const t = next(), u = next();
  if (t < 0.0554) { const M = Math.max(0.45, Math.min(1.3, 0.6 + 0.09 * bell(next))), T = 4300 + 24000 * u ** 5; return { is: [0.0127 * Math.cbrt(0.6 / M) * Math.sqrt(Math.max(0.05, 1 - (M / 1.44) ** (4 / 3))) / 0.83, T, M], spect: 'DA' }; }
  if (t < 0.0614) { const M = 0.95 + 1.6 * u ** 2, clump = next() < 0.6, R = clump ? 9.5 + 3 * next() : 5 + 60 * next() ** 3.2; return { is: [R, (clump ? 4850 : 5100 - 640 * Math.log10(R / 3)) + 80 * bell(next), M], spect: 'K1III' }; }
  if (t < 0.06141) { const L = 10 ** (4.6 + 1.1 * u), hot = next() < 0.3, T = hot ? 9000 + 9000 * next() : 3450 + 500 * next(); return { is: [Math.sqrt(L) * (5772 / T) ** 2, T, 9 + 20 * u], spect: hot ? 'B8Ia' : 'M2Iab' }; }
  // Born by weight as Kroupa counted them; the heavy ones burn out before most of the galaxy's life has passed.
  let M; const k = next(); if (k < 0.43) M = 0.08 + 0.17 * next() ** 1.15; else if (k < 0.79) M = 0.25 + 0.3 * next() ** 1.25; else if (k < 0.915) M = 0.55 + 0.27 * next(); else if (k < 0.985) M = 0.82 + 0.26 * next(); else { M = 1.08 * (1 - next() * 0.99997) ** (-1 / 3.9); M = Math.min(M, 60); }
  const f = prime(M); return { is: [f.R * (1 + 0.04 * bell(next)), f.T, M], spect: '' };
}
const type = T => T > 30000 ? 'O' : T > 10000 ? 'B' : T > 7400 ? 'A' : T > 6000 ? 'F' : T > 5270 ? 'G' : T > 3900 ? 'K' : 'M';
/** Star number n. */
export function star(n, spot = null, name = null) {
  const seed = seedOf(n, 1), next = rng(seed), { is, spect } = nature(next), at = spot ?? place(next), [R, T] = is, L = R * R * (T / 5772) ** 4;
  const fade = Math.min(28, at.pc / 1000 * 0.9 * Math.exp(-Math.abs(at.v[0] * UP[0] + at.v[1] * UP[1] + at.v[2] * UP[2]) * 4) + 0.1), shine = 4.74 - 2.5 * Math.log10(L) + (T < 3900 ? 1.9 : T > 10000 ? 1.4 : 0.15);
  const label = name ?? pair(n);
  return { kind: 'star', i: 'e' + label, n, endless: true, realm: realm.name, seed: seed & 0x3fffffff | 1, hip: 0, name: '', desig: '', label, mag: shine + 5 * Math.log10(at.pc / 10) + fade, bv: Math.max(-0.3, Math.min(2, 8600 / T - 0.85)), teff: T, given: is, spect: spect || type(T) + Math.floor(next() * 10) + 'V', dist: at.pc, v: at.v, ra: (Math.atan2(at.v[1], at.v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(at.v[2]) * 57.29577951 };
}
/** The giant black hole of galaxy number n, far past the nearest few thousand that have been weighed. */
export function hole(n) {
  const seed = seedOf(n, 2), next = rng(seed), c = next() * 2 - 1, a = next() * 6.28318531, s = Math.sqrt(1 - c * c), v = [s * Math.cos(a), s * Math.sin(a), c], pc = 1.2e8 * (1 + 60 * next() ** 0.7);
  const mass = 10 ** Math.min(10.4, 6.1 + 2.1 * next() ** 1.7 + 0.45 * Math.abs(bell(next)) + (next() < 0.06 ? 1.2 : 0)), fed = next(), feeding = fed < 0.09, jet = next() < (feeding ? 0.12 : 0.05) ? 0.8 : 0;
  let z = 0, d = 0; while (d < pc && z < 8) { const h = 0.01; d += h / Math.sqrt(0.3 * (1 + z + h / 2) ** 3 + 0.7) * 299792.458 / 70 * 1e6; z += h; }
  return { kind: 'dso', type: 'bh', typeName: 'Black hole', id: `Umbra ${spoken(n)}`, n, endless: true, realm: realm.name, seed: seed & 0x3fffffff | 1, name: '', mag: null, dim: '', alt: '', extra: true, hole: true, v, ra: (a * 57.29577951 + 360) % 360, dec: Math.asin(c) * 57.29577951,
    deep: { pc, z, mass, puffy: feeding ? 0 : 0.045, thin: feeding ? 0.6 + 0.4 * next() : 0, jet, hot: 9000 + 4000 * next(), spin: 0.2 + 0.75 * next(), tilt: 15 + 65 * next(), turned: 360 * next(), foreign: 1, feed: feeding ? 'gas pouring in from its galaxy' : 'the little thin gas that reaches it', known: 'It is one of the billions no telescope has weighed. Everything about it is drawn from what is usual for such holes.' } };
}
export const dark = n => Object.assign(remnant(n, place), { realm: realm.name });
/** The star waiting where nobody has listed one: the same for the same spot, always. */
export function here(ra, dec) {
  const i = Math.floor(ra * 3600), j = Math.floor((dec + 90) * 3600), n = (j * 1296000 + i) % STARS, r = (i + 0.5) / 3600, d = (j + 0.5) / 3600 - 90, D = Math.PI / 180;
  const v = [Math.cos(d * D) * Math.cos(r * D), Math.cos(d * D) * Math.sin(r * D), Math.sin(d * D)], pc = SHY * (1 + 25 * rng(seedOf(n, 3))() ** 2);
  return star(n, { pc, v }, pair(j * 1296000 + i, '-'));
}
/* ---------- the stars around any place in the galaxy ---------- */
// By how bright they are (absolute magnitude), stars per cubic parsec near the Sun, how thick a layer they keep to, and how far off they are looked for.
export const LAYERS = [[-5, 9e-9, 70, 1900], [-3.5, 2e-7, 80, 1100], [-2, 1.1e-6, 100, 640], [-1, 5e-6, 140, 400], [0, 2.4e-5, 190, 250], [1, 8e-5, 230, 160], [2, 2.2e-4, 260, 100], [3, 4.6e-4, 280, 63], [4, 9e-4, 300, 40], [5.2, 2.2e-3, 300, 24], [7, 5e-3, 300, 11], [9, 9e-3, 300, 9], [11, 1.7e-2, 300, 9], [13, 1.9e-2, 300, 8]];
export const CENTER = MID.map((v, i) => v * PC - UP[i] * 20), AXES = { MID, TURN, UP }, RIM = 15000;
/** How crowded a place is (parsecs from the Sun), against here. */
export function crowding(p, thick) {
  const q = [0, 1, 2].map(k => p[k] - CENTER[k]), z = q[0] * UP[0] + q[1] * UP[1] + q[2] * UP[2], x = q[0] * MID[0] + q[1] * MID[1] + q[2] * MID[2], y = q[0] * TURN[0] + q[1] * TURN[1] + q[2] * TURN[2], r = Math.hypot(x, y);
  return Math.min(14, Math.exp((PC - r) / 2600) * Math.exp(-Math.abs(z) / thick) * (r > RIM ? Math.exp((RIM - r) / 700) : 1) + 40 * Math.exp(-(r * r / 1.7e6 + z * z / 2e5)));
}
/* ---------- nebulae nobody has listed ---------- */
const SOME = [['pillars', 22, 0.5, 3.2, 'Pillars of gas'], ['region', 40, 4, 26, 'Star-forming cloud'], ['globules', 52, 0.5, 2.4, 'Dark globules'], ['threads', 59, 14, 36, 'Supernova remnant'], ['vela', 65, 6, 16, 'Supernova remnant'], ['tycho', 70, 2, 5, 'Young supernova remnant'], ['bow', 78, 0.3, 1.2, 'Bow shock of a runaway star'], ['lobes', 84, 0.08, 0.3, 'Erupted shell of a dying star'], ['echo', 89, 0.8, 2, 'Light echo'], ['jets', 96, 0.3, 1.3, 'Jets of a newborn star'], ['arcs', 100, 6, 12, 'Supernova remnant']], WIDE = 420;
const TOLD = { pillars: 'Hot stars nearby are boiling this cloud away. Only its densest knots hold out, each sheltering a tower of gas behind it.', region: 'Stars are being born here. Their light has blown a hollow in the cloud and set its walls glowing.', globules: 'Small cold drops of dust, dark against the glow. Some of them are quietly collapsing into stars.', threads: 'A star exploded here tens of thousands of years ago. Only the folds of its blast still shine.', vela: 'The torn shell of a star that exploded, still spreading.', tycho: 'A star blew up here not long ago. Its insides are still rushing outward.', bow: 'A star thrown out of its home plows through the gas and pushes a wave ahead of itself.', lobes: 'A huge old star threw off part of itself in a great eruption, and lived.', echo: 'A star flared up, and the flash is still spreading through the dust around it.', jets: 'A star so young that it is hidden in its cocoon. It throws gas from both poles in bursts.', arcs: 'The shock of an old explosion, brightest along two opposite edges.' };
/** One of them: which square of the disc, and its number there. */
function smoke(i, j, q) {
  const next = rng(own(stir((i & 0xffff) << 16 | (j & 0xffff), 977 + q * 13))); next(); const x = (i + next()) * WIDE, y = (j + next()) * WIDE, z = 62 * bell(next), roll = next() * 100, [what, , a, b, typeName] = SOME.find(s => roll < s[1]), r = a * (b / a) ** next(), p = [0, 1, 2].map(k => CENTER[k] + MID[k] * x + TURN[k] * y + UP[k] * (z + 20)), pc = Math.hypot(...p), v = p.map(k => k / pc);
  const id = `Nubes ${spoken(weave([i, j, 0]) * 8n + BigInt(q))}`, luck = rng(own(stir((i & 0xffff) << 16 | (j & 0xffff), 7177 + q * 13))); luck();
  if (luck() < 0.035) { const { kind, bang, typeName, lead } = anyBang(luck); return { kind: 'dso', id, name: '', type: 'bang', typeName, what: kind, bang, endless: true, realm: realm.name, quiet: true, seed: Math.floor(luck() * 1e9) | 1, mag: null, dim: '', alt: '', also: [], extra: true, v, ra: (Math.atan2(v[1], v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(v[2]) * 57.29577951, wonder: { lead, more: [], made: 'No catalogue lists this. It was made up, and will always be found here, held in its last moment.' }, deep: { pc, r: 1e-9 } }; }
  if (luck() < 0.03) { const tail = luck() < 0.6, made = Math.floor(luck() * 1e9) | 1; return { kind: 'dso', id, name: '', type: 'won', typeName: tail ? 'Star with a tail' : 'Dust shells of two stars', what: tail ? 'tail' : 'shells', endless: true, realm: realm.name, seed: made, mag: null, dim: '', alt: '', also: [], extra: true, v, ra: (Math.atan2(v[1], v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(v[2]) * 57.29577951, wonder: { lead: tail ? 'An old, swollen star is losing its skin as it rushes along, and leaves it behind like a comet.' : 'Two huge stars swing past each other every few years, and each time their winds crash into a new shell of soot.', more: [], made: 'No catalogue lists this one. It was made up after the few that are known, and will always be found here.' }, deep: { pc, r: tail ? 2 + 3 * luck() : 0.2 + 0.3 * luck(), what: tail ? 'tail' : 'shells' } }; }
  return { kind: 'dso', id, name: '', type: 'won', typeName, what, endless: true, realm: realm.name, seed: Math.floor(next() * 1e9) | 1, mag: null, dim: '', alt: '', also: [], extra: true, v, ra: (Math.atan2(v[1], v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(v[2]) * 57.29577951, wonder: { lead: TOLD[what], more: [], made: 'No catalogue lists this one. It was made up from the kinds of clouds the galaxy is known to be full of, and will always be found here.' }, deep: { pc, r, what } };
}
// Sights the size of galaxies that few places have: black holes and jets that leave newborn stars behind them, rings, and worse.
const ODD = [['wake', 34, 14000, 40000, 'Black hole thrown out of its galaxy', 'A giant black hole was flung out of its galaxy and is plowing through the thin gas outside. Behind it that gas cools, and stars are born in a line.'], ['struck', 60, 4000, 9000, 'Galaxy lit by a jet', 'A black hole next door aimed its jet at this cloud, and squeezed it into newborn stars.'], ['hoag', 76, 14000, 26000, 'Ring galaxy', 'A heart of old stars, a gap, and a ring of young ones. Hardly one galaxy in a thousand looks like this.'], ['infinity', 84, 12000, 20000, 'Two galaxies, and a black hole between them', 'Two disc galaxies went right through each other, and each came out as a ring.'], ['teacup', 100, 9000, 15000, 'Quasar blowing a handle of gas', 'The quasar inside has blown a loop of glowing gas out of its galaxy.']];
export const ODDITIES = 2 ** 28;
/** Number n of them. */
export function oddity(n) {
  const seed = seedOf(n, 9), next = rng(seed), c = next() * 2 - 1, a = next() * 6.28318531, s = Math.sqrt(1 - c * c), v = [s * Math.cos(a), s * Math.sin(a), c], pc = 9e7 * (1 + 55 * next() ** 0.6), roll = next() * 100, [what, , r0, r1, typeName, lead] = ODD.find(x => roll < x[1]);
  return { kind: 'dso', id: `Mirum ${spoken(n)}`, n, name: '', type: 'won', typeName, what, endless: true, realm: realm.name, seed: seed & 0x3fffffff | 1, mag: null, dim: '', alt: '', also: [], extra: true, v, ra: (a * 57.29577951 + 360) % 360, dec: Math.asin(c) * 57.29577951, wonder: { lead, more: [], made: 'No catalogue lists this one. It was made up after the few that are known, and will always be found here.' }, deep: { pc, r: r0 * (r1 / r0) ** next(), what } };
}
const clouded = new Map();
/** Those around a place (parsecs from the Sun). */
export function nebulae(P) {
  const d = [0, 1, 2].map(k => P[k] - CENTER[k]), f = A => d[0] * A[0] + d[1] * A[1] + d[2] * A[2], I = Math.floor(f(MID) / WIDE), J = Math.floor(f(TURN) / WIDE), key = `${realm.name}/${I},${J}`; if (Math.abs(f(UP)) > 1500) return []; let out = clouded.get(key); if (out) return out; out = [];
  for (let i = I - 2; i <= I + 2; i++) for (let j = J - 2; j <= J + 2; j++) { const r = Math.hypot(i + 0.5, j + 0.5) * WIDE, n = 3.2 * Math.min(1.5, Math.exp((PC - r) / 4200)) * (r > 14500 ? 0.1 : 1), next = rng(own(stir((i & 0xffff) << 16 | (j & 0xffff), 4021))); let c = Math.floor(n + next()); for (let q = 0; q < Math.min(8, c); q++) { const o = smoke(i, j, q); if (!realm.ours || o.deep.pc > SHY) out.push(o); } }
  if (clouded.size > 40) clouded.clear(); clouded.set(key, out); return out;
}
const cellOf = (L, i, j, k) => own(stir(((i & 0xffff) << 16 | (j & 0xffff)) >>> 0, (k & 0xffff) * 16 + L + 11));
/** The stars of one cell: [x, y, z, absolute magnitude, color] each. Catalogues hold every star that shines past magnitude 8.5 here, so none of those are made up. */
export function cell(L, i, j, k, out = []) {
  const [M, many, thick, reach] = LAYERS[L], s = reach / 2, next = rng(cellOf(L, i, j, k)), mid = [(i + 0.5) * s, (j + 0.5) * s, (k + 0.5) * s], n = many * s ** 3 * crowding(mid, thick); let t = Math.exp(-Math.min(60, n)), c = 0, p = next(); while (p > t && c < 63) { p *= next(); c++; }
  for (let q = 0; q < c; q++) { const x = (i + next()) * s, y = (j + next()) * s, z = (k + next()) * s, m = M + (next() - 0.5) * (L < 3 ? 1.5 : 1), old = next(); if (realm.ours && m + 5 * Math.log10(Math.hypot(x, y, z) / 10 + 1e-9) < 8.5) continue; out.push([x, y, z, m, bright(m, old), L, i, j, k, q]); }
  return out;
}
/** One of them, as something to visit. */
export function local(row) {
  const [x, y, z, m, f, L, i, j, k, q] = row, pc = Math.hypot(x, y, z), seed = cellOf(L, i, j, k) + q * 7919;
  const o = star(0, { pc, v: [x / pc, y / pc, z / pc] }, `${spoken(weave([i, j, k]) * 14n + BigInt(L) + BigInt(row.off ?? 0) * 14n)} ${q + 1}`), R = f.R, T = f.T; let S = seed >>> 0;
  return Object.assign(o, { seed: (stir(S, 5) & 0x3fffffff) | 1, given: [R, T, f.M], teff: T, mag: m + 5 * Math.log10(pc / 10), spect: R > 4 && T < 6500 ? (T < 3900 ? 'M2III' : 'K1III') : type(T) + (S % 10) + (m < -4 ? 'Ia' : 'V'), bv: Math.max(-0.3, Math.min(2, 8600 / T - 0.85)) });
}
const pick = (L, i, j, k, q) => { const row = LAYERS[L] && cell(L, i, j, k).find(r => r[9] === q); return row ? local(row) : null; };
function fromCell(code, tail) { let n = read(code); const q = CODE.indexOf(tail[0].toUpperCase()) * 32 + CODE.indexOf(tail[1].toUpperCase()), k = n % 32768 - 16384; n = Math.floor(n / 32768); const j = n % 32768 - 16384; n = Math.floor(n / 32768); const i = n % 32768 - 16384, L = Math.floor(n / 32768); return pick(L, i, j, k, q); }
/** A galaxy on the simulated threads: which copy of the box it is in, and its number there. p: Mpc from here. */
export function island(tile, id, p, crowd, R, face) {
  const seed = own(stir(id, tile[0] * 73 + tile[1] * 1291 + tile[2] * 31337)), pc = Math.hypot(...p) * 1e6, v = p.map(x => x * 1e6 / pc), next = rng(seed);
  let z = 0, d = 0; while (d < pc && z < 40) { const h = 0.01 * (1 + z); d += h / Math.sqrt(0.3 * (1 + z + h / 2) ** 3 + 0.7) * 299792.458 / 70 * 1e6; z += h; }
  const recipe = KINDS[face.kind] ?? {}, { word, irregular, lenticular, ...shape } = recipe, kind = face.kind === 31 ? 'e' : lenticular ? 's0' : irregular ? 'i' : 's', vary = (v, k) => v * (1 + k * (next() - 0.5));
  const more = extras(kind, next, crowd), name = { e: 'Elliptical galaxy', s0: 'Lenticular galaxy', s: shape.tails ? 'Merging galaxies' : shape.ring ? 'Ring galaxy' : shape.wind ? 'Starburst galaxy' : shape.bar ? 'Barred spiral galaxy' : 'Spiral galaxy', i: 'Irregular galaxy' }[kind];
  for (const [k, most] of [['pitch', 0.35], ['wave', 0.2], ['bar', 0.3], ['bulge', 0.5], ['star', 0.5], ['dust', 0.6], ['ring', 0.15]]) if (shape[k]) shape[k] = vary(shape[k], most); if (shape.wave > 1) shape.wave = 1;
  return { kind: 'dso', id: spoken(weave(tile) * 262144n + BigInt(id)), name: '', type: kind, typeName: name, endless: true, realm: realm.name, seed: seed & 0x3fffffff | 1, mag: null, dim: '', alt: '', extra: true, v, ra: (Math.atan2(v[1], v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(v[2]) * 57.29577951, web: { tile, id }, pole: face.pole, crowd, words: [word, ...Object.keys(more).map(k => WORDS[k])].filter(Boolean).join(' '),
    deep: { pc, z, r: R * 1000, guessed: true, ...shape, ...more, ...(kind === 'e' ? { core: 0.05 + 0.03 * next(), flat: 0.6 + 0.38 * next(), swarm: 400 } : {}) } };
}
/** A name is an address: whoever knows one can go back. One word is a galaxy, a word and a number a star, two words a star farther
 * off, two with a dash between them a spot of the sky, and Umbra before a word a black hole. */
export function called(q) {
  q = q.trim().replace(/[‐‑–]/g, '-'); let m; if ((m = q.match(/^nubes (\S+)$/i))) { const n = unword(m[1]); if (n === null) return null; const [i, j, z] = unweave(n / 8n); return z || Math.hypot(i, j) > 60 ? null : smoke(i, j, Number(n % 8n)); }
  if ((m = q.match(/^mirum (\S+)$/i))) { const n = unword(m[1]); return n !== null && n < BigInt(ODDITIES) ? oddity(Number(n)) : null; }
  if ((m = q.match(/^caligo (\S+)$/i))) { const n = unword(m[1]); return n !== null && n < BigInt(REMNANTS) ? dark(Number(n)) : null; }
  if ((m = q.match(/^umbra (\S+)$/i))) { const n = unword(m[1]); return n !== null && n < BigInt(HOLES) ? hole(Number(n)) : null; }
  if ((m = q.match(/^(\S+) (\d{1,2})$/))) { const n = unword(m[1]); if (n === null) return null; const at = unweave(n / 14n); return at.some(v => Math.abs(v) > 16383) ? null : pick(Number(n % 14n), ...at, m[2] - 1); }
  if ((m = q.match(/^([^\s-]+)-([^\s-]+)$/))) { const n = unpair(m[1], m[2]); if (n === null || n >= 648000n * 1296000n) return null; const v = Number(n); return here((v % 1296000 + 0.5) / 3600, (Math.floor(v / 1296000) + 0.5) / 3600 - 90); }
  if ((m = q.match(/^(\S+) (\S+)$/))) { const n = unpair(m[1], m[2]); return n !== null && n < BigInt(STARS) ? star(Number(n)) : null; }
  const n = /^\S+$/.test(q) ? unword(q) : null; if (n === null) return null; const t = unweave(n / 262144n); return t.some(v => Math.abs(v) > 63) ? null : atlas?.(t, Number(n % 262144n)) ?? null;
}
/** Addresses as they were written before things had names. */
export let atlas = null; export const chart = f => { atlas = f; };      // knows where the galaxies of the threads are, once they are loaded
export function named(q) {
  const l = q.trim().match(/^FL ?([0-9A-Z]{6,12})-([0-9A-Z]{2})$/i); if (l && !/U/i.test(l[1] + l[2])) return fromCell(l[1], l[2]);
  const g = q.trim().match(/^FG ?([0-9A-Z]{1,6})-?([0-9A-Z]{4})$/i); if (g && !/U/i.test(g[1] + g[2])) { const n = read(g[1] + g[2]), t = Math.floor(n / 262144); return atlas?.([Math.floor(t / 16384) - 64, Math.floor(t / 128) % 128 - 64, t % 128 - 64], n % 262144) ?? null; }
  const m = q.trim().match(/^(FS|FH) ?([0-9A-Z]{1,5})-?([0-9A-Z]{4})$/i); if (m && !/U/i.test(m[2] + m[3])) { const n = read(m[2] + m[3]), far = m[1].toUpperCase() === 'FH'; return n < (far ? HOLES : STARS) ? far ? hole(n) : star(n) : null; }
  const j = q.trim().match(/^FS ?J(\d\d)(\d\d)(\d\d(?:\.\d)?)([+\-−])(\d\d)(\d\d)(\d\d)$/i); if (!j) return null;
  return here((+j[1] + j[2] / 60 + (+j[3] + 0.04) / 3600) * 15, (+j[5] + j[6] / 60 + (+j[7] + 0.5) / 3600) * (j[4] === '+' ? 1 : -1));
}
