// What becomes of a family of planets when it is left alone. Every one of them pulls on every other, and nothing decides
// beforehand how it ends: orbits stretch and turn until, in some families, two of them cross.
// Quiet stretches go by Wisdom and Holman's map (1991); near misses are followed step by small step.
const G = 39.476926, AU = 1.495978707e8, EARTH = 3.00348959e-6, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]);
const OURS = { Mercury: 0.0553, Venus: 0.815, Earth: 1, Mars: 0.1074, Jupiter: 317.8, Saturn: 95.16, Uranus: 14.54, Neptune: 17.15 };
const weigh = (b, sun) => sun ? OURS[b.name] : b.mass ?? (b.R < 1.6 ? b.R ** 3.6 : b.R < 9 ? 2.7 * b.R ** 1.3 : 318);
/** Those that hold each other in balance: planets, not their moons, nor anything small. */
export const members = sys => sys.bodies.filter(b => !b.parent && !b.of && !b.el && !b.craft && !b.gone);

export class Ages {
  constructor(system, ms) {
    this.system = system; this.t = 0; this.ms = ms; const sun = system.name === 'Sun', all = members(system), day = 3600e3; this.sun = sun;
    system.update(ms); const pair = all[0]?.round ?? null; this.c = pair ? [...pair.c] : [0, 0, 0]; this.M = pair?.M ?? system.star.facts.M ?? 1; this.starR = (system.star.km ?? 7e5) / AU;
    const p0 = all.map(b => [...b.p]); this.keep = system.bodies.map(b => ({ b, p: [...b.p], km: b.km, mass: b.mass, R: b.R, lava: b.lava, crust: b.crust, hidden: b.hidden, off: b.parent ? b.p.map((v, i) => v - b.parent.p[i]) : b.of && system.by[b.of] ? b.p.map((v, i) => v - system.by[b.of].p[i]) : null, home: b.parent ?? system.by[b.of] }));
    system.update(ms + day); const p1 = all.map(b => [...b.p]); system.update(ms - day); const p2 = all.map(b => [...b.p]); system.update(ms); const yr = 2 * day / 3.15576e10;
    this.list = all.map((b, i) => ({ b, m: weigh(b, sun) * EARTH, r: b.km / AU, x: p0[i].map((v, k) => (v - this.c[k]) / AU), v: p1[i].map((v, k) => (v - p2[i][k]) / AU / yr), lag: 0 }));
    // The planet's own place decides its speed on a round path; what was measured decides its turn.
    this.far = Math.max(...this.list.map(o => len(o.x))) * 60; this.pace(); system.ages = this; for (const k of this.keep) if ((k.b.el || k.b.craft) && !k.off) k.b.hidden = true; for (const k of this.keep) if (k.b.craft) k.b.hidden = true;
  }
  end() { const s = this.system; s.ages = null; for (const k of this.keep) { Object.assign(k.b, { p: k.p, km: k.km, mass: k.mass, R: k.R, lava: k.lava, crust: k.crust, hidden: k.hidden }); delete k.b.gone; } s.ms = NaN; s.update(this.ms); }
  mu(o) { return G * (this.M + o.m); }
  /** Size, shape and phase of the path a body is on at this moment. */
  orbit(o) {
    const mu = this.mu(o), r = len(o.x), v2 = dot(o.v, o.v), a = 1 / (2 / r - v2 / mu), h = cross(o.x, o.v), vh = cross(o.v, h), ev = o.x.map((x, i) => vh[i] / mu - x / r), e = len(ev); if (!(a > 0) || e >= 1) return null; const H = len(h), z = h.map(v => v / H), P = e > 1e-8 ? ev.map(v => v / e) : o.x.map(v => v / r), Q = cross(z, P);
    const E = Math.atan2(dot(o.x, Q) / Math.sqrt(1 - e * e), dot(o.x, P) + a * e), n = Math.sqrt(mu / a ** 3); return { a, e, P, Q, z, M: E - e * Math.sin(E), n };
  }
  pace() { let T = 1e9; for (const o of this.list) { const k = this.orbit(o); if (k) { const q = k.a * (1 - k.e); T = Math.min(T, 6.2831853 * Math.sqrt(q ** 3 / G / this.M) / Math.sqrt(1 + k.e)); } } const dt = T / 17; if (!this.dt || dt < this.dt * 0.8 || dt > this.dt * 1.4) this.dt = dt; this.count = 0; }
  /** Along an undisturbed path, whatever its shape (universal variables). */
  coast(x, v, dt) {
    const mu = G * this.M, r0 = Math.hypot(x[0], x[1], x[2]), al = 2 / r0 - (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) / mu, rv = (x[0] * v[0] + x[1] * v[1] + x[2] * v[2]) / Math.sqrt(mu), k = Math.sqrt(mu); let s = k * dt / r0, C = 0.5, S = 1 / 6, r = r0;
    if (al > 0) s = k * dt * al + rv * 0 || s; for (let i = 0; i < 12; i++) { const z = al * s * s; if (z > 1e-4) { const q = Math.sqrt(z); C = (1 - Math.cos(q)) / z; S = (q - Math.sin(q)) / (q * z); } else if (z < -1e-4) { const q = Math.sqrt(-z); C = (Math.cosh(q) - 1) / -z; S = (Math.sinh(q) - q) / (q * -z); } else { C = 0.5 - z / 24; S = 1 / 6 - z / 120; } r = s * s * C + rv * s * (1 - z * S) + r0 * (1 - z * C); const d = (k * dt - s * s * s * S - rv * s * s * C - r0 * s * (1 - z * S)) / r; s += d; if (Math.abs(d) < 1e-13 * Math.abs(s) + 1e-16) break; }
    const z = al * s * s, f = 1 - s * s * C / r0, g = dt - s * s * s * S / k, fd = k / r / r0 * s * (z * S - 1), gd = 1 - s * s * C / r; for (let i = 0; i < 3; i++) { const a = x[i], b = v[i]; x[i] = f * a + g * b; v[i] = fd * a + gd * b; }
  }
  kick(h) { const L = this.list; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], x = b.x[0] - a.x[0], y = b.x[1] - a.x[1], z = b.x[2] - a.x[2], r2 = x * x + y * y + z * z, w = G * h / (r2 * Math.sqrt(r2)); a.v[0] += x * w * b.m; a.v[1] += y * w * b.m; a.v[2] += z * w * b.m; b.v[0] -= x * w * a.m; b.v[1] -= y * w * a.m; b.v[2] -= z * w * a.m; } }
  drift(h) { const p = [0, 0, 0]; for (const o of this.list) for (let i = 0; i < 3; i++) p[i] += o.m * o.v[i]; for (const o of this.list) for (let i = 0; i < 3; i++) o.x[i] += p[i] / this.M * h; }
  /** Speeds are kept against the star outside, and against the middle of it all in here. */
  middle(way) { let W = this.M; const p = [0, 0, 0]; for (const o of this.list) { W += o.m; for (let i = 0; i < 3; i++) p[i] += o.m * o.v[i]; } const k = way > 0 ? -1 / W : 1 / this.M; for (const o of this.list) for (let i = 0; i < 3; i++) o.v[i] += p[i] * k; }
  near() { const L = this.list; for (let i = 0; i < L.length; i++) { const a = L[i], ra = Math.hypot(...a.x); for (let j = i + 1; j < L.length; j++) { const b = L[j], x = b.x[0] - a.x[0], y = b.x[1] - a.x[1], z = b.x[2] - a.x[2], h = 3.2 * ra * Math.cbrt((a.m + b.m) / (3 * this.M)) + 1.2 * Math.hypot(b.v[0] - a.v[0], b.v[1] - a.v[1], b.v[2] - a.v[2]) * this.dt * 0.5; if (x * x + y * y + z * z < h * h) return true; } } return false; }
  /** Step by small step, the star moving too. extra: something passing through. Returns what struck what. */
  creep(T) {
    const S = { m: this.M, r: this.starR, x: [0, 0, 0], v: [0, 0, 0], star: true }, A = [S, ...this.list], n = A.length, acc = A.map(() => [0, 0, 0]); let left = T, hit = null, guard = 0;
    const pull = () => { let q = 1e18; for (const a of acc) a[0] = a[1] = a[2] = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = A[i], b = A[j], x = b.x[0] - a.x[0], y = b.x[1] - a.x[1], z = b.x[2] - a.x[2], r2 = x * x + y * y + z * z, r = Math.sqrt(r2), w = G / (r2 * r), t = r2 * r / (G * (a.m + b.m)); if (t < q) q = t; if (r < a.r + b.r && !hit) hit = [a, b]; acc[i][0] += x * w * b.m; acc[i][1] += y * w * b.m; acc[i][2] += z * w * b.m; acc[j][0] -= x * w * a.m; acc[j][1] -= y * w * a.m; acc[j][2] -= z * w * a.m; } return Math.sqrt(q); };
    let q = pull(); while (left > 0 && !hit && guard++ < 600000) { const h = Math.min(left, 0.035 * q); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { A[i].v[k] += acc[i][k] * h / 2; A[i].x[k] += A[i].v[k] * h; } q = pull(); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) A[i].v[k] += acc[i][k] * h / 2; left -= h; }
    const x0 = [...S.x], v0 = [...S.v]; for (const a of A) for (let k = 0; k < 3; k++) { a.x[k] -= x0[k]; a.v[k] -= v0[k]; } return hit;
  }
  /** Let years go by, for at most so many milliseconds of work. Returns { went, news } where news is a collision or a loss. */
  run(years, budget) {
    const stop = performance.now() + budget; let went = 0, news = null;
    while (went < years && !news && this.list.length) {
      const dt = Math.min(this.dt, years - went); if (this.near()) { const hit = this.creep(dt); if (hit) news = this.meet(...hit); } else { this.middle(1); this.kick(dt / 2); this.drift(dt / 2); for (const o of this.list) this.coast(o.x, o.v, dt); this.drift(dt / 2); this.kick(dt / 2); this.middle(-1); }
      went += dt; if (++this.count > 300 || news) { this.pace(); news ??= this.losses(); } if (performance.now() > stop) break;
    }
    this.t += went; for (const o of this.list) if (went) { const k = this.orbit(o); if (k) { const real = k.n * went, shown = Math.min(real, 0.07 * Math.sqrt(this.quick() / k.n) ** -1); o.lag = (o.lag + shown - real) % 6.2831853; } } return { went, news };
  }
  quick() { let n = 0; for (const o of this.list) { const k = this.orbit(o); if (k) n = Math.max(n, k.n); } return n || 1; }
  losses() { for (const o of this.list) { const r = len(o.x); if (r < this.starR) return this.lose(o, 'fell'); if (r > this.far && !this.orbit(o)) return this.lose(o, 'left'); if (!Number.isFinite(r)) return this.lose(o, 'left'); } return null; }
  lose(o, how) { this.list = this.list.filter(x => x !== o); o.b.gone = o.b.hidden = true; for (const k of this.keep) if (k.home === o.b) k.b.hidden = true; return { how, body: o.b, t: this.t }; }
  meet(a, b) {
    if (a.star) return this.lose(b, 'fell'); if (a.m < b.m) [a, b] = [b, a]; const d = b.x.map((v, i) => v - a.x[i]), u = b.v.map((v, i) => v - a.v[i]), touch = a.r + b.r, L = cross(d, u), speed = len(u), esc = Math.sqrt(2 * G * (a.m + b.m) / touch);
    return { how: 'met', a, b, t: this.t, at: a.x.map((v, i) => v * AU + this.c[i]), clash: { what: 'worlds', km: a.b.km, mass: a.m / EARTH, q: b.m / a.m, r: b.r / a.r, graze: Math.min(0.97, len(L) / touch / speed), fast: Math.max(1, Math.min(2.6, speed / esc)), pole: L.map(v => v / (len(L) || 1)), pair: [a.b, b.b], cool: a.b.kind === 'air' ? 0.03 : 0.05 } };
  }
  /** After they have met: one where there were two. */
  join({ a, b }) {
    const m = a.m + b.m; for (let i = 0; i < 3; i++) { a.x[i] = (a.x[i] * a.m + b.x[i] * b.m) / m; a.v[i] = (a.v[i] * a.m + b.v[i] * b.m) / m; } const grow = Math.cbrt((a.r ** 3 + b.r ** 3) / a.r ** 3); a.m = m; a.r *= grow; a.b.km *= grow; a.b.R = a.b.km / 6371; a.b.mass = m / EARTH; if (a.b.kind === 'rock' && a.b.crust) { a.b.crust = { ...a.b.crust, molten: 0.55 }; a.b.lava = 0.9; } this.lose(b, 'met'); this.pace(); return a.b;
  }
  lay() {
    const homes = new Map(); for (const o of this.list) { const k = o.k = this.orbit(o); let p = o.x; if (k) { const m = k.M + o.lag; let E = m; for (let i = 0; i < 8; i++) E -= (E - k.e * Math.sin(E) - m) / (1 - k.e * Math.cos(E)); const u = k.a * (Math.cos(E) - k.e), w = k.a * Math.sqrt(1 - k.e * k.e) * Math.sin(E); p = k.P.map((v, i) => v * u + k.Q[i] * w); } o.b.p = p.map((v, i) => v * AU + this.c[i]); this.system.turn?.(o.b); homes.set(o.b, 1); }
    for (const k of this.keep) if (k.off && k.home) k.b.p = k.home.p.map((v, i) => v + k.off[i]);
  }
  path(b) { const o = this.list.find(x => x.b === b), k = o && (o.k ?? this.orbit(o)); if (!k) return null; return Array.from({ length: 161 }, (_, i) => { const E = i / 160 * 6.28318530718, u = k.a * (Math.cos(E) - k.e) * AU, w = k.a * Math.sqrt(1 - k.e * k.e) * Math.sin(E) * AU; return k.P.map((v, j) => v * u + k.Q[j] * w + this.c[j]); }); }
}
