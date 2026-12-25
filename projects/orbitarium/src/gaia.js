// The faint sky, streamed as it is needed: real stars from Gaia DR3 (down to magnitude 20.5) and
// real galaxies from HyperLEDA, fetched in small squares around the view. Each level adds only
// stars fainter than the one before, so nothing is drawn twice.
import { DEG, vecFromRaDec } from './astro.js?v=ca9a40051e';

const SERVER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv';
const LEVELS = [
  { size: 15, from: 8.4, to: 11, file: true }, { size: 1, from: 11, to: 13.5 }, { size: 0.25, from: 13.5, to: 16.5 }, { size: 0.08, from: 16.5, to: 20.5 },
];
const GALAXIES = { size: 2, galaxies: true };
const MOST = 6, KEEP = 160;

export class Gaia {
  /** place(...): hands a finished square to the GPU. drop(set): takes it back. */
  constructor({ place, drop }) { Object.assign(this, { place, drop, tiles: new Map(), busy: 0, rest: 0, fails: 0 }); }

  /** Which squares does the view need? e: view direction (EQJ). reach: angular radius of the view, degrees. */
  want(e, reach, limit) {
    const now = performance.now(), shown = [], queue = [];
    const dec = Math.asin(e[2]) / DEG, ra = (Math.atan2(e[1], e[0]) / DEG + 360) % 360;
    for (const L of [...LEVELS, GALAXIES]) {
      if (L.galaxies ? reach > 2.6 : limit < L.from + 0.3 || reach > (L.file ? 24 : L.size * 2.1)) continue;
      const lo = Math.floor((Math.max(-89.99, dec - reach) + 90) / L.size), hi = Math.floor((Math.min(89.99, dec + reach) + 90) / L.size);
      for (let j = lo; j <= hi; j++) {
        const mid = (j + 0.5) * L.size - 90, n = Math.max(1, Math.round(360 * Math.cos(mid * DEG) / L.size)), w = 360 / n;
        const half = Math.min(180, reach / Math.max(0.02, Math.cos(Math.min(89, Math.abs(dec) + reach) * DEG)));
        const a = Math.floor((ra - half) / w), b = Math.min(a + n - 1, Math.floor((ra + half) / w));
        for (let i = a; i <= b; i++) {
          const k = ((i % n) + n) % n, key = `${L.galaxies ? 'g' : L.from}/${j}/${k}`;
          const t = this.tiles.get(key);
          if (t) { t.seen = now; if (t.set) shown.push(t); if (!t.failed || now < t.failed) continue; }
          const c = vecFromRaDec((k + 0.5) * w, mid);
          queue.push({ key, L, j, k, ra: (k + 0.5) * w, dec: mid, w, far: c[0] * e[0] + c[1] * e[1] + c[2] * e[2] });
        }
      }
    }
    queue.sort((p, q) => q.far - p.far);
    // Ask only once the view has come to rest: a square skimmed past is a wasted question.
    const still = this.last && (e[0] - this.last[0]) ** 2 + (e[1] - this.last[1]) ** 2 + (e[2] - this.last[2]) ** 2 < (reach * DEG * 0.02) ** 2 && Math.abs(reach / this.was - 1) < 0.04;
    this.last = e; this.was = reach;
    for (const q of queue) if (this.busy < MOST && (q.L.file || (still && navigator.onLine && now > this.rest))) this.fetch(q);
    if (this.tiles.size > KEEP) for (const [key, t] of this.tiles) if (!t.loading && now - t.seen > 20000) { if (t.set) this.drop(t.set); this.tiles.delete(key); }
    this.shown = shown;
    return shown;
  }

  async fetch({ key, L, j, k, ra, dec, w }) {
    const t = { loading: true, seen: performance.now(), galaxies: !!L.galaxies };
    this.tiles.set(key, t); this.busy++;
    const s = L.size, wide = Math.min(360, w * Math.cos(Math.max(0, Math.abs(dec) - s / 2) * DEG)) * 60 * 1.02, at = `${ra.toFixed(5)}${dec < 0 ? '-' : '%2B'}${Math.abs(dec).toFixed(5)}`;
    const q = L.galaxies ? `-source=VII/237/pgc&-c=${at}&-c.bm=${wide.toFixed(2)}/${s * 61}&-out=PGC,RAJ2000,DEJ2000,MType,logD25,logR25,PA&-out.max=1500`
      : `-source=I/355/gaiadr3&-c=${at}&-c.bm=${wide.toFixed(3)}/${(s * 61).toFixed(3)}&Gmag=${L.from}..${L.to}&-out=RA_ICRS,DE_ICRS,Gmag,BP-RP&-out.max=6000`;
    try {
      if (L.file) {
        const res = await fetch(`data/gaia/${j}-${k}.bin`); if (!res.ok) throw new Error(res.status);
        const d = new DataView(await res.arrayBuffer()), n = d.byteLength / 6, extra = new Float32Array(n);
        t.pos = new Float32Array(n * 3); t.mag = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          t.pos.set(vecFromRaDec((k + d.getUint16(i * 6, true) / 65535) * w, (j + d.getUint16(i * 6 + 2, true) / 65535) * L.size - 90), i * 3);
          t.mag[i] = 8.4 + d.getUint8(i * 6 + 4) / 255 * 2.6; extra[i] = (d.getUint8(i * 6 + 5) / 50 - 0.5) * 0.8;
        }
        t.set = this.place(t.pos, t.mag, extra, false); t.born = performance.now();
        return;
      }
      const res = await fetch(`${SERVER}?${q}`, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(res.status);
      const rows = (await res.text()).split('\n').filter(l => l && l[0] !== '#').slice(3).map(l => l.split('\t'));
      const pos = [], mag = [], extra = [];
      const inside = (a, d) => Math.abs(((a - ra + 540) % 360) - 180) <= w / 2 && Math.abs(d - dec) <= s / 2;
      for (const c of rows) {
        if (L.galaxies) {
          const [h, m, x] = c[1].trim().split(' ').map(Number), [d, dm, dx] = c[2].trim().replace(/^[+-]/, '').split(' ').map(Number);
          const a = (h + m / 60 + x / 3600) * 15, b = (d + dm / 60 + (dx || 0) / 3600) * (c[2].trim()[0] === '-' ? -1 : 1);
          if (!inside(a, b) || !+c[4]) continue;
          pos.push(...vecFromRaDec(a, b)); mag.push(10 ** +c[4] * 0.05 / 60 * DEG);     // radius, radians
          extra.push(Math.min(1, 10 ** -(+c[5] || 0)), (+c[6] || 0) * DEG, /^E|^S0/.test(c[3].trim()) ? 0 : 1);
        } else {
          const a = +c[0], b = +c[1];
          if (!inside(a, b) || !c[2].trim()) continue;
          const v = vecFromRaDec(a, b);
          pos.push(...v); mag.push(+c[2]); extra.push(c[3].trim() ? +c[3] * 0.8 : 0.7);
        }
      }
      t.pos = new Float32Array(pos); t.mag = new Float32Array(mag);
      if (mag.length) t.set = this.place(t.pos, t.mag, new Float32Array(extra), t.galaxies);
      t.born = performance.now(); this.fails = 0;
    } catch {
      t.failed = performance.now() + 30000;
      if (++this.fails >= 4) this.rest = performance.now() + Math.min(120000, 8000 * this.fails);
    } finally { t.loading = false; this.busy--; }
  }

  /** The streamed star or galaxy closest to a direction. radius in radians. */
  pick(e, radius) {
    let best = null, near = radius * radius;
    for (const t of this.shown ?? []) for (let i = 0; i < t.mag.length; i++) {
      const x = t.pos[i * 3] - e[0], y = t.pos[i * 3 + 1] - e[1], z = t.pos[i * 3 + 2] - e[2], d = x * x + y * y + z * z;
      if (d < near) { near = d; best = { v: [t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2]], galaxy: t.galaxies, obj: t.objs?.[i] }; }
    }
    return best;
  }
}
