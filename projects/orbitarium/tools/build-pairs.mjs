// Builds data/pairs.txt: every double and multiple star known to be held together, one system a line.
//   node tools/build-pairs.mjs folder
// The folder holds:
//   orb6.txt      Sixth Catalog of Orbits of Visual Binary Stars (astro.gsu.edu/wds/orb6/orb6orbits.txt)
//   sb_main.tsv, sb_orb.tsv   Ninth Catalogue of Spectroscopic Binary Orbits (VizieR B/sb9/main and B/sb9/orbits)
//   wdsV.tsv, wdsT.tsv        Washington Double Star Catalog (VizieR B/wds/wds), pairs noted V or T: moving through space together
// A line: ra dec;pair;pair…  in degrees, tightest pair first. A pair:
//   left,right|size ″|angle °|separation ″|period d|e|i °|node °|ω °|T0 (JD)|magnitude|spectrum|K1|K2
// Empty means not measured. Left and right name every star on either side: "Aa.Ab,B" is B going round the pair Aa and Ab.
import { readFile, writeFile } from 'node:fs/promises';
const dir = process.argv[2], read = f => readFile(`${dir}/${f}`, 'utf8'), D = Math.PI / 180;
const num = s => { s = (s ?? '').trim(); return s === '' || s === '.' || isNaN(+s) ? null : +s; };
const tsv = async f => { const l = (await read(f)).split('\n').filter(x => x && x[0] !== '#'), h = l[0].split('\t').map(s => s.trim()); return l.slice(3).map(x => { const c = x.split('\t'); return Object.fromEntries(h.map((k, i) => [k, (c[i] ?? '').trim()])); }); };
const deg = (s, k) => { const [a, b, c] = s.replace(/^[+-]/, '').split(' ').map(Number); return (a + (b || 0) / 60 + (c || 0) / 3600) * k * (s[0] === '-' ? -1 : 1); };
const parts = s => { s = s.trim() || 'AB'; let [l, r] = s.split(','); if (r === undefined) { const m = s.match(/[A-Z][a-z]?\d?/g); if (!m || m.length < 2) return null; r = m.pop(); l = m.join(''); } else if (/^[a-z\d]/.test(r)) r = (l.match(/^[A-Z][a-z]?/) ?? ['A'])[0].slice(0, /^\d/.test(r) ? 2 : 1) + r; const f = x => x.match(/[A-Z][a-z]?\d?/g); return f(l) && f(r) ? [f(l), f(r)] : null; };

const systems = new Map(), sys = (id, ra, dec) => { let s = systems.get(id); if (!s) systems.set(id, s = { id, ra, dec, pairs: [] }); return s; };
const same = (a, b) => a[0].join() === b[0].join() && a[1].join() === b[1].join();
// Pairs that move together.
for (const f of ['wdsV.tsv', 'wdsT.tsv']) for (const r of await tsv(f)) {
  const w = parts(r.Comp), sep = num(r.sep2); if (!w || !(sep > 0) || !r.RAJ2000) continue;
  const s = sys(r.WDS, deg(r.RAJ2000, 15), deg(r.DEJ2000, 1)); if (s.pairs.some(p => same(p.w, w))) continue;
  s.pairs.push({ w, sep, pa: num(r.pa2), mag: num(r.mag2), m1: num(r.mag1), sp: r.SpType.split('+')[1]?.trim() ?? '' });
}
// Measured orbits: the best grade of each.
const best = new Map();
for (const l of (await read('orb6.txt')).split('\n').slice(8)) {
  const c = (a, b) => l.slice(a, b).trim(), id = c(19, 29); if (!/^\d{5}[+-]\d{4}$/.test(id)) continue;
  const w = parts(l.slice(37, 45)), unit = l[92], P = num(c(81, 92)), size = num(c(105, 114)); if (!w || !P || !size) continue;
  const days = P * ({ d: 1, y: 365.25, c: 36525, h: 1 / 24, m: 1 / 1440 }[unit] ?? 365.25), t = num(c(162, 174)), tu = l[174], T = t === null ? null : tu === 'y' ? 2451545 + (t - 2000) * 365.25 : tu === 'c' ? 2451545 + (t * 100 - 2000) * 365.25 : t < 2400000 ? t + 2400000.5 * (tu === 'm' || t < 100000 ? 1 : 1) : t;
  const o = { id, ra: deg(`${l.slice(0, 2)} ${l.slice(2, 4)} ${l.slice(4, 9)}`, 15), dec: deg(`${l.slice(9, 12)} ${l.slice(12, 14)} ${l.slice(14, 18)}`, 1), w, P: days, a: size * (l[114] === 'm' ? 0.001 : l[114] === 'M' ? 60 : l[114] === 'u' ? 1e-6 : 1), i: num(c(125, 133)), O: num(c(143, 152)), T, e: num(c(187, 195)) ?? 0, om: num(c(205, 213)), mag: num(c(73, 78)?.replace(/[^\d.-]/g, '')), g: num(l.slice(233, 236).trim()) ?? 9 };
  const k = id + w.map(x => x.join('')).join(); if (!(best.get(k)?.g <= o.g)) best.set(k, o);
}
for (const o of best.values()) {
  const s = sys(o.id, o.ra, o.dec), old = s.pairs.find(p => same(p.w, o.w)), p = old ?? { w: o.w }; if (!old) s.pairs.push(p);
  Object.assign(p, { P: o.P, a: o.a, i: o.i, O: o.O, T: o.T, e: Math.min(0.98, o.e), om: o.om, mag: o.mag ?? p.mag });
}
// Pairs too close to split, known because their light swings to and fro.
const grid = new Map(), cell = (ra, dec) => `${Math.floor(ra * 20)},${Math.floor(dec * 20)}`; for (const s of systems.values()) { const k = cell(s.ra, s.dec); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }
const near = (ra, dec) => { let b = null, d0 = 15; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of grid.get(`${Math.floor(ra * 20) + i},${Math.floor(dec * 20) + j}`) ?? []) { const d = Math.hypot((s.ra - ra) * Math.cos(dec * D), s.dec - dec) * 3600; if (d < d0) { d0 = d; b = s; } } return b; };
const orbits = new Map(); for (const o of await tsv('sb_orb.tsv')) { const g = num(o.Grade) ?? 0, k = o.Seq; if (!(orbits.get(k)?.g > g)) orbits.set(k, { ...o, g }); }
let added = 0, close = 0;
for (const m of await tsv('sb_main.tsv')) {
  const o = orbits.get(m.Seq); if (!o || !m.RAJ2000) continue; const P = num(o.Per), K1 = num(o.K1), K2 = num(o.K2), e = num(o.e) ?? 0; if (!P || !K1) continue;
  if (1.0361e-7 * (1 - e * e) ** 1.5 * K1 ** 3 * P < 3e-6 && !K2) continue;         // light enough to be a planet, or a star seen pole on
  const ra = deg(m.RAJ2000, 15), dec = deg(m.DEJ2000, 1); let s = near(ra, dec); if (!s) { s = sys('sb' + m.Seq, ra, dec); const k = cell(ra, dec); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }
  let T = num(o.T0); if (T !== null && T < 2300000) T += 2400000; const T_ = T, was = s.pairs.find(p => p.P && Math.abs(Math.log(p.P / P)) < 0.12), K = { K1, K2, om_: num(o.omega) };
  if (was) { Object.assign(was, { K1, K2 }); was.sp ||= m.Sp2; close++; continue; }
  const star = (m.Comp.match(/^[A-D]/)?.[0]) ?? 'A', in_ = s.pairs.flatMap(p => p.w.flat()).filter(x => x[0] === star), deepest = in_.sort((a, b) => b.length - a.length)[0] ?? (s.pairs.length ? star : null);
  // A tight pair found inside something the telescope sees as one: that one becomes two.
  let w; if (!s.pairs.length) w = [['A'], ['B']]; else { const t = deepest, [l, r] = t.length === 1 ? [t + 'a', t + 'b'] : t.length === 2 ? [t + '1', t + '2'] : [null]; if (!l || in_.some(x => x === l || x === r)) continue; const first = in_.includes(t) ? t : null; if (!first) continue; for (const p of s.pairs) p.w = p.w.map(side => side.flatMap(x => x === t ? [l, r] : [x])); w = [[l], [r]]; }
  s.pairs.push({ w, P, e: Math.min(0.98, e), T: T_, om: K.om_ === null ? null : (K.om_ + 180) % 360, K1, K2, mag: num(m.mag2), sp: m.Sp2 }); added++;
}
// What the catalogues list apart or not at all: Castor's third star is itself the pair YY Geminorum, and Betelgeuse has a close companion (Howell and others 2025).
const mend = t => t.replace(/\n113\.6559 31\.8694;A,B\|/, '\n#YY ').replace(/\n#YY [^\n]*/, '').replace(/\n(113\.6494 31\.8883;)([^\n]*);Aa\.Ab\.Ba\.Bb,C\|/, '\n$1Ca,Cb||||0.8143|0|||180|2424989.1|9.6|dM1e|121|119;$2;Aa.Ab.Ba.Bb,Ca.Cb|').replace(/\n(88\.7929 7\.4070;)A,D/, '\n$1A,B|0.052|||2109|0;A.B,D');
// Settle each system: every label down to its finest star, then join the tightest first, each pair once.
const size = p => p.a ?? p.sep ?? (p.P ? 0.02 * (p.P / 365.25) ** (2 / 3) : 1), r = (v, d) => v === null || v === undefined ? '' : String(+v.toFixed(d)), sig = (v, d) => v === null || v === undefined ? '' : String(+v.toPrecision(d)), out = []; let stars = 0, three = 0;
for (const s of systems.values()) {
  const all = new Set(s.pairs.flatMap(p => p.w.flat())), leaf = [...all].filter(x => ![...all].some(y => y !== x && y.startsWith(x))), fine = x => leaf.filter(y => y.startsWith(x)), group = new Map(leaf.map(x => [x, [x]])), rows = [];
  for (const p of s.pairs.sort((a, b) => size(a) - size(b))) {
    const l = fine(p.w[0][0]), q = fine(p.w[1][0]); if (!l.length || !q.length) continue; const L = group.get(l[0]), R = group.get(q[0]); if (L === R) continue;
    const both = [...L, ...R]; rows.push([`${L.join('.')},${R.join('.')}`, sig(p.a, 5), r(p.pa, 0), sig(p.sep, 4), sig(p.P, 8), r(p.e, 3), r(p.i, 1), r(p.O, 1), r(p.om, 1), r(p.T, 1), r(p.mag, 1), (p.sp ?? '').replace(/[|;]/g, ''), r(p.K1, 1), r(p.K2, 1)].join('|').replace(/\|+$/, '')); for (const x of both) group.set(x, both);
  }
  if (!rows.length) continue; stars += rows.length + 1; if (rows.length > 1) three++;
  out.push([s.ra, `${s.ra.toFixed(4)} ${s.dec.toFixed(4)};${rows.join(';')}`]);
}
out.sort((a, b) => a[0] - b[0]); const text = mend(out.map(x => x[1]).join('\n'));
await writeFile(new URL('../data/pairs.txt', import.meta.url), text);
console.log(out.length, 'systems,', three, 'of three or more,', stars, 'stars;', best.size, 'orbits;', added, 'spectroscopic pairs added,', close, 'already known;', (text.length / 1e6).toFixed(2), 'MB');
