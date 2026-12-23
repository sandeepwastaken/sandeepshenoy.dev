// Builds data/pulsars.json: every neutron star in the ATNF Pulsar Catalogue (Manchester et al. 2005, VizieR B/psr),
// with the famous ones told apart.
//   node tools/build-pulsars.mjs [saved table.tsv]
import { readFile, writeFile } from 'node:fs/promises';
const URL_ = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=B/psr/psr&-out.max=9999&-out=PSRJ,Name,RAJ2000,DEJ2000,P0,P1,Dist,Type,Assoc,Age,Bsurf';
const text = process.argv[2] ? await readFile(process.argv[2], 'utf8') : await (await fetch(URL_, { signal: AbortSignal.timeout(180000) })).text();
const lines = text.split('\n').filter(l => l && l[0] !== '#'), head = lines[0].split('\t').map(s => s.trim());
const rows = lines.slice(3).map(l => l.split('\t')).filter(c => c.length === head.length).map(c => Object.fromEntries(head.map((h, i) => [h, c[i].trim()])));
const six = (s, k) => { const m = s.match(/^([+-]?)(\d+) (\d+)(?: ([\d.]+))?/); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] + m[3] / 60 + (+m[4] || 0) / 3600) * k : NaN; };

// Known by more than a number. [catalogue name, what to call it, one line, other names, facts from the papers named]
const FAMOUS = [
  ['B0531+21', 'Crab Pulsar', 'What is left of a star seen to explode in 1054', ['PSR B0531+21', 'Crab'], { old: 972, sure: 1, tilt: 63 }],
  ['B0833-45', 'Vela Pulsar', 'The brightest pulsar in gamma rays', ['PSR B0833-45'], { pc: 287, tilt: 64 }],
  ['B1919+21', 'PSR B1919+21', 'The first pulsar ever found, by Jocelyn Bell Burnell in 1967', ['LGM-1', 'CP 1919'], {}],
  ['J0633+1746', 'Geminga', 'A gamma-ray mystery for twenty years', [], { pc: 250 }],
  ['J1856-3754', 'RX J1856.5−3754', 'Among the nearest, hot and bare', ['RX J1856', 'RX J1856.5-3754'], { pc: 123, T: 4.3e5 }],
  ['J0437-4715', 'PSR J0437−4715', 'The nearest that spins hundreds of times a second', [], { pc: 156.8, mass: 1.42, km: 11.4, sized: 'NICER, 2024', tilt: 42 }],
  ['J0030+0451', 'PSR J0030+0451', 'The first to have its hot spots mapped', [], { pc: 324, mass: 1.4, km: 12.7, sized: 'NICER, 2019' }],
  ['J1748-2446ad', 'PSR J1748−2446ad', 'The fastest known: 716 turns a second', ['Terzan 5ad'], {}],
  ['B1937+21', 'PSR B1937+21', 'The first found spinning in milliseconds', [], {}],
  ['B1913+16', 'Hulse–Taylor Pulsar', 'Its shrinking orbit first showed that gravity makes waves', ['Hulse-Taylor pulsar', 'PSR B1913+16'], { mass: 1.44 }],
  ['J0737-3039A', 'Double Pulsar A', 'One of two pulsars circling each other every 2.4 hours', ['Double pulsar', 'PSR J0737-3039A'], { mass: 1.338, pc: 735 }],
  ['J0737-3039B', 'Double Pulsar B', 'The slower of the only pair of pulsars known', ['PSR J0737-3039B'], { mass: 1.249, pc: 735 }],
  ['J0348+0432', 'PSR J0348+0432', 'Heavy enough to test Einstein', [], { mass: 2.01 }],
  ['J1614-2230', 'PSR J1614−2230', 'The first weighed at nearly two Suns', [], { mass: 1.91 }],
  ['B1257+12', 'Lich', 'The first star beyond the Sun found to have planets', ['PSR B1257+12 pulsar'], { pc: 710 }],
  ['J1808-2024', 'SGR 1806−20', 'The strongest magnet known; its 2004 flare reached Earth', ['SGR 1806-20', 'Magnetar'], { pc: 8700 }],
  ['J1745-2900', 'SGR J1745−2900', 'A magnetar beside the galaxy’s central black hole', ['SGR J1745-29', 'PSR J1745-2900'], { pc: 8180 }],
  ['J2144-3933', 'PSR J2144−3933', 'So slow it should have gone silent', [], { pc: 160 }],
  ['J0537-6910', 'PSR J0537−6910', 'The fastest young pulsar, in another galaxy', [], {}],
];
// Too new for the table. Fonseca+ 2021, Riley+ 2021; Romani+ 2022; Tan+ 2018; CHIME and STARE2 2020.
const ADDED = [
  { PSRJ: 'J0740+6620', RAJ2000: '07 40 45.8', DEJ2000: '+66 20 33.6', P0: 0.0028857364, P1: 1.22e-20, Dist: 1.14, Type: '', Assoc: '', f: ['PSR J0740+6620', 'The heaviest whose size is known', [], { mass: 2.08, km: 12.4, sized: 'NICER, 2021' }] },
  { PSRJ: 'J0952-0607', RAJ2000: '09 52 08.3', DEJ2000: '-06 07 23.5', P0: 0.0014137983, P1: 4.8e-21, Dist: 1.7, Type: '', Assoc: '', f: ['PSR J0952−0607', 'Perhaps the heaviest known, close to collapse', [], { mass: 2.35 }] },
  { PSRJ: 'J0250+5854', RAJ2000: '02 50 17.8', DEJ2000: '+58 54 01.3', P0: 23.53537848, P1: 2.716e-14, Dist: 1.56, Type: '', Assoc: '', f: ['PSR J0250+5854', 'One turn takes 23.5 seconds', [], {}] },
  { PSRJ: 'J1935+2154', RAJ2000: '19 34 55.6', DEJ2000: '+21 53 47.8', P0: 3.24506, P1: 1.43e-11, Dist: 9, Type: 'AXP', Assoc: '', f: ['SGR 1935+2154', 'Sent the first fast radio burst from our own galaxy', [], {}] },
];
const col = { n: [], j: [], ra: [], dec: [], p: [], d: [], pc: [], k: [], in: {} }, top = {}, sig = (v, n) => +(+v).toPrecision(n);
const have = new Set(rows.map(r => r.PSRJ));
for (const r of [...rows, ...ADDED.filter(a => !have.has(a.PSRJ))]) {
  const ra = six(r.RAJ2000, 15), dec = six(r.DEJ2000, 1), P = +r.P0; if (!(P > 0) || isNaN(ra) || isNaN(dec)) continue;
  const i = col.n.length, name = r.Name || r.PSRJ, f = r.f ?? FAMOUS.find(f => f[0] === name || f[0] === r.PSRJ)?.slice(1);
  col.n.push(name); col.j.push(r.PSRJ === name ? '' : r.PSRJ); col.ra.push(Math.round(ra * 1e4)); col.dec.push(Math.round(dec * 1e4));
  col.p.push(sig(P, 6)); col.d.push(+r.P1 > 0 ? sig(r.P1, 3) : 0); col.pc.push(+r.Dist > 0 ? Math.round(r.Dist * 1000) : 0);
  col.k.push(/AXP|SGR/.test(r.Type) ? 'M' : /XINS/.test(r.Type) ? 'X' : /RRAT/.test(r.Type) ? 'R' : 'P');
  const near = r.Assoc.match(/GC:([^,([]+)/)?.[1] ?? (/EXGAL:LMC/.test(r.Assoc) ? 'LMC' : /EXGAL:SMC/.test(r.Assoc) ? 'SMC' : ''); if (near) col.in[i] = near.trim();
  if (f) top[i] = f;
}
const missing = FAMOUS.filter(f => !Object.values(top).some(t => t[0] === f[1])).map(f => f[0]);
await writeFile(new URL('../data/pulsars.json', import.meta.url), JSON.stringify({ ...col, n: col.n.join('\n'), j: col.j.join('\n'), k: col.k.join(''), top }));
console.log(col.n.length, 'neutron stars,', Object.keys(top).length, 'famous; missing', missing);
