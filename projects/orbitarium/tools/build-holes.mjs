// Builds data/holes.json: every black hole with a measured mass that the catalogues below list, every known
// or suspected one feeding on a star in our galaxy, and the brightest feeding galaxies and quasars.
//   BlackCAT (J/A+A/587/A61)      stars' remains that flared up, their distances, masses and tilts
//   van den Bosch 2016 (J/ApJ/831/134)  galaxies whose central black hole has been weighed
//   Milliquas v8 (VII/294)        quasars and active galaxies, to red magnitude 16.5
//   Rakshit+ 2020 (J/ApJS/249/17) masses of SDSS quasars, from their spectra
// The rest of Milliquas, about a million, is looked up live (src/identify.js).
//   node tools/build-holes.mjs [folder to keep downloads in]
import { readFile, writeFile, access } from 'node:fs/promises';
const keep = process.argv[2], V = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=';
async function table(name, query) {
  const file = keep && `${keep}/${name}.tsv`; let text;
  if (file && await access(file).then(() => true, () => false)) text = await readFile(file, 'utf8');
  else { text = await (await fetch(V + query, { signal: AbortSignal.timeout(180000) })).text(); if (file) await writeFile(file, text); }
  const rows = text.split('\n').filter(l => l && l[0] !== '#'), head = rows[0].split('\t').map(s => s.trim());
  return rows.slice(3).map(l => l.split('\t')).filter(c => c.length === head.length).map(c => Object.fromEntries(head.map((h, i) => [h, c[i].trim()])));
}
const [quasars, weights, transients, weighed, galaxies] = await Promise.all([
  table('bright', 'VII/294/catalog&Rmag=%3C16.5&-out=Name,Type,RAJ2000,DEJ2000,Rmag,z&-out.max=99999'),
  table('qmass', 'J/ApJS/249/17&-out.max=999999&-out=RAJ2000,DEJ2000,logMBH&q_logMBH=0&e_logMBH=%3C0.2'),
  table('bc1', 'J/A%2BA/587/A61/tablea1&-out.max=99&-out=Name,f_Name,Ctp,RAJ2000,DEJ2000,l_Dist,Dist'),
  table('bc4', 'J/A%2BA/587/A61/tablea4&-out.max=99&-out=Name,Ctp,l_M1,M1,M1u,l_i,i,iu'),
  table('vdb', 'J/ApJ/831/134/table2&-out.max=400&-out=Name,f_Name,Dist,logBHMass,E_logBHMass,e_logBHMass,Meth,SimbadName,_RA,_DE'),
]);
const six = (s, k) => { const m = s.match(/^([+-]?)(\d+) (\d+) ([\d.]+)/); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] + m[3] / 60 + m[4] / 3600) * k : NaN; };
const near = (a, b, sec) => Math.abs(a[1] - b[1]) * 3600 < sec && Math.abs(((a[0] - b[0] + 540) % 360) - 180) * Math.cos(a[1] * Math.PI / 180) * 3600 < sec;
const r = (v, n = 4) => +v.toFixed(n), sig = (v, n = 3) => +v.toPrecision(n);
function comoving(z) { let s = 0; for (let i = 0; i < 200; i++) s += z / 200 / Math.sqrt(.3 * (1 + z * (i + .5) / 200) ** 3 + .7); return s * 299792.458 / 70 * 1e6; }

// Typed in from the papers named: not in the tables above, or since improved. [id, line, type, ra, dec, mag, other names, facts]
const FAMOUS = [
  ['Phoenix A', 'Maybe the heaviest black hole known', 'bh', 356.1830, -42.7201, 16.3, ['Phoenix Cluster', 'SPT-CL J2344-4243'], { z: .597, mass: 1e11, guess: 'a rough estimate from how its cluster grew; not weighed', feed: 'gas cooling out of a whole galaxy cluster', thin: 1, jet: .7, hot: 7000, spin: .7 }],
  ['Holmberg 15A*', 'The heaviest black hole weighed by its stars', 'bh', 10.4603, -9.3031, null, ['Holm 15A', 'Abell 85'], { z: .0555, mass: 4e10, feed: 'a little thin gas', puffy: .045, how: 'from the stars circling it (Mehrgan+ 2019)' }],
  ['Abell 1201*', 'Weighed by the light it bends', 'bh', 168.2270, 13.4358, null, ['Abell 1201 BCG'], { z: .169, mass: 3.27e10, feed: 'a little thin gas', puffy: .045, how: 'from the galaxy it lenses (Nightingale+ 2023)' }],
  ['OJ 287', 'Perhaps two black holes in orbit', 'qso', 133.7036, 20.1085, 14.1, [], { z: .306, mass: 1.84e10, guess: 'if a second hole flares it every 12 years; other studies say 100 million', jet: 1, thin: 1, tilt: 4, hot: 9000 }],
  ['S5 0014+81', 'A blazar 12 billion years back in time', 'qso', 4.2853, 81.5856, 16.5, ['6C B0014+8120'], { z: 3.366, mass: 4e10, guess: 'an upper estimate, from its brightness', jet: 1, thin: 1, tilt: 5, hot: 7800 }],
  ['J0529-4351', 'The fastest-growing black hole known', 'qso', 82.3158, -43.8645, 16.2, ['SMSS J0529-4351'], { z: 3.962, mass: 1.7e10, guess: 'from its spectrum; it swallows about a Sun a day', thin: 1, hot: 9500 }],
  ['J2157-3602', 'Among the brightest quasars', 'qso', 329.3675, -36.0375, 17.1, ['SMSS J2157-3602'], { z: 4.692, mass: 2.4e10, guess: 'from its spectrum', thin: 1, hot: 8500 }],
  ['J0313-1806', 'A giant only 670 million years after the Big Bang', 'qso', 48.4327, -18.1101, null, [], { z: 7.642, mass: 1.6e9, guess: 'from its spectrum', thin: 1, hot: 11000 }],
  ['HLX-1', 'A middleweight, rare between small and giant', 'bh', 17.6179, -46.0729, null, ['ESO 243-49 HLX-1'], { pc: 95e6, mass: 2e4, guess: 'from its X-rays', feed: 'gas pulled off a star', thin: 1, hot: 16000 }],
  ['LMC X-1', 'A black hole in another galaxy', 'bh', 84.9117, -69.7433, 14.5, [], { pc: 49970, mass: 10.9, how: 'from its companion’s orbit (Orosz+ 2009)', tilt: 36.4, spin: .92, thin: 1, hot: 30000, feed: 'the wind of a hot giant star' }],
  ['LMC X-3', 'A black hole in another galaxy', 'bh', 84.7359, -64.0842, 17, [], { pc: 49970, mass: 6.98, how: 'from its companion’s orbit (Orosz+ 2014)', tilt: 69.2, spin: .25, thin: 1, hot: 20000, feed: 'gas pulled off a blue star' }],
  ['M33 X-7', 'It passes behind its star every 3.5 days', 'bh', 23.3922, 30.5365, 18.9, [], { pc: 840000, mass: 15.65, how: 'from its companion’s orbit (Orosz+ 2007)', tilt: 74.6, spin: .84, thin: 1, hot: 28000, feed: 'the wind of a giant star' }],
  ['Gaia BH2', 'A quiet black hole with a red giant', 'bh', 207.5697, -59.2390, 12.3, [], { pc: 1160, mass: 8.9, dark: 1, how: 'from its companion’s orbit (El-Badry+ 2023)' }],
];
const sky = JSON.parse(await readFile(new URL('../data/sky.json', import.meta.url), 'utf8')).dsos.map(d => [d[3], d[4]]);
const out = [], have = JSON.parse(await readFile(new URL('../data/deep.json', import.meta.url), 'utf8')).more.filter(m => /^(bh|qso)$/.test(m[2])).map(m => [m[3], m[4]]);
const taken = (at, sec) => have.some(h => near(h, at, sec));
const put = (id, line, type, ra, dec, mag, alt, f) => { if (f.z && !f.pc) f.pc = sig(comoving(f.z), 4); have.push([ra, dec]); out.push([id, line, type, r(ra), r(dec), mag, alt, f]); };
for (const f of FAMOUS) put(...f);

const small = new Map(weighed.map(w => [w.Name, w])), tidy = s => s.replace(/^N\. +/, 'Nova ').replace(/\s+/g, ' ');
for (const t of transients) {
  const at = [six(t.RAJ2000, 15), six(t.DEJ2000, 1)], w = small.get(t.Name); if (!isFinite(at[0] + at[1]) || taken(at, 20)) continue;
  const m = w && +w.M1 ? (+w.M1u ? (+w.M1 + +w.M1u) / 2 : +w.M1) : null, i = w && +w.i ? (+w.iu ? (+w.i + +w.iu) / 2 : +w.i) : null, limit = w && /[<>]/.test(w.l_M1);
  const alt = [w?.Ctp, t.Ctp].filter(Boolean).map(s => tidy(s.replace(/^\(|\)$/g, ''))), title = alt.find(a => /^(V\d+|GX|QZ|BW|IL|KV|GU|KY|MM) ?/.test(a)) ?? t.Name;
  put(title, m ? 'A black hole pulling gas off a star' : 'Probably a black hole, feeding on a star', 'bh', ...at, null, [t.Name, ...alt].filter((a, k, l) => a !== title && l.indexOf(a) === k),
    { pc: (+t.Dist || 8) * 1000, ...(+t.Dist ? {} : { lost: 1 }), mass: sig(m ?? 8), ...(m ? { how: 'from its companion’s orbit', ...(limit ? { bound: />/.test(w.l_M1) ? 'at least' : 'at most' } : {}) } : { guess: 'typical for its kind; never weighed' }), ...(i ? { tilt: i, seen: 1 } : {}), thin: .8, gap: 15, outer: 60, puffy: .05, hot: 5000, feed: 'gas pulled off its companion star' });
}
const HOW = { star: 'from the stars circling it', gas: 'from the gas circling it', maser: 'from water masers circling it', reverb: 'from echoes of its flickering light' };
for (const g of galaxies) {
  const at = [+g._RA, +g._DE], m = +g.logBHMass; if (!g._RA || !(m > 0) || !(+g.e_logBHMass < 1) || g.Dist < .1 || taken(at, 30)) continue;
  const host = g.Name.replace(/^(NGC|IC|UGC|PGC|Ark|Mrk|Zw|Fairall|ESO|A|3C|PG|CygnusA)0*(\d)/, (_, a, b) => `${{ A: 'Abell' }[a] ?? a}${a === '3C' ? ' ' : ' '}${b}`).replace(/^CygnusA$/, 'Cygnus A'), way = HOW[g.Meth.split(/[ ,;]/)[0]] ?? 'measured', lit = g.Meth === 'reverb';
  put(host + '*', `The black hole of ${host}`, 'bh', ...at, null, [g.Name, host], { pc: g.Dist * 1e6, mass: sig(10 ** m), how: `${way} (van den Bosch 2016)`, ...(lit ? { thin: 1, hot: 11000, feed: 'gas pouring in from its galaxy' } : { puffy: .045, feed: 'the little thin gas that reaches it' }) });
}
const near2 = out.length;

// Quasars: matched to their weights through a grid of the sky.
const grid = new Map(), key = (ra, dec) => Math.floor(ra * 20) + ':' + Math.floor(dec * 20);
for (const w of weights) { const k = key(+w.RAJ2000, +w.DEJ2000); (grid.get(k) ?? grid.set(k, []).get(k)).push([+w.RAJ2000, +w.DEJ2000, +w.logMBH]); }
const list = { n: [], k: '', ra: [], dec: [], m: [], z: [], w: [] }; let weighedOnes = 0;
for (const q of quasars.sort((a, b) => a.Rmag - b.Rmag)) {
  const at = [+q.RAJ2000, +q.DEJ2000], z = +q.z; if (!(z > .003) || !'QANBKR'.includes(q.Type[0] ?? '-') || taken(at, 20) || sky.some(s => near(s, at, 60))) continue;
  let w = 0; for (const a of [-.0006, .0006]) for (const b of [-.0006, .0006]) for (const c of grid.get(key(at[0] + a, at[1] + b)) ?? []) if (near(at, c, 2)) w = c[2];
  if (w) weighedOnes++;
  list.n.push(q.Name); list.k += q.Type[0]; list.ra.push(Math.round(at[0] * 1e4)); list.dec.push(Math.round(at[1] * 1e4)); list.m.push(Math.round(q.Rmag * 10)); list.z.push(Math.round(z * 1e3)); list.w.push(Math.round(w * 100));
}
list.n = list.n.join('\n');
await writeFile(new URL('../data/holes.json', import.meta.url), JSON.stringify({ near: out, far: list }));
console.log(near2, 'weighed or near;', list.ra.length, 'bright quasars and active galaxies,', weighedOnes, 'of them weighed');
