// Builds data/stars.bin from the HYG 4.1 catalogue (David Nash, CC BY-SA 4.0): every star to
// magnitude 8.5 with its place in space, so that the sky can be drawn from anywhere in it.
//   node tools/build-stars.mjs path/to/hygdata_v41.csv
// Layout, little-endian: u32 count, u32 bytes of spectra JSON, that JSON (padded to 4), then
// columns: f32 x, y, z (parsecs, J2000 equatorial), u32 hip, i16 mag×100, i16 B−V×1000, u16 spectrum.
import { readFile, writeFile } from 'node:fs/promises';

const text = await readFile(process.argv[2], 'utf8');
const split = line => [...line.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m => m[2] ?? m[1]);
const [head, ...lines] = text.trim().split('\n');
const at = Object.fromEntries(split(head).map((k, i) => [k, i]));
const rows = [];
for (const line of lines) {
  const c = split(line), mag = +c[at.mag];
  if (c[at.id] === '0' || !(mag <= 8.5)) continue;
  // 100,000 pc marks a distance nobody has measured. Zero parallax says "far"; 0 mag·hip hides it.
  const dist = +c[at.dist], ra = +c[at.rarad], dec = +c[at.decrad];
  rows.push({ mag, hip: +c[at.hip] || 0, ci: c[at.ci] === '' ? 0.6 : +c[at.ci], sp: c[at.spect].trim().slice(0, 12),
    x: Math.cos(dec) * Math.cos(ra) * dist, y: Math.cos(dec) * Math.sin(ra) * dist, z: Math.sin(dec) * dist });
}
rows.sort((a, b) => a.mag - b.mag);
const spectra = [...new Set(rows.map(r => r.sp))], index = new Map(spectra.map((s, i) => [s, i]));
let json = JSON.stringify(spectra);
while (Buffer.byteLength(json) % 4) json += ' ';
const n = rows.length, col = (T, f) => Buffer.from(new T(rows.map(f)).buffer);
await writeFile(new URL('../data/stars.bin', import.meta.url), Buffer.concat([
  Buffer.from(new Uint32Array([n, Buffer.byteLength(json)]).buffer), Buffer.from(json),
  col(Float32Array, r => r.x), col(Float32Array, r => r.y), col(Float32Array, r => r.z), col(Uint32Array, r => r.hip),
  col(Int16Array, r => Math.round(r.mag * 100)), col(Int16Array, r => Math.round(r.ci * 1000)), col(Uint16Array, r => index.get(r.sp)),
]));
console.log(n, 'stars,', spectra.length, 'spectra');
