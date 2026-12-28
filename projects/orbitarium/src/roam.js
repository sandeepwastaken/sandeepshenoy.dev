// A camera let loose. It hangs at some place among the stars, given in parsecs from the Sun, or beside something it
// travels along with. It can circle a thing from its ground out to the edge of everything, fly where it is steered, or stand.
import { cross, unit, TAN } from './engine.js?v=c5f6e576e7';
import { PC_KM } from './physics.js?v=6eb61a9070';
import { visitOf, worldOf } from './visit.js?v=4752f0cb6a';
import { MILKY } from './cosmos.js?v=b75cf7eadc';
import { here, enter, beside } from './universe.js?v=0aa567a5f6';
import { R as SHELL } from './many.js?v=fcc052f9f9';
import { Rubble } from './rubble.js?v=9bb57f3e70';
import { homeOf } from './hearts.js?v=1a76ae5ec7';
import { AXES, LAYERS, local, nebulae } from './endless.js?v=17eab2ddc2';

export const FAR = 7e11, RIM = SHELL * 1e6, OUTSIDE = 6e10;      // parsecs: far enough to hold a crowd of universes in view; and the edge of one
/** Where among another galaxy's stars a thing belongs. */
export const farOf = o => o?.far ?? o?.star?.far ?? o?.owner?.far ?? o?.system?.owner?.far;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), len = v => Math.hypot(v[0], v[1], v[2]);
const ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const square = (up, n) => { const v = add(up, n, -dot(up, n)); return len(v) < 1e-6 ? square([n[1], n[2], n[0]], n) : unit(v); };
/** Turn a about an axis. */
const spin = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c); return [0, 1, 2].map(i => v[i] * c + x[i] * s + k[i] * d); };
function blend(a, b, t) { const w = Math.acos(clamp(dot(a, b), -1, 1)); if (w < 1e-6 || t >= 1) return b; if (t <= 0) return a; if (w > 3.1) return unit(a.map((v, i) => v * (1 - t) + b[i] * t + 1e-3 * (i + 1))); const s = Math.sin(w); return unit(a.map((v, i) => (v * Math.sin((1 - t) * w) + b[i] * Math.sin(t * w)) / s)); }

/** The way between two places far apart: out until both are in view, across, and in again (van Wijk & Nuij, 2003), with a slower
 *  look around at the size of a galaxy, of a cluster, and at the top. All in parsecs. Gives, for 0 to 1, how wide the view is and how far each end lies. */
/** A place, brought no farther than r from another. */
const rein = (p, from, r) => { const d = add(p, from, -1), l = len(d); return l > r ? add(from, d, r / l) : p; };
/** From one place to another, in kilometers. */
const gulf = (a, b) => a.S.map((v, i) => (b.S[i] - v) * PC_KM + b.k[i] - a.k[i]);
function voyage(w0, w1, D, high = 1.7e10) {
  const r2 = Math.min(1.7, high / D), r = Math.sqrt(r2), b = (a, z, sign) => (z * z - a * a + sign * r2 * r2 * D * D) / (2 * a * r2 * D), g0 = -Math.asinh(b(w0, w1, 1)), g1 = Math.asinh(b(w1, w0, 1)), S = (g1 - g0) / r;
  const wide = s => w0 * Math.cosh(g0) / Math.cosh(r * s + g0), gone = (w, g, s) => w / r2 * Math.sinh(r * s) / Math.cosh(r * s + g), top = Math.log(wide(clamp(-g0 / r, 0, S)));
  const N = 900, T = [0], rest = [[3.5e4, 0.8, 5.5], ...(D > 1.2e7 ? [[4e6, 0.7, 3.5]] : [])]; for (let i = 1; i <= N; i++) { const l = Math.log(wide((i - 0.5) / N * S)); let c = 1; for (const [at, w, k] of rest) c += k * Math.exp(-(((l - Math.log(at)) / w) ** 2)); c += 4.5 * Math.exp(-(((l - top) / 0.7) ** 2)); T.push(T[i - 1] + c * S / N); }
  let j = 0; return { long: T[N] * r, at(k) { const t = k * T[N]; while (j < N - 1 && T[j + 1] < t) j++; while (j > 0 && T[j] > t) j--; const s = (j + (t - T[j]) / (T[j + 1] - T[j])) / N * S; return { w: wide(s), a: gone(w0, g0, s), b: gone(w1, -g1, S - s), up: s < -g0 / r }; } };
}
/** From 0 to 1 for someone who arrives already moving, at the share v of full speed: up to speed, along, and a long soft landing. */
function onward(t, v) { const a = 0.22, b = 0.55, up = a * (v + 1) / 2, all = up + b - a + (1 - b) / 2; return (t < a ? v * t + (1 - v) * t * t / (2 * a) : t < b ? up + t - a : all - (1 - t) ** 2 / (2 * (1 - b))) / all; }
const ECLIPTIC = [0, -0.39778, 0.91748];
export class Roam {
  constructor({ dive, cosmos, sky, cat, time }) { Object.assign(this, { dive, cosmos, sky, cat, time, on: false, lens: 1, reach: 1e6, keys: new Set(), push: [0, 0, 0], v: [0, 0, 0], spinning: [0, 0] }); }
  ctx() { return { cat: this.cat, sky: this.sky, time: this.time() }; }

  /* ---------- where things are ---------- */
  /** Parsecs from the Sun to the heart of a thing's system, and kilometers from there. */
  place(o) {
    if (o.spot) return o.spot; if (o.far) return { S: o.far.S, k: [0, 0, 0] };
    if (o.kind === 'world' || o.mate) { const b = o.body ?? o.mate, s = this.place(o.system.owner ?? o.star ?? o.owner); return { S: s.S, k: b.p }; }
    if (o.kind === 'sun') return { S: [0, 0, 0], k: [0, 0, 0] };
    if (o.kind === 'planet' || o.kind === 'moon') return { S: [0, 0, 0], k: visitOf(o, this.ctx()).open.body.p };
    if (o.kind === 'star') { const i = this.cosmos.indexOf.get(o); if (i !== undefined) return { S: [...this.cosmos.starAt.subarray(i * 3, i * 3 + 3)], k: [0, 0, 0] }; const v = o.v ?? this.cat.starPos.subarray(o.i * 3, o.i * 3 + 3), d = o.dist > 0 && o.dist < 9e4 ? o.dist : 500; return { S: [...v].map(x => x * d), k: [0, 0, 0] }; }
    const home = this.homeOf(o); if (home) return this.place(home); const d = o.deep?.pc ?? 1; return { S: [...o.v].map(x => x * d), k: [0, 0, 0] };
  }
  /** The galaxy round a giant black hole. One that no list holds is kept in mind while one is about. */
  homeOf(o) { const g = homeOf(o, this.cat); if (g?.nest && !(this.homes ??= []).includes(g)) { this.homes.unshift(g); this.homes.length = Math.min(this.homes.length, 16); } return g; }
  /** Another galaxy the camera is in or over is filled with stars the way ours is: its disc is laid on the plan of ours. */
  settleHost(o, at) {
    const v = visitOf(o, this.ctx()); if (v?.scene !== 'galaxy') return; const G = this.place(o).S, n = v.open.axis, u = square([0.3, 0.8, 0.5], n), w = cross(n, u), H = { o, G, r: o.deep.r, n, u, w }; this.host = H; if (Array.isArray(at) && at.length === 2) this.moor(at); else this.anchor(at ?? this.P);
  }
  /** The plan is pinned at fixed posts, so that the same place always holds the same stars. */
  anchor(at) { const H = this.host, d = add(at, H.G, -1); this.moor([dot(d, H.u), dot(d, H.w)].map(v => Math.round(v / 3000))); }
  moor(post) { const H = this.host, s = Math.min(1, 0.8 * MILKY.r / H.r), flat = post.map(v => v * 3000); H.post = post; H.A = add(add(H.G, H.u, flat[0]), H.w, flat[1]); H.a = add(add(MILKY.at, AXES.MID, flat[0] * s), AXES.TURN, flat[1] * s); }
  turnIn(d) { const H = this.host, a = dot(d, H.u), b = dot(d, H.w), c = dot(d, H.n); return [0, 1, 2].map(i => AXES.MID[i] * a + AXES.TURN[i] * b + AXES.UP[i] * c); }
  inner(P) { return add(this.host.a, this.turnIn(add(P, this.host.A, -1))); }
  outer(r) { const H = this.host, d = [r[0] - H.a[0], r[1] - H.a[1], r[2] - H.a[2]], a = dot(d, AXES.MID), b = dot(d, AXES.TURN), c = dot(d, AXES.UP); return [0, 1, 2].map(i => H.A[i] + H.u[i] * a + H.w[i] * b + H.n[i] * c); }
  /** How deep in the other galaxy's disc the camera is, 0 to 1. */
  within(P) { const H = this.host; if (!H) return 0; const d = add(P, H.G, -1); return (1 - ease(0.95, 1.1, len(d) / H.r)) * (1 - ease(300, 2200, Math.abs(dot(d, H.n)))); }
  /** One of its stars, as something to visit. */
  settler(r) {
    const H = this.host, S = this.outer(r), known = (H.stars ??= new Map()), key = S.map(v => v.toFixed(1)).join(); if (known.has(key)) return known.get(key);
    // Every galaxy names its stars afresh.
    const off = [...`${here.name}/${H.o.id}`].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7) % 2e6, o = { ...local(Object.assign([...r], { off })) }, pc = len(S); o.i = `${o.i}@${H.o.id}`;
    Object.assign(o, { v: S.map(v => v / pc), dist: pc, seed: (Math.imul(o.seed, 31) + Math.floor(H.r * 7)) & 0x3fffffff | 1, mag: r[3] + 5 * Math.log10(pc / 10), far: { S, row: [r[0], r[1], r[2]], host: H.o, post: H.post } }); known.set(key, o); const met = this.cat.met ??= new Map(); if (met.size > 4000) met.clear(); met.set(o.label.toLowerCase(), o); return o;
  }
  /** One of its nebulae. */
  moved(o) {
    const H = this.host, known = (H.clouds ??= new Map()), key = `${H.post}/${o.id}`, was = known.get(key); if (was) return was; const row = o.v.map(v => v * o.deep.pc), S = this.outer(row), pc = len(S), v = S.map(x => x / pc), n = { ...o, id: `${o.id} of ${H.o.name || H.o.id}`, v, ra: (Math.atan2(v[1], v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(v[2]) * 57.29577951, deep: { ...o.deep, pc }, far: { S, row, host: H.o, post: H.post } };
    known.set(key, n); (this.cat.met ??= new Map()).set(n.id.toLowerCase(), n); return n;
  }
  /** A star of our own galaxy that no list holds. */
  grown(r) { return r.o ??= local(r); }
  /** Kilometers from a place to the camera. */
  from({ S, k }) { return [0, 1, 2].map(i => (this.S[i] - S[i]) * PC_KM + this.origin()[i] + this.e[i] - k[i]); }
  origin() { return this.body?.p ?? [0, 0, 0]; }
  /** Parsecs from the Sun to the camera. */
  get P() { const o = this.origin(); return this.S.map((v, i) => v + (o[i] + this.e[i]) / PC_KM); }
  /** Measure the camera's place from somewhere else. */
  hold(S, body) { const d = this.from({ S, k: body?.p ?? [0, 0, 0] }); this.S = [...S]; this.body = body; this.e = d; this.under = null; }

  /* ---------- setting out ---------- */
  /** From the ground of Earth, looking as one looked. */
  async lift({ zenith, look, up }) {
    await this.ready(); const earth = this.cat.worlds('earth'); this.set(earth, unit([...zenith]), 0.0004);
    Object.assign(this, { path: true, look: [...look], up: square([...up], look), first: { look: [...look], up: [...up] }, goal: Math.log(3.2 * 6371) }); this.on = true; await this.settle(true); return true;
  }
  /** From wherever a journey has got to. */
  async loose(o, { n, look, up, alt, unit: u, flat }) {
    await this.ready(); this.set(o, n, flat ? alt - 1 : alt, u); Object.assign(this, { look: [...look], up: [...up], first: { look: [...look], up: [...up], at: this.L }, path: false, stand: null }); this.on = true; await this.settle(true); return true;
  }
  /** Above Earth, with morning on one side and the lights of cities on the other. */
  async orbit(alt = 2.1) {
    await this.ready(); const earth = this.cat.worlds('earth'); visitOf(earth, this.ctx()).system?.update(this.time()); const p = this.place(earth).k, sun = unit(p.map(v => -v)), axis = [0, 0, 1], n = unit(add(spin(sun, axis, 1.02), axis, 0.3)); this.set(earth, n, alt * Math.max(1, Math.min(1.9, innerHeight / innerWidth * 0.8)));
    const look = n.map(v => -v); Object.assign(this, { look, up: square(axis, look), first: null, path: false }); this.on = true; await this.settle(); return true;
  }
  ready() { return this.dive.prepare().then(e => this.cosmos.prepare(e)); }
  set(o, n, alt, u) {
    const p = this.place(o), v = visitOf(o, this.ctx()); this.S = [...p.S]; this.body = o.body ?? o.mate ?? (o.kind === 'planet' || o.kind === 'moon' ? v.open.body : null); this.size = u ?? v.unit; this.e = n.map(x => x * (alt + 1) * this.size); this.under = null;
    Object.assign(this, { mark: null, grip: null, pivot: o, n: [...n], L: Math.log((alt + 1) * this.size), goal: Math.log((alt + 1) * this.size), shift: [0, 0, 0], flight: null, stand: null, lens: 1, v: [0, 0, 0], flat: 0, focus: null, thing: v });
  }
  close() { this.on = false; this.exit = null; this.focus = null; this.stand = this.flight = this.pivot = null; this.keys.clear(); this.push = [0, 0, 0]; const e = this.dive.engine; if (e?.cssW) { e.lens = 1; e.build(); e.wait = 1; } }

  /* ---------- hands ---------- */
  drag(dx, dy) {
    if (this.exit) return; this.dipping = this.trek = null; this.flightHand = true; const k = TAN / this.lens * 2 / Math.min(innerWidth, innerHeight);
    if (this.stand) { const s = this.stand; s.az -= dx * k / Math.max(0.25, Math.cos(s.up)); s.up = clamp(s.up + dy * k, -0.6, 1.5); return; }
    // Down in the weather the hand turns the head instead of the world.
    if (this.pivot && !this.flight && this.lowness() > 0.5) { const e = this.edge(), least = -e * 0.98, most = 2.75 - e; this.path = false; this.nod = clamp((this.nod ?? 0) + dy * k, least, most); this.spinning = [0, 0]; const a = dx * k / Math.max(0.3, Math.sin(clamp(e + this.nod, 0.3, 2.84))); this.look = unit(spin(this.look, this.n, a)); this.up = square(spin(this.up, this.n, a), this.look); return; }
    if (this.pivot && !this.flight) {
      this.path = false; const low = clamp((Math.exp(this.L) - this.size) / this.size * 1.6, 3e-7, 2.6), r = Math.min(0.0055, k * low); this.turn(dx * r, dy * r); this.spinning = [dx * r, dy * r]; return;
    }
    this.mark = null; this.look = unit(spin(spin(this.look, this.up, dx * k), this.right, dy * k)); this.up = square(this.up, this.look);
  }
  /** 1 down among the clouds or near the ground, 0 from high up. */
  lowness() { const v = this.thing, b = v?.open?.body; if (!v || v.scene !== 'world' || !b || b.craft || b.lump) return 0; const alt = Math.exp(this.L) / this.size - 1; return b.deep || b.name === 'Venus' ? 1 - ease(b.climate?.hi ?? 0.0066, (b.climate?.hi ?? 0.0066) * 2, alt) : 1 - ease(9, 26, alt * b.km); }
  /** How far the view is lifted from straight down, by height alone. */
  edge(alt = Math.exp(this.L) / this.size - 1) { return this.thing?.surface ? (0.75 + 0.17 * ease(-8.5, -13.5, Math.log(Math.max(1e-9, alt)))) * Math.asin(1 / (1 + Math.max(1e-9, alt))) * ease(1.3, 0.04, alt) : 0; }
  get right() { return cross(this.look, this.up); }
  turn(x, y) {
    if (Math.abs(x) + Math.abs(y) < 1e-7) return; const r = this.right, go = v => spin(spin(v, this.up, -x), r, -y);
    this.n = unit(go(this.n)); this.look = unit(go(this.look)); this.up = square(go(this.up), this.look); if (this.first) { this.first.look = unit(go(this.first.look)); this.first.up = square(go(this.first.up), this.first.look); }
  }
  /** One notch in (positive) or out. */
  zoom(f, x = innerWidth / 2, y = innerHeight / 2) {
    this.dipping = this.trek = null;
    this.glide = null;
    if (this.stand) { if (f < 0 && this.lens <= 0.541) { this.rise(); return; } this.lensGoal = clamp((this.lensGoal ?? this.lens) * Math.exp(f * 1.3), 0.54, 30); return; }
    // Quick turns of the wheel run together, so that the emptiness between things is not an eternity.
    const now = performance.now(); this.haste = f * (this.lastFold ?? 0) > 0 && now - (this.zoomAt ?? 0) < 260 ? Math.min(2.6, (this.haste ?? 1) + Math.abs(f) * 0.45) : 1; this.zoomAt = now; this.lastFold = f; if (this.exit) { this.exit.rush = 4; return; } if (this.flight) { if (this.flight.tour || this.flight.run) this.flight.rush = this.flight.run ? 3 : 5; return; }
    // A galaxy is not the end of the road: past its face, one goes on to a place in its disc, and to a star there.
    if (f > 0 && this.pivot && this.thing.scene === 'galaxy' && Math.exp(this.goal) < this.size * 2) { this.settleHost(this.pivot); this.grip = [x, y]; const p = this.plane(x, y) ?? this.host.G; this.free(); this.grip = [x, y]; this.v = [0, 0, 0]; this.aimPoint(p); }
    // The way in leads to whatever is under the cursor, and stays on it until the cursor moves elsewhere.
    if (f > 0) { if (!this.grip || Math.hypot(x - this.grip[0], y - this.grip[1]) > 12) { this.grip = [x, y]; this.head(x, y); } } else { this.grip = null; if (!this.pivot && !this.mark) this.back(); }
    if (this.pivot) {
      const far = Math.exp(this.goal), gap = Math.max(1e-9, far / this.size - this.solid()), wide = ease(0.3, 1e3, gap), g = gap * Math.exp(-f * (1.5 + 2.1 * wide) * (1 + (this.haste - 1) * wide) * this.slack(far));
      if (f < 0) this.goal = Math.log(Math.min(FAR * PC_KM, (this.solid() + g) * this.size)); else { this.goal = Math.log((this.solid() + Math.max(this.least(), g)) * this.size); if (g < this.least() * 0.7) this.onFloor?.(); } return;
    }
    // Once inside a universe, there is something nearer to go to than its middle.
    if (f > 0 && this.mark?.world && Math.exp(this.mark.goal) < 6e9 * PC_KM && len(this.P) < RIM) { this.grip = [x, y]; this.head(x, y); }
    const m = this.mark; if (m) m.goal = clamp(m.goal - f * 3.6 * this.haste * this.slack(Math.exp(m.goal)), Math.log(m.near), Math.log(FAR * PC_KM));
  }
  /** Draw back, or close in, until the view is this many parsecs wide. False where there is nothing to do it from. */
  level(pc) {
    const km = pc * PC_KM; if (this.flight || this.exit) return false; if (this.stand) this.rise(); if (!this.pivot && pc < 1e3 || this.pivot && km < this.size * 1.3) return false; if (!this.pivot && !this.mark) this.back();
    const now = this.pivot ? this.L : this.mark.L, to = Math.log(km); this.path = !!this.pivot && here.ours && len(this.P) < 1 && pc > 0.01; this.glide = { from: now, to, tilt: pc < 0.01 ? unit(add(unit(add(this.n, ECLIPTIC, -dot(this.n, ECLIPTIC))), ECLIPTIC, 0.62)) : null, t: 0, s: clamp(1.4 + Math.abs(to - now) * 0.15, 1.6, 6) }; this.grip = null; return true;
  }
  slide(dt) { const g = this.glide; if (!g) return; if (this.flight || this.stand || this.keys.size || !this.pivot && !this.mark) { this.glide = null; return; } g.t += dt / g.s; const k = clamp(g.t), q = g.from + (g.to - g.from) * k * k * k * (k * (6 * k - 15) + 10); if (this.pivot) { this.goal = this.L = q; if (g.tilt) this.swing(blend(this.n, g.tilt, 1 - Math.exp(-dt * 2.6 * ease(0.1, 0.6, k)))); } else this.mark.goal = this.mark.L = q; if (k >= 1) this.glide = null; }
  /** The threads deserve a slower pass. */
  slack(km) { return 1 - 0.55 * ease(1.5, 2.5, Math.log10(km / PC_KM) - 6); }
  /** Choose what the zoom goes to. */
  head(x, y) {
    const ring = this.ringUnder(x, y); if (ring) { if (this.pivot) this.free(); this.v = [0, 0, 0]; this.mark = ring; ring.goal = ring.L = Math.log(len(this.from(ring))); return; }
    const o = this.under_(x, y), P = this.pivot; if (o === 'stay' || P && o && o === P) return; if (!o) return;
    if (P) this.free(); this.v = [0, 0, 0];
    if (o.point) { this.aimPoint(o.point); if (o.world) this.mark.world = true; return; } { const v = visitOf(o, this.ctx()); if (!v || v.scene === 'lens') { this.mark = null; this.back(); return; } this.mark = { o, v, near: (v.arrive + (v.scene === 'galaxy' || v.scene === 'cloud' ? 0 : 1)) * v.unit * 1.5, goal: 0 }; }
    const m = this.mark; m.goal = m.L = Math.log(len(this.from(m.o ? this.place(m.o) : m)));
  }
  /** A spot on a planet's ring, if the cursor is over one: the nearest solid part of it, in place of the gaps between thin hoops. */
  ringUnder(x, y) {
    const f = this.focus, sys = f && !f.flat && f.show > 0.3 && f.visit.system; if (!sys) return null; const c = this.cam.focal, ray = unit(add(add(this.look, this.right, (x - innerWidth / 2) / c), this.up, (innerHeight / 2 - y) / c)); let best = null, least = Infinity;
    for (const b of sys.bodies) {
      const bytes = b.rings && b.ringSlot?.bytes; if (!bytes) continue; const e = this.from({ S: f.S, k: b.p }), l = len(e), side = dot(e, ray), miss = side < 0 ? Math.sqrt(Math.max(0, l * l - side * side)) : l; if (b.km / l * c < 25 && l > b.km * b.rings[1]) continue;
      const down = dot(ray, b.pole), t = -dot(e, b.pole) / down; if (!(t > 0) || t > least || miss < b.km && t > -side - Math.sqrt(b.km * b.km - miss * miss)) continue; const hit = add(e, ray, t), r = len(hit), n = bytes.length / 4, span = (b.rings[1] - b.rings[0]) * b.km, u = (r - b.rings[0] * b.km) / span * n, loose = Math.min(n * 0.1, 14 * t / c / Math.max(0.15, Math.abs(down)) / span * n); let pick = -1, most = 5;
      for (let i = Math.max(0, Math.floor(u - loose)); i <= Math.min(n - 1, u + loose); i++) { const w = bytes[i * 4 + 3] * (1 - 0.8 * Math.abs(i - u) / (loose + 1)); if (w > most) { most = w; pick = i; } } if (pick < 0) continue;
      const at = hit.map(v => v * ((pick + 0.5) / n * span + b.rings[0] * b.km) / r); least = t; best = { S: [...f.S], get k() { return add(b.p, at); }, near: 0.03, ring: b, L: 0, goal: 0 };
    }
    return best;
  }
  /** Down into a planet's ring: to its thickest part on this side, there to skim over the rocks with the planet on the horizon. */
  dip(o, sec = 7) {
    const f = this.focus, b = o.body ?? f?.visit.open.body, bytes = b?.ringSlot?.bytes; if (!f || f.flat || !b?.rings || !bytes || !f.visit.system?.bodies.includes(b)) return false;
    const n = bytes.length / 4, w = Math.max(1, Math.floor(n / 50)); let sum = 0, most = -1, at = 0; for (let i = 0; i < n; i++) { sum += bytes[i * 4 + 3] - (i >= w ? bytes[(i - w) * 4 + 3] : 0); if (i >= w && sum > most * 1.02) { most = sum; at = i - w / 2; } }
    this.free(); this.v = [0, 0, 0]; this.glide = null; this.hold(f.S, b); const Z = b.pole, sun = unit(b.p.map(v => -v)), s = Math.sign(dot(sun, Z)) || 1, h = dot(this.e, Z), flat = add(this.e, Z, -h), r1 = ((b.rings[1] - b.rings[0]) * at / n + b.rings[0]) * b.km, day = unit(add(sun, Z, -dot(sun, Z)));
    // Out of the planet's shadow, going round by the shorter side.
    let out = len(flat) > b.km * 0.05 ? unit(flat) : day; const side = cross(Z, day), c = dot(out, day); if (c < 0.1) out = unit(add(day.map(v => v * 0.25), side, dot(out, side) < 0 ? -1 : 1));
    const along = unit(cross(Z, out)), look = unit(add(add(along.map(v => v * 0.86), out, -0.5), Z, -0.16 * s));
    this.dipping = { S: [...f.S], b, t: 0, s: sec, from: [...this.e], to: add(out.map(v => v * r1), Z, 0.024 * s), look0: [...this.look], look1: look, up0: [...this.up], up1: Z.map(v => v * s) }; return true;
  }
  dive_(dt) {
    const d = this.dipping; d.t += dt / d.s; const t = clamp(d.t), k = t * t * t * (t * (6 * t - 15) + 10), way = add(d.from, d.to, -1), l0 = len(way), l = l0 * Math.exp(-k * Math.log(l0 / 0.02)), e = add(d.to, way, k >= 1 ? 0 : l / l0), r = len(e);
    // Never through the planet itself.
    this.put({ S: d.S, k: d.b.p }, r < d.b.km * 1.06 ? e.map(v => v * d.b.km * 1.06 / r) : e); this.hold(d.S, d.b); this.reach = Math.max(1, l);
    const spot = unit(add(d.to, this.e, -1)), ahead = l > 0.05 ? spot : d.look1; this.look = blend(blend(d.look0, ahead, ease(0, 0.3, t)), d.look1, ease(0.34, 0.8, t)); this.up = square(blend(d.up0, d.up1, ease(0.2, 0.7, t)), this.look); if (t >= 1) this.dipping = null;
  }
  aimPoint(S) { this.mark = { S, k: [0, 0, 0], near: 120 * PC_KM }; const m = this.mark; m.goal = m.L = Math.log(len(this.from(m))); if (this.host && len(add(S, this.host.G, -1)) < this.host.r * 1.2) this.anchor(S); }
  /** Where the line of sight through a spot on the screen meets the disc of the galaxy at hand. */
  plane(x, y, loose) { const H = this.host, P = this.P, k = this.cam.focal, ray = unit(add(add(this.look, this.right, (x - innerWidth / 2) / k), this.up, (innerHeight / 2 - y) / k)), t = dot(add(H.G, P, -1), H.n) / dot(ray, H.n), hit = t > 0 && add(P, ray, t); if (hit && len(add(hit, H.G, -1)) < H.r * 0.92) return hit; if (!loose) return null;
    // Beside the disc: the part of its edge nearest to that line of sight.
    const d = add(H.G, P, -1), q = add(P, ray, Math.max(0, dot(d, ray))), e = add(q, H.G, -1), flat = add(e, H.n, -dot(e, H.n)); return rein(add(H.G, flat), H.G, H.r * 0.85); }
  /** Right at the border of the screen. */
  fringe(x, y) { return Math.min(x, y, innerWidth - x, innerHeight - y) < Math.min(innerWidth, innerHeight) * 0.06; }
  /** How far from its middle, in pixels, a thing this large still counts as pointed at. */
  hug(px) { return Math.max(26, px + clamp(px * 1.3, 0, 160)); }
  /** Nothing chosen: draw back from the point ahead. */
  back() { const f = this.focus, l = Math.max(1, this.reach); this.mark = f && f.show > 0.3 && !f.flat && len(this.from(this.place(f.o))) < l * 3 ? { o: f.o, v: f.visit, near: f.visit.unit * 1.5, back: true } : { S: this.P.map((v, i) => v + this.look[i] * l / PC_KM), k: [0, 0, 0], near: 1, back: true }; const m = this.mark; m.goal = m.L = Math.log(Math.max(1, len(this.from(m.o ? this.place(m.o) : m)))); }
  /** The thing under the cursor, or failing that the nearest to it: there is always something to go to. */
  under_(x, y) {
    const P = this.cam.P, f = this.focus, C = this.cosmos, far = this.cam.focal, seat = o => { const p = this.place(o), s = this.spotOf(p), l = len(this.from(p)), u = visitOf(o, this.ctx()).unit; return { gap: s ? Math.hypot(s[0] - x, s[1] - y) : 1e9, px: u / l * far }; };
    const told = this.named?.(x, y), deep = this.within(P), over = this.host && deep < 0.6 && len(add(P, this.host.G, -1)) < this.host.r * 2.2; if (over) { const p = this.plane(x, y) ?? (this.fringe(x, y) ? null : this.plane(x, y, true)); if (p) return { point: p }; }
    // What one is looking at keeps the zoom a good way past its edge. Only at the very border of the screen does the way lead elsewhere.
    const border = this.fringe(x, y), held = this.pivot ?? this.mark?.o; for (const o of new Set([held, f && f.show > 0.3 ? f.o : null])) if (o && !(this.host?.o === o && (over || deep > 0))) { const q = seat(o), near = Math.max(26, q.px * (f?.flat ? 1 : 1.15)), loose = q.gap >= near; if (q.gap < (o === held && !border ? this.hug(q.px) : near)) { if (loose && told && told !== o) { const r = seat(told); if (r.gap < Math.max(9, r.px)) return told; } if (loose) return o; const r = told && told !== o && seat(told); return r && r.gap < Math.max(14, r.px) && r.gap < q.gap - 8 ? told : o; } if (o === this.pivot && q.px > 60 && !told && !border) return 'stay'; }
    if (told) return told;
    // The Milky Way from outside: the very spot on its disc.
    const mid = add(P, MILKY.at, -1), away = len(mid), high = dot(mid, AXES.UP), ray = unit(add(add(this.look, this.right, (x - innerWidth / 2) / far), this.up, (innerHeight / 2 - y) / far));
    if (here.ours && (away > MILKY.r * 1.2 || Math.abs(high) > 1200)) { const s = this.spot([...MILKY.at]), t = -high / dot(ray, AXES.UP), hit = t > 0 && add(P, ray, t), on = hit && len(add(hit, MILKY.at, -1)) < MILKY.r * 0.95; if (on && MILKY.r / away * far > 14) return { point: hit }; if (s && Math.hypot(s[0] - x, s[1] - y) < (border ? Math.max(22, MILKY.r / away * far * 0.7) : this.hug(MILKY.r / away * far))) return { point: hit && !on ? rein(hit, MILKY.at, MILKY.r * 0.85) : [...MILKY.at] }; }
    for (const r of [18, 60, 200]) { const o = this.pick(x, y, r); if (o) return o; }
    if (len(P) > 1.1 * RIM) {      // from outside: the universe under the cursor, or the one nearest to it
      const M = C.many; let best = null, least = 1e9; for (const o of M.list ?? []) { const c = M.place(o), d = add(c, P, -1), l = len(d), z = dot(d, ray); if (z <= 0) continue; const off = Math.max(0, Math.acos(clamp(z / l, -1, 1)) - Math.asin(Math.min(1, M.size(o) / l))), w = off * 20 + Math.log(l / RIM) * 0.05; if (w < least) { least = w; best = c; } } if (best) return { point: best, world: true };
    }
    // Empty darkness: the galaxy nearest to that line of sight.
    const d = Math.max(deep > 0.5 ? 1e-3 : 3, this.reach / PC_KM / 1e6, this.cam.scale / 1e6); let Q = add(P.map(v => v / 1e6), ray, d); const l = len(Q); if (l > 13000) Q = Q.map(v => v * 13000 / l); const g = C.nearestGalaxy(Q); return g ? g.tile ? C.islandAt(g.tile, g.id) : C.realObject(g.real) : null;
  }
  /** Straight toward the mark, which so stays under the cursor; near it, the camera settles into circling it. */
  close_(dt) {
    const m = this.mark, p = m.o ? this.place(m.o) : m, d = this.from(p), l0 = len(d) || 1, n = d.map(v => v / l0); m.L = Math.log(l0); m.L += (m.goal - m.L) * (1 - Math.exp(-dt * 4.5)); const l = Math.exp(m.L); this.put(p, n.map(v => v * l)); // Beside a planet the camera travels along with it, or each step of its orbit would be a jolt.
    { const f = this.focus, b = m.ring ?? (f && !f.flat ? m.o?.body ?? f.visit.open.body : null); if (b?.p && f?.visit.system?.bodies.includes(b) && len(this.from({ S: f.S, k: b.p })) < b.km * 60) this.hold(f.S, b); }
    this.clear(m.o); this.reach = l; const out = len(this.P); if (out > FAR) this.S = this.S.map(v => v * FAR / out);
    if (m.back) return;
    if (m.o && m.goal < Math.log(m.near * 4) && l < m.near * 5) {
      const o = m.o, v = m.v, goal = m.goal; this.mark = null; this.hold(p.S, o.body ?? o.mate ?? v.open.body ?? null); Object.assign(this, { pivot: o, thing: v, size: v.unit, n, L: Math.log(l), goal, shift: [0, 0, 0], flat: 0, path: false, first: { look: [...this.look], up: [...this.up], at: Math.log(l) } }); this.spinning = [0, 0]; this.onNear?.(o);
    } else if (!m.o && !m.ring && l < m.near * 1.6) { const x = this.grip ?? [innerWidth / 2, innerHeight / 2], go = m.goal; for (const r of [30, 90, 250, 900]) { const o = this.pick(...x, r); if (o) { const v = visitOf(o, this.ctx()); if (!v) continue; const L = Math.log(len(this.from(this.place(o)))); this.mark = { o, v, near: (v.arrive + 1) * v.unit * 1.5, L, goal: L + Math.min(0, go - Math.log(l)) }; break; } } }
  }
  solid() { return this.thing?.scene === 'galaxy' || this.thing?.scene === 'cloud' ? 0 : 1; }
  least() { return this.thing?.near ?? 0.05; }
  /** Let go of what is being circled, and steer. */
  free() { this.mark = null; this.grip = null; this.reach = Math.max(1500, this.pivot ? Math.exp(this.L) - this.size * this.solid() : this.room ?? 1e6); if (this.stand) this.stand = null, this.lens = this.lensGoal = 1; this.pivot = null; this.path = false; this.flight = null; this.first = null; this.flat = 0; }
  rise() { this.onRise?.(); const o = this.stand.o, look = this.look, up = this.up; this.stand = null; this.lensGoal = 1; this.lens = Math.max(this.lens, 0.54); const n = unit(this.e), l = len(this.e), v = visitOf(o, this.ctx()); Object.assign(this, { pivot: o, thing: v, size: v.unit, n, L: Math.log(l), goal: Math.log(v.unit * 3.6), shift: [0, 0, 0], first: { look, up }, flat: 0, path: false }); }
  /** Go to a thing, and come to rest beside it. */
  flyTo(o, ms = 5200) {
    const X = this.exit; this.exit = null; this.dipping = null;
    const v = visitOf(o, this.ctx()); if (!v || v.scene === 'lens') return false; const p = this.place(o), d = this.from(p), l = len(d), flat = v.scene === 'galaxy' || v.scene === 'cloud', arrive = (v.arrive + (flat ? 0 : 1)) * v.unit * Math.max(1, Math.min(1.9, innerHeight / innerWidth * 0.8)); if (this.stand) this.lensGoal = 1;
    let n = d.map(x => x / l); const b = o.body ?? (o.kind === 'planet' || o.kind === 'moon' ? v.open.body : null); let to = n;
    if (b?.craft) {      // three-quarters on, sun over the shoulder, and with any planet close by behind it
      const sun = unit(b.p.map(x => -x)); let near = null, most = 0.004, hot = 695700 / len(b.p) > 0.05; for (const h of v.system.bodies) if (!h.craft) { const q = add(h.p, b.p, -1), r = len(q); if (h.km / r > most) { most = h.km / r; near = q.map(x => x / r); } } const [ax, ay, az] = b.axes;
      to = hot ? unit(add(sun.map(x => -x * 0.88), unit(cross(sun, [0, 0, 1])), 0.4)) : b.craft === 'webb' ? unit(add(add(add(ax.map(x => x * 0.9), ay, -0.62), az, 0.1), sun, 0.05)) : unit(near ? add(add(near.map(x => -x * (most > 0.5 ? 0.62 : 1.6)), sun, 0.55), ay, most > 0.03 ? 0.45 : 1.05) : add(add(add(sun.map(x => x * 0.55), ax, 0.55), ay, -0.6), az, 0.35));
    } else if (b && !v.open.hole) { const sun = unit(b.p.map(x => -x)), a = Math.acos(clamp(dot(n, sun), -1, 1)); if (b.comet && v.arrive > 1e3) { const p = add(n, sun, -dot(n, sun)); to = unit(add(unit(len(p) > 0.05 ? p : cross(sun, [0, 0, 1])), sun, 0.35)); } else if (a > 0.95) to = blend(sun, n, 0.85 / a); else if (a < 0.6) { const p = add(n, sun, -dot(n, sun)), q = unit(len(p) > 0.02 ? p : cross(sun, [0, 0, 1])); to = add(sun.map(x => x * Math.cos(0.75)), q, Math.sin(0.75)); } }      // never flat on: a little of the night side gives it its roundness
    if (v.open.axis && v.open.side != null) { const x = v.open.axis, k = dot(n, x), h = v.open.side * (k < 0 ? -1 : 1), p = add(n, x, -k), l_ = len(p); if (l_ > 0.02) to = add(x.map(q => q * h), p, Math.sqrt(1 - h * h) / l_); }      // from the side it is best seen from, wherever one comes from
    else if (v.open.axis && flat) { const s = Math.sign(dot(n, v.open.axis)) || 1, c = dot(n, v.open.axis) * s; if (c < 0.5) to = blend(n, v.open.axis.map(x => x * s), 0.45); }
    const far = Math.max(1, this.pivot ? Math.exp(this.L) : this.reach), was = this.pivot || this.stand ? (() => { const q = this.place(this.pivot ?? this.stand.o), d = this.from(q), w = len(d); return { S: [...q.S], k: [...q.k], w: w / PC_KM, n: d.map(x => x / w) }; })() : { S: this.P.map((x, i) => x + this.look[i] * far / PC_KM), k: [0, 0, 0], w: far / PC_KM, n: this.look.map(x => -x) }; this.left = this.pivot ?? this.stand?.o;
    this.mark = null; this.grip = null; this.stand = null; this.pivot = null; this.path = false; this.first = null; this.nod = 0; this.flight = { o, v, t: 0, s: ms / 1000, l: Math.log(l), to: Math.log(arrive), n, n1: to, look: [...this.look], up: [...this.up] }; this.v = [0, 0, 0]; if (X?.over) { const F = this.flight; F.s = clamp((F.l - F.to) / 8.5 / 0.7, 5, 9); F.run = clamp((X.rate ?? 0) * F.s / (F.l - F.to) * 0.7, 0.01, 1); F.rush = X.rush; return true; }
    // Out, across and in again, whether to the next planet or the next galaxy: every level on the way is shown. Only what one already looks down on, or looks out from, is gone to straight.
    if (ms > 1500 && was) { const D = len(gulf(was, p)) / PC_KM; if (was.w < D * 1.4 && arrive / PC_KM < D * 1.4) this.flight.tour = { ...was, D, from: farOf(this.left), host: this.host }; } return true;
  }
  /** To another universe: out of this one through every level, across the dark between them, and up to that one, in one movement.
   *  through: there is a goal in there, so it does not stop. Resolves on arrival; one drifts on until told what comes next. */
  leave(name, through) {
    const far = Math.max(1, this.pivot ? Math.exp(this.L) : this.reach), o = this.pivot ?? this.stand?.o, many = this.cosmos.many; if (this.stand) this.lensGoal = 1; let from;
    if (o) { const q = this.place(o), d = this.from(q), w = len(d); from = { S: [...q.S], k: [...q.k], w: w / PC_KM, n: d.map(x => x / w) }; } else from = { S: this.P.map((x, i) => x + this.look[i] * far / PC_KM), k: [0, 0, 0], w: far / PC_KM, n: this.look.map(x => -x) };
    const tip = this.host ? this.host.n : AXES.UP, out = unit(add(tip.map(x => x * (Math.sign(dot(tip, from.n)) || 1)), from.n, 0.7));
    Object.assign(this, { mark: null, grip: null, stand: null, pivot: null, flight: null, dipping: null, glide: null, path: false, first: null, nod: 0, v: [0, 0, 0] });
    return new Promise(done => { const X = this.exit = { ...from, name, through, o, out, side: out, look: [...this.look], up: [...this.up], t: 0, s: 6, done, wide: from.w, k_: 1 }; many.lane(name, this.cosmos.slow).then(way => { if (this.exit !== X) return; if (!way) { this.exit = null; done(false); } else X.goal = way; }); });
  }
  depart(X, dt) {
    const PACE = 9.5, age = X.age = (X.age ?? 0) + dt, go = ease(0, 1, age) * (X.rush ?? 1); let w, q = null, t = 0;
    if (!X.way && X.goal) { const G = X.goal; X.k2 = here.b.r / G.r; X.D = len(add(G.C, X.S, -1)); X.line = unit(add(G.C, X.S, -1)); X.way = voyage(X.w, OUTSIDE / X.k2, X.D, 3e11); X.s = Math.max(1.5, X.way.long / PACE); X.side = unit(add(square(X.out, X.line), X.line, -0.25)); }
    if (!X.way) w = X.w = Math.max(X.w, Math.min(5e9, X.w * Math.exp(PACE * go * dt)));      // up already, while the way is still being worked out
    else {
      const e = X.through ? 0 : 0.22; X.t += dt / X.s * go; t = Math.min(1, X.t); q = X.way.at(clamp((t > 1 - e ? 1 - e / 2 - (1 - t) ** 2 / (2 * e || 1) : t) / (1 - e / 2))); w = q.w;
      if (X.t >= 1 && X.through) { X.idle = (X.idle ?? 0) + dt; w *= Math.exp(-(X.rate ?? 0) * (1 - Math.exp(-X.idle * 1.5)) / 1.5); }      // still under way, until the next flight takes over
      else if (X.t < 1 && t > 0.7) X.rate = Math.log(X.was / w) / dt; X.was = q.w;
    }
    const l = Math.log(w), n = !q || q.up ? blend(blend(X.n, X.out, ease(Math.log(30), Math.log(3e4), l)), X.side ?? X.out, ease(Math.log(2e8), Math.log(4e10), l)) : X.side, off = n.map(x => x * w * PC_KM);
    if (X.o && w < 0.01 && !X.over) X.k = [...this.place(X.o).k];
    if (!q) this.put(X, off); else if (q.a < q.b && !X.over) this.put({ S: X.S.map((v, i) => v + X.line[i] * q.a), k: X.k }, off);
    else {
      if (!X.over) { X.over = true; this.world(X.name); this.cosmos.many.arrive(); }      // halfway: from here on everything is measured from the one ahead
      this.put({ S: X.line.map(v => -v * q.b * X.k2), k: [0, 0, 0] }, off.map(v => v * X.k2)); w *= X.k2;
    }
    this.reach = w * PC_KM; this.w = w; this.look = blend(X.look, n.map(x => -x), ease(0, 1.3, age)); this.up = square(this.up, this.look); this.findNear(dt);
    if (X.t >= 1 && X.done) { X.done(true); X.done = null; } if (X.idle > 2.5) this.exit = null;
  }
  tour(F, dt) {
    const T = F.tour, p = this.place(F.o); if (!T.way) { T.way = voyage(T.w, Math.exp(F.to) / PC_KM, T.D); T.near = T.D <= 1.5e5; F.s = T.near ? clamp(2.6 + T.way.long * 0.085, 4.6, 8.5) : clamp(3.5 + T.way.long * 0.075, 6, 11.5); T.line = unit(gulf(T, p)); const flank = o => unit(square(o, T.line)); T.out = flank(unit(add(add(AXES.UP.map(x => x * 0.8), AXES.MID, -0.5), AXES.TURN, 0.25))); const ax = this.host && farOf(F.o) ? this.host.n : F.v.scene === 'galaxy' ? F.v.open.axis : null; T.face = ax ? unit(add(ax.map(x => x * (Math.sign(dot(ax, T.out)) || 1) * 0.8), T.out, 0.6)) : T.out; T.L = Math.log(T.w); if (T.near) { const side = square(T.n, T.line), l = len(side); const seen = l > 0.25 ? unit(side) : flank(ECLIPTIC); T.out = T.face = flank(add(seen, ECLIPTIC, 0.8 * (Math.sign(dot(seen, ECLIPTIC)) || 1))); T.top = Math.log(Math.max(T.w, T.D * 0.6)); } }
    F.t += dt * (F.rush ?? 1); const t = clamp(F.t / F.s), e = 0.09, k = t < e ? t * t / (2 * e * (1 - e)) : t > 1 - e ? 1 - (1 - t) ** 2 / (2 * e * (1 - e)) : (t - e / 2) / (1 - e), q = T.way.at(k), l = Math.log(q.w), lo = Math.log(T.w), hi = Math.log(Math.exp(F.to) / PC_KM);
    // Never edge on, never flat: over the galaxy one leaves, beside the line between the two, then over the one arrived in.
    const n = T.near ? q.up ? blend(T.n, T.out, ease(lo + (T.top - lo) * 0.3, T.top, l)) : blend(F.n1, T.face, ease(hi + (T.top - hi) * 0.3, T.top, l)) : q.up ? blend(T.n, T.out, ease(Math.max(lo, Math.log(30)), Math.max(lo + 1, Math.log(3e4)), l)) : l > Math.log(1.5e5) ? blend(T.out, T.face, 1 - ease(Math.log(1.5e5), Math.log(3e6), l)) : blend(F.n1, T.face, ease(Math.max(hi, Math.log(3)), Math.max(hi + 1, Math.log(1.2e4)), l)); this.w = q.w;
    // Both ends may be moving, so the way between them is measured afresh. Short distances are kept in kilometers, or they would be too coarse.
    if (this.left && T.near && len(add(T.S, p.S, -1)) < 1) T.k = [...this.place(this.left).k]; const way = gulf(T, p), first = q.a < q.b, km = way.map(v => first ? v * q.a / T.D : -v * q.b / T.D), base = first ? T : p, d_ = n.map(x => x * q.w * PC_KM);
    this.put(q.w * PC_KM > 3e15 ? { S: base.S.map((v, i) => v + km[i] / PC_KM), k: base.k } : { S: base.S, k: add(base.k, km) }, d_); if (q.b < 1e-3) this.clear(F.o);
    // The eyes go to where one is headed and stay there, whatever is left behind.
    this.look = blend(F.look, unit(this.from(p).map(x => -x)), ease(0, 0.24, t)); this.up = square(this.up, this.look);
    if (t >= 1) { this.hold(p.S, F.o.body ?? F.o.mate ?? F.v.open.body ?? null); this.flight = null; Object.assign(this, { pivot: F.o, thing: F.v, size: F.v.unit, n, L: F.to, goal: F.to, shift: [0, 0, 0], flat: 0 }); this.onArrive?.(F.o); }
  }
  /** Down on a world, at a spot from which there is something to see. */
  land(o) {
    const v = visitOf(o, this.ctx()), b = v?.open?.body; if (!b || v.scene !== 'world') return false; v.system.update(this.time()); const p = this.place(o); this.hold(p.S, b);
    const sun = unit(b.p.map(x => -x)), sys = v.system, air = (b.sky?.[3] ?? 0) > 0, big = b.parent ?? (b.of && sys.bodies.find(x => x.name === b.of)) ?? sys.bodies.filter(x => x.parent === b || x.of === b.name).sort((x, y) => y.km / len(add(y.p, b.p, -1)) - x.km / len(add(x.p, b.p, -1)))[0], up = !b.rings && big && unit(add(big.p, b.p, -1)); let best = null, most = -9;
    for (let i = 0; i < 700; i++) { const z = 1 - 2 * (i + 0.5) / 700, a = i * 2.399963, r = Math.sqrt(1 - z * z), n = [r * Math.cos(a), r * Math.sin(a), z], s = dot(n, sun), h = up ? dot(n, up) : 0; const w = -Math.abs(s - (air ? -0.17 : -0.06)) * 2.2 - (up ? Math.abs(h - 0.42) * 1.6 : 0) - (b.rings ? Math.abs(dot(n, b.pole) * (Math.sign(dot(sun, b.pole)) || 1) - 0.4) * 3 : 0); if (w > most) { most = w; best = n; } }
    const alt = Math.max(v.near, b.kind === 'air' && b.map !== 'earth' ? 0.012 : 0), see = b.rings ? b.pole.map(x => -x * (Math.sign(dot(best, b.pole)) || 1)) : up || sun, flat = square(see, best), east = cross(flat, best);
    Object.assign(this, { mark: null, grip: null, pivot: null, flight: null, first: null, path: false, body: b, size: b.km, e: best.map(x => x * (1 + alt) * b.km), under: null, thing: v, lens: 0.62, lensGoal: 0.62, v: [0, 0, 0], stand: { o, az: 0, up: 0.36, north: flat, alt } }); this.aim(); return true;
  }
  /** Night ground is not black: starlight, and the glow of a great neighbor, fall on it. */
  starlit(f) { const b = (this.stand || f.visit.scene === 'world' && !f.visit.open.body?.deep) && f.visit.open.body; if (!b) return 0; let k = 0.02; for (const o of f.visit.system?.bodies ?? []) if (o !== b) k += Math.min(0.12, 2.5 * (o.km / len(add(o.p, b.p, -1))) ** 2); return this.stand ? k : k * (0.35 + 0.65 * this.lowness()); }
  aim() { const s = this.stand, n = unit(this.e), f = square(s.north, n), side = cross(f, n), flat = add(f.map(x => x * Math.cos(s.az)), side, Math.sin(s.az)); this.look = unit(add(flat.map(x => x * Math.cos(s.up)), n, Math.sin(s.up))); this.up = square(n, this.look); }

  /* ---------- time passing ---------- */
  step(dt, held) {
    this.slide(dt); this.walk(dt); this.focus?.visit.system?.update(this.time()); this.thing?.system?.update?.(this.time()); this.ride();
    this.lens += ((this.lensGoal ?? 1) - this.lens) * (1 - Math.exp(-dt * 8)); const F = this.flight;
    if (this.exit) { this.depart(this.exit, dt); return; }
    if (F?.tour) this.tour(F, dt);
    else if (F) {
      F.t += dt * (F.rush ?? 1); const t = clamp(F.t / F.s), k = F.run ? onward(t, F.run) : t * t * t * (t * (6 * t - 15) + 10), p = this.place(F.o), n = blend(F.n, F.n1, ease(0.45, 1, k)), l = Math.exp(F.l + (F.to - F.l) * k); this.put(p, n.map(x => x * l)); this.clear(F.o);
      const now = unit(this.from(p).map(x => -x)), a = ease(0, F.run ? 0.12 : 0.35, t); this.look = blend(F.look, now, a); this.up = square(F.up, this.look);
      if (t >= 1) { this.flight = null; this.hold(p.S, F.o.body ?? F.o.mate ?? F.v.open.body ?? null); Object.assign(this, { pivot: F.o, thing: F.v, size: F.v.unit, n, L: Math.log(l), goal: Math.log(l), shift: [0, 0, 0], flat: 0 }); this.onArrive?.(F.o); }
    } else if (this.dipping) { if (this.keys.size || len(this.push)) this.dipping = null; else this.dive_(dt); }
    else if (this.stand) this.aim();
    else if (this.pivot) this.circle(dt, held); else { if (this.mark && (this.keys.size && [...this.keys].some(k => 'wasdrf'.includes(k)) || len(this.push))) this.mark = null, this.grip = null; if (this.mark) this.close_(dt); else this.steer(dt); }
    if (this.pivot && Math.exp(this.L) > 1.15 * RIM * PC_KM) { const goal = this.goal; this.free(); this.reach = len(this.P) * PC_KM; this.v = [0, 0, 0]; this.back(); this.mark.goal = Math.max(goal, this.mark.L); }
    if (!this.pivot && !this.flight && !this.stand) this.cross();
    this.findNear(dt);
  }
  /** Outside, one belongs to whichever universe is nearest for its size. */
  cross() {
    const P = this.P, out = len(P); if (out < 1.25 * RIM || !this.cosmos.many?.list) return; let best = null, least = out / RIM * 0.8; const M = this.cosmos.many;
    for (const o of M.list) { if (!o.d[0] && !o.d[1] && !o.d[2]) continue; const l = len(add(P, M.place(o), -1)) / M.size(o); if (l < least) { least = l; best = o; } } if (best) this.change(best);
  }
  /** Take another universe as the one to measure from. The view stays as it is: only the yardstick changes. */
  change(o) {
    const M = this.cosmos.many, C = M.place(o), k = here.b.r / o.r, move = p => p.map((v, i) => (v - C[i]) * k), name = M.name(o); this.S = move(this.P); this.body = null; this.e = [0, 0, 0]; this.under = null; this.reach *= k; this.room = (this.room ?? 1) * k; if (this.mark && !this.mark.o) { const m = this.mark; m.S = move(m.S); m.L += Math.log(k); m.goal += Math.log(k); } else this.mark = null;
    this.world(name);
  }
  world(name) { enter(name); this.cosmos.reset(); this.host = null; this.focus = null; this.wanted = null; this.turnNo = (this.turnNo ?? 0) + 1; this.gapPc = 1e9; this.onWorld?.(); }
  put({ S, k }, d) { const l = len(d); if (l > 3e15) { this.S = S.map((v, i) => v + d[i] / PC_KM); this.body = null; this.e = [0, 0, 0]; } else { this.S = [...S]; this.body = null; this.e = add(k, d); } this.under = null; }
  circle(dt, held) {
    if (!held) { const d = Math.exp(-dt * 4); this.spinning = this.spinning.map(v => v * d); this.turn(...this.spinning); }
    this.L += (this.goal - this.L) * (1 - Math.exp(-dt * 4.5)); const l = Math.exp(this.L), alt = l / this.size - 1, pc = l / PC_KM;
    // Left alone, the way out swings over the lit side of the world, and later over the face of the galaxy.
    if (this.path) {
      const b = this.body; if (b) { const sun = unit(b.p.map(x => -x)), k = ease(0.3, 4, alt) * (1 - ease(1e4, 1e6, alt)); if (k > 0) { const a = Math.acos(clamp(dot(this.n, sun), -1, 1)); if (a > 1.05) this.swing(blend(this.n, sun, (1 - 1.05 / a) * (1 - Math.exp(-dt * 2.2 * k)))); } }
      const over = unit(add(add(AXES.UP.map(x => x * 0.72), AXES.MID, -0.62), AXES.TURN, 0.25)), k = ease(1, 3000, pc) * (1 - ease(4e5, 3e6, pc)); if (k > 0) this.swing(blend(this.n, over, 1 - Math.exp(-dt * 2.4 * k)));
    }
    // From outside the galaxy its middle is what one circles.
    const home = this.thing?.scene === 'galaxy' ? 0 : ease(1500, 16000, pc) * (here.ours && len(this.place(this.pivot).S) < 2e4 ? 1 : 0), p = this.place(this.pivot), C = [0, 1, 2].map(i => (MILKY.at[i] - p.S[i]) * home), d = this.n.map((x, i) => x * l + C[i] * PC_KM);
    if (pc > 1e-3) this.put(p, d); else { const b = this.pivot.body ?? this.pivot.mate ?? this.thing.open.body ?? null; if (this.body !== b || len(add(this.S, p.S, -1)) > 1e-12) { this.S = [...p.S]; this.body = b; this.under = null; } this.e = d; }
    const f = this.first, down = this.n.map(x => -x), k = f ? ease(Math.log(f.at ? 0.0001 : 0.0012), Math.log(0.9), Math.log(Math.max(1e-5, alt))) : 1; if (f && !f.at) { this.look = blend(f.look, down, k); this.up = square(f.up, this.look); if (k >= 1) this.first = null; }
    else { const low = this.lowness(); if (low === 0) this.nod = 0; const edge = this.edge(alt) + (this.nod ?? 0) * low, c = dot(this.look, down), s = Math.sqrt(Math.max(0, 1 - c * c)), up = square(add(this.up.map(x => x * c), this.look, s), down); const to = add(down.map(x => x * Math.cos(edge)), up, Math.sin(edge)), a = f ? 1 - Math.exp(-dt * 2.5) : 1; this.look = blend(this.look, unit(to), a); this.up = square(add(up.map(x => x * Math.cos(edge)), this.n, Math.sin(edge)), this.look); if (f && (f.t = (f.t ?? 0) + dt) > 2.5) this.first = null; }
  }
  /** To where something grows, in daylight: over the land if one is high up, over the hills if one is already down. Each time to another place. */
  toWoods(o) {
    const f = this.focus, b = f?.visit.open.body; if (this.pivot !== o || this.flight || this.exit || !b) return false; const W = f.scene?.all?.relief?.woods(b); if (!W?.length) return false;
    const F = b.frame, sun = unit(b.p.map(x => -x)); let best = null, most = -9; for (const [q, much] of W) { const n = [0, 1, 2].map(m => F[m] * q[0] + F[m + 3] * q[1] + F[m + 6] * q[2]), day = dot(n, sun), here_ = dot(n, this.n), w = much * 1.5 + ease(0.05, 0.45, day) * 2 + 0.5 * here_ - (here_ > 0.996 ? 2 : 0) + 0.7 * Math.random(); if (w > most) { most = w; best = n; } }
    const far = Math.acos(clamp(dot(this.n, best), -1, 1)); Object.assign(this, { path: false, first: null, glide: null, dipping: null, mark: null, grip: null, spinning: [0, 0] });
    this.trek = { t: 0, s: 4.5 + far * 1.2, n0: [...this.n], n1: best, b, g0: Math.log(Math.exp(this.L) / this.size - 1), g1: Math.log(0.055 / b.km), top: Math.log(Math.max(0.02, far * 0.35)), nod: this.nod ?? 0 }; return true;
  }
  walk(dt) {
    const T = this.trek; if (!T) return; if (!this.pivot || this.flight || this.stand || this.keys.size) { this.trek = null; return; } T.t += dt / T.s; const t = clamp(T.t), k = t * t * t * (t * (6 * t - 15) + 10), over = Math.max(0, T.top - Math.max(T.g0, T.g1)) * (4 * k * (1 - k)) ** 1.5, a = ease(0, T.g0 < T.top ? 0.8 : 0.6, t);
    this.goal = this.L = Math.log((1 + Math.exp(T.g0 + (T.g1 - T.g0) * k + over)) * this.size); const gap = Math.acos(clamp(dot(T.n0, T.n1), -1, 1)), s = Math.sin(gap); this.swing(s < 1e-6 ? T.n1 : unit(add(T.n0.map(x => x * Math.sin((1 - a) * gap) / s), T.n1, Math.sin(a * gap) / s)));
    this.nod = T.nod + (Math.PI / 2 - 0.2 - this.edge() - T.nod) * ease(0.55, 1, t); if (t >= 1) this.trek = null;
  }
  swing(n) { const ax = cross(this.n, n), s = len(ax); if (s < 1e-9) return; const k = ax.map(x => x / s), a = Math.asin(Math.min(1, s)); this.n = unit(n); this.look = unit(spin(this.look, k, a)); this.up = square(spin(this.up, k, a), this.look); }
  steer(dt) {
    const K = this.keys, on = (a, b) => (K.has(a) ? 1 : 0) - (K.has(b) ? 1 : 0), want = [on('d', 'a') + this.push[0], on('r', 'f') + this.push[1], on('w', 's') + this.push[2]], roll = on('e', 'q'); if (roll) this.up = square(spin(this.up, this.look, roll * dt * 0.9), this.look);
    const fast = K.has('shift') ? 3 : 1, r = this.right, dir = [0, 1, 2].map(i => r[i] * want[0] + this.up[i] * want[1] + this.look[i] * want[2]), room = this.room ?? 1e13;
    // Among the threads a galaxy is a speck in passing, not something to slow down for.
    const most = 2e9 + 3e10 * ease(0.95 * RIM, 2 * RIM, len(this.P)), vast = this.reach > 3e6 * PC_KM, calm = Math.min(most * PC_KM, clamp(this.reach, vast ? 0 : Math.min(room, 3e6 * PC_KM), room * (vast ? 600 : 4))); if (len(want)) this.reach = clamp(Math.exp(Math.log(this.reach) + (Math.log(calm) - Math.log(this.reach)) * (1 - Math.exp(-dt * (calm > this.reach ? 2.5 : 0.8)))), 1e-3, FAR * PC_KM);
    const far = Math.max(Math.min(room, 3e6 * PC_KM), Math.min(this.reach, most * PC_KM)); this.speed = len(this.v) * far;
    // Speed is counted in distances to the nearest thing, so it eases off by itself on the way in.
    const k = 1 - Math.exp(-dt * 3.2); this.v = this.v.map((v, i) => v + (dir[i] * 1.15 * fast - v) * k); if (len(this.v) < 1e-6) { this.v = [0, 0, 0]; return; }
    this.shove(this.v.map(v => v * far * Math.min(dt, 0.1)));
  }
  shove(step) { if (len(step) > 1e12) { this.S = this.P.map((v, i) => v + step[i] / PC_KM); this.body = null; this.under = null; this.e = [0, 0, 0]; } else this.e = add(this.e, step); this.clear(); }
  /** Nothing solid is flown through. */
  clear(but) { const f = this.focus; if (!f || f.flat) return; const sys = f.visit.system, S = f.S; if (len(add(this.S, S, -1)) > 0.01) return; const test = (p, km, low) => { const d = this.from({ S, k: p }), l = len(d), R = km * (1 + low); if (l < R && l > 0) this.e = add(this.e, d, R / l - 1); }; for (const b of sys?.bodies ?? []) if (b !== but?.body) test(b.p, b.km, b.kind === 'air' && b.map !== 'earth' ? 0.02 : b.lump ? 0.0006 : 0.0019 / b.km); if (f.visit.scene === 'star' || sys?.star.facts) test([0, 0, 0], sys?.star.km ?? f.visit.unit, 0.03); }
  /** Low over a world the camera goes round with its ground. */
  ride() {
    const b = this.body, F = b?.frame, was = this.under; this.under = F ? { b, F } : null; if (!F || was?.b !== b || was.F === F) return; // A ring does not turn with its planet, so near one the camera is not swung along.
    const k = (this.stand ? 1 : ease(1.6, 0.25, len(this.e) / b.km - 1)) * (b.rings && !this.stand ? ease(0.04, 0.4, Rubble.over(b, this.e).gap / b.km) : 1); if (k <= 0) return;
    const go = p => { const q = [0, 3, 6].map(i => dot(was.F.slice(i, i + 3), p)), v = [0, 1, 2].map(i => F[i] * q[0] + F[i + 3] * q[1] + F[i + 6] * q[2]); return v.map((x, i) => p[i] + (x - p[i]) * k); }; this.carried = go;
    const l = len(this.e); this.e = unit(go(this.e)).map(x => x * l); this.look = unit(go(this.look)); this.up = square(go(this.up), this.look); if (this.n) this.n = unit(go(this.n)); if (this.stand) this.stand.north = go(this.stand.north); if (this.first) { this.first.look = unit(go(this.first.look)); this.first.up = square(go(this.first.up), this.first.look); }
  }

  /* ---------- what is near ---------- */
  findNear(dt) {
    this.wait = (this.wait ?? 0) - dt; const P = this.P, f = this.focus, goal = farOf(this.flight?.tour && !this.flight.tour.passed ? this.left : this.flight?.o ?? this.pivot ?? this.stand?.o); if (this.flight?.tour?.way && !this.flight.tour.passed && len(add(P, this.flight.tour.S, -1)) > this.flight.tour.D * 0.35) { this.flight.tour.passed = true; if (!farOf(this.flight.o)) this.host = null; this.wait = 0; } if (goal && this.host?.post !== goal.post) this.settleHost(goal.host, goal.post);
    if (this.wait <= 0) {
      this.wait = 0.25; const out = here.ours ? len(add(P, MILKY.at, -1)) : 1e30, C = this.cosmos; if (this.host) { const l = len(add(P, this.host.G, -1)); if (l > this.host.r * 5 && !farOf(this.flight?.o)) this.host = null; else if (l < this.host.r * 1.2 && !this.pivot && !this.mark && !this.flight && !this.stand && len(add(P, this.host.A, -1)) > 4000) this.anchor(P); } const deep = this.within(P); let near = 1e30, who = null;
      const take = (d, o, make) => { if (d < near) { near = d; who = { o, make }; } };
      if (out < MILKY.r * 2.5) { const A = C.starAt; let best = -1, least = 1e30; for (let i = 0; i < A.length; i += 3) { const x = A[i] - P[0], y = A[i + 1] - P[1], z = A[i + 2] - P[2], d = x * x + y * y + z * z; if (d < least) { least = d; best = i / 3; } } take(Math.sqrt(least), C.starOf[best]); for (const r of C.grownRows ?? []) { const d = Math.hypot(r[0] - P[0], r[1] - P[1], r[2] - P[2]); if (d < near) take(d, null, () => r.o ??= local(r)); } }
      else if (deep > 0.3) { const p = this.inner(P); for (const r of C.grownRows ?? []) { const d = Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]); if (d < near) take(d, null, () => this.settler(r)); } }
      this.starGap = near; let big = null, share = 0;      // what looms largest, for its size
      this.adrift = out < MILKY.r * 1.5 ? nebulae(P) : deep > 0.3 ? nebulae(this.inner(P)).map(o => this.moved(o)) : [];
      for (const list of here.ours ? [this.cat.dsos, this.cat.wonders ?? [], this.homes ?? [], this.adrift] : [this.adrift]) for (const o of list) { if (!o.deep?.pc || o.type === 'lens' || o.quiet) continue; const d = Math.hypot(o.v[0] * o.deep.pc - P[0], o.v[1] * o.deep.pc - P[1], o.v[2] * o.deep.pc - P[2]), r = o.deep.r ?? (o.type === 'ns' ? 1e-9 : (o.deep.mass ?? 1e8) * 5e-12); if (r / d > share) { share = r / d; big = { o, d, r }; } }
      let g = null; if (out > MILKY.r * 1.5 && !(this.pivot && Math.exp(this.L) > 3e8 * PC_KM)) { g = C.nearestGalaxy(P.map(v => v / 1e6)); if (g) { const o = g.tile ? C.islandAt(g.tile, g.id) : C.realObject(g.real), d = g.d * 1e6; if (o.deep.r / d > share) { share = o.deep.r / d; big = { o, d, r: o.deep.r }; } near = Math.min(near, d); } near = Math.min(near, Math.max(out - MILKY.r * 0.6, 200)); if (!g) near = Math.min(near, Math.max(1e8, Math.abs(len(P) - RIM))); }
      if (big && !this.host && share > 0.3 && /^(s|e|i|sd|s0|g)$/.test(big.o.type)) this.settleHost(big.o);
      let o = share > 0.004 && big ? big.o : null; if (who && near < 0.03 && (!(share > 0.2) || this.host) || !o && who && near < 0.06) o = who.o ?? who.make(); if (big && share > 0.004) near = Math.min(near, Math.max(big.d - big.r * 0.4, big.r * (deep > 0.3 ? 0.002 : 0.05))); this.gapPc = near;
      // A thing being circled or headed for is always worth drawing.
      const aim = this.pivot ?? this.stand?.o ?? this.flight?.o ?? this.mark?.o; if (aim) { const d = len(this.from(this.place(aim))), v = this.flight?.v ?? this.mark?.v ?? this.thing; if (d < (v.scene === 'galaxy' || v.scene === 'cloud' ? 250 : v.system ? 3e14 / v.unit : 3e6) * v.unit) o = this.flight && f && len(this.from({ S: f.S, k: [0, 0, 0] })) < 3e13 && len(add(f.S, this.place(aim).S, -1)) > 0.01 ? f.o : aim; }
      // Steering freely among worlds, one is still among them until all their orbits lie well behind. Around a black hole nothing else would say so.
      else if (f?.visit.system && !f.flat) { const wide = f.visit.system.bodies.reduce((m, b) => Math.max(m, len(b.p)), f.visit.unit * 40); if (len(this.from({ S: f.S, k: [0, 0, 0] })) < wide * 4) o = f.o; }
      // Of a system, the world one is nearest to.
      if (o && !this.stand) { const v = visitOf(o, this.ctx()), sys = v?.system; if (sys && (v.scene === 'star' || v.scene === 'world' || v.scene === 'hole' && !aim)) { const S = this.place(o).S; let b0 = null, most = 1 / 70; for (const b of sys.bodies) { const k = b.km / len(this.from({ S, k: b.p })); if (k > most) { most = k; b0 = b; } } const star = sys.owner ?? (o.kind === 'planet' || o.kind === 'moon' || o.kind === 'sun' ? this.cat.bodies[0] : o.star ?? o); const w = b0 && (worldOf(sys, b0, star) ?? this.cat.bodies.find(x => x.name === b0.name)); if (w) o = w; else if (!this.pivot && !this.flight && !this.mark?.o) o = star; } }
      if (o !== this.wanted) { this.wanted = o; this.fetch(o); }
    }
    // How much room there is, for the speed.
    let room = this.gapPc * PC_KM; if (f && !f.flat) { const s = f.visit.system, S = f.S, d = len(this.from({ S, k: [0, 0, 0] })), R = f.visit.scene === 'world' ? s.star.km : f.visit.unit; room = Math.min(room, Math.max(d - R, R * 0.01)); for (const b of s?.bodies ?? []) { const l = len(this.from({ S, k: b.p })) - b.km; if (b.rings && l < b.km * 30) room = Math.min(room, Math.max(0.018, Rubble.over(b, this.from({ S, k: b.p })).gap)); if (l < room) room = Math.max(l, b.lump || b.kind === 'air' && b.map !== 'earth' ? b.km * 0.0006 : 0.002); } } this.room = Math.max(0.018, room);
    if (f && !this.pivot && !this.flight && !this.stand && !this.mark && !this.exit) { const b = f.visit.open.body ?? null, d = b && len(this.from({ S: f.S, k: b.p })); const B = b && d < b.km * 60 ? b : null; if ((this.body !== B) && len(this.from({ S: f.S, k: [0, 0, 0] })) < 3e15) this.hold(f.S, B); }
  }
  async settle() { this.wait = 0; this.wanted = null; this.findNear(0); await this.loading; }
  /** Open the scene for whatever is near. */
  fetch(o) {
    const turn = this.turnNo = (this.turnNo ?? 0) + 1; if (!o) { if (this.focus) this.focus.leaving = true; return; }
    return this.loading = (async () => { try {
      const v = visitOf(o, this.ctx()); if (!v || v.scene === 'lens') return; const scene = await this.dive.scene(v.scene); v.system?.update(this.time()); const p = this.place(o), l = len(p.S), n = unit(this.from(p)); if (turn !== this.turnNo || !this.on && !this.pivot) return;
      await scene.open({ ...v.open, at: l > 0 ? p.S : [1e-6, 0, 0], facing: n }); if (turn !== this.turnNo) return; const old = this.focus, near = old && old.visit.system && old.visit.system === v.system;
      this.focus = { o, visit: v, scene, S: p.S, flat: v.scene === 'galaxy' || v.scene === 'cloud', show: near ? old.show : 0 };
    } catch (err) { console.warn('near', err); } })();
  }

  /* ---------- the picture ---------- */
  render(dt, { canvas, back, twinkle, spike }) {
    const e = this.dive.engine, W = innerWidth, H = innerHeight, f = this.focus, focal = Math.min(W, H) / 2 / TAN * this.lens, look = this.look, up = this.up, right = this.right, P = this.P;
    let gone = null, night = 1, zen, air = 0; const cam = { P, look, up, right, focal, tan: [W / 2 / focal, H / 2 / focal], scale: this.stand ? 0 : (this.pivot ? Math.exp(this.L) : this.flight?.tour ? this.w * PC_KM : this.flight ? 2 * Math.min(len(this.from(this.place(this.flight.o))), Math.exp(this.flight.l) - Math.min(Math.exp(this.flight.l), len(this.from(this.place(this.flight.o)))) + 1) : this.reach) / PC_KM, limit: 6.9 + 2.6 * ease(400, 2500, !here.ours || len(add(P, MILKY.at, -1)) > MILKY.r * 2 ? 0 : len(P)) + 2.2 * Math.log10(Math.max(1, this.lens)) + (here.ours && this.pivot && !this.stand ? 1.7 * ease(0.5, 12, Math.exp(this.L) / PC_KM) * (1 - ease(400, 2500, len(P))) : 0), spike, twinkle: 0 };
    // Where the camera was a moment ago, for everything that smears. The shutter stays open a fiftieth of a second, whatever the machine manages.
    const was = this.last, open_ = this.blur && was && was.name === here.name && dt < 0.12 ? Math.min(1.5, 0.02 / dt) * (this.cosmos.slow ? 0.6 : 1) * (this.flight?.tour ? 0.45 : 1) : 0; if (open_) cam.was = { k: open_, right: was.right, up: was.up, look: was.look, move: P.map((v, i) => v - was.P[i]) }; this.last = { P, right, up, look, name: here.name }; cam.time = this.time();
    const inside = this.within(P); if (inside > 0) { const t = v => this.turnIn(v); cam.host = { P: this.inner(P), right: t(right), up: t(up), look: t(look), show: inside }; if (cam.was) { const w = cam.was, o = t([0, 0, 0]); cam.host.was = { k: w.k, right: t(w.right), up: t(w.up), look: t(w.look), move: t(w.move).map((v, i) => v - o[i]) }; } }
    let c = null; if (f) {
      const v = f.visit, body = v.open.body, d = this.from({ S: f.S, k: body?.p ?? [0, 0, 0] }), l = len(d), alt = f.flat ? l / v.unit : l / v.unit - 1, sys = v.system, home = len(this.from({ S: f.S, k: [0, 0, 0] }));
      const px = v.unit / l * focal, want = f.leaving ? 0 : f.flat ? ease(1.5, 7, px) * (this.host?.o === f.o ? 1 - inside : 1) : v.scene === 'star' || v.scene === 'world' ? ease(2.2e15, 2e14, home) : ease(0.0008, 0.02, px); f.show += (want - f.show) * (1 - Math.exp(-dt * 5)); if (f.leaving && f.show < 0.01) this.focus = null;
      c = { n: d.map(x => x / l), look, up, right, alt: Math.max(alt, 1e-8), far: l / PC_KM, left: 0, stretch: 1, seen: 1, paths: !this.stand && this.paths, sats: this.sats, starlit: this.starlit(f), flat: f.flat, thing: f, blur: open_ }; const show = f.show; if (show > 0.02) gone = { star: v.scene === 'star' || v.scene === 'world' ? { at: (f.o.far ?? f.o.star?.far ?? f.o.owner?.far ?? f.visit.system?.owner?.far)?.row ?? f.S, fade: 1 - ease(0.1, 0.8, show) } : null, galaxy: v.scene === 'galaxy' ? { ...this.whichGalaxy(f.o), fade: 1 - show } : null };
      if (gone && !gone.star) delete gone.star; if (gone && gone.galaxy?.real === undefined && !gone.galaxy?.tile) delete gone.galaxy;
      if (body && sys) { const sky = body.sky?.[3] ? body.sky : body.map === 'earth' ? [0, 0, 0, 0.012] : null, deep = sky ? ease(sky[3] * 7, sky[3], alt) : 0; if (deep > 0) { const s = dot(c.n, unit(body.p.map(x => -x))); night = 1 - deep * (1 - ease(-0.02, -0.24, s)); air = deep * Math.min(1, sky[3] / 0.012); zen = c.n; cam.twinkle = twinkle * deep; } else if (alt < 0.05) { zen = c.n; } }
    }
    { const o = this.flight?.o ?? this.mark?.o ?? this.pivot ?? f?.o, dull = o && (o.kind === 'moon' || o.body?.of || o.type === 'bh'); if (dull) cam.hush = [...this.place(o).S, 0.02]; }
    Object.assign(cam, { gone, night, zen, air }); this.cam = cam; const bends = f && (/^(hole|neutron|merge)$/.test(f.visit.scene) || f.visit.open.hole); if (bends) this.lookRound(cam, back); this.cosmos.render(cam); this.night = night;
    this.marks = []; if (c && f.show > 0.005) {
      if (bends) { e.backdrop(back); const R = this.round; if (R?.n === 6) { R.seen = Math.min(1, (R.seen ?? 0) + dt * 3); e.whole = R.seen; e.dusk = night; } }
      e.lens = this.lens; e.focal = Math.min(e.W, e.H) / 2 / TAN * this.lens; e.tan = [e.W / 2 / e.focal, e.H / 2 / e.focal];
      // Where the camera was a moment ago went round with the ground too: only its own motion may blur the picture.
      if (this.carried) { e.carry(this.carried); this.carried = null; } const seen = e.render(f.scene, c, dt) ?? {}; this.marks = f.show > 0.4 ? seen.marks ?? [] : []; canvas.hidden = false; canvas.style.opacity = f.show; back.style.opacity = (1 - f.show + f.show * (seen.dim ?? 1)).toFixed(3);
    } else { canvas.hidden = true; back.style.opacity = ''; }
  }
  /** Light bent by a black hole may come from behind one's back. So the sky is pictured all round, one side a frame, and again whenever the camera has gone far enough for its stars to shift. */
  lookRound(cam, back) {
    const f = this.focus, { P } = cam, near = len(add(P, f.S, -1)); if (near > 0.004) return; const full = `${here.name}|${!!this.cosmos.full}|${this.host?.o.id ?? ''}|${back.width}x${back.height}`; let R = this.round;
    if (!R || R.f !== f.o || R.full !== full || len(add(P, R.at, -1)) > 0.004) R = this.round = { f: f.o, full, at: P, n: 0 }; if (R.n === 6) return;
    const [look, up, right] = [[[1, 0, 0], [0, -1, 0], [0, 0, -1]], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [1, 0, 0]], [[0, 0, -1], [0, -1, 0], [-1, 0, 0]]][R.n], m = Math.min(innerWidth, innerHeight), t = v => this.turnIn(v);
    this.cosmos.render({ ...cam, look, up, right, was: undefined, tan: [innerWidth / m, innerHeight / m], focal: m / 2 / TAN, fine: TAN, limit: cam.limit - 2.2 * Math.log10(Math.max(1, this.lens)), spike: 0, twinkle: 0, night: 1, air: 0, zen: undefined, host: cam.host && { P: cam.host.P, show: cam.host.show, look: t(look), up: t(up), right: t(right) } });
    this.dive.engine.side(back, R.n++);
  }
  whichGalaxy(o) { if (o.web) return o.web; if (o.real !== undefined) return { real: o.real }; const i = (this.cosmos.realOf ?? []).findIndex(r => r.o === o); return i >= 0 ? { real: i } : {}; }
  /** Where a direction or place falls on the screen, or null. */
  spot(p) { return this.seen(add(p, this.cam.P, -1)); }
  /** The same for a thing's own place, { S, k }. Measured from the camera itself, so it holds still however far from the Sun both are. */
  spotOf(at) { const s = this.seen(this.from(at).map(v => -v)); if (s) s[2] /= PC_KM; return s; }
  seen(d) { const z = dot(d, this.look); if (z <= 0) return null; const f = this.cam.focal; return [innerWidth / 2 + dot(d, this.right) / z * f, innerHeight / 2 - dot(d, this.up) / z * f, len(d)]; }
  /** What was clicked, among everything drawn as a dot. */
  /** The world whose disc is right there on the screen: nothing behind it can be picked through it. */
  disc(x, y) {
    const f = this.focus, sys = f && !f.flat && f.show > 0.5 && !this.stand && f.visit.system; if (!sys) return null; const c = this.cam.focal, ray = unit(add(add(this.look, this.right, (x - innerWidth / 2) / c), this.up, (innerHeight / 2 - y) / c)); let b0 = null, least = Infinity;
    for (const b of sys.bodies) { if (b.hidden || b.craft) continue; const e = this.from({ S: f.S, k: b.p }), s = -dot(e, ray), l = len(e); if (s <= 0 || s > least || b.km / l * c < 8 || l * l - s * s > b.km * b.km) continue; least = s; b0 = b; }
    if (!b0) return null; const own = sys.owner ?? this.cat.bodies[0]; return worldOf(sys, b0, own) ?? this.cat.bodies.find(q => q.name === b0.name) ?? null;
  }
  pick(x, y, reach = 18) {
    const solid = this.disc(x, y); if (solid) return solid;
    const C = this.cosmos, P = this.cam.P; let best = null, score = 1e9; const weigh = (p, m, make) => { const s = this.spot(p); if (!s) return; const d = Math.hypot(s[0] - x, s[1] - y); if (d > reach) return; const w = d + m(s[2]) * 1.5; if (w < score) { score = w; best = make; } };
    if (here.ours && len(add(P, MILKY.at, -1)) < 6e4 && this.night > 0.3) { const A = C.starAt, M = C.starAbs; for (let i = 0; i < M.length; i++) { const x0 = A[i * 3] - P[0], y0 = A[i * 3 + 1] - P[1], z0 = A[i * 3 + 2] - P[2], m = M[i] + 5 * Math.log10(Math.hypot(x0, y0, z0) / 10); if (m < this.cam.limit + 0.6) weigh([A[i * 3], A[i * 3 + 1], A[i * 3 + 2]], () => m, () => C.starOf[i]); } for (const r of C.grownRows ?? []) { const m = r[3] + 5 * Math.log10(Math.hypot(r[0] - P[0], r[1] - P[1], r[2] - P[2]) / 10); if (m < this.cam.limit + 0.6) weigh([r[0], r[1], r[2]], () => m, () => r.o ??= local(r)); } if (best || len(add(P, MILKY.at, -1)) < 2e4) return best?.() ?? null; }
    if (this.cam.host && this.night > 0.3) { const p = this.cam.host.P; for (const r of C.grownRows ?? []) { const m = r[3] + 5 * Math.log10(Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]) / 10); if (m < this.cam.limit + 1.5) weigh(this.outer(r), () => m, () => this.settler(r)); } if (best || this.cam.host.show > 0.5) return best?.() ?? null; }
    if (!best && C.full) { const A = here.ours ? C.realAt : [], R = here.ours ? C.realOf : [], n = Math.min(R.length, Math.ceil(R.length * (C.keep ?? 1))); for (let i = 0; i < n; i++) weigh([A[i * 3] * 1e6, A[i * 3 + 1] * 1e6, A[i * 3 + 2] * 1e6], d => Math.log10(d / 1e6 / (C.depth?.[0] ?? 20) + 1) * 8, () => C.realObject(i));
      const D = C.depth; if (!best && D && (!here.ours || Math.max(len(P), this.cam.scale) > 3e7) && len(P) < 1.1 * RIM) { const f = this.cam.focal, e = unit(add(add(this.look, this.right, (x - innerWidth / 2) / f), this.up, (innerHeight / 2 - y) / f)); let g = null, w = 1e9; for (const t of [-0.6, 0, 0.6]) { const Q = add(P.map(v => v / 1e6), e, D[0] + t * D[1]), q = C.nearestGalaxy(Q); if (q && q.d < w) { w = q.d; g = q; } } if (g) best = () => g.tile ? C.islandAt(g.tile, g.id) : C.realObject(g.real); } }
    return best?.() ?? null;
  }
}
