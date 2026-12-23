// "Take me to a lava world." Everything the page knows, sorted into kinds and then by how near it is.
import { describe } from './physics.js?v=430b849635';
import { comoving } from './identify.js?v=8ec9f3fb2b';

const EARTHS = v => `${+v.toPrecision(2)} × Earth`, SUNS = v => `${v >= 1e9 ? `${+(v / 1e9).toPrecision(2)} billion` : v >= 1e6 ? `${+(v / 1e6).toPrecision(2)} million` : +v.toPrecision(2)} Suns`;
const celsius = T => `${Math.round(T - 273).toLocaleString('en-US').replace('-', '−')} °C`;

/** kinds: [key, name, color of its dot, words that ask for it] */
export const KINDS = [
  ['rock', 'Rocky planets', '#c79a7b', 'rocky planet rock terrestrial earth-like earthlike'], ['mild', 'Could hold water', '#6fb7c9', 'habitable ocean water planet temperate life'], ['lava', 'Lava worlds', '#ff7a3c', 'lava molten planet volcano hot'], ['giant', 'Gas giants', '#e2b98a', 'gas giant planet jupiter hot'],
  ['neutron', 'Neutron stars', '#9cc4ff', 'neutron star pulsar'], ['magnet', 'Magnetars', '#b59cff', 'magnetar magnetic star'], ['hole', 'Black holes', '#f0a35c', 'black hole'], ['jet', 'Quasars with jets', '#7fb4ff', 'quasar jet blazar radio galaxy'],
  ['sun', 'Stars like the Sun', '#ffe3a8', 'sun-like star yellow twin'], ['close', 'Nearest stars', '#e6eeff', 'nearest closest star neighbor'], ['red', 'Giant stars', '#ff9468', 'giant star red supergiant big'], ['blue', 'Hottest stars', '#8fb0ff', 'hot blue star'],
  ['spiral', 'Spiral galaxies', '#c4b5f0', 'spiral galaxy'], ['gas', 'Nebulae', '#e58fae', 'nebula cloud'], ['swarm', 'Star clusters', '#ffe9c0', 'star cluster globular open'],
];

export class Finder {
  constructor(cat) { this.cat = cat; this.lists = new Map(); }
  /** Does this search ask for a kind of thing rather than a thing? */
  static asks(q) {
    const words = q.toLowerCase().replace(/[^a-z -]/g, ' ').split(/\s+/).filter(w => w && !/^(a|an|the|near|nearby|nearest|closest|random|some|any|to|me|find|show)$/.test(w)).map(w => w.replace(/(ies|s)$/, m => m === 'ies' ? 'y' : '').replace(/^nebulae$/, 'nebula'));
    if (!words.length) return [];
    return KINDS.map(k => [k, words.filter(w => w.length > 2 && `${k[1].toLowerCase()} ${k[3]}`.split(/[ ]/).some(x => x.startsWith(w))).length]).filter(([, n]) => n === words.length).map(([k]) => k);
  }
  planets() {
    if (this.worlds) return this.worlds;
    const out = [];
    const put = o => { const h = o.host; if (!h || !(o.dist < 9e4)) return; let f; for (const [letter, R0, mass, P, a0, , , teq] of h.w) {
      const R = R0 ?? (mass ? mass < 2 ? mass ** 0.28 : mass < 130 ? 0.81 * mass ** 0.59 : 12.5 : null); if (!R) continue;
      f ??= describe(o); const a = a0 ?? (P ? Math.cbrt((h.s[2] ?? f.M) * (P / 365.25) ** 2) : null), T = teq ?? (a ? 278.5 * f.L ** 0.25 / Math.sqrt(a) * 0.93 : null); if (!T) continue;
      out.push({ o, letter: letter.replace(`${h.n} `, ''), host: h.n, R, T, pc: o.dist });
    } };
    this.cat.stars.forEach(put); this.cat.faint?.forEach(put);
    return this.worlds = out;
  }
  star(o) { const f = describe(o); return f.far ? null : f; }
  /** Nearest first: { name, about, pc, go() → the thing to fly to } */
  list(key) {
    if (this.lists.has(key)) return this.lists.get(key);
    const { cat } = this, dso = (list, about) => list.filter(d => d.deep).map(d => ({ name: d.extra || !d.name ? d.id : d.name, about: about(d), pc: d.deep.pc ?? comoving(d.deep.z), go: () => d }));
    const worlds = (fits, about) => this.planets().filter(fits).map(p => ({ name: /^\./.test(p.letter) ? p.host + p.letter : / /.test(p.letter) ? p.letter : `${p.host} ${p.letter}`, about: about(p), pc: p.pc, go: () => cat.familyOf(p.o, p.letter) ?? p.o }));
    const stars = (fits, about) => { const out = []; for (const o of [...cat.stars, ...(cat.faint ?? [])]) { if (!(o.dist > 0 && o.dist < 9e4)) continue; const f = describe(o); if (fits(f, o)) out.push({ name: cat.starLabel(o).replace(/^Unnamed star$/, o.dist < 2.8 && /^D/.test(o.spect) ? 'Sirius B' : 'Unnamed star'), about: about(f, o), pc: o.dist, go: () => o }); } return out; };
    const make = {
      rock: () => worlds(p => p.R < 1.6 && p.T < 900, p => `${EARTHS(p.R)}, ${celsius(p.T)}`), mild: () => worlds(p => p.R < 1.8 && p.T > 200 && p.T < 325, p => `${EARTHS(p.R)}, ${celsius(p.T)}`),
      lava: () => worlds(p => p.R < 1.75 && p.T > 1000, p => `${EARTHS(p.R)}, ${celsius(p.T)}`), giant: () => worlds(p => p.R > 7, p => `${EARTHS(p.R)}, ${celsius(p.T)}`),
      neutron: () => dso((cat.pulsars ?? []).filter(d => !d.deep.lost), d => d.deep.p < 1 ? `${+(1 / d.deep.p).toPrecision(3)} turns a second` : `one turn in ${+d.deep.p.toPrecision(3)} s`), magnet: () => dso((cat.pulsars ?? []).filter(d => d.deep.sort === 'M' && !d.deep.lost), d => `one turn in ${+d.deep.p.toPrecision(3)} s`),
      hole: () => [...dso([...cat.dsos, ...(cat.holes ?? [])].filter(d => d.type === 'bh'), d => d.deep.mass ? SUNS(d.deep.mass) : 'mass not measured')],
      jet: () => dso([...cat.dsos, ...(cat.holes ?? []), ...(cat.far ?? [])].filter(d => /^(bh|qso)$/.test(d.type) && d.deep?.jet), d => d.typeName),
      sun: () => stars(f => f.T > 5500 && f.T < 6050 && f.R > 0.85 && f.R < 1.2, f => `${+f.R.toPrecision(2)} × the Sun`), close: () => stars((f, o) => o.dist < 12, f => /^D/.test(f.spect) ? 'white dwarf' : `${+f.R.toPrecision(2)} × the Sun`),
      red: () => stars(f => f.R > 60 && f.T < 5000, f => `${Math.round(f.R)} × the Sun`), blue: () => stars(f => f.T > 26000 && f.L > 2000, f => `${Math.round(f.T / 1000)},000 K`),
      spiral: () => dso(cat.dsos.filter(d => d.type === 's'), d => d.extra ? d.name || d.typeName : d.name ? d.id : d.typeName), gas: () => dso(cat.dsos.filter(d => /^(bn|sfr|en|rn|pn|snr)$/.test(d.type)), d => d.typeName), swarm: () => dso(cat.dsos.filter(d => /^(oc|gc)$/.test(d.type)), d => d.typeName),
    }[key];
    const seen = new Set(), got = make().filter(x => x.pc > 0 && !seen.has(x.name) && seen.add(x.name)).sort((a, b) => a.pc - b.pc);
    if (got.length) this.lists.set(key, got);
    return got;
  }
  /** One at random: of a kind, or of any kind, each kind as likely as the next. */
  any(key) {
    for (let i = 0; i < 9; i++) { const l = this.list(key ?? KINDS[Math.floor(Math.random() * KINDS.length)][0]); if (!l.length) continue; const x = l[Math.floor(Math.random() * l.length)]; if (x.name !== this.last) { this.last = x.name; return x; } }
    return null;
  }
}
