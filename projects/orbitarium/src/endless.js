// Beyond the reach of every catalogue: about a thousand light-years out the lists thin, and most of the galaxy's 200 billion
// stars have never been picked out one by one. Here each grows from nothing but its number, so the same number always gives
// the same star, in the same place, with the same planets. How many there are of each kind, and where, follows what surveys find.
import { rng } from './engine.js?v=cd27b04083';
import { prime } from './physics.js?v=67a626209c';

export const STARS = 2 ** 37, HOLES = 2 ** 35;      // 137 billion stars, 34 billion galaxies with a giant in the middle
const CODE = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', SHY = 300, PC = 8178;      // parsecs: nearer than SHY, real catalogues hold nearly every star
const write = n => { let s = ''; do { s = CODE[n % 32] + s; n = Math.floor(n / 32); } while (n); return s.padStart(8, '0').replace(/(.{4})$/, '-$1'); };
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
  const label = name ?? `FS ${write(n)}`;
  return { kind: 'star', i: 'e' + label, n, endless: true, seed: seed & 0x3fffffff | 1, hip: 0, name: '', desig: '', label, mag: shine + 5 * Math.log10(at.pc / 10) + fade, bv: Math.max(-0.3, Math.min(2, 8600 / T - 0.85)), teff: T, given: is, spect: spect || type(T) + Math.floor(next() * 10) + 'V', dist: at.pc, v: at.v, ra: (Math.atan2(at.v[1], at.v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(at.v[2]) * 57.29577951 };
}
/** The giant black hole of galaxy number n, far past the nearest few thousand that have been weighed. */
export function hole(n) {
  const seed = seedOf(n, 2), next = rng(seed), c = next() * 2 - 1, a = next() * 6.28318531, s = Math.sqrt(1 - c * c), v = [s * Math.cos(a), s * Math.sin(a), c], pc = 1.2e8 * (1 + 60 * next() ** 0.7);
  const mass = 10 ** Math.min(10.4, 6.1 + 2.1 * next() ** 1.7 + 0.45 * Math.abs(bell(next)) + (next() < 0.06 ? 1.2 : 0)), fed = next(), feeding = fed < 0.09, jet = next() < (feeding ? 0.12 : 0.05) ? 0.8 : 0;
  let z = 0, d = 0; while (d < pc && z < 8) { const h = 0.01; d += h / Math.sqrt(0.3 * (1 + z + h / 2) ** 3 + 0.7) * 299792.458 / 70 * 1e6; z += h; }
  return { kind: 'dso', type: 'bh', typeName: 'Black hole', id: `FH ${write(n)}`, n, endless: true, seed: seed & 0x3fffffff | 1, name: '', mag: null, dim: '', alt: '', extra: true, hole: true, v, ra: (a * 57.29577951 + 360) % 360, dec: Math.asin(c) * 57.29577951,
    deep: { pc, z, mass, puffy: feeding ? 0 : 0.045, thin: feeding ? 0.6 + 0.4 * next() : 0, jet, hot: 9000 + 4000 * next(), spin: 0.2 + 0.75 * next(), tilt: 15 + 65 * next(), turned: 360 * next(), foreign: 1, feed: feeding ? 'gas pouring in from its galaxy' : 'the little thin gas that reaches it', known: 'It is one of the billions no telescope has weighed. Everything about it is drawn from what is usual for such holes.' } };
}
/** The star waiting where nobody has listed one: the same for the same spot, always. */
export function here(ra, dec) {
  const i = Math.floor(ra * 3600), j = Math.floor((dec + 90) * 3600), n = (j * 1296000 + i) % STARS, r = (i + 0.5) / 3600, d = (j + 0.5) / 3600 - 90, D = Math.PI / 180, h = r / 15, two = v => String(Math.floor(v)).padStart(2, '0'), e = Math.abs(d);
  const v = [Math.cos(d * D) * Math.cos(r * D), Math.cos(d * D) * Math.sin(r * D), Math.sin(d * D)], pc = SHY * (1 + 25 * rng(seedOf(n, 3))() ** 2);
  return star(n, { pc, v }, `FS J${two(h)}${two(h * 60 % 60)}${(h * 3600 % 60).toFixed(1).padStart(4, '0')}${d < 0 ? '−' : '+'}${two(e)}${two(e * 60 % 60)}${two(e * 3600 % 60)}`);
}
/** "FS 03K7-Q2ZD" and "FH …" are addresses: whoever knows one can go back. */
export function named(q) {
  const m = q.trim().match(/^(FS|FH) ?([0-9A-Z]{1,5})-?([0-9A-Z]{4})$/i); if (m && !/U/i.test(m[2] + m[3])) { const n = read(m[2] + m[3]), far = m[1].toUpperCase() === 'FH'; return n < (far ? HOLES : STARS) ? far ? hole(n) : star(n) : null; }
  const j = q.trim().match(/^FS ?J(\d\d)(\d\d)(\d\d(?:\.\d)?)([+\-−])(\d\d)(\d\d)(\d\d)$/i); if (!j) return null;
  return here((+j[1] + j[2] / 60 + (+j[3] + 0.04) / 3600) * 15, (+j[5] + j[6] / 60 + (+j[7] + 0.5) / 3600) * (j[4] === '+' ? 1 : -1));
}
