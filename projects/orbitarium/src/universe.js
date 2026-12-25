// Every universe has an address, and every address has a universe. An address is any run of letters, digits and dashes;
// ours is the empty one. Each stands at its own spot in an endless space, shorter addresses nearer to us, and nothing is
// stored: what an address holds is grown from it on arrival, the same every time.
const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789-', N = 37n;
export const tidy = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 400);
const toNumber = s => [...s].reduce((n, c) => n * N + BigInt(LETTERS.indexOf(c) + 1), 0n);
export const numberOf = toNumber;
function toName(n) { let s = ''; while (n > 0n) { const d = (n - 1n) % N; s = LETTERS[Number(d)] + s; n = (n - 1n) / N; } return s; }
const fold = v => v >= 0n ? v * 2n : -v * 2n - 1n, unfold = v => v & 1n ? -(v + 1n) / 2n : v / 2n;
/** Address to place: its number's bits are dealt out to three axes in turn. */
export function cellOf(name) { let n = toNumber(name), at = [0n, 0n, 0n]; for (let i = 0n, a = 0; n > 0n; n >>= 1n) { at[a] |= (n & 1n) << i; if (++a === 3) { a = 0; i++; } } return at.map(unfold); }
/** And back again. */
export function nameOf(cell) { const at = cell.map(fold); let n = 0n; for (let i = 0n; at.some(v => v >> i); i++) for (let a = 0; a < 3; a++) n |= (at[a] >> i & 1n) << (i * 3n + BigInt(a)); return toName(n); }

const stir = a => { a >>>= 0; a ^= a >>> 15; a = Math.imul(a, 0x2c1b3c6d) >>> 0; a ^= a >>> 12; a = Math.imul(a, 0x297a2d39) >>> 0; return (a ^ (a >>> 15)) >>> 0; };
/** Three words of 32 bits out of any address; ours is all zeros. */
function wordsOf(name) { if (!name) return [0, 0, 0]; const h = [0x9e3779b9, 0x85ebca6b, 0xc2b2ae35]; for (const c of name) for (let i = 0; i < 3; i++) h[i] = stir(h[i] ^ Math.imul(c.charCodeAt(0) + i * 131, 0x01000193)); return h.map((v, i) => stir(v + i) || 1); }

export const GAP = 5.2, REACH = 20;      // between neighbors, in radii of ours, more or less; how many cells off they are drawn
const roll = (x, y, z, k) => stir(stir(stir(x + 0x51ed) ^ y) + z + k) / 4294967296;
/** How one bubble sits: its middle (in cells, from the corner of its own), its size, its colors. x, y, z: the low 32 bits of its cell. */
export function bubble(x, y, z) {
  if (!x && !y && !z) return { at: [0, 0, 0], r: 1, warm: 0.06, cold: 0.62, shift: [0, 0, 0] };
  // Neighbors were blown up by the same swelling of space, so they drift together into crowds and leave gaps.
  const at = [0, 1, 2].map(k => { let v = 0; for (const [step, most] of [[4, 1.3], [9, 2.4]]) { const f = [x, y, z].map(c => ((c % step) + step) % step / step), c = [x, y, z].map((c, i) => Math.round((c | 0) / step - f[i])); for (let q = 0; q < 8; q++) { const b = [q & 1, q >> 1 & 1, q >> 2], w = b.reduce((m, on, i) => { const t = f[i] * f[i] * (3 - 2 * f[i]); return m * (on ? t : 1 - t); }, 1); v += w * most * (roll(c[0] + b[0], c[1] + b[1], c[2] + b[2], 40 + step * 3 + k) - 0.5); } } return v + 0.62 * (roll(x, y, z, k) - 0.5); });
  // Near home the crowding fades, so that ours keeps its own place.
  const near = Math.min(1, Math.hypot(x | 0, y | 0, z | 0) / 3); return { at: at.map(v => v * near), r: 0.24 + 1.1 * roll(x, y, z, 5) ** 2.4, warm: -0.03 + 0.14 * roll(x, y, z, 6), cold: roll(x, y, z, 11) < 0.12 ? 0.38 + 0.5 * roll(x, y, z, 7) : 0.52 + 0.19 * roll(x, y, z, 7), shift: [8, 9, 10].map(k => roll(x, y, z, k)) };
}

/** The one we are in. */
export const here = { name: '', ours: true, words: [0, 0, 0], cell: [0n, 0n, 0n], low: [0, 0, 0], ...nature('') };
function nature(name, b = bubble(0, 0, 0), w = wordsOf(name)) {
  if (!name) return { b, old: 1, gain: 1, wide: 1, strand: [0.05, 0.095, 0.27], knot: [0.95, 0.42, 0.2], first: [[0.02, 0.05, 0.17], [0.5, 0.2, 0.055], [0.09, 0.075, 0.1]] };
  const r = i => stir(w[i % 3] + i * 977) / 4294967296;
  return { b, old: 0.35 + 1.5 * r(3) ** 1.5, gain: 0.8 + 0.42 * r(4), wide: 0.62 + 0.85 * r(5), strand: hue(b.cold).map(v => v * 0.27), knot: hue(b.warm).map(v => v * 0.95), first: [hue(b.cold).map(v => v * 0.17), hue(b.warm).map(v => v * 0.5), hue(b.cold).map((v, i) => v * 0.075 + hue(b.warm)[i] * 0.06)] };
}
/** Colors as hot and cold gas would have them, never the raw rainbow. */
export function hue(h) { const v = [0, 1, 2].map(i => 0.5 + 0.5 * Math.cos(6.28318 * (h - i / 3))), top = Math.max(...v); return v.map(x => 0.16 + 0.84 * (x / top) ** 1.35); }
export function enter(name) {
  name = tidy(name); const cell = cellOf(name), low = cell.map(v => Number(BigInt.asIntN(32, v))), words = wordsOf(name);
  return Object.assign(here, { name, ours: !name, words, cell, low }, nature(name, bubble(...low), words));
}
/** The universe so many cells away from this one. */
export const beside = d => nameOf(here.cell.map((v, i) => v + BigInt(d[i])));
/** Mixes the address into a seed; ours leaves it as it was. */
export const own = seed => here.ours ? seed >>> 0 : stir(stir((seed >>> 0) + here.words[0]) ^ here.words[1]) + here.words[2] >>> 0;
export const OWN = `uniform uvec3 uWorld;
uint own(uint s) { return uWorld == uvec3(0u) ? s : mix_(mix_(s + uWorld.x) ^ uWorld.y) + uWorld.z; }`;
