// Rebuilds data/sky.json from the pinned d3-celestial data release (BSD-3-Clause, Olaf Frohn).
// Sources inside that release: XHIP stars (Anderson & Francis 2012, VizieR V/137D), IAU
// constellation figures, Messier data (SEDS), Saguaro Astronomy Club DSOs, and the Milky Way
// Outline Catalog (J. R. Vieira).
//
//   node tools/build-data.mjs            (needs network access to cdn.jsdelivr.net)
//
// Output is compact on purpose: positions in J2000 degrees rounded to 0.001 deg (3.6"), which is
// well under one screen pixel at the catalog view's narrowest field.
import { writeFile } from 'node:fs/promises';

const BASE = 'https://cdn.jsdelivr.net/npm/d3-celestial@0.7.35/data/';
const get = async f => {
  const r = await fetch(BASE + f);
  if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
  return r.json();
};

const r3 = x => Math.round(x * 1000) / 1000;
const ra360 = lon => (lon < 0 ? lon + 360 : lon);

const [stars, names, cons, lines, messier, bright, mw] = await Promise.all([
  get('stars.6.json'), get('starnames.json'), get('constellations.json'),
  get('constellations.lines.json'), get('messier.json'), get('dsos.bright.json'), get('mw.json'),
]);

// Stars: [ra, dec, mag, bv, hip]
const S = stars.features
  .map(f => [r3(ra360(f.geometry.coordinates[0])), r3(f.geometry.coordinates[1]),
    Math.round(f.properties.mag * 100) / 100, Math.round((parseFloat(f.properties.bv) || 0.6) * 100) / 100, +f.id])
  .sort((a, b) => a[2] - b[2]);
const inCat = new Set(S.map(s => s[4]));

// Star names: proper name and Bayer/Flamsteed designation with constellation.
const N = {};
for (const [hip, n] of Object.entries(names)) {
  if (!inCat.has(+hip)) continue;
  const desig = n.bayer ? `${n.bayer} ${n.c}` : n.flam ? `${n.flam} ${n.c}` : '';
  if (!n.name && !desig) continue;
  N[hip] = [n.name || '', desig];
}

// Constellations: id -> [name, genitive, labelRa, labelDec, rank, lines]
const L = Object.fromEntries(lines.features.map(f => [f.id,
  f.geometry.coordinates.map(seg => seg.map(([lon, lat]) => [r3(ra360(lon)), r3(lat)]))]));
const C = cons.features.map(f => [f.id, f.properties.name, f.properties.gen,
  r3(ra360(f.geometry.coordinates[0])), r3(f.geometry.coordinates[1]), +f.properties.rank, L[f.id] || []]);

// Deep sky: [id, name, type, ra, dec, mag, dim(arcmin string), alt designation]
const BRIGHT_NAMES = {
  'NGC 104': '47 Tucanae', 'NGC 5139': 'Omega Centauri', 'NGC 3372': 'Carina Nebula',
  'NGC 869': 'Double Cluster (h Persei)', 'NGC 884': 'Double Cluster (χ Persei)',
  'PGC 17223': 'Large Magellanic Cloud', 'NGC 292': 'Small Magellanic Cloud',
  'NGC 2244': 'Rosette Cluster', 'NGC 2264': 'Christmas Tree Cluster', 'IC 2602': 'Southern Pleiades',
  'NGC 6231': 'Northern Jewel Box', 'NGC 2516': 'Southern Beehive', 'NGC 3532': 'Wishing Well Cluster',
  'Cr 399': "Brocchi's Cluster (Coathanger)", 'Cr 140': 'Collinder 140', 'NGC 2451': 'NGC 2451',
  'NGC 2362': 'Tau Canis Majoris Cluster', 'Cr 39': 'Alpha Persei Cluster', 'C 41': 'Hyades',
  'Cr 256': 'Coma Star Cluster', GC: 'Galactic Centre (direction of Sgr A*)', 'NGC 598': 'Triangulum Galaxy', 'NGC 224': 'Andromeda Galaxy',
};
// Fuller common names where the source abbreviates them.
const MESSIER_NAMES = {
  M31: 'Andromeda Galaxy', M33: 'Triangulum Galaxy', M44: 'Beehive Cluster (Praesepe)', M51: 'Whirlpool Galaxy',
  M101: 'Pinwheel Galaxy', M104: 'Sombrero Galaxy', M7: 'Ptolemy’s Cluster', M81: 'Bode’s Galaxy', M24: 'Sagittarius Star Cloud',
  M83: 'Southern Pinwheel Galaxy', M102: 'Spindle Galaxy',
};
const D = [];
const seen = new Set();
for (const f of messier.features) {
  const p = f.properties;
  D.push([p.name.replace(/^M/, 'M '), MESSIER_NAMES[p.name] || p.alt || '', p.type, r3(ra360(f.geometry.coordinates[0])),
    r3(f.geometry.coordinates[1]), p.mag, String(p.dim || ''), p.desig || '']);
  if (p.desig) seen.add(p.desig.replace(/\s+/g, ' '));
}
for (const f of bright.features) {
  const p = f.properties, id = f.id.replace(/\s+/g, ' ');
  if (seen.has(id) || /^M \d/.test(id)) continue;
  const isPos = p.type === 'pos';
  D.push([id, BRIGHT_NAMES[id] || '', p.type, r3(ra360(f.geometry.coordinates[0])), r3(f.geometry.coordinates[1]),
    isPos ? 999 : p.mag, isPos ? '' : String(p.dim || ''), '']);
}

// Milky Way outlines, 5 brightness levels. Decimate to ~0.25 deg spacing.
const W = mw.features.map(f => f.geometry.coordinates.map(poly => poly.map(ring => {
  const out = [];
  let last = null;
  for (const [lon, lat] of ring) {
    const p = [Math.round(ra360(lon) * 10) / 10, Math.round(lat * 10) / 10];
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.25) continue;
    out.push(p); last = p;
  }
  return out;
})));

const out = {
  meta: {
    built: new Date().toISOString().slice(0, 10),
    source: 'd3-celestial 0.7.35 data (BSD-3-Clause, Olaf Frohn)',
    frame: 'ICRS / J2000, degrees',
  },
  stars: S, names: N, constellations: C, dsos: D, milkyway: W,
};
await writeFile(new URL('../data/sky.json', import.meta.url), JSON.stringify(out));
console.log(`stars ${S.length}, names ${Object.keys(N).length}, constellations ${C.length}, dsos ${D.length}`);
