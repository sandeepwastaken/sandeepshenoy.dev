// Pick a kind of thing, then stack as many filters on it as you like. What the catalogues hold comes first, nearest first;
// after that the unlisted stars and galaxies are grown and looked over, thousands a second, until enough of them fit.
import { describe, colorWord } from './physics.js?v=67a626209c';
import { comoving } from './identify.js?v=1088a0ca9c';
import { familyOf, blanetFamily, isDyed, seedFor } from './visit.js?v=ea90be7bdc';
import { drawFamily } from './system.js?v=8a7d98e89c';
import { drawMates } from './mates.js?v=6c63a7ea69';
import { star, hole, STARS, HOLES } from './endless.js?v=8c5e661576';

const LY = 3.26156, EARTHS = v => `${+v.toPrecision(2)} × Earth`, big = v => v >= 1e9 ? `${+(v / 1e9).toPrecision(2)} billion` : v >= 1e6 ? `${+(v / 1e6).toPrecision(2)} million` : (+v.toPrecision(2)).toLocaleString('en-US');
const celsius = T => `${Math.round(T - 273).toLocaleString('en-US').replace('-', '−')} °C`, deg = T => { const c = T - 273, r = Math.abs(c) > 200 ? 50 : 10; return `${(Math.round(c / r) * r).toLocaleString('en-US').replace('-', '−')} °C`; };
const log = (a, b) => ({ at: t => a * (b / a) ** t }), count = (a, b) => ({ at: t => Math.round(a + (b - a) * t), steps: b - a });
const far = (a, b) => ({ id: 'far', name: 'Distance', ...log(a, b), text: v => `${big(v)} ly` });

/** A filter group: any = one of the chosen is enough; otherwise every chosen one must hold. Items: [key, name, words that ask for it]. A slider: at(0…1) is its value. */
export const THINGS = [
  { key: 'world', name: 'Planets', color: '#86c98d', words: 'planet world exoplanet', groups: [
    { id: 'has', name: 'Has all of', items: [['water', 'Water', 'ocean sea wet earth-like earthlike'], ['lava', 'Lava', 'molten volcano volcanic'], ['land', 'Land', 'continent earth-like earthlike'], ['ice', 'Ice', 'icy frozen'], ['cloud', 'Clouds', 'cloudy'], ['leaf', 'Plants', 'life living alive habitable'], ['ring', 'Rings', 'ringed ring']] },
    { id: 'kind', name: 'Is any of', any: true, items: [['rock', 'Rocky', 'terrestrial rock'], ['small', 'Small Neptune', 'neptune mini sub-neptune'], ['gas', 'Gas giant', 'jupiter giant gas'], ['moon', 'Moon', 'exomoon'], ['lump', 'Lumpy moon', 'irregular lump']] },
    { id: 'sun', name: 'Circles any of', any: true, items: [['red', 'Red dwarf', ''], ['sol', 'Sun-like star', 'sunlike'], ['hot', 'Hot star', ''], ['big', 'Giant star', ''], ['dead', 'White dwarf', ''], ['hole', 'Black hole', 'blanet hole']] },
    { id: 'is', name: '', items: [['zone', 'Goldilocks zone', 'goldilocks habitable temperate'], ['real', 'Really found', 'real known confirmed discovered']] }],
    sliders: [{ id: 'moons', name: 'Moons', ...count(0, 20), words: 'moon', text: v => v }, { id: 'suns', name: 'Suns', ...count(1, 7), words: 'sun star', text: v => v }, { id: 'size', name: 'Size', ...log(0.01, 22), text: EARTHS }, { id: 'heat', name: 'Warmth', ...log(25, 3200), text: deg }, far(4, 1e5)] },
  { key: 'star', name: 'Stars', color: '#ffe3a8', words: 'star sun', groups: [
    { id: 'kind', name: 'Is any of', any: true, items: [['red', 'Red dwarf', 'red'], ['orange', 'Orange dwarf', 'orange'], ['sol', 'Sun-like', 'sunlike sun-like yellow'], ['white', 'White', ''], ['blue', 'Blue', 'hot'], ['big', 'Giant', 'giant'], ['vast', 'Supergiant', 'hypergiant largest biggest'], ['dead', 'White dwarf', 'dwarf dead']] },
    { id: 'dye', name: 'Colored by its gas', any: true, items: [['green', 'Green', 'green'], ['cyan', 'Blue', ''], ['pink', 'Pink', 'pink salmon'], ['soot', 'Carbon red', 'carbon soot']] },
    { id: 'is', name: '', items: [['host', 'Has known planets', 'planets'], ['real', 'In a catalogue', 'real known']] }],
    sliders: [{ id: 'suns', name: 'Stars together', ...count(1, 7), words: 'sun star', text: v => v }, { id: 'size', name: 'Size', ...log(0.008, 2200), text: v => `${big(v)} × Sun` }, { id: 'heat', name: 'Surface', ...log(2000, 60000), text: v => `${big(v)} K` }, far(4, 1e5)] },
  { key: 'hole', name: 'Black holes', color: '#f0a35c', words: 'hole blackhole black', groups: [{ id: 'has', name: 'Has all of', items: [['fed', 'Glowing gas', 'feeding disc disk bright'], ['jet', 'Jets', 'jet'], ['world', 'Planets', 'blanet planet']] }, { id: 'kind', name: 'Is any of', any: true, items: [['star', 'Left by a star', 'stellar'], ['giant', 'Heart of a galaxy', 'supermassive giant']] }, { id: 'is', name: '', items: [['real', 'Really found', 'real known']] }],
    sliders: [{ id: 'mass', name: 'Mass', ...log(3, 1e11), text: v => `${big(v)} Suns` }, far(1500, 3e10)] },
  { key: 'quasar', name: 'Quasars', color: '#7fb4ff', words: 'quasar', groups: [{ id: 'has', name: 'Has', items: [['jet', 'Jets', 'jet']] }, { id: 'kind', name: 'Is any of', any: true, items: [['Quasar', 'Quasar', ''], ['Blazar', 'Blazar', 'blazar'], ['Radio galaxy', 'Radio galaxy', 'radio'], ['Active galaxy', 'Active galaxy', 'active']] }], sliders: [{ id: 'mass', name: 'Mass', ...log(1e6, 1e11), text: v => `${big(v)} Suns` }, far(1e7, 3e10)] },
  { key: 'neutron', name: 'Neutron stars', color: '#9cc4ff', words: 'neutron pulsar', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['P', 'Pulsar', 'pulsar'], ['M', 'Magnetar', 'magnetar magnetic'], ['X', 'Quiet', 'quiet']] }], sliders: [{ id: 'spin', name: 'Turns a second', ...log(0.01, 720), text: v => +v.toPrecision(2) }, far(300, 3e5)] },
  { key: 'galaxy', name: 'Galaxies', color: '#c4b5f0', words: 'galaxy', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['s', 'Spiral', ''], ['e', 'Elliptical', ''], ['s0', 'Lenticular', ''], ['i', 'Irregular', ''], ['sd', 'Dwarf', '']] }], sliders: [{ id: 'size', name: 'Width', ...log(800, 1e6), text: v => `${big(v)} ly` }, far(5e4, 1e10)] },
  { key: 'nebula', name: 'Nebulae', color: '#e58fae', words: 'nebula cloud', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['sfr', 'Star nursery', 'forming nursery'], ['en', 'Glowing gas', 'emission'], ['rn', 'Reflecting dust', 'reflection'], ['pn', 'Dying star', 'planetary'], ['snr', 'Exploded star', 'supernova remnant']] }], sliders: [{ id: 'size', name: 'Width', ...log(0.1, 2000), text: v => `${big(v)} ly` }, far(300, 3e6)] },
  { key: 'cluster', name: 'Star clusters', color: '#ffe9c0', words: 'cluster', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['oc', 'Open', ''], ['gc', 'Globular', '']] }], sliders: [{ id: 'age', name: 'Age', ...log(1e6, 1.4e10), text: v => `${big(v)} years` }, far(150, 3e5)] },
];
export const blank = key => ({ thing: key, on: {}, range: {} });
const thingOf = k => THINGS.find(t => t.key === k);

/** Moons really counted round our own. */
const MOONS = { Earth: 1, Mars: 2, Jupiter: 97, Saturn: 274, Uranus: 29, Neptune: 16 }, OURS = { Earth: 'water land cloud leaf ice', Venus: 'land cloud', Mars: 'land ice cloud', Mercury: 'land', Moon: 'land', Io: 'land lava', Europa: 'ice', Ganymede: 'ice', Callisto: 'ice', Jupiter: 'cloud ring', Saturn: 'cloud ring', Uranus: 'cloud ring', Neptune: 'cloud ring' }, WARM = { Mercury: 440, Venus: 737, Earth: 288, Mars: 210, Jupiter: 165, Saturn: 134, Uranus: 76, Neptune: 72, Moon: 250, Io: 130, Europa: 102, Ganymede: 110, Callisto: 134 };
const sunKind = f => /^D/.test(f.spect ?? '') ? 'dead' : f.R > 6 ? 'big' : f.T < 3950 ? 'red' : f.T > 7400 ? 'hot' : f.T > 5200 && f.T < 6300 ? 'sol' : '';
const starKind = f => /^D/.test(f.spect ?? '') ? 'dead' : f.L > 2e4 && f.R > 15 ? 'vast' : f.R > 6 && f.T < 7500 ? 'big' : f.T < 3950 ? 'red' : f.T < 5250 ? 'orange' : f.T < 6050 ? 'sol' : f.T < 10000 ? 'white' : 'blue';
const dyeKind = f => { if (!f.tone || !isDyed(f)) return ''; if (f.why === 'soot') return 'soot'; const w = colorWord(f.tone); return /green/.test(w) ? 'green' : /blue|cyan|violet/.test(w) ? 'cyan' : 'pink'; };

export class Finder {
  constructor(cat, ours) { this.cat = cat; this.ours = ours; this.from = Math.floor(Math.random() * STARS * 0.99); this.fromHole = Math.floor(Math.random() * HOLES * 0.99); }
  /** Words that name kinds and traits rather than one thing: "lava water planet", "planets with 3 moons". A filled-in set of filters, or null. */
  static asks(q) {
    const text = ` ${q.toLowerCase().replace(/[^a-z0-9+ -]/g, ' ')} `, wants = []; let rest = text.replace(/ (?:more than|over) (\d+) (moon|sun|star)s? /g, (_, n, w) => { wants.push([w, +n + 1]); return ' '; }).replace(/ (?:at least |with )?(\d+)\+?(?: or more)? (moon|sun|star)s? /g, (_, n, w) => { wants.push([w, +n]); return ' '; }).replace(/ (binary|double) /g, () => { wants.push(['sun', 2]); return ' '; }).replace(/ (triple|trinary) /g, () => { wants.push(['sun', 3]); return ' '; });
    const words = rest.split(/\s+/).filter(w => w && !/^(a|an|the|near|nearby|nearest|closest|random|some|any|to|me|find|show|with|and|or|that|has|have|in|of|on|orbiting|around|round|circling|system|like)$/.test(w)).map(w => w.replace(/ies$/, 'y').replace(/^nebulae$/, 'nebula').replace(/([^s])s$/, '$1')).filter(w => w !== 'zone');
    if (!words.length && !wants.length) return [];
    const out = [];
    for (const t of THINGS) {
      const s = blank(t.key); let named = false, fit = true; const phrase = words.join(' ');
      let left = [...words];
      for (const g of t.groups) for (const [k, name] of g.items) { const n = name.toLowerCase().replace(/s$/, '').split(' '); if (n.length > 1 && phrase.includes(n.slice(0, 2).join(' '))) { (s.on[g.id] ??= []).push(k); left = left.filter(w => !n.includes(w)); } }
      for (const w of left) {
        if (w.length < 3) { fit = false; break; } if (t.words.split(' ').includes(w)) { named = true; continue; }
        const hit = t.groups.flatMap(g => g.items.filter(([, name, more]) => `${name.toLowerCase()} ${more}`.split(' ').some(x => x !== 'star' && x !== 'dwarf' && ( x === w || x.replace(/s$/, '') === w || w.length > 3 && x.startsWith(w)))).map(i => [g.id, i[0]])); if (!hit.length) { fit = false; break; }
        const pure = hit.filter(([g]) => g === hit[0][0]); for (const [g, k] of t.groups.find(g => g.id === pure[0][0]).any ? pure.slice(0, 1) : pure) if (!(s.on[g] ??= []).includes(k)) s.on[g].push(k);
      }
      for (const [w, n] of wants) { const sl = t.sliders.find(x => x.words?.split(' ').includes(w)); if (!sl) { fit = false; break; } s.range[sl.id] = [Math.min(1, (n - sl.at(0)) / sl.steps), 1]; }
      if (t.key === 'star' && !s.on.dye && !s.on.is && (s.on.kind ?? []).length && words.every(w => /dwarf|giant|supergiant|red|white|blue|orange|sun-like|sunlike/.test(w))) named = true;
      if (fit && (named || Object.keys(s.on).length || Object.keys(s.range).length)) out.push({ s, weight: (named ? 4 : 0) + Object.values(s.on).flat().length * 0.1 });
    }
    return out.sort((a, b) => b.weight - a.weight).filter((x, i, l) => x.weight >= 4 || l[0].weight < 4).slice(0, 3).map(x => ({ state: x.s, label: Finder.say(x.s) }));
  }
  /** Filters in words. */
  static say(s) {
    const t = thingOf(s.thing), picks = t.groups.flatMap(g => (s.on[g.id] ?? []).map(k => g.items.find(i => i[0] === k)[1].toLowerCase())), spans = t.sliders.filter(x => s.range[x.id]).map(x => `${x.name.toLowerCase()} ${Finder.span(x, s.range[x.id])}`);
    return t.name + (picks.length || spans.length ? `: ${[...picks, ...spans].join(', ')}` : '');
  }
  static span(sl, [a, b]) { const lo = sl.text(sl.at(a)), hi = sl.text(sl.at(b)); return a <= 0 && b >= 1 ? 'any' : lo === hi && b < 1 ? `${lo}` : b >= 1 ? `${lo} or more` : a <= 0 ? `up to ${hi}` : `${lo} to ${hi}`; }
  /** The filters as a test: each trait set and each number looked up once. */
  tests(s) {
    const t = thingOf(s.thing), want = Object.fromEntries(t.groups.map(g => [g.id, s.on[g.id]?.length ? new Set(s.on[g.id]) : null])), lim = {};
    for (const x of t.sliders) { const r = s.range[x.id]; if (r && (r[0] > 0 || r[1] < 1)) lim[x.id] = [r[0] <= 0 ? -Infinity : x.at(r[0]) * (x.steps ? 1 : 0.9999), r[1] >= 1 ? Infinity : x.at(r[1]) * (x.steps ? 1 : 1.0001)]; }
    const inside = (id, v) => { const r = lim[id]; return !r || v >= r[0] && v <= r[1]; };
    return { want, lim, inside, all: (id, has) => !want[id] || [...want[id]].every(k => has(k)), any: (id, k) => !want[id] || want[id].has(k) };
  }
  /** One after another, everything looked at: a match, or nothing. Known things first. */
  *run(s) {
    const T = this.tests(s), { cat } = this, dso = (d, about) => ({ name: d.extra || !d.name ? d.id : d.name, about, pc: d.deep.pc ?? comoving(d.deep.z), go: () => d, real: !d.endless });
    if (s.thing === 'world') { yield* this.worlds(T); return; }
    if (s.thing === 'star') { yield* this.stars(T); return; }
    if (s.thing === 'hole') { yield* this.holes(T); return; }
    const L = { quasar: () => [...cat.dsos, ...(cat.holes ?? []), ...(cat.far ?? [])].filter(d => /^(bh|qso)$/.test(d.type) && (d.type === 'qso' || d.deep?.jet)), neutron: () => (cat.pulsars ?? []).filter(d => !d.deep.lost), galaxy: () => cat.dsos.filter(d => /^(s|e|s0|i|sd)$/.test(d.type)), nebula: () => cat.dsos.filter(d => /^(bn|sfr|en|rn|pn|snr)$/.test(d.type)), cluster: () => cat.dsos.filter(d => /^(oc|gc)$/.test(d.type)) }[s.thing]();
    for (const d of L) {
      const p = d.deep; if (!p) { yield; continue; } const pc = p.pc ?? (p.z ? comoving(p.z) : 0); if (!(pc > 0) || !T.inside('far', pc * LY)) { yield; continue; }
      let ok = false, about = d.typeName;
      if (s.thing === 'quasar') { const kind = d.type === 'qso' ? d.typeName : 'Active galaxy'; ok = T.any('kind', kind) && T.all('has', () => p.jet > 0) && (!T.lim.mass || T.inside('mass', p.mass ?? 0)); about = [kind, p.mass ? `${big(p.mass)} Suns` : ''].filter(Boolean).join(', '); }
      else if (s.thing === 'neutron') { ok = T.any('kind', p.sort === 'R' ? 'P' : p.sort) && T.inside('spin', 1 / p.p); about = p.p < 1 ? `${+(1 / p.p).toPrecision(3)} turns a second` : `one turn in ${+p.p.toPrecision(3)} s`; }
      else if (s.thing === 'cluster') ok = T.any('kind', d.type) && (!T.lim.age || p.age && T.inside('age', p.age * 1e9));
      else { ok = T.any('kind', d.type === 'bn' ? 'en' : d.type) && (!T.lim.size || p.r && T.inside('size', p.r * 2 * LY)); if (s.thing === 'galaxy' && p.r) about = `${d.typeName}, ${big(p.r * 2 * LY)} ly wide`; }
      yield ok ? dso(d, about) : undefined;
    }
  }
  fits(T, b, sys, o, f, zone = true) {
    const has = k => ({ water: b.sort === 'ocean' || b.sort === 'earth', lava: !!(b.lava || b.crust?.molten), land: b.kind === 'rock' && b.sort !== 'ocean' && !b.lump, ice: b.kind === 'ice' || b.crust?.ice > 0.12, cloud: !!(b.cloud || b.deep), leaf: !!b.crust?.leaf, ring: !!(b.ringed || b.rings) })[k];
    const kind = b.lump ? 'lump' : b.parent ? 'moon' : b.deep ? b.R < 5.5 ? 'small' : 'gas' : 'rock';
    if (T.want.kind ? !(T.want.kind.has(kind) || kind === 'lump' && T.want.kind.has('moon')) : !!b.parent) return false;
    if (!T.inside('size', b.R ?? b.km / 6371) || !T.inside('heat', b.T) || !T.all('has', has)) return false;
    if (T.want.is && (T.want.is.has('zone') && !(b.T > 235 && b.T < 325) || T.want.is.has('real') && (sys.drawn || b.parent))) return false;
    if (T.lim.moons && !T.inside('moons', b.parent ? 0 : sys.bodies.reduce((n, x) => n + (x.parent === b), 0))) return false;
    return true;
  }
  row(b, sys, o, pc) {
    const has = [b.sort === 'ocean' ? 'all water' : b.sort === 'earth' ? 'water' : '', b.lava ? 'lava' : '', b.ringed ? 'rings' : ''].filter(Boolean), n = b.parent ? 0 : sys.bodies.reduce((n, x) => n + (x.parent === b), 0), suns = sys.hole ? 0 : sys.mates?.count ?? 1, body = b.name;
    return { name: b.name, about: [`${EARTHS(b.R ?? b.km / 6371)}, ${celsius(b.T)}`, ...has, n ? `${n} moon${n > 1 ? 's' : ''}` : '', suns > 1 ? `${suns} suns` : sys.hole ? 'circles a black hole' : ''].filter(Boolean).join(', '), pc, real: !sys.drawn && !b.parent, go: () => { const was = this.cat.unlisted && o.endless ? this.cat.unlisted(o) : o; return this.cat.worldIn(was, body); } };
  }
  *worlds(T) {
    const { cat } = this, holeOnly = T.want.sun && T.want.sun.size === 1 && T.want.sun.has('hole'), holes = !T.want.sun || T.want.sun.has('hole'), suns = T.lim.suns;
    if (!holeOnly) {
      if ((!T.want.sun || T.want.sun.has('sol')) && T.inside('suns', 1)) for (const b of this.ours()) {
        const t = OURS[b.name]?.split(' ') ?? [], R = b.km / 6371, kind = b.of ? 'moon' : b.deep ? R < 5.5 ? 'small' : 'gas' : 'rock', heat = WARM[b.name];
        if ((T.want.kind ? T.want.kind.has(kind) : !b.of) && T.all('has', k => t.includes(k)) && T.inside('size', R) && T.inside('heat', heat) && T.inside('moons', MOONS[b.name] ?? 0) && !T.lim.far && !(T.want.is?.has('zone') && !/^(Earth|Moon|Mars)$/.test(b.name))) yield { name: b.name, about: `${EARTHS(R)}, ${celsius(heat)}${MOONS[b.name] ? `, ${MOONS[b.name]} moon${MOONS[b.name] > 1 ? 's' : ''}` : ''}`, pc: 1e-6, near: 'Our own', real: true, go: () => this.cat.search(b.name, 1)[0].obj }; else yield;
      }
      for (const o of this.hosts ??= [...cat.stars, ...(cat.faint ?? [])].filter(o => o.host && o.dist > 0 && o.dist < 9e4).sort((a, b) => a.dist - b.dist)) {
        if (!T.inside('far', o.dist * LY)) { yield; continue; } const f = describe(o); if (T.want.sun && !T.want.sun.has(sunKind(f))) { yield; continue; }
        const sys = familyOf(o, cat, f, seedFor(o)); if (suns && !T.inside('suns', sys.mates?.count ?? 1)) { yield; continue; }
        for (const b of sys.bodies) if (this.fits(T, b, sys, o, f)) yield this.row(b, sys, o, o.dist); yield;
      }
    }
    if (holes && !T.inside('suns', 1) && holeOnly || holes && !suns) for (const o of this.giants()) { const sys = o.deep.pc && T.inside('far', o.deep.pc * LY) ? blanetFamily(o) : null; if (sys) for (const b of sys.bodies) if (this.fits(T, b, sys, o)) yield this.row(b, sys, o, o.deep.pc); yield; }
    if (T.want.is?.has('real')) return; yield 'far';
    // Then the unlisted: whatever can be ruled out from the star alone is never grown further.
    const { lim } = T, plain = !T.want.kind || !(T.want.kind.has('moon') || T.want.kind.has('lump')), size = lim.size, heat = lim.heat; let R0 = size?.[0] ?? 0, R1 = size?.[1] ?? 1e9;
    if (plain && T.want.kind && !T.want.kind.has('rock')) R0 = Math.max(R0, 1.7); if (plain && T.want.kind && !T.want.kind.has('small') && T.want.kind.has('gas') && !T.want.kind.has('rock')) R0 = Math.max(R0, 5.5);
    const zone = T.want.is?.has('zone'), T0 = Math.max(heat?.[0] ?? 0, zone ? 235 : 0), T1 = Math.min(heat?.[1] ?? 1e9, zone ? 325 : 1e9);
    for (let k = 0; ; k++) {
      if (holes && !suns && (holeOnly || k % 5 === 4)) { const o = hole((this.fromHole + k) % HOLES); if (T.inside('far', o.deep.pc * LY)) { const sys = blanetFamily(o); if (sys) for (const b of sys.bodies) if (this.fits(T, b, sys, o)) yield this.row(b, sys, o, o.deep.pc); } yield; continue; }
      const o = star((this.from + k) % STARS); if (!T.inside('far', o.dist * LY)) { yield; continue; }
      const f = describe(o); if (T.want.sun && !T.want.sun.has(sunKind(f))) { yield; continue; }
      if (suns && !T.inside('suns', 1 + (drawMates(f, o.seed)?.s.rows.length ?? 0))) { yield; continue; }
      const fam = drawFamily(o.label, f, o.seed); if (!fam.w.length || plain && !fam.w.some(w => { const t = 278.5 * f.L ** 0.25 / Math.sqrt(w[4]) * 0.93; return w[1] >= R0 && w[1] <= R1 && t >= T0 && t <= T1; })) { yield; continue; }
      const sys = familyOf(o, cat, f, seedFor(o)); for (const b of sys.bodies) if (this.fits(T, b, sys, o, f)) yield this.row(b, sys, o, o.dist); yield;
    }
  }
  giants() { return this.bigs?.n === this.cat.index.length ? this.bigs : (this.bigs = Object.assign([...new Set(this.cat.index.map(e => e.obj).filter(o => o.type === 'bh' && o.deep))], { n: this.cat.index.length })); }
  *stars(T) {
    const { cat } = this, test = (o, f) => T.any('kind', starKind(f)) && (!T.want.dye || T.want.dye.has(dyeKind(f))) && T.inside('size', f.R) && T.inside('heat', f.T) && !(T.want.is?.has('host') && !o.host);
    const row = (o, f, n) => ({ name: cat.starLabel(o), about: [`${big(f.R)} × the Sun`, `${big(f.T)} K`, n > 1 ? `${n} stars together` : ''].filter(Boolean).join(', '), pc: o.dist, real: !o.endless, go: () => o.endless ? cat.unlisted(o) : o });
    if (!T.want.is?.has('host')) { const f = describe({ kind: 'sun' }); if (test({}, f) && T.inside('suns', 1) && !T.lim.far) yield { name: 'Sun', about: 'Our own star', pc: 5e-6, near: 'Our own', real: true, go: () => cat.bodies[0] }; }
    for (const o of this.all ??= [...cat.stars, ...(cat.faint ?? [])].filter(o => o.dist > 0 && o.dist < 9e4).sort((a, b) => a.dist - b.dist)) {
      if (!T.inside('far', o.dist * LY)) { yield; continue; } const f = describe(o); if (!test(o, f)) { yield; continue; }
      const n = T.lim.suns ? (() => { const p = o.pair ??= cat.pairs?.find(o) ?? null; return p ? new Set(p.s.rows.flatMap(r => [...r.l, ...r.r])).size : 1; })() : 1; yield T.inside('suns', n) ? row(o, f, n) : undefined;
    }
    if (T.want.is || T.want.dye) return; yield 'far';
    for (let k = 0; ; k++) { const o = star((this.from + k) % STARS); if (!T.inside('far', o.dist * LY)) { yield; continue; } const f = describe(o); if (!test(o, f)) { yield; continue; } const n = 1 + (drawMates(f, o.seed)?.s.rows.length ?? 0); yield T.inside('suns', n) ? row(o, f, n) : undefined; }
  }
  *holes(T) {
    const test = o => { const d = o.deep, pc = d.pc ?? (d.z ? comoving(d.z) : 0); return pc > 0 && !d.lost && T.inside('far', pc * LY) && (!T.lim.mass || d.mass && T.inside('mass', d.mass)) && T.any('kind', d.mass > 1e4 ? 'giant' : 'star') && T.all('has', k => k === 'jet' ? d.jet > 0 : k === 'fed' ? !d.dark && (d.thin > 0 || !d.puffy) : !!blanetFamily(o)); };
    const row = o => ({ name: o.id, about: [o.deep.mass ? `${big(o.deep.mass)} Suns` : 'mass not measured', o.deep.jet ? 'jets' : ''].filter(Boolean).join(', '), pc: o.deep.pc ?? comoving(o.deep.z), real: !o.endless, go: () => o.endless ? this.cat.unlisted(o) : o });
    for (const o of this.giants()) yield test(o) ? row(o) : undefined;
    if (T.want.is || T.want.kind && !T.want.kind.has('giant')) return; yield 'far';
    for (let k = 0; ; k++) { const o = hole((this.fromHole + k) % HOLES); yield test(o) ? row(o) : undefined; }
  }
}

/** One set of filters at work, a slice of time at a time. */
export class Hunt {
  constructor(finder, state, want = 10) { this.gen = finder.run(state); this.want = want; this.known = []; this.grown = []; this.seen = 0; this.far = false; this.done = false; this.names = new Set(); }
  get busy() { return !this.done && !(this.far && this.known.length + this.grown.length >= this.want); }
  /** Look on for about this many milliseconds. */
  step(ms) {
    const end = performance.now() + ms;
    while (this.busy) {
      for (let i = 0; i < 24 && this.busy; i++) { const { value: x, done } = this.gen.next(); if (done) { this.done = true; this.settle(); break; } if (x === 'far') { this.far = true; this.settle(); continue; } if (this.far) this.seen++; if (x && !this.names.has(x.name)) { this.names.add(x.name); (this.far ? this.grown : this.known).push(x); } }
      if (performance.now() > end) break;
    }
  }
  settle() { this.known.sort((a, b) => a.pc - b.pc); }
  get list() { return this.known.concat(this.grown); }
}
