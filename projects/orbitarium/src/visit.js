// What a thing is, in plain words and numbers, and how to get to it.
import { describe, blackbody, colorWord, PC_KM, PC_LY } from './physics.js?v=67a626209c';
import { poleOf } from './galaxy.js?v=6e4d66aced';
import { solarSystem, otherSystem, drawFamily } from './system.js?v=8a7d98e89c';
import { matesOf, drawMates } from './mates.js?v=6c63a7ea69';
import { blanetsOf, slowed } from './blanets.js?v=b336f1e9ec';
import { seedOf, comoving } from './identify.js?v=1088a0ca9c';

const AU = 1.495979e8, LY = 9.4607e12;
const big = (v, d = 3) => v >= 1e15 ? `${+(v / 1e15).toPrecision(d)} quadrillion` : v >= 1e12 ? `${+(v / 1e12).toPrecision(d)} trillion` : v >= 1e9 ? `${+(v / 1e9).toPrecision(d)} billion` : v >= 1e6 ? `${+(v / 1e6).toPrecision(d)} million` : (+v.toPrecision(d)).toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 });
export const distance = km => km > LY * 0.4 ? `${big(km / LY)} light‑years` : km > AU * 0.2 ? `${big(km / AU)} AU` : km >= 1 ? `${big(km)} km` : `${big(km * 1000)} m`;
export const lightYears = pc => `${big(pc * PC_LY)} light‑years`;
const hue = T => T < 3900 ? 'red' : T < 5300 ? 'orange' : T < 6000 ? 'yellow' : T < 7400 ? 'yellow-white' : T < 10000 ? 'white' : 'blue-white';
const cap = s => s[0].toUpperCase() + s.slice(1);
export const css = T => { const c = blackbody(T).map(v => Math.round(255 * Math.pow(v, 1 / 2.2))); return `rgb(${c})`; };

/** The color a star is shown by, whether from its heat or from the gas around it. */
const glow = f => f.tone ? `rgb(${f.tone.map(v => Math.round(255 * Math.min(1, v) ** (1 / 2.2)))})` : css(f.T);
const TAKEN = {
  M: ['metals', 'Sodium and calcium in its thin gas swallow orange and violet light. They came from the rock of planets it has torn apart.', 'absorbed by metals from its planets'],
  C: ['carbon', 'Carbon dredged up from inside it swallows green and yellow light, bands at a time.', 'absorbed by carbon gas'],
  H: ['squeezed gas', 'Its gas is pressed so hard that colliding molecules swallow red light, which glowing hot things always have.', 'absorbed by crushed hydrogen and helium'],
  soot: ['carbon', 'It has more carbon than oxygen. Carbon gas and drifting soot swallow the blue light, so it is far redder than its heat alone would make it.', 'absorbed by carbon gas and soot'],
};
/** Does the gas change its color enough to see? */
export const isDyed = f => { if (!f.tone) return false; if (f.why === 'soot') return true; const b = blackbody(f.T), t = Math.max(...f.tone); return Math.hypot(...f.tone.map((v, i) => v / t - b[i])) > 0.2; };
function starKind(f) {
  if (isDyed(f)) return f.why === 'soot' ? 'Carbon star, colored by its gas' : `${cap(colorWord(f.tone))} white dwarf, colored by its gas`;
  if (/^W/.test(f.spect ?? '')) return f.R < 5 ? 'Bare core of a giant star' : 'Giant star shedding its outside';
  if (/^D/.test(f.spect)) return 'White dwarf, the ember of a dead star';
  if (f.R > 100 && f.L > 8000) return cap(hue(f.T)) + ' supergiant';
  if (f.R > 6 && f.T < 7000) return cap(hue(f.T)) + ' giant';
  if (f.L > 5e4) return cap(hue(f.T)) + ' supergiant';
  if (f.T < 3950) return 'Red dwarf';
  if (f.T < 5250) return 'Orange dwarf';
  if (f.T < 6050 && f.R < 1.5) return 'Sun-like star';
  return cap(hue(f.T)) + ' star, burning hydrogen';
}
function eraOf(pc, year) {
  const ly = pc * PC_LY;
  if (ly > 20000) return `The light arriving tonight set out ${big(ly, 2)} years ago.`;
  const y = Math.round(year - ly);
  return y > 0 ? `The light arriving tonight set out around the year ${y}.` : `The light arriving tonight set out around ${1 - y} BC.`;
}
/** Two discs at the same scale. */
function besideSun(f) {
  if (f.R < 1.02 && f.R > 0.98) return '';
  const c = glow(f), s = '#ffe9c4', W = 268, H = 74, bigger = f.R > 1;
  const R = bigger ? Math.min(29, 0) || (f.R > 8 ? 120 : 29) : 29 * f.R, S = bigger ? R / f.R : 29, x = f.R > 8 ? W - R + 74 : W - 60, y = H / 2;
  return `<svg class="beside" viewBox="0 0 ${W} ${H}" role="img" aria-label="Size next to the Sun"><circle cx="34" cy="${y}" r="${Math.max(0.6, S)}" fill="${s}"/><circle cx="${x}" cy="${y}" r="${Math.max(0.6, R)}" fill="${c}"/>
    <text x="${Math.max(34 + S, 34) + 10}" y="${y + 4}">the Sun</text>${S < 0.6 ? `<text x="44" y="${y + 19}">enlarged</text>` : ''}</svg>`;
}

/** How fast a horizon spins: c³/(2GM) · a/(1+√(1−a²)) turns, said in a way that means something. */
function turns(a, mass) {
  const hz = a / (2 * (1 + Math.sqrt(1 - a * a))) / (4.925e-6 * mass) / (2 * Math.PI), s = 1 / hz;
  return hz >= 1 ? `${big(hz, 2)} times a second` : s < 5400 ? `once every ${big(s / 60, 2)} minutes` : s < 172800 ? `once every ${big(s / 3600, 2)} hours` : `once every ${big(s / 86400, 2)} days`;
}
export function axisOf(toward, tilt, turned) {
  const n = Math.hypot(toward[0], toward[1]), north = [-toward[2] * toward[0] / n, -toward[2] * toward[1] / n, n], east = [-toward[1] / n, toward[0] / n, 0], a = turned * Math.PI / 180, i = tilt * Math.PI / 180;
  return toward.map((v, k) => -v * Math.cos(i) + (north[k] * Math.cos(a) + east[k] * Math.sin(a)) * Math.sin(i));
}

/** The black holes in the middles of galaxies: millions of Suns, measured from how fast stars and gas circle them
 * (Kormendy & Ho 2013; Saglia+ 2016; M 32 van den Bosch & de Zeeuw 2010; M 106 Humphreys+ 2013). 0: looked for, and not there. */
const HEARTS = { 'M 31': 140, 'M 32': 2.5, 'M 33': 0, 'M 110': 0, 'M 49': 2400, 'M 58': 70, 'M 59': 390, 'M 60': 4700, 'M 61': 5, 'M 64': 1.6, 'M 66': 8, 'M 77': 8, 'M 81': 65, 'M 82': 30, 'M 84': 930, 'M 88': 15, 'M 89': 500, 'M 94': 6.8, 'M 96': 77, 'M 104': 660, 'M 105': 420, 'M 106': 38, 'NGC 5128': 57, 'NGC 1300': 76, 'NGC 1365': 4.5 };
const BRIGHT = { 'M 77': 0.9, 'NGC 1365': 0.8, 'NGC 5128': 0.4, 'M 106': 0.3, 'M 51': 0.4, 'M 88': 0.4 }, JETS = { 'NGC 5128': 0.8, 'M 84': 0.7, 'M 106': 0.3 };
export function heartOf(o) {
  const d = o.deep; if (o.kind !== 'dso' || !d?.r || !/^(s|e|i|sd|s0|g)$/.test(o.type)) return null;
  if (o.id === 'M 87') return { known: 'M87*' };
  const seed = seedOf(o.id), said = HEARTS[o.id];
  if (said === 0 || (said === undefined && (o.type === 'sd' || o.type === 'i' || d.r < 2500))) return { none: said === 0 ? 'Astronomers looked for a black hole in its middle and found none.' : 'No black hole is known in its middle; galaxies this small often have none.' };
  if (o.heart) return o.heart;
  const mass = 1e6 * (said ?? Math.max(0.3, o.type === 'e' || o.type === 's0' ? 180 * (d.r / 12000) ** 1.8 : 22 * (d.r / 15000) ** 1.6 * (d.bulge ?? 0.06) / 0.07) * (0.7 + 0.6 * (seed % 100) / 100)), feed = BRIGHT[o.id] ?? 0;
  return o.heart = { kind: 'dso', id: `Heart of ${o.name || o.id}`, name: 'The black hole at its center', type: 'bh', typeName: 'Black hole', extra: true, ra: o.ra, dec: o.dec, mag: null, dim: '', alt: '', v: o.v, inside: o,
    deep: { pc: d.pc, z: d.z || undefined, mass, guess: said === undefined, puffy: feed ? 0 : 0.045, thin: feed, jet: JETS[o.id] ?? 0, hot: 9500, spin: 0.3 + (seed % 60) / 100, tilt: 20 + (seed >> 3) % 60, turned: (seed >> 5) % 360, feed: feed ? 'gas pouring in from its galaxy' : 'the little thin gas that reaches it',
      known: `${said === undefined ? 'Its mass is estimated from the size of its galaxy.' : 'Its mass is measured from the stars and gas circling it.'} Its spin and tilt are unknown; those here are guesses.` } };
}

/** The worlds circling a star: ours, measured ones, or a family drawn from the statistics. */
export function familyOf(o, cat, facts, seed) {
  if (o.system) return o.system; if (!o.endless) cat.made?.add(o);
  const host = cat.hosts?.get(o.hip ? 'h' + o.hip : 'g' + o.gaia) ?? o.host;
  const name = o.name || (o.desig && cat.prettyDesig(o.desig)) || o.label || (o.hip ? `HIP ${o.hip}` : 'This star');
  const toward = [...(o.v ?? cat.starPos.subarray(o.i * 3, o.i * 3 + 3))], found = o.pair ?? cat.pairs?.find(o) ?? (o.endless || o.gaia && !o.host && !o.tone ? drawMates(facts, seed) : null);
  return otherSystem(host ?? drawFamily(name, facts, seed), o, toward, cat.methods, null, matesOf(found, o, name, facts, toward, seed, cat.partner));
}
/** How a black hole is drawn, and what is known of it. */
function holeOf(o, seed) {
  const d = o.deep; d.pc ??= comoving(d.z); const toward = [...o.v];
  const mass = d.mass ?? d.typical ?? 5e8, km = 2.95325 * mass, spin = d.dark ? 0 : d.spin ?? 0.5 + (seed % 45) / 100, tilt = d.tilt ?? (d.jet ? 54 + seed % 22 : 38 + seed % 36);
  // The heavier the hole, the wider and so the cooler its disc (Shakura & Sunyaev, 1973): falling as the fourth root of the mass.
  const hot = d.dark ? 9000 : mass > 1e5 ? Math.max(4000, Math.min(12500, 6900 * (mass / 3e8) ** -0.13)) : d.hot ?? 12000;
  // The axis: tilted from our line of sight, its near end pointing where the jet does. Past 90° it points away, and the gas turns clockwise.
  const axis = axisOf(toward, tilt, d.turned ?? seed % 360);
  return { mass, km, spin, tilt, hot, axis, open: { spin, thin: d.dark ? 0 : d.thin ?? (d.puffy ? 0 : 1), puffy: d.puffy ?? 0, jet: d.jet ?? 0, radio: !!d.radio, hot, gap: d.gap, outer: d.outer ?? 34, axis } };
}
export const seedFor = o => o.seed ?? seedOf(o.id ?? o.i ?? o.name) % 99991 + 1;
/** The planets drawn round a giant black hole, or null. */
export function blanetFamily(o) {
  if (o.system !== undefined) return o.system; if (o.type !== 'bh' || !o.v || o.deep.dark) return null;
  const h = holeOf(o, seedFor(o)), name = o.inside ? `${o.inside.id.replace(' ', '')}*` : o.id, row = blanetsOf({ name, mass: h.mass, km: h.km, disc: h.open.outer / 2, seed: o.seed ?? seedOf(name) % 99991 + 1 });
  if (!row) return o.system = null;
  return otherSystem(row, o, [...o.v], null, { axis: h.axis, facts: { km: h.km, T: h.hot, M: h.mass, L: 300, glow: h.open.outer / 2 * h.km } });
}
const count = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? n;
/** A planet or moon as something that can be chosen. */
export function worldOf(system, body, star) {
  if (body.mate) { const o = system.owner ?? star; return body.own ??= body.obj?.host ? body.obj : { kind: 'star', mate: body, owner: o, system, i: `${o.i}${body.label}`, hip: 0, name: '', desig: '', label: body.name ?? body.obj.name, ra: o.ra, dec: o.dec, mag: null, v: o.v ? [...o.v] : null, of: o, dist: o.dist, bv: 0.6, spect: body.facts.spect }; }
  star = system.owner ?? star; // a system knows its own star; whoever asks may be looking elsewhere
  return body.obj ??= !star ? null : star.kind === 'sun' && /^(Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune)$/.test(body.name) ? null : { kind: 'world', id: body.name, name: body.name, star, system, body, typeName: body.of ? 'Moon' : system.hole ? 'Blanet' : 'Planet' };
}
const span = d => d < 2 ? `${big(d * 24, 2)} hours` : d < 900 ? `${big(d, 3)} days` : `${big(d / 365.25, 3)} years`;
function ground(b, system, ctx) {
  const km = b.km, sun = system.star.name === 'Sun', across = `${big(km * 2)} km`;
  const base = { scene: 'world', surface: 1, over: b.kind === 'air' && b.name !== 'Earth' ? 'above the clouds' : 'above the ground', tip: b.kind === 'air' ? 0.82 : 0.72, unit: km, arrive: b.view ?? (b.rings ? 5.2 : 2.6), near: b.deep ? 0.2 : b.kind === 'air' ? b.map === 'earth' ? 0.00012 : 0.09 : b.lump ? 0.02 : b.crust?.sea ? 0.00012 : 0.0004, open: { system, body: b }, tint: b.bands ? `rgb(${b.bands[1].map(v => Math.round(110 + 145 * Math.pow(v, 1 / 2.2)))})` : { mars: '#ffc3a0', earth: '#bcd8ff', neptune: '#a8c4ff', uranus: '#c4eef4', io: '#f4e3a0', venus: '#ffe9bd', jupiter: '#ffdcb4', saturn: '#ffe7b8' }[b.map] ?? '#e6e2da' };
  if (sun) return { ...base, kind: b.of ? b.of === 'Earth' ? 'Our moon' : `Moon of ${b.of}` : b.kind === 'air' && b.deep ? (km > 4e4 ? 'Gas giant' : 'Ice giant') : 'Rocky planet', stats: [['Across', across, b.name === 'Earth' ? '' : `${big(km / 6371, 2)} × Earth`], ...b.stats],
    made: { moon: 'Color from NASA’s Lunar Reconnaissance Orbiter, relief from its laser altimeter. Craters smaller than about 4 km are simulated.', mars: 'Relief from the laser altimeter of Mars Global Surveyor. Craters finer than the map are simulated.', io: 'Mosaic from Galileo and Voyager (USGS).', europa: 'Mosaic from Galileo and Voyager (USGS). A patch near each pole was never photographed and is filled in.', ganymede: 'Mosaic from Galileo and Voyager (USGS). Patches near the poles were never photographed and are filled in.', callisto: 'Mosaic from Galileo and Voyager (USGS). Patches near the poles were never photographed and are filled in.', earth: 'Map from NASA imagery, with a typical day’s clouds.' }[b.map] ?? `Map by Solar System Scope from spacecraft images.${b.deep ? ' The finest wisps are simulated.' + (b.hoops ? ' Its rings are where they were measured, but drawn much brighter than they are.' : '') : ' The smallest craters are simulated.'}` };
  if (b.lump) base.arrive = 3;
  if (b.crust) base.tint = `rgb(${(b.crust.sea > 0.4 ? b.crust.shelf : b.crust.tone).map(v => Math.round(110 + 145 * Math.pow(v, 1 / 2.2)))})`;
  const like = { earth: 'Earth-like', ocean: 'Water world' }[b.sort];
  if (b.parent) {
    const mars = km / 1737.4;
    return { ...base, kind: `${b.told ? 'Suspected moon' : like === 'Earth-like' ? 'Earth-like moon, imagined' : like ? 'Ocean moon, imagined' : b.lump ? 'Small moon, imagined' : 'Imagined moon'}`, lead: b.told ? `${b.told[0].toUpperCase()}${b.told.slice(1)}.` : 'No moon of another star’s planet is surely known yet. This is one that planets like this may well keep.',
      stats: [['Across', `≈ ${across}`, mars > 0.1 ? `${big(mars, 2)} × our Moon` : 'too small to pull itself round'], ['Circles', b.parent.name, `${distance(b.a * AU)} out`], ['Goes round in', span(b.P), b.back ? 'backwards, against its planet’s turning' : ''], ['Warmth', `≈ ${big(b.T - 273, 2).replace('-', '−')} °C`, b.sort ? 'water can be liquid here' : 'if it had no air'], ...(b.wild ? [['Path', 'far out and tipped', 'caught as it wandered by']] : [])],
      made: `${b.told ? 'Its size and distance are those the claim was made with' : 'Drawn from how moons form round planets of this weight, and how far out a planet can hold one'}. ${b.lump ? 'Its shape is grown the way such rocks are: pieces settled together, then broken and struck.' : `It is ${b.say}; its face is simulated.`}` };
  }
  if (system.hole) {
    base.arrive = b.rings ? 7 : 4.4;
    const r = b.a * AU / system.star.km, late = slowed(r) * 86400;
    return { ...base, kind: `Blanet${like ? `: ${like === 'Earth-like' ? 'an Earth-like world' : 'a water world'}` : ''}, imagined`, lead: 'A planet of a black hole, with no star at all. Theory says they can form in the dust round one; nobody has seen any yet.',
      stats: [['Size', `${big(b.R, 2)} × Earth`], ['Weighs', `≈ ${big(b.mass, 2)} Earths`], ['Circles', system.star.name, `${distance(b.a * AU)} out`], ['Year', span(b.P), `it moves at ${big(299792 * Math.sqrt(0.5 / r), 2)} km/s`], ['Clocks run slow', `${late > 90 ? `${big(late / 60, 2)} minutes` : `${big(late, 2)} seconds`} a day`, 'because of the hole’s gravity and its speed'], ['Warmth', `≈ ${big(b.T - 273, 2).replace('-', '−')} °C`, 'if the gas glows as faintly as drawn'], ...(b.ringed ? [['Rings', { broad: 'broad and bright', hoops: 'a few narrow hoops', dusty: 'faint dust' }[b.ringed], 'imagined']] : [])],
      made: `Drawn after Wada, Tsukamoto and Kokubo (2019), who worked out how dust round a giant black hole can gather into planets; theirs lie much farther out. It is ${b.say}; its face is simulated.` };
  }
  return { ...base, kind: `${{ earth: 'Earth-like world', ocean: 'Water world' }[b.sort] ?? (system.drawn ? 'Imagined planet' : 'Planet of another star')}${b.sort && system.drawn ? ', imagined' : ''}`, lead: system.owner?.endless ? 'A world of an unlisted star. It is imagined, but everything about it is possible.' : system.drawn ? 'Nobody has searched this star well enough to know. This is one family the statistics allow.' : `Found in ${b.year}${b.how ? ` by ${{ Transit: 'watching its star dim as it passed', 'Radial Velocity': 'the way it tugs its star', Imaging: 'photographing it beside its star', Microlensing: 'the way its gravity bent a farther star’s light', Astrometry: 'the way its star sways' }[b.how] ?? b.how.toLowerCase()}` : ''}.`,
    stats: [['Size', `${b.guess ? '≈ ' : ''}${big(b.R, 2)} × Earth`, b.guess && !system.drawn ? 'estimated from its mass' : ''], ...(b.mass ? [['Weighs', `${system.drawn ? '≈ ' : ''}${big(b.mass, 2)} ${b.mass > 0.99 && b.mass < 1.01 ? 'Earth' : 'Earths'}`]] : []), ['Year', span(b.P)], ['Orbit', distance(b.a * AU), b.a < 0.38 ? 'inside where Mercury would be' : ''], ['Warmth', `≈ ${big(b.T - 273, 2).replace('-', '−')} °C`, b.T > 1300 ? 'hot enough to melt rock' : b.T > 240 && b.T < 320 ? 'water could be liquid, given the right air' : 'if it had no air'], ...(b.ringed ? [['Rings', { broad: 'broad and bright', hoops: 'a few narrow hoops', dusty: 'faint dust' }[b.ringed], b.suspected ? 'astronomers suspect it has some' : 'imagined']] : [])],
    made: `${system.drawn ? 'Drawn from how often surveys find planets of each size, spacing and order around stars like this one' : 'Its orbit is measured, though not how it is turned on the sky'}. It is ${b.say}; its face is simulated.` };
}

/** What keeps a star company, in one line. */
function beside(system) {
  const m = system.mates, n = m.count - 1, x = m.stars.map(s => [Math.hypot(...s.p), s]).sort((a, b) => a[0] - b[0])[0];
  return [n > 1 ? 'Other suns' : 'Other sun', `${count(n)}${m.drawn ? ', imagined' : ''}`, `${n > 1 ? 'the nearest is ' : ''}${x[0] ? distance(x[0]) + ' away' : 'close by'}`];
}
function partnerVisit(o, seed) {
  const m = o.mate, f = m.facts, sys = o.system, n = m.orbit, far = f.far, whole = sys.mates.count, name = x => [...x.set].map(l => l === sys.mates.label ? sys.star.name : sys.mates.stars.find(s => s.label === l)).map(s => s.name ?? s.short ?? s).join(' and '), other = n.L.set.includes(m.label) ? n.R : n.L, about = m.how === 'measured' ? '' : '≈ ';
  const pc = o.dist > 0 && o.dist < 9e4 ? o.dist : 500;
  return { scene: 'star', surface: 1, unit: f.km, pc, start: pc * PC_KM / f.km, arrive: 2.15, near: 4.5 / f.perRadius, tip: 0.4, system: sys, sunny: true, open: { facts: f, seed: m.seed, system: sys, body: m }, tint: glow(f), kind: `${starKind(f)}${sys.mates.drawn ? ', imagined' : ''}`,
    lead: `One of ${count(whole)} stars held together by gravity.`, compare: besideSun(f),
    stats: [['Distance', o.dist > 0 && o.dist < 9e4 ? lightYears(o.dist) : 'unknown'], ['Size', `${about}${big(f.R, 2)} × the Sun`, `${big(f.km * 2)} km across`], ['Surface', `${about}${big(Math.round(f.T / 10) * 10, 4)} K`, hue(f.T)], ['Mass', `${about}${big(f.M, 2)} × the Sun`], ['Circles', name(other), `${distance(n.a * AU)} on average`], ['Once round in', n.seen || sys.mates.drawn ? span(n.P) : `≈ ${span(+n.P.toPrecision(2))}`, n.e > 0.5 ? 'on a long, narrow path' : ''], ['Gives off', `${about}${f.L < 0.01 ? +f.L.toPrecision(1) : big(f.L, 2)} × the Sun’s light`]],
    made: `${sys.mates.drawn ? 'Drawn from how often surveys find such companions beside stars like this one.' : n.sure ? 'Its path is the measured one, so it stands where it really is today.' : n.seen ? 'Its time round is measured, from the way its light swings; how the path is tipped is a guess.' : 'It travels through space with its partner. It circles too slowly for anyone to have watched it go round, so its path is a guess.'} ${{ measured: 'Its size, heat and weight are measured.', light: 'Its size and heat are worked out from its brightness.', swing: 'Its weight is worked out from how the pair swings; its size and heat follow from that.', pull: 'Its weight is worked out from the pair’s orbit; its size and heat follow from that.', guess: 'Its size and heat are guesses.', drawn: '' }[m.how] ?? ''} The surface is simulated.` };
}

/** Returns null for things that cannot be flown to. */
export function visitOf(o, { cat, sky, time }) {
  const year = new Date(time).getUTCFullYear(), seed = o.seed ?? seedOf(o.id ?? o.i ?? o.name) % 99991 + 1;
  if (o.kind === 'sun') {
    const f = describe({ kind: 'sun' }), system = solarSystem(sky);
    return { scene: 'star', surface: 1, unit: f.km, pc: sky.bodies.Sun.distKm / PC_KM, start: sky.bodies.Sun.distKm / f.km, arrive: 2.15, near: 4.5 / f.perRadius, tip: 0.4, system, open: { facts: f, seed: 11, system }, tint: css(f.T), kind: 'Our star', lead: 'Everything else here is measured against it.',
      stats: [['Across', '1.39 million km', '109 Earths side by side'], ['Surface', '5,772 K', 'hot enough to boil any metal'], ['Granules', '1,400 km wide', 'each lives about ten minutes'], ['Light takes', '8.3 minutes', 'to reach you']], made: 'The surface is simulated: rising, crowding, splitting cells of hot gas at their measured size. It is not a photograph.' };
  }
  if (o.kind === 'star') {
    if (o.mate) return partnerVisit(o, seed);
    const f = describe(o), dye = isDyed(f) ? TAKEN[f.why] : null, system = familyOf(o, cat, f, seed), n = system.bodies.filter(b => !b.of).length, known = !f.far, about = f.measured ? '' : '≈ ';
    return { scene: 'star', surface: 1, unit: f.km, pc: known ? o.dist : 500, start: (known ? o.dist : 500) * PC_KM / f.km, arrive: 2.15, near: 4.5 / f.perRadius, tip: 0.4, system, sunny: !!system.mates, open: { facts: f, seed, system }, tint: glow(f), kind: starKind(f),
      lead: o.endless ? 'No catalogue lists this star. It was drawn from the kinds of stars and worlds the galaxy is known to be full of, and will always be found here by its name.' : dye ? `${o.label === 'WD J1330+6435' ? 'The first star ever found to be truly green. ' : ''}${dye[1]}` : o.tale ? o.tale : known ? eraOf(o.dist, year) : 'Nobody has measured how far away it is, so its size here is a guess from its color.', compare: besideSun(f),
      stats: [['Distance', known ? lightYears(o.dist) : 'unknown'], ['Size', `${about}${big(f.R, 2)} × the Sun`, f.R > 215 ? 'it would swallow Earth’s orbit' : f.R > 83 ? 'it would swallow Mercury’s orbit' : `${big(f.km * 2)} km across`], ['Surface', `${about}${big(Math.round(f.T / 10) * 10, 4)} K`, o.cool ? 'cold for a white dwarf; not measured well' : `${dye ? `its heat alone would look ${hue(f.T)}` : hue(f.T)}${f.spect ? `, type ${f.spect}` : ''}`], ...(dye ? [['Color', cap(colorWord(f.tone)), dye[2]]] : []),
        ['Gives off', `${about}${f.L < 0.01 ? +f.L.toPrecision(1) : big(f.L, 2)} × the Sun’s light`], ['Mass', `≈ ${big(f.M, 2)} × the Sun`], ['Cells', `≈ ${big(f.cellKm, 2)} km wide`, f.perRadius < 40 ? 'only a few cover the whole star' : 'boiling at the surface'], ...(system.mates ? [beside(system)] : []), ['Planets', system.drawn ? n ? `${count(n)}, imagined` : 'none, in this draw' : `${count(n)} known`, system.drawn ? o.endless ? '' : 'nobody has found any yet' : '']],
      made: o.endless ? `Everything here is imagined, but nothing is impossible: how common such stars${n ? ', planets' : ''}${system.mates ? ' and companions' : ''} are follows what surveys find.` : `The surface is simulated from the star’s ${f.measured ? 'measured' : 'estimated'} size, temperature and gravity. Nobody has photographed it this close.${system.drawn && n ? ' Its planets are drawn from how often surveys find each kind around stars like it.' : ''}` };
  }
  if (o.kind === 'world' && o.star.kind === 'dso') {
    const v = ground(o.body, o.system), h = holeOf(o.star, seedFor(o.star)); v.open.hole = h.open;
    return { ...v, system: o.system, pc: o.star.deep.pc, sunny: true, start: Math.max(v.arrive * 40, Math.min(1e9, o.star.deep.pc * PC_KM / v.unit)) };
  }
  if (o.kind === 'world') {
    const s = o.star.kind === 'sun', v = ground(o.body, o.system), pc = s ? Math.max(1e-9, Math.hypot(...o.body.p.map((x, i) => x - o.system.by.Earth.p[i])) / PC_KM) : describe(o.star).far ? 500 : o.star.dist;
    v.open.star = s ? { facts: describe({ kind: 'sun' }), seed: 11 } : { facts: describe(o.star), seed: o.star.seed ?? seedOf(o.star.id ?? o.star.i ?? o.star.name) % 99991 + 1 };
    return { ...v, system: o.system, pc, sunny: true, start: Math.max(v.arrive * 40, Math.min(1e9, pc * PC_KM / v.unit)) };
  }
  if (o.kind === 'planet' || o.kind === 'moon') {
    const system = solarSystem(sky), b = system.by[o.name], far = sky.bodies[o.name].distKm; system.update(time);
    const g = ground(b, system); g.open.star = { facts: describe({ kind: 'sun' }), seed: 11 };
    return { ...g, lead: b.name === 'Moon' ? 'The light you see left it 1.3 seconds ago.' : `Its light takes ${far / 299792 < 5400 ? `${big(far / 299792 / 60, 2)} minutes` : `${big(far / 299792 / 3600, 2)} hours`} to reach you.`, system, true: far, pc: far / PC_KM, start: far / b.km };
  }
  const d = o.deep; if (o.kind !== 'dso' || !d) return null;
  const from = [['Distance', lightYears(d.pc)]], shift = d.z !== undefined && [[d.z < 0 ? 'Blueshift' : 'Redshift', `z = ${d.z < 0 ? '−' : ''}${Math.abs(d.z).toPrecision(3)}`, d.z < 0 ? `coming toward us at ${big(-d.z * 299792)} km/s` : d.z < 0.05 ? `moving away at ${big(d.z * 299792)} km/s` : `its light arrives stretched ${(1 + d.z).toFixed(2)} times`]];
  const toward = [...o.v];
  if (o.type === 'ns') {
    const M = d.mass ?? 1.4, R = d.km ?? 12, P = d.p, next = k => ((seed * k) % 997) / 997, fierce = d.sort === 'M' ? 1 : 0, hz = 1 / P, squeeze = 2.95325 * M / R;
    // Spun down by its own magnetism: the slowing tells its field and, roughly, its age.
    const field = d.pd ? 3.2e19 * Math.sqrt(P * d.pd) : 0, old = d.old ?? (d.pd ? P / (2 * d.pd) / 3.156e7 : 0), speed = 2 * Math.PI * R / P, lean = d.tilt ?? 28 + 44 * next(37);
    if (d.lost) from[0] = ['Distance', 'unknown', `placed at ${lightYears(d.pc)}`];
    return { scene: 'neutron', surface: 1, over: 'above the crust', unit: R, pc: d.pc, start: d.pc * PC_KM / R, arrive: 8.5, near: 0.12, tip: 0.4, tint: '#a9c8ff', kind: fierce ? 'Magnetar: a neutron star with a monstrous field' : d.sort === 'X' ? 'Neutron star, cooling quietly' : P < 0.03 && d.pd < 1e-17 ? 'Millisecond pulsar: a neutron star spun up by a companion' : 'Pulsar: a spinning neutron star', lead: `${eraOf(d.pc, year)}${d.in ? ` It lies in ${d.in.replace('Ter5', 'Terzan 5').replace(/^LMC$/, 'the Large Magellanic Cloud').replace(/^SMC$/, 'the Small Magellanic Cloud').replace(/^47Tuc$/, '47 Tucanae')}.` : ''}`,
      open: { axis: axisOf(toward, 58 + 26 * next(53), seed % 360), lean, turn: P, fast: Math.min(0.25, speed / 299792), squeeze, cap: Math.max(0.09, Math.min(0.36, Math.sqrt(speed / 299792) * 1.1)), fierce, beam: d.sort === 'X' ? 0.12 : fierce ? 0.6 : 1 },
      stats: [...from, ['Spins', hz >= 1 ? `${big(hz)} times a second` : `once every ${big(P)} seconds`, hz > 9 ? 'shown at its real speed: too fast to follow, so its beams smear into a whirling cone' : 'shown at its real speed'], ['Across', `${d.km ? '' : '≈ '}${big(R * 2)} km`, d.sized ? `measured by ${d.sized}` : 'typical; a few days’ walk around'], ['Mass', `${d.mass ? '' : '≈ '}${big(M)} Suns`, d.mass ? 'weighed by its pull on a companion' : 'typical; a teaspoon would weigh billions of tons'],
        ...(field ? [['Magnetic field', `≈ ${big(field, 2)} gauss`, `${big(field / 0.5, 1)} times Earth’s`]] : []), ...(old ? [['Age', `${d.sure ? '' : '≈ '}${big(old, d.sure ? 3 : 2)} years`, d.sure ? 'its explosion was seen from Earth' : 'if it was born spinning fast']] : []), ['Its equator moves', `${big(speed, 2)} km/s`, speed > 3000 ? `${big(speed / 2997.92, 2)}% of the speed of light` : '']],
      made: `Light is bent as Einstein’s gravity demands, so ${Math.round(100 * (1 - Math.max(-1, 1 - 1 / (1 - squeeze))) / 2)}% of its surface shows at once instead of half. ${d.tilt ? '' : 'How its axis and field lean is a guess. '}The beams are really radio waves and gamma rays, and the field is invisible; both are drawn here so you can see them. The crust’s markings are simulated.` };
  }
  if (o.type === 'bh' || o.type === 'qso') {
    d.pc ??= comoving(d.z); if (d.lost) from[0] = ['Distance', 'unknown', `placed at ${lightYears(d.pc)}`]; else from[0][1] = lightYears(d.pc);
    const { mass, km, spin, tilt, hot, axis, open } = holeOf(o, seed), system = blanetFamily(o), n = system?.bodies.filter(b => !b.of).length ?? 0, known = d.known ?? [d.how ? `Its mass is measured ${d.how}.` : '', d.lost ? 'Its distance has never been measured, so it is placed 8,000 parsecs away.' : '', d.dark ? 'Its spin has never been measured, so it is drawn without any.' : d.seen ? 'Its tilt is measured; its spin is a guess.' : d.tilt && d.spin && d.how ? 'Its spin and tilt are measured; the direction it leans is a guess.' : 'Its spin and tilt are unknown; those here are guesses.'].filter(Boolean).join(' ');
    return { scene: 'hole', surface: 0.5, unit: km, pc: d.pc, start: d.pc * PC_KM / km, arrive: d.dark ? 11 : Math.max(d.jet ? 46 : 30, (d.outer ?? 0) * 1.45), near: 0.32, ...(system ? { system } : {}), open: { ...open, system }, tint: d.dark ? '#cfd8ea' : css(Math.min(9000, hot)), kind: o.type === 'qso' ? `${o.typeName ?? 'Quasar'}: a feeding giant black hole` : d.dark ? 'Black hole, not feeding' : 'Black hole',
      lead: (d.dark ? 'Nothing glows here. You find it by the way it bends the stars behind it.' : o.type === 'qso' ? eraOf(d.pc, year).replace('set out', 'left the disc around it') : `Lit by ${d.feed}, heated as it spirals in.`) + (d.jet && Math.min(tilt, 180 - tilt) < 20 ? ' One jet points almost straight at us. Drag to see both from the side.' : ''),
      stats: [...from, ['Mass', `${d.bound ? d.bound + ' ' : d.mass && !d.guess ? '' : '≈ '}${big(mass)} Suns`, typeof d.guess === 'string' ? d.guess : d.guess ? 'estimated from its galaxy' : d.mass ? '' : 'typical for its kind; not measured'], ['Horizon', `${distance(km * 2)} across`, km > AU * 30 ? 'wider than Neptune’s orbit' : km > 1e7 && km < 3e7 ? 'would fit inside Mercury’s orbit' : ''], ...(shift || []), ['Spin', d.dark ? 'not measured' : `${d.known && !/spin is a guess|unknown/.test(d.known) ? '' : '≈ '}${spin.toFixed(2)} of the limit`, d.dark ? '' : `its horizon turns ${turns(spin, mass)}`], ...(d.dark ? [] : [['Tilt', `${Math.round(tilt > 90 ? 180 - tilt : tilt)}° to our view`, tilt > 90 ? 'gas turns clockwise' : 'gas turns anticlockwise']]), ...(n ? [['Blanets', `${count(n)}, imagined`, 'theory says thousands may form around one']] : [])],
      made: `Every ray is followed through curved, turning space (Kerr’s equations). ${known} ${d.radio ? 'It glows in radio waves, shown in the orange the Event Horizon Telescope uses; to your eye it would be faint. ' : ''}${d.dark ? 'The stars behind it are real.' : 'The pattern in the gas is simulated.'}${d.jet ? ' The far jet is drawn brighter than it would look: it flies away from us, which dims it.' : ''}` };
  }
  if (o.type === 'lens') {
    const unit = d.r * 3.0857e13;
    return { scene: 'lens', telescope: true, unit, pc: d.pc, start: d.seen / d.r, arrive: d.count === 1 ? 1.7 : 2.1, near: 0.95, open: { object: d, seed, z: d.z }, tint: '#ffdca8', kind: d.count ? 'Gravitational lens' : 'Galaxy cluster bending light', lead: 'Its gravity bends the light of galaxies far behind it into arcs. Fly toward it and watch the arcs shrink: the bend stays the same while the cluster grows.',
      stats: [...from, ...(shift || []), ['Bends light by', `${(d.einstein * d.r / d.seen * 206265).toFixed(d.count === 1 ? 1 : 0)}″`, 'radius of its Einstein ring'], ['Drawn region', `${lightYears(d.r * 2)} across`]], made: 'The bending is calculated from the cluster’s measured strength. Which galaxies sit where, in front and behind, is simulated.' };
  }
  const unit = d.r * PC_KM, start = d.pc / d.r;
  if (/^(s|e|i|sd|s0|g)$/.test(o.type)) return { scene: 'galaxy', unit, pc: d.pc, start, arrive: 2.7, near: 0.62, open: { object: { ...d, type: o.type }, seed, axis: poleOf(toward, d.ratio ?? 0.7, d.angle ?? 0), z: d.z ?? 0 }, tint: '#ffe2bb', kind: o.typeName, lead: d.unsure ? 'Its distance has not been measured; the one used here is a guess.' : eraOf(d.pc, year), hole: heartOf(o)?.none ? null : heartOf(o),
    stats: [...from, ['Across', lightYears(d.r * 2), d.r > 20000 ? 'larger than the Milky Way' : ''], ...(d.z ? shift : []), ...(d.hubble ? [['Hubble type', d.hubble]] : []), ...(d.stars ? [['Stars weigh', `${big(d.stars * 1e10)} Suns`]] : [])],
    made: `Its distance, size and tilt are ${d.guessed ? 'from the catalogue; its shape is a guess' : 'measured'}. ${/^(e|sd|s0)$/.test(o.type) ? 'Its individual stars are simulated.' : 'The arms are grown by a star-formation simulation, so individual stars and lanes are not the real ones.'} ${heartOf(o)?.none ?? ''}` };
  const cluster = /^(gc|oc)$/.test(o.type);
  return { scene: 'cloud', unit, pc: d.pc, start, arrive: o.type === 'gc' ? 1.5 : 2.3, near: 0.04, open: { object: { ...d, type: o.type }, seed, axis: poleOf(toward, 0.6, seed % 180) }, tint: cluster ? (o.type === 'gc' ? '#ffd9a8' : '#cfdcff') : '#ffb9b0', kind: o.typeName, lead: eraOf(d.pc, year),
    stats: [...from, ['Across', lightYears(d.r * 2)], ...(d.age ? [['Age', d.age < 1 ? `${big(d.age * 1000, 2)} million years` : `${big(d.age, 2)} billion years`, d.age < 0.1 ? 'its hottest stars are still alive' : d.age > 5 ? 'only small, old stars are left' : '']] : [])],
    made: cluster ? 'The real distance, size and age, filled with a simulated population of stars of that age.' : 'The real distance and size. The gas is simulated: oxygen glows teal nearest the hot stars, hydrogen and nitrogen red farther out.' };
}
