// Catalog: bundled stars / constellations / deep-sky objects plus the Solar System bodies,
// with a small search index over common names and catalog identifiers.
import { vecFromRaDec, BODIES } from './astro.js?v=8054998e71';

const GREEK = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ι: 'iota',
  κ: 'kappa', λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', ο: 'omicron', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau',
  υ: 'upsilon', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega',
};
export const DSO_TYPES = {
  gg: 'Galaxy group', g: 'Galaxy', s: 'Spiral galaxy', s0: 'Lenticular galaxy', sd: 'Dwarf spheroidal galaxy',
  i: 'Irregular galaxy', e: 'Elliptical galaxy', oc: 'Open cluster', gc: 'Globular cluster', dn: 'Dark nebula',
  bn: 'Bright nebula', sfr: 'Star-forming region', rn: 'Reflection nebula', en: 'Emission nebula',
  pn: 'Planetary nebula', snr: 'Supernova remnant', pos: 'Reference direction', ds: 'Double star', as: 'Asterism', '**': 'Double star', '*': 'Star',
};
const BODY_KIND = { Sun: 'Star · our Sun', Moon: 'Natural satellite', Mercury: 'Planet', Venus: 'Planet', Mars: 'Planet', Jupiter: 'Planet', Saturn: 'Planet', Uranus: 'Planet', Neptune: 'Planet' };

const norm = s => s.normalize('NFKD').toLowerCase()
  .replace(/[αβγδεζηθικλμνξοπρστυφχψω]/g, c => GREEK[c] + ' ')
  .replace(/[̀-ͯ]/g, '').replace(/[  ]/g, ' ')
  .replace(/[^a-z0-9+\-. ]/g, ' ').replace(/\s+/g, ' ').trim();

export class Catalog {
  async load(url, onProgress) {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`Star catalog request failed (HTTP ${res.status}).`);
    const data = await res.json();
    if (!data || !Array.isArray(data.stars) || data.stars.length < 1000) throw new Error('Star catalog file is incomplete.');
    onProgress?.('Indexing constellations');
    this.meta = data.meta;
    this.build(data);
    return this;
  }

  build(data) {
    const conNames = {};
    this.constellations = data.constellations.map(([id, name, gen, ra, dec, rank, lines]) => {
      conNames[id] = name;
      return { kind: 'constellation', id, name, gen, ra, dec, rank, lines, v: vecFromRaDec(ra, dec) };
    });
    this.conNames = conNames;

    const n = data.stars.length;
    this.starPos = new Float32Array(n * 3);
    this.starMag = new Float32Array(n);
    this.starBV = new Float32Array(n);
    this.stars = new Array(n);
    const v = new Float64Array(3);
    data.stars.forEach(([ra, dec, mag, bv, hip], i) => {
      vecFromRaDec(ra, dec, v);
      this.starPos.set(v, i * 3);
      this.starMag[i] = mag; this.starBV[i] = bv;
      const nm = data.names[hip];
      this.stars[i] = { kind: 'star', i, hip, ra, dec, mag, bv, name: nm ? nm[0] : '', desig: nm ? nm[1] : '' };
    });

    this.dsos = data.dsos.map(([id, name, type, ra, dec, mag, dim, alt]) => ({
      kind: 'dso', id, name, type, typeName: DSO_TYPES[type] || 'Deep-sky object', ra, dec,
      mag: mag > 90 ? null : mag, dim, alt, v: vecFromRaDec(ra, dec),
    }));

    this.bodies = BODIES.map(b => ({ kind: b === 'Sun' ? 'sun' : b === 'Moon' ? 'moon' : 'planet', id: b, name: b, typeName: BODY_KIND[b] }));
    this.milkyway = data.milkyway;
    this.buildIndex();
  }

  buildIndex() {
    const idx = [];
    const add = (key, obj, label, weight = 0) => { if (key) idx.push({ k: norm(key), obj, label, w: weight }); };
    for (const b of this.bodies) add(b.name, b, b.name, 30);
    add('Luna', this.bodies[1], 'Moon', 0);
    for (const c of this.constellations) { add(c.name, c, c.name, 12); add(c.id, c, c.name, 4); add(c.gen, c, c.name, 2); }
    for (const s of this.stars) {
      const label = s.name || s.desig || `HIP ${s.hip}`;
      if (s.name) add(s.name, s, label, 20 - s.mag);
      if (s.desig) {
        const [sym, con] = s.desig.split(' ');
        add(s.desig, s, label, 8 - s.mag);
        if (con && this.conNames[con]) add(`${sym} ${this.genOf(con)}`, s, label, 6 - s.mag);
      }
      add(`HIP ${s.hip}`, s, label, -4);
    }
    for (const d of this.dsos) {
      const label = d.name ? `${d.id} · ${d.name}` : d.id;
      add(d.id, d, label, 10);
      add(d.id.replace(' ', ''), d, label, 10);
      if (d.name) add(d.name, d, label, 14);
      if (d.alt) { add(d.alt, d, label, 6); add(d.alt.replace(' ', ''), d, label, 6); }
    }
    this.index = idx;
  }

  genOf(con) { const c = this.constellations.find(x => x.id === con); return c ? c.gen : con; }

  search(q, limit = 9) {
    const n = norm(q);
    if (!n) return [];
    const out = new Map();
    for (const e of this.index) {
      let score = -1;
      if (e.k === n) score = 100;
      else if (e.k.startsWith(n)) score = 70 - (e.k.length - n.length) * 0.5;
      else if (n.length >= 3 && e.k.includes(' ' + n)) score = 45;
      else if (n.length >= 3 && e.k.includes(n)) score = 30;
      if (score < 0) continue;
      score += e.w;
      const prev = out.get(e.obj);
      if (!prev || prev.score < score) out.set(e.obj, { obj: e.obj, label: e.label, score });
    }
    return [...out.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }

  starLabel(s) { return s.name || (s.desig ? this.prettyDesig(s.desig) : `HIP ${s.hip}`); }
  prettyDesig(desig) { const [sym, con] = desig.split(' '); return con ? `${sym} ${this.genOf(con)}` : desig; }
}
