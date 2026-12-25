// Families of worlds: ours, placed by Astronomy Engine for the moment on the clock, and those of
// other stars, placed by their measured orbits. Everything is in kilometers from the star,
// along the sky's own axes (J2000), so one camera can fly between any two of them.
import { AE, RADIUS_KM } from './astro.js?v=ca9a40051e';
import { rng, cross, unit } from './engine.js?v=8dbc65ad37';
import { realRings, maybeRings } from './rings.js?v=c41b25456b';
import { moonsOf } from './moons.js?v=6f4b9467e7';
import { CRAFT, steer, wake } from './craft.js?v=3cdaffa34f';
import { SMALL, along, orbitOf, wayOf, julian } from './small.js?v=cc60246053';
import { describe, blackbody } from './physics.js?v=6eb61a9070';

export const AU = 149597870.7, EARTH_KM = 6371;
const T0 = Date.UTC(2000, 0, 1, 12), DAY = 86400e3;
const color = hex => [0, 2, 4].map(i => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));

/* kind: rock | ice | air (clouds or gas). craters: how scarred the ground is below what the map can show. */
const OURS = [
  { name: 'Mercury', kind: 'rock', craters: 1, tint: [0.62, 0.56, 0.5], map: 'mercury', stats: [['Day', '176 Earth days', 'sunrise to sunrise'], ['Year', '88 days'], ['Ground', '−170 to 430 °C', 'no air to even it out'], ['Gravity', '0.38 × Earth’s']] },
  { name: 'Venus', kind: 'air', tint: [0.98, 0.93, 0.8], map: 'venus', sky: [1, 0.9, 0.62, 0.008], stats: [['Day', '117 Earth days', 'sunrise to sunrise, and it turns backwards'], ['Year', '225 days'], ['Ground', '465 °C', 'under clouds of sulfuric acid'], ['Gravity', '0.91 × Earth’s']] },
  { name: 'Earth', kind: 'air', tint: [1, 1, 1], map: 'earth', slopes: 'earth-slopes', cloud: [1, 0, 1, 1], mist: [0.97, 0.97, 0.97], haze: [0.036, 0.082, 0.2, 0.0016], sky: [0.32, 0.56, 1, 0.012], stats: [['Day', '24 hours'], ['Year', '365.26 days'], ['Ground', '15 °C on average'], ['People', 'about 8 billion', 'you are one of them']] },
  { name: 'Mars', kind: 'rock', craters: 0.4, tint: [0.98, 0.84, 0.72], wash: [1.32, 0.95, 0.66, 0.5], map: 'mars', slopes: 'mars-slopes', sky: [0.95, 0.7, 0.5, 0.006], stats: [['Day', '24 h 40 min'], ['Year', '687 days'], ['Ground', '−63 °C on average'], ['Gravity', '0.38 × Earth’s']] },
  { name: 'Jupiter', kind: 'air', deep: 1, tint: [1, 0.95, 0.88], map: 'jupiter', sky: [0.8, 0.72, 0.6, 0.004], stats: [['Day', '9 h 56 min', 'the shortest of all'], ['Year', '11.9 years'], ['Cloud tops', '−110 °C'], ['Weighs', '318 Earths'], ['Rings', 'faint dust', 'knocked off its small inner moons']] },
  { name: 'Saturn', kind: 'air', deep: 1, tint: [1, 0.96, 0.86], map: 'saturn', sky: [0.9, 0.82, 0.62, 0.004], rings: [1.239, 2.27], stats: [['Day', '10 h 33 min'], ['Year', '29.4 years'], ['Cloud tops', '−140 °C'], ['Rings', '280,000 km across', 'and about ten meters thick']] },
  { name: 'Uranus', kind: 'air', deep: 1, wash: [0.8, 1.05, 1.08, 0.5], tint: [0.92, 1, 1], map: 'uranus', sky: [0.6, 0.85, 0.95, 0.004], stats: [['Day', '17 h 14 min', 'rolling on its side'], ['Year', '84 years'], ['Cloud tops', '−195 °C'], ['Weighs', '14.5 Earths'], ['Rings', '13, dark as coal', 'most of them under 10 km wide']] },
  { name: 'Neptune', kind: 'air', deep: 1, wash: [0.95, 1.5, 1.85, 0.86], tint: [1.25, 1.25, 1.25], map: 'neptune', sky: [0.55, 0.78, 0.95, 0.004], stats: [['Color', 'pale, much like Uranus', 'the famous deep blue was added to old photographs'], ['Day', '16 h 7 min'], ['Year', '165 years'], ['Cloud tops', '−200 °C', 'with winds past 2,000 km/h'], ['Weighs', '17 Earths'], ['Rings', '5, thin and dusty']] },
  { name: 'Moon', of: 'Earth', kind: 'rock', craters: 1, tint: [1.12, 1.08, 1.02], map: 'moon', slopes: 'moon-slopes', stats: [['Day', '29.5 Earth days', 'sunrise to sunrise'], ['Ground', '−130 to 120 °C'], ['Gravity', '0.17 × Earth’s'], ['Drifting away', '3.8 cm a year']] },
  { name: 'Io', of: 'Jupiter', km: 1821.6, moon: 'io', kind: 'rock', craters: 0.04, tint: [1.15, 1.08, 0.86], map: 'io', stats: [['Orbit', '1.77 days'], ['Volcanoes', 'over 400', 'the most active place known'], ['Ground', '−130 °C', 'with lava at 1,600 °C'], ['Gravity', '0.18 × Earth’s']] },
  { name: 'Europa', of: 'Jupiter', km: 1560.8, moon: 'europa', kind: 'ice', craters: 0.08, tint: [1.28, 1.2, 1.06], map: 'europa', stats: [['Orbit', '3.55 days'], ['Ocean', 'about 100 km deep', 'under a shell of ice'], ['Ground', '−160 °C'], ['Gravity', '0.13 × Earth’s']] },
  { name: 'Ganymede', of: 'Jupiter', km: 2634.1, moon: 'ganymede', kind: 'ice', craters: 0.6, tint: [2.1, 1.9, 1.7], map: 'ganymede', stats: [['Orbit', '7.15 days'], ['Size', 'larger than Mercury', 'the largest moon there is'], ['Ground', '−160 °C'], ['Gravity', '0.15 × Earth’s']] },
  { name: 'Callisto', of: 'Jupiter', km: 2410.3, moon: 'callisto', kind: 'ice', craters: 1, tint: [1.9, 1.65, 1.42], map: 'callisto', stats: [['Orbit', '16.7 days'], ['Surface', '4 billion years old', 'the most cratered known'], ['Ground', '−140 °C'], ['Gravity', '0.13 × Earth’s']] },
];
const ID9 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
// In full precision: rounded to 32 bits, a turn of the Earth lands the ground up to 40 cm from where it was.
const rows = (x, y, z) => [...x, ...y, ...z];
/** A frame whose pole is z and whose zero longitude looks along `toward`. */
function facing(z, toward) { const y = unit(cross(z, toward)), x = cross(y, z); return rows(x, y, z); }

let ours = null;
export function solarSystem(sky) {
  if (ours) return ours;
  const bodies = [...OURS, ...SMALL, ...CRAFT.map(c => ({ kind: 'craft', el: 1, ...c }))].map((b, i) => ({ tint: [1, 1, 1], ...b, seed: b.lump ?? 900 + i * 7, km: b.km ?? RADIUS_KM[b.name] ?? EARTH_KM, p: [0, 0, 0], frame: ID9, pole: [0, 0, 1], ...realRings(b.name, RADIUS_KM[b.name]) })), by = Object.fromEntries(bodies.map(b => [b.name, b]));
  const vec = v => [v.x * AU, v.y * AU, v.z * AU];
  ours = { name: 'Sun', star: { name: 'Sun', km: 695700, facts: describe({ kind: 'sun' }), T: 5772 }, bodies, by, ms: NaN,
    update(ms) {
      // What circles in minutes moves on every frame.
      if (this.ages) return this.ages.lay(); this.now = ms; const fly = () => { const jd = julian(ms); for (const b of bodies) if (b.craft) steer(b, by, jd); };
      if (Math.abs(ms - this.ms) < 400) return fly();
      this.ms = ms; const t = AE.MakeTime(new Date(ms));
      for (const b of bodies) if (!b.of && !b.el) b.p = vec(AE.HelioVector(AE.Body[b.name], t));
      by.Moon.p = vec(AE.GeoMoon(t)).map((v, i) => v + by.Earth.p[i]);
      const jm = AE.JupiterMoons(t);
      for (const b of bodies) {
        if (b.moon) b.p = vec(jm[b.moon]).map((v, i) => v + by.Jupiter.p[i]);
        else if (!b.el) try { const f = turned(b.name, t); b.frame = f.m; b.pole = f.pole; } catch { /* no rotation model */ }
      }
      // Jupiter's large moons always show it the same face.
      for (const b of bodies) if (b.moon) { b.pole = by.Jupiter.pole; b.frame = facing(b.pole, unit(by.Jupiter.p.map((v, i) => v - b.p[i]))); }
      // The small ones go by JPL's orbits. Moons keep one face to their planet; the rest spin about a pole of their own.
      const jd = julian(ms); fly(); for (const b of bodies) if (b.el && !b.craft) {
        const p = along(orbitOf(b, jd), jd), home = b.of && by[b.of]; b.p = home ? p.map((v, i) => v + home.p[i]) : p;
        if (home) { const q = along(b.el, jd + 0.02 * 360 / Math.abs(b.el[5]) / 6), z = unit(cross(p, q)); b.pole = z; b.frame = facing(z, unit(p.map(v => -v))); }
        else { const z = b.axis ??= unit([Math.sin(b.seed * 7.1) * 0.5, Math.cos(b.seed * 3.3) * 0.5, 0.85]), a = (jd * 24 / (b.spin ?? 12) % 1) * 6.283185307, x = unit(cross(z, [0.3, 1, 0.1])), y = cross(z, x); b.pole = z; b.frame = facing(z, x.map((v, i) => v * Math.cos(a) + y[i] * Math.sin(a))); }
      }
    },
    path(b) {
      if (this.ages) return this.ages.path(b); if (b.craft) { const jd = julian(this.now), T = b.tle ? 0.0004 : 1; if (b.wayAt === undefined || Math.abs(jd - b.wayAt) > T || !b.way) { b.wayAt = jd; b.way0 = wake(b, by, jd); b.wayFrom = by.Earth.p; } if (!b.way0) return null; const s = b.of ? by.Earth.p.map((v, i) => v - b.wayFrom[i]) : null; return b.way = s ? b.way0.map(p => p.map((v, i) => v + s[i])) : b.way0; }
      if (b.el) { const jd = julian(this.ms), home = b.of && by[b.of]; if (!b.way || Math.abs(jd - b.wayAt) > (b.of ? 0.02 : 2) * 1) { b.wayAt = jd; b.way0 = wayOf(orbitOf(b, jd), jd); } return b.way = home ? b.way0.map(p => p.map((v, i) => v + home.p[i])) : b.way0; }
      if (b.of) return null;
      if (!b.way || Math.abs(b.wayAt - this.ms) > 400 * DAY) { const n = 160, P = AE.PlanetOrbitalPeriod(AE.Body[b.name]); b.wayAt = this.ms; b.way = Array.from({ length: n + 1 }, (_, i) => vec(AE.HelioVector(AE.Body[b.name], AE.MakeTime(new Date(Math.max(-6e13, Math.min(6e13, this.ms - P * DAY * (1 - i / n)))))))); }
      return b.way;
    } };
  ours.update(Date.now());      // never without a place, or whoever sets off from here sets off from nowhere
  return ours;
}
function turned(name, t) {
  const ax = AE.RotationAxis(AE.Body[name], t), D = Math.PI / 180, z = [Math.cos(ax.dec * D) * Math.cos(ax.ra * 15 * D), Math.cos(ax.dec * D) * Math.sin(ax.ra * 15 * D), Math.sin(ax.dec * D)];
  const node = [-Math.sin(ax.ra * 15 * D), Math.cos(ax.ra * 15 * D), 0], q = cross(z, node), w = ax.spin * D, x = node.map((v, i) => v * Math.cos(w) + q[i] * Math.sin(w));
  return { m: rows(x, cross(z, x), z), pole: z };
}

/* ---------- the planets of other stars ---------- */

// What theory expects such a world to look like, from its size and warmth (gas: Sudarsky's classes, 2000).
const pick = (next, list) => { let t = next() * list.reduce((a, x) => a + x[0], 0); for (const x of list) if ((t -= x[0]) <= 0) return x; return list.at(-1); };
// Seas: [how likely, what to say, deep water, shallows]. Water takes the color of whatever is dissolved, floating or living in it.
const WATER = [
  [3, 'blue seas', '0b2748', '2f7f94'], [2, 'green seas, full of dissolved iron, like the young Earth’s', '0f4d37', '55a874'], [1.6, 'turquoise seas, milky with rock flour', '1f6d78', '8fd0c4'],
  [1.4, 'purple seas, colored by microbes that catch light with retinal', '4a1f68', '9d55a4'], [1.4, 'rust-red seas, thick with iron oxide', '66200f', 'b0522c'], [1.4, 'black seas, dark with tar', '08090c', '2c2a28'], [1, 'olive seas, crowded with something like algae', '44591a', '8d9c3a']];
// Bare ground: basalt, rust, ochre, pale salt and clay, ash, olivine, wine-dark oxide.
const SOIL = ['3a3a3d', '9a5233', 'b98a4e', 'd6cdbb', '6b655f', '7b7f55', '6d3b3a', 'c79c86', '54606b'];
// Whatever catches a star's light for a living, if anything does, takes its color from that light (Kiang et al. 2007). Dim red dwarfs leave
// nothing to waste, so leaves are nearly black. Orange stars favor olive, amber and red, stars like the Sun green, and hot ones, with blue light to spare, teal to violet.
const LEAVES = [
  [4000, 'a dim red star', [['3a2046', 'purple-black'], ['1c1f16', 'nearly black'], ['56182a', 'dark wine-red'], ['1c3a20', 'black-green'], ['4a2c1a', 'dark brown'], ['183048', 'blue-black']]],
  [5200, 'an orange star', [['4a5a18', 'olive'], ['7d5a1c', 'amber'], ['7e3414', 'rust-orange'], ['6a1f1c', 'deep red'], ['3c5220', 'dark green'], ['5e4a16', 'bronze']]],
  [6200, 'a star like the Sun', [['3d5e1a', 'green'], ['2a5e20', 'green'], ['4b6e1c', 'green'], ['35662a', 'green'], ['5c7422', 'yellow-green'], ['8a7f1e', 'golden'], ['7a3a1a', 'russet']]],
  [7500, 'a white star', [['1f5c44', 'blue-green'], ['1e6258', 'teal'], ['2a6470', 'blue-teal'], ['7f8a24', 'yellow-green'], ['a07a1e', 'golden'], ['34557a', 'slate blue']]],
  [1e9, 'a hot blue-white star', [['27507e', 'blue'], ['3f3f86', 'indigo'], ['5a3f8a', 'violet'], ['2d6f86', 'cyan-blue'], ['96652a', 'orange']]]];
const leafFor = (T, next) => { const [, light, list] = LEAVES.find(l => T < l[0]) ?? LEAVES[2], [hex, hue] = list[Math.floor(next() * list.length)]; return { leaf: color(hex), hue, light }; };
/** A world is only said to have plants if they cover at least this much of all its surface, seas included. */
const GREEN = 0.3;
const SKIES = { clear: ['5f95ff', '78adff', '86c0f0'], thin: ['6ea0ff', 'a8c4ff'], wet: ['6b9dff', '8fc0ff', 'b7c9e6', '9fd6cf', 'c9b3e6'], haze: ['ffb765', 'e8a27a', 'd9c08a'] };
function rocky(R, T, next, star, wet) {
  const one = list => color(list[Math.floor(next() * list.length)]), soil = one(SOIL), other = one(SOIL), tone = soil.map((v, i) => v * 0.75 + other[i] * 0.25), other2 = other.map((v, i) => v * 0.7 + soil[i] * 0.3), heavy = R > 0.7 || wet, sky = (list, thick) => [...one(list), thick];
  const base = { kind: 'rock', tint: [1, 1, 1], craters: 0.75, sky: null }, land = { tone, other: other2, grain: 0.45 + 1.1 * next() }, clouds = (much, c) => ({ cloud: [much, next(), next() < 0.5 ? -1 : 1, next() < 0.5 ? -1 : 1], mist: c });
  // Titan's weather: methane rains, runs and pools under orange smog.
  if (T > 78 && T < 128 && heavy && next() < 0.55) return { ...base, kind: 'ice', say: 'drawn here like a great Titan, with seas of liquid methane', craters: 0.1, crust: { ...land, tone: color('a8743a'), other: color('6e4a28'), sea: 0.1 + 0.55 * next(), deep: color('120c08'), shelf: color('4a3018'), rain: 1, ice: 0 }, sky: sky(SKIES.haze, 0.022), ...clouds(0.25 + 0.4 * next(), color('e8b878')) };
  if (T < 190) { const stain = pick(next, [[2, 'cd'], [1.5, 'c9a78c'], [1, 'a9bccb'], [1, 'b9776a']])[1]; return { ...base, kind: 'ice', say: 'probably rock under ice', craters: 0.55, crust: { ...land, tone: color(stain === 'cd' ? 'd3d9dd' : stain), other: color('8d8f96') } }; }
  // Sulfur melts at 115 °C and boils at 445 °C: a dry, hot world can have seas of it.
  if (T > 390 && T < 700 && next() < 0.45) return { ...base, say: 'drawn here with seas of molten sulfur', craters: 0.25, crust: { ...land, tone: color('c7a63c'), other: color('6a4a22'), sea: 0.08 + 0.4 * next(), deep: color('5a1408'), shelf: color('d8781c'), rain: 0.35, ice: 0 }, sky: sky(['e6cf7a', 'f0b060'], 0.011), ...clouds(0.15 + 0.6 * next(), color('efe0a0')) };
  if (T > 345 || T < 205 || !heavy || !wet && next() < 0.22) return { ...base, say: 'probably bare rock', crust: land };
  if (!wet && next() < 0.26) return { ...base, say: 'drawn here dry, under thin air', craters: 0.3, crust: { ...land, rain: 0.5, ice: Math.max(0, Math.min(0.6, (300 - T) / 110 * next())) }, sky: sky(next() < 0.5 ? SKIES.haze : SKIES.thin, 0.006), ...clouds(0.3 * next(), color('e8dccb')) };
  // Heavy enough to hold air and neither too hot nor too cold: water may lie on it, in any amount and color.
  const [, words, deep, shelf] = pick(next, WATER), kind = next(), sea0 = kind < 0.25 ? 1 : kind < 0.45 ? 0.05 + 0.2 * next() : 0.35 + 0.5 * next(), alive = next() < 0.3 && sea0 <= 0.95, sea = alive ? sea0 * 0.59 : sea0, eye = star.locked && T < 290 && next() < 0.7 && !alive, lush = alive ? Math.max(GREEN, Math.min(0.32 + 0.42 * (land.grain - 0.45) / 1.1, (1 - sea) * 0.86)) : 0;
  return { ...base, sort: sea > 0.95 ? 'ocean' : 'earth', say: `drawn here with ${sea > 0.95 ? 'an ocean over everything: ' : ''}${sea > 0.95 ? words.replace('seas', 'water') : words}${alive ? ', and something like plants over much of the land' : ''}${eye ? '. One side always faces its star, so only a round eye has thawed' : ''}${wet && R >= 1.75 ? `. At this size it is ${R < 2.5 ? 'as likely' : 'far more likely'} to be wrapped in deep gas; solid ground is the hopeful guess` : ''}`, craters: sea > 0.95 ? 0 : 0.1,
    crust: { ...land, grain: kind > 0.8 ? 0.35 : land.grain, sea, deep: color(deep), shelf: color(shelf), leaf: null, ...(alive ? leafFor(star.T, next) : null), lush, rain: 0.6 + 0.4 * next(), eye: eye ? 0.02 + 0.4 * next() : 0, ice: Math.max(0, Math.min(alive ? 0.1 : 0.72, (292 - T) / 95 * (0.5 + 0.7 * next()))) },
    sky: sky((next() < 0.2) && !alive ? SKIES.haze : alive ? SKIES.clear : SKIES.wet, (alive ? 0.0022 : 0.007) + (alive ? 0.0014 : 0.006) * next()), ...clouds((alive ? 0.3 : 0.4) + (alive ? 0.35 : 0.6) * next() ** 0.7, next() < 0.7 || alive ? [0.82, 0.82, 0.82] : one(['ecd9c2', 'e3c9d8', 'cfe0d6', 'e6d9a8'])) };
}
// Clouds a giant can wear, by how warm they are. First the pale zones, then the dark belts, then what shows in the storms and gaps.
const VEILS = {
  neptune: [['7fb2c9', '4f86ab', 'b5dbe2'], ['5b86d6', '34539f', '9fc3f2'], ['a9b6c9', '7d8aa6', 'd6dde8'], ['8fc7b8', '558f8d', 'cfeadb'], ['b3a6cf', '7c6ba6', 'ddd3ec'], ['c9c0a2', '968c74', 'e9e3cc']],
  ammonia: [['e9dcc0', 'a9744d', 'f3ecdc', 'c79b74'], ['ead9a8', 'c2a266', 'f4ebcd', '9d8355'], ['d9cdbd', '7d5a4c', 'f0e8de', 'b0604a'], ['dcd6b4', '8d8f62', 'f1efd9', 'b9a86c'], ['e6cfc6', 'a66e6a', 'f4e8e2', '7b4a55']],
  water: [['e8ebec', '7f95a8', 'f7f8f8', 'b59d86'], ['dfe5ea', '4d6f95', 'f5f7f9', '93a9bd'], ['ece4d8', '8d7f78', 'faf6ef', '6f8599'], ['e2e8e2', '6f9088', 'f6f8f4', 'b3b48f']],
  clear: [['3c6fae', '1d3d72', '86b3dc'], ['2f7f93', '164a5e', '86c4c4'], ['5d648f', '363b5e', 'a3a8c9'], ['b59a4e', '7a5a2c', 'e6d596'], ['7c5b94', '45305f', 'c3a3cf']],
  alkali: [['5d4b46', '2f2627', '8d7365'], ['454a57', '22252d', '757c8c'], ['6b4a37', '35221c', 'a87a55']],
  vapor: [['94684e', '3d2622', 'd9945e'], ['8a4a3c', '35181a', 'e08a52'], ['84725f', '3a302b', 'c9ad86']],
};
function giant(R, T, next, star) {
  const small = R < 5.5, name = small ? 'neptune' : T < 150 ? 'ammonia' : T < 350 ? 'water' : T < 900 ? 'clear' : T < 1400 ? 'alkali' : 'vapor', list = VEILS[name], bands = list[Math.floor(next() * list.length)].map(color), calm = next();
  // A world that always shows its star one face turns slowly, and slow turning leaves room for only a few broad belts.
  const slow = star.locked, jets = slow ? 5 + Math.floor(next() * 4) : small ? 8 + Math.floor(next() * 6) : 15 + Math.floor(next() * 10);
  return { kind: 'air', deep: 1, bands,
    say: { neptune: 'probably a small Neptune, wrapped in haze', ammonia: 'a gas giant with ammonia clouds', water: 'a gas giant with clouds of water', clear: 'a clear gas giant, colored by haze and scattered light', alkali: 'a hot gas giant, dark with alkali metals', vapor: 'a very hot gas giant with clouds of rock vapor' }[name],
    air: { jets, reach: slow ? 0.08 : 0.032 + 0.016 * next(), rough: small ? 0.15 + 0.4 * calm : 0.35 + 0.6 * calm, storms: Math.floor((small ? 3 : 9) * next()), pearls: !small && next() < 0.45, streaks: small || name === 'clear' ? 0.55 * next() : 0 },
    glow: name === 'vapor' ? Math.min(1, (T - 1200) / 1300) : 0,
    sky: { neptune: [0.6, 0.75, 0.9, 0.012], ammonia: [0.9, 0.8, 0.62, 0.004], water: [0.75, 0.86, 1, 0.005], clear: [...bands[2], 0.008], alkali: [0.6, 0.5, 0.5, 0.008], vapor: [1, 0.62, 0.42, 0.012] }[name] };
}
/** The one in ten thousand: seas, open land, and something growing on it. */
function gardenOf(seed) { for (let k = 0; ; k++) { const f = rocky(1, 288, rng(seed * 131 + k), { T: 5800, locked: false }, true); if (f.sort === 'earth' && f.crust.leaf && f.crust.sea > 0.3) return { ...f, garden: true, say: f.say.replace('drawn here', 'drawn here, against all odds,') }; } }
/** A world that always shows its star the same face. Warm ones have melted right below it and are frozen on the far side, with a ring of endless sunset between where things
 * could grow; it takes thin air, or winds would even that out. Cooler ones have thawed only beneath their star, and are green there. Angles are counted from under the star. */
function duskOf(T, name, star, luck) {
  const hot = T > 290, seed = Math.floor(luck() * 1e6); for (let k = 0; ; k++) {
    const f = rocky(1, 283, rng(seed * 17 + k), { T: star.T, locked: false }, true); if (f.sort !== 'earth' || !f.crust.leaf) continue;
    const c = f.crust, wide = luck() * 0.08; c.sea = hot ? 0.07 + 0.1 * luck() : 0.12 + 0.12 * luck(); c.lush = GREEN + 0.03 * luck(); c.dusk = hot ? { melt: 0.5 + 0.22 * luck(), from: 0.76 - wide, to: 1.68 + wide, ice: 1.86 + wide } : { melt: 0, from: 0, to: 1.3 + wide, ice: 1.42 + wide }; c.ice = hot ? 0.35 : 0.5; if (hot) { c.molten = 0.1; f.lava = 0.7; }
    f.cloud[0] = Math.min(f.cloud[0], 0.36); if (hot) f.sky = [...f.sky.slice(0, 3), f.sky[3] * 0.4]; f.say = hot ? 'drawn here with one side always facing its star, and melted there. The far side is frozen in endless night, and something like plants fills the ring of sunset between' : 'drawn here as an eyeball: one side always faces its star, and only that side has thawed, with something like plants across it'; return f;
  }
}
/** What a world of some size and warmth looks like. Some that hold water are still young enough inside for lava as well. */
export function looks(R, T, next, name, star) {
  const luck = rng([...name].reduce((h, c) => (Math.imul(h, 37) + c.charCodeAt(0)) | 0, 9) >>> 1); luck();
  if (star.locked && R > 0.5 && R < 1.8 && T > 232 && T < 440) { const own = rng([...name].reduce((h, c) => (Math.imul(h, 41) + c.charCodeAt(0)) | 0, 3) >>> 1); own(); if (own() < (T > 290 ? 0.09 : 0.14)) return duskOf(T, name, star, own); }
  // Under heavy air water stays liquid far above 100 °C.
  const steamy = R > 0.6 && R < 1.9 && T >= 345 && T < 640 && luck() < 0.2, face = steamy ? rocky(R, 330, next, star, true) : faceOf(R, T, next, name, star);
  // Plants and lava can share a world: the lava wells up in its driest provinces, far from where things grow.
  // Nothing green lives in a pressure cooker, or on ground frozen all the way round.
  if (face.crust?.leaf && (steamy || T > 312 || T < 218)) { face.crust.leaf = null; face.crust.lush = 0; face.say = face.say.replace(', and something like plants over much of the land', ''); }
  if (steamy ? !face.crust?.sea : face.sort !== 'earth' || luck() > 0.16) return face;
  if (face.sort === 'ocean') { face.sort = 'earth'; face.crust.sea = 0.6; }
  face.crust.molten = 0.05 + 0.12 * luck(); face.lava = 0.7; face.crust.ice = Math.min(face.crust.ice ?? 0, 0.2); face.say = `${face.say.replace('an ocean over everything: ', '').replace(/ water$/, ' seas')}, and lava running down to them${steamy ? '. Heavy air keeps the water from boiling' : ''}`;
  return face;
}
function faceOf(R, T, next, name, star) {
  // Hubble saw this one's color: deep blue, from glassy rain (Evans et al. 2013).
  if (name === 'HD 189733 b') return { kind: 'air', say: 'deep blue: Hubble measured its color', deep: 1, bands: ['2c4f9a', '4a74bd', '1b356f'].map(color), air: { jets: 7, reach: 0.08, rough: 0.5, storms: 2, streaks: 0.4 }, sky: [0.35, 0.55, 1, 0.008] };
  // Land and sea can turn up on fairly large worlds, if the warmth is right. The larger, the longer the odds; past four Earths there is always deep gas.
  if (T > 205 && T < 345) { const luck = rng([...name].reduce((h, c) => (Math.imul(h, 33) + c.charCodeAt(0)) | 0, 5) >>> 1), odds = R <= 0.7 ? 0.35 : R < 1.75 ? 0 : R < 2.5 ? 0.4 : R < 4 ? 0.12 : 0; luck(); if (luck() < odds) return rocky(R, T, next, star, true); }
  if (R < 1.75) {
    if (T > 1000) return { kind: 'rock', say: 'rock, hot enough to melt in places', craters: 0.5, tint: [1, 1, 1], crust: { tone: [0.10 + 0.05 * next(), 0.08, 0.072], other: [0.05, 0.045, 0.045], grain: 0.4 + next(), molten: 0.04 + 0.5 * Math.min(1, (T - 1000) / 1300) * (0.5 + next()) }, lava: Math.min(1, (T - 900) / 900) };
    return rocky(R, T, next, star);
  }
  return giant(R, T, next, star);
}
/** Most stars have never been searched well enough. Their planets are drawn from what surveys found
 * around stars of the same kind: how often, how many, how large, how far apart, in what order.
 * (Dressing & Charbonneau 2015, Petigura+ 2018, Zhu+ 2018, Fulton+ 2017, Weiss+ 2018, Fulton+ 2021, Suzuki+ 2016, Mishra+ 2023.) */
export function drawFamily(name, facts, seed) {
  const next = rng(seed * 31337 + 11), bell = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next()), M = Math.max(0.08, facts.M), w = [];
  const old = facts.R > 3 && facts.T < 7000, dead = /^D/.test(facts.spect ?? ''), dwarf = M < 0.6, hot = M > 1.6;
  const mass = R => R < 1.6 ? R ** 3.6 : R < 9 ? 2.7 * R ** 1.3 : 318 * Math.exp(bell() * 0.8), year = a => 365.25 * Math.sqrt(a ** 3 / M), room = Math.sqrt(facts.L) ;
  const put = (R, a) => w.push([null, +R.toPrecision(3), +mass(R).toPrecision(3), year(a), a, Math.min(0.75, Math.abs(bell()) * (R > 8 ? 0.22 : 0.03)), null, null, null, -1]);
  // The close-in family: common around small stars, in half of all Suns, rare around hot ones, gone where the star has swollen or died.
  if (!dead && next() < (dwarf ? 0.86 : hot ? 0.12 : 0.52)) {
    let n = 1; while (n < 8 && next() < (dwarf ? 0.66 : 0.68)) n++;
    let P = Math.exp(Math.log(dwarf ? 3.2 : 6) + bell() * 0.75); const base = Math.exp(Math.log(dwarf ? 1.15 : 1.75) + bell() * 0.42), order = next(), sizes = [];
    // Neighbors tend to be alike. A few families grow outward, fewer shrink, some are all mixed up.
    for (let i = 0; i < n; i++) { let R = order < 0.76 ? base * Math.exp(bell() * 0.2 + 0.05 * i) : Math.exp(Math.log(1.7) + bell() * 0.55); if (R > 1.55 && R < 1.95) R += next() < 0.5 ? -0.32 : 0.4; sizes.push(Math.max(0.35, Math.min(R, 5.5))); }
    if (order >= 0.76 && order < 0.87) sizes.sort((a, b) => a - b); else if (order >= 0.87 && order < 0.91) sizes.sort((a, b) => b - a);
    for (const R of sizes) { put(R, Math.cbrt(M * (P / 365.25) ** 2)); P *= 1.28 + Math.exp(bell() * 0.55 - 0.5); }
  }
  if (!dead && !hot && w.length < 2 && next() < (dwarf ? 0.002 : 0.008)) put(10 + 5 * next(), 0.03 + 0.03 * next());       // a hot Jupiter keeps no close company
  // Beyond the line where water freezes.
  let a = 2.7 * Math.max(0.25, M) * (0.6 + 1.4 * next());
  if (next() < (dwarf ? 0.05 : hot ? 0.2 : 0.14) * (w.length ? 1.6 : 1)) { do { put(8 + 6 * next(), a); a *= 1.7 + 1.5 * next(); } while (next() < 0.42 && a < 40); }
  while (next() < (dwarf ? 0.38 : 0.45) && a < 45) { put(next() < 0.65 ? 2.6 + 1.8 * next() : 0.7 + 1.1 * next(), a); a *= 1.6 + 1.1 * next(); }
  // Orbits that would throw each other out never lasted: at least ten shared Hill radii apart.
  w.sort((p, q) => p[4] - q[4]); const kept = [];
  for (const p of w) {
    if (p[4] < facts.R * 0.00465 * (old ? 2.6 : 2.2)) continue;         // swallowed
    const q = kept.at(-1); if (q) { const hill = Math.cbrt((q[2] + p[2]) / (3 * M * 332946)) * (q[4] + p[4]) / 2; if (p[4] * (1 - p[5]) - q[4] * (1 + q[5]) < 10 * hill) { if (p[2] > q[2] * 4) kept[kept.length - 1] = p; continue; } }
    kept.push(p);
  }
  // One family in twelve is young, and still too crowded to last.
  const luck = rng(seed * 7919 + 5); luck(); let young = kept.length > 2 && luck() < 0.085;
  if (young) { const n = Math.min(kept.length, 5), a0 = kept[0][4]; for (let i = 1, a = a0; i < n; i++) { const q = kept[i - 1], p = kept[i], h = Math.cbrt((q[2] + p[2]) / (3 * M * 332946)) / 2 * (3.9 + 3.2 * luck()); a *= (1 + h) / Math.max(0.2, 1 - h); p[4] = a; p[3] = year(a); p[5] = 0.01 * luck(); } kept.length = n; }
  kept.forEach((p, i) => (p[0] = 'bcdefghijklmnop'[i]));
  return { n: name, s: [facts.T, facts.R, facts.M], w: kept, drawn: true, young };
}
/** host: a row of planets.json. o: the star it belongs to. toward: the way to it from here. heart: { facts, axis } when it is a black hole they circle. */
export function otherSystem(host, o, toward, methods, heart, mates, facts_) {
  if (o.system) return o.system;
  const seed = [...(host.short ?? host.n)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7), next = rng(seed), facts = facts_ ?? heart?.facts ?? describe(o), M = host.s[2] ?? facts.M;
  // How the orbits are turned on the sky is unknown; how far they tip toward us often is.
  const spin = next() * 6.283, north = unit([-toward[2] * toward[0], -toward[2] * toward[1], 1 - toward[2] ** 2]), east = cross(north, toward), across = north.map((v, i) => v * Math.cos(spin) + east[i] * Math.sin(spin)), tipped = host.w.find(p => p[6])?.[6] ?? 55 + 30 * next();
  // Beside another star only some orbits last. Known planets are where they are; imagined ones keep to those.
  const rows = mates && host.drawn ? host.w.filter(p => mates.holds(p[4])).map((p, i) => ['bcdefghijklmnop'[i], ...p.slice(1)]) : host.w;
  const bodies = rows.map(([name, R, mass, P, a, e, incl, teq, year, how, garden], k) => {
    a ??= P ? Math.cbrt(M * (P / 365.25) ** 2) : 1; P ??= 365.25 * Math.sqrt(a ** 3 / M); e ??= 0;
    const guess = !R || host.drawn; R ??= mass ? (mass < 2 ? mass ** 0.28 : mass < 130 ? 0.81 * mass ** 0.59 : 12.5) : 2;
    const T = teq ?? 278.5 * Math.pow(facts.L, 0.25) / Math.sqrt(a) * 0.93, i = (incl ?? tipped) * Math.PI / 180;
    // Round a black hole they keep to the plane its gas turns in, near enough.
    let z = unit(toward.map((v, j) => -v * Math.cos(i) + cross(across, toward)[j] * Math.sin(i))), x = across; if (heart) { const side = unit(cross(heart.axis, across)), front = cross(side, heart.axis), t = next() * 6.283; z = unit(heart.axis.map((v, j) => v + 0.05 * (side[j] * Math.cos(t) + front[j] * Math.sin(t)))); x = unit(cross(side, z)); }
    const y = cross(z, x), turn = next() * 6.283, start = next();
    name = name.replace(`${host.n} `, '').replace(/^.+ (?=[b-p]$)/, ''); const own = Math.abs(seed) % 9973 + k * 17, face = garden ? gardenOf(own) : looks(R, T, next, `${host.short ?? host.n} ${name}`, { T: facts.T, locked: P < 40 }), hoop = maybeRings(`${host.n} ${name}`, R, T, heart ? 99 : P, own, face.sort === 'earth'), side = hoop && x.map((v, j) => v * Math.cos(hoop.leanTo) + y[j] * Math.sin(hoop.leanTo)); return { name: `${host.n} ${name}`, short: name, km: R * EARTH_KM, R, mass, P, a, e, T, year, how: methods?.[how], guess, est: !teq, locked: P < 40, x, y, z, turn, start, seed: Math.abs(seed) % 9973 + k * 17, ...face, p: [0, 0, 0], frame: ID9, ...hoop, pole: hoop ? unit(z.map((v, j) => v * Math.cos(hoop.lean) + side[j] * Math.sin(hoop.lean))) : z };       // rings lie over its equator, which leans
  });
  for (const b of bodies.slice()) bodies.push(...moonsOf(b, M, { T: facts.T, locked: false }, looks));
  const at = (b, m) => { let E = m; for (let i = 0; i < 9; i++) E -= (E - b.e * Math.sin(E) - m) / (1 - b.e * Math.cos(E)); const u = b.a * AU * (Math.cos(E) - b.e), v = b.a * AU * Math.sqrt(1 - b.e * b.e) * Math.sin(E), c = Math.cos(b.turn), s = Math.sin(b.turn); return [0, 1, 2].map(i => b.x[i] * (u * c - v * s) + b.y[i] * (u * s + v * c)); };
  const past = (b, ms) => ((ms - T0) / DAY / b.P + b.start) % 1 * 6.28318530718;
  return o.system = { owner: o, name: host.n, drawn: host.drawn, young: host.young, quasar: host.quasar, hole: heart ? { ...heart } : null, mates, star: { name: mates && mates.count > 1 && !/ [A-D][a-z]?\d?$/.test(host.n) ? `${host.n} ${mates.label}` : host.n, km: facts.km, facts, T: facts.T, glow: facts.glow }, bodies, by: Object.fromEntries(bodies.map(b => [b.name, b])), ms: NaN,
    update(ms) {
      if (this.ages) return this.ages.lay(); if (Math.abs(ms - this.ms) < 400) return; this.ms = ms; mates?.move(ms);
      for (const b of bodies) {
        b.p = at(b, past(b, ms)); const pair = !b.parent && mates && (b.round ??= mates.round(b.a) ?? 0); if (pair) b.p = b.p.map((v, i) => v + pair.c[i]); if (b.parent) b.p = b.p.map((v, i) => v + b.parent.p[i]);
        // Moons turn one face to their planet; those caught far out tumble as they please.
        if (b.parent && !b.wild) { b.frame = facing(b.pole, unit(b.parent.p.map((v, i) => v - b.p[i]))); continue; }
        const sunward = unit(b.p.map(v => -v));      // close in, one side always faces the star
        if (b.P < 40) b.frame = facing(b.pole, sunward); else { const w = (ms / DAY * (24 / (10 + b.seed % 18))) % 1 * 6.283, y = cross(b.z, b.x); b.frame = facing(b.pole, b.x.map((v, i) => v * Math.cos(w) + y[i] * Math.sin(w))); }
      }
    },
    turn(b) { if (b.P < 40) b.frame = facing(b.pole, unit(b.p.map(v => -v))); },
    path(b) { if (this.ages) return this.ages.path(b); b.way ??= Array.from({ length: 161 }, (_, i) => at(b, i / 160 * 6.28318530718)); const c = b.parent?.p ?? (b.round ? b.round.c : null); return c ? b.way.map(p => [p[0] + c[0], p[1] + c[1], p[2] + c[2]]) : b.way; } };
}
