// "What is that dot?" Asks the public star and galaxy catalogues, straight from the browser:
// Gaia DR3 (1.8 billion stars), GLADE+ and HyperLEDA (galaxies), Milliquas (quasars).
// Only a position on the sky is sent, or the name typed into the search box when nothing here has it.
import { vecFromRaDec, RAD, DEG } from './astro.js?v=ca9a40051e';

const URL_ = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv';
async function ask(source, ra, dec, radius, columns, sort, most = 30) {
  const q = `${URL_}?-source=${source}&-c=${ra.toFixed(6)}${dec < 0 ? '-' : '%2B'}${Math.abs(dec).toFixed(6)}&-c.rs=${radius.toFixed(1)}&-out=${columns.map(encodeURIComponent).join(',')}&-out.max=${most}${sort ? '&-sort=' + sort : ''}`;
  const res = await fetch(q, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('catalogue answered ' + res.status);
  const rows = (await res.text()).split('\n').filter(l => l && l[0] !== '#');
  if (rows.length < 4) return [];
  const head = rows[0].split('\t').map(s => s.trim());
  return rows.slice(3).map(l => { const c = l.split('\t'); return Object.fromEntries(head.map((h, i) => [h, (c[i] ?? '').trim()])); });
}
const num = v => v === '' || v === undefined || isNaN(+v) ? null : +v;
const apart = (ra, dec, o) => Math.hypot((o.ra - ra) * Math.cos(dec * DEG), o.dec - dec) * 3600;
const hms = s => { const [h, m, x] = s.split(' ').map(Number); return (h + m / 60 + x / 3600) * 15; };
const dms = s => { const [d, m, x] = s.replace(/^[+-]/, '').split(' ').map(Number); return (d + m / 60 + x / 3600) * (s[0] === '-' ? -1 : 1); };
const seedOf = text => { let h = 7; for (const c of String(text)) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; return h; };

/** Flat universe, 30% matter, H0 = 70. */
export function comoving(z) { let s = 0; for (let i = 0; i < 200; i++) s += z / 200 / Math.sqrt(0.3 * (1 + z * (i + 0.5) / 200) ** 3 + 0.7); return s * 299792.458 / 70 * 1e6; }

export async function identify(ra, dec, radius) {
  const wide = Math.max(radius, 20);
  const asked = await Promise.allSettled([
    ask('I/355/gaiadr3', ra, dec, radius, ['Source', 'RA_ICRS', 'DE_ICRS', 'Plx', 'e_Plx', 'Gmag', 'BP-RP', 'Teff'], 'Gmag'),
    ask('VII/294/catalog', ra, dec, radius, ['RAJ2000', 'DEJ2000', 'Name', 'Type', 'z', 'Rmag', 'Bmag']),
    ask('VII/291/gladep', ra, dec, wide, ['GLADE+', 'PGC', 'HyperLEDA', 'RAJ2000', 'DEJ2000', 'Bmag', 'Kmag', 'zhelio', 'dL', 'M*']),
    ask('VII/237/pgc', ra, dec, wide, ['PGC', 'RAJ2000', 'DEJ2000', 'MType', 'logD25', 'logR25', 'PA', 'ANames']),
  ]);
  if (asked.every(a => a.status === 'rejected')) throw new Error('The star catalogues cannot be reached right now');
  const [stars, quasars, galaxies, shapes] = asked.map(a => a.status === 'fulfilled' ? a.value : []);

  const best = list => list.filter(o => isFinite(o.ra)).map(o => ({ o, d: apart(ra, dec, o) })).sort((a, b) => a.d - b.d)[0];
  const star = stars.map(s => ({ s, ra: +s.RA_ICRS, dec: +s.DE_ICRS, mag: +s.Gmag }))
    .map(o => ({ o, d: apart(ra, dec, o) })).sort((a, b) => (a.d / radius + a.o.mag * 0.12) - (b.d / radius + b.o.mag * 0.12))[0];
  const quasar = best(quasars.map(q => ({ q, ra: +q.RAJ2000, dec: +q.DEJ2000 })));
  const shape = best(shapes.map(g => ({ g, ra: hms(g.RAJ2000), dec: dms(g.DEJ2000), size: g.logD25 ? 10 ** +g.logD25 * 0.05 * 60 : 8 })).filter(g => apart(ra, dec, g) < Math.max(radius, g.size)));
  const galaxy = best(galaxies.map(g => ({ g, ra: +g.RAJ2000, dec: +g.DEJ2000 })).filter(g => apart(ra, dec, g) < Math.max(radius, shape?.o.size ?? 0) && num(g.g.zhelio) > 0.0003));

  if (quasar && !(star && star.d < quasar.d - 2 && apart(star.o.ra, star.o.dec, quasar.o) > 2)) {
    const { q } = quasar.o, z = num(q.z);
    const heavy = z && num((await ask('J/ApJS/249/17', quasar.o.ra, quasar.o.dec, 3, ['logMBH', 'q_logMBH']).catch(() => []))[0]?.logMBH);
    if (z) return { kind: 'dso', id: q.Name, name: '', type: 'qso', typeName: { B: 'Blazar', A: 'Active galaxy', N: 'Active galaxy', K: 'Active galaxy', R: 'Radio galaxy' }[q.Type?.[0]] ?? 'Quasar', ra: quasar.o.ra, dec: quasar.o.dec, mag: num(q.Rmag) ?? num(q.Bmag), dim: '', alt: '', v: vecFromRaDec(quasar.o.ra, quasar.o.dec), found: 'Milliquas',
      deep: { z, pc: comoving(z), mass: heavy > 5 ? 10 ** heavy : null, guess: heavy > 5 ? 'from its spectrum; could be off threefold' : null, hot: 9000 + seedOf(q.Name) % 5000, foreign: 1, typical: /^[ANKR]/.test(q.Type) ? 4e7 : 5e8, ...(/^[BR]/.test(q.Type) ? { jet: 0.9 } : {}), ...(/^B/.test(q.Type) ? { tilt: 4 + seedOf(q.Name) % 5 } : {}) } };
  }
  const near = galaxy ?? shape;
  if (near && !(star && star.o.mag < 14 && star.d < near.d) && !(star && star.d < 2.5 && near.d > 6)) {
    const g = galaxy?.o.g, s = shape && (!galaxy || apart(galaxy.o.ra, galaxy.o.dec, shape.o) < 15) ? shape.o.g : null;
    const z = num(g?.zhelio), pc = z ? (z > 0.02 ? comoving(z) : (num(g.dL) ?? z * 4280) * 1e6) : null;
    const pgc = s?.PGC || g?.PGC, id = pgc ? 'PGC ' + pgc : 'GLADE ' + g['GLADE+'], seed = seedOf(id), mt = s?.MType ?? '';
    const type = /^E/.test(mt) ? 'e' : /^S/.test(mt) ? 's' : /^I/.test(mt) ? 'i' : seed % 10 < 6 ? 's' : 'e';
    const arc = s?.logD25 ? 10 ** +s.logD25 * 0.05 : null, r = pc && arc ? pc / (1 + z) * arc * Math.PI / 10800 : 14000;
    const nice = s?.ANames?.split(/\s+/).find(n => /^(NGC|IC|UGC)\d/.test(n))?.replace(/^([A-Z]+)0*(\d)/, '$1 $2');
    return { kind: 'dso', id: nice ?? id, name: '', type, typeName: { e: 'Elliptical galaxy', s: 'Spiral galaxy', i: 'Irregular galaxy' }[type], ra: near.o.ra, dec: near.o.dec, mag: num(g?.Bmag), dim: arc ? (arc * 2).toFixed(2) : '', alt: nice ? id : '',
      v: vecFromRaDec(near.o.ra, near.o.dec), found: galaxy ? 'GLADE+ and HyperLEDA' : 'HyperLEDA',
      deep: { z: z ?? 0, pc: pc ?? 1.5e8, unsure: !pc, r, hubble: mt, guessed: !mt, ratio: s?.logR25 ? 10 ** -s.logR25 : 0.45 + (seed % 50) / 100, angle: num(s?.PA) ?? seed % 180, stars: num(g?.['M*']),
        arms: 2 + (seed >> 4) % 2, pitch: 11 + (seed >> 6) % 14, wave: 0.3 + ((seed >> 9) % 7) / 10, bar: (seed >> 12) % 3 ? 0 : 0.32, bulge: 0.05 + ((seed >> 14) % 6) / 100 } };
  }
  if (!star) return null;
  const { s } = star.o, plx = num(s.Plx), err = num(s.e_Plx), c = num(s['BP-RP']) ?? 0.8, sure = plx > 0 && plx > 3 * err;
  return { kind: 'star', i: 'gaia' + s.Source, hip: 0, gaia: s.Source, name: '', desig: '', label: 'Gaia star …' + s.Source.slice(-6), ra: star.o.ra, dec: star.o.dec, mag: star.o.mag, bv: c * 0.8, teff: num(s.Teff), dist: sure ? 1000 / plx : 1e5, spect: '',
    v: vecFromRaDec(star.o.ra, star.o.dec), found: 'Gaia DR3' };
}

/** Anything with a name, from NASA's Extragalactic Database and then SIMBAD, through the CDS name resolver. */
/** A name that is itself a place on the sky, as white dwarfs and faint stars have: WD J1330+6435, SDSS J133001.17+643523.6. */
async function placed(name) {
  const m = name.replace(/[−–]/g, '-').match(/^(WD|SDSS|LSPM|2MASS|Gaia|PSO)? ?J ?(\d\d)(\d\d)(\d\d(?:\.\d+)?)? ?([+-])(\d\d)(\d\d)(\d\d(?:\.\d+)?)?$/i); if (!m) return null;
  const [, book, h, min, sec, sign, d, dm, ds] = m, ra = (+h + min / 60 + (sec ?? 30) / 3600) * 15, dec = (+d + dm / 60 + (ds ?? 30) / 3600) * (sign === '-' ? -1 : 1), dwarf = /^wd$/i.test(book ?? '');
  if (dwarf || !sec) {
    const rows = await ask('J/MNRAS/508/3877/maincat', ra, dec, sec ? 45 : 620, ['WDJname', 'GaiaEDR3', 'RA_ICRS', 'DE_ICRS', 'Plx', 'Gmag', 'BP-RP', 'TeffH', 'loggH', 'MassH'], null, 60);
    const w = rows.find(r => r.WDJname.startsWith(`WDJ${h}${min}`) && r.WDJname.slice(12, 17) === sign + d + dm); if (!w && dwarf) return null;
    if (w) { const mass = num(w.MassH) ?? 0.6, g = num(w.loggH) ?? 8, T = num(w.TeffH) ?? 6000, plx = num(w.Plx); return { kind: 'star', i: 'gaia' + w.GaiaEDR3, hip: 0, gaia: w.GaiaEDR3, name: '', desig: '', label: name, ra: +w.RA_ICRS, dec: +w.DE_ICRS, mag: +w.Gmag, bv: (num(w['BP-RP']) ?? 0.8) * 0.8, teff: T, dist: plx > 0 ? 1000 / plx : 1e5, spect: 'D', wd: [Math.sqrt(mass / 10 ** (g - 4.438)), T, mass], v: vecFromRaDec(+w.RA_ICRS, +w.DE_ICRS), found: 'Gaia white dwarf catalogue' }; }
  }
  if (!sec || !ds) return null;
  const o = await identify(ra, dec, 6); if (o?.kind === 'star') o.label = name; return o;
}
export async function lookup(name) {
  // Newly named stars are missing from the name services for months, but their names say where they are.
  const own = await placed(name.trim()).catch(() => null); if (own) return own;
  for (const book of ['N', 'S']) {
    let text; try { const res = await fetch(`https://vizier.cfa.harvard.edu/viz-bin/nph-sesame/-oI/${book}?${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(book === 'N' ? 12000 : 7000) }); if (!res.ok) continue; text = await res.text(); } catch { continue; }
    const at = text.match(/^%J ([\d.]+) ([+-]?[\d.]+)/m); if (!at) continue;
    const ra = +at[1], dec = +at[2], o = await identify(ra, dec, 5); if (!o) return null;
    if (o.kind === 'star') { if (/^%C(\.\d+)? *(G|QSO|GClstr|GGroup)/m.test(text)) return null; o.label = name; } else if (o.id.replace(/\W/g, '').toLowerCase() !== name.replace(/\W/g, '').toLowerCase()) o.name ||= name;
    return o;
  }
  return null;
}
export { seedOf, RAD };
