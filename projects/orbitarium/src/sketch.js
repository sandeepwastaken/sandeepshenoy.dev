// Galaxies, clusters and nebulae in the sky are the same 3D models you can fly into, photographed
// once each from Earth's side and hung at their real place, size and tilt.
import { unit, cross, TAN } from './engine.js?v=f01916226a';
import { visitOf } from './visit.js?v=4050a6d0ea';

const FAR = 14, MARGIN = 1.45, KEEP = 26;

export class Sketches {
  constructor({ dive, gl, sky, cat, time }) { Object.assign(this, { dive, gl, sky, cat, time, done: new Map(), scenes: {}, working: false }); }

  /** Every object big enough to have a shape at this zoom, ready or not. */
  list(view) {
    const out = [], now = performance.now(), perRad = view.scale, p = new Float64Array(3);
    let next = null, most = 0;
    for (const o of this.cat.dsos) {
      if (!o.deep?.r || o.type === 'bh' || o.type === 'qso') continue;
      const radius = o.deep.r / (o.deep.seen ?? o.deep.pc), px = radius * perRad;
      if (px < 5) continue;
      view.project(this.sky.toHor(o.v), p);
      if (p[2] < 0 || p[0] < -px * 1.5 || p[1] < -px * 1.5 || p[0] > view.W + px * 1.5 || p[1] > view.H + px * 1.5) continue;
      const s = this.done.get(o.id);
      if (s) { s.seen = now; if (s.tex) out.push({ ...s, radius, px, o }); }
      else { const near = px / (1 + Math.hypot(p[0] - view.W / 2, p[1] - view.H / 2) / 300); if (near > most) { most = near; next = o; } }
    }
    if (next && !this.working && !this.dive.on && !this.off) this.make(next);
    return out;
  }

  async make(o) {
    this.working = true;
    const slot = { seen: performance.now() }; this.done.set(o.id, slot);
    try {
      const e = await this.dive.prepare(), visit = visitOf(o, { cat: this.cat, sky: this.sky, time: this.time() });
      const scene = this.scenes[visit.scene] ??= await this.dive.build(visit.scene);
      const toward = [...o.v], n = toward.map(v => -v), up = unit([-toward[2] * toward[0], -toward[2] * toward[1], 1 - toward[2] ** 2]), right = cross(up, n);
      await scene.open({ ...visit.open, at: toward.map(v => v * visit.pc), facing: n });
      while (this.dive.on) await new Promise(r => setTimeout(r, 400));
      const size = (window.Pace?.level ?? 0) ? 384 : 768;
      slot.tex = e.portrait(scene, { n, right, up, look: toward, alt: FAR, far: visit.pc, left: 1, stretch: 1 }, size, FAR * TAN / MARGIN, shot => this.gl.texFrom(shot, false));
      Object.assign(slot, { right, up, v: toward, half: MARGIN, born: performance.now() });
      if (this.done.size > KEEP) {
        const old = [...this.done].filter(([, s]) => s.tex && s !== slot).sort((a, b) => a[1].seen - b[1].seen)[0];
        if (old) { this.gl.gl.deleteTexture(old[1].tex); this.done.delete(old[0]); }
      }
    } catch (err) { console.warn('sketch', o.id, err); this.off = !this.dive.engine; }
    setTimeout(() => (this.working = false), 60);
  }
}
