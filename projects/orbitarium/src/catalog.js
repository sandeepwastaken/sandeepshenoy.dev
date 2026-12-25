// Catalog: bundled stars / constellations / deep-sky objects plus the Solar System bodies,
// with a small search index over common names and catalog identifiers.
import { bangs } from './bangs.js?v=a8962b391b';
import { wonders } from './wonders.js?v=b7e18dd681';
import { vecFromRaDec, BODIES } from './astro.js?v=8054998e71';
import { linear } from './physics.js?v=6eb61a9070';
import { named, called } from './endless.js?v=8ec3379857';
import { Fuzzy } from './fuzzy.js?v=ac8e7aefb1';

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
  bh: 'Black hole', ns: 'Neutron star', qso: 'Quasar', lens: 'Gravitational lens', won: 'Wonder',
};
const BODY_KIND = { Sun: 'Star · our Sun', Moon: 'Natural satellite', Mercury: 'Planet', Venus: 'Planet', Mars: 'Planet', Jupiter: 'Planet', Saturn: 'Planet', Uranus: 'Planet', Neptune: 'Planet' };

const norm = s => s.normalize('NFKD').toLowerCase().replace(/['’‘ʻ]/g, '')
  .replace(/[αβγδεζηθικλμνξοπρστυφχψω]/g, c => GREEK[c] + ' ')
  .replace(/[̀-ͯ]/g, '').replace(/[  ]/g, ' ')
  .replace(/[^a-z0-9+\-. ]/g, ' ').replace(/\s+/g, ' ').trim();

// Names, place, magnitude, color, distance (parsecs), spectrum, [Suns wide, temperature, Suns heavy], what is told of it.
const RECORDS = [
  [['Stephenson 2-18', 'Stephenson 2 DFK 1', 'St2-18', 'RSGC2-18', 'Stephenson', 'Largest star', 'Biggest star'], 279.76, -6.08625, 15.3, 2, 5800, 'M6I', [1840, 3200, 20], 'Perhaps the largest star known. It was long put at 2,150 Suns wide, and newer work says about 1,840. Its distance is uncertain, so its size is too.', 'G'],
  [['WOH G64', 'The Monster Star'], 73.79385, -68.34167, 17.7, 2, 50000, 'M5I', [1540, 3400, 25], 'The largest star known in the Large Magellanic Cloud, a small galaxy beside ours.'],
  [['UY Scuti', 'UY Sct'], 276.9022, -12.46636, 11.2, 2, 1780, 'M4Ia', [909, 3550, 8], 'For years it was called the largest star of all, at 1,700 Suns wide. A better distance made it about half that.'],
  [['NML Cygni', 'NML Cyg'], 311.60641, 40.11652, 16.6, 2, 1610, 'M6I', [1183, 3834, 25], 'One of the largest stars known, hidden in dust that it blew off itself.'],
  [['VX Sagittarii', 'VX Sgr'], 272.01685, -22.22406, 9, 2, 1560, 'M4Ia', [1350, 3150, 12], 'One of the largest stars known. It swells, shrinks and changes in brightness over two years.'],
  [['KW Sagittarii', 'KW Sgr'], 268.00303, -28.02238, 9.4, 2, 2400, 'M4Ia', [1009, 3720, 20], 'One of the largest stars known.'],
  [['WR 102', 'Hottest star'], 266.44809, -26.17411, 14.1, -0.3, 2900, 'WO2', [0.52, 200000, 16.1], 'The hottest star known, the bare core of a giant that has blown away everything else.'],
  [['R136a1', 'Heaviest star'], 84.67663, -69.10081, 12.2, -0.3, 49970, 'WN5h', [42.7, 46000, 215], 'The heaviest star known, about 200 times the Sun, in the Tarantula Nebula. Estimates run from 197 to 291.'],
  [["Tabby's Star", "Boyajian's Star", 'KIC 8462852'], 301.56439, 44.45689, 11.7, 0.5, 451, 'F3V', [1.58, 6750, 1.43], 'It dims by up to a fifth at odd times. Uneven dust around it is the likeliest reason.'],
  [['2MASS J0523-1403', 'Smallest star'], 80.90927, -14.05056, 21.1, 2, 12.7, 'L2.5V', [0.116, 1939, 0.075], 'About as small and cool as a star can be. Any lighter and it could not keep burning.'],
];
// Already in the catalogue, but with a distance or a story worth more than Hipparcos could give: number, parsecs, story, names.
const WEIGHED = [
  [35793, 1170, 'One of the largest stars known, throwing off clouds of dust in huge bursts.', ['VY Canis Majoris', 'VY CMa']], [84071, 2260, 'One of the largest stars known.', ['AH Scorpii', 'AH Sco']],
  [107259, 641, 'One of the largest stars visible to the eye, and one of the reddest.', ['Mu Cephei']], [110504, 3400, 'One of the largest stars known. In 2022 a cloud of its own dust dimmed it to a third of its light.', ['RW Cephei', 'RW Cep']],
  [76976, 0, 'One of the oldest stars known, formed when the universe was very young.', ['Methuselah Star', 'HD 140283']],
];
const SPELLED = { alf: 'Alpha', bet: 'Beta', gam: 'Gamma', del: 'Delta', eps: 'Epsilon', zet: 'Zeta', eta: 'Eta', tet: 'Theta', iot: 'Iota', kap: 'Kappa', lam: 'Lambda', mu: 'Mu', nu: 'Nu', xi: 'Xi', ksi: 'Xi', omi: 'Omicron', pi: 'Pi', rho: 'Rho', sig: 'Sigma', tau: 'Tau', ups: 'Upsilon', phi: 'Phi', chi: 'Chi', psi: 'Psi', ome: 'Omega' };
export class Catalog {
  /** The 61,816 stars of HYG 4.1 to magnitude 8.5, with distances and spectra. */
  addDepth(s) {
    const known = new Map(this.stars.map(o => [o.hip, o]));
    for (let i = 0; i < s.x.length; i++) {
      const d = Math.hypot(s.x[i], s.y[i], s.z[i]), hip = s.hip[i], old = hip && known.get(hip);
      if (old) { old.dist = d; old.spect = s.spectra[s.sp[i]]; continue; }
      const v = [s.x[i] / d, s.y[i] / d, s.z[i] / d];
      if (s.mag[i] < 605 && this.stars.some(o => Math.abs(o.mag - s.mag[i] / 100) < 0.6 && this.near(o.i, v))) continue;    // the second star of a pair drawn as one
      this.extra.push({ kind: 'star', i: this.stars.length + this.extra.length, hip, ra: 0, dec: 0, mag: s.mag[i] / 100, bv: s.bv[i] / 1000, name: '', desig: '', dist: d, spect: s.spectra[s.sp[i]], v });
    }
    const all = this.stars.concat(this.extra).sort((a, b) => a.mag - b.mag), n = all.length;
    const pos = new Float32Array(n * 3), mag = new Float32Array(n), bv = new Float32Array(n);
    all.forEach((o, i) => { pos.set(o.v ?? this.starPos.subarray(o.i * 3, o.i * 3 + 3), i * 3); mag[i] = o.mag; bv[i] = o.bv; });
    all.forEach((o, i) => { o.i = i; if (o.v) { o.ra = (Math.atan2(o.v[1], o.v[0]) * 180 / Math.PI + 360) % 360; o.dec = Math.asin(o.v[2]) * 180 / Math.PI; } delete o.v; });
    Object.assign(this, { stars: all, starPos: pos, starMag: mag, starBV: bv, extra: [] });
    this.byHip = new Map(all.filter(o => o.hip).map(o => [o.hip, o]));
  }
  /** The same unlisted thing twice is one thing. */
  unlisted(o) { if (!o) return null; const k = o.id ?? o.i, was = this.grown.get(k); if (was) return was; if (this.grown.size > 400) this.grown.delete(this.grown.keys().next().value); this.grown.set(k, o); return o; }
  grown = new Map();
  made = new Set();
  /** The star of this catalogue that is a given member of a system, if it is here on its own. */
  standing(label, s) {
    const r = s.rows.find(r => r.r[0] === label); if (r ? !(r.sep > 1.5) || r.pa === null : s.rows.every(q => q.l[0] !== label || !/^A/.test(label))) return null; const t = (r?.pa ?? 0) * Math.PI / 180, d = (r?.sep ?? 0) / 3600, dec = s.dec + d * Math.cos(t), c = Math.cos(dec * Math.PI / 180), ra = s.ra + d * Math.sin(t) / c; let best = 3 / 3600, at = null;
    for (const o of this.stars) { const y = Math.abs(o.dec - dec); if (y > best) continue; const x = Math.abs(o.ra - ra) * c; if (x > best) continue; const far = Math.hypot(x, y); if (far < best && !(r && r.mag !== null && Math.abs(o.mag - r.mag) > 1)) { best = far; at = o; } } return at;
  }
  near(i, v) { return this.starPos[i * 3] * v[0] + this.starPos[i * 3 + 1] * v[1] + this.starPos[i * 3 + 2] * v[2] > 0.9999985; }
  addDeep({ more, facts, also = {} }) {
    for (const [id, name, type, ra, dec, mag, dim, alt] of more) this.dsos.push({ kind: 'dso', id, name, type, typeName: DSO_TYPES[type], ra, dec, mag: mag > 90 ? null : mag, dim, alt, v: vecFromRaDec(ra, dec), extra: true, lots: this.dsos.length >= 155 });
    for (const d of this.dsos) { d.deep = facts[d.id] ?? null; d.also = also[d.id]; }
    this.dsos = this.dsos.filter(d => d.id !== 'GC');
    this.wonders = [...wonders(this), ...bangs()]; const veil = this.dsos.find(d => d.id === 'NGC 6960'); if (veil?.deep) veil.deep.what = 'loop';      // no pulsar was left there, only the wave
    this.buildIndex();
  }
  /** Black holes: the weighed and the nearby as drawn objects, then the bright quasars, a few thousand at a time so nothing stutters. */
  async addHoles({ near, far }, heartOf) {
    const pause = () => new Promise(r => setTimeout(r)), add = (k, obj, label, w) => this.index.push({ k: norm(k), obj, label, w });
    const galaxies = this.dsos.filter(d => /^(s|e|i|sd|s0|g)$/.test(d.type)), close = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const heart = (d, names = []) => {
      const h = heartOf(d); if (!h?.deep) return !!h?.known;
      const label = `${d.name || d.id}’s black hole`;
      for (const n of new Set([`${d.id}*`, `${d.id.replace(' ', '')}*`, `${d.id} black hole`, h.id, label, ...(d.name ? [`${d.name} black hole`] : []), ...names])) add(n, h, label, 1);
      return true;
    };
    for (const d of galaxies) heart(d);
    this.holes = [];
    // Loud in radio because of their jets: the Cambridge and Parkes surveys found them that way.
    const LOUD = /^(3C|4C|PKS|B2|B3|S[345] |TXS|87GB|Cygnus A|NGC (315|383|1275|4261|4374|6251|7052)\b|V1487 Aql|Cyg X-1)/;
    for (const [id, name, type, ra, dec, mag, alt, deep] of near) {
      if (LOUD.test(id) && !deep.jet && !deep.dark) deep.jet = 0.8;
      const v = vecFromRaDec(ra, dec), host = id.endsWith('*') && galaxies.find(d => close(d.v, v) > 0.9999999 - 4e-7);
      if (host && heart(host, [id, ...alt])) continue;
      const o = { kind: 'dso', id, name, type, typeName: DSO_TYPES[type], ra, dec, mag, dim: '', alt: '', also: alt, v, extra: true, hole: true, deep: { ...deep, foreign: deep.z ? 1 : 0 } };
      this.holes.push(o); add(id, o, id, 9); for (const a of alt) add(a, o, `${id} · ${a}`, 7);
      if (id.endsWith('*')) add(`${id} black hole`, o, id, 6);
    }
    const names = far.n.split('\n'), n = names.length, pos = this.farPos = new Float32Array(n * 3); this.far = [];
    const KIND = { Q: 'Quasar', B: 'Blazar', A: 'Active galaxy', N: 'Active galaxy', K: 'Active galaxy', R: 'Radio galaxy' };
    for (let i = 0; i < n; i++) {
      const ra = far.ra[i] / 1e4, dec = far.dec[i] / 1e4, v = vecFromRaDec(ra, dec), z = far.z[i] / 1e3, t = far.k[i], w = far.w[i]; pos.set(v, i * 3);
      const o = { kind: 'dso', id: names[i], name: '', type: 'qso', typeName: KIND[t], ra, dec, mag: far.m[i] / 10, dim: '', alt: '', v, extra: true, hole: true, found: 'Milliquas',
        deep: { z, mass: w ? 10 ** (w / 100) : null, guess: w ? 'from its spectrum; could be off threefold' : null, typical: /[QB]/.test(t) ? 5e8 : 4e7, hot: 9000 + i * 37 % 5000, foreign: 1, ...(/[BR]/.test(t) || LOUD.test(names[i]) ? { jet: 0.9 } : {}), ...(t === 'B' ? { tilt: 4 + i % 5 } : {}) } };
      this.far.push(o); this.index.push({ k: norm(names[i]), obj: o, label: names[i], w: -6 });
      if (i % 2500 === 2499) await pause();
    }
  }
  /** Neutron stars: the famous ones by name, the rest by number. */
  addPulsars(d) {
    const names = d.n.split('\n'), other = d.j.split('\n'), KIND = { M: 'Magnetar', X: 'Neutron star', R: 'Pulsar', P: 'Pulsar' };
    this.pulsars = names.map((n, i) => {
      const f = d.top[i], ra = d.ra[i] / 1e4, dec = d.dec[i] / 1e4, psr = `PSR ${n}`, far = d.pc[i] || null, facts = f?.[3] ?? {};
      const o = { kind: 'dso', id: f?.[0] ?? psr, name: f?.[1] ?? '', type: 'ns', typeName: KIND[d.k[i]], ra, dec, mag: null, dim: '', alt: '', v: vecFromRaDec(ra, dec), extra: true, star: true, top: !!f,
        deep: { p: d.p[i], pd: d.d[i], pc: far ?? 5000, lost: !far, sort: d.k[i], in: d.in[i], psr, ...facts } };
      const add = (k, label, w) => this.index.push({ k: norm(k), obj: o, label, w }), w = f ? 9 : -5;
      add(o.id, o.id, w); for (const a of new Set([psr, n, ...(other[i] ? [`PSR ${other[i]}`, other[i]] : []), ...(f?.[2] ?? [])])) if (a !== o.id) add(a, f ? `${o.id} · ${a}` : a.startsWith('PSR') ? a : `PSR ${a}`, f ? w - 1 : w);
      return o;
    });
  }
  /** For the search box: exact matches first, then names that come close. near: how good the best guess is, when nothing matches exactly. */
  suggest(q, limit = 8) {
    const sure = this.search(q, limit), seen = new Set(sure.map(r => r.obj)); let near = 0;
    if (sure.length < limit) {
      if (this.fuzzy?.size !== this.index.length) this.fuzzy = new Fuzzy(this.index, norm);
      // Next to good matches, only near misses worth a glance.
      const strong = sure[0]?.score >= 60;
      for (const r of this.fuzzy.search(q, limit)) { if (!sure.length) near = Math.max(near, r.quality); if (seen.has(r.obj) || strong && r.quality < 0.68) continue; seen.add(r.obj); sure.push({ ...r, close: true }); if (sure.length >= limit) break; }
    }
    // A slip in a real name can happen to spell something nobody has listed.
    const near_ = sure[0]?.made && !/\d|-|^umbra /i.test(q) ? sure.findIndex(r => r.close && r.quality > 0.78) : -1; if (near_ > 0) sure.unshift(...sure.splice(near_, 1));
    // A planet's letter after a star's name that was not quite right.
    const at = near && norm(q).match(/^(.*\d) ?([b-n])$/), host = at && this.familyOf && this.fuzzy.search(at[1], 3).find(r => r.obj.kind === 'star' && r.quality > 0.75), world = host && this.familyOf(host.obj, at[2]);
    if (world && !seen.has(world)) { sure.unshift({ obj: world, label: world.name, quality: host.quality, close: true }); near = host.quality; }
    return { list: sure.slice(0, limit), near };
  }
  /** Stars known to have planets. The faint ones join the sky, so that they can be found and visited. */
  addHosts({ methods, hosts }) {
    this.methods = methods; this.hosts = new Map(); this.faint = [];
    for (const h of hosts) {
      if (h.n === 'KOI-351') h.n = 'Kepler-90';
      // The archive shortens names: "Proxima Cen", "55 Cnc", "ups And". They are found by either, and shown in full.
      const short = h.n, cut = short.match(/^(.+) ([A-Z][A-Za-z]{2})( [A-D])?$/), whole = cut && this.constellations.find(c => c.id === cut[2]);
      if (whole) h.short = short; if (whole) h.n = `${cut[1].replace(/^([a-z]+)(\d*)$/, (m, g, d) => (SPELLED[g] ?? g) + (d ? ` ${d}` : ''))} ${whole.gen}${cut[3] ?? ''}`;
      if (h.h) this.hosts.set('h' + h.h, h); if (h.g) this.hosts.set('g' + h.g, h);
      const own = h.h && this.byHip.get(h.h);
      if (own) { own.host = h; if (!own.name && !own.desig) own.label = h.n; this.index.push({ k: norm(h.n), obj: own, label: this.starLabel(own), w: 5 }); if (short !== h.n) this.index.push({ k: norm(short), obj: own, label: this.starLabel(own), w: 5 }); continue; }
      const T = h.s[0] ?? 5000, mag = h.m ?? 14, o = { kind: 'star', i: 'host' + h.n, hip: 0, gaia: h.g, name: '', desig: '', label: h.n, ra: h.p[0], dec: h.p[1], mag, bv: Math.max(-0.2, Math.min(1.9, 8600 / T - 0.85)), teff: h.s[0], dist: h.d ?? 1e5, spect: '', v: vecFromRaDec(...h.p), host: h, found: 'NASA Exoplanet Archive' };
      this.faint.push(o); this.index.push({ k: norm(h.n), obj: o, label: h.n, w: 5 }); if (short !== h.n) this.index.push({ k: norm(short), obj: o, label: h.n, w: 5 });
    }
  }
  /** White dwarfs whose own thin skin of gas gives them a color no glowing body has. */
  addTinted({ stars }) {
    this.tinted = stars.map(([j, why, hex, gaia, ra, dec, pc, mag, color, T, g]) => {
      const short = `WD J${j.slice(0, 4)}${j.slice(9, 14)}`, mass = Math.max(0.3, Math.min(1.2, 0.6 + (g - 8) * 0.62)), R = Math.sqrt(mass / 10 ** (g - 4.438)), tone = linear(hex);
      const o = { kind: 'star', i: 'wd' + j, hip: 0, gaia, name: '', desig: '', label: short, ra, dec, mag, bv: Math.max(-0.2, Math.min(1.9, color * 0.8)), teff: T, dist: pc, spect: { H: 'DC', C: 'DQ', M: 'DZ' }[why], wd: [R, T ?? 4500, mass], cool: !T, tone, why, hex, v: vecFromRaDec(ra, dec), found: 'Hollands 2026' };
      this.faint.push(o); for (const n of [short, `WDJ${j}`, `SDSS J${j}`, short.slice(3), ...({ '133001.17+643523.69': ['Green star'], '101141.58+284559.07': ['LHS 2229'], '235645.10-205449.94': ['WD 2356-209'] }[j] ?? [])]) this.index.push({ k: norm(n), obj: o, label: n === short ? short : `${short} · ${n}`, w: n === short ? 6 : 3 });
      return o;
    });
  }
  /** The record holders no survey of near or bright stars includes. */
  addRecords() {
    const b = this.stars.find(o => !o.name && !o.hip && Math.abs(o.ra - 101.287) < 0.05 && Math.abs(o.dec + 16.716) < 0.05); if (b) b.label = 'Sirius B';
    for (const [names, ra, dec, mag, bv, pc, spect, given, tale, band] of RECORDS) {
      const o = { kind: 'star', i: 'rec' + names[0], hip: 0, name: '', desig: '', label: names[0], ra, dec, mag, bv, dist: pc, spect, given, teff: given[1], tale, band, record: true, v: vecFromRaDec(ra, dec) };
      this.faint.push(o); names.forEach((n, i) => this.index.push({ k: norm(n), obj: o, label: i ? `${names[0]} · ${n}` : n, w: i ? 5 : 8 }));
    }
    for (const [hip, pc, tale, names] of WEIGHED) { const o = this.byHip.get(hip); if (!o) continue; if (pc) o.dist = pc; o.tale = tale; for (const n of names) this.index.push({ k: norm(n), obj: o, label: `${this.starLabel(o)} · ${n}`, w: 6 }); }
  }
  extra = [];
  /** The moons, dwarf planets, asteroids and comets of our own family. */
  addOurs(rows) { for (const [o, also] of rows) if (o) for (const n of [o.name, ...(also ?? [])]) this.index.push({ k: norm(n), obj: o, label: o.name === n ? n : `${o.name} · ${n}`, w: 24 }); this.fuzzy = null; }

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
    // Figures end exactly on their stars.
    const spots = data.stars.map(s => [s[0], s[1], s[2]]).filter(s => s[2] < 6.6);
    for (const c of this.constellations) c.lines = c.lines.map(seg => seg.map(([ra, dec]) => {
      const k = Math.cos(dec * Math.PI / 180); let best = null, near = 0.3 * 0.3;
      for (const s of spots) { const y = s[1] - dec; if (y > 0.3 || y < -0.3) continue; const x = (((s[0] - ra + 540) % 360) - 180) * k, d = x * x + y * y + s[2] * 1e-4; if (d < near) { near = d; best = s; } }
      return best ? [best[0], best[1]] : [ra, dec];
    }));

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
    for (const d of this.wonders ?? []) for (const n of [d.id, d.typeName, ...d.also]) add(n, d, d.id, n === d.typeName ? 1 : 13);
    for (const d of this.dsos) {
      const label = d.name ? `${d.id} · ${d.name}` : d.id;
      add(d.id, d, label, 10);
      add(d.id.replace(' ', ''), d, label, 10);
      if (d.name) add(d.name, d, label, 14); for (const n of d.also ?? []) add(n, d, `${d.id} · ${n}`, 11);
      if (d.alt) { add(d.alt, d, label, 6); add(d.alt.replace(' ', ''), d, label, 6); }
    }
    this.index = idx;
  }

  genOf(con) { const c = this.constellations.find(x => x.id === con); return c ? c.gen : con; }

  /** Worlds are found by their star's name and their letter, moons and Earth by their own. */
  search(q, limit = 9) {
    const known = this.listed(q, limit), told = this.told(q); if (!told) return known;
    // A real name always comes first; one that is only a slip away from a real one comes after what was asked for.
    const k = norm(q), sure = !k || known.length && !/[\d-]|^umbra /i.test(q) && !told.obj.far || known.some(r => r.score >= 100 || r.label.split(' · ').some(l => norm(l).startsWith(k))) || this.index.some(e => e.k.startsWith(k)); return (sure ? [...known.slice(0, Math.max(1, limit - 1)), told] : [told, ...known]).slice(0, limit);
  }
  /** Something nobody has listed, by the name it goes by here. */
  told(q) {
    q = q.trim(); if (q.length < 4 || q.length > 80) return null; const as = s => this.met?.get(s.toLowerCase()) ?? called(s); let o = as(q), m, part = null;
    if (!o && (m = q.match(/^(.+?)(?:\*? )([A-D][a-c]?[12]?|[b-p](?: [IVXLCivxlc]+)?)$/)) && (o = as(m[1]))) part = m[2]; if (!o) return null; o = o.far ? o : this.unlisted(o);
    const w = part && this.familyOf ? this.familyOf(o, part, /^[A-D]/.test(part)) : null, x = w ?? o; if (part && !w) return null; return { obj: x, label: x.label ?? (x.name || x.id), score: 99, made: !o.far };
  }
  listed(q, limit) {
    // Unlisted stars and holes are not in any index: their names say how to grow them.
    const far = /^f[shlg] ?/i.test(q.trim()) && q.trim().match(/^(FL ?[0-9A-Z]{6,12}-[0-9A-Z]{2}|F[SHG] ?(?:J[\d.]+[+\-−]\d+|[0-9A-Z]{1,6}-?[0-9A-Z]{4}))(?:\*? ?([A-D][a-c]?[12]?|[b-p](?: [IVXLCivxlc]+)?))?$/i);
    if (far) { const o = this.unlisted(named(far[1])); if (o) { const w = far[2] && this.familyOf ? this.familyOf(o, far[2], /^[A-D]/.test(far[2])) : null, x = w ?? o; return [{ obj: x, label: x.label ?? x.name ?? x.id, score: 101 }]; } }
    // A capital letter after a star's name is another star: Sirius B, Castor Ba.
    const two = q.trim().match(/^(.{3,}?) ?([A-D][a-c]?[12]?)$/); if (two && this.familyOf && this.pairs) { const k = norm(two[1]), host = this.index.find(e => e.k === k && e.obj.kind === 'star'), sun = host && this.familyOf(host.obj, two[2], true); if (sun?.mate) return [{ obj: sun, label: sun.label, score: 101 }, ...this.find(q, limit)].slice(0, limit); }
    const n = norm(q), found = this.find(q, limit), at = n.match(/^(.{3,}?)\*? ?([b-n](?: [ivxlc]+)?)$/), own = this.worlds?.(n);
    if (own) return [{ obj: own, label: own.name, score: 100 }, ...found].slice(0, limit);
    if (at && this.familyOf && !found.some(r => norm(r.label) === n)) {
      const host = this.index.find(e => e.k === at[1] && (e.obj.kind === 'star' || e.obj.type === 'bh' || e.obj.type === 'qso')), world = host && this.familyOf(host.obj, at[2]); if (world) return [{ obj: world, label: world.name, score: 100 }, ...found].slice(0, limit);
    }
    return found;
  }
  find(q, limit) {
    const n = norm(q);
    if (!n) return [];
    const out = new Map(), words = n.split(' '), star = q.trim().endsWith('*'), hip = n.match(/^hip ?(\d+)$/);
    if (hip && this.byHip?.has(+hip[1])) { const s = this.byHip.get(+hip[1]); return [{ obj: s, label: this.starLabel(s), score: 100 }]; }
    for (const e of this.index) {
      let score = -1;
      if (e.k === n) score = 100;
      else if (e.k.startsWith(n)) score = (/\d$/.test(n) && /^\d/.test(e.k.slice(n.length)) ? 40 : 70) - (e.k.length - n.length) * 0.5;
      else if (n.length >= 3 && e.k.includes(' ' + n)) score = 45;
      else if (n.length >= 3 && e.k.includes(n)) score = 30;
      else if (words.length > 1 && n.length > 6 && words.every(w => e.k.includes(w))) score = 22;
      if (score < 0) continue;
      if (star && e.obj.type === 'bh') score += 60;                                         // a star after a galaxy's name means its black hole
      score += e.w;
      if (e.obj.extra && e.obj.id.toLowerCase() === q.trim().toLowerCase()) score += 60;      // M87* is not M87
      const prev = out.get(e.obj);
      if (!prev || prev.score < score) out.set(e.obj, { obj: e.obj, label: e.label, score });
    }
    return [...out.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }

  starLabel(s) { return s.name || s.label || (s.desig ? this.prettyDesig(s.desig) : s.hip ? `HIP ${s.hip}` : 'Unnamed star'); }
  prettyDesig(desig) { const [sym, con] = desig.split(' '); return con ? `${sym} ${this.genOf(con)}` : desig; }
}
