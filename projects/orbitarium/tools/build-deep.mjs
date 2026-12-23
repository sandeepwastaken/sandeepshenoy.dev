// Builds data/deep.json: what each deep-sky object really is, so it can be visited.
// Distances, velocities and masses are typed in from the literature (SEDS Messier pages, NED,
// Harris 2010 for globular clusters, GRAVITY, EHT, Gaia Collaboration for black holes). The tilt and
// direction of every galaxy come from HyperLEDA (VII/237) on VizieR.
//   node tools/build-deep.mjs
import { readFile, writeFile } from 'node:fs/promises';
const sky = JSON.parse(await readFile(new URL('../data/sky.json', import.meta.url), 'utf8'));
const out = {}, table = s => Object.fromEntries(s.trim().split(/\s*,\s*/).map(r => { const i = r.lastIndexOf(' '); return [r.slice(0, i), +r.slice(i + 1)]; }));

const KPC = table(`M 1 2.0, M 2 11.5, M 3 10.4, M 4 1.9, M 5 7.5, M 6 .49, M 7 .28, M 8 1.25, M 9 7.9, M 10 4.4, M 11 1.88, M 12 5.1, M 13 7.1, M 14 9.3, M 15 10.4, M 16 1.74,
M 17 1.7, M 18 1.3, M 19 8.8, M 20 1.26, M 21 1.2, M 22 3.2, M 23 .63, M 24 3, M 25 .62, M 26 1.6, M 27 .39, M 28 5.5, M 29 1.2, M 30 8.1, M 34 .47, M 35 .86, M 36 1.26, M 37 1.38, M 38 1.07, M 39 .31,
M 41 .71, M 42 .412, M 43 .412, M 44 .187, M 45 .136, M 46 1.5, M 47 .49, M 48 .77, M 50 .88, M 52 1.4, M 53 17.9, M 54 26.5, M 55 5.4, M 56 10.1, M 57 .79, M 62 6.7, M 67 .86, M 68 10.3, M 69 8.8,
M 70 9, M 71 4, M 72 17, M 75 20.9, M 76 .78, M 78 .4, M 79 12.9, M 80 10, M 92 8.3, M 93 1.03, M 97 .8, M 103 2.5, M 107 6.4, NGC 104 4.5, NGC 5139 5.2, NGC 2264 .72, Cr 140 .405, IC 2602 .15,
Cr 39 .17, C 41 .047, Cr 256 .086, NGC 869 2.3, NGC 884 2.3, NGC 2244 1.5, NGC 2362 1.4, NGC 2451 .19, NGC 2516 .41, NGC 3532 .48, NGC 6231 1.6, IC 2391 .15, NGC 3372 2.3, NGC 292 62.5, PGC 17223 49.7`);
const MPC = table(`M 31 .765, M 32 .765, M 33 .86, M 49 17.1, M 51 8.58, M 58 19.5, M 59 15, M 60 16.9, M 61 16.1, M 63 8.9, M 64 5.3, M 65 12.6, M 66 11.1, M 74 9, M 77 14, M 81 3.6, M 82 3.53, M 83 4.66,
M 84 18.4, M 85 17.9, M 86 16.4, M 87 16.8, M 88 16, M 89 15.3, M 90 16.5, M 91 16.2, M 94 4.7, M 95 10.1, M 96 10.9, M 98 16, M 99 15, M 100 16.2, M 101 6.7, M 102 15.3, M 104 9.55, M 105 11.1, M 106 7.6, M 108 14, M 109 25, M 110 .82`);
const KMS = table(`M 31 -300, M 32 -200, M 33 -179, M 49 981, M 51 463, M 58 1517, M 59 400, M 60 1110, M 61 1566, M 63 484, M 64 408, M 65 807, M 66 727, M 74 657, M 77 1137, M 81 -34, M 82 203, M 83 513, M 84 1017, M 85 729,
M 86 -244, M 87 1284, M 88 2281, M 89 340, M 90 -235, M 91 486, M 94 308, M 95 778, M 96 897, M 98 -142, M 99 2407, M 100 1571, M 101 241, M 102 672, M 104 1024, M 105 911, M 106 448, M 108 699, M 109 1048, M 110 -241, PGC 17223 262, NGC 292 146`);
// Ages of clusters, billions of years.
const AGE = table(`M 6 .095, M 7 .2, M 11 .25, M 18 .03, M 21 .008, M 23 .3, M 25 .09, M 26 .09, M 29 .013, M 34 .2, M 35 .15, M 36 .025, M 37 .4, M 38 .25, M 39 .28, M 41 .2, M 44 .65, M 45 .11, M 46 .25, M 47 .07, M 48 .4, M 50 .14, M 52 .06, M 67 4, M 93 .1, M 103 .02, C 41 .65,
Cr 256 .45, IC 2602 .05, Cr 39 .07, NGC 869 .014, NGC 884 .014, NGC 2244 .003, NGC 2362 .005, NGC 2451 .05, NGC 2516 .14, NGC 3532 .3, NGC 6231 .006, IC 2391 .05, Cr 140 .035, M 24 .22`);
// How each notable galaxy is built: arms, their winding (degrees), strength of the wave, bar, bulge.
const spiral = (arms, pitch, wave, more) => ({ arms, pitch, wave, ...more });
const SHAPE = {
  'M 31': spiral(2, 9, .5, { bulge: .1, ring: 0, dust: 1.4 }), 'M 33': spiral(2, 26, .35, { bulge: .02, star: 1.4 }), 'M 51': spiral(2, 20, 1, { bulge: .05, star: 1.3, dust: 1.4 }), 'M 58': spiral(2, 13, .5, { bar: .3 }), 'M 61': spiral(2, 20, .7, { bar: .2 }),
  'M 63': spiral(0, 15, 0, { bulge: .06 }), 'M 64': spiral(2, 8, .3, { dust: 3, bulge: .1 }), 'M 65': spiral(2, 9, .5, { bulge: .09 }), 'M 66': spiral(2, 20, .8, { bar: .25, dust: 1.5 }), 'M 74': spiral(2, 16, .9, { bulge: .04 }), 'M 77': spiral(2, 14, .5, { glow: 1.8 }),
  'M 81': spiral(2, 14, .9, { bulge: .1 }), 'M 82': { ragged: .35, wind: 1, star: .7, dust: 2.4, glow: .4, thick: .05 }, 'M 83': spiral(2, 17, .9, { bar: .28, star: 1.4 }), 'M 88': spiral(2, 13, .6), 'M 90': spiral(2, 10, .5, { star: .5 }), 'M 91': spiral(2, 14, .8, { bar: .38, ratio: .79, angle: 150 }), 'M 94': { ring: .4, bulge: .09, glow: 1.6 },
  'M 95': spiral(2, 12, .7, { bar: .3, ratio: .68, angle: 13 }), 'M 96': spiral(2, 12, .5, { bar: .15 }), 'M 98': spiral(2, 16, .5), 'M 99': spiral(3, 22, .8, { star: 1.3 }), 'M 100': spiral(2, 17, .9, { bar: .15 }), 'M 101': spiral(4, 23, .7, { bulge: .03, star: 1.4 }), 'M 102': { star: .15, bulge: .12, dust: 1.6, thick: .015 },
  'M 104': { ring: .72, bulge: .12, glow: 2.4, halo: .8, dust: 2.4, star: .4, thick: .012, flat: .78, swarm: 600, ratio: .21, angle: 90 }, 'M 106': spiral(2, 15, .8), 'M 108': { bulge: .02, star: 1 }, 'M 109': spiral(2, 13, .8, { bar: .35 }), 'M 87': { core: .06, flat: .92, jet: 1, swarm: 1200 },
  'NGC 292': { ragged: .4, glow: .15, star: 1.1, dust: .4 }, 'PGC 17223': { ragged: .3, glow: .15, star: 1.5, bar: .4, dust: .5 },
};
const NEBULA = { 'M 57': { waist: .62, tall: 1.25 }, 'M 27': { waist: .72, tall: .8, thick: .2 }, 'M 76': { waist: .4, tall: 1.1 }, 'M 97': { waist: .85, tall: .95 }, 'M 16': { hollow: .22 }, 'M 42': { hollow: .24, gain: 1.4 }, 'M 45': { veil: 1 } };

// Beyond the Messier list: [id, name, type, ra, dec, mag, arcminutes, other name, facts]
const MORE = [
  ['Sgr A*', 'Our galaxy’s black hole', 'bh', 266.4168, -29.0078, null, null, 'Sagittarius A*', { pc: 8277, mass: 4.3e6, spin: .9, tilt: 30, turned: 60, puffy: .8, radio: 1, known: 'Tilt under about 35° and a fast spin are what the Event Horizon Telescope’s 2022 images favor; neither is settled.', feed: 'a trickle of hot, thin gas' }],
  ['M87*', 'The first photographed black hole', 'bh', 187.7059, 12.3911, null, null, 'Powehi', { pc: 16.8e6, mass: 6.5e9, z: .00428, foreign: 1, spin: .9, tilt: 163, turned: 288, puffy: 1.1, jet: 1, radio: 1, known: 'Its jet fixes the tilt at 17° and the direction at 288°. The gas turns clockwise. A spin near 0.9 fits the 2019 images best but is not settled.', feed: 'hot, thin gas falling in from its galaxy' }],
  ['Cygnus X-1', 'The first black hole found', 'bh', 299.5903, 35.2016, 8.9, null, 'HDE 226868', { pc: 2220, mass: 21.2, hot: 34000, spin: .98, tilt: 152.5, turned: 334, thin: 1, known: 'Measured: tilted 27.5° to our view, turning clockwise, with one of the fastest spins known (over 0.95).', feed: 'gas pulled off a blue supergiant' }],
  ['V404 Cygni', 'A black hole with a small companion', 'bh', 306.0159, 33.8673, null, null, 'V404 Cyg', { pc: 2390, mass: 9, hot: 4700, spin: .92, tilt: 67, turned: 344, thin: .8, gap: 15, outer: 60, puffy: .05, known: 'Tilted 67°. Between outbursts, as now, its disc stops well short of the hole and only a faint haze fills the gap.', feed: 'gas pulled off an orange giant' }],
  ['Gaia BH1', 'The nearest known black hole', 'bh', 262.1712, -.5811, 13.8, null, '', { pc: 477, mass: 9.6, dark: 1, known: 'Its spin has never been measured, so it is drawn without any.' }],
  ['Gaia BH3', 'The heaviest known stellar black hole nearby', 'bh', 294.8280, 14.9310, 11.2, null, '', { pc: 590, mass: 32.7, dark: 1, known: 'Its spin has never been measured, so it is drawn without any.' }],
  ['TON 618', 'Among the heaviest black holes known', 'qso', 187.1041, 31.4770, 15.9, null, '', { z: 2.219, mass: 4.07e10, hot: 7800, foreign: 1, spin: .7, tilt: 40, turned: 25, thin: 1, known: 'Its spin and tilt are unknown; those here are typical guesses.' }],
  ['3C 273', 'The first quasar', 'qso', 187.2779, 2.0524, 12.9, null, '', { z: .1583, mass: 2.6e8, hot: 13000, foreign: 1, spin: .8, tilt: 12, turned: 222, thin: 1, jet: .5, known: 'Tilted 12° with its jet at 222°, as measured by the GRAVITY instrument and radio telescopes. The spin is a guess.' }],
  ['Abell 370', 'Gravitational lens', 'lens', 39.9704, -1.5769, null, 4, 'The Dragon Arc', { z: .375, einstein: 38, second: .4 }],
  ['Abell 1689', 'Gravitational lens', 'lens', 197.8729, -1.3411, null, 5, '', { z: .183, einstein: 45, second: 0 }],
  ['Abell 2218', 'Gravitational lens', 'lens', 248.9567, 66.2117, null, 4, '', { z: .171, einstein: 29, second: .36 }],
  ['SMACS 0723', 'Webb’s first deep field', 'lens', 110.8268, -73.4546, null, 3, '', { z: .39, einstein: 25, second: 0 }],
  ['Cosmic Horseshoe', 'An almost complete Einstein ring', 'lens', 177.1381, 19.5008, null, .55, 'SDSS J1148+1930', { z: .446, einstein: 5.1, count: 5, quasar: 1 }],
  ['Einstein Cross', 'One quasar seen four times', 'lens', 340.1259, 3.3585, null, .1, 'QSO 2237+0305', { z: .0394, einstein: .9, count: 1, quasar: .8 }],
  ['Cartwheel', 'A ring of new stars left by a collision', 's', 9.4213, -33.7163, 15.2, 1.1, 'ESO 350-40', { z: .0302, ring: .86, bulge: .09, glow: .6, star: 3, dust: .6, ratio: .76, angle: 120 }],
  ['Hoag’s Object', 'A near-perfect ring galaxy', 's', 229.3100, 21.5853, 16, .28, '', { z: .0424, ring: .74, bulge: .12, dust: .3, star: 1.6, ratio: .96, angle: 0 }],
  ['NGC 5128', 'Centaurus A', 'e', 201.3651, -43.0191, 6.8, 25.7, 'C 77', { pc: 3.8e6, kms: 547, jet: 1, belt: 1, core: .08, flat: .85 }],
  ['NGC 1300', 'The great barred spiral', 's', 49.9208, -19.4111, 10.4, 6.2, '', { pc: 18.8e6, kms: 1577, ...spiral(2, 12, 1, { bar: .5, bulge: .05 }) }],
  ['NGC 1365', 'Great Barred Spiral of Fornax', 's', 53.4015, -36.1404, 9.6, 11.2, '', { pc: 18.1e6, kms: 1636, ...spiral(2, 15, 1, { bar: .45, bulge: .05, dust: 1.4 }) }],
  ['NGC 4565', 'Needle Galaxy', 's', 189.0866, 25.9877, 9.6, 15.8, 'C 38', { pc: 11.9e6, kms: 1230, bulge: .07, dust: 1.8, thick: .014, ...spiral(2, 12, .4) }],
  ['NGC 253', 'Sculptor Galaxy', 's', 11.8880, -25.2882, 7.1, 27.5, 'C 65', { pc: 3.5e6, kms: 243, ...spiral(2, 18, .5, { bar: .2, dust: 1.6 }) }],
  ['NGC 7293', 'Helix Nebula', 'pn', 337.4107, -20.8373, 7.6, 16, 'C 63', { pc: 200, waist: .7, tall: .7, thick: .2 }],
  ['NGC 6960', 'Veil Nebula', 'snr', 312.75, 30.67, 7, 180, 'Cygnus Loop', { pc: 735, hollow: 1 }],
];
const C = 299792.458;
/** Flat universe, H0 = 70, 30% matter: comoving distance and how far away it looks, in parsecs. */
function cosmos(z) { let s = 0; const n = 400; for (let i = 0; i < n; i++) s += z / n / Math.sqrt(.3 * (1 + z * (i + .5) / n) ** 3 + .7); const d = s * C / 70 * 1e6; return { pc: d, angular: d / (1 + z) }; }
const size = dim => { const m = String(dim ?? '').match(/[\d.]+/g); return m ? +m[0] / 2 : null; };       // arcminutes, radius
const round = v => +v.toPrecision(4);

async function tilt(ra, dec) {
  const u = `https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=VII/237/pgc&-c=${ra}${dec < 0 ? '-' : '%2B'}${Math.abs(dec)}&-c.rm=4&-out.max=1&-sort=-logD25&-out=MType,logD25,logR25,PA`;
  for (let k = 0; k < 3; k++) try {
    const row = (await (await fetch(u, { signal: AbortSignal.timeout(30000) })).text()).split('\n').filter(l => l && l[0] !== '#')[3];
    if (!row) return null;
    const [type, , r, pa] = row.split('\t').map(s => s.trim());
    return { hubble: type, ratio: r ? round(10 ** -r) : 1, angle: pa ? +pa : 0 };
  } catch { /* try again */ }
  return null;
}
const jobs = [];
for (const [id, , type, ra, dec, , dim] of sky.dsos) {
  const pc = KPC[id] ? KPC[id] * 1e3 : MPC[id] ? MPC[id] * 1e6 : null;
  if (!pc) continue;
  const o = out[id] = { pc, r: round(pc * (size(dim) ?? 5) * Math.PI / 10800), ...SHAPE[id], ...NEBULA[id] };
  if (AGE[id]) o.age = AGE[id]; else if (type === 'gc') o.age = 12;
  if (KMS[id]) o.z = round(KMS[id] / C);
  if (/^(s|e|i|sd)$/.test(type) && o.ratio === undefined) jobs.push([o, ra, dec, type]);
}
const more = MORE.map(([id, name, type, ra, dec, mag, dim, alt, f]) => {
  const o = { ...f };
  if (o.kms) { o.z = round(o.kms / C); delete o.kms; }
  if (o.z && !o.pc) { const c = cosmos(o.z); o.pc = round(c.pc); o.seen = round(c.angular); }
  const from = o.seen ?? o.pc;
  if (dim) o.r = round(from * dim / 2 * Math.PI / 10800);
  if (type === 'lens') o.einstein = round(o.einstein / 60 / (dim / 2));     // as a share of the drawn radius
  if (/^(s|e)$/.test(type) && o.ratio === undefined) jobs.push([o, ra, dec, type]);
  out[id] = o;
  return [id, name, type, ra, dec, mag ?? 99, dim ? String(dim) : '', alt];
});
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) { const t = await tilt(j[1], j[2]); if (t) Object.assign(j[0], t); else console.log('no tilt for', j); } }));
await writeFile(new URL('../data/deep.json', import.meta.url), JSON.stringify({ more, facts: out }));
console.log(Object.keys(out).length, 'objects;', out['M 31'], out['M 104'], out['TON 618'], out['Abell 370']);
