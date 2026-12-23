// Packs Gaia DR3 stars of magnitude 8.4 to 11 (ESA Gaia archive, gaia_source_lite) into 15° squares, data/gaia/.
//   node tools/build-gaia.mjs <folder of csv files: ra,dec,phot_g_mean_mag,bp_rp>
// Each star is 6 bytes: u16 across, u16 up (shares of the square), u8 magnitude, u8 color.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
const S = 15, D = Math.PI / 180, dir = process.argv[2], out = new URL('../data/gaia/', import.meta.url);
const buf = await readFile(new URL('../data/stars.bin', import.meta.url)), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), [n, j] = new Uint32Array(ab, 0, 2);
const [X, Y, Z] = [0, 1, 2].map(k => new Float32Array(ab, 8 + j + k * n * 4, n));
const cell = v => (Math.floor((v[0] + 1) * 300) * 700 + Math.floor((v[1] + 1) * 300)) * 700 + Math.floor((v[2] + 1) * 300), grid = new Map();
for (let i = 0; i < n; i++) { const l = Math.hypot(X[i], Y[i], Z[i]), v = [X[i] / l, Y[i] / l, Z[i] / l], k = cell(v); (grid.get(k) ?? grid.set(k, []).get(k)).push(v); }
const known = v => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const w of grid.get(cell([v[0] + a / 300, v[1] + b / 300, v[2] + c / 300])) ?? []) if ((v[0] - w[0]) ** 2 + (v[1] - w[1]) ** 2 + (v[2] - w[2]) ** 2 < 9.4e-9) return true; return false; };
const tiles = new Map(), seen = new Set(); let kept = 0, twice = 0;
for (const f of await readdir(dir)) if (f.endsWith('.csv')) for (const l of (await readFile(`${dir}/${f}`, 'utf8')).split('\n').slice(1)) {
  if (!l) continue;
  const [ra, dec, g, c] = l.split(',').map(Number), v = [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];
  // Slices fetched in pieces may overlap.
  const name = `${ra.toFixed(6)},${dec.toFixed(6)}`; if (seen.has(name)) continue; seen.add(name);
  if (known(v)) { twice++; continue; }
  const b = Math.min(180 / S - 1, Math.floor((dec + 90) / S)), m = Math.max(1, Math.round(360 * Math.cos(((b + 0.5) * S - 90) * D) / S)), w = 360 / m, k = Math.min(m - 1, Math.floor(ra / w)), key = `${b}-${k}`;
  (tiles.get(key) ?? tiles.set(key, []).get(key)).push([(ra / w - k) * 65535, ((dec + 90) / S - b) * 65535, (g - 8.4) / 2.6 * 255, Math.max(0, Math.min(255, ((c || 0.9) + 0.5) * 50))]); kept++;
}
await mkdir(out, { recursive: true });
let bytes = 0;
for (const [key, list] of tiles) {
  list.sort((p, q) => p[2] - q[2]);
  const o = Buffer.alloc(list.length * 6);
  list.forEach((s, i) => { o.writeUInt16LE(Math.round(s[0]), i * 6); o.writeUInt16LE(Math.round(s[1]), i * 6 + 2); o[i * 6 + 4] = Math.round(s[2]); o[i * 6 + 5] = Math.round(s[3]); });
  await writeFile(new URL(key + '.bin', out), o); bytes += o.length;
}
console.log({ squares: tiles.size, kept, alreadyKnown: twice, MB: bytes / 1e6 });
