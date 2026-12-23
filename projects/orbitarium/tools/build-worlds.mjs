// Packs the maps of the planets and moons, and the slopes of the Moon and Mars from laser
// altimetry, small enough to ship. node tools/build-worlds.mjs <folder with the downloads>
// Sources: Solar System Scope (CC BY 4.0) for planets; USGS Astrogeology for Jupiter's moons;
// NASA SVS 4720 ldem_16_uint.tif (LOLA); PDS MOLA megt90n000eb.img. Needs ffmpeg.
import { execFileSync as run } from 'node:child_process';
import { readFileSync } from 'node:fs';
const dir = process.argv[2], out = new URL('../assets/worlds/', import.meta.url).pathname;
const web = (args, name, input, q = 4) => run('ffmpeg', ['-v', 'error', '-y', ...args, '-pix_fmt', q < 4 ? 'yuvj444p' : 'yuvj420p', '-q:v', String(q), out + name], { input, maxBuffer: 1 << 28 });
const pixels = (file, w, h, fmt = 'rgb24') => run('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', fmt, '-'], { maxBuffer: 1 << 29 });

for (const [from, to] of [['2k_mercury', 'mercury'], ['2k_venus_atmosphere', 'venus'], ['2k_mars', 'mars'], ['2k_jupiter', 'jupiter'], ['2k_saturn', 'saturn'], ['2k_uranus', 'uranus'], ['2k_neptune', 'neptune'], ['io', 'io']]) web(['-i', `${dir}/${from}.jpg`], to + '.jpg');
// Unmapped ground is filled from its neighbors, so that nobody lands on a black hole.
for (const m of ['europa', 'ganymede', 'callisto']) {
  const W = 2048, H = 1024, a = pixels(`${dir}/${m}.jpg`, W, H, 'gray'), v = Float32Array.from(a), ok = Uint8Array.from(a, x => x > 14 ? 1 : 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ok[y * W + x]) for (let k = 1; k < 5; k++) if (!a[y * W + (x + k) % W] || !a[Math.min(H - 1, y + k) * W + x] || !a[Math.max(0, y - k) * W + x]) { ok[y * W + x] = 0; break; }
  let lv = [{ w: W, h: H, v: v.map((x, i) => x * ok[i]), n: Float32Array.from(ok) }];
  while (lv.at(-1).w > 4) { const p = lv.at(-1), w = p.w / 2, h = p.h / 2, q = { w, h, v: new Float32Array(w * h), n: new Float32Array(w * h) }; for (let i = 0; i < p.v.length; i++) { const j = (Math.floor(i / p.w) >> 1) * w + ((i % p.w) >> 1); q.v[j] += p.v[i]; q.n[j] += p.n[i]; } lv.push(q); }
  const at = (l, x, y) => { const g = (i, j) => { j = Math.max(0, Math.min(l.h - 1, j)); const k = j * l.w + ((i % l.w) + l.w) % l.w; return [l.v[k], l.n[k]]; }; const u = x * l.w - 0.5, t = y * l.h - 0.5, i = Math.floor(u), j = Math.floor(t), a = u - i, b = t - j; const c = [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]; let s = 0, n = 0; for (const [p, q, w] of c) { const [x1, n1] = g(i + p, j + q); s += x1 * w; n += n1 * w; } return [s, n]; };
  const far = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    if (!ok[y * W + x]) for (let k = 3; k < lv.length; k++) { const [a1, n1] = at(lv[k], (x + 0.5) / W, (y + 0.5) / H), w = 0.25 ** k; s += a1 * w; n += n1 * w; }
    // Borrowed texture from the mapped ground opposite keeps the fill from looking airbrushed.
    const o = Math.min(H - 1, Math.max(0, H - 1 - y)) * W + (x + W / 3 | 0) % W, grit = ok[o] ? (v[o] - (at(lv[4], ((x + W / 3 | 0) % W) / W, (H - 1 - y) / H).reduce((p, q) => p / q) || v[o])) * 0.6 : 0;
    far[y * W + x] = Math.max(0, Math.min(255, ok[y * W + x] ? v[y * W + x] : s / Math.max(n, 1e-9) + grit));
  }
  web(['-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-i', '-'], m + '.jpg', far);
}
// Slopes east (red) and north (green), 128 = level, one step = 1/200.
function slopes(h, W, H, radius, w, name) {
  const hh = w / 2, k = W / w, small = new Float32Array(w * hh), o = Buffer.alloc(w * hh * 3);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += h[(y * k + j) * W + x * k + i]; small[y * w + x] = s / k / k; }
  const step = Math.PI * 2 * radius / w;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const c = Math.max(0.12, Math.cos((0.5 - (y + 0.5) / hh) * Math.PI)), e = (small[y * w + (x + 1) % w] - small[y * w + (x - 1 + w) % w]) / (2 * step * c), n = (small[Math.max(0, y - 1) * w + x] - small[Math.min(hh - 1, y + 1) * w + x]) / (2 * step);
    const f = v => Math.max(0, Math.min(255, Math.round(128 + v * 200)));
    o[(y * w + x) * 3] = f(e); o[(y * w + x) * 3 + 1] = f(n); o[(y * w + x) * 3 + 2] = 128;
  }
  web(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${hh}`, '-i', '-'], name, o, 3);
}
{ const b = readFileSync(`${dir}/ldem.tif`), W = 5760, H = 2880; const at = b.readUInt32LE(4), n = b.readUInt16LE(at); let strip = 0, cnt = 0; for (let i = 0; i < n; i++) { const p = at + 2 + i * 12; if (b.readUInt16LE(p) === 273) { cnt = b.readUInt32LE(p + 4); strip = cnt === 1 ? b.readUInt32LE(p + 8) : b.readUInt32LE(b.readUInt32LE(p + 8)); } if (b.readUInt16LE(p) === 259 && b.readUInt16LE(p + 8) !== 1) throw new Error('compressed'); }
  const h = new Float32Array(W * H); for (let i = 0; i < h.length; i++) h[i] = b.readUInt16LE(strip + i * 2) / 2; slopes(h, W, H, 1737400, 2880, 'moon-slopes.jpg'); }
{ const b = readFileSync(`${dir}/mars_h.img`), W = 5760, H = 2880, h = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + (x + W / 2) % W] = b.readInt16BE((y * W + x) * 2); slopes(h, W, H, 3389500, 2880, 'mars-slopes.jpg'); }
run('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/2k_saturn_ring_alpha.png`, '-vf', 'scale=2048:1', '-pix_fmt', 'rgba', out + 'rings.png']);
