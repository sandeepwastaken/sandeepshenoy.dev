// Pick a kind of thing, then stack as many filters on it as you like. What the catalogues hold comes first, nearest first;
// after that the unlisted stars and galaxies are grown and looked over, thousands a second, until enough of them fit.
import { describe, colorWord } from './physics.js?v=6eb61a9070';
import { comoving } from './identify.js?v=c97d9b8c9a';
import { familyOf, blanetFamily, isDyed, seedFor, isQuasar, eaten, feeding } from './visit.js?v=4752f0cb6a';
import { drawFamily } from './system.js?v=e80d14f046';
import { drawMates } from './mates.js?v=e44bb106ae';
import { hasKnown, outline, REMNANTS, EVERY } from './remnants.js?v=c34493b109';
import { star, hole, dark, nebulae, oddity, AXES, STARS, HOLES, ODDITIES } from './endless.js?v=17eab2ddc2';

import { ruleOf, settle, read, told } from './rule.js?v=60f94259f5';
import { PAIRS, seasOf } from './chem.js?v=e96bc2df01';
import { chemTags } from './chem.js?v=e96bc2df01';
import { here } from './universe.js?v=0aa567a5f6';

const LY = 3.26156, EARTHS = v => `${+v.toPrecision(2)} × Earth`, big = v => v >= 1e9 ? `${+(v / 1e9).toPrecision(2)} billion` : v >= 1e6 ? `${+(v / 1e6).toPrecision(2)} million` : (+v.toPrecision(2)).toLocaleString('en-US');
const celsius = T => `${Math.round(T - 273).toLocaleString('en-US').replace('-', '−')} °C`, deg = T => { const c = T - 273, r = Math.abs(c) > 200 ? 50 : 10; return `${(Math.round(c / r) * r).toLocaleString('en-US').replace('-', '−')} °C`; };
const log = (a, b) => ({ at: t => a * (b / a) ** t }), count = (a, b) => ({ at: t => Math.round(a + (b - a) * t), steps: b - a, of: n => (n - a) / (b - a) });
/** A slider that stops only at these values. */
const stops = list => ({ at: t => list[Math.round(t * (list.length - 1))], steps: list.length - 1, of: n => { const i = list.findIndex(v => v >= n); return (i < 0 ? list.length - 1 : i) / (list.length - 1); } });
const MANY = [...Array(21).keys(), 25, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200, 225, 250, 275, 300, 350, 400];
const far = (a, b) => ({ id: 'far', name: 'Distance', ...log(a, b), text: v => `${big(v)} ly` });

/** What suns can be, alone or together. */
const SUNS = [['red', 'Red dwarf', ''], ['orange', 'Orange star', 'orange'], ['sol', 'Sun-like star', 'sunlike'], ['hot', 'Hot star', 'blue'], ['big', 'Giant star', ''], ['dead', 'White dwarf', ''], ['neutron', 'Neutron star', 'pulsar neutron'], ['hole', 'Black hole', 'blackhole hole']], LIVE = SUNS.filter(s => s[0] !== 'hole');
/** A filter group: any = one of the chosen is enough; otherwise every chosen one must hold. Items: [key, name, words that ask for it]. A slider: at(0…1) is its value. */
export const THINGS = [
  { key: 'world', name: 'Planets', color: '#86c98d', words: 'planet world exoplanet', groups: [
    { id: 'has', name: 'Has all of', items: [['water', 'Water', 'ocean sea wet earth-like earthlike'], ['lava', 'Lava', 'molten volcano volcanic'], ['land', 'Land', 'continent earth-like earthlike'], ['ice', 'Ice', 'icy frozen'], ['cloud', 'Clouds', 'cloudy'], ['leaf', 'Plants', 'life living alive habitable'], ['ring', 'Rings', 'ringed ring']] },
    { id: 'hue', name: 'Plants colored', any: true, items: [['green', 'Green', 'green'], ['gold', 'Golden', 'golden yellow'], ['rust', 'Red to brown', 'red brown'], ['blue', 'Blue', 'blue teal'], ['violet', 'Purple', 'purple violet'], ['black', 'Nearly black', 'black']] },
    { id: 'sea', name: 'Seas of', any: true, items: [['water', 'Water seas', ''], ['ammonia', 'Ammonia seas', 'ammonia'], ['methane', 'Methane seas', 'titan'], ['nitrogen', 'Nitrogen seas', ''], ['dioxide', 'Carbon dioxide seas', ''], ['brimstone', 'Sulfur dioxide seas', ''], ['sulfur', 'Molten sulfur seas', 'sulfur']] },
    { id: 'air', name: 'Air with all of', items: [['O2', 'Oxygen', 'oxygen'], ['N2', 'Nitrogen', 'nitrogen'], ['CO2', 'Carbon dioxide', 'dioxide co2'], ['H2O', 'Steam', 'steam steamy vapor'], ['CH4', 'Methane', 'methane'], ['NH3', 'Ammonia', ''], ['SO2', 'Sulfur dioxide', 'sulphur so2'], ['H2', 'Hydrogen', 'hydrogen']] },
    { id: 'chem', name: 'Chemistry', items: [['breathe', 'Air you could breathe', 'breathable breathe'], ['boiling', 'Boiling seas', 'boiling boil'], ['frozen', 'Seas frozen over', 'snowball'], ['hidden', 'Ocean hidden inside', 'subsurface hidden'], ['stew', 'Hothouse like Venus', 'hothouse greenhouse venus venus-like'], ['airless', 'No air', 'airless'], ['field', 'Magnetic field', 'magnetic'], ['solid', 'Solid core', 'core'], ['carbon', 'Made of carbon', 'carbon graphite']] },
    { id: 'kind', name: 'Is any of', any: true, items: [['rock', 'Rocky', 'terrestrial rock'], ['small', 'Small Neptune', 'neptune mini sub-neptune'], ['gas', 'Gas giant', 'jupiter giant gas'], ['moon', 'Moon', 'exomoon'], ['lump', 'Lumpy moon', 'irregular lump']] },
    { id: 'sun', name: 'Circles any of', any: true, items: [...SUNS.slice(0, -1), ['hole', 'Black hole', 'blanet blackhole hole'], ['quasar', 'Quasar', 'quasar']] },
    { id: 'with', name: 'Its suns include all of', items: SUNS },
    { id: 'is', name: '', items: [['zone', 'Goldilocks zone', 'goldilocks habitable temperate'], ['lock', 'Always faces its star', 'locked tidally'], ['dusk', 'Lava side, green ring, icy side', 'twilight sunset'], ['eye', 'Eyeball, thawed on one side', 'eyeball'], ['real', 'Really found', 'real known confirmed discovered']] }],
    sliders: [{ id: 'moons', name: 'Moons', ...stops(MANY), words: 'moon', text: v => v }, { id: 'suns', name: 'Suns', ...count(1, 7), words: 'sun star', text: v => v }, { id: 'size', name: 'Size', ...log(0.01, 22), text: EARTHS }, { id: 'heat', name: 'Warmth', ...log(25, 3200), text: deg }, far(4, 1e5)] },
  { key: 'star', name: 'Stars', color: '#ffe3a8', words: 'star sun', groups: [
    { id: 'kind', name: 'Is any of', any: true, items: [['red', 'Red dwarf', 'red'], ['orange', 'Orange dwarf', 'orange'], ['sol', 'Sun-like', 'sunlike sun-like yellow'], ['white', 'White', ''], ['blue', 'Blue', 'hot'], ['big', 'Giant', 'giant'], ['vast', 'Supergiant', 'hypergiant largest biggest'], ['dead', 'White dwarf', 'dwarf dead']] },
    { id: 'dye', name: 'Colored by its gas', any: true, items: [['green', 'Green', 'green'], ['cyan', 'Blue', ''], ['pink', 'Pink', 'pink salmon'], ['soot', 'Carbon red', 'carbon soot']] },
    { id: 'is', name: '', items: [['host', 'Has known planets', 'planets'], ['real', 'In a catalogue', 'real known']] }, { id: 'with', name: 'Together with all of', items: LIVE.slice(0, -1) }],
    sliders: [{ id: 'suns', name: 'Stars together', ...count(1, 7), words: 'sun star', text: v => v }, { id: 'size', name: 'Size', ...log(0.008, 2200), text: v => `${big(v)} × Sun` }, { id: 'heat', name: 'Surface', ...log(2000, 60000), text: v => `${big(v)} K` }, far(4, 1e5)] },
  { key: 'hole', name: 'Black holes', color: '#f0a35c', words: 'hole blackhole black', groups: [{ id: 'has', name: 'Has all of', items: [['eats', 'Actively feeding', 'feeding actively eating fed hungry'], ['fed', 'Glowing gas', 'glowing disc disk bright'], ['jet', 'Jets', 'jet'], ['world', 'Planets', 'blanet planet']] }, { id: 'with', name: 'Together with', any: true, items: LIVE }, { id: 'kind', name: 'Is any of', any: true, items: [['star', 'Left by a star', 'stellar'], ['giant', 'Heart of a galaxy', 'supermassive giant']] }, { id: 'is', name: '', items: [['real', 'Really found', 'real known']] }],
    sliders: [{ id: 'mass', name: 'Mass', ...log(3, 1e11), text: v => `${big(v)} Suns` }, far(1500, 3e10)] },
  { key: 'quasar', name: 'Quasars', color: '#7fb4ff', words: 'quasar', groups: [{ id: 'has', name: 'Has all of', items: [['eats', 'Actively feeding', 'feeding actively eating fed hungry'], ['jet', 'Jets', 'jet'], ['world', 'Planets', 'planet']] }, { id: 'kind', name: 'Is any of', any: true, items: [['Quasar', 'Quasar', ''], ['Blazar', 'Blazar', 'blazar'], ['Radio galaxy', 'Radio galaxy', 'radio'], ['Active galaxy', 'Active galaxy', 'active']] }], sliders: [{ id: 'mass', name: 'Mass', ...log(1e6, 1e11), text: v => `${big(v)} Suns` }, far(1e7, 3e10)] },
  { key: 'neutron', name: 'Neutron stars', color: '#9cc4ff', words: 'neutron pulsar', groups: [{ id: 'has', name: 'Has', items: [['world', 'Planets', 'planet']] }, { id: 'with', name: 'Together with', any: true, items: SUNS }, { id: 'kind', name: 'Is any of', any: true, items: [['P', 'Pulsar', 'pulsar'], ['M', 'Magnetar', 'magnetar magnetic'], ['X', 'Quiet', 'quiet']] }], sliders: [{ id: 'spin', name: 'Turns a second', ...log(0.01, 720), text: v => +v.toPrecision(2) }, far(300, 3e5)] },
  { key: 'event', name: 'Events and rare sights', color: '#ff9d7a', words: 'event happening phenomenon phenomena sight rare merger merging merge collision colliding collide crash crashing', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['holes', 'Black holes merging', 'black hole blackhole wave gravitational'], ['stars', 'Stars merging', 'star'], ['neutron', 'Neutron stars colliding', 'neutron kilonova'], ['worlds', 'Planets colliding', 'planet world'], ['eaten', 'Star being eaten', 'eaten devoured torn tidal swallowed'], ['birth', 'Stars born from a black hole', 'birth born wake runaway'], ['blast', 'Exploded star', 'supernova explosion exploded'], ['flung', 'Erupting or fleeing star', 'eruption erupting echo bow tail shell'], ['crash', 'Galaxies colliding', 'galaxy ring']] }, { id: 'is', name: '', items: [['real', 'Really found', 'real known']] }],
    sliders: [{ id: 'far', name: 'Distance from where you are', ...log(4, 3e10), text: v => `${big(v)} ly` }] },
  { key: 'galaxy', name: 'Galaxies', color: '#c4b5f0', words: 'galaxy', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['s', 'Spiral', ''], ['e', 'Elliptical', ''], ['s0', 'Lenticular', ''], ['i', 'Irregular', ''], ['sd', 'Dwarf', '']] }], sliders: [{ id: 'size', name: 'Width', ...log(800, 1e6), text: v => `${big(v)} ly` }, far(5e4, 1e10)] },
  { key: 'nebula', name: 'Nebulae', color: '#e58fae', words: 'nebula cloud', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['sfr', 'Star nursery', 'forming nursery'], ['en', 'Glowing gas', 'emission'], ['rn', 'Reflecting dust', 'reflection'], ['pn', 'Dying star', 'planetary'], ['snr', 'Exploded star', 'supernova remnant']] }], sliders: [{ id: 'size', name: 'Width', ...log(0.1, 2000), text: v => `${big(v)} ly` }, far(300, 3e6)] },
  { key: 'cluster', name: 'Star clusters', color: '#ffe9c0', words: 'cluster', groups: [{ id: 'kind', name: 'Is any of', any: true, items: [['oc', 'Open', ''], ['gc', 'Globular', '']] }], sliders: [{ id: 'age', name: 'Age', ...log(1e6, 1.4e10), text: v => `${big(v)} years` }, far(150, 3e5)] },
];
/** How many moons a planet has. */
const brood = (sys, b) => b.brood ??= sys.bodies.reduce((n, x) => n + (x.parent === b), 0);
export const blank = key => ({ thing: key, on: {}, off: {}, range: {} });
const thingOf = k => THINGS.find(t => t.key === k);

/** Moons really counted round our own. */
const MOONS = { Earth: 1, Mars: 2, Jupiter: 97, Saturn: 274, Uranus: 29, Neptune: 16 }, OURS = { Earth: 'water land cloud leaf ice', Venus: 'land cloud', Mars: 'land ice cloud', Mercury: 'land', Moon: 'land', Io: 'land lava', Europa: 'ice', Ganymede: 'ice', Callisto: 'ice', Jupiter: 'cloud ring', Saturn: 'cloud ring', Uranus: 'cloud ring', Neptune: 'cloud ring' }, WARM = { Mercury: 440, Venus: 737, Earth: 288, Mars: 210, Jupiter: 165, Saturn: 134, Uranus: 76, Neptune: 72, Moon: 250, Io: 130, Europa: 102, Ganymede: 110, Callisto: 134 };
const sunKind = f => f.neutron ? 'neutron' : f.spect === 'BH' ? 'hole' : /^D/.test(f.spect ?? '') ? 'dead' : f.R > 6 ? 'big' : f.neutron ? 'neutron' : f.T < 3950 ? 'red' : f.T > 6300 ? 'hot' : f.T > 5200 ? 'sol' : 'orange';
const starKind = f => /^D/.test(f.spect ?? '') ? 'dead' : f.L > 2e4 && f.R > 15 ? 'vast' : f.R > 6 && f.T < 7500 ? 'big' : f.T < 3950 ? 'red' : f.T < 5250 ? 'orange' : f.T < 6050 ? 'sol' : f.T < 10000 ? 'white' : 'blue';
const dyeKind = f => { if (!f.tone || !isDyed(f)) return ''; if (f.why === 'soot') return 'soot'; const w = colorWord(f.tone); return /green/.test(w) ? 'green' : /blue|cyan|violet/.test(w) ? 'cyan' : 'pink'; };

/** Which leaves count as which color. Purple-black is both. */
const HUES = { green: /green|olive/, gold: /yellow|gold|amber|bronze/, rust: /red|rust|russet|brown|orange/, blue: /blue|teal/, violet: /purple|violet|indigo/, black: /black/ };

/** The colors of all that grows on a world. */
const huesOf = b => b.crust?.leaf ? [b.crust.hue ?? 'green', ...(b.crust.kin ?? []).map(k => k.hue)] : [];
const SEAS = { ammonia: 'ammonia', methane: 'methane', nitrogen: 'nitrogen', dioxide: 'carbon dioxide', brimstone: 'sulfur dioxide', sulfur: 'molten sulfur', water: 'water' };

export class Finder {
  constructor(cat, ours) { this.cat = cat; this.ours = ours; this.from = Math.floor(Math.random() * STARS * 0.99); this.fromHole = Math.floor(Math.random() * HOLES * 0.99); }
  /** Words that name kinds and traits rather than one thing: "lava water planet", "planets with 3 moons". A filled-in set of filters, or null. */
  static asks(q) {
    if (/\b(and|or|either)\b|[()&|/]/i.test(q)) {      // joined by hand: read with care for what belongs to what
      const wants = [], text = ` ${q.toLowerCase()} `.replace(/ (?:more than|over) (\d+) (moon|sun|star)s?(?= )/g, (_, n, w) => { wants.push([w, +n + 1]); return ' '; }).replace(/ (?:at least |with )?(\d+)\+?(?: or more)? (moon|sun|star)s?(?= )/g, (_, n, w) => { wants.push([w, +n]); return ' '; }), out = [];
      for (const t of THINGS) { const r = read(t, text, wants); if (!r) continue; const s = blank(t.key); for (const c of r.rule) for (const p of c) { const l = (p.no ? s.off : s.on)[p.g] ??= []; if (!l.includes(p.k)) l.push(p.k); } s.rule = r.rule; s.range = r.range; settle(t, s); if (r.rule.length) out.push({ s, weight: r.named ? 4 : t.key === 'world' ? 1 : 0 }); }
      out.sort((a, b) => b.weight - a.weight); if (out.length) return out.filter(x => x.weight === out[0].weight).slice(0, 2).map(x => ({ state: x.s, label: Finder.say(x.s) }));
    }
    const text = ` ${q.toLowerCase().replace(/[^a-z0-9+ -]/g, ' ').replace(/magnetic fields?/g, 'magnetic').replace(/carbon dioxide(?! (sea|ocean))/g, 'co2').replace(/sulph?ur dioxide(?! (sea|ocean))/g, 'so2').replace(/frozen (seas?|oceans?)|(seas?|oceans?) frozen over/g, 'snowball')} `, wants = [], never = []; let rest = text.replace(/ (?:without|no|not|minus|except)(?: an?| any)? ([a-z-]+)(?= )/g, (_, w) => { never.push(w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1')); return ' '; }).replace(/ (?:more than|over) (\d+) (moon|sun|star)s? /g, (_, n, w) => { wants.push([w, +n + 1]); return ' '; }).replace(/ (?:at least |with )?(\d+)\+?(?: or more)? (moon|sun|star)s? /g, (_, n, w) => { wants.push([w, +n]); return ' '; }).replace(/ (binary|double) /g, () => { wants.push(['sun', 2]); return ' '; }).replace(/ (triple|trinary) /g, () => { wants.push(['sun', 3]); return ' '; });
    const words = rest.split(/\s+/).filter(w => w && !/^(a|an|the|near|nearby|nearest|closest|random|some|any|to|me|find|show|with|and|or|that|has|have|had|in|of|on|orbit|orbiting|orbited|around|round|circling|circle|circled|system|like|as|at|by|its|it|is|are|be|being|for|from|whose|which|where|host|light|source|together|both|all|my|here|there|now|finding|look|looking|about|companion|pair)$/.test(w)).map(w => w.replace(/ies$/, 'y').replace(/^nebulae$/, 'nebula').replace(/^(?!gas$)(.*[^s])s$/, '$1')).filter(w => w !== 'zone');
    if (!words.length && !wants.length && !never.length) return [];
    const out = [];
    for (const t of THINGS) {
      const s = blank(t.key); let named = false, fit = true, sure = 0; const phrase = words.join(' ');
      let left = [...words]; const green = words.some(w => /^(plant|leaf|leave|life|foliage|vegetation|forest)$/.test(w));      // "blue" is a sun, unless plants are spoken of
      for (const g of t.groups) for (const [k, name] of g.items) { const n = name.toLowerCase().replace(/s$/, '').split(' '); if (n.length > 1 && phrase.includes(n.slice(0, 2).join(' '))) { (s.on[g.id] ??= []).push(k); sure += 0.6; left = left.filter(w => !n.includes(w)); } }
      if (t.key === 'event' && words.includes('hole') && !words.some(w => /^(wake|born|birth|star|runaway)$/.test(w))) { s.on.kind = ['holes']; left = left.filter(w => !/^(black|hole)$/.test(w)); }
      if (t.key === 'event' && words.some(w => /^(born|birth|wake)$/.test(w))) { s.on.kind = ['birth']; left = []; named = true; }
      for (const w of never) { const moon = w === 'moon' && t.sliders.some(x => x.id === 'moons'); const g = !moon && t.groups.find(g => g.items.some(([, name, more]) => `${name.toLowerCase()} ${more}`.split(' ').some(x => x === w || x.replace(/s$/, '') === w))); if (g) (s.off[g.id] ??= []).push(g.items.find(([, name, more]) => `${name.toLowerCase()} ${more}`.split(' ').some(x => x === w || x.replace(/s$/, '') === w))[0]); else { const sl = t.sliders.find(x => x.words?.split(' ').includes(w)); if (sl?.id === 'moons') s.range.moons = [0, 0]; else fit = false; } }
      for (const w of left) {
        if (w.length < 3) { fit = false; break; } if (t.words.split(' ').includes(w)) { named = true; continue; }
        const hit = t.groups.filter(g => g.id !== 'hue' || green).flatMap(g => g.items.filter(([, name, more]) => `${name.toLowerCase()} ${more}`.split(' ').some(x => x !== 'star' && x !== 'dwarf' && ( x === w || x.replace(/s$/, '') === w || w.length > 3 && x.startsWith(w)))).map(i => [g.id, i[0]])); if (!hit.length) { fit = false; break; }
        if (t.key === 'world') { const own = { carbon: ['chem', 'carbon'], sulfur: ['sea', 'sulfur'], sulphur: ['sea', 'sulfur'], methane: ['air', 'CH4'], ammonia: ['air', 'NH3'], nitrogen: ['air', 'N2'], oxygen: ['air', 'O2'] }[w]; if (own) hit.splice(0, hit.length, own); }
        const pure = hit.filter(([g]) => g === hit[0][0]); for (const [g, k] of t.groups.find(g => g.id === pure[0][0]).any ? pure.slice(0, 1) : pure) if (!(s.on[g] ??= []).includes(k)) s.on[g].push(k);
      }
      for (const [w, n] of wants) { const sl = t.sliders.find(x => x.words?.split(' ').includes(w)); if (!sl) { fit = false; break; } s.range[sl.id] = [Math.min(1, sl.of(n)), 1]; }
      if (t.key === 'neutron' && s.on.with?.includes('neutron') && phrase.split('neutron').length < 3) { named = true; s.on.with = s.on.with.filter(k => k !== 'neutron'); if (!s.on.with.length) delete s.on.with; }
      // One sun named: that is what it circles. Two or more: all of them at once.
      if (t.key === 'world') { const all = [...new Set([...(s.on.sun ?? []), ...(s.on.with ?? [])])]; delete s.on.sun; delete s.on.with; if (all.length > 1) s.on.with = all; else if (all.length) s.on.sun = all; }
      // A star with another: the first named is the one meant, the rest are its company.
      if (t.key === 'star' && s.on.with) { const at = k => phrase.indexOf(SUNS.find(x => x[0] === k)?.[1].toLowerCase() ?? '\0'), l = [...new Set([...(s.on.kind ?? []), ...s.on.with])].sort((a, b) => at(a) - at(b)); delete s.on.with; s.on.kind = l.slice(0, 1); if (l.length > 1) s.on.with = l.slice(1); }
      if (t.key === 'star' && !s.on.dye && !s.on.is && (s.on.kind ?? []).length && words.every(w => /dwarf|giant|supergiant|red|white|blue|orange|sun-like|sunlike/.test(w))) named = true;
      if (fit && (named || Object.keys(s.on).length || Object.keys(s.off).length || Object.keys(s.range).length)) out.push({ s, weight: (named ? 4 : 0) + sure + Object.values(s.on).flat().length * 0.1 });
    }
    return out.sort((a, b) => b.weight - a.weight).filter((x, i, l) => x.weight >= 4 || l[0].weight < 4).slice(0, 3).map(x => ({ state: x.s, label: Finder.say(x.s) }));
  }
  /** The families of all stars known to have planets, put together while nobody is waiting: the slowest part of any search for worlds. */
  warm() {
    if (this.warmed) return; this.warmed = true; const idle = window.requestIdleCallback ?? (f => setTimeout(() => f({ timeRemaining: () => 5 }), 40)), l = this.hosted(); let i = 0;
    const go = t => { const end = performance.now() + Math.max(2, Math.min(10, t.timeRemaining() - 1)); while (i < l.length && performance.now() < end) { const o = l[i++]; if (!o.system) familyOf(o, this.cat, describe(o), seedFor(o)); } if (i < l.length) idle(go); }; idle(go);
  }
  hosted() { const { cat } = this; return this.hosts ??= [...cat.stars, ...(cat.faint ?? [])].filter(o => o.host && o.dist > 0 && o.dist < 9e4).sort((a, b) => a.dist - b.dist); }
  /** Filters in words. */
  static say(s) {
    const t = thingOf(s.thing), picks = t.groups.flatMap(g => (s.on[g.id] ?? []).map(k => g.items.find(i => i[0] === k)[1].toLowerCase() + (g.id === 'hue' ? ' plants' : '')).concat((s.off?.[g.id] ?? []).map(k => `not ${g.items.find(i => i[0] === k)[1].toLowerCase()}`))), spans = t.sliders.filter(x => s.range[x.id]).map(x => `${x.name.toLowerCase()} ${Finder.span(x, s.range[x.id])}`);
    if (s.rule) return `${t.name}: ${[told(t, s.rule), ...spans].join(', ')}`;
    return t.name + (picks.length || spans.length ? `: ${[...picks, ...spans].join(', ')}` : '');
  }
  static span(sl, [a, b]) { const lo = sl.text(sl.at(a)), hi = sl.text(sl.at(b)); return a <= 0 && b >= 1 ? 'any' : lo === hi && b < 1 ? `${lo}` : b >= 1 ? `${lo} or more` : a <= 0 ? `up to ${hi}` : `${lo} to ${hi}`; }
  /** Why nothing can ever fit, if that is so. */
  static cannot(s) {
    if (s.thing !== 'world') return ''; const must = ruleOf(thingOf('world'), s).filter(c => c.every(p => !p.no && (p.g === 'sea' || p.g === 'has' && p.k === 'water'))); if (must.length < 2) return '';
    const sets = [...Object.keys(SEAS).map(k => [k]), ...PAIRS.map(p => p.slice(0, 2))]; if (sets.some(l => must.every(c => c.some(p => l.includes(p.k))))) return '';
    const l = new Set(must.flat().map(p => p.k)); return l.has('water') && (l.has('methane') || l.has('nitrogen')) && l.size === 2 ? `No world can have both: where ${l.has('methane') ? 'methane' : 'nitrogen'} is liquid, water is frozen as hard as rock.` : 'No world can have all of these at once: what keeps one liquid would freeze another or boil it away.';
  }
  /** The filters as a test: each trait set and each number looked up once. What must hold on its own is known early and rules most things out; mixed groups (more) are asked last. */
  tests(s) {
    const t = thingOf(s.thing), want = Object.fromEntries(t.groups.map(g => [g.id, null])), not = { ...want }, lim = {}, rest = [];
    for (const c of ruleOf(t, s)) { const g = t.groups.find(x => x.id === c[0].g), one = c.length === 1; if (one && c[0].no) (not[g.id] ??= new Set()).add(c[0].k); else if (one && !g.any) (want[g.id] ??= new Set()).add(c[0].k); else if (g.any && !want[g.id] && c.every(p => p.g === g.id && !p.no)) want[g.id] = new Set(c.map(p => p.k)); else rest.push(c); }
    const more = has => rest.every(c => c.some(p => !!has(p.g, p.k) !== !!p.no)), loose = (g, ...l) => rest.some(c => c.some(p => p.g === g && !p.no && l.includes(p.k)));
    for (const x of t.sliders) { const r = s.range[x.id]; if (r && (r[0] > 0 || r[1] < 1)) lim[x.id] = [r[0] <= 0 ? -Infinity : x.at(r[0]) * (x.steps ? 1 : 0.9999), r[1] >= 1 ? Infinity : x.at(r[1]) * (x.steps ? 1 : 1.0001)]; }
    const inside = (id, v) => { const r = lim[id]; return !r || v >= r[0] && v <= r[1]; };
    return { want, not, lim, inside, more, loose, mixed: rest.length > 0, all: (id, has) => (!want[id] || [...want[id]].every(k => has(k))) && (!not[id] || ![...not[id]].some(k => has(k))), any: (id, k) => (!want[id] || want[id].has(k)) && !not[id]?.has(k) };
  }
  /** One after another, everything looked at: a match, or nothing. Known things first. */
  *run(s) {
    const T = this.tests(s), { cat } = this, dso = (d, about) => ({ name: d.extra || !d.name ? d.id : d.name, about, pc: d.deep.pc ?? comoving(d.deep.z), go: () => d, real: !d.endless });
    if (s.thing === 'world') { yield* this.worlds(T); return; }
    if (s.thing === 'star') { yield* this.stars(T); return; }
    if (s.thing === 'hole') { yield* this.holes(T); return; }
    if (s.thing === 'event') { yield* this.events(T); return; }
    if (s.thing === 'neutron' && (T.mixed || T.want.has || T.want.with || T.not.with || T.not.has)) { yield* this.embers(T); return; }
    const L = { quasar: () => [...cat.dsos, ...(cat.holes ?? []), ...(cat.far ?? [])].filter(d => /^(bh|qso)$/.test(d.type) && (d.type === 'qso' || d.deep?.jet)), neutron: () => (cat.pulsars ?? []).filter(d => !d.deep.lost), galaxy: () => cat.dsos.filter(d => /^(s|e|s0|i|sd)$/.test(d.type)), nebula: () => cat.dsos.filter(d => /^(bn|sfr|en|rn|pn|snr)$/.test(d.type)), cluster: () => cat.dsos.filter(d => /^(oc|gc)$/.test(d.type)) }[s.thing]();
    for (const d of L) {
      const p = d.deep; if (!p) { yield; continue; } const pc = p.pc ?? (p.z ? comoving(p.z) : 0); if (!(pc > 0) || !T.inside('far', pc * LY)) { yield; continue; }
      let ok = false, about = d.typeName;
      if (s.thing === 'quasar') { const kind = d.type === 'qso' ? d.typeName : 'Active galaxy'; ok = T.any('kind', kind) && T.all('has', k => k === 'jet' ? p.jet > 0 : k === 'eats' ? feeding(d) : !!blanetFamily(d)) && (!T.lim.mass || T.inside('mass', p.mass ?? 0)); about = [kind, p.mass ? `${big(p.mass)} Suns` : ''].filter(Boolean).join(', '); }
      else if (s.thing === 'neutron') { ok = T.any('kind', p.sort === 'R' ? 'P' : p.sort) && T.inside('spin', 1 / p.p); about = p.p < 1 ? `${+(1 / p.p).toPrecision(3)} turns a second` : `one turn in ${+p.p.toPrecision(3)} s`; }
      else if (s.thing === 'cluster') ok = T.any('kind', d.type) && (!T.lim.age || p.age && T.inside('age', p.age * 1e9));
      else { ok = T.any('kind', d.type === 'bn' ? 'en' : d.type) && (!T.lim.size || p.r && T.inside('size', p.r * 2 * LY)); if (s.thing === 'galaxy' && p.r) about = `${d.typeName}, ${big(p.r * 2 * LY)} ly wide`; }
      yield ok && T.more((g, k) => g === 'kind' ? s.thing === 'quasar' ? (d.type === 'qso' ? d.typeName : 'Active galaxy') === k : s.thing === 'neutron' ? (p.sort === 'R' ? 'P' : p.sort) === k : (d.type === 'bn' ? 'en' : d.type) === k : g === 'has' ? k === 'jet' ? p.jet > 0 : k === 'eats' ? feeding(d) : !!blanetFamily(d) : false) ? dso(d, about) : undefined;
    }
  }
  /** Whether one world has one trait. */
  trait(g, k, b, sys, o) {
    if (g === 'has') return this.shows(b, k); if (g === 'sea') return chemTags(b).has('sea-' + k); if (g === 'air') return chemTags(b).has('air-' + k); if (g === 'chem') return chemTags(b).has(k); if (g === 'hue') return huesOf(b).some(h => HUES[k].test(h));
    if (g === 'kind') { const kind = b.lump ? 'lump' : b.parent ? 'moon' : b.deep ? b.R < 5.5 ? 'small' : 'gas' : 'rock'; return kind === k || kind === 'lump' && k === 'moon'; }
    if (g === 'is') return k === 'zone' ? b.T > 235 && b.T < 325 : k === 'real' ? !(sys.drawn || b.parent) : k === 'lock' ? !!b.locked : k === 'dusk' ? !!b.crust?.dusk?.melt : !!(b.crust?.dusk && !b.crust.dusk.melt || b.crust?.eye);
    return k === 'quasar' ? !!sys.quasar : k === 'hole' ? !!sys.hole && !sys.quasar || sys.remnant === 'hole' : !(sys.hole && !sys.mates) && [sunKind(sys.star.facts), ...(sys.mates?.stars ?? []).map(m => sunKind(m.facts))].includes(k);
  }
  shows(b, k) { return this.shown_(b)[k]; }
  shown_(b) { return b.shows_ ??= ({ water: b.sort === 'ocean' || b.sort === 'earth', lava: !!(b.lava || b.crust?.molten), land: b.kind === 'rock' && b.sort !== 'ocean' && !b.lump, ice: b.kind === 'ice' || b.crust?.ice > 0.05, cloud: !!(b.cloud || b.deep), leaf: !!b.crust?.leaf, ring: !!(b.ringed || b.rings) }); }
  fits(T, b, sys, o, f, zone = true) {
    if (b.mini) return false;      // crumbs would bury everything else
    const has = k => ({ water: b.sort === 'ocean' || b.sort === 'earth', lava: !!(b.lava || b.crust?.molten), land: b.kind === 'rock' && b.sort !== 'ocean' && !b.lump, ice: b.kind === 'ice' || b.crust?.ice > 0.05, cloud: !!(b.cloud || b.deep), leaf: !!b.crust?.leaf, ring: !!(b.ringed || b.rings) })[k];
    const kind = b.lump ? 'lump' : b.parent ? 'moon' : b.deep ? b.R < 5.5 ? 'small' : 'gas' : 'rock';
    if (T.want.kind ? !(T.want.kind.has(kind) || kind === 'lump' && T.want.kind.has('moon')) : !!b.parent && !T.loose('kind', 'moon', 'lump')) return false;
    if (T.not.kind && (T.not.kind.has(kind) || kind === 'lump' && T.not.kind.has('moon'))) return false;
    if (!T.inside('size', b.R ?? b.km / 6371) || !T.inside('heat', b.T) || !T.all('has', has) || !this.made(T, b)) return false;
    if (T.not.is && (T.not.is.has('zone') && b.T > 235 && b.T < 325 || T.not.is.has('real') && !(sys.drawn || b.parent))) return false;
    if (T.want.is && (T.want.is.has('zone') && !(b.T > 235 && b.T < 325) || T.want.is.has('real') && (sys.drawn || b.parent))) return false;
    if (T.want.is?.has('lock') && !b.locked || T.not.is?.has('lock') && b.locked) return false;
    for (const [k, is] of [['dusk', b.crust?.dusk?.melt], ['eye', b.crust?.dusk && !b.crust.dusk.melt || b.crust?.eye]]) if (T.want.is?.has(k) && !is || T.not.is?.has(k) && is) return false;
    if (T.want.hue || T.not.hue) { const hues = huesOf(b), like = l => [...l ?? []].some(k => hues.some(h => HUES[k].test(h))); if (T.want.hue && !like(T.want.hue) || like(T.not.hue)) return false; }
    if (T.lim.moons && !T.inside('moons', b.parent ? 0 : brood(sys, b))) return false;
    return !T.mixed || T.more((g, k) => this.trait(g, k, b, sys, o));
  }
  /** What it is made of. */
  made(T, b) { if (!T.want.sea && !T.want.air && !T.want.chem && !T.not.sea && !T.not.air && !T.not.chem) return true; const t = chemTags(b); return (!T.want.sea || [...T.want.sea].some(k => t.has('sea-' + k))) && !(T.not.sea && [...T.not.sea].some(k => t.has('sea-' + k))) && T.all('air', k => t.has('air-' + k)) && T.all('chem', k => t.has(k)); }
  row(b, sys, o, pc) {
    const c = b.chem, has = [c?.mate ? `${seasOf(c).map(l => SEAS[l]).join(' and ')} seas` : c?.liquid && c.liquid !== 'water' ? `${SEAS[c.liquid]} seas` : c?.boil ? 'boiling water' : c?.frozen ? 'frozen seas' : b.sort === 'ocean' ? 'all water' : b.sort === 'earth' ? 'water' : '', c?.breathe ? 'air you could breathe' : '', b.lava ? 'lava' : '', b.crust?.leaf ? `${b.crust.kin ? `${[b.crust.hue, ...b.crust.kin.map(k => k.hue)].join(', ').replace(/, ([^,]+)$/, ' and $1')} ` : b.crust.hue ? `${b.crust.hue} ` : ''}plants` : '', b.ringed ? 'rings' : ''].filter(Boolean), n = b.parent ? 0 : brood(sys, b), suns = sys.hole && !sys.mates ? 0 : sys.mates?.count ?? 1, others = sys.remnant ? (sys.mates?.stars ?? []).map(m => SUNS.find(s => s[0] === sunKind(m.facts))[1].toLowerCase()) : [], body = b.name;
    return { name: b.name, about: [`${EARTHS(b.R ?? b.km / 6371)}, ${celsius(b.T)}`, ...has, n ? `${n} moon${n > 1 ? 's' : ''}` : '', sys.remnant ? `circles a ${sys.remnant === 'hole' ? 'black hole' : 'neutron star'}${others.length ? ` and a ${others.join(' and a ')}` : ''}` : suns > 1 ? `${suns} suns` : sys.hole ? `circles a ${sys.quasar ? 'quasar' : 'black hole'}` : ''].filter(Boolean).join(', '), pc, real: !sys.drawn && !b.parent, go: () => { const was = this.cat.unlisted && o.endless ? this.cat.unlisted(o) : o; return this.cat.worldIn(was, body); } };
  }
  *worlds(T) {
    const { cat } = this, heavy = ['hole', 'quasar'], ends = ['hole', 'neutron'], only = l => T.want.sun && [...T.want.sun].every(k => l.includes(k)), mixed_ = !!T.want.with, holeOnly = !mixed_ && only(heavy), holes = !mixed_ && T.any('sun', 'hole') || !mixed_ && T.any('sun', 'quasar'), suns = T.lim.suns;
    const near_ = sys => { if (!T.want.with && !T.not.with) return true; const kinds = [sunKind(sys.star.facts), ...(sys.mates?.stars ?? []).map(m => sunKind(m.facts))]; return T.all('with', k => kinds.includes(k)); }, gone = [...(T.want.with ?? [])].some(k => ends.includes(k)), dead = gone || T.loose('sun', ...ends) || T.loose('with', ...ends) || T.want.sun && ends.some(k => T.want.sun.has(k)), noStar = gone || T.want.sun && [...T.want.sun].every(k => ends.includes(k) || k === 'quasar'), fitHole = o => T.any('sun', isQuasar(o) ? 'quasar' : 'hole');
    const ember = function* (o, sys) { if (!sys || !near_(sys) || T.lim.suns && !T.inside('suns', sys.mates?.count ?? 1) || T.want.sun && ![sunKind(sys.star.facts), ...(sys.mates?.stars ?? []).map(m => sunKind(m.facts))].some(k => T.any('sun', k))) return; for (const b of sys.bodies) if (this.fits(T, b, sys, o)) yield this.row(b, sys, o, o.deep.pc); }.bind(this);
    if (T.any('sun', 'neutron') || gone) for (const o of cat.pulsars ?? []) { if (!hasKnown(o) || !T.inside('far', o.deep.pc * LY)) continue; yield* ember(o, blanetFamily(o)); yield; }
    if (!noStar) {
      if (T.any('sun', 'sol') && T.inside('suns', 1) && T.all('with', k => k === 'sol')) for (const b of this.ours()) {
        const t = OURS[b.name]?.split(' ') ?? [], R = b.km / 6371, kind = b.of ? 'moon' : b.deep ? R < 5.5 ? 'small' : 'gas' : 'rock', heat = WARM[b.name];
        if (((T.want.kind ? T.want.kind.has(kind) : !b.of || T.loose('kind', 'moon')) && !T.not.kind?.has(kind)) && T.all('has', k => t.includes(k)) && this.made(T, b) && T.inside('size', R) && T.inside('heat', heat) && T.inside('moons', MOONS[b.name] ?? 0) && !T.lim.far && !['lock', 'dusk', 'eye'].some(k => T.want.is?.has(k)) && !(T.want.hue && !(b.name === 'Earth' && T.want.hue.has('green'))) && !(T.not.hue?.has('green') && b.name === 'Earth') && !(T.want.is?.has('zone') && !/^(Earth|Moon|Mars)$/.test(b.name)) && T.more((g, k) => g === 'has' ? t.includes(k) : g === 'kind' ? k === kind : g === 'hue' ? k === 'green' && b.name === 'Earth' : g === 'sun' || g === 'with' ? k === 'sol' : g === 'is' ? k === 'real' || k === 'zone' && /^(Earth|Moon|Mars)$/.test(b.name) : chemTags(b).has(g === 'chem' ? k : `${g}-${k}`))) yield { name: b.name, about: `${EARTHS(R)}, ${celsius(heat)}${MOONS[b.name] ? `, ${MOONS[b.name]} moon${MOONS[b.name] > 1 ? 's' : ''}` : ''}`, pc: 1e-6, near: 'Our own', real: true, go: () => this.cat.search(b.name, 1)[0].obj }; else yield;
      }
      for (const o of this.hosted()) {
        if (!T.inside('far', o.dist * LY)) { yield; continue; } const f = describe(o); if (!T.any('sun', sunKind(f))) { yield; continue; }
        const sys = familyOf(o, cat, f, seedFor(o)); if (!near_(sys) || suns && !T.inside('suns', sys.mates?.count ?? 1)) { yield; continue; }
        for (const b of sys.bodies) if (this.fits(T, b, sys, o, f)) yield this.row(b, sys, o, o.dist); yield;
      }
    }
    if (holes && !T.inside('suns', 1) && holeOnly || holes && !suns) for (const o of this.giants()) { const sys = o.deep.pc && T.inside('far', o.deep.pc * LY) ? blanetFamily(o) : null; if (sys && fitHole(o)) for (const b of sys.bodies) if (this.fits(T, b, sys, o)) yield this.row(b, sys, o, o.deep.pc); yield; }
    if (T.want.sun?.has('quasar') || T.loose('sun', 'quasar')) for (const o of [...cat.dsos, ...(cat.holes ?? []), ...(cat.far ?? [])]) { if (o.type !== 'qso' || !o.deep) { yield; continue; } const pc = o.deep.pc ??= comoving(o.deep.z); if (!(pc > 0) || !T.inside('far', pc * LY)) { yield; continue; } const sys = blanetFamily(o); if (sys) for (const b of sys.bodies) if (this.fits(T, b, sys, o)) yield this.row(b, sys, o, pc); yield; }
    if (T.want.is?.has('real')) return;
    // Then the unlisted: whatever can be ruled out from the star alone is never grown further.
    const { lim } = T, plain = !T.loose('kind', 'moon', 'lump') && (!T.want.kind || !(T.want.kind.has('moon') || T.want.kind.has('lump'))), size = lim.size, heat = lim.heat; let R0 = size?.[0] ?? 0, R1 = size?.[1] ?? 1e9;
    if (plain && T.want.kind && !T.want.kind.has('rock')) R0 = Math.max(R0, 1.7); if (plain && T.want.kind && !T.want.kind.has('small') && T.want.kind.has('gas') && !T.want.kind.has('rock')) R0 = Math.max(R0, 5.5);
    if (plain && T.lim.moons?.[0] > 14) R0 = Math.max(R0, T.lim.moons[0] > 90 ? 5.5 : 1.75);
    const zone = T.want.is?.has('zone'), T0 = Math.max(heat?.[0] ?? 0, zone ? 235 : 0), T1 = Math.min(heat?.[1] ?? 1e9, zone ? 325 : 1e9);
    const asks = [...(T.want.with ?? [])], hub = asks.includes('hole') || T.want.sun && !T.want.sun.has('neutron'), others = hub ? asks.filter(k => k !== 'hole') : asks;
    yield { far: function* (k) {
      // Dead stars: their outline alone rules nearly all of them out.
      if (dead && (noStar && !(holeOnly && k % 2) || k % 3 === 2)) {
        const n = (this.from % 1e9 + k * (hub ? EVERY : 1)) % REMNANTS, at = hub ? n - n % EVERY : n, q = outline(at); if (!q.worlds || others.some(x => x !== q.mate && !(x === 'neutron' && !q.hole)) || asks.length > 2) { yield; return; }
        const o = dark(at); if (T.inside('far', o.deep.pc * LY)) yield* ember(o, blanetFamily(o)); yield; return; }
      if (holes && !suns && (holeOnly || k % 5 === 4)) { const o = hole((this.fromHole + k) % HOLES); if (fitHole(o) && T.inside('far', o.deep.pc * LY)) { const sys = blanetFamily(o); if (sys) for (const b of sys.bodies) if (this.fits(T, b, sys, o)) yield this.row(b, sys, o, o.deep.pc); } yield; return; }
      const o = star((this.from + k) % STARS); if (!T.inside('far', o.dist * LY)) { yield; return; }
      const f = describe(o); if (!T.any('sun', sunKind(f))) { yield; return; }
      if (T.want.with && 1 + (drawMates(f, o.seed)?.s.rows.length ?? 0) < T.want.with.size) { yield; return; }
      if (suns && !T.inside('suns', 1 + (drawMates(f, o.seed)?.s.rows.length ?? 0))) { yield; return; }
      const fam = drawFamily(o.label, f, o.seed); if (!fam.w.length || plain && !fam.w.some(w => { const t = 278.5 * f.L ** 0.25 / Math.sqrt(w[4]) * 0.93; return w[1] >= R0 && w[1] <= R1 && t >= T0 && t <= T1; })) { yield; return; }
      const sys = familyOf(o, cat, f, seedFor(o)); if (near_(sys)) for (const b of sys.bodies) if (this.fits(T, b, sys, o, f)) yield this.row(b, sys, o, o.dist); yield;
    }.bind(this) };
  }
  /** Neutron stars by the company they keep. */
  *embers(T) {
    const { cat } = this, kinds = sys => (sys?.mates?.stars ?? []).map(m => sunKind(m.facts)), test = (o, sys) => T.any('kind', o.deep.sort === 'R' ? 'P' : o.deep.sort) && T.inside('spin', 1 / o.deep.p) && T.all('has', () => !!sys?.bodies.length) && (!T.want.with || kinds(sys).some(k => T.any('with', k))) && !(T.not.with && kinds(sys).some(k => T.not.with.has(k))) && T.more((g, k) => g === 'kind' ? (o.deep.sort === 'R' ? 'P' : o.deep.sort) === k : g === 'with' ? kinds(sys).includes(k) : !!sys?.bodies.length);
    const row = (o, sys) => ({ name: o.extra || !o.name ? o.id : o.name, about: [`${+(1 / o.deep.p).toPrecision(3)} turns a second`, ...kinds(sys).map(k => `with a ${SUNS.find(s => s[0] === k)[1].toLowerCase()}`), sys?.bodies.length ? 'planets' : ''].filter(Boolean).join(', '), pc: o.deep.pc, real: !o.endless, go: () => o.endless ? cat.unlisted(o) : o });
    for (const o of cat.pulsars ?? []) { if (!hasKnown(o)) continue; const sys = blanetFamily(o); if (T.inside('far', o.deep.pc * LY) && test(o, sys)) yield row(o, sys); }
    yield { far: function* (k) { const n = (this.from % 1e9 + k) % REMNANTS, q = outline(n); if (q.hole || T.want.with && !T.want.with.has(q.mate) || T.want.has && !q.worlds) { yield; return; } const o = dark(n), sys = blanetFamily(o); yield T.inside('far', o.deep.pc * LY) && test(o, sys) ? row(o, sys) : undefined; }.bind(this) };
  }
  /** What is going on, nearest first, as seen from wherever the camera is. */
  *events(T) {
    const { cat } = this, P = this.at?.() ?? [0, 0, 0], from = o => { const pc = o.deep.pc; return Math.hypot(...o.v.map((v, i) => v * pc - P[i])); };
    const FLOCK = { wake: 'birth', spout: 'birth', struck: 'birth', cas: 'blast', tycho: 'blast', arcs: 'blast', vela: 'blast', threads: 'blast', loop: 'blast', rings: 'blast', lobes: 'flung', echo: 'flung', bow: 'flung', tail: 'flung', shells: 'flung', bullet: 'crash', infinity: 'crash', hoag: 'crash' };
    const kindOf = o => o.type === 'bang' ? o.bang.neutron ? 'neutron' : o.what : FLOCK[o.what] ?? '', row = o => ({ name: o.id, about: o.typeName, pc: from(o), real: !o.endless, go: () => o.endless ? cat.unlisted(o) : o }), ok = o => { const k = kindOf(o); return !!k && T.any('kind', k) && T.inside('far', from(o) * LY) && T.more((g, q) => g === 'is' ? !o.endless : q === k); }, real = !T.not.is?.has('real');
    if (real) for (const o of cat.wonders ?? []) yield ok(o) ? row(o) : undefined;
    if (real && T.any('kind', 'eaten')) for (const o of this.giants()) { yield eaten(o) && o.deep.pc > 0 && !o.deep.lost && T.inside('far', from(o) * LY) ? { ...row(o), about: `A black hole of ${big(o.deep.mass ?? 1e8)} Suns, pulling gas off a star` } : undefined; }
    if (T.want.is?.has('real')) return; yield 'far';
    const only = T.want.kind && [...T.want.kind].every(k => /^(birth|crash)$/.test(k)), step = 2100, seen = new Set(), ring = []; for (let r = 0; r < 14; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) ring.push([i, j]);
    // The clouds round the camera first, then ever farther out, all through the galaxy.
    if (!only) for (const [i, j] of ring) { const found = nebulae(P.map((v, k) => v + AXES.MID[k] * i * step + AXES.TURN[k] * j * step)).filter(o => !seen.has(o.id) && ok(o)).sort((a, b) => from(a) - from(b)); for (const o of found) { seen.add(o.id); yield row(o); } yield; }
    for (let k = 0; ; k++) { if (T.want.kind && !T.want.kind.has('eaten') && !T.want.kind.has('birth') && !T.want.kind.has('crash')) return; const o = k % 2 && T.any('kind', 'eaten') ? hole((this.fromHole + k) % HOLES) : oddity((this.fromHole + k) % ODDITIES); if (o.type === 'bh') yield eaten(o) && T.inside('far', from(o) * LY) ? { ...row(o), about: `A black hole of ${big(o.deep.mass)} Suns, pulling a star apart` } : undefined; else yield ok(o) ? row(o) : undefined; }
  }
  giants() { return this.bigs?.n === this.cat.index.length ? this.bigs : (this.bigs = Object.assign([...new Set(this.cat.index.map(e => e.obj).filter(o => o.type === 'bh' && o.deep))], { n: this.cat.index.length })); }
  *stars(T) {
    const { cat } = this, test = (o, f) => T.any('kind', starKind(f)) && (!T.want.dye || T.want.dye.has(dyeKind(f))) && T.inside('size', f.R) && T.inside('heat', f.T) && T.all('is', k => k === 'host' ? !!o.host : !o.endless), together = (o, f) => { if (!T.want.with && !T.not.with && !T.mixed) return true; const l = (o.pair ??= cat.pairs?.find(o) ?? null) || o.endless ? (familyOf(o, cat, f, seedFor(o)).mates?.stars ?? []).map(m => sunKind(m.facts)) : []; return T.all('with', k => l.includes(k)) && T.more((g, k) => g === 'kind' ? starKind(f) === k : g === 'dye' ? dyeKind(f) === k : g === 'with' ? l.includes(k) : k === 'host' ? !!o.host : !o.endless); };
    const row = (o, f, n) => ({ name: cat.starLabel(o), about: [`${big(f.R)} × the Sun`, `${big(f.T)} K`, n > 1 ? `${n} stars together` : ''].filter(Boolean).join(', '), pc: o.dist, real: !o.endless, go: () => o.endless ? cat.unlisted(o) : o });
    if (!T.want.is?.has('host')) { const f = describe({ kind: 'sun' }); if (test({}, f) && T.inside('suns', 1) && !T.lim.far) yield { name: 'Sun', about: 'Our own star', pc: 5e-6, near: 'Our own', real: true, go: () => cat.bodies[0] }; }
    for (const o of this.all ??= [...cat.stars, ...(cat.faint ?? [])].filter(o => o.dist > 0 && o.dist < 9e4).sort((a, b) => a.dist - b.dist)) {
      if (!T.inside('far', o.dist * LY)) { yield; continue; } const f = describe(o); if (!test(o, f)) { yield; continue; }
      const n = T.lim.suns ? (() => { const p = o.pair ??= cat.pairs?.find(o) ?? null; return p ? new Set(p.s.rows.flatMap(r => [...r.l, ...r.r])).size : 1; })() : 1; yield T.inside('suns', n) && together(o, f) ? row(o, f, n) : undefined;
    }
    if (T.want.is || T.want.dye) return;
    yield { far: function* (k) { const o = star((this.from + k) % STARS); if (!T.inside('far', o.dist * LY)) { yield; return; } const f = describe(o); if (!test(o, f)) { yield; return; } const n = 1 + (drawMates(f, o.seed)?.s.rows.length ?? 0); yield T.inside('suns', n) && (!T.want.with || n > T.want.with.size) && together(o, f) ? row(o, f, n) : undefined; }.bind(this) };
  }
  *holes(T) {
    if (T.want.with) {
      const { cat } = this, kinds = sys => (sys?.mates?.stars ?? []).map(m => sunKind(m.facts)); if (!T.any('kind', 'star') || T.want.is) return; yield 'far';
      for (let k = 0; ; k++) { const n = (Math.floor(this.from % 1e8) + k) % (REMNANTS / EVERY) * EVERY, q = outline(n); if (!T.any('with', q.mate) || T.want.has?.has('world') && !q.worlds) { yield; continue; } const o = dark(n), sys = blanetFamily(o); yield T.inside('far', o.deep.pc * LY) && T.inside('mass', o.deep.mass) && T.all('has', k => k === 'world' && !!sys?.bodies.length) ? { name: o.id, about: [`${big(o.deep.mass)} Suns`, `with a ${SUNS.find(s => s[0] === kinds(sys)[0])[1].toLowerCase()}`, sys.bodies.length ? 'planets' : ''].filter(Boolean).join(', '), pc: o.deep.pc, real: false, go: () => cat.unlisted(o) } : undefined; }
    }
    const test = o => { const d = o.deep, pc = d.pc ?? (d.z ? comoving(d.z) : 0); return pc > 0 && !d.lost && T.inside('far', pc * LY) && (!T.lim.mass || d.mass && T.inside('mass', d.mass)) && T.any('kind', d.mass > 1e4 ? 'giant' : 'star') && T.all('has', k => k === 'jet' ? d.jet > 0 : k === 'eats' ? !d.dark && feeding(o) : k === 'fed' ? !d.dark && (feeding(o) || d.puffy > 0.05 || d.thin > 0) : !!blanetFamily(o)) && T.more((g, k) => g === 'kind' ? (d.mass > 1e4 ? 'giant' : 'star') === k : g === 'is' ? !o.endless : g === 'with' ? (blanetFamily(o)?.mates?.stars ?? []).some(m => sunKind(m.facts) === k) : k === 'jet' ? d.jet > 0 : k === 'eats' ? !d.dark && feeding(o) : k === 'fed' ? !d.dark && (feeding(o) || d.puffy > 0.05 || d.thin > 0) : !!blanetFamily(o)); };
    const row = o => ({ name: o.id, about: [o.deep.mass ? `${big(o.deep.mass)} Suns` : 'mass not measured', !o.deep.dark && feeding(o) ? 'feeding' : '', o.deep.jet ? 'jets' : ''].filter(Boolean).join(', '), pc: o.deep.pc ?? comoving(o.deep.z), real: !o.endless, go: () => o.endless ? this.cat.unlisted(o) : o });
    for (const o of this.giants()) yield test(o) ? row(o) : undefined;
    if (T.want.is || T.want.kind && !T.want.kind.has('giant')) return; yield { far: function* (k) { const o = hole((this.fromHole + k) % HOLES); yield test(o) ? row(o) : undefined; }.bind(this) };
  }
}

/** One set of filters at work, a slice of time at a time. helpers: other processor cores to share the unlisted part with, once it proves long. */
export class Hunt {
  constructor(finder, state, want = 10, helpers = null) { Object.assign(this, { finder, state, want, helpers, gen: finder.run(state), known: [], grown: [], seen: 0, far: false, done: false, names: new Set(), mixed: state.thing === 'event', k: 0, spent: 0, ahead: new Map() }); }      // what goes on nearby counts, listed or not
  get busy() { return !this.done && !(this.far && (this.mixed ? 0 : this.known.length) + this.grown.length >= this.want); }
  keep(x) { if (x && !this.names.has(x.name)) { this.names.add(x.name); (this.far ? this.grown : this.known).push(x); } }
  *line() { for (;; this.k++) { if (this.k === this.shared) return; yield* this.one(this.k); } }
  /** Look on for about this many milliseconds. */
  step(ms) {
    const from = performance.now(), end = from + ms;
    while (this.busy) {
      if (this.one && this.k === this.shared) { if (this.helpers?.alive && this.helpers.hunt !== this) { this.ahead.clear(); this.helpers.take(this); } this.gather(); break; }
      for (let i = 0; i < 24 && this.busy; i++) { const { value: x, done } = this.gen.next(); if (done) { if (!this.one) { this.done = true; this.settle(); } break; } if (x === 'far' || x?.far) { this.far = true; this.settle(); if (x.far) { this.one = x.far; this.gen = this.line(); } continue; } if (this.far) this.seen++; this.keep(x); }
      if (performance.now() > end) break;
    }
    if (this.one && this.busy) { this.spent += performance.now() - from; if (this.shared === undefined && this.spent > 25 && this.helpers?.alive) { this.shared = this.k + 1500; this.helpers.take(this); } this.helpers?.pump(this); }
  }
  /** What the helpers found, in the order in which it would have been found alone. */
  gather() {
    for (let x; this.busy && (x = this.ahead.get(this.k)); ) { this.ahead.delete(this.k); this.seen += x.seen; for (const k of x.hits) for (const row of this.one(k)) this.keep(row); this.k = this.shared = x.to; }
    if (!this.helpers?.alive) { this.shared = undefined; this.helpers = null; this.gen = this.line(); }
  }
  settle() { this.known.sort((a, b) => a.pc - b.pc); }
  get list() { const l = this.known.concat(this.grown); return this.mixed || !this.far ? l.sort((a, b) => a.pc - b.pc) : l; }
}

const SHARE = 400;
/** Other processor cores, each growing stars of its own. They only say which ones fit; those are then grown again here. */
export class Helpers {
  constructor(n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 2))) { this.n = n; this.alive = typeof Worker !== 'undefined'; this.job = 0; }
  take(hunt) {
    this.hunt = hunt; this.job++; this.next = hunt.shared; clearTimeout(this.rest);
    if (!this.crew) try { this.crew = Array.from({ length: this.n }, () => { const w = new Worker(new URL('./seeker.js?v=950939de4e', import.meta.url), { type: 'module' }); w.owes = 0; w.onerror = () => this.lost(); w.onmessage = ({ data: m }) => { w.owes--; if (m.job === this.job) { this.hunt.ahead.set(m.at, m); this.pump(this.hunt); } }; return w; }); } catch { this.lost(); }
  }
  pump(hunt) {
    if (hunt !== this.hunt || !this.crew || !hunt.busy) return; clearTimeout(this.rest); this.rest = setTimeout(() => this.lost(true), 20000);
    const { state, finder } = hunt; for (const w of this.crew) while (w.owes < 2 && hunt.ahead.size < 60) { w.owes++; w.postMessage({ job: this.job, state, from: finder.from, fromHole: finder.fromHole, realm: here.name, at: this.next, to: this.next += SHARE }); }
  }
  /** Sent home: for good when they cannot work here, or until they are wanted again. */
  lost(back = false) { this.crew?.forEach(w => w.terminate()); this.crew = null; if (!back) this.alive = false; else if (this.hunt?.shared !== undefined) { this.hunt.shared = undefined; this.hunt.ahead.clear(); this.hunt.gen = this.hunt.line(); this.hunt.spent = 0; } this.hunt = null; }
}
