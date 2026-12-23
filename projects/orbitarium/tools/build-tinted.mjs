// White dwarfs whose own atmospheres color them: data/tinted.json
//   node tools/build-tinted.mjs paper.txt
// paper.txt: `pdftotext -layout` of Hollands (2026), "Any colour you like: the diverse chromaticities of white dwarfs",
// RASTI, arXiv:2610.18966. Tables C3 (gas pressed so hard it swallows red light), C4 (carbon) and C5 (metals) give each star's color.
// Distances, brightness, temperature and weight: Gentile Fusillo et al. (2021), J/MNRAS/508/3877 at VizieR.
import { readFileSync, writeFileSync } from 'node:fs';
const text = readFileSync(process.argv[2], 'utf8'), part = (a, b) => text.slice(text.indexOf(`\nTable ${a}. Colour information`), text.indexOf(b, text.indexOf(`\nTable ${a}. Colour information`)));
const rows = [['H', part('C3', 'Table C4.')], ['C', part('C4', 'Table C5.')], ['M', part('C5', 'RASTI 000')]].flatMap(([why, t]) => [...t.matchAll(/(\d{6}\.\d\d[+−-]\d{6}\.\d)\d?\s+\([\d., ]+\)\s+[\d -]+?\s*(#[0-9A-F]{6})/g)].map(m => ({ why, j: m[0].match(/^\S+/)[0].replace('−', '-'), hex: m[2] })));
console.log(rows.length, 'stars in the paper');
// Measured with the right gas in the model, for those the paper singles out.
const BETTER = { '133001.17+643523.69': [4240, 8.22], '235645.10-205449.94': [4040, 8.0] };
// One question for all of them. The two lists can disagree in the last digits of a name, so its first digits decide.
const place = j => [(+j.slice(0, 2) + j.slice(2, 4) / 60 + j.slice(4, 9) / 3600) * 15, (+j.slice(10, 12) + j.slice(12, 14) / 60 + j.slice(14) / 3600) * (j[9] === '-' ? -1 : 1)];
const columns = ['WDJname', 'GaiaEDR3', 'RA_ICRS', 'DE_ICRS', 'Plx', 'Gmag', 'BP-RP', 'TeffH', 'loggH', 'TeffHe', 'loggHe'], out = [];
const list = rows.map(r => place(r.j).map((v, i) => (i && v >= 0 ? '+' : '') + v.toFixed(5)).join(' '));
const res = await fetch('https://vizier.cfa.harvard.edu/viz-bin/asu-tsv', { method: 'POST', body: ['-source=J/MNRAS/508/3877/maincat', '-out=' + columns.join(','), '-c.rs=45', '-c=<<====X', ...list, '====X', ''].join('\n'), signal: AbortSignal.timeout(80000) });
const found = (await res.text()).split('\n').filter(l => /^WDJ\d/.test(l)).map(l => l.split('\t').map(c => c.trim()));
console.log(found.length, 'rows from the catalogue');
for (const r of rows) {
  const [a, d] = place(r.j), near = found.map(c => ({ c, off: Math.hypot((c[2] - a) * Math.cos(d * Math.PI / 180), c[3] - d) * 3600 })).sort((x, y) => x.off - y.off)[0];
  if (!near || near.off > 45) { console.log('not in the catalogue:', r.j); continue; }
  const [, gaia, ra, dec, plx, mag, color, th, gh, the, ghe] = near.c, [T, g] = BETTER[r.j] ?? [+the || +th || null, +ghe || +gh || 8];
  if (!(+plx > 0)) { console.log('no distance:', r.j); continue; }
  out.push([r.j, r.why, r.hex, gaia, +(+ra).toFixed(5), +(+dec).toFixed(5), +(1000 / plx).toFixed(2), +(+mag).toFixed(2), +(+color || 0.8).toFixed(2), T && Math.round(T), +(+g).toFixed(2)]);
}
out.sort((a, b) => a[6] - b[6]);
writeFileSync(new URL('../data/tinted.json', import.meta.url), JSON.stringify({ from: 'Hollands (2026), RASTI; Gentile Fusillo et al. (2021)', stars: out }));
console.log(out.length, 'written');
