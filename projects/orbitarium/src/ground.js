// Ground and weather for worlds nobody has mapped, and the finer scars on those somebody has.
// Runs in the workshop (forge.js).

/** A square of ground hit by rocks for four billion years: every crater digs, piles up a rim and
 * buries what was there. Small ones are far more common. Wraps at the edges. RG slope, B shade, A height. */
export function scars(next, N = 1024) {
  const h = new Float32Array(N * N), shade = new Float32Array(N * N).fill(0.5), many = 5200;
  const sizes = Array.from({ length: many }, () => Math.min(0.115, 0.0032 * Math.pow(1 - next(), -1 / 1.9))).map((r, i) => ({ r, when: next() + r * 0.8 * (next() < 0.8 ? -1 : 1) })).sort((a, b) => a.when - b.when);
  sizes.forEach(({ r }, k) => {
    const cx = next() * N, cy = next() * N, R = r * N, reach = Math.ceil(R * 2.4), late = k / many, worn = 0.35 + 0.65 * late ** 1.5, depth = R * 0.34 * worn * (r > 0.05 ? 0.6 : 1), rays = r > 0.012 && late > 0.93 ? 0.32 : 0;
    // No crater is round: slumped walls push the rim in and out.
    const wob = Array.from({ length: 9 }, () => 1 + (next() - 0.5) * 0.2), round = a => { const t = (a / 6.28318 + 1) % 1 * 9, i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f); return wob[i % 9] * (1 - s) + wob[(i + 1) % 9] * s; };
    let level = 0, n = 0;
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; level += h[((Math.round(cy + Math.sin(a) * R) % N + N) % N) * N + ((Math.round(cx + Math.cos(a) * R) % N + N) % N)]; n++; }
    level /= n;
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      const d0 = Math.hypot(x, y) / R; if (d0 > 2.4) continue;
      const a = Math.atan2(y, x), d = d0 / round(a), i = ((Math.floor(cy + y) % N + N) % N) * N + ((Math.floor(cx + x) % N + N) % N);
      if (d < 1) {
        const floor = R > 26 ? Math.max(d * d, 0.42) : d * d, peak = R > 46 ? 0.35 * Math.exp(-d * d * 60) : 0;
        const want = level + depth * (floor * 1.25 - 1 + peak); h[i] += (want - h[i]) * Math.min(1, (1 - d) * 9);
        if (d > 0.9) h[i] = Math.max(h[i], level + depth * 0.25 * (d - 0.9) * 10);
      } else h[i] += depth * 0.27 * Math.pow(d, -3.6) * Math.min(1, (2.4 - d0) * 1.4);
      if (rays && d > 0.4) shade[i] += rays * Math.exp(-(d - 0.4) * 1.3) * (0.4 + 0.6 * Math.abs(wob[Math.floor((a + 3.1416) * 7) % 9] - 1) * 9);
      else if (d < 1) shade[i] += (0.5 - shade[i]) * 0.5 + (next() - 0.5) * 0.02;
    }
  });
  const out = new Uint8Array(N * N * 4); let lo = 1e9, hi = -1e9;
  for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, sx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) / 2, sy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) / 2, q = v => Math.max(0, Math.min(255, Math.round(128 + v * 100)));
    out[i * 4] = q(sx); out[i * 4 + 1] = q(sy); out[i * 4 + 2] = Math.max(0, Math.min(255, shade[i] * 255)); out[i * 4 + 3] = (h[i] - lo) / (hi - lo) * 255;
  }
  return out;
}

/** The clouds of a gas giant nobody has seen up close. Its belts, their number, widths and shades are its own.
 * The fine turbulence inside them is measured: how Jupiter's or Saturn's real clouds differ from their belt's average.
 * o: { bands: three linear RGB, rough, real: brightness of a real map, RW x RH }. */
export function weather(o, next, W = 2048, H = 1024) {
  const { real: R, RW, RH } = o, rough = o.rough ?? 0.5, belts = 9 + Math.floor(next() * 11), edge = [0], tone = [];
  for (let i = 0; i < belts; i++) { edge.push(edge[i] + 0.35 + next() ** 1.6 * 1.3); tone.push((i % 2 ? 0.28 : 0.72) + (next() - 0.5) * 0.46); }
  const all = edge[belts]; for (let i = 0; i <= belts; i++) edge[i] /= all;
  const mean = new Float32Array(RH); for (let y = 0; y < RH; y++) { let t = 0; for (let x = 0; x < RW; x++) t += R[y * RW + x]; mean[y] = t / RW; }
  const smooth = mean.map((_, y) => { let t = 0, n = 0; for (let k = -3; k <= 3; k++) if (mean[y + k] !== undefined) { t += mean[y + k]; n++; } return t / n; });
  const flip = next() < 0.5, back = next() < 0.5, off = next() * RW, bend = 0.75 + 0.5 * next(), out = new Uint8Array(W * H * 4), B = o.bands;
  const read = (x, y) => { x = ((x % RW) + RW) % RW; y = Math.max(0, Math.min(RH - 1.001, y)); const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, i1 = (i + 1) % RW, p = j * RW, q = p + RW, m = smooth[j] * (1 - g) + smooth[Math.min(RH - 1, j + 1)] * g; return ((R[p + i] * (1 - f) + R[p + i1] * f) * (1 - g) + (R[q + i] * (1 - f) + R[q + i1] * f) * g - m) / 255; };
  const shade = t => { let i = 0; while (i < belts - 1 && t > edge[i + 1]) i++; const mid = (edge[i] + edge[i + 1]) / 2, n = t < mid ? Math.max(0, i - 1) : Math.min(belts - 1, i + 1), wall = t < mid ? edge[i] : edge[i + 1], d = Math.max(0, 1 - Math.abs(t - wall) / 0.012); return tone[i] + (tone[n] - tone[i]) * d * d * 0.5; };
  for (let y = 0; y < H; y++) {
    const t = (y + 0.5) / H, c = 2 * t - 1, w = (Math.sign(c) * Math.abs(c) ** bend + 1) / 2, sy = (flip ? 1 - w : w) * RH, pole = Math.max(0, (Math.abs(c) - 0.72) / 0.28);
    for (let x = 0; x < W; x++) {
      const e = read((back ? W - x : x) / W * RW + off, sy);
      // The same eddies that brighten or darken a belt also push its edges north and south.
      const v = Math.max(0, Math.min(1, (shade(Math.max(0, Math.min(1, t + e * 0.05 * rough))) * (1 - pole) + 0.45 * pole) * (0.55 + 0.45 * rough) + (1 - rough) * 0.22 + e * 1.7 * rough)), k = v < 0.5 ? v * 2 : v * 2 - 1, a = v < 0.5 ? B[1] : B[0], b = v < 0.5 ? B[0] : B[2], j = (y * W + x) * 4;
      for (let n = 0; n < 3; n++) out[j + n] = 255 * Math.pow(a[n] * (1 - k) + b[n] * k, 1 / 2.2); out[j + 3] = 255;
    }
  }
  return out;
}

/** The face of a rocky world nobody has mapped. Blows and upwellings raise and sink its crust, the largest first;
 * where there is air, rain then carves it: every drop runs downhill, digs where it is fast and drops its load where it slows.
 * o: { sea: share under water, ice: how far the caps reach (0 to 1), tone: linear RGB, rain }. Returns color and slopes. */
export function crust(o, next) {
  const PI = Math.PI, W = 1024, H = 512, h = new Float32Array(W * H), wet = new Float32Array(W * H);
  const blow = (field, W, H, r, amp, edge, pit) => {
    const z = 2 * next() - 1, lat = Math.asin(z), lon = next() * 2 * PI, s = Math.sqrt(1 - z * z), cr = Math.cos(r * 1.45), y0 = Math.max(0, Math.floor((0.5 - (lat + r * 1.45) / PI) * H)), y1 = Math.min(H - 1, Math.ceil((0.5 - (lat - r * 1.45) / PI) * H));
    const lobes = Array.from({ length: 9 }, () => 1 + (next() - 0.5) * (pit ? 0.16 : 0.9));           // no blow leaves a perfect circle
    for (let y = y0; y <= y1; y++) {
      const a = (0.5 - (y + 0.5) / H) * PI, sa = Math.sin(a), ca = Math.cos(a), need = (cr - sa * z) / Math.max(1e-6, ca * s); if (need > 1) continue;
      const half = need < -1 ? PI : Math.acos(need), n = Math.ceil(half / (2 * PI) * W), mid = Math.floor(lon / (2 * PI) * W);
      for (let k = -n; k <= n && k + n < W; k++) {
        const x = ((mid + k) % W + W) % W, dl = (x + 0.5) / W * 2 * PI - lon, cd = Math.cos(dl), c = sa * z + ca * s * cd, d = Math.acos(Math.max(-1, Math.min(1, c)));
        const t = (Math.atan2(sa * s - ca * z * cd, ca * Math.sin(dl)) / (2 * PI) + 1) % 1 * 9, i = Math.floor(t), f = t - i, w = f * f * (3 - 2 * f), u = 1 - d / (r * (lobes[i % 9] * (1 - w) + lobes[(i + 1) % 9] * w));
        if (pit) { const e = 1 - u; field[y * W + x] += e < 1 ? amp * (e * e * 1.25 - 1) : e < 1.45 ? amp * 0.25 * ((1.45 - e) / 0.45) ** 3 : 0; } else if (u > 0) { const q = Math.min(1, u * edge); field[y * W + x] += amp * q * q * (3 - 2 * q); }
      }
    }
  };
  const grow = (f, w, h0, W, H) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) { const v = Math.max(0, Math.min(h0 - 1.001, (y + 0.5) / H * h0 - 0.5)), j = Math.floor(v), g = v - j; for (let x = 0; x < W; x++) { const u = (x + 0.5) / W * w - 0.5 + w, i = Math.floor(u), q = u - i, a = i % w, b = (i + 1) % w; o[y * W + x] = (f[j * w + a] * (1 - q) + f[j * w + b] * q) * (1 - g) + (f[(j + 1) * w + a] * (1 - q) + f[(j + 1) * w + b] * q) * g; } } return o; };
  // Continents and basins on a coarse grid, hills and hollows on a finer one.
  const wide = new Float32Array(256 * 128), damp = new Float32Array(256 * 128);
  for (let i = 0; i < 420; i++) { const r = Math.min(1.2, 0.09 * (o.grain ?? 1) * Math.pow(1 - next(), -0.6)); blow(wide, 256, 128, r, (next() < 0.5 ? -1 : 1) * r ** 0.8 * (0.5 + next()), 1.1 + 1.6 * next()); }
  for (let i = 0; i < 260; i++) { const r = Math.min(0.8, 0.08 * Math.pow(1 - next(), -0.6)); blow(damp, 256, 128, r, (next() - 0.5) * r ** 0.4, 1.4); }
  h.set(grow(wide, 256, 128, W, H)); wet.set(grow(damp, 256, 128, W, H));
  for (let i = 0; i < 26000; i++) { const r = Math.min(0.12, 0.0055 * Math.pow(1 - next(), -0.6)); blow(h, W, H, r, (next() < 0.5 ? -1 : 1) * r ** 0.92 * (0.4 + next()) * 0.75, 1.3 + 2 * next()); }
  const rank = f => { const s = Float32Array.from({ length: 16384 }, (_, i) => { const y = Math.floor(Math.acos(1 - 2 * (i + 0.5) / 16384) / PI * H); return f[Math.min(H - 1, y) * W + (i * 611) % W]; }).sort(); return q => s[Math.min(16383, Math.floor(q * 16384))]; };
  let at = rank(h); const sea = o.sea ? at(o.sea) : -1e9, floor = at(0.02), span = at(0.985) - floor;
  if (o.rain) for (let n = 0; n < 230000; n++) {
    let x = next() * W, y = Math.acos(1 - 2 * next()) / PI * (H - 4) + 2, vx = 0, vy = 0, load = 0, speed = 1, water = 1;
    for (let s = 0; s < 42; s++) {
      if (y < 1 || y > H - 3) break; const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, a = j * W + (i % W + W) % W, b = j * W + ((i + 1) % W + W) % W, c = a + W, d = b + W, old = h[a] * (1 - fx) * (1 - fy) + h[b] * fx * (1 - fy) + h[c] * (1 - fx) * fy + h[d] * fx * fy;
      if (old < sea) break;
      vx = vx * 0.12 - ((h[b] - h[a]) * (1 - fy) + (h[d] - h[c]) * fy) * 0.88; vy = vy * 0.12 - ((h[c] - h[a]) * (1 - fx) + (h[d] - h[b]) * fx) * 0.88; const l = Math.hypot(vx, vy); if (l < 1e-9) break; vx /= l; vy /= l; x += vx; y += vy;
      const I = Math.floor(x), J = Math.floor(y); if (J < 0 || J > H - 2) break; const gx = x - I, gy = y - J, A = J * W + (I % W + W) % W, Bb = J * W + ((I + 1) % W + W) % W, now = h[A] * (1 - gx) * (1 - gy) + h[Bb] * gx * (1 - gy) + h[A + W] * (1 - gx) * gy + h[Bb + W] * gx * gy, fall = now - old;
      const can = Math.max(-fall, span * 2e-4) * speed * water * 5; let give = fall > 0 ? Math.min(fall, load) : load > can ? (load - can) * 0.3 : -Math.min((can - load) * 0.32 * o.rain, -fall);
      load -= give; h[a] += give * (1 - fx) * (1 - fy); h[b] += give * fx * (1 - fy); h[c] += give * (1 - fx) * fy; h[d] += give * fx * fy; speed = Math.sqrt(Math.max(0.01, speed * speed - fall / span * 30)); water *= 0.97;
    }
  }
  const w2 = W * 2, h2 = H * 2, z = grow(h, W, H, w2, h2), m = grow(wet, W, H, w2, h2);
  for (let i = 0; i < 60000; i++) { const r = Math.min(0.02, 0.0022 * Math.pow(1 - next(), -0.6)); blow(z, w2, h2, r, (next() < 0.5 ? -1 : 1) * r * 0.42 * (0.4 + next()), 1.5); }
  // With no rain to wear them away, craters stay.
  if (!o.rain) for (let i = 0; i < (o.molten ? 500 : 5200); i++) { const r = Math.min(0.16, 0.0045 * Math.pow(1 - next(), -0.52)); blow(z, w2, h2, r, r ** 0.8 * 0.5 * (0.35 + 0.65 * next()) * (r > 0.05 ? 0.6 : 1), 1, true); }
  // Young craters are splashed with bright, freshly broken rock; old floors are filled with dark.
  const fresh = o.rain ? null : new Float32Array(w2 * h2); if (fresh) for (let i = 0; i < 900; i++) { const r = Math.min(0.2, 0.007 * Math.pow(1 - next(), -0.55)), young = next() < 0.4; blow(fresh, w2, h2, r * (young ? 2.4 : 1), young ? 0.5 * next() : -0.22 * next(), young ? 0.9 : 3); }
  const melt = o.molten ? at(o.molten) : 0, out = new Uint8Array(w2 * h2 * 4), slopes = new Uint8Array(w2 * h2 * 4), T = o.tone, low = at(0.34), dry = T.map(t => Math.min(0.75, t * 1.1 + 0.01)), damped = (o.leaf ?? (o.other ?? T).map(v => v * 0.6)), deep = o.deep ?? [0.006, 0.018, 0.046], shelf = o.shelf ?? [0.03, 0.09, 0.11], stone = [0.2, 0.185, 0.17].map((v, k) => v * 0.6 + T[k] * 0.4);
  const mid = at(0.5), steep = 24 / span * 2048 / 6283;
  for (let y = 0; y < h2; y++) {
    const lat = Math.abs(1 - 2 * (y + 0.5) / h2), ring = 1 / Math.max(0.08, Math.sin((y + 0.5) / h2 * PI)), up = Math.max(0, y - 1) * w2, dn = Math.min(h2 - 1, y + 1) * w2;
    // Rising air rains out over the equator and again in the middle latitudes; between them lie the deserts.
    const belt = Math.max(0, 1 - lat / 0.17) * 0.6 + Math.max(0, 1 - Math.abs(lat - 0.58) / 0.22) * 0.45;
    for (let x = 0; x < w2; x++) {
      const j = y * w2 + x, v = z[j], under = v < sea, e = Math.max(0, Math.min(1, (v - Math.max(floor, sea)) / span * 1.25)), gx = under ? 0 : (z[y * w2 + (x + 1) % w2] - z[y * w2 + (x + w2 - 1) % w2]) * ring, gy = under ? 0 : z[up + x] - z[dn + x]; let c;
      if (under) { const d = Math.min(1, (sea - v) / span * 14); c = deep.map((q, k) => q + (shelf[k] - q) * (1 - d) ** 3 * 0.8); }
      else {
        const g = Math.max(0, Math.min(1, (o.rain ? belt + m[j] * 1.5 : 0.25 + m[j] * 0.5) + 0.12 - e * 0.25)), rock = Math.min(1, Math.hypot(gx, gy) * steep * 0.6), lava = o.rain ? 0 : Math.max(0, Math.min(1, (low - v) / span * 30));
        c = T.map((_, k) => { const q = dry[k] * (1 - g) + damped[k] * g; return (q * (1 - rock * 0.55) + stone[k] * rock * 0.55) * (0.78 + 0.4 * e) * (1 - 0.42 * lava) * (fresh ? Math.max(0.55, Math.min(1.7, 1 + fresh[j])) * (1 + Math.max(-0.22, Math.min(0.22, (gx + gy) * steep * 0.3))) : 1); });
      }
      // A world that never turns its face from its star thaws only beneath it.
      const cold = (o.eye ? Math.acos(Math.max(-1, Math.min(1, Math.sqrt(1 - lat * lat) * Math.cos((x / w2 - 0.5) * 2 * PI)))) / PI * 1.05 + 0.5 * (1 - o.eye) : lat) + (under ? -0.03 : e * 0.28) + m[j] * 0.22 + (v - mid) / span * (under ? 0.5 : 0.12), cap = o.ice || o.eye ? Math.max(0, Math.min(1, (cold - (o.eye ? 0.72 : 1 - o.ice)) * (under ? 40 : 22))) : 0;
      if (cap) c = c.map((q, k) => q * (1 - cap) + [0.72, 0.77, 0.82][k] * (under ? 0.86 : 1) * cap);
      for (let k = 0; k < 3; k++) out[j * 4 + k] = 255 * Math.pow(Math.max(0, Math.min(1, c[k])), 1 / 2.2); out[j * 4 + 3] = under && cap < 0.5 ? 0 : 255;
      if (o.molten) { const pool = Math.max(0, Math.min(1, (melt - v) / span * 22 + 0.35)), near = Math.max(0, 1 - (v - melt) / span / 0.16) * 0.42; out[j * 4 + 3] = 255 * (1 - Math.max(pool, near)); }       // open water, for its glint
      slopes[j * 4] = Math.max(0, Math.min(255, 128 + gx * steep * 200)); slopes[j * 4 + 1] = Math.max(0, Math.min(255, 128 + gy * steep * 200)); slopes[j * 4 + 2] = 128; slopes[j * 4 + 3] = 255;
    }
  }
  return { bytes: out, slopes };
}
