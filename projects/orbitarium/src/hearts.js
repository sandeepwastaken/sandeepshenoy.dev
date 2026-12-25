// The giant black holes in the middles of galaxies: how each one is fed, which decides how it looks, and the galaxy round it.
// No two are fed alike. Most are starved. Many keep a cool, far-off ring of gas whose inside has thinned to a hot haze, as
// astronomers find in about two galaxies in five (Ho 2008). A few are fed well, and shine.
import { rng } from './engine.js?v=8dbc65ad37';
import { KINDS, PICK, extras, WORDS } from './kinds.js?v=a97022b44f';
import { seedOf, comoving } from './identify.js?v=c97d9b8c9a';

const list = s => new Set(s.split(' ').map(n => /^\d/.test(n) ? 'NGC ' + n : n.replace('_', ' ')));
/** Seen to be feeding well: Seyfert galaxies and strong radio galaxies. */
const FED = list('1068 1194 1320 1358 1386 1667 2110 2273 2960 3081 3227 3393 3516 3783 4051 4151 4388 4507 4593 5252 5273 5283 5495 5548 5695 5728 5765B 6323 6814 7469 7682 M_51 M_77 M_88 M_106 IC_1481 IC_2560 Cygnus_A UGC_3789 ESO_558-009');
/** Seen to live on scraps, with the inside of their disc gone: the faint "liners". */
const CUT = list('315 1052 1961 3998 4036 4143 4203 4261 4278 4579 5005 5077 6251 6500 7052 M_58 M_81 M_84 M_94 M_104');
const round = /^(s|e|i|sd|s0|g)$/, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** How a hole is fed: 'bare' (next to nothing falls in), 'haze' (thin hot gas), 'cut' (a cool ring round a hot haze) or 'fed'. Its gas is laid out here, once. */
export function mealOf(o, seed) {
  const d = o.deep; if (d.meal) return d.meal; const lit = !d.dark && !d.jetOnly && (d.thin ?? (d.puffy ? 0 : 1)) > 0, mass = d.mass ?? d.typical ?? 5e8;
  if (d.dark) return d.meal = 'bare'; if (d.radio || d.jetOnly || mass < 1e5) return d.meal = lit ? 'fed' : 'haze';
  const id = (o.inside?.id ?? o.id).replace(/\*$/, ''), next = rng(Math.imul(seed, 7919) ^ 0x51ed), roll = next(), scraps = /^Radio/.test(o.typeName) && roll < 0.45;
  const meal = d.meal = FED.has(id) ? 'fed' : CUT.has(id) || lit && scraps ? 'cut' : lit ? 'fed' : roll < 0.17 ? 'bare' : roll < 0.4 ? 'haze' : 'cut', a = next(), b = next(), c = next(), e = next(), f = next(), g = next(), h = next(), k = next();
  const said = d.feed && !/^(the little|a little|gas pouring)/.test(d.feed) ? d.feed : null, amber = [1, 0.6 + 0.12 * b, 0.3 + 0.2 * b], pale = [0.7 + 0.2 * b, 0.82, 1];
  Object.assign(d, meal === 'bare' ? { thin: 0, puffy: 0.004 + 0.014 * a, feed: said ?? 'the last wisps of gas that reach it' }
    : meal === 'haze' ? { thin: 0, puffy: 0.12 + 0.55 * a, feed: said ?? 'the little thin gas that reaches it' }
    : meal === 'cut' ? { thin: 0.35 + 0.5 * a, puffy: 0.03 + 0.1 * c, gap: 9 + 13 * e, outer: 34 + 26 * f, share: 0.5 + 0.2 * g, feed: said ?? 'scraps of gas from its galaxy' }
    : { thin: d.thin > 0 ? d.thin : 0.6 + 0.4 * a, puffy: 0, outer: d.outer ?? 20 + 32 * b * (0.5 + 0.5 * c), share: 0.62 + 0.6 * e, feed: said ?? 'gas pouring in from its galaxy' });
  d.look = { fat: meal === 'cut' ? 0.3 + 0.2 * h : 0.13 + 0.5 * h * h, tone: c < 0.55 ? amber : pale, high: meal === 'cut' ? 0.05 + 0.04 * h : 0.055 + 0.085 * h ** 1.5,
    // Gas that comes in askew only settles near the hole; farther out its disc stays bent. Passing stars and its own weight raise arms and open lanes.
    warp: [f < 0.3 ? 0.02 : 0.05 + 0.27 * g, 0.4 + 1.7 * k], arms: [1 + Math.floor(3 * k), h < 0.3 ? 0.08 : 0.2 + 0.7 * b, 0.9 + 2.6 * a], wind: 0.5 + 2.4 * g, clump: 0.65 + 1.1 * c, lane: k < 0.4 ? [0.3 + 0.35 * a, 0.05 + 0.07 * b, 0.6 + 0.4 * c] : [0.5, 0.1, 0] };
  return meal;
}
export const MEALS = { bare: ['Starved', 'next to nothing falls in'], haze: ['Barely feeding', 'on thin hot gas that hardly shines'], cut: ['Living on scraps', 'the inside of its disc has boiled away to a haze'], fed: ['Actively feeding', 'its disc is full and shines'] };

const angle = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), KNOWN = { 'NGC 1277': { r: 4600, type: 's0' }, 'NGC 1271': { r: 5200, type: 's0' }, 'NGC 4486B': { r: 1700, type: 'e' }, 'NGC 4151': { type: 's' }, 'NGC 1961': { r: 34000, type: 's' } };
/** The galaxy a giant black hole sits in the middle of: the one that is listed there, or one drawn to suit it. Null for the small holes stars leave behind. */
export function homeOf(o, cat) {
  if (o.home !== undefined) return o.home; if (o.kind !== 'dso' || o.type !== 'bh' && o.type !== 'qso' || !o.deep) return null; if (o.inside) return o.home = o.inside;
  const d = o.deep, pc = d.pc ??= comoving(d.z), v = [...o.v], mass = d.mass ?? d.typical ?? 5e8; if (!(pc > 2e5) || d.lost) return o.home = null;
  for (const g of cat?.dsos ?? []) {
    if (!round.test(g.type) || !g.deep?.r || !g.deep.pc) continue; const off = angle(g.v, v);
    // A small hole seen against a galaxy is somewhere in it.
    if (mass < 1e5 ? off < g.deep.r / g.deep.pc : off < 4e-4) { if (mass < 1e5) { d.pc = g.deep.pc; return o.home = null; } if (g.id !== 'M 87') g.heart ??= o; return o.home = g; }
  }
  if (mass < 1e5) return o.home = null;
  const id = o.id.replace(/\*$/, ''), seed = o.seed ?? seedOf(o.id) % 99991 + 1, next = rng(Math.imul(seed, 31) ^ 0x2f6b), meal = mealOf(o, seed), said = KNOWN[id] ?? {}, a = next(), b = next(), c = next(), crash = meal === 'fed' && a < 0.16, heavy = mass > 5e8;
  const type = said.type ?? (crash ? 's' : heavy ? b < 0.85 ? 'e' : 's0' : meal === 'fed' ? b < 0.75 ? 's' : 's0' : b < 0.35 ? 's' : b < 0.7 ? 's0' : 'e'), spiral = type === 's';
  let n = crash ? 13 : PICK[Math.floor(next() * PICK.length)]; if (KINDS[n].irregular || !crash && n === 13) n = 1; const { word, irregular, lenticular, ...shape } = spiral ? KINDS[n] : type === 's0' ? KINDS[10] : {};
  const more = extras(type, next, heavy ? 0.7 : 0.3), r = said.r ?? (spiral ? clamp(15000 * (mass / 2.2e7) ** 0.4, 7000, 32000) : clamp(12000 * (mass / 1.8e8) ** 0.5, 4500, 46000)) * (0.8 + 0.4 * c); if (type === 'e' && d.jet) more.lobes ??= 2.5 + 4 * c;
  const g = { kind: 'dso', id: id === o.id ? `${id}’s galaxy` : id, name: '', type, typeName: crash ? 'Merging galaxies' : { e: 'Elliptical galaxy', s0: 'Lenticular galaxy', s: shape.bar ? 'Barred spiral galaxy' : 'Spiral galaxy' }[type], extra: true, nest: o, heart: o, seed: Math.imul(seed, 131) & 0x3fffffff | 1, mag: null, dim: '', alt: '', v: o.v, ra: o.ra, dec: o.dec, words: [word, ...Object.keys(more).map(k => WORDS[k])].filter(Boolean).join(' '),
    deep: { pc, z: d.z || undefined, r, guessed: true, ratio: 0.3 + 0.65 * next(), angle: 180 * next(), ...shape, ...more, ...(type === 'e' ? { core: 0.05 + 0.03 * next(), flat: 0.62 + 0.36 * next(), swarm: 400 } : {}) } };
  return o.home = g;
}
