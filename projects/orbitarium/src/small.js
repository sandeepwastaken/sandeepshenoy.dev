// The small ones of our own family: moons, dwarf planets, asteroids and comets. Their orbits are JPL's (Horizons, and
// the Small-Body Database for the 19,228 rocks in data/rocks.bin); their faces, save for color and shape, are grown.
import { rng, cross, unit } from './engine.js?v=8dbc65ad37';
import { compileAll } from './gpu.js?v=4347bdabb9';

const D = Math.PI / 180, AU = 149597870.7, GM = 1.32712440018e11, DAY = 86400, JD0 = 2440587.5, color = hex => [0, 2, 4].map(i => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
export const julian = ms => ms / 864e5 + JD0;

// el: closest approach (km), eccentricity, tilt, node, argument (degrees, in the sky's own axes), degrees a day, mean anomaly, and the day it held.
export const SMALL = [
  { name: 'Phobos', of: 'Mars', km: 11.1, kind: 'rock', craters: 1, lump: 5101, tint: [0.27, 0.225, 0.19], stats: [['Orbit', '7 h 39 min', 'faster than Mars turns'], ['Falling', '1.8 m a century', 'and will break into a ring one day'], ['Seen from Mars', 'rises in the west']], form: { balls: [[0, 0, 0, 0.8], [0.3, 0.06, 0, 0.62], [-0.28, 0, 0.05, 0.6]], pit: [0.98, 0.18, 0.02, 0.42] }, el: [9234.71514, 0.015422, 36.087383, 47.141944, 352.984125, 1127.875706, 326.502585, 2461398] },
  { name: 'Deimos', of: 'Mars', km: 6.2, kind: 'rock', craters: 1, lump: 5202, tint: [0.31, 0.26, 0.21], stats: [['Orbit', '30 h 18 min'], ['Gravity', 'a jump could carry you off'], ['Ground', 'deep in dust']], form: { balls: [[0, 0, 0, 0.8], [0.22, 0.1, 0, 0.66], [-0.24, -0.05, 0, 0.62]], calm: 0.6 }, el: [23450.635239, 0.000225, 35.511975, 44.064392, 74.855844, 285.130729, 304.16532, 2461398] },
  { name: 'Mimas', of: 'Saturn', km: 198.2, kind: 'ice', craters: 1, crust: { tone: color('c9c9c6'), other: color('a3a3a0'), grain: 0.9 }, stats: [['Orbit', '22 h 37 min'], ['Known for', 'Herschel crater', 'a third as wide as the moon itself'], ['Ground', '−209 °C']], el: [181935, 0.022017, 7.646167, 139.093243, 277.372755, 379.950803, 352.968827, 2461398] },
  { name: 'Enceladus', of: 'Saturn', km: 252.1, kind: 'ice', craters: 0.22, crust: { tone: color('f2f6f8'), other: color('e9f1f5'), grain: 0.5, clean: true }, stats: [['Orbit', '1.37 days'], ['Ocean', 'under the ice', 'it sprays into space from the south pole'], ['Shine', 'the whitest world known'], ['Ground', '−198 °C']], el: [237232, 0.006205, 6.454048, 130.587167, 278.905203, 261.904069, 69.01062, 2461398] },
  { name: 'Tethys', of: 'Saturn', km: 531.1, kind: 'ice', craters: 0.95, crust: { tone: color('dcdcd8'), other: color('bdbcb6'), grain: 0.9 }, stats: [['Orbit', '1.89 days'], ['Made of', 'almost pure ice'], ['Ground', '−187 °C']], el: [294658, 0.001019, 6.164786, 140.128119, 184.590245, 190.309817, 7.531001, 2461398] },
  { name: 'Dione', of: 'Saturn', km: 561.4, kind: 'ice', craters: 0.9, crust: { tone: color('cfcfcc'), other: color('a6a5a2'), grain: 0.9 }, stats: [['Orbit', '2.74 days'], ['Known for', 'bright cliffs of ice'], ['Ground', '−186 °C']], el: [377062, 0.002481, 6.434904, 130.530934, 326.567436, 131.371121, 158.338631, 2461398] },
  { name: 'Rhea', of: 'Saturn', km: 763.8, kind: 'ice', craters: 1, crust: { tone: color('c4c2bd'), other: color('98958f'), grain: 0.9 }, stats: [['Orbit', '4.52 days'], ['Made of', 'three parts ice, one part rock'], ['Ground', '−174 °C']], el: [526794, 0.001134, 6.516804, 133.233778, 208.510919, 79.644672, 187.209766, 2461398] },
  { name: 'Titan', of: 'Saturn', km: 2574.7, kind: 'ice', craters: 0, smog: true, crust: { tone: color('a8743a'), other: color('9a6a3a'), grain: 0.12, sea: 0.02, deep: color('120c08'), shelf: color('4a3018'), rain: 1, ice: 0 }, sky: [1, 0.66, 0.28, 0.026], cloud: [1.95, 0.3, 1, 1], mist: color('dca35c'), stats: [['Orbit', '15.9 days'], ['Air', 'thicker than Earth’s', 'nitrogen, under orange smog'], ['Weather', 'methane rain', 'with rivers, lakes and seas of it'], ['Ground', '−179 °C']], el: [1186862, 0.028688, 6.340751, 127.120762, 221.640299, 22.574217, 109.028548, 2461398] },
  { name: 'Iapetus', of: 'Saturn', km: 734.5, kind: 'ice', craters: 1, crust: { tone: color('b9ab95'), other: color('2a2019'), grain: 0.9 }, stats: [['Orbit', '79 days'], ['Two faces', 'one white, one black', 'the front gathers dark dust'], ['Known for', 'a ridge 13 km high along its equator']], el: [3455422, 0.028713, 15.214508, 47.053743, 328.042504, 4.542787, 274.724265, 2461398] },
  { name: 'Miranda', of: 'Uranus', km: 235.8, kind: 'ice', craters: 0.8, crust: { tone: color('b9bbbc'), other: color('85888b'), grain: 0.9 }, stats: [['Orbit', '1.41 days'], ['Known for', 'cliffs 20 km high', 'the tallest known'], ['Ground', '−187 °C']], el: [129686, 0.00132, 75.251473, 162.750935, 85.369654, 254.593972, 24.594071, 2461398] },
  { name: 'Ariel', of: 'Uranus', km: 578.9, kind: 'ice', craters: 0.5, crust: { tone: color('c6c4c0'), other: color('97938d'), grain: 0.9 }, stats: [['Orbit', '2.52 days'], ['Ground', '−213 °C'], ['Surface', 'the youngest of its family']], el: [190852, 0.000367, 74.82032, 167.330539, 272.088175, 142.811597, 339.238976, 2461398] },
  { name: 'Umbriel', of: 'Uranus', km: 584.7, kind: 'ice', craters: 1, crust: { tone: color('5e5d5c'), other: color('474645'), grain: 0.9 }, stats: [['Orbit', '4.14 days'], ['Shine', 'the darkest of its family']], el: [265034, 0.003574, 74.811558, 167.391075, 64.136542, 86.865, 342.685486, 2461398] },
  { name: 'Titania', of: 'Uranus', km: 788.9, kind: 'ice', craters: 0.75, crust: { tone: color('a89f98'), other: color('7f7770'), grain: 0.9 }, stats: [['Orbit', '8.71 days'], ['Size', 'the largest moon of Uranus']], el: [435589, 0.001532, 74.865114, 167.311965, 226.933122, 41.351735, 309.444009, 2461398] },
  { name: 'Oberon', of: 'Uranus', km: 761.4, kind: 'ice', craters: 1, crust: { tone: color('98897f'), other: color('6c5d55'), grain: 0.9 }, stats: [['Orbit', '13.5 days'], ['Known for', 'a mountain 11 km high']], el: [582792, 0.001209, 75.002945, 167.390318, 231.832917, 26.733047, 51.439262, 2461398] },
  { name: 'Triton', of: 'Neptune', km: 1353.4, kind: 'ice', craters: 0.12, crust: { tone: color('e2cfc4'), other: color('b9a59d'), grain: 0.9 }, stats: [['Orbit', '5.88 days, backwards', 'so it was probably captured'], ['Geysers', 'nitrogen, 8 km high'], ['Ground', '−235 °C']], sky: [0.7, 0.82, 1, 0.0005], el: [354726, 0.000108, 110.665175, 214.376347, 98.058997, 61.255073, 142.547437, 2461398] },
  { name: 'Pluto', small: 'Dwarf planet', km: 1188.3, kind: 'ice', craters: 0.3, crust: { tone: color('d8bfa2'), other: color('5a3626'), grain: 1.2 }, stats: [['Day', '6.4 days'], ['Year', '248 years'], ['Ground', '−229 °C'], ['Moons', '5', 'Charon is half its width']], spin: 153.3, sky: [0.2, 0.3, 0.45, 0.0003], pass: [4422293809.711, 0.2528328250526665, 23.560402, 44.524666, 182.373961, 0.00396048, 37.474282, 2457218.0], el: [4425150620, 0.248243, 23.452692, 44.08147, 182.616204, 0.003993, 54.69184, 2461398] },
  { name: 'Charon', of: 'Pluto', km: 606, kind: 'ice', craters: 0.7, crust: { tone: color('a39d98'), other: color('7a5a4a'), grain: 0.9 }, stats: [['Orbit', '6.4 days', 'both always show each other the same face'], ['Known for', 'a red cap at its north pole', 'dyed by gas that leaks from Pluto']], pass: [19592.619, 0.0001605544801348579, 96.244043, 223.007957, 155.281838, 56.36253027, 213.475686, 2457218.0], el: [19592.62102, 0.00016, 96.243468, 223.009033, 155.345099, 56.362562, 340.609877, 2461398] },
  { name: 'Ceres', small: 'Dwarf planet', km: 469.7, kind: 'rock', craters: 1, crust: { tone: color('6b6864'), other: color('4c4a48'), grain: 1.2 }, stats: [['Day', '9 h 4 min'], ['Year', '4.6 years'], ['Known for', 'bright salt in Occator crater'], ['Weighs', 'a third of the whole asteroid belt']], spin: 9.07, el: [380814047, 0.079894, 27.191125, 23.342539, 132.15393, 0.214181, 316.857242, 2461398] },
  { name: 'Eris', small: 'Dwarf planet', km: 1163, kind: 'ice', craters: 0.35, crust: { tone: color('e8e6e1'), other: color('cfcac2'), grain: 1.2 }, stats: [['Year', '557 years'], ['Weighs', 'more than Pluto', 'finding it cost Pluto its rank'], ['Ground', '−243 °C']], spin: 378.9, el: [5693970028, 0.439274, 64.103873, 26.970534, 165.926989, 0.001762, 212.05338, 2461398] },
  { name: 'Makemake', small: 'Dwarf planet', km: 715, kind: 'ice', craters: 0.4, crust: { tone: color('c98a62'), other: color('a5633f'), grain: 1.2 }, stats: [['Day', '22 h 50 min'], ['Year', '307 years'], ['Ground', 'methane ice', 'dyed red by sunlight']], spin: 22.83, el: [5748867913, 0.157619, 39.957503, 47.932927, 334.54078, 0.003199, 170.616633, 2461398] },
  { name: 'Haumea', km: 1050, kind: 'rock', craters: 1, lump: 5303, tint: [0.86, 0.86, 0.84], stats: [['Day', '3 h 55 min', 'it spins so fast that it is stretched'], ['Year', '282 years'], ['Shape', 'like an egg, 2,100 km long']], small: 'Dwarf planet', spin: 3.915, form: { balls: [[0, 0, 0, 0.49], [0.17, 0, 0, 0.485], [-0.17, 0, 0, 0.485], [0.33, 0, 0, 0.46], [-0.33, 0, 0, 0.46], [0.48, 0, 0, 0.4], [-0.48, 0, 0, 0.4]], calm: 0.12 }, el: [5202396230, 0.193321, 24.830482, 73.096516, 294.096618, 0.003482, 224.113975, 2461398] },
  { name: 'Sedna', small: 'Dwarf planet', km: 453, kind: 'ice', craters: 0.5, crust: { tone: color('a2402a'), other: color('7c2f20'), grain: 1.2 }, stats: [['Year', 'about 11,000 years'], ['Farthest out', 'near 1,000 AU', 'past every known planet'], ['Color', 'among the reddest known']], spin: 10.27, el: [11392535316, 0.85826, 15.287319, 27.054077, 70.065197, 7.9e-05, 358.581926, 2461398] },
  { name: 'Vesta', km: 262.7, kind: 'rock', craters: 1, lump: 5404, tint: [0.46, 0.43, 0.38], stats: [['Day', '5 h 20 min'], ['Year', '3.6 years'], ['Known for', 'a crater 500 km wide', 'its pieces still fall on Earth']], small: 'Asteroid', spin: 5.342, form: { balls: [[0, 0, 0, 0.92], [0.07, 0, 0.02, 0.9]], pit: [0.1, 0.1, -0.99, 0.8], calm: 0.45 }, el: [321323646, 0.090269, 22.76869, 18.191705, 238.331597, 0.271674, 134.788016, 2461398] },
  { name: 'Bennu', km: 0.246, kind: 'rock', craters: 1, lump: 5505, tint: [0.1, 0.1, 0.105], stats: [['Day', '4 h 18 min'], ['Year', '1.2 years'], ['Visited', 'by OSIRIS-REx', 'which brought 122 g of it home in 2023'], ['Chance of a hit', '1 in 2,700', 'in September 2182']], small: 'Asteroid', spin: 4.297, form: { balls: [[0, 0, 0, 0.74], [0.17, 0, 0, 0.66], [-0.17, 0, 0, 0.66], [0, 0.17, 0, 0.66], [0, -0.17, 0, 0.66], [0.12, 0.12, 0, 0.66], [-0.12, 0.12, 0, 0.66], [0.12, -0.12, 0, 0.66], [-0.12, -0.12, 0, 0.66]], calm: 0.3 }, el: [134133374, 0.203657, 29.469421, 0.419752, 67.991894, 0.824968, 234.981624, 2461398] },
  { name: 'Halley', km: 5.5, kind: 'rock', craters: 1, lump: 5606, tint: [0.075, 0.068, 0.062], stats: [['Year', '75 to 79 years'], ['Seen', 'since 240 BC at the latest'], ['Next visit', 'July 2061'], ['Ground', 'darker than coal']], small: 'Comet', comet: 1, spin: 52.8, form: { balls: [[0.4, 0, 0, 0.5], [0, 0, 0, 0.46], [-0.42, 0.03, 0, 0.42]], calm: 0.95 }, also: ["Halley's Comet", "1P/Halley", "Comet Halley"], pass: [87829426, 0.967279, 159.472871, 131.887216, 188.018141, 0.012968, 359.994048, 2446470], el: [85381895, 0.968043, 159.362978, 131.841814, 187.887432, 0.013058, 194.948176, 2461398] },
  { name: 'Hale-Bopp', km: 30, kind: 'rock', craters: 1, lump: 5707, tint: [0.075, 0.068, 0.062], stats: [['Year', 'about 2,400 years'], ['Seen by eye', 'for 18 months', 'longer than any other comet'], ['Size', '60 km', 'six times Halley’s']], small: 'Comet', comet: 1, spin: 11.35, loud: 3, also: ["Comet Hale-Bopp", "C/1995 O1"], pass: [136757812, 0.995132, 94.402737, 281.692791, 107.661256, 0.000383, 359.999949, 2450540], el: [138896368, 0.994883, 94.42277, 280.991445, 107.767278, 0.000403, 4.379749, 2461398] },
  { name: '67P', km: 2, kind: 'rock', craters: 1, lump: 5808, tint: [0.075, 0.068, 0.062], stats: [['Year', '6.4 years'], ['Visited', 'by Rosetta', 'the first landing on a comet, in 2014'], ['Shape', 'two comets, gently stuck together']], small: 'Comet', comet: 1, spin: 12.4, form: { balls: [[0.42, 0, 0.02, 0.5], [0.34, 0.16, 0, 0.42], [-0.46, 0.02, 0.1, 0.4], [-0.04, 0, 0.03, 0.27]], calm: 0.9 }, also: ["67P/Churyumov\u2013Gerasimenko", "Churyumov-Gerasimenko", "Rosetta's comet"], pass: [185988865, 0.640875, 28.440267, 11.39339, 52.670117, 0.153014, 359.986809, 2457248], el: [181401918, 0.649434, 26.64837, 5.103514, 53.898222, 0.153208, 287.443128, 2461398] },
  { name: 'Encke', km: 2.4, kind: 'rock', craters: 1, lump: 5909, tint: [0.075, 0.068, 0.062], stats: [['Year', '3.3 years', 'the shortest of any bright comet'], ['Sheds', 'the Taurid meteors']], small: 'Comet', comet: 1, spin: 11.1, also: ["Encke's Comet", "2P/Encke", "Comet Encke"], pass: [50650949, 0.847336, 33.98467, 351.129314, 169.124855, 0.298411, 359.932286, 2461446], el: [50651129, 0.847332, 33.984675, 351.129352, 169.124948, 0.298422, 345.309541, 2461398] },
  { name: 'Tsuchinshan-ATLAS', km: 3, kind: 'rock', craters: 1, lump: 6010, tint: [0.075, 0.068, 0.062], stats: [['Seen by eye', 'in October 2024'], ['Year', 'none', 'it may never come back']], small: 'Comet', comet: 1, spin: 9, loud: 1.6, also: ["C/2023 A3", "Comet Tsuchinshan-ATLAS"], pass: [58556032, 1.000021, 159.351395, 43.010513, 332.97956, 0.0, -0.0, 2460580], el: [58518890, 1.000192, 159.299921, 43.226414, 333.182573, 1.1e-05, 0.008711, 2461398] },
  { name: '3I/ATLAS', km: 1.3, kind: 'rock', craters: 1, lump: 6111, tint: [0.075, 0.068, 0.062], stats: [['Found', 'July 2025'], ['Speed', '58 km/s', 'the fastest visitor so far'], ['Age', 'perhaps older than the Sun']], small: 'Comet from another star', comet: 1, spin: 16.2, also: ["C/2025 N1", "Comet 3I/ATLAS", "interstellar comet"], pass: [202921926, 6.13934, 160.204346, 188.87785, 354.111713, 7.268755, -3.506084, 2460978], el: [202270140, 6.123603, 160.167234, 188.459747, 353.641943, 7.270377, 3050.405307, 2461398] },
  { name: 'Borisov', km: 0.4, kind: 'rock', craters: 1, lump: 6212, tint: [0.075, 0.068, 0.062], stats: [['Found', 'August 2019', 'by an amateur with a telescope he built himself'], ['From', 'another star', 'nobody knows which']], small: 'Comet from another star', comet: 1, spin: 10, also: ["2I/Borisov", "Comet Borisov"], pass: [300171607, 3.356479, 60.754433, 321.193241, 188.114992, 1.254392, -0.694486, 2458826], el: [299646953, 3.353098, 60.874816, 320.818194, 188.260556, 1.25496, 3226.044879, 2461398] },
  { name: 'Oumuamua', km: 0.1, kind: 'rock', craters: 1, lump: 6313, tint: [0.3, 0.15, 0.09], stats: [['Found', 'October 2017', 'the first visitor from another star'], ['Shape', 'long or flat', 'it flickered ten times over as it tumbled'], ['Speed', '26 km/s before the Sun pulled on it']], small: 'Visitor from another star', spin: 7.4, also: ["1I/'Oumuamua", "interstellar object"], form: { balls: [[0, 0, 0, 0.17], [0.2, 0, 0, 0.17], [-0.2, 0, 0, 0.17], [0.4, 0, 0, 0.165], [-0.4, 0, 0, 0.165], [0.6, 0, 0, 0.15], [-0.6, 0, 0, 0.15], [0.76, 0, 0, 0.12], [-0.76, 0, 0, 0.12]], calm: 0.15, bare: true }, pass: [38304506, 1.19945, 143.166845, 35.740021, 257.880065, 0.677494, -0.335347, 2458006], el: [39958940, 1.20968, 143.563803, 36.420346, 259.00354, 0.685467, 2326.145003, 2461398] },
];

/** Where something on an orbit is, in km from what it circles. Works for closed orbits and for those that never return. */
export function along([q, e, i, node, w, n, M0, at], jd) {
  const a = q / (1 - e); let M = (M0 + n * (jd - at)) * D, x, y;
  if (e < 1) { M = M - Math.round(M / 6.283185307) * 6.283185307; let E = e > 0.8 ? Math.sign(M) * Math.min(Math.PI, Math.cbrt(6 * Math.abs(M))) || 0 : M; for (let k = 0; k < 40; k++) { const s = Math.sin(E), c = Math.cos(E), f = E - e * s - M, g = 1 - e * c, d = f / (g - 0.5 * f * e * s / g); E -= d; if (Math.abs(d) < 1e-12) break; } x = a * (Math.cos(E) - e); y = a * Math.sqrt(1 - e * e) * Math.sin(E); }
  else { let H = Math.asinh(M / e); for (let k = 0; k < 60; k++) { const d = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1); H -= d; if (Math.abs(d) < 1e-12) break; } x = a * (Math.cosh(H) - e); y = -a * Math.sqrt(e * e - 1) * Math.sinh(H); }
  const O = node * D, o = w * D, I = i * D, cO = Math.cos(O), sO = Math.sin(O), co = Math.cos(o), so = Math.sin(o), ci = Math.cos(I), si = Math.sin(I);
  return [x * (cO * co - sO * so * ci) - y * (cO * so + sO * co * ci), x * (sO * co + cO * so * ci) - y * (sO * so - cO * co * ci), x * so * si + y * co * si];
}
/** The orbit that holds on this day. Planets tug on comets, so each famous pass by the Sun has its own. */
export const orbitOf = (b, jd) => b.pass && Math.abs(jd - b.pass[7]) < 500 ? b.pass : b.el;
/** Its whole way round, ending where it is now. */
export function wayOf(el, jd, n = 160) {
  const [q, e, , , , rate, M0, at] = el, P = e < 1 ? 360 / rate : 0;
  // Steps are even in angle seen from the middle of the orbit, so the sharp turn at the Sun stays round.
  if (e >= 1) return Array.from({ length: n + 1 }, (_, i) => along(el, jd - 2600 * (1 - i / n) ** 2));
  const M = (M0 + rate * (jd - at)) * D; let E = M; for (let k = 0; k < 60; k++) E -= Math.max(-1, Math.min(1, (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))));
  return Array.from({ length: n + 1 }, (_, i) => { const F = E - 6.283185307 * (1 - i / n); return along(el, jd - (M - (F - e * Math.sin(F))) / D / rate); });
}
/** The day of its famous pass by the Sun. */
export const passOf = b => b.pass[7] - ((b.pass[6] + 180) % 360 - 180) / b.pass[5];

/* ---------- the tails of comets ---------- */

/** Carry something from r (km) moving at v (km/s) for t seconds, pulled by m. Any conic: Newton on the universal anomaly. */
function carry(r, v, t, m) {
  const l = Math.hypot(...r), u = (r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) / Math.sqrt(m), al = 2 / l - (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) / m; let x = Math.sqrt(m) * t / l, C = 0.5, S = 1 / 6;
  for (let k = 0; k < 30; k++) {
    const z = al * x * x; if (z > 1e-4) { const s = Math.sqrt(z); C = (1 - Math.cos(s)) / z; S = (s - Math.sin(s)) / (z * s); } else if (z < -1e-4) { const s = Math.sqrt(-z); C = (Math.cosh(s) - 1) / -z; S = (Math.sinh(s) - s) / (-z * s); } else { C = 0.5 - z / 24; S = 1 / 6 - z / 120; }
    const at = u * x * x * C + (1 - al * l) * x ** 3 * S + l * x - Math.sqrt(m) * t, now = u * x * (1 - z * S) + (1 - al * l) * x * x * C + l, d = at / now; x -= d; if (Math.abs(d) < 1e-6 * Math.abs(x) + 1e-9) break;
  }
  const f = 1 - x * x / l * C, g = t - x ** 3 / Math.sqrt(m) * S; return [f * r[0] + g * v[0], f * r[1] + g * v[1], f * r[2] + g * v[2]];
}
/** How lively a comet is at this distance from the Sun (km). */
export const lively = (b, l) => { const r = l / AU; return b.comet && r < 4.2 ? Math.min(3, (b.loud ?? 1) * r ** -2.2) * Math.min(1, (4.2 - r) / 1.6) : 0; };

const GRAINS = 20000, TAIL_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aCol;      // millions of km from the nucleus, and how large
uniform vec3 uFrom, uRight, uUp, uLook; uniform vec2 uTan; uniform float uFocal, uShow; out vec3 col;
void main() { vec3 d = uFrom + aPos.xyz; float z = dot(d, uLook); gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; col = vec3(0.0); if (z <= 0.0) return; vec2 p = vec2(dot(d, uRight), dot(d, uUp)) / z / uTan; if (max(abs(p.x), abs(p.y)) > 1.2) return; gl_Position = vec4(p, 0.0, 1.0);
  float px = aPos.w / length(d) * uFocal, s = clamp(px, 2.5, 110.0); gl_PointSize = s * 2.0; col = aCol.rgb * aCol.a * uShow * min(1.0, px * px / (s * s)) * smoothstep(900.0, 60.0, px); }`, TAIL_FS = `#version 300 es
precision highp float; in vec3 col; out vec4 o; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; o = vec4(col * (1.0 - r) * (1.0 - r), 0.0); }`;
export class Tails {
  constructor(e) { this.e = e; this.sets = new Map(); this.up = compileAll(e.gl, { tail: [TAIL_VS, TAIL_FS] }).then(p => Object.assign(this, p)).catch(err => console.warn('comet tails', err)); }
  /** Every grain is let go at some moment in the last weeks, and then goes its own way: sunlight pushes on it, the more the
   * smaller it is, so it feels a weaker Sun and falls behind (Finson & Probstein 1968). That alone makes the curve of the tail. */
  grow(b, ms) {
    const next = rng(b.lump), jd = julian(ms), el = orbitOf(b, jd), now = along(el, jd), l0 = Math.hypot(...now), out = new Float32Array(GRAINS * 8), away = unit(now), bell = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next()), dir = () => { const z = next() * 2 - 1, a = next() * 6.28318, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
    const long = 34 * Math.sqrt(l0 / AU), steps = Array.from({ length: 121 }, (_, i) => { const t = long * (i / 120) ** 2, p = along(el, jd - t), q = along(el, jd - t + 0.01); return { t, p, v: q.map((x, k) => (x - p[k]) / (0.01 * DAY)) }; }), rays = Array.from({ length: 26 }, () => [bell() * 0.028, bell() * 0.028, 0.3 + next(), next(), Array.from({ length: 40 }, () => next() ** 1.5)]), kinks = Array.from({ length: 12 }, (_, i) => i ? next() * 2 - 1 : 0), side = unit(cross(away, [0.1, 0.2, 1])), over = cross(away, side);
    // Jets switch on and off as the nucleus turns, which leaves faint bands across the dust.
    const spurts = Array.from({ length: 9 }, () => [next() * long * 0.8, 0.25 + next() * 0.9, 0.4 + next()]);
    for (let i = 0; i < GRAINS; i++) {
      // Mixed, so that a slow machine can draw just the first of them.
      const m = i % 50, kind = m < 28 ? 0 : m < 46 ? 1 : 2; let p, size, c, a;
      if (kind === 0) {
        const s = steps[1 + Math.floor(next() ** 0.8 * 119)], beta = 0.02 + 0.78 * next() ** 2.1, d = dir(), sun = unit(s.p), lit = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2] > 0 ? 0.4 : 1, w = (0.12 + 0.5 * Math.sqrt(beta)) * Math.sqrt(AU / Math.hypot(...s.p)) * (0.4 + 0.6 * next()) * lit, t = s.t * DAY;
        const q = carry(s.p, s.v.map((x, k) => x + d[k] * w), t, GM * (1 - beta)); p = q.map((x, k) => (x - now[k]) / 1e6); const far = Math.hypot(...p); size = 0.04 + far * 0.062 * (0.5 + next()); let burst = 0.75; for (const [at, wide, k] of spurts) burst += k * Math.exp(-(((s.t - at) / wide) ** 2)); a = 0.0085 * burst * Math.exp(-s.t / long * 1.9) * (0.4 + next()); c = [1, 0.84 + 0.05 * next(), 0.62 + 0.1 * next()];
      } else if (kind === 1) {
        // Gas robbed of its electrons is caught by the solar wind and blown straight out, in fine rays and knots.
        const ray = rays[Math.floor(next() ** 1.4 * rays.length)], x = 26 * next() ** 1.5 * ray[2], f = x * 0.9, n = Math.floor(f), g = f - n, h = g * g * (3 - 2 * g), knot = 0.3 + 1.1 * (ray[4][n] * (1 - h) + ray[4][n + 1] * h), fs = x * 0.17, ns = Math.floor(fs), gs = fs - ns, hs = gs * gs * (3 - 2 * gs), sway = 0.028 * x * (kinks[ns] * (1 - hs) + kinks[ns + 1] * hs); p = away.map((v, k) => v * x + side[k] * (ray[0] * x + sway + bell() * (0.02 + x * 0.004)) + over[k] * (ray[1] * x + bell() * (0.02 + x * 0.004))); size = 0.045 + x * 0.016; a = 0.026 * knot * Math.exp(-x / 13); c = [0.3, 0.56, 1];
      } else { const r = 0.4 * next() ** 2.4 + 0.0002, d = dir(); p = d.map((v, k) => v * r + away[k] * r * 0.3); size = 0.008 + r * 0.42; a = 0.03; c = next() < 0.55 ? [0.36, 1, 0.7] : [1, 0.9, 0.74]; }
      out.set([...p, size, ...c, a], i * 8);
    }
    return out;
  }
  /** from: the nucleus as the camera sees it, km. */
  draw(b, from, cam, ms, much) {
    if (!this.tail || !(much > 0.004)) return; const e = this.e, gl = e.gl; let s = this.sets.get(b);
    if (!s || Math.abs(s.ms - ms) > 432e5 && performance.now() - s.at > 220) { const data = this.grow(b, ms); if (!s) { s = { vao: gl.createVertexArray(), buf: gl.createBuffer() }; this.sets.set(b, s); gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } } gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); s.ms = ms; s.at = performance.now(); }
    const u = e.use(this.tail, cam); gl.uniform3fv(u.uFrom, from.map(v => v / 1e6)); gl.uniform1f(u.uShow, (window.Pace?.level ?? 0) ? much * 1.8 : much); e.add(); gl.bindVertexArray(s.vao); gl.drawArrays(gl.POINTS, 0, (window.Pace?.level ?? 0) ? GRAINS / 2 : GRAINS); gl.bindVertexArray(e.none); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}

/* ---------- the rocks between the planets ---------- */

/** cam: the lines a shader needs to aim a point (cosmos.js). Each rock finds its own place on its own orbit, on the graphics chip. */
export const ROCK_VS = cam => `#version 300 es
precision highp float;
layout(location=0) in float aA; layout(location=1) in vec4 aOrb; layout(location=2) in vec2 aRest;      // AU; shape, tilt, node, argument; where along, how bright
${cam}
uniform vec3 uHi, uLo; uniform float uDays, uShow, uReach; out vec4 col;
const float T = 6.28318531;
void main() {
  float e = aOrb.x, i = aOrb.y * T * 0.5, O = aOrb.z * T, w = aOrb.w * T, M = fract(aRest.x + uDays * 0.9856076686 / 360.0 / pow(aA, 1.5)) * T, E = M + e * sin(M) * (1.0 + e * cos(M));
  for (int k = 0; k < 5; k++) E -= (E - e * sin(E) - M) / (1.0 - e * cos(E));
  float x = aA * (cos(E) - e), y = aA * sqrt(1.0 - e * e) * sin(E), cO = cos(O), sO = sin(O), cw = cos(w), sw = sin(w), ci = cos(i), si = sin(i);
  vec3 p = vec3(x * (cO * cw - sO * sw * ci) - y * (cO * sw + sO * cw * ci), x * (sO * cw + cO * sw * ci) - y * (sO * sw - cO * cw * ci), (x * sw + y * cw) * si);
  p = vec3(p.x, p.y * 0.917482 - p.z * 0.397777, p.y * 0.397777 + p.z * 0.917482);
  vec3 d = (p - uHi) - uLo; col = vec4(0.0); if (!aim(d)) return; float r = length(d), big = exp2((13.2 - (aRest.y * 15.9375 - 2.0)) * 0.42), f = big * uShow / (0.4 + 0.6 * r / uReach);
  float s = clamp(1.15 + 0.5 * log(1.0 + f), 1.1, 3.6); gl_PointSize = s * 2.0 * uDpr;
  vec3 tone = aA < 2.55 ? vec3(1.0, 0.86, 0.7) : aA < 4.6 ? vec3(0.8, 0.82, 0.86) : aA < 6.0 ? vec3(0.95, 0.72, 0.56) : vec3(1.0, 0.7, 0.55);
  col = vec4(tone * uShow * clamp(0.07 + 0.085 * log(1.0 + 3.0 * f), 0.0, 0.8) * min(1.0, 0.35 + 0.4 * uFocal * 0.0012 / uReach * 3.0 + 0.25 * step(4.6, aA)), 1.0); streak(d, s);
}`;
