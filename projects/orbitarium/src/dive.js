// The far half of the zoom: a real journey from Earth to the thing itself, with one number (u) for
// how much of it is done. Only the thing is drawn here; the live sky stays behind it untouched.
import { Engine, cross, unit } from './engine.js?v=8dbc65ad37';
import { PC_KM } from './physics.js?v=6eb61a9070';

const SCENES = { star: () => import('./star.js?v=933d9cb5b9'), hole: () => import('./hole.js?v=2ae4bac965'), galaxy: () => import('./galaxy.js?v=20a4162c5f'), cloud: () => import('./cloud.js?v=7f94d7301a'), lens: () => import('./lens.js?v=c350bdc27d'), world: () => import('./worlds.js?v=7622233273'), smash: () => import('./smash.js?v=9d656f56d5'), merge: () => import('./merge.js?v=cd6b1b868c'), neutron: () => import('./neutron.js?v=8f199d9616') };
const NAMES = { star: 'Star', hole: 'Hole', galaxy: 'Galaxy', cloud: 'Cloud', lens: 'Lens', world: 'World', neutron: 'Neutron', smash: 'Smash', merge: 'Merge' };
const FOLDS = 15, QUICK = 0.2, OPEN = 0.35;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Turn a view (look, up) part of the way to another, the short way round. */
function blend(a, b, t) {
  const c = clamp(dot(a, b), -1, 1), w = Math.acos(c); if (w < 1e-6) return b;
  if (w > 3.1) return unit(a.map((v, i) => v * (1 - t) + b[i] * t + 1e-3 * (i + 1)));
  const s = Math.sin(w), p = Math.sin((1 - t) * w) / s, q = Math.sin(t * w) / s; return unit(a.map((v, i) => v * p + b[i] * q));
}
const square = (up, n) => unit(up.map((v, i) => v - n[i] * dot(up, n)));

export class Dive {
  constructor(canvas) { this.canvas = canvas; this.scenes = {}; this.on = false; this.u = 0; this.goal = 0; }
  prepare() {
    return this.ready ??= (async () => {
      const e = await Engine.create(this.canvas);
      this.engine = e; if (this.size) e.resize(...this.size); else e.resize(innerWidth, innerHeight, 1);
      return e;
    })().catch(err => { this.ready = null; throw err; });
  }
  async build(kind) { const e = await this.prepare(); return (await SCENES[kind]())[NAMES[kind]].create(e); }
  scene(kind) { return this.scenes[kind] ??= this.build(kind).catch(err => { delete this.scenes[kind]; throw err; }); }
  resize(w, h, dpr) { this.size = [w, h, dpr]; this.engine?.resize(w, h, dpr); }
  get focal() { return Math.min(...this.size.slice(0, 2)) / 2 / 0.41421; }

  /** visit: from visit.js. frame: { toward, up } the way the sky is being held; perRad: its pixels per radian, so the first view is exactly as large as the last. */
  async open(visit, { toward, up, perRad }) {
    const turn = this.turn = (this.turn ?? 0) + 1, scene = await this.scene(visit.scene), n = toward.map(v => -v);
    visit = { ...visit, start: Math.max(visit.arrive * 1.02, visit.start * this.focal / perRad) };
    await scene.open({ ...visit.open, at: toward.map(v => v * visit.pc), facing: n, from: visit.start });
    if (turn !== this.turn) return false;
    up = square(up, n);
    this.first = visit; this.bend = null;
    // Straight to a planet: on the way in the path bends round to its lit side, before it comes near the star.
    if (visit.sunny && (visit.open.body || visit.system?.mates)) { const Q = this.beside(visit) ?? visit.open.body.p, a = Math.hypot(...Q), hi = Math.min(60 * a, 0.3 * visit.start * visit.unit); const to = this.litSide(n, Q, visit); this.bend = { to, up: this.holeUp(to, Q, visit), hi: Math.log(hi), lo: Math.log(Math.min(2.5 * a, hi / 20)) }; }
    Object.assign(this, { visit, stage: scene, n, up, right: cross(up, n), u: 0, goal: 0, on: true, lean: 0, spin: [0, 0], flight: null, toward: [...toward], home: { n: [...n], up: [...up] }, held: null, hopped: false, look: null, turnedBy: 0 });
    return true;
  }
  /** Of the other suns of a system, the one nearest to the one being visited. */
  partner(v) {
    const m = v?.scene === 'star' && v.system?.mates; if (!m) return null; const own = v.open.body, P = own?.p ?? [0, 0, 0], here = own ? own.orbit : null;
    const all = m.stars.filter(s => s !== own).map(s => ({ s, d: Math.hypot(...s.p.map((x, i) => x - P[i])) })); if (own) all.push({ s: null, d: Math.hypot(...P) }); all.sort((a, b) => a.d - b.d);
    const x = all[0]; return { p: x.s?.p ?? [0, 0, 0], orbit: (x.s ?? own).orbit };
  }
  /** From that neighbor to the sun being visited. */
  beside(v) { const p = this.partner(v)?.p, P = v?.open.body?.p ?? [0, 0, 0]; return p ? P.map((x, i) => x - p[i]) : null; }
  /** Over the day side, with the sun off to one side so that the ground has shape. */
  litSide(n, Q, v = this.visit) {
    if (this.beside(v)) {      // one sun of several: seen from where the nearest of the others stands beside it in the sky
      const d = Math.hypot(...Q) / v.unit, w = unit(Q.map(x => -x)), z = this.partner(v).orbit.z, side = unit(cross(z, w)), far = v.arrive + 1, want = this.size[1] > this.size[0] ? 0.5 : 0.47; let t = 0.4; while (t < 1.5 && Math.atan2(d * Math.sin(t), d * Math.cos(t) + far) < want) t += 0.02;
      return unit(w.map((x, i) => -x * Math.cos(t) - side[i] * Math.sin(t) + z[i] * 0.07));
    }
    if (v?.open.hole) {      // over a blanet's thin crescent, with its black hole beside it in the sky
      const s = unit(Q.map(x => -x)), z = v.open.body.pole, side = unit(cross(z, s)), a = 0.42, tip = 0.12; return unit(s.map((x, i) => -x * Math.cos(a) - side[i] * Math.sin(a) + z[i] * tip));
    }
    const sun = unit(Q.map(v => -v)), ang = Math.acos(clamp(dot(n, sun), -1, 1)); return ang < 0.05 ? n : unit(blend(sun, n, clamp(ang, 0.7, 0.95) / ang)); }
  /** Held so that a blanet's black hole stands to the right, clear of the card (above, on a tall screen). */
  holeUp(n, Q, v) { const s = square(Q.map(x => -x), n); return !v.open.hole && !this.beside(v) ? null : this.size && this.size[1] > this.size[0] ? s : cross(n, s); }
  /** Leave for another member of the same family without going home first. */
  async hop(visit, ms) {
    const turn = this.turn = (this.turn ?? 0) + 1, scene = await this.scene(visit.scene), was = this.visit;
    const e = this.eye(), P = was.open.body?.p ?? [0, 0, 0], Q = visit.open.body?.p ?? [0, 0, 0], eye = P.map((v, i) => v + e.n[i] * (this.alt + 1) * was.unit), d = eye.map((v, i) => v - Q[i]), far = Math.hypot(...d), n = d.map(v => v / far);
    // Back at the first stop, the way home is the way we came.
    const again = visit.scene === this.first.scene && visit.open.body === this.first.open.body;
    visit = again ? this.first : { ...visit, start: Math.max(visit.arrive * 40, Math.min(visit.start, visit.arrive * 4000)) };
    await scene.open({ ...visit.open, at: this.toward.map(v => v * visit.pc), facing: n, from: visit.start });
    if (turn !== this.turn || !this.on) return false;
    const from = { look: e.look, up: e.up, alt: Math.max(visit.near, far / visit.unit - 1) };
    const near = this.beside(visit), over = near || visit.open.body ? this.litSide(n, near ?? Q, visit) : n;
    const up = (near || visit.open.body) && this.holeUp(over, near ?? Q, visit) || square(dot(e.up, over) ** 2 > 0.97 ? e.look : e.up, over);
    Object.assign(this, { visit, stage: scene, n: over, up, right: cross(up, over), lean: 0, spin: [0, 0], hopped: !again, look: { ...from, n, t: 0, s: ms / 1000 }, flight: null });
    this.u = this.goal = this.there;
    return true;
  }
  /** Go on into something at the very middle of this, over a still picture of what is behind. */
  async sink(visit, still, crowd) {
    const turn = this.turn = (this.turn ?? 0) + 1, e = this.eye(), km = this.km, parent = { visit: this.visit, stage: this.stage, n: this.n, up: this.up, right: this.right }, scene = await this.scene(visit.scene);
    visit = { ...visit, start: Math.max(visit.arrive * 30, km / visit.unit) };
    await scene.open(visit.open);
    if (turn !== this.turn || !this.on) return false;
    this.engine.backdrop(still()); this.engine.backdrop(crowd, 'crowd');
    Object.assign(this, { visit, stage: scene, n: e.n, up: e.up, right: e.right, u: 0, goal: 0, lean: 0, spin: [0, 0], flight: null, look: null, held: { parent, look: e.look, right: e.right, up: e.up } });
    return true;
  }
  surface() {
    const p = this.held.parent; Object.assign(this, { ...p, held: null, u: 0.97, goal: 0.94, flight: null, spin: [0, 0], lean: 0 });
  }
  close() { this.on = false; this.turn = (this.turn ?? 0) + 1; this.visit = this.stage = this.held = null; this.marks = []; }

  /** Distance is spent evenly in powers of ten, hurrying through the empty stretch. */
  toAlt(u) {
    const { start, near, telescope, arrive } = this.visit;
    if (telescope) return arrive * (u < 0.5 ? (start / arrive) ** (1 - u / 0.5) : (near / arrive) ** ((u - 0.5) / 0.5));
    if (start < 90) return start * (near / start) ** u;
    return u < QUICK ? start * (60 / start) ** (u / QUICK) : 60 * (near / 60) ** ((u - QUICK) / (1 - QUICK));
  }
  toU(alt) { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; this.toAlt(m) > alt ? a = m : b = m; } return a; }
  get there() { return this.toU(this.visit.arrive * Math.max(1, Math.min(1.9, (this.size?.[1] ?? 1) / (this.size?.[0] ?? 1) * 0.8))); }
  get alt() { const L = this.look; if (!L) return this.toAlt(this.u); return Math.exp(Math.log(L.alt) * (1 - L.k ?? 1) + Math.log(this.toAlt(this.u)) * (L.k ?? 0)); }
  /** Kilometres to the thing (its surface, if it has one). */
  get km() {
    const v = this.visit;
    if (v.telescope) return v.pc * PC_KM * (this.u < 0.5 ? 1 : (v.near * v.unit / (v.pc * PC_KM)) ** ((this.u - 0.5) / 0.5));
    // The telescope brings things near before the journey does: the true distance catches up on the way.
    const shown = this.alt * v.unit; if (!v.true || this.hopped || this.held) return shown;
    return shown * (v.true / (v.start * v.unit)) ** clamp(1 - this.u / Math.max(0.05, this.there));
  }
  /** Share of the way still to go, for light that is stretched by the distance it crosses. */
  get left() { return this.on ? clamp(this.km / (this.visit.pc * PC_KM)) : 1; }

  zoom(folds) { this.flight = null; this.goal = clamp(this.goal + folds / FOLDS, -0.02, 1); if (folds > 0 && this.u > 0.985 && !this.look) this.onFloor?.(); }
  jump(u) { this.flight = null; this.goal = clamp(u, 0, 1); }
  fly(u, ms) { this.flight = { from: this.u, to: u, t: 0, s: ms / 1000 }; this.goal = u; }
  drag(dx, dy, tip) {
    const v = this.visit, px = 1 / this.focal;
    if (tip) { this.lean = clamp(this.lean + dy * 0.004, -1.2, 1.2); return; }
    const k = Math.min(0.0055, v.surface ? px * this.alt * 1.6 : 0.0055);
    this.turnBy(dx * k, dy * k); this.spin = [dx * k, dy * k];
  }
  turnBy(x, y) {
    if (!x && !y) return;
    this.n = unit(this.n.map((v, i) => v - this.right[i] * x + this.up[i] * y));
    this.up = square(this.up, this.n); this.right = cross(this.up, this.n);
  }
  step(dt, held) {
    const f = this.flight, L = this.look;
    if (L) { L.t += dt; const t = clamp(L.t / L.s); L.k = t * t * t * (t * (6 * t - 15) + 10); L.a = ease(0, 0.42, t); if (t >= 1) this.look = null; }
    if (f) { f.t += dt; const t = clamp(f.t / f.s), e = t * t * t * (t * (6 * t - 15) + 10); this.u = f.from + (f.to - f.from) * e; if (t >= 1) this.flight = null; }
    else this.u += (this.goal - this.u) * (1 - Math.exp(-dt * 9));
    this.u = clamp(this.u, -0.01, 1);
    if (f && f.to > f.from && this.bend && !this.hopped && !L) { const B = this.bend, k = ease(B.hi, B.lo, Math.log(this.km)); if (k > 0) { const way = this.turnedBy ?? 0; if (k > way) { const n = blend(this.n, B.to, clamp((k - way) / Math.max(1e-6, 1 - way))); this.up = square(B.up ? blend(this.up, B.up, clamp((k - way) / Math.max(1e-6, 1 - way))) : this.up, n); this.n = n; this.right = cross(this.up, n); this.turnedBy = k; } } }
    // Jets and beams stand upright: on the way in, and ever after, the view rolls until the axis does.
    const v = this.visit, pole = v?.open.axis;
    if (pole && !this.held && !L && /^(hole|neutron)$/.test(v.scene) && this.u > 0.14) {
      const lie = Math.sqrt(Math.max(0, 1 - dot(pole, this.n) ** 2)); if (lie > 0.12) {
        const up = square(pole, this.n), s = dot(up, this.up) < 0 ? -1 : 1, k = (1 - Math.exp(-dt * 2.2)) * ease(0.12, 0.4, lie);
        this.up = square(this.up.map((x, i) => x + (up[i] * s - x) * k), this.n); this.right = cross(this.up, this.n);
      }
    }
    if (!held) { const d = Math.exp(-dt * 4); this.spin = this.spin.map(v => Math.abs(v) < 1e-7 ? 0 : v * d); this.turnBy(...this.spin); }
  }
  /** Where the camera is and how it is held, for the thing and for the sky behind it alike. */
  eye() {
    const v = this.visit, alt = this.alt, L = this.look; let { n, up } = this;
    // Going home, any turning round the thing is undone, so the sky closes up exactly as it was.
    if (!this.held && !L) { const k = ease(0.14, 0.01, this.u); if (k > 0) { n = blend(n, this.home.n, k); up = square(blend(up, this.home.up, k), n); } }
    if (L) { n = blend(L.n, n, L.k ?? 0); up = square(up, n); }
    const pole = v.open.axis;
    if (v.scene === 'galaxy' && pole) {      // the way in bends over the disc rather than skimming through it
      const side = Math.sign(dot(n, pole)) || 1, k = 0.85 * ease(2.2, 0.5, alt);
      n = unit(n.map((x, i) => x * (1 - k) + pole[i] * side * k)); up = square(up, n);
    }
    // Close to a surface the view tips up toward the horizon.
    const edge = v.scene === 'hole' ? 0 : Math.asin(1 / (1 + alt));
    const tip = clamp((v.surface ? (v.tip ?? 0.8) * edge * ease(1.3, 0.04, alt) : 0) + this.lean, -1.45, 1.45), c = Math.cos(tip), s = Math.sin(tip);
    let look = n.map((x, i) => -x * c + up[i] * s), top = up.map((x, i) => x * c + n[i] * s);
    if (L) { look = blend(L.look, look, L.a ?? 0); top = square(blend(L.up, top, L.a ?? 0), look); }
    return { n, look, up: top, right: cross(look, top), alt };
  }
  /** How wide the lens behind stands. It opens as the camera turns away from Earth's line of sight, so the sky swings round without ever jumping. perRad: pixels per radian at the start. */
  lens(perRad) {
    const look = this.now?.look; if (!look || this.held) return perRad;
    const a = Math.acos(clamp(dot(look, this.toward), -1, 1)), k = a < 1e-6 ? 0 : 1 - Math.exp(-a / OPEN);
    return 1 / ((1 / perRad) * (1 - k) + (1 / Math.min(perRad, this.focal)) * k);
  }
  /** Low over a world the camera travels with the ground, as anything flying there would. From far out the world is seen turning. */
  ride() {
    const v = this.visit, b = v.open.body, F = b?.frame, was = this.under; this.under = F ? { b, F } : null;
    if (!F || was?.b !== b || was.F === F || this.look || this.held) return; const k = ease(1.6, 0.25, this.alt); if (k <= 0) return;
    const go = p => { const q = [0, 3, 6].map(i => dot(was.F.slice(i, i + 3), p)); return [0, 1, 2].map(i => F[i] * q[0] + F[i + 3] * q[1] + F[i + 6] * q[2]); };
    const n = go(this.n), up = go(this.up); this.n = unit(this.n.map((x, i) => x + (n[i] - x) * k)); this.up = square(this.up.map((x, i) => x + (up[i] - x) * k), this.n); this.right = cross(this.up, this.n);
  }
  render(dt) {
    this.ride();
    const v = this.visit, cam = this.now = this.eye();
    cam.far = this.km / PC_KM; cam.left = this.left; cam.stretch = v.telescope && this.u >= 0.5 ? this.left : 1;
    cam.seen = this.hopped ? Math.max(ease(0.02, 0.12, this.u), this.look ? 1 : 0) : ease(0.02, 0.14, this.u);
    if (this.held) { const h = this.held, t = this.engine.tan; cam.held = true; cam.grow = 1 + 6 * ease(0, QUICK * 0.9, this.u); cam.slide = [dot(cam.look, h.right) / t[0] / 2, dot(cam.look, h.up) / t[1] / 2]; }
    const seen = this.engine.render(this.stage, cam, dt) ?? {};
    this.marks = seen.marks ?? []; this.veil = seen.dim ?? 1; this.spark = seen.spark ?? 0; this.disc = (seen.disc ?? 0) / this.engine.dpr;
  }
}

export function readStars(buf) {
  const [n, j] = new Uint32Array(buf, 0, 2); let o = 8 + j;
  const col = T => { const a = new T(buf, o, n); o += a.byteLength; return a; };
  return { spectra: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, j))), x: col(Float32Array), y: col(Float32Array), z: col(Float32Array), hip: col(Uint32Array), mag: col(Int16Array), bv: col(Int16Array), sp: col(Uint16Array) };
}
