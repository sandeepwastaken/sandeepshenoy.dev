// 2D overlay: coordinate grids, constellation figures and names, labels, horizon, markers.
import { DEG, RAD, vecFromRaDec, horFromAzAlt, COMPASS, fmtAngle } from './astro.js?v=ca9a40051e';

const C = {
  line: 'rgba(147, 171, 208, 0.3)',
  cname: 'rgba(160, 182, 216, 0.62)',
  star: 'rgba(236, 230, 218, 0.78)',
  dso: 'rgba(170, 200, 190, 0.72)',
  planet: 'rgba(238, 226, 204, 0.95)',
  az: 'rgba(196, 206, 224, 0.2)',
  azLab: 'rgba(196, 206, 224, 0.7)',
  eq: 'rgba(120, 165, 225, 0.2)',
  eqLab: 'rgba(140, 180, 235, 0.75)',
  horizon: 'rgba(236, 222, 196, 0.32)',
  cardinal: 'rgba(238, 226, 204, 0.9)',
  target: '#fff4df',
};

export class Overlay {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.v = new Float64Array(3); this.h = new Float64Array(3); this.p = new Float64Array(3);
    this.boxes = [];
    this.hits = []; // [x, y, r, obj]
  }
  resize(W, H, dpr) {
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    this.W = W; this.H = H; this.dpr = dpr;
  }

  /** EQJ → screen; returns null when off-screen/behind or under ground. */
  eq(view, sky, v, margin = 40, groundCull = true) {
    const h = sky.toHor(v, this.h);
    if (groundCull && this.ground && h[2] < -0.002) return null;
    const p = view.project(h, this.p);
    if (p[2] < -0.3) return null;
    if (p[0] < -margin || p[1] < -margin || p[0] > this.W + margin || p[1] > this.H + margin) return null;
    return [p[0], p[1], h[2]];
  }

  free(x, y, w, h) {
    for (const b of this.boxes) if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false;
    this.boxes.push([x, y, w, h]);
    return true;
  }
  label(text, x, y, font, color, { dx = 7, dy = -6, align = 'left', force = false, shadow = true } = {}) {
    const g = this.g;
    g.font = font;
    const w = g.measureText(text).width, hgt = 14;
    const lx = align === 'center' ? x - w / 2 : x + dx, ly = y + dy;
    if (!force && !this.free(lx - 2, ly - hgt + 3, w + 4, hgt)) return false;
    if (force) this.boxes.push([lx - 2, ly - hgt + 3, w + 4, hgt]);
    if (shadow) { g.lineWidth = 3; g.strokeStyle = 'rgba(2,5,11,0.75)'; g.lineJoin = 'round'; g.strokeText(text, lx, ly); }
    g.fillStyle = color; g.fillText(text, lx, ly);
    return true;
  }

  /** Polyline of HOR directions, broken at the ground and at projection discontinuities. */
  strokeHor(view, pts, closed = false) {
    const g = this.g, p = this.p;
    let pen = false, lx = 0, ly = 0;
    const n = pts.length, lim = Math.max(this.W, this.H) * 1.2;
    for (let i = 0; i <= (closed ? n : n - 1); i++) {
      const h = pts[i % n];
      if ((this.ground && h[2] < -0.0005) ) { pen = false; continue; }
      view.project(h, p);
      if (p[2] < -0.6) { pen = false; continue; }
      if (pen && Math.hypot(p[0] - lx, p[1] - ly) > lim) pen = false;
      if (!pen) { g.moveTo(p[0], p[1]); pen = true; } else g.lineTo(p[0], p[1]);
      lx = p[0]; ly = p[1];
    }
  }

  draw(view, sky, cat, st, sel) {
    const g = this.g, W = this.W, H = this.H;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    this.boxes = (st.reserved || []).slice(); this.hits = []; this.cover = st.cover;
    for (const m of st.marks ?? []) if (m.r > 40) this.boxes.push([m.x * view.W - m.r, m.y * view.H - m.r, m.r * 2, m.r * 2]);
    if (st.cover) this.boxes.push([st.cover[0] - st.cover[2], st.cover[1] - st.cover[2], st.cover[2] * 2, st.cover[2] * 2]);
    this.ground = st.layers.ground;
    const fov = view.fov, reach = view.reach();
    const dayDim = st.dayDim; // 0 at night .. 1 bright day (labels fade a little in daylight)
    g.textBaseline = 'alphabetic';

    // reserve space for the target label first so it always wins
    let selPos = null;
    if (sel) selPos = this.objScreen(view, sky, cat, sel);

    if (st.layers.lines && st.dayDim < 0.7) this.figures(view, sky, cat, fov);
    if (st.layers.ground) this.horizon(view);

    // Solar System labels and hit targets
    if (!st.away) for (const b of cat.bodies) {
      const d = sky.bodies[b.name];
      const s = this.eq(view, sky, d.eqj, 20);
      if (!s) continue;
      const rpx = Math.max(6, d.radiusDeg * view.pxPerDeg() * 1.1);
      this.hits.push([s[0], s[1], rpx + 8, b, -100]);
      if (b === sel) continue;
      const off = Math.max(8, d.radiusDeg * view.pxPerDeg());
      this.label(b.name, s[0] + off * 0.7, s[1] - off * 0.3, '500 12.5px Inter, sans-serif', C.planet, { dx: 6, dy: 4 });
    }
    if (!st.away && fov < 1.7 && sky.bodies.Jupiter) this.jupiterMoons(view, sky, sel);

    // constellation names
    if (st.layers.cnames && dayDim < 0.7 && fov > 8) {
      const a = fov > 140 ? 0.55 : 1;
      g.globalAlpha = a * (1 - dayDim * 0.5);
      for (const c of cat.constellations) {
        if (fov > 100 && c.rank > 2) continue;
        const s = this.eq(view, sky, c.v, 0);
        if (!s) continue;
        const name = fov < 30 ? c.name.toUpperCase().split('').join(' ') : c.name;
        this.label(name, s[0], s[1], fov < 30 ? '500 11px Inter, sans-serif' : 'italic 16px "Instrument Serif", serif', C.cname, { align: 'center', dy: 0 });
        this.hits.push([s[0], s[1], 26, c, 5]);
      }
      g.globalAlpha = 1;
    }

    // deep-sky objects
    if (st.layers.dsos && dayDim < 0.7) {
      const magLim = fov > 100 ? 4.5 : fov > 50 ? 6 : fov > 20 ? 8 : 12;
      for (const d of cat.dsos) {
        if (d.lots ? fov > 26 : d.extra ? fov > 75 && !/^(Sgr|M87|Cygnus)/.test(d.id) : (d.mag ?? 9) > magLim && fov > 20) continue;
        const s = this.eq(view, sky, d.v, 10);
        if (!s) continue;
        const size = this.dsoSize(d, view);
        // Let survey photographs breathe: large symbols fade once imagery is showing.
        g.globalAlpha = st.img > 0.5 && size > 30 ? 0.3 : 1;
        if (!(st.img > 0.3 && d.deep?.r && size > 12)) this.dsoSymbol(s[0], s[1], d, size);
        g.globalAlpha = 1;
        this.hits.push([s[0], s[1], Math.max(10, size), d, 2]);
        if (d === sel) continue;
        if (fov < 70 || d.extra || (d.mag ?? 9) < 4.6) {
          const messier = d.id.startsWith('M ');
          const text = d.lots ? d.name || d.id : d.extra || !d.name ? d.id : messier ? (fov < 40 ? `${d.id} ${d.name}` : d.id) : d.name;
          this.label(text, s[0] + size * 0.75, s[1] - size * 0.2, '500 11.5px Inter, sans-serif', C.dso, { dx: 5, dy: 4 });
        }
      }
    }

    // black holes: the weighed and the nearby from a middling zoom, the bright quasars closer in
    if (st.layers.dsos && dayDim < 0.7 && cat.holes && fov < 40) {
      const mark = (d, shy) => {
        const s = this.eq(view, sky, d.v, 10); if (!s) return;
        g.globalAlpha = shy; this.dsoSymbol(s[0], s[1], d, 5); g.globalAlpha = 1; this.hits.push([s[0], s[1], 11, d, 2]);
        if (d !== sel && shy > 0.6) this.label(d.id, s[0] + 6, s[1] - 1, '500 11.5px Inter, sans-serif', C.dso, { dx: 5, dy: 4 });
      };
      for (const d of cat.holes) mark(d, Math.min(1, (40 - fov) / 15));
      if (fov < 5 && cat.far?.length) {
        const c = sky.toEqj(view.f), p = cat.farPos, least = Math.cos(Math.min(1, fov * Math.PI / 180 * 1.3));
        for (let i = 0; i < cat.far.length; i++) if (p[i * 3] * c[0] + p[i * 3 + 1] * c[1] + p[i * 3 + 2] * c[2] > least) mark(cat.far[i], Math.min(1, 5 - fov));
      }
    }

    if (st.layers.dsos && dayDim < 0.7 && cat.pulsars && fov < 34) for (const d of cat.pulsars) if (d.top || fov < 9) {
      const s = this.eq(view, sky, d.v, 10); if (!s) continue; const shy = Math.min(1, d.top ? (34 - fov) / 12 : (9 - fov) / 4);
      g.globalAlpha = shy; this.dsoSymbol(s[0], s[1], d, 5); g.globalAlpha = 1; this.hits.push([s[0], s[1], 11, d, 2]);
      if (d !== sel && shy > 0.6 && (d.top || fov < 4)) this.label(d.id, s[0] + 7, s[1] - 1, '500 11.5px Inter, sans-serif', C.dso, { dx: 5, dy: 4 });
    }
    // star labels and hit targets (named, bright enough for this field)
    const labelMag = Math.min(6.2, 1.6 + 2.4 * Math.log10(120 / Math.max(fov, 1)));
    const hitMag = Math.min(8.6, 3 + 2.8 * Math.log10(120 / Math.max(fov, 1)));
    for (const s of cat.stars) {
      if (s.mag > hitMag) break; // sorted by magnitude
      if (s.mag > st.limMag + 0.3) break;
      const v = this.v;
      v[0] = cat.starPos[s.i * 3]; v[1] = cat.starPos[s.i * 3 + 1]; v[2] = cat.starPos[s.i * 3 + 2];
      const p = this.eq(view, sky, v, 0);
      if (!p) continue;
      this.hits.push([p[0], p[1], 9, s, 1 - s.mag * 0.1]);
      if (!st.layers.snames || s === sel || s.mag > labelMag || !(s.name || (fov < 40 && s.desig))) continue;
      const text = s.name || cat.prettyDesig(s.desig).split(' ')[0];
      g.globalAlpha = s.mag < 1 ? 1 : 0.85;
      this.label(text, p[0], p[1], s.name ? '400 12.5px Inter, sans-serif' : '14px "Instrument Serif", serif', C.star);
      g.globalAlpha = 1;
    }

    if (st.focus && !st.away) this.focusMarker(view, sky, st.focus);
    if (st.cover) this.hits = this.hits.filter(h => Math.hypot(h[0] - st.cover[0], h[1] - st.cover[1]) > st.cover[2]);
    for (const m of st.marks ?? []) this.worldMark(m);
    if (st.lock) this.lockMark(st.lock);
    if (st.away) return;
    if (sel && selPos) { this.hits.push([selPos.x, selPos.y, Math.max(12, selPos.r), sel, 3]); this.targetMarker(selPos, sel, cat); }
  }

  /** Names over a sky seen from somewhere else. rows: { x, y, r, text, obj, tone, ring } */
  roam(rows, reserved, lines, sel) {
    const g = this.g; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.W, this.H); this.boxes = (reserved ?? []).slice(); this.hits = []; this.cover = null; g.textBaseline = 'alphabetic';
    if (lines?.length) { g.strokeStyle = C.line; g.lineWidth = 1.1; g.beginPath(); for (const [x, y, X, Y] of lines) { const l = Math.hypot(X - x, Y - y), k = Math.min(0.32, 9 / l); if (l < 6 || l > this.W * 1.5) continue; g.moveTo(x + (X - x) * k, y + (Y - y) * k); g.lineTo(X - (X - x) * k, Y - (Y - y) * k); } g.stroke(); }
    if (sel) { g.strokeStyle = 'rgba(238, 226, 204, 0.8)'; g.lineWidth = 1.2; g.beginPath(); g.arc(sel.x, sel.y, Math.max(12, sel.r + 6), 0, Math.PI * 2); g.stroke(); this.label(sel.text, sel.x + Math.max(12, sel.r * 0.75), sel.y, '500 13px Inter, sans-serif', C.target, { dx: 7, dy: 4, force: true }); this.hits.push([sel.x, sel.y, Math.max(16, sel.r), sel.obj, 70]); }
    for (const m of rows) { if (m.big && rows.some(q => q !== m && q.told && Math.abs(q.x - m.x) < 130 && Math.abs(q.y - m.y) < 26)) continue; m.told = m.big; if (m.obj) this.hits.push([m.x, m.y, Math.max(12, m.r), m.obj, m.world ? 60 : 1]); if (sel && m.obj && m.obj === sel.obj) continue; if (m.world && m.r < 5) { g.strokeStyle = 'rgba(200, 214, 240, 0.4)'; g.lineWidth = 1; g.beginPath(); g.arc(m.x, m.y, 9, 0, Math.PI * 2); g.stroke(); } const q = Math.min(m.r, 200) * 0.72; this.label(m.text, m.x + (m.big ? 0 : Math.max(m.world ? 9 : 3, q)), m.y - (m.world ? Math.max(3, q) : 0), m.big ? 'italic 17px "Instrument Serif", serif' : '500 12.5px Inter, sans-serif', m.big ? 'rgba(214, 226, 250, 0.95)' : m.world ? 'rgba(226, 233, 248, 0.92)' : C[m.tone ?? 'star'], m.big ? { align: 'center', dy: -14 } : { dx: 5, dy: -2 }); }
  }
  /** A neighbor of the world being visited. */
  worldMark(m) {
    const x = m.x * this.W, y = m.y * this.H, g = this.g;
    this.hits.push([x, y, Math.max(16, m.r), m.obj, 60]);
    if (m.r < 5) { g.strokeStyle = 'rgba(200, 214, 240, 0.4)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.stroke(); }
    this.label(m.name, x + Math.max(9, Math.min(m.r, 200) * 0.72), y - Math.max(3, Math.min(m.r, 200) * 0.72), '500 12.5px Inter, sans-serif', 'rgba(226, 233, 248, 0.92)', { dx: 5, dy: -2, force: true });
  }
  /** What further zooming will head for. */
  lockMark(l) {
    const g = this.g, a = Math.min(1, (performance.now() - l.at) / 260), r = 15 + 14 * (1 - a) ** 2; g.strokeStyle = `rgba(238, 226, 204, ${(0.75 * a).toFixed(3)})`; g.lineWidth = 1.2; g.beginPath();
    for (let i = 0; i < 4; i++) { const t = i * Math.PI / 2 + Math.PI / 4; g.moveTo(l.x + Math.cos(t - 0.32) * r, l.y + Math.sin(t - 0.32) * r); g.arc(l.x, l.y, r, t - 0.32, t + 0.32); }
    g.stroke();
  }

  objScreen(view, sky, cat, o) {
    const v = this.dirOf(sky, cat, o);
    if (!v) return null;
    const s = this.eq(view, sky, v, 60, false);
    if (!s) return null;
    let r = 12;
    if (o.kind === 'planet' || o.kind === 'moon' || o.kind === 'sun') r = Math.max(12, sky.bodies[o.name].radiusDeg * view.pxPerDeg() + 8);
    if (o.kind === 'dso') r = Math.max(12, this.dsoSize(o, view) + 6);
    if (o.kind === 'constellation') r = 0;
    return { x: s[0], y: s[1], r, below: s[2] < 0 };
  }
  dirOf(sky, cat, o) {
    if (o.kind === 'star' && o.v) return o.v;
    if (o.kind === 'star') return [cat.starPos[o.i * 3], cat.starPos[o.i * 3 + 1], cat.starPos[o.i * 3 + 2]];
    if (o.kind === 'dso' || o.kind === 'constellation' || o.kind === 'point') return o.v;
    if (sky.bodies[o.name]) return sky.bodies[o.name].eqj;
    return null;
  }

  dsoSize(d, view) {
    const m = String(d.dim || '').match(/[\d.]+/);
    const arcmin = m ? parseFloat(m[0]) : 4;
    return Math.max(4, Math.min(220, arcmin / 60 * view.pxPerDeg() / 2));
  }
  dsoSymbol(x, y, d, r) {
    const g = this.g;
    g.strokeStyle = C.dso; g.lineWidth = 1;
    g.beginPath();
    const t = d.type;
    if (t === 'bh' || t === 'qso') { r = 6; g.strokeStyle = 'rgba(255, 214, 160, 0.95)'; g.arc(x, y, r * 0.55, 0, Math.PI * 2); g.moveTo(x - r * 1.5, y + r * 0.5); g.quadraticCurveTo(x, y + r * 1.1, x + r * 1.5, y - r * 0.5); }
    else if (t === 'ns') { g.strokeStyle = 'rgba(150, 200, 255, 0.95)'; g.arc(x, y, 2.2, 0, Math.PI * 2); g.moveTo(x + 2.8, y - 4); g.lineTo(x + 5.4, y - 8); g.moveTo(x - 2.8, y + 4); g.lineTo(x - 5.4, y + 8); }
    else if (t === 'lens') { r = Math.max(7, r); g.strokeStyle = 'rgba(170, 196, 255, 0.95)'; g.arc(x, y, r, -0.5, 1.4); g.moveTo(x + Math.cos(2.4) * r, y + Math.sin(2.4) * r); g.arc(x, y, r, 2.4, 4.6); g.moveTo(x + 1.5, y); g.arc(x, y, 1.5, 0, Math.PI * 2); }
    else if (t === 'oc' || t === 'as') { g.setLineDash([2, 2.5]); g.arc(x, y, r, 0, Math.PI * 2); }
    else if (t === 'gc') { g.arc(x, y, r, 0, Math.PI * 2); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); }
    else if (['s', 'e', 'g', 'i', 's0', 'sd', 'gg'].includes(t)) { g.setLineDash([5, 3]); g.arc(x, y, r, 0, Math.PI * 2); } // no position angles in the catalog, so no implied orientation
    else if (t === 'pn') { g.arc(x, y, r * 0.6, 0, Math.PI * 2); g.moveTo(x + r, y); g.lineTo(x + r * 0.6, y); g.moveTo(x - r, y); g.lineTo(x - r * 0.6, y); }
    else g.rect(x - r, y - r, r * 2, r * 2);
    g.stroke(); g.setLineDash([]);
  }

  figures(view, sky, cat, fov) {
    const g = this.g;
    g.strokeStyle = C.line; g.lineWidth = fov > 120 ? 0.9 : 1.1;
    g.beginPath();
    const a = new Float64Array(3), b = new Float64Array(3), h = new Float64Array(3);
    const pts = [];
    for (const c of cat.constellations) {
      // cheap cull by label direction
      const ch = sky.toHor(c.v, h);
      const p = view.project(ch, this.p);
      if (p[2] < Math.cos(Math.min(179, view.reach() + 40) * DEG)) continue;
      for (const seg of c.lines) {
        for (let i = 0; i < seg.length - 1; i++) {
          vecFromRaDec(seg[i][0], seg[i][1], a); vecFromRaDec(seg[i + 1][0], seg[i + 1][1], b);
          const ang = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
          // shorten each end so lines do not run through the stars themselves
          const gap = Math.min(0.32, 9 / view.pxPerDeg() * DEG / Math.max(ang, 1e-6));
          const steps = Math.max(1, Math.ceil(ang * RAD / 3));
          pts.length = 0;
          for (let k = 0; k <= steps; k++) {
            const t = gap + (1 - 2 * gap) * (k / steps);
            const s0 = Math.sin((1 - t) * ang) / Math.sin(ang), s1 = Math.sin(t * ang) / Math.sin(ang);
            const v = [a[0] * s0 + b[0] * s1, a[1] * s0 + b[1] * s1, a[2] * s0 + b[2] * s1];
            pts.push(sky.toHor(v, new Float64Array(3)));
          }
          if (gap < 0.5) this.strokeHor(view, pts);
        }
      }
    }
    g.stroke();
  }

  horizon(view) {
    const g = this.g, pts = [];
    for (let az = 0; az <= 360; az += 2) pts.push(horFromAzAlt(az, 0));
    const was = this.ground; this.ground = false;
    g.strokeStyle = C.horizon; g.lineWidth = 1; g.beginPath(); this.strokeHor(view, pts); g.stroke();
    this.ground = was;
    for (let i = 0; i < 16; i++) {
      const az = i * 22.5, major = i % 4 === 0, mid = i % 2 === 0;
      if (!mid && view.fov > 100) continue;
      const p = view.project(horFromAzAlt(az, 0), this.p);
      if (p[2] < -0.3 || p[0] < -20 || p[0] > this.W + 20 || p[1] < -20 || p[1] > this.H + 20) continue;
      g.strokeStyle = C.horizon; g.beginPath(); g.moveTo(p[0], p[1] - (major ? 7 : 4)); g.lineTo(p[0], p[1]); g.stroke();
      this.label(COMPASS[i], p[0], p[1] + (major ? 18 : 15), major ? '600 13px Inter, sans-serif' : '600 11px Inter, sans-serif', major ? C.cardinal : 'rgba(196,206,224,0.6)', { align: 'center', dy: 0, force: true });
    }
  }

  gridStep(fov) {
    return fov > 120 ? 30 : fov > 60 ? 15 : fov > 25 ? 10 : fov > 10 ? 5 : fov > 4 ? 2 : fov > 1.5 ? 1 : fov > 0.6 ? 0.5 : fov > 0.25 ? 0.25 : 0.1;
  }


  jupiterMoons(view, sky, sel) {
    const g = this.g;
    for (const m of sky.jupiterMoons()) {
      const s = this.eq(view, sky, m.eqj, 0);
      if (!s) continue;
      g.fillStyle = m.farSide ? 'rgba(236,230,218,0.55)' : 'rgba(236,230,218,0.95)';
      g.beginPath(); g.arc(s[0], s[1], 1.8, 0, Math.PI * 2); g.fill();
      this.label(m.name, s[0], s[1], '500 11px Inter, sans-serif', 'rgba(236,230,218,0.75)', { dx: 5, dy: -5 });
    }
  }

  targetMarker(p, o, cat) {
    const g = this.g, r = p.r;
    if (r > 0) {
      g.strokeStyle = C.target; g.lineWidth = 1.5;
      const k = Math.min(10, r * 0.6);
      g.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.moveTo(p.x + sx * r, p.y + sy * (r - k)); g.lineTo(p.x + sx * r, p.y + sy * r); g.lineTo(p.x + sx * (r - k), p.y + sy * r);
      }
      g.stroke();
    }
    const name = o.kind === 'star' ? cat.starLabel(o) : o.kind === 'dso' ? (o.extra && !o.inside && !/^NGC/.test(o.id) ? o.id : o.name || o.id) : o.name;
    this.label(name, p.x, p.y + Math.max(r, 6) + 16, '19px "Instrument Serif", serif', C.target, { align: 'center', dy: 0, force: true });
    if (p.below) this.label('below the horizon', p.x, p.y + Math.max(r, 6) + 31, '500 11px Inter, sans-serif', 'rgba(238,226,204,0.75)', { align: 'center', dy: 0, force: true });
  }

  focusMarker(view, sky, f) {
    // event focus, e.g. a meteor shower radiant
    const s = this.eq(view, sky, f.v, 0, false);
    if (!s) return;
    const g = this.g;
    g.strokeStyle = 'rgba(238,226,204,0.8)'; g.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      g.beginPath(); g.moveTo(s[0] + Math.cos(a) * 10, s[1] + Math.sin(a) * 10); g.lineTo(s[0] + Math.cos(a) * (i % 3 ? 22 : 30), s[1] + Math.sin(a) * (i % 3 ? 22 : 30)); g.stroke();
    }
    this.label(f.label, s[0], s[1] + 46, '500 12px Inter, sans-serif', C.target, { align: 'center', dy: 0, force: true });
  }

  /** Nearest pickable object to a screen point. */
  pick(x, y) {
    let best = null, bestScore = Infinity;
    for (const [hx, hy, r, obj, pri] of this.hits) {
      const d = Math.hypot(hx - x, hy - y);
      if (d > Math.max(r, 14)) continue;
      const score = d - pri * 3;
      if (score < bestScore) { bestScore = score; best = obj; }
    }
    return best;
  }
}

const fmtNum = n => (Math.abs(n - Math.round(n)) < 1e-6 ? String(Math.round(n)) : n.toFixed(2).replace(/0+$/, ''));
export { fmtAngle };
