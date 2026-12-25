// Camera in the local horizontal frame + the stereographic projection shared by every layer.
//
// Screen mapping (matches Aladin Lite's STG projection exactly, verified with world2pix):
//   for a direction at angle θ from the view centre, r_px = (W/2) · tan(θ/2) / tan(fov/4)
// where fov is the horizontal field of view. Up on screen is towards the zenith.
import { DEG, RAD, horFromAzAlt } from './astro.js?v=ca9a40051e';

export const FOV_MAX = 200;   // degrees, horizontal
export const FOV_MIN = 0.02;  // absolute floor; the active data source usually stops earlier

export class View {
  constructor() {
    this.az = 180; this.alt = 35; this.fov = 90;
    this.W = 1; this.H = 1; this.dpr = 1;
    this.f = new Float64Array(3); this.u = new Float64Array(3); this.r = new Float64Array(3);
    this.anim = null;
    this.minFov = FOV_MIN; this.maxFov = FOV_MAX;
    this.update();
  }

  /** Look anywhere, held any way up (local frame), with so many pixels to the radian. update() takes it back. */
  aim(look, up, perRad) {
    const f = this.f, u = this.u, r = this.r; f.set(look); u.set(up);
    r[0] = f[1] * u[2] - f[2] * u[1]; r[1] = f[2] * u[0] - f[0] * u[2]; r[2] = f[0] * u[1] - f[1] * u[0];
    this.scale = perRad; this.fov = 4 * Math.atan(this.W / 2 / perRad / 2) * RAD;
  }
  resize(W, H, dpr) { this.W = W; this.H = H; this.dpr = dpr; this.update(); }

  update() {
    this.alt = Math.max(-89.999, Math.min(89.999, this.alt));
    this.az = ((this.az % 360) + 360) % 360;
    this.fov = Math.max(this.minFov, Math.min(this.maxFov ?? FOV_MAX, this.fov));
    const f = horFromAzAlt(this.az, this.alt, this.f);
    // up = zenith projected onto the tangent plane
    const z = f[2];
    const u = this.u;
    u[0] = -z * f[0]; u[1] = -z * f[1]; u[2] = 1 - z * f[2];
    const n = Math.hypot(u[0], u[1], u[2]);
    u[0] /= n; u[1] /= n; u[2] /= n;
    // right = f × u (facing south, this points west, so east is on the left as on the sky)
    const r = this.r;
    r[0] = f[1] * u[2] - f[2] * u[1];
    r[1] = f[2] * u[0] - f[0] * u[2];
    r[2] = f[0] * u[1] - f[1] * u[0];
    this.scale = (this.W / 2) / (2 * Math.tan(this.fov * DEG / 4)); // px per projection unit
  }

  /** HOR unit vector → [x, y, depth] in CSS px; depth = cos(angle from centre). */
  project(v, out = new Float64Array(3)) {
    const x = v[0] * this.r[0] + v[1] * this.r[1] + v[2] * this.r[2];
    const y = v[0] * this.u[0] + v[1] * this.u[1] + v[2] * this.u[2];
    const z = v[0] * this.f[0] + v[1] * this.f[1] + v[2] * this.f[2];
    const k = 2 / (1 + Math.max(z, -0.9999));
    out[0] = this.W / 2 + this.scale * k * x;
    out[1] = this.H / 2 - this.scale * k * y;
    out[2] = z;
    return out;
  }

  /** CSS px → HOR unit vector. */
  unproject(px, py, out = new Float64Array(3)) {
    const X = (px - this.W / 2) / this.scale, Y = (this.H / 2 - py) / this.scale;
    const p2 = X * X + Y * Y;
    const z = (4 - p2) / (4 + p2), s = (1 + z) / 2;
    const x = X * s, y = Y * s;
    for (let i = 0; i < 3; i++) out[i] = x * this.r[i] + y * this.u[i] + z * this.f[i];
    return out;
  }

  /** Angular size in px of a small angle (deg) at the view centre. */
  pxPerDeg() { return this.scale * DEG; }

  /** Diagonal half-angle reach in degrees, used for culling. */
  reach() {
    const d = Math.hypot(this.W, this.H) / 2 / this.scale;
    return 2 * Math.atan(d / 2) * RAD;
  }

  /** Vertical field in degrees. */
  vfov() { return 4 * Math.atan((this.H / 2) / this.scale / 2) * RAD; }

  setDirection(az, alt) { this.az = az; this.alt = alt; this.update(); }

  /** Eased glide to a direction and/or field of view. */
  glideTo(target, ms = 1300, reduced = false) {
    const from = { az: this.az, alt: this.alt, fov: this.fov };
    const to = { az: target.az ?? from.az, alt: target.alt ?? from.alt, fov: target.fov ?? from.fov };
    let daz = ((to.az - from.az + 540) % 360) - 180;
    if (reduced || ms <= 0) { this.anim = null; this.az = from.az + daz; this.alt = to.alt; this.fov = to.fov; this.update(); return; }
    // When travelling far, widen the field mid-flight so the move reads as a glide, not a smear.
    const sep = Math.acos(Math.max(-1, Math.min(1,
      Math.sin(from.alt * DEG) * Math.sin(to.alt * DEG) + Math.cos(from.alt * DEG) * Math.cos(to.alt * DEG) * Math.cos(daz * DEG)))) * RAD;
    const lift = Math.min(FOV_MAX * 0.6, Math.max(from.fov, to.fov, sep * 1.2));
    this.anim = { t0: performance.now(), ms, from, daz, to, lift, track: target.track || null };
  }

  step(now) {
    const a = this.anim;
    if (!a) return false;
    let t = Math.min(1, (now - a.t0) / a.ms);
    const e = 1 - Math.pow(1 - t, 4); // exponential-ish ease-out
    let to = a.to;
    if (a.track) { const p = a.track(); if (p) { to = { ...a.to, az: p.az, alt: p.alt }; a.daz = ((to.az - a.from.az + 540) % 360) - 180; } }
    this.az = a.from.az + a.daz * e;
    this.alt = a.from.alt + (to.alt - a.from.alt) * e;
    // log-space zoom with a gentle lift for long moves
    const lf = Math.log(a.from.fov), lt = Math.log(to.fov), ll = Math.log(a.lift);
    const base = lf + (lt - lf) * e;
    const bump = Math.max(0, ll - Math.max(lf, lt)) * Math.sin(Math.PI * Math.min(1, t * 1.15));
    this.fov = Math.exp(base + bump);
    this.update();
    if (t >= 1) this.anim = null;
    return true;
  }
}

/* ---------------- input: pointer, wheel, pinch, keyboard ---------------- */

export function bindInput(el, view, hooks) {
  const oy = () => (hooks.yOff ? hooks.yOff() : 0); // sky shifted up on phones while a sheet is open
  const pointers = new Map();
  let drag = null, pinch = null, moved = 0, downAt = 0;

  const dragTo = (px, py, tip) => {
    if (hooks.dive.on) { hooks.dive.drag(px - drag.x, py - drag.y, tip); drag.x = px; drag.y = py; return; }
    // Keep the grabbed sky point under the finger: rotate by the angular offset of the motion.
    const s = view.pxPerDeg();
    const dx = (px - drag.x) / s, dy = (py - drag.y) / s;
    drag.x = px; drag.y = py;
    const cosAlt = Math.max(0.15, Math.cos(view.alt * DEG));
    view.az = view.az - dx / cosAlt;
    view.alt = view.alt + dy;
    view.update();
    hooks.onManual();
  };

  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); hooks.at = [e.clientX, e.clientY + oy()];
    view.anim = null; hooks.onTouch();
    if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY }; moved = 0; downAt = performance.now(); el.classList.add('dragging'); }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: view.fov, last: Math.hypot(a.x - b.x, a.y - b.y) };
      drag = null;
    }
  });
  el.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) { hooks.onHover?.(e.clientX, e.clientY); return; }
    const p = pointers.get(e.pointerId);
    moved += Math.hypot(e.clientX - p.x, e.clientY - p.y);
    p.x = e.clientX; p.y = e.clientY;
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const step = Math.log(Math.max(10, d) / Math.max(10, pinch.last)); pinch.last = d;
      if (hooks.dive.on) { hooks.dive.zoom(step, (a.x + b.x) / 2, (a.y + b.y) / 2 + oy()); pinch.fov = view.fov; pinch.d = d; return; }
      const want = pinch.fov * pinch.d / Math.max(10, d);
      if (want < view.minFov && step > 0) hooks.onDeeper(step);
      hooks.zoomTo(want, (a.x + b.x) / 2, (a.y + b.y) / 2 + oy());
    } else if (drag) dragTo(e.clientX, e.clientY, e.shiftKey || e.buttons === 2);
  });
  hooks.held = () => pointers.size > 0;
  const end = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      el.classList.remove('dragging');
      if (drag && moved < 6 && performance.now() - downAt < 600) hooks.onClick(e.clientX, e.clientY + oy());
      drag = null;
    } else if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      drag = { x: p.x, y: p.y };
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  el.addEventListener('wheel', e => {
    e.preventDefault();
    view.anim = null;
    hooks.at = [e.clientX, e.clientY + oy()];
    const k = Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * (e.ctrlKey ? 0.01 : 0.0016));
    if (hooks.dive.on) return hooks.dive.zoom(-Math.log(k), e.clientX, e.clientY + oy());
    if (k < 1 && view.fov <= view.minFov * 1.002) return hooks.onDeeper(-Math.log(k));
    hooks.zoomTo(view.fov * k, e.clientX, e.clientY + oy());
  }, { passive: false });

  el.addEventListener('contextmenu', e => { if (hooks.dive.on) e.preventDefault(); });
  el.addEventListener('dblclick', e => {
    if (hooks.dive.on) return hooks.onDoubleSpace(e.clientX, e.clientY + oy());
    const d = view.unproject(e.clientX, e.clientY + oy());
    hooks.onDouble(d);
  });
}

/** Zoom keeping the sky point under (px, py) fixed. */
export function zoomAt(view, newFov, px, py) {
  const before = view.unproject(px, py, new Float64Array(3));
  view.fov = newFov; view.update();
  const after = view.unproject(px, py, new Float64Array(3));
  const azAlt = v => ({ az: Math.atan2(-v[1], v[0]) * RAD, alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) * RAD });
  const a = azAlt(before), b = azAlt(after);
  view.az += ((a.az - b.az + 540) % 360) - 180;
  view.alt += a.alt - b.alt;
  view.update();
}
