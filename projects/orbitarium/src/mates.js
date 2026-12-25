// Stars that keep other stars. Known ones come from data/pairs.txt: every pair that has been seen to orbit or to travel
// together. Others are drawn from how often surveys find them. All swing round their common centers of mass, as measured.
import { rng, cross, unit } from './engine.js?v=6b659f4db9';
import { describe, companion, blackbody, PC_KM } from './physics.js?v=6eb61a9070';

const AU = 149597870.7, DAY = 86400e3, J2000 = 2451545, RAD = Math.PI / 180, TURN = Math.PI * 2;

// Weighed or measured apart from their partners: [size, temperature, mass], by the system's place and the star's letter.
const MEASURED = { '101.29B': [0.0081, 25200, 1.018], '114.83B': [0.0123, 7740, 0.592], '219.90A': [1.217, 5790, 1.08], '219.90B': [0.859, 5260, 0.91], '219.90C': [0.154, 3040, 0.122], '79.17Aa': [11.98, 4970, 2.57], '79.17Ab': [8.83, 5730, 2.48],
  '47.04Aa1': [2.73, 13000, 3.17], '47.04Aa2': [3.48, 4500, 0.7], '47.04Ab': [1.73, 7500, 1.76], '247.35B': [5.2, 18500, 7.2], '63.82B': [0.014, 16500, 0.573], '63.82C': [0.27, 3100, 0.2], '201.30B': [3.74, 20900, 7.2], '37.95Ab': [1.04, 6300, 1.26], '88.79B': [1.6, 7000, 1.5],
  '113.65Aa': [2.09, 10286, 2.37], '113.65Ab': [0.45, 3600, 0.4], '113.65Ba': [1.65, 8840, 1.79], '113.65Bb': [0.45, 3600, 0.39], '113.65Ca': [0.62, 3820, 0.6], '113.65Cb': [0.62, 3820, 0.6] };
// These stand too far from the rest of their system to be found by looking beside it.
const FAR = { 70890: ['219.90', 'C'], 71681: ['219.90', 'B'] };

// Two suns with planets round both: Kepler and TESS saw them eclipse each other. Suns heavy, days, how stretched.
const BOTH = { 'Kepler-16': [0.2026, 41.079, 0.159], 'Kepler-34': [1.021, 27.796, 0.521], 'Kepler-35': [0.809, 20.734, 0.142], 'Kepler-38': [0.249, 18.795, 0.103], 'Kepler-47': [0.362, 7.448, 0.023], PH1: [0.408, 20, 0.212], 'Kepler-413': [0.542, 10.116, 0.037], 'Kepler-453': [0.195, 27.322, 0.051], 'Kepler-1647': [0.968, 11.259, 0.16], 'Kepler-1661': [0.262, 28.163, 0.112], 'TOI-1338 A': [0.313, 14.609, 0.156] };

export class Pairs {
  constructor(text) { this.lines = text.split('\n'); this.at = new Float32Array(this.lines.length); for (let i = 0; i < this.at.length; i++) this.at[i] = parseFloat(this.lines[i]); }
  read(i) {
    if (typeof this.lines[i] !== 'string') return this.lines[i];
    const [head, ...rows] = this.lines[i].split(';'), [ra, dec] = head.split(' ').map(Number);
    return this.lines[i] = { ra, dec, key: ra.toFixed(2), rows: rows.map(r => { const c = r.split('|'), n = k => c[k] === undefined || c[k] === '' ? null : +c[k], [l, q] = c[0].split(','); return { l: l.split('.'), r: q.split('.'), a: n(1), pa: n(2), sep: n(3), P: n(4), e: n(5) ?? 0, i: n(6), O: n(7), om: n(8), T: n(9), mag: n(10), sp: c[11] ?? '', K1: n(12), K2: n(13) }; }) };
  }
  /** The system a star belongs to and which of its stars it is, or null. */
  find(o) {
    const two = BOTH[o.host?.n]; if (two) return { s: { key: '', rows: [{ l: ['A'], r: ['B'], P: two[1], e: two[2], i: 90, O: 40, om: 90, T: J2000, M: two[0], weighed: true }] }, me: 'A' };
    const far = FAR[o.hip], c = Math.cos(o.dec * RAD), wide = 0.35 / Math.max(0.02, c); let best = null, near = 4;
    const from = ra => { let a = 0, b = this.at.length; while (a < b) { const m = (a + b) >> 1; if (this.at[m] < ra) a = m + 1; else b = m; } return a; };
    if (far) { for (let i = from(+far[0] - 0.01); i < this.at.length && this.at[i] < +far[0] + 0.01; i++) { const s = this.read(i); if (s.key === far[0] && s.rows.some(r => r.r.includes(far[1]))) return { s, me: far[1] }; } }
    for (const [lo, hi] of o.ra < wide ? [[0, o.ra + wide], [360 + o.ra - wide, 361]] : o.ra > 360 - wide ? [[o.ra - wide, 361], [0, o.ra + wide - 360]] : [[o.ra - wide, o.ra + wide]]) for (let i = from(lo); i < this.at.length && this.at[i] < hi; i++) {
      const text = this.lines[i], dec = typeof text === 'string' ? parseFloat(text.slice(text.indexOf(' ') + 1)) : text.dec; if (Math.abs(dec - o.dec) > 0.35) continue;
      const s = this.read(i), x = (((o.ra - s.ra + 540) % 360) - 180) * 3600 * c, y = (o.dec - s.dec) * 3600, d = Math.hypot(x, y), first = s.rows.map(r => r.l[0]).sort()[0];
      const try_ = (d, me) => { if (d < near) { near = d; best = { s, me }; } };
      // Which star of a close pair it is, its brightness tells.
      try_(d, first); for (const r of s.rows) if (r.sep > 1.5 && r.pa !== null) { const q = Math.hypot(x - r.sep * Math.sin(r.pa * RAD), y - r.sep * Math.cos(r.pa * RAD)), odd = r.mag !== null ? Math.abs(r.mag - o.mag) : 0; if (odd < 1.5) try_(q + odd * 1.2, r.r[0]); }
    }
    return best;
  }
}

const bell = next => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(TURN * next());
/** Companions nobody has seen: how many stars of each weight have them, how wide, how heavy (Duchêne & Kraus 2013; Raghavan+ 2010; Winters+ 2019; Moe & Di Stefano 2017). */
export function drawMates(facts, seed) {
  const next = rng(seed * 48271 + 77), M = facts.M, dead = /^D/.test(facts.spect ?? ''); next(); next();
  const odds = dead ? 0.25 : M < 0.12 ? 0.2 : M < 0.55 ? 0.27 : M < 1.35 ? 0.45 : M < 2.4 ? 0.56 : M < 8 ? 0.7 : 0.88, third = M < 0.55 ? 0.22 : M < 1.35 ? 0.27 : 0.45;
  if (next() > odds) return null;
  const middle = M < 0.12 ? 0.9 : M < 0.55 ? 1.45 : M < 1.35 ? 1.65 : 2.1, spread = M < 0.12 ? 0.4 : M < 0.55 ? 1.1 : 1.5, rows = [], floor = facts.R * 0.00465 * 2.6;
  const orbit = a => ({ a_: a, e: a < 0.09 ? 0 : Math.min(0.9, Math.sqrt(next()) * 0.85), i: Math.acos(1 - 2 * next()) / RAD, O: next() * 360, om: next() * 360, T: J2000 - next() * 3e6 });
  const weigh = m => { const twin = next() < 0.12; return Math.max(0.08, m * (twin ? 0.95 + 0.05 * next() : m < 0.3 ? 0.5 + 0.5 * next() : 0.1 + 0.88 * next() ** 0.9)); };
  let a = Math.max(floor, 10 ** (middle + spread * bell(next))); a = Math.min(a, 12000); let m = weigh(M), all = M + m;
  // A companion that was heavier has already died and left its ember.
  const ember = M < 1.6 && !dead && next() < 0.09; rows.push({ l: ['A'], r: ['B'], ...orbit(a), M: ember ? 0.6 + 0.15 * bell(next) * 0.6 : m, ember });
  for (let k = 0; k < 3 && next() < third; k++) {
    const inner = rows.at(-1), out = inner.a_ * (1 + inner.e) * (6 + 60 * next() ** 2), name = 'CDE'[k];
    if (out < 20000) { m = Math.min(all, weigh(M)); rows.push({ l: rows.flatMap(r => [r.l[0], r.r[0]]).filter((x, i, l) => l.indexOf(x) === i), r: [name], ...orbit(out), M: m }); all += m; }
  }
  return { s: { rows, key: '' }, me: 'A', drawn: true };
}

/** Everything held together with a star: { stars, rows, move(ms), center(a) }, placed about it, or null. found: from Pairs.find or drawMates. */
export function matesOf(found, o, name, facts, toward, seed, known) {
  if (!found) return null; const next = rng(seed * 7001 + 5), { s, me } = found, pc = !facts.far ? o.dist : 500; next();
  const north = unit([-toward[2] * toward[0], -toward[2] * toward[1], 1 - toward[2] ** 2]), east = cross(north, toward), leaf = new Map(), node = new Map(), made = [];
  const abs = mag => mag - 5 * Math.log10(pc / 10);
  // First how heavy each is, tightest pairs first, for the orbits hang on it.
  const star = (label, facts_, how) => { const x = { label, facts: facts_, how, p: [0, 0, 0] }; leaf.set(label, x); node.set(label, { set: [label], M: facts_.M, leaf: x }); return x; };
  const mine = star(me, facts, 'self'); mine.self = true;
  const read = (label, r, partner) => {
    const m = MEASURED[s.key + label]; if (m) return star(label, companion({ known: m, sp: '' }), 'measured');
    const obj = known?.(label, s); if (obj && obj !== o) { const x = star(label, describe({ ...obj, dist: pc }), 'light'); x.obj = obj; return x; }
    if (r?.made) return star(label, r.made, 'drawn');
    if (r?.M) return star(label, companion({ M: r.M, ember: r.ember }), r.weighed ? 'measured' : 'drawn');
    // What both stars' swings say, then what one star's does, then the brightness.
    let M = null, how = ''; const near = partner ?? facts.M;
    if (r?.K1 && r.K2) { M = near * r.K1 / r.K2; how = 'swing'; }
    else if (r?.K1 && r.P) { const f = 1.0361e-7 * (1 - r.e ** 2) ** 1.5 * r.K1 ** 3 * r.P, tip = r.i ? Math.max(0.2, Math.sin(r.i * RAD)) : Math.sqrt(1 - (0.75 * next()) ** 2); let g = near * 0.5; for (let k = 0; k < 40; k++) g = Math.cbrt(f * (near + g) ** 2) / tip; M = Math.min(g, near * 3); how = 'swing'; }
    if (r?.mag !== null && r?.mag !== undefined && (!M || r.sep > 0.5)) return star(label, companion({ mag: abs(r.mag), sp: r.sp, near: facts }), 'light');
    if (!M && r?.a && r.P && !facts.far) { const all = (r.a * pc) ** 3 / (r.P / 365.25) ** 2 - near; if (all > 0.06 && all < near * 2.2) { M = all; how = 'pull'; } }
    return star(label, companion({ M: Math.max(0.08, M ?? near * (0.3 + 0.6 * next())), sp: r?.sp, near: facts }), how || 'guess');
  };
  for (const r of s.rows) {
    for (const x of [...r.l, ...r.r]) if (!leaf.has(x)) { const inside = s.rows.find(q => q.r[0] === x), side = inside?.l ?? [], partner = side.length && side.every(y => leaf.has(y)) ? side.reduce((t, y) => t + leaf.get(y).facts.M, 0) : null; read(x, inside, partner); }
    const top = set => [...made].reverse().find(n => n.set.length === set.length && set.every(x => n.set.includes(x))) ?? (set.length === 1 ? node.get(set[0]) : null), L = top(r.l), R = top(r.r); if (!L || !R) continue;
    const M = L.M + R.M, au = r.a_ ?? (r.P ? Math.cbrt(M * (r.P / 365.25) ** 2) : null), size = r.a && !facts.far && !(au && r.a * pc > au * 1.8) ? r.a * pc : au ?? (r.a ?? (r.sep ?? 1)) * pc;
    const n = { set: [...L.set, ...R.set], L, R, M, r }; L.up = R.up = n; made.push(n);
    n.a = size; n.e = r.e; n.P = r.P ?? 365.25 * Math.sqrt(size ** 3 / M); n.sure = !!(r.P && r.i !== null && r.O !== null); n.seen = !!r.P; n.drawn = !!found.drawn;
    // Too close to be two balls: such pairs share one skin. Drawn just touching.
    const touch = ((L.leaf?.facts.R ?? 0) + (R.leaf?.facts.R ?? 0)) * 0.00465 * 1.12; if (L.leaf && R.leaf && n.a * (1 - n.e) < touch) n.a = touch / (1 - n.e);
    if (!r.P && r.pa !== undefined && r.pa !== null && !r.a_) {      // only where it stands is known: put it there, somewhat nearer or farther than its partner, on a round path
      const out = north.map((v, k) => v * Math.cos(r.pa * RAD) + east[k] * Math.sin(r.pa * RAD)), deep = (next() - 0.5) * 1.6, x = unit(out.map((v, k) => v + toward[k] * deep)), some = unit([next() - 0.5, next() - 0.5, next() - 0.5]); n.a = (r.sep ?? 1) * pc * Math.hypot(1, deep); n.P = 365.25 * Math.sqrt(n.a ** 3 / M); n.x = x; n.y = unit(cross(unit(cross(x, some)), x)); n.e = 0; n.start = 0; n.T = J2000;
    } else {
      const i = (r.i ?? Math.acos(0.75 * next()) / RAD) * RAD, O = (r.O ?? next() * 360) * RAD, w = (r.om ?? next() * 360) * RAD, u = north.map((v, k) => v * Math.cos(O) + east[k] * Math.sin(O)), q = north.map((v, k) => -v * Math.sin(O) + east[k] * Math.cos(O)), v_ = q.map((v, k) => v * Math.cos(i) + toward[k] * Math.sin(i));
      n.x = u.map((v, k) => v * Math.cos(w) + v_[k] * Math.sin(w)); n.y = u.map((v, k) => -v * Math.sin(w) + v_[k] * Math.cos(w)); n.T = r.T ?? J2000 - next() * n.P;
    }
    n.z = unit(cross(n.x, n.y)); n.c = [0, 0, 0];
  }
  if (!node.get(me).up) return null;
  let root = node.get(me); while (root.up) root = root.up;
  const swing = (n, E) => { const u = n.a * AU * (Math.cos(E) - n.e), v = n.a * AU * Math.sqrt(1 - n.e * n.e) * Math.sin(E); return [0, 1, 2].map(k => n.x[k] * u + n.y[k] * v); };
  const phase = (n, ms) => { const m = (((ms / DAY + 2440587.5 - n.T) / n.P) % 1) * TURN; let E = n.e > 0.8 ? Math.PI : m; for (let i = 0; i < 30; i++) { const d = (E - n.e * Math.sin(E) - m) / (1 - n.e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-10) break; } return E; };
  const lay = (n, at, ms) => { if (n.leaf) { n.leaf.p = at; return; } n.c = at; n.E = phase(n, ms); const d = swing(n, n.E); lay(n.L, at.map((v, k) => v - d[k] * n.R.M / n.M), ms); lay(n.R, at.map((v, k) => v + d[k] * n.L.M / n.M), ms); };
  const stars = root.set.map(x => leaf.get(x)).filter(x => !x.self), nodes = made.filter(n => n.set.every(x => root.set.includes(x)));
  for (const x of stars) { const n = node.get(x.label).up, short = x.obj?.name || x.label; Object.assign(x, { mate: true, short, name: x.obj ? null : `${name.replace(/ A[a-z]?\d?$/, '')} ${x.label}`, km: x.facts.km, seed: seed + x.label.charCodeAt(0) * 31 + (x.label.charCodeAt(1) || 0), orbit: n, T: x.facts.T, tone: x.facts.tone ?? blackbody(x.facts.T) }); }
  const spot = n => n.leaf ? n.leaf.p : n.c;
  return {
    stars, orbits: nodes, label: me, drawn: !!found.drawn, count: root.set.length,
    move(ms) { lay(root, [0, 0, 0], ms); const o = mine.p, less = p => p.map((v, k) => v - o[k]); for (const x of stars) x.p = less(x.p); for (const n of nodes) n.c = less(n.c); mine.p = [0, 0, 0]; },
    /** What a planet this many AU out goes round: the star alone, or a pair tight enough to feel like one. */
    round(a) { let n = node.get(me), c = null; while (n.up && a > 2 * n.up.a * (1 + n.up.e)) { n = n.up; c = n; } return c; },
    /** Orbits a planet can keep: inside a third of the way to a far companion, or well outside a near one (Holman & Wiegert 1999). */
    holds(a) { let n = node.get(me); while (n.up) { const q = n.up, other = q.L === n ? q.R : q.L, mu = other.M / q.M, in_ = q.a * Math.max(0.03, 0.464 - 0.38 * mu - 0.631 * q.e + 0.586 * mu * q.e + 0.15 * q.e ** 2 - 0.198 * mu * q.e ** 2); if (a < in_) return true; if (a < q.a * (1.6 + 5.1 * q.e - 2.22 * q.e ** 2 + 4.12 * mu * (1 - mu))) return false; n = q; } return true; },
    /** The line one side of a pair draws round the other, ending where it is now. */
    path(n) { const right = !n.R.set.includes(me), base = spot(right ? n.L : n.R), s = right ? 1 : -1; return Array.from({ length: 161 }, (_, i) => swing(n, n.E - TURN * (1 - i / 160)).map((v, k) => base[k] + v * s)); },
    side(n) { return n.R.set.includes(me) ? n.L : n.R; }, spot,
  };
}
