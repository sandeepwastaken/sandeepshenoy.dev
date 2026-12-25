// What huge stars leave behind, and what still keeps it company: black holes and neutron stars held together with other stars,
// and once in a long while with planets too. The galaxy has some hundred million such holes and a billion neutron stars
// (Olejak+ 2020; Sartore+ 2010). Nearly all are dark and alone, so nearly none are known. Each here grows from its number.
import { rng } from './engine.js?v=8dbc65ad37';
import { companion, prime } from './physics.js?v=6eb61a9070';
import { word as spoken } from './names.js?v=d1a555749b';
import { matesOf } from './mates.js?v=0f56e19774';
import { otherSystem } from './system.js?v=db3936bdf3';

export const REMNANTS = 2 ** 30, EVERY = 8;      // every eighth is a black hole, the others are neutron stars
const J2000 = 2451545, SUN_KM = 695700, KINDS = [['dead', 0.3, 0.55], ['red', 0.56, 0.77], ['orange', 0.64, 0.82], ['sol', 0.76, 0.87], ['hot', 0.88, 0.9], ['big', 0.95, 0.93], ['neutron', 1, 1]];
const mixed = (n, k) => { let h = Math.imul(n ^ 0x51ed270b, 0x85ebca6b) ^ Math.imul(k + 0x3c6ef372, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
const chance = (n, k) => mixed(n, k) / 4294967296;
/** Only the outline of number n, cheap enough to look through millions: { hole, mate, worlds }. One hole in 16 keeps a companion, one neutron star in 12; one of either in 150 has planets. */
export function outline(n) {
  const hole = n % EVERY === 0, alone = chance(n, 1) > (hole ? 1 / 16 : 1 / 12); let mate = '';
  if (!alone) { const r = chance(n, 2); mate = KINDS.find(k => r < k[hole ? 1 : 2])[0]; }
  return { hole, mate, worlds: chance(n, 3) < (mate === 'hot' || mate === 'big' ? 1 / 3000 : 1 / 150) };
}
/** Number n, as something to visit. place: from endless.js, somewhere in the galaxy. */
export function remnant(n, place) {
  const o = outline(n), seed = mixed(n, 4) & 0x3fffffff | 1, next = rng(seed), at = place(next), bell = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next());
  const base = { kind: 'dso', id: `Caligo ${spoken(n)}`, n, kin: o, endless: true, extra: true, seed, name: '', mag: null, dim: '', alt: '', v: at.v, dist: at.pc, ra: (Math.atan2(at.v[1], at.v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(at.v[2]) * 57.29577951 };
  if (o.hole) return { ...base, type: 'bh', typeName: 'Black hole', hole: true, deep: { pc: at.pc, mass: +(5 + 9 * next() + (next() < 0.12 ? 20 * next() : 0)).toPrecision(3), dark: true, known: 'No catalogue lists it. It is one of about a hundred million that dead stars have left in the galaxy.' } };
  const p = o.mate === 'dead' ? 0.002 + 0.03 * next() ** 2 : o.mate ? 0.02 + 0.8 * next() : 0.1 * Math.exp(1.6 * Math.abs(bell())), old = o.mate === 'dead' ? 3e9 : 1e6 * (1 + 90 * next());
  return { ...base, type: 'ns', typeName: o.mate === 'dead' ? 'Millisecond pulsar' : 'Neutron star', deep: { pc: at.pc, p, pd: p / (2 * old * 3.156e7), sort: 'R', mass: +(1.3 + 0.5 * next() ** 2).toPrecision(3) } };
}
// Pulsars whose planets are really known (NASA Exoplanet Archive), by where they stand on the sky.
const KNOWN = [
  [195.0149, 12.6824, 'PSR B1257+12', [['b', 0.338, 0.02, 25.262, 0.19, 0, 50, null, 1994, 10], ['c', 1.91, 4.3, 66.5419, 0.36, 0.019, 53, null, 1992, 10], ['d', 1.8, 3.9, 98.2114, 0.46, 0.026, 47, null, 1992, 10]]],
  [245.9093, -26.5316, 'PSR B1620-26', [['b', 13.3, 795, null, 23, null, null, null, 2003, 10]], { M: 0.34, T: 25000, P: 191.443, e: 0.025 }],
  [259.7920, -14.6336, 'PSR J1719-1438', [['b', null, 383, 0.0907063, 0.0044, 0.06, null, null, 2011, 10]]]];
const knownOf = o => o.type === 'ns' && !o.endless && KNOWN.find(k => Math.abs(k[0] - o.ra) < 0.02 && Math.abs(k[1] - o.dec) < 0.02);
export const hasKnown = o => !!knownOf(o);
/** A dead or living star as a companion: what it is made to be. */
function body(kind, next) {
  if (kind === 'neutron') return Object.assign(companion({ known: [12 / SUN_KM, 6e5 + 6e5 * next(), 1.4] }), { spect: 'NS', neutron: true });
  if (kind === 'dead') { const M = 0.55 + 0.25 * next() ** 2, T = 5200 + 22000 * next() ** 2.5; return companion({ known: [0.0127 * Math.cbrt(0.6 / M) * Math.sqrt(1 - (M / 1.44) ** (4 / 3)) / 0.83, T, M] }); }
  if (kind === 'big') return companion({ known: [8 + 14 * next(), 4300 + 600 * next(), 1 + next()] });
  return prime({ red: 0.12 + 0.4 * next(), orange: 0.62 + 0.18 * next(), sol: 0.92 + 0.18 * next(), hot: 2.2 + 9 * next() ** 2 }[kind]);
}
/** Everything that circles it: { mates, bodies, … } like any other system, or null when it is alone. */
export function remnantFamily(o) {
  if (o.system !== undefined) return o.system; const real = knownOf(o), kin = o.kin; if (!real && !(kin?.mate || kin?.worlds)) return o.system = null;
  const hole = o.type === 'bh', M = o.deep.mass ?? 1.4, km = hole ? 2.95325 * M : o.deep.km ?? 12, next = rng((o.seed ?? 5) * 7919 + 3); next();
  const facts = Object.assign(companion({ known: [km / SUN_KM, hole ? 3000 : 8e5, M] }), { km, L: hole ? 1e-9 : 0.004, spect: hole ? 'BH' : 'NS', neutron: !hole }), name = real ? real[2] : o.id; o.dist ??= o.deep.pc;
  let mate = null, a = 0; const r = real?.[4];
  if (r) { mate = companion({ M: r.M, ember: true }); a = Math.cbrt((M + r.M) * (r.P / 365.25) ** 2); }
  else if (kin?.mate) { mate = body(kin.mate, next); a = Math.max(mate.R * 0.00465 * 3.2, (kin.mate === 'dead' || kin.mate === 'neutron' ? 0.006 : 0.03) * Math.exp(2.4 * next())); }
  const mates = mate && matesOf({ me: 'A', drawn: !real, s: { key: '', rows: [{ l: ['A'], r: ['B'], a_: a, P: r?.P ?? null, e: r?.e ?? 0, i: Math.acos(1 - 2 * next()) * 57.29578, O: next() * 360, om: next() * 360, T: J2000 - next() * 1e4, M: mate.M, made: mate }] } }, o, name, facts, [...o.v], o.seed ?? 5);
  const L = Math.max(mate?.L ?? 0, 0.002), w = [];
  if (real) w.push(...real[3]);
  else if (kin.worlds) {      // gathered from what the blast or a torn partner left lying about, well outside the pair
    let at = Math.max(a * 3.4, Math.sqrt(L) * (0.55 + 0.6 * next()), 0.02); for (let i = 1 + Math.floor(next() * 4); i > 0; i--) { const R = next() < 0.75 ? 0.5 + 1.1 * next() : 2 + 9 * next() ** 2; w.push([null, +R.toPrecision(3), +(R < 1.6 ? R ** 3.6 : R < 9 ? 2.7 * R ** 1.3 : 318).toPrecision(3), null, at, 0.03 * next(), null, Math.max(30, 278.5 * L ** 0.25 / Math.sqrt(at) * 0.93), null, -1]); at *= 1.4 + 0.7 * next(); }
  }
  const all = M + (mate?.M ?? 0); for (const x of w) x[3] ??= 365.25 * Math.sqrt(x[4] ** 3 / all);
  const sys = otherSystem({ n: name, s: [null, null, all], w: w.map((x, i) => [x[0] ?? 'bcdefghij'[i], ...x.slice(1)]), drawn: !real }, o, [...o.v], null, null, mates, facts);
  return Object.assign(sys, { remnant: hole ? 'hole' : 'neutron', hole: hole ? { facts } : null, lamp: mates?.stars.reduce((q, m) => !q || m.facts.L > q.facts.L ? m : q, null) ?? null });
}
