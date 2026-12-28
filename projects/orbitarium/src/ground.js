// Ground and weather for worlds nobody has mapped, and the finer scars on those somebody has.
// Runs in the workshop (forge.js).

/** A square of ground hit by rocks for four billion years: every crater digs, piles up a rim and
 * buries what was there. Small ones are far more common. Wraps at the edges. RG slope, B shade, A height. */
// Heights are kept finer than a byte can say, or low ground would rise in steps.
export function scars(next, N = 1024) {
  const h = new Float32Array(N * N), shade = new Float32Array(N * N).fill(0.5), many = 5200;
  const sizes = Array.from({ length: many }, () => Math.min(0.06, 0.0032 * Math.pow(1 - next(), -1 / 1.9))).map((r, i) => ({ r, when: next() + r * 0.8 * (next() < 0.8 ? -1 : 1) })).sort((a, b) => a.when - b.when);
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
  const out = new Float32Array(N * N * 4); let lo = 1e9, hi = -1e9;
  for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, sx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) / 2, sy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) / 2, q = v => Math.max(0, Math.min(255, 128 + v * 100)) / 255;
    out[i * 4] = q(sx); out[i * 4 + 1] = q(sy); out[i * 4 + 2] = Math.max(0, Math.min(1, shade[i])); out[i * 4 + 3] = (h[i] - lo) / (hi - lo);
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
  // Ground that always lies under its star stands high and dry.
  const under_ = (x, y, W, H) => { const la = (0.5 - (y + 0.5) / H) * PI; return Math.acos(Math.max(-1, Math.min(1, Math.cos(la) * Math.cos(((x + 0.5) / W - 0.5) * 2 * PI)))); }, dusk = o.dusk; let up = 0; const lift = a => { const t = Math.max(0, Math.min(1, (dusk.from + 0.1 - a) / 0.6)); return up * t * t * (3 - 2 * t); };
  if (dusk?.melt) { const q = rank(h); up = (q(0.985) - q(0.02)) * 0.4; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] += lift(under_(x, y, W, H)); }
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
  const melt = o.molten ? at(o.molten) : 0, out = new Uint8Array(w2 * h2 * 4), slopes = new Uint8Array(w2 * h2 * 4), T = o.tone, low = at(0.34), dry = T.map(t => Math.min(0.75, t * 1.1 + 0.01)), damped = (o.other ?? T).map(v => v * 0.6), stone = [0.2, 0.185, 0.17].map((v, k) => v * 0.6 + T[k] * 0.4);
  // Where a world has both seas and lava, the lava wells up in a few hot provinces and fills the valleys there.
  const both = o.molten && o.sea, broad = both ? grow(wide, 256, 128, w2, h2) : null, hot = both ? rank(wet)(o.molten) : 0, near_ = both ? Math.max(1e-6, rank(wet)(0.5) - hot) : 1;
  const damp0 = dusk ? rank(wet)(0.5) : 0, damp1 = dusk ? Math.max(1e-6, rank(wet)(0.9) - rank(wet)(0.1)) : 1, sway = j => (m[j] - damp0) / damp1, local = dusk ? grow(wide, 256, 128, w2, h2) : null;
  const mid = at(0.5), steep = 24 / span * 2048 / 6283;
  // How steeply the ground usually meets the sea, so that heights near it can be kept as distances from the shore.
  let gentle = 0, met = 0; if (o.sea) for (let y = 200; y < h2 - 200; y += 3) for (let x = 0; x < w2 - 1; x += 3) { const v = z[y * w2 + x]; if (Math.abs(v - sea) < span * 0.06) { gentle += Math.hypot(z[y * w2 + x + 1] - v, z[(y + 1) * w2 + x] - v); met++; } } gentle = Math.max(span * 1e-4, met ? gentle / met : span * 0.01);
  // Where plants grow: the wettest, lowest, gentlest ground first, until they cover as much of the world as they should.
  const beltOf = lat => Math.max(0, 1 - lat / 0.17) * 0.6 + Math.max(0, 1 - Math.abs(lat - 0.58) / 0.22) * 0.45, suits = (x, y, lat) => { const j = y * w2 + x, v = z[j]; if (v < sea) return -9; const e = Math.max(0, Math.min(1, (v - Math.max(floor, sea)) / span * 1.25)), r = 1 / Math.max(0.08, Math.sin((y + 0.5) / h2 * PI)), rx = (z[y * w2 + (x + 1) % w2] - z[y * w2 + (x + w2 - 1) % w2]) * r, ry = z[Math.max(0, y - 1) * w2 + x] - z[Math.min(h2 - 1, y + 1) * w2 + x], cold = lat + e * 0.28 + m[j] * 0.22 + (v - mid) / span * 0.12; if (dusk) { const a = under_(x, y, w2, h2) - sway(j) * 0.3 + (v - lift(under_(x, y, w2, h2)) - local[j]) / span * 0.5; return m[j] * 1.1 - e * 0.35 - Math.min(1, Math.hypot(rx, ry) * steep * 0.6) * 0.45 - Math.max(0, dusk.from - a, a - dusk.to) * 14; } return beltOf(lat) + m[j] * 1.5 - e * 0.55 - Math.min(1, Math.hypot(rx, ry) * steep * 0.6) * 0.45 - (o.ice ? Math.max(0, cold - 1 + o.ice + 0.04) * 30 : 0); };
  // Hollows and ridges, from how a spot lies against the land around it: woods fill the one, wind and thin soil thin out the other.
  const lie = (x, y, e) => { const d = Math.min(w2 >> 3, Math.round(e / Math.max(0.05, Math.sin((y + 0.5) / h2 * PI)))), u = Math.max(0, y - e) * w2, l = Math.min(h2 - 1, y + e) * w2, a = (x + d) % w2, b = (x + w2 - d) % w2; return z[y * w2 + x] - (z[u + x] + z[l + x] + z[y * w2 + a] + z[y * w2 + b]) / 4; };
  let rough1 = 1e-9, rough2 = 1e-9; if (o.lush) { let n = 0; for (let y = 60; y < h2 - 60; y += 17) for (let x = 0; x < w2; x += 23) if (z[y * w2 + x] >= sea) { rough1 += Math.abs(lie(x, y, 2)); rough2 += Math.abs(lie(x, y, 9)); n++; } rough1 /= n || 1; rough2 /= n || 1; }
  const fold = (x, y) => Math.max(-1, Math.min(1, lie(x, y, 2) / rough1 * 0.22 + lie(x, y, 9) / rough2 * 0.26));
  const seat = (x, y, lat) => { const s = suits(x, y, lat); return s < -8 ? s : s - fold(x, y) * 0.5; };
  let bar = 0; if (o.lush) { const all = []; for (let i = 0; i < 40000; i++) { const lat = 1 - 2 * (i + 0.5) / 40000, up_ = Math.min(h2 - 1, Math.floor(Math.acos(lat) / PI * h2)); all.push(seat((i * 1237) % w2, up_, Math.abs(1 - 2 * (up_ + 0.5) / h2))); } all.sort((a, b) => b - a); bar = all[Math.floor(o.lush * 40000)]; }
  // Several sorts of plants share the land out: by how wet a place is, how high, and which came there first. Their borders are ragged.
  const sorts = o.kin?.length ? [o.leaf, ...o.kin.map(k => k.leaf)] : null, first = sorts ? new Float32Array(256 * 128) : null, wide2 = sorts ? (() => { for (let i = 0; i < 420; i++) blow(first, 256, 128, 0.1 + 0.32 * next() ** 2, next() < 0.5 ? -1 : 1, 1.6); return grow(first, 256, 128, w2, h2); })() : null, cut = sorts ? (() => { const l = []; for (let y = 100; y < h2 - 100; y += 13) for (let x = 0; x < w2; x += 17) if (z[y * w2 + x] >= sea) l.push(wide2[y * w2 + x]); l.sort((a, b) => a - b); return sorts.map((_, i) => l[Math.floor(l.length * i / sorts.length)] ?? 0); })() : null, span2 = sorts ? (() => { let a = 0, n = 0; for (let i = 0; i < wide2.length; i += 97) { a += Math.abs(wide2[i] - cut[1]); n++; } return a / n; })() : 1;
  const leafAt = sorts ? (x, y, j, f) => { const v = wide2[j] + span2 * (0.5 * f + 0.55 * Math.max(-1, Math.min(1, m[j]))); let c = sorts[0]; for (let i = 1; i < sorts.length; i++) { const t = Math.max(0, Math.min(1, (v - cut[i]) / span2 / 0.12 + 0.5)); if (t > 0) c = c.map((q, k) => q * (1 - t) + sorts[i][k] * t); } return c; } : () => o.leaf;
  for (let y = 0; y < h2; y++) {
    const lat = Math.abs(1 - 2 * (y + 0.5) / h2), ring = 1 / Math.max(0.08, Math.sin((y + 0.5) / h2 * PI)), up = Math.max(0, y - 1) * w2, dn = Math.min(h2 - 1, y + 1) * w2;
    // Rising air rains out over the equator and again in the middle latitudes; between them lie the deserts.
    const belt = Math.max(0, 1 - lat / 0.17) * 0.6 + Math.max(0, 1 - Math.abs(lat - 0.58) / 0.22) * 0.45;
    for (let x = 0; x < w2; x++) {
      const j = y * w2 + x, v = z[j], under = v < sea, e = Math.max(0, Math.min(1, (v - Math.max(floor, sea)) / span * 1.25)), gx = under ? 0 : (z[y * w2 + (x + 1) % w2] - z[y * w2 + (x + w2 - 1) % w2]) * ring, gy = under ? 0 : z[up + x] - z[dn + x]; let c;
      // Under the sea lies land like any other: the water is laid over it when it is drawn.
      let grown = 0;
      {
        const g = Math.max(0, Math.min(1, (o.rain ? belt + m[j] * 1.5 : 0.25 + m[j] * 0.5) + 0.12 - e * 0.25)), rock = Math.min(1, Math.hypot(gx, gy) * steep * 0.6), lava = o.rain || o.clean || under ? 0 : Math.max(0, Math.min(1, (low - v) / span * 30));
        grown = g * (1 - rock * 0.8) * Math.max(0, 1 - e * 1.1); c = T.map((_, k) => { const q = dry[k] * (1 - g) + damped[k] * g; return (q * (1 - rock * 0.55) + stone[k] * rock * 0.55) * (0.78 + 0.4 * e) * (1 - 0.42 * lava) * (fresh ? Math.max(0.55, Math.min(1.7, 1 + fresh[j])) * (1 + Math.max(-0.22, Math.min(0.22, (gx + gy) * steep * 0.3))) : 1); });
      }
      if (o.lush && under) grown = 0;
      if (o.lush && !under) { const over = seat(x, y, lat) - bar, q = Math.max(0, Math.min(1, over / 0.16 + 0.62)); grown = q * q * (3 - 2 * q) * 0.78;
        // Dry grass at the edge of what can live, then meadow, then closed woods, darkest in the wet hollows.
        const wood = Math.max(0, Math.min(1, over * 1.15 - 0.12 + 0.2 * m[j])), f = fold(x, y), thick = grown / 0.78 * (0.8 + 0.16 * wood), deep_ = (1.5 - 0.85 * wood) * (1 + 0.28 * f), dryness = (1 - wood) ** 2 * 0.42, leaf_ = leafAt(x, y, j, f); c = c.map((v, k) => v * (1 - thick) + (leaf_[k] * (1 - dryness) + ([0.36, 0.29, 0.13][k] * 0.6 + T[k] * 0.4) * dryness) * deep_ * thick); }
      // A world that never turns its face from its star thaws only beneath it.
      const cold = (o.eye ? Math.acos(Math.max(-1, Math.min(1, Math.sqrt(1 - lat * lat) * Math.cos((x / w2 - 0.5) * 2 * PI)))) / PI * 1.05 + 0.5 * (1 - o.eye) : lat) + (under ? -0.03 : e * 0.28) + m[j] * 0.22 + (v - mid) / span * (under ? 0.5 : 0.12); let cap = o.ice || o.eye ? Math.max(0, Math.min(1, (cold - (o.eye ? 0.72 : 1 - o.ice)) * (under ? 40 : 22))) : 0;
      const a = dusk ? under_(x, y, w2, h2) : 0, sw = dusk ? sway(j) : 0; if (dusk) cap = Math.max(0, Math.min(1, (a + sw * 0.3 + (under ? 0 : (v - mid) / span * 0.22) - dusk.ice) * (under ? 14 : 8) + 0.5));
      if (dusk?.melt) { const burnt = Math.max(0, Math.min(1, (dusk.melt + 0.22 - a + sw * 0.55 - (v - lift(a) - local[j]) / span * 0.9) / 0.34)) * 0.82, tone_ = 0.75 + 1.1 * (v - lift(a) - local[j]) / span + 0.35 * sw + (gx + gy) * steep * 0.35; c = c.map((q, k) => q * (1 - burnt) + [0.075, 0.058, 0.05][k] * Math.max(0.35, Math.min(2.2, tone_)) * burnt); }
      if (cap) c = c.map((q, k) => q * (1 - cap) + (o.frost ?? [0.72, 0.77, 0.82])[k] * (under ? 0.86 : 1) * cap);
      for (let k = 0; k < 3; k++) out[j * 4 + k] = 255 * Math.pow(Math.max(0, Math.min(1, c[k])), 1 / 2.2); out[j * 4 + 3] = 255 * Math.min(1, grown * 1.4) * (1 - cap);
      let glow = 0;
      if (dusk?.melt) { if (!under && !cap) glow = Math.max(0, Math.min(1, ((dusk.melt - a + sw * 0.5) / 0.4 - 0.45 - (v - lift(a) - local[j]) / span * 7) * 2)) * Math.max(0, Math.min(1, (v - sea) / span * 16 - 0.3)); }
      else if (both) { const lie = (hot - m[j]) / near_ + 0.25 - (v - broad[j]) / span * 5; if (!under && !cap) glow = Math.max(0, Math.min(1, lie * 4)); }
      else if (o.molten) { const pool = Math.max(0, Math.min(1, (melt - v) / span * 22 + 0.35)), near = Math.max(0, 1 - (v - melt) / span / 0.16) * 0.42; glow = Math.max(pool, near); }       // open water, for its glint
      if (glow && o.lush) out[j * 4 + 3] *= 1 - glow;      // nothing grows on lava
      slopes[j * 4] = Math.max(0, Math.min(255, 128 + gx * steep * 200)); slopes[j * 4 + 1] = Math.max(0, Math.min(255, 128 + gy * steep * 200)); slopes[j * 4 + 2] = 255 * glow; slopes[j * 4 + 3] = !o.sea ? 255 : under && cap >= 0.5 ? 200 : Math.max(0, Math.min(255, Math.round(128 + (v - sea) / gentle * 15.875)));
    }
  }
  return { bytes: out, slopes };
}

/** A square of hills and valleys, made the way real ones are: the land is pushed up, unevenly, while every stream on it cuts down
 * toward its outlet, faster the more land drains into it (Braun & Willett, 2013). Wraps at the edges. RG slope, B shade, A height. */
export function hills(next, N = 1024) {
  const H = N / 2, M = H - 1, C = H * H, z = new Float32Array(C), rise = new Float32Array(C).fill(1), down = new Int32Array(C), many = new Int32Array(C + 1), donors = new Int32Array(C), order = new Int32Array(C), area = new Float32Array(C);
  const push = (f, r, amp) => {
    const cx = Math.floor(next() * H), cy = Math.floor(next() * H), lobes = Array.from({ length: 7 }, () => 0.62 + 0.76 * next()), reach = Math.min(H / 2 - 1, Math.ceil(r * 1.4));
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) { const t = (Math.atan2(y, x) / 6.28318531 + 1) % 1 * 7, k = Math.floor(t), g = t - k, w = g * g * (3 - 2 * g), q = 1 - Math.hypot(x, y) / r / (lobes[k % 7] * (1 - w) + lobes[(k + 1) % 7] * w); if (q > 0) f[(cy + y & M) * H + (cx + x & M)] += amp * q * q * (3 - 2 * q); }
  };
  for (let i = 0; i < 260; i++) { const r = H * Math.min(0.32, 0.05 * (1 - next()) ** -0.6); push(rise, r, (next() < 0.5 ? -1 : 1) * 0.8 * (0.3 + next())); }
  for (let i = 0; i < C; i++) z[i] = next() * 0.5;
  // The lowest-lying ground is where the rivers end.
  const base = Float32Array.from(rise).sort()[Math.floor(C * 0.045)], top = Float32Array.from(rise).sort()[Math.floor(C * 0.98)], steps = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 0.7071], [1, -1, 0.7071], [-1, 1, 0.7071], [-1, -1, 0.7071]];
  const side = steps.map(([x, y, k]) => k * 1), chance = new Float32Array(4096).map(() => 0.8 + 0.4 * next());
  for (let round = 0; round < 46; round++) {
    many.fill(0);
    for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
      const i = y * H + x; let best = 0, to = i; if (rise[i] > base) for (let k = 0; k < 8; k++) { const j = (y + steps[k][1] & M) * H + (x + steps[k][0] & M), s = (z[i] - z[j]) * side[k] * chance[(i * 7 + k * 131 + round) & 4095]; if (s > best) { best = s; to = j; } }
      down[i] = to; if (to !== i) many[to + 1]++;
    }
    for (let i = 0; i < C; i++) many[i + 1] += many[i];
    const fill = many.slice(); for (let i = 0; i < C; i++) if (down[i] !== i) donors[fill[down[i]]++] = i;
    let n = 0; for (let i = 0; i < C; i++) if (down[i] === i) order[n++] = i; for (let q = 0; q < n; q++) { const i = order[q]; for (let k = many[i]; k < many[i + 1]; k++) order[n++] = donors[k]; }
    area.fill(1); for (let q = n - 1; q >= 0; q--) { const i = order[q]; if (down[i] !== i) area[down[i]] += area[i]; }
    for (let q = 0; q < n; q++) { const i = order[q], j = down[i]; if (rise[i] <= base) { z[i] = 0; continue; } const up = 1.2 * Math.min(1, (rise[i] - base) / (top - base)) + 0.12; if (j === i) z[i] += up; else { const F = 0.42 * Math.sqrt(area[i]); z[i] = (z[i] + up + F * z[j]) / (1 + F); } }
    // Soil creeps down every slope and rounds the ridges.
    for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { const i = y * H + x; if (rise[i] > base) z[i] += 0.09 * (z[y * H + (x + 1 & M)] + z[y * H + (x - 1 & M)] + z[(y + 1 & M) * H + x] + z[(y - 1 & M) * H + x] - 4 * z[i]); }
  }
  // Twice as fine, through smooth curves, with a little loose rubble.
  const h = new Float32Array(N * N), G = N - 1, w = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], half = [w(0.25), w(0.75)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const Y = Math.floor(y / 2 - 0.25), X = Math.floor(x / 2 - 0.25), a = half[y & 1 ? 0 : 1], b = half[x & 1 ? 0 : 1]; let v = 0; for (let j = 0; j < 4; j++) { const row = (Y + j - 1 & M) * H; for (let i = 0; i < 4; i++) v += a[j] * b[i] * z[row + (X + i - 1 & M)]; } h[y * N + x] = v; }
  const at = (x, y) => h[(y & G) * N + (x & G)]; let sum = 0, lo = 1e9, hi = -1e9;
  for (let y = 0; y < N; y += 3) for (let x = 0; x < N; x += 3) sum += (at(x + 1, y) - at(x - 1, y)) ** 2 / 4; for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const rough = Math.sqrt(sum / Math.ceil(N / 3) ** 2); for (let i = 0; i < N * N; i++) h[i] += (next() - 0.5) * rough * 0.35;
  const k = 34 / rough, out = new Float32Array(N * N * 4), byte = v => Math.max(0, Math.min(255, v)) / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dent = (at(x + 4, y) + at(x - 4, y) + at(x, y + 4) + at(x, y - 4)) / 4 - h[i], wet = Math.log1p(area[(y >> 1) * H + (x >> 1)]);
    out[i * 4] = byte(128 + (at(x + 1, y) - at(x - 1, y)) / 2 * k); out[i * 4 + 1] = byte(128 + (at(x, y + 1) - at(x, y - 1)) / 2 * k);
    out[i * 4 + 2] = byte(140 - Math.max(-36, Math.min(36, dent / rough * 7)) - Math.min(40, wet * 5)); out[i * 4 + 3] = byte((h[i] - lo) / (hi - lo) * 255);
  }
  return out;
}

/** A square of open sea. Each size of wave gets the energy that measured wind seas have (Phillips, 1958; Tessendorf, 2001), with
 * chance phases, and all are added at once by a Fourier transform. RG slope, B breaking crests, A how steep on average. */
export function waves(next, N = 512) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(6.28318531 * next()), peak = 7;
  const fields = Array.from({ length: 4 }, () => [new Float32Array(N * N), new Float32Array(N * N)]);      // two slopes and two sideways pulls
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const kx = x < N / 2 ? x : x - N, ky = y < N / 2 ? y : y - N, k = Math.hypot(kx, ky); if (!k || k > N * 0.4) continue;
    const along = kx / k * 0.92 + ky / k * 0.39, spread = along > 0 ? along ** 6 * 2.2 : 0.06 * along * along, a = Math.sqrt(Math.exp(-((peak / k) ** 2) * 1.2) / k ** 4.7 * (spread + 0.02 + 0.1 * Math.min(1, k / 60))), re = gauss() * a, im = gauss() * a, i = y * N + x;
    const put = (f, r, m) => { fields[f][0][i] = r; fields[f][1][i] = m; };
    put(0, -kx * im, kx * re); put(1, -ky * im, ky * re); put(2, re * kx * kx / k, im * kx * kx / k); put(3, re * ky * ky / k, im * ky * ky / k);
  }
  const line = (re, im, from, step) => {      // one row or column, in place
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const p = from + i * step, q = from + j * step; let t = re[p]; re[p] = re[q]; re[q] = t; t = im[p]; im[p] = im[q]; im[q] = t; } }
    for (let len = 2; len <= N; len <<= 1) { const w = 6.28318531 / len, half = len >> 1; for (let k = 0; k < half; k++) { const c = Math.cos(w * k), s = Math.sin(w * k); for (let i = k; i < N; i += len) { const p = from + i * step, q = p + half * step, r = re[q] * c - im[q] * s, m = re[q] * s + im[q] * c; re[q] = re[p] - r; im[q] = im[p] - m; re[p] += r; im[p] += m; } } }
  };
  for (const [re, im] of fields) { for (let y = 0; y < N; y++) line(re, im, y * N, 1); for (let x = 0; x < N; x++) line(re, im, x, N); }
  const [sx, sy, px, py] = fields.map(f => f[0]); let sum = 0, pull = 0; for (let i = 0; i < N * N; i++) { sum += sx[i] ** 2 + sy[i] ** 2; pull += (px[i] + py[i]) ** 2; }
  const k = 0.2 / Math.sqrt(sum / N / N), c = 1 / Math.sqrt(pull / N / N), out = new Uint8Array(N * N * 4), byte = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < N * N; i++) { const a = sx[i] * k, b = sy[i] * k; out[i * 4] = byte(128 + a * 160); out[i * 4 + 1] = byte(128 + b * 160); out[i * 4 + 2] = byte(((px[i] + py[i]) * c - 2.05) * 150); out[i * 4 + 3] = byte((a * a + b * b) * 640); }
  return out;
}

/** A square of lava with a crust on it. The crust starts at many points and spreads, faster here and slower there, until plates meet;
 * where they meet it stays open and glows. Later each plate breaks again into smaller pieces, some of which freeze shut. While it
 * is still soft the skin is dragged into ropes, which follow the plate's own growing edge. Wraps. RG slope, B glow, A height. */
export function skin(next, N = 1024) {
  const M = N - 1, C = N * N, cost = new Uint8Array(C), X = [1, 0, 1, -1, -1, 0, -1, 1], Y = [0, 1, 1, 1, 0, -1, -1, -1], D = [10, 10, 14, 14, 10, 10, 14, 14];
  for (let y = 0; y < N; y += 4) for (let x = 0; x < N; x += 4) { const c = 60 + 90 * next(); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) cost[(y + j) * N + x + i] = c + 50 * next(); }
  // Spreads from the seeds outward, nearest first. inside: a piece may not leave its plate.
  const spread = (seeds, late, inside) => {
    // Points wait in a line for each moment; the lines are linked through one array, so nothing is made along the way.
    const own = new Int32Array(C).fill(-1), when = new Float32Array(C).fill(1e9), T = 4096, head = new Int32Array(T).fill(-1), item = new Int32Array(C * 5), link = new Int32Array(C * 5); let n = 0;
    const put = (t, i) => { if (t >= T) t = T - 1; item[n] = i; link[n] = head[t | 0]; head[t | 0] = n++; };
    for (let k = 0; k < seeds.length; k++) { const i = seeds[k]; when[i] = next() ** 2 * late; own[i] = k; put(when[i], i); }
    for (let t = 0; t < T; t++) while (head[t] >= 0) {
      const e = head[t], i = item[e]; head[t] = link[e]; const now = when[i]; if ((now | 0) !== t && t < T - 1) continue; const x = i & M, y = i >> 10, mine = own[i], P = inside ? inside[i] : 0;
      for (let k = 0; k < 8; k++) { const j = ((y + Y[k]) & M) << 10 | ((x + X[k]) & M); if (inside && inside[j] !== P) continue; const w = now + 1 + D[k] * cost[j] * 0.01; if (w < when[j] && n < C * 5) { when[j] = w; own[j] = mine; put(w, j); } }
    }
    return { own, when };
  };
  // How far every point is from the nearest border, and which border that is.
  const edges = own => {
    const far = new Float32Array(C).fill(1e9), pair = new Int32Array(C); for (let i = 0; i < C; i++) { const x = i & M, y = (i / N) | 0; for (const j of [y * N + ((x + 1) & M), ((y + 1) & M) * N + x]) if (own[j] !== own[i]) { far[i] = far[j] = 0.5; const a = Math.min(own[i], own[j]), b = Math.max(own[i], own[j]); pair[i] = pair[j] = (Math.imul(a + 1, 7919) ^ Math.imul(b + 1, 104729)) & 1023; } }
    for (let round = 0; round < 2; round++) for (const back of [0, 1]) for (let q = 0; q < C; q++) { const i = back ? C - 1 - q : q, x = i & M, y = (i / N) | 0; for (let k = back ? 0 : 4; k < (back ? 4 : 8); k++) { const j = ((y + Y[k]) & M) << 10 | ((x + X[k]) & M), d = far[j] + D[k] * 0.1; if (d < far[i]) { far[i] = d; pair[i] = pair[j]; } } }
    return { far, pair };
  };
  const seeds = n => Array.from({ length: n }, () => Math.floor(next() * C)), A = spread(seeds(95), 260), a = edges(A.own), B = spread(seeds(1300), 60, A.own); for (let i = 0; i < C; i++) if (B.own[i] < 0) B.own[i] = 5000 + A.own[i];
  const b = edges(B.own), dice = Array.from({ length: 1024 }, () => next()), dice2 = Array.from({ length: 1024 }, () => next()), h = new Float32Array(C), glow = new Float32Array(C), rope = Array.from({ length: 4096 }, () => next()), tilt = Array.from({ length: 6400 }, () => [next() - 0.5, next() - 0.5, next()]);
  for (let i = 0; i < C; i++) {
    const x = i & M, y = (i / N) | 0, p = A.own[i], q = B.own[i] % 6400, w1 = (1.2 + 6 * dice[a.pair[i]] ** 2.2) * (0.45 + 0.9 * tilt[q][2]), w2 = 0.7 + 1.3 * dice2[b.pair[i]], open = dice[b.pair[i]] > 0.45 ? (dice[b.pair[i]] - 0.45) * 1.3 : 0, d1 = a.far[i], d2 = b.far[i];
    const c1 = 1 / (1 + (d1 / w1) ** 3), c2 = open / (1 + (d2 / w2) ** 2.4); glow[i] = Math.max(c1 * (0.8 + 0.2 * dice2[a.pair[i]]), c2 * (0.35 + 0.65 * Math.exp(-d1 / 55)));
    // Ropes: the longer a piece had been growing, the stiffer it was and the wider they are.
    const t = A.when[i] / (7 + 6 * tilt[p][2]), k = Math.floor(t), g = t - k, v = g * g * (3 - 2 * g), ropes = (rope[(k + p * 37) & 4095] * (1 - v) + rope[(k + 1 + p * 37) & 4095] * v - 0.5) * (tilt[p][2] > 0.3 && tilt[q][0] > 0 ? 1.7 : 0.25);
    h[i] = 3.2 * (1 - Math.exp(-d1 / 5)) + 1.6 * Math.exp(-d1 / 9) * (d1 > w1 ? 1 : 0) + 1.5 * (1 - Math.exp(-d2 / 2.2)) + tilt[q][2] * 1.3 + ropes * Math.min(1, d1 / 10) + (next() - 0.5) * 0.35;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (glow[i] > 0.5) h[i] = h[i] * 0.4; }
  const out = new Uint8Array(C * 4), byte = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; out[i * 4] = byte(128 + (h[y * N + ((x + 1) & M)] - h[y * N + ((x - 1) & M)]) * 32); out[i * 4 + 1] = byte(128 + (h[((y + 1) & M) * N + x] - h[((y - 1) & M) * N + x]) * 32); out[i * 4 + 2] = byte(glow[i] * 255); out[i * 4 + 3] = byte(h[i] * 28); }
  return out;
}
