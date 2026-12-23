// The weather of a gas giant, blown rather than painted. Runs in the workshop (forge.js).
//
// One layer of cloud on a turning ball: potential vorticity is carried by the wind it makes itself
// (the quasi-geostrophic equation behind most studies of Jupiter's jets). Winds blowing opposite
// ways in neighboring belts wear at each other, buckle, and roll up into chains of storms. The color
// is only dye: where each parcel of cloud came from decides what it looks like.

const PI = Math.PI, NX = 512, NY = 256;

/** In-place complex transform of length n = 2^k. */
function transformer(n) {
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint16Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * PI * i / n); sin[i] = Math.sin(2 * PI * i / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); rev[i] = r; }
  return (re, im, back) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let half = 1, step = n / 2; half < n; half *= 2, step /= 2) for (let k = 0; k < half; k++) {
      const c = cos[k * step], s = back ? sin[k * step] : -sin[k * step];
      for (let i = k; i < n; i += half * 2) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; }
    }
  };
}

/** Finds the flow that belongs to a field of vorticity: exact round the ball, by elimination from pole to pole. */
function solver(reach) {
  const fft = transformer(NX), M = 180, dy = PI / NY, pull = 1 / (reach * reach), cos = i => Math.cos(-PI / 2 + i * dy);
  const lo = new Float64Array(NY), hi = new Float64Array(NY), mid = new Float64Array(NY * M), up = new Float64Array(NY * M);
  for (let y = 0; y < NY; y++) { const c = cos(y + 0.5); lo[y] = y ? cos(y) / c / dy / dy : 0; hi[y] = y < NY - 1 ? cos(y + 1) / c / dy / dy : 0; }
  for (let m = 0; m < M; m++) for (let y = 0; y < NY; y++) { const c = cos(y + 0.5), d = -(lo[y] + hi[y]) - m * m / (c * c) - pull, w = 1 / (d - (y ? lo[y] * up[(y - 1) * M + m] : 0)); mid[y * M + m] = w; up[y * M + m] = hi[y] * w; }
  const R = new Float64Array(NY * M), I = new Float64Array(NY * M), re = new Float64Array(NX), im = new Float64Array(NX);
  const forward = f => { for (let y = 0; y < NY; y += 2) {
    for (let x = 0; x < NX; x++) { re[x] = f[y * NX + x]; im[x] = f[(y + 1) * NX + x]; } fft(re, im);
    for (let m = 0; m < M; m++) { const n = (NX - m) % NX, a = y * M + m, b = a + M; R[a] = (re[m] + re[n]) / 2; I[a] = (im[m] - im[n]) / 2; R[b] = (im[m] + im[n]) / 2; I[b] = (re[n] - re[m]) / 2; } } };
  const backward = f => { for (let y = 0; y < NY; y += 2) {
    re.fill(0); im.fill(0);
    for (let m = 0; m < M; m++) { const a = y * M + m, b = a + M, n = (NX - m) % NX; re[m] = R[a] - I[b]; im[m] = I[a] + R[b]; if (m) { re[n] = R[a] + I[b]; im[n] = R[b] - I[a]; } } fft(re, im, true);
    for (let x = 0; x < NX; x++) { f[y * NX + x] = re[x] / NX; f[(y + 1) * NX + x] = im[x] / NX; } } };
  return {
    solve(q, psi) {
      forward(q);
      for (const A of [R, I]) { for (let y = 0; y < NY; y++) for (let m = 0, i = y * M; m < M; m++, i++) A[i] = (A[i] - (y ? lo[y] * A[i - M] : 0)) * mid[i]; for (let y = NY - 2; y >= 0; y--) for (let m = 0, i = y * M; m < M; m++, i++) A[i] -= up[i] * A[i + M]; }
      backward(psi);
    },
    /** The other way round: the vorticity of a given flow. */
    curl(psi, q) {
      forward(psi); const keep = [R, I].map(A => A.slice());
      [R, I].forEach((A, k) => { const P = keep[k]; for (let y = 0; y < NY; y++) { const c = cos(y + 0.5); for (let m = 0, i = y * M; m < M; m++, i++) A[i] = (y ? lo[y] * (P[i - M] - P[i]) : 0) + (y < NY - 1 ? hi[y] * (P[i + M] - P[i]) : 0) - (m * m / (c * c) + pull) * P[i]; } });
      backward(q);
    },
  };
}

/** o: { bands: colors in linear light, jets: belts from pole to pole, rough: 0 calm .. 1 wild, storms, streaks } */
export function weather(o, next, W = 2048, H = 1024) {
  const rough = o.rough ?? 0.5, jets = o.jets ?? 13, steps = o.steps ?? 130, norm = () => next() + next() + next() - 1.5;
  // Belts of uneven width; the one on the equator is broad and blows hardest.
  const wide = []; for (let i = 0; i < jets; i++) wide.push((0.55 + next() * 0.9) * (1 + 0.9 * Math.exp(-((((i + 0.5) / jets - 0.5) * jets / 1.1) ** 2))));
  const sum = wide.reduce((a, b) => a + b, 0), edge = [0]; for (const w of wide) edge.push(edge.at(-1) + w / sum);
  const blow = wide.map((_, i) => (i % 2 ? -0.55 : 1) * (0.55 + 0.6 * next()) * (Math.abs((i + 0.5) / jets - 0.5) < 0.6 / jets ? 1.5 : 1)), DT = 0.017;
  const zonal = new Float64Array(NY + 1); // stream function of the belts alone
  for (let y = 0; y < NY; y++) { const t = (y + 0.5) / NY; let i = 0; while (i < jets - 1 && t > edge[i + 1]) i++; const f = (t - edge[i]) / (edge[i + 1] - edge[i]), c = Math.cos(PI * (t - 0.5)); zonal[y + 1] = zonal[y] - blow[i] * Math.sin(PI * f) ** 2 * DT * Math.min(1, c * 2.2) * PI / NY; }
  const psi = new Float64Array(NX * NY), q = new Float64Array(NX * NY), was = new Float64Array(NX * NY), base = new Float64Array(NY);
  for (let y = 0; y < NY; y++) psi.fill((zonal[y] + zonal[y + 1]) / 2, y * NX, (y + 1) * NX);
  // Eddies of every size, and a few storms large enough to outlive them. Storms turn the way their belt's edge pushes them.
  const spots = [], shear = y => (zonal[Math.min(NY, y + 3)] - 2 * zonal[y] + zonal[Math.max(0, y - 3)]);
  const put = (x, lat, r, power) => { const c = Math.max(0.12, Math.cos(lat)), ry = Math.ceil(r * 3.2 * NY / PI), y0 = Math.round((lat / PI + 0.5) * NY), rx = Math.min(NX / 2 - 1, Math.ceil(r * 3.2 / c * NX / 2 / PI)), x0 = Math.round(x / 2 / PI * NX);
    for (let j = Math.max(0, y0 - ry); j <= Math.min(NY - 1, y0 + ry); j++) for (let i = -rx; i <= rx; i++) { const a = i * 2 * PI / NX * c, b = (j - y0) * PI / NY; psi[j * NX + ((x0 + i) % NX + NX) % NX] += power * Math.exp(-(a * a * 0.6 + b * b) / (r * r)); } };
  for (let i = 0; i < 1500 * (0.35 + rough); i++) { const r = 0.008 + 0.014 * next() ** 2; put(next() * 2 * PI, Math.asin(2 * next() - 1) * 0.97, r, norm() * r * DT * (0.5 + 1.1 * rough)); }
  for (let i = 0; i < (o.storms ?? 5); i++) { const r = i ? 0.022 + 0.035 * next() ** 1.5 : 0.045 + 0.05 * next(), lat = (next() < 0.5 ? -1 : 1) * (0.2 + 0.75 * next()), y = Math.round((lat / PI + 0.5) * NY), x = next() * 2 * PI; const kind = Math.floor(next() * 3); spots.push({ x, lat, r, c: kind, lean: norm() * 0.1 }); put(x, lat, r, (shear(y) > 0 ? 1 : -1) * r * DT * 1.7); }
  if (o.pearls) { const lat = (next() < 0.5 ? -1 : 1) * (0.45 + 0.35 * next()), y = Math.round((lat / PI + 0.5) * NY), from = next() * 6.28, many = 4 + Math.floor(next() * 6); for (let i = 0; i < many; i++) { const r = 0.017 + 0.009 * next(), x = (from + i * (0.2 + 0.09 * next())) % (2 * PI), at = lat + norm() * 0.012; spots.push({ x, lat: at, r, c: 1, lean: 0 }); put(x, at, r, (shear(y) > 0 ? 1 : -1) * r * DT * 1.6); } }
  // Storms that would lie on top of each other have merged long ago.
  for (let i = spots.length - 1; i > 0; i--) if (spots.slice(0, i).some(p => Math.hypot(p.lat - spots[i].lat, (((p.x - spots[i].x) % 6.283 + 9.425) % 6.283 - 3.1416) * Math.cos(p.lat)) < (p.r + spots[i].r) * 1.9)) spots.splice(i, 1);
  const flow = solver(o.reach ?? 0.06); flow.curl(psi, q);
  const beta = 0.9, spin = Float64Array.from({ length: NY }, (_, y) => beta * Math.sin(-PI / 2 + (y + 0.5) * PI / NY)), mean = new Float64Array(NY);
  for (let y = 0; y < NY; y++) { let t = 0; for (let x = 0; x < NX; x++) { t += q[y * NX + x]; q[y * NX + x] += spin[y]; } base[y] = t / NX + spin[y]; }

  // Where every parcel started, as a shift from where it is now: once for old cloud, once for young.
  const CX = 1024, CY = 512, n = CX * CY, u = new Float32Array(NX * NY), v = new Float32Array(NX * NY);
  let old = [new Float32Array(n), new Float32Array(n)], young = [new Float32Array(n), new Float32Array(n)], spare = [new Float32Array(n), new Float32Array(n)];
  const pu = new Float32Array(n), pv = new Float32Array(n), kx = NX / 2 / PI, ky = NY / PI, fresh = Math.round(steps * 0.26);
  const carry = m => {
    const [ax, ay] = m, [bx, by] = spare;
    for (let y = 0, i = 0; y < CY; y++) for (let x = 0; x < CX; x++, i++) {
      let X = x - pu[i], Y = y - pv[i]; if (Y < 0) Y = 0; else if (Y > CY - 1.001) Y = CY - 1.001; const xi = Math.floor(X), yi = Y | 0, f = X - xi, g = Y - yi, l = yi * CX, x0 = xi & CX - 1, x1 = xi + 1 & CX - 1, a = (1 - f) * (1 - g), b = f * (1 - g), c = (1 - f) * g, d = f * g;
      bx[i] = ax[l + x0] * a + ax[l + x1] * b + ax[l + CX + x0] * c + ax[l + CX + x1] * d - pu[i]; by[i] = ay[l + x0] * a + ay[l + x1] * b + ay[l + CX + x0] * c + ay[l + CX + x1] * d + (Y - y);
    }
    spare = m; return [bx, by];
  };
  const cubic = (f, w) => { const g = f * f, h = g * f; w[0] = -0.5 * f + g - 0.5 * h; w[1] = 1 - 2.5 * g + 1.5 * h; w[2] = 0.5 * f + 2 * g - 1.5 * h; w[3] = 0.5 * (h - g); }, wx = new Float64Array(4), wy = new Float64Array(4);
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < q.length; i++) was[i] = q[i] - spin[i / NX | 0];
    flow.solve(was, psi);
    for (let y = 0; y < NY; y++) { const c = Math.max(0.06, Math.cos(-PI / 2 + (y + 0.5) * PI / NY)), a = Math.min(NY - 1, y + 1) * NX, b = Math.max(0, y - 1) * NX, l = y * NX, gap = (a - b) / NX || 1;
      for (let x = 0; x < NX; x++) { u[l + x] = -(psi[a + x] - psi[b + x]) / (gap * PI / NY) / c * kx; v[l + x] = (psi[l + (x + 1 & NX - 1)] - psi[l + (x - 1 & NX - 1)]) / 2 * kx / c * ky; } }
    for (const p of spots) { const X = p.x * kx - 0.5, Y = Math.max(0, Math.min(NY - 1, Math.round((p.lat / PI + 0.5) * NY - 0.5))), i = Y * NX + (Math.round(X) & NX - 1); p.x += u[i] / kx; p.lat += v[i] / ky; }
    was.set(q);
    for (let y = 0, i = 0; y < NY; y++) { let t = 0;
      for (let x = 0; x < NX; x++, i++) {
        const X = x - u[i], Y = Math.max(0, Math.min(NY - 1.001, y - v[i])), xi = Math.floor(X), yi = Y | 0; cubic(X - xi, wx); cubic(Y - yi, wy); let r = 0;
        for (let j = 0; j < 4; j++) { const l = Math.max(0, Math.min(NY - 1, yi - 1 + j)) * NX; r += wy[j] * (wx[0] * was[l + (xi - 1 & NX - 1)] + wx[1] * was[l + (xi & NX - 1)] + wx[2] * was[l + (xi + 1 & NX - 1)] + wx[3] * was[l + (xi + 2 & NX - 1)]); }
        q[i] = r; t += r;
      } mean[y] = t / NX; const fix = (base[y] - mean[y]) * 0.04; for (let x = 0, k = y * NX; x < NX; x++) q[k + x] += fix; }
    for (let y = 0, i = 0; y < CY; y++) { const Y = Math.max(0, Math.min(NY - 1.001, (y + 0.5) / 2 - 0.5)), yi = Y | 0, g = Y - yi; for (let x = 0; x < CX; x++, i++) { const X = (x + 0.5) / 2 - 0.5, xi = Math.floor(X), f = X - xi, a = yi * NX + (xi & NX - 1), b = yi * NX + (xi + 1 & NX - 1);
      pu[i] = 2 * ((u[a] * (1 - f) + u[b] * f) * (1 - g) + (u[a + NX] * (1 - f) + u[b + NX] * f) * g); pv[i] = 2 * ((v[a] * (1 - f) + v[b] * f) * (1 - g) + (v[a + NX] * (1 - f) + v[b + NX] * f) * g); } }
    old = carry(old); if (s >= steps - fresh) young = carry(young);
  }

  // Dye. Each belt keeps its own shade; smaller blotches are drawn into threads by the wind.
  const B = o.bands, L = 2048, belt = new Float32Array(L * 3), shades = wide.map((_, i) => { const a = B[i % 2 ? 1 : 0], b = B[Math.floor(next() * B.length)], m = 0.55 * next(), k = 0.86 + 0.28 * next(); return a.map((c, j) => (c * (1 - m) + b[j] * m) * k); });
  const thin = Array.from({ length: 260 }, () => [next(), 0.0012 + 0.007 * next() ** 2, norm() * 0.26, Math.floor(next() * B.length)]), wild = wide.map(() => 0.25 + 1.1 * next() ** 1.4), rage = new Float32Array(L), soft = wide.map(() => 0.008 + 0.03 * next() ** 1.5); soft.push(0.01);
  for (let i = 0; i < L; i++) {
    const t = (i + 0.5) / L; let k = 0; while (k < jets - 1 && t > edge[k + 1]) k++;
    const low = t - edge[k] < edge[k + 1] - t, near = Math.max(0, Math.min(jets - 1, low ? k - 1 : k + 1)), d = Math.min(1, Math.min(t - edge[k], edge[k + 1] - t) / Math.min(soft[low ? k : k + 1], (edge[k + 1] - edge[k]) * 0.5)), m = 0.5 * (1 - d) ** 2, c = [0, 1, 2].map(j => shades[k][j] * (1 - m) + shades[near][j] * m); rage[i] = wild[k] * (1 - m) + wild[near] * m;
    for (const [at, w, p, hue] of thin) { const g = Math.exp(-(((t - at) / w) ** 2)); if (g > 0.01) for (let j = 0; j < 3; j++) c[j] += (B[hue][j] - c[j]) * Math.abs(p) * g + c[j] * p * 0.5 * g; }
    for (let j = 0; j < 3; j++) belt[i * 3 + j] = Math.max(0.004, c[j]);
  }
  // Blotches: thunderheads and holes, scattered by chance over a square of cloud.
  const patch = (count, S, big) => { const f = new Float32Array(S * S); for (let i = 0; i < count; i++) { const cx = next() * S, cy = next() * S, r = 1.2 + big * next() ** 4, p = norm(), k = Math.ceil(r * 2.2); for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) f[((Math.floor(cy) + y) & S - 1) * S + ((Math.floor(cx) + x) & S - 1)] += p * Math.exp(-(x * x + y * y) / (r * r)); } return f; };
  const S = 1024, coarse = patch(9000, S, 26), fine = patch(90000, S, 5), look = (f, x, y) => { const a = Math.floor(x), b = Math.floor(y), s = x - a, t = y - b, p = (b & S - 1) * S, r = (b + 1 & S - 1) * S, i = a & S - 1, j = a + 1 & S - 1; return (f[p + i] * (1 - s) + f[p + j] * s) * (1 - t) + (f[r + i] * (1 - s) + f[r + j] * s) * t; };
  const out = new Uint8Array(W * H * 4), gamma = Uint8Array.from({ length: 4097 }, (_, i) => Math.round(255 * Math.pow(i / 4096, 1 / 2.2))), rag = 0.07 + 0.13 * rough, streak = o.streaks ?? 0, white = o.top ?? [0.86, 0.87, 0.88], stormy = [B[B.length - 1], B[2].map((c, j) => c * 0.75 + white[j] * 0.25 * (B[2][1] + 0.2)), B[0]], rgb = [0, 0, 0];
  const at = (m, X, Y) => { const xi = Math.floor(X), yi = Y | 0, f = X - xi, g = Y - yi, l = yi * CX, a = l + (xi & CX - 1), b = l + (xi + 1 & CX - 1); return (m[a] * (1 - f) + m[b] * f) * (1 - g) + (m[a + CX] * (1 - f) + m[b + CX] * f) * g; };
  for (let y = 0, i = 0; y < H; y++) { const Y = Math.max(0, Math.min(CY - 1.001, (y + 0.5) / H * CY - 0.5)), round = Math.sqrt(1 - ((2 * (y + 0.5) / H - 1) ** 2)) ** 0.5;
    for (let x = 0; x < W; x++, i += 4) {
      const X = (x + 0.5) / W * CX - 0.5, x0 = X + at(old[0], X, Y), y0 = Y + at(old[1], X, Y), x1 = X + at(young[0], X, Y), y1 = Y + at(young[1], X, Y);
      const t = Math.max(0, Math.min(L - 1, (y0 + 0.5) / CY * L)) | 0, s = Math.max(0, Math.min(L - 1, (y1 + 0.5) / CY * L)) | 0, wildness = rage[s], a = look(coarse, x0, y0), b = look(fine, x1 * 2, y1 * 2), k = Math.min(0.5, 0.12 + 0.24 * wildness), h = Math.min(L - 1, (y + 0.5) / H * L) | 0;
      // Old cloud thins into haze; what shows is partly where it came from, partly the belt it is in now.
      const lift = Math.max(0.5, 1 + (a * 0.35 * wildness + b * (0.35 + 0.65 * wildness)) * rag * round);
      for (let j = 0; j < 3; j++) rgb[j] = (belt[t * 3 + j] * k + belt[s * 3 + j] * (0.72 - k) + belt[h * 3 + j] * 0.28) * lift;
      const lon = (x + 0.5) / W * 2 * PI, lat = ((y + 0.5) / H - 0.5) * PI;
      for (const p of spots) { const dy = (lat - p.lat) / p.r; if (dy > 1.6 || dy < -1.6) continue; let dx = lon - p.x; dx -= Math.round(dx / 2 / PI) * 2 * PI; dx *= Math.cos(p.lat) / p.r * 0.62; const e = dy + dx * p.lean, d = Math.sqrt(dx * dx + e * e) * (1 + b * 0.05); if (d > 1.6) continue;
        // Inside, cloud winds in toward the eye.
        const m = d < 0.55 ? 1 : d > 1.15 ? 0 : ((1.15 - d) / 0.6) ** 1.3, turn = Math.atan2(e, dx) + d * 5, wisp = look(fine, d * 34 + p.x * 90, turn * 9 + 200) * rag, collar = 1 + (p.c === 1 ? -0.16 : 0.14) * Math.exp(-(((d - 1.2) / 0.2) ** 2));
        for (let j = 0; j < 3; j++) rgb[j] = (rgb[j] * (1 - m * 0.76) + stormy[p.c][j] * (1 + wisp * 0.9) * m * 0.76) * collar; }
      if (streak) { const c = Math.max(0, Math.min(1, (b * 0.55 + a * 0.75 - 1.7 + streak) * 0.9)) * Math.min(1, wildness); for (let j = 0; j < 3; j++) rgb[j] += (white[j] - rgb[j]) * c * 0.8; }
      out[i] = gamma[Math.min(4096, rgb[0] * 4096) | 0]; out[i + 1] = gamma[Math.min(4096, rgb[1] * 4096) | 0]; out[i + 2] = gamma[Math.min(4096, rgb[2] * 4096) | 0]; out[i + 3] = 255;
    } }
  return out;
}
