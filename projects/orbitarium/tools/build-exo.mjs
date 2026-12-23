// Known planets of other stars, from the NASA Exoplanet Archive table "pscomppars" (as CSV).
// node tools/build-exo.mjs <file.csv>
import { readFileSync, writeFileSync } from 'node:fs';
const [head, ...rows] = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m => m[2] ?? m[1]));
const at = Object.fromEntries(head.map((h, i) => [h, i])), hosts = new Map(), num = (v, d = 4) => v === '' || v === undefined || !isFinite(+v) ? null : +(+v).toPrecision(d);
for (const r of rows) {
  const g = k => r[at[k]], name = g('hostname'); if (!name) continue;
  if (!hosts.has(name)) hosts.set(name, { n: name, h: +(g('hip_name').match(/HIP (\d+)/)?.[1] ?? 0) || undefined, g: g('gaia_dr3_id').match(/(\d+)$/)?.[1], p: [+(+g('ra')).toFixed(5), +(+g('dec')).toFixed(5)],
    d: num(g('sy_dist')), m: num(g('sy_vmag')) ?? num(g('sy_gaiamag')), s: [num(g('st_teff')), num(g('st_rad')), num(g('st_mass'))], w: [] });
  // name, radius (Earths), mass (Earths), period (days), distance (AU), eccentricity, tilt, warmth (K), year, method
  hosts.get(name).w.push([g('pl_name').replace(name, '').trim() || g('pl_name'), num(g('pl_rade'), 3), num(g('pl_bmasse'), 3), num(g('pl_orbper'), 6), num(g('pl_orbsmax')), num(g('pl_orbeccen'), 2), num(g('pl_orbincl')), num(g('pl_eqt'), 3), +g('disc_year') || null, g('discoverymethod')]);
}
const methods = [...new Set([...hosts.values()].flatMap(h => h.w.map(p => p[9])))]; for (const h of hosts.values()) { h.w.sort((a, b) => (a[4] ?? 1e9) - (b[4] ?? 1e9)); for (const p of h.w) p[9] = methods.indexOf(p[9]); }
writeFileSync(new URL('../data/planets.json', import.meta.url), JSON.stringify({ methods, hosts: [...hosts.values()] }));
console.log({ hosts: hosts.size, planets: rows.length });
