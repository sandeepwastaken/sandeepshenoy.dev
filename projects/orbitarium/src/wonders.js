// The strange things of the sky: exploded stars, jets of stars being born, light echoes, wrecked galaxies, bubbles, voids.
// Each is placed and sized from what was measured, and built from how it came about.
import { rng, cross, unit } from './engine.js?v=8dbc65ad37';
import { Lights, cage, clumps, mix, GAS, onSphere, normal, colorOf } from './cloud.js?v=7f94d7301a';

const DEG = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const dir = (ra, dec) => [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)];
const POLE = dir(192.85948, 27.12825), HUB = dir(266.4051, -28.936175), SIDE = cross(POLE, HUB), R0 = 8178;   // which way our galaxy lies
const galactic = (l, b) => { const c = Math.cos(b * DEG); return [0, 1, 2].map(i => HUB[i] * c * Math.cos(l * DEG) + SIDE[i] * c * Math.sin(l * DEG) + POLE[i] * Math.sin(b * DEG)); };
const AT_HUB = HUB.map(v => v * R0);

/* ---------- what there is ---------- */
// Name, right ascension, declination, parsecs, radius in parsecs, kind, how it is built, other names, what is told of it, more facts, how it was made.
// Sizes of remnants: Green's catalogue. The rest is credited in the notes.
const RADIO = 'It shines in radio waves; the color is chosen so that you can see it.', XRAY = 'It shines in X-rays; the color is chosen so that you can see it.';
const LIST = [
  ['Cassiopeia A', 350.866, 58.8117, 3400, 2.5, 'Supernova remnant', 'cas', ['Cas A', '3C 461'], 'A star tore itself apart here about 350 years ago. The bright knots are its insides, still flying outward at thousands of kilometers a second.', [['Exploded', 'about 1670', 'as seen from Earth, though hardly anyone noticed']], 'Placed and sized as measured. The blue rim shines in X-rays, the knots in visible light; where each knot sits is simulated.'],
  ['Tycho’s Supernova', 6.325, 64.15, 2800, 3.3, 'Supernova remnant', 'tycho', ['SN 1572', '3C 10', 'Tycho'], 'In 1572 Tycho Brahe saw a new star brighter than Venus, and the heavens stopped being changeless. A white dwarf had blown up. This is the debris.', [['Seen to explode', 'November 1572', 'visible by day for two weeks']], XRAY + ' Its distance is uncertain by a third. The tufts are simulated.'],
  ['SN 1006', 225.7083, -41.933, 2200, 9.6, 'Supernova remnant', 'arcs', ['Supernova of 1006'], 'The brightest star ever recorded: in the spring of 1006 people read by its light at night. Its shock wave shines along two opposite edges, where it runs along the magnetic field.', [['Seen to explode', '1 May 1006', 'recorded in China, Egypt, Iraq and Switzerland']], XRAY],
  ['Vela Remnant', 128.5, -45.833, 287, 10.7, 'Supernova remnant', 'vela', ['Vela Supernova Remnant', 'Vela XYZ'], 'What is left of a star that exploded about 11,000 years ago, when it would have outshone everything but the Moon. The Vela Pulsar, its crushed core, still spins inside.', [['Age', '≈ 11,000 years']], 'Placed and sized as measured. The threads are simulated.'],
  ['Spaghetti Nebula', 84.75, 27.833, 1300, 34, 'Supernova remnant', 'threads', ['Simeis 147', 'S147', 'Sharpless 2-240'], 'A tangle of glowing threads three degrees wide in our sky, six times the Moon. The blast has slowed and cooled so much that only its folds still shine.', [['Age', '≈ 40,000 years', 'or more']], 'Its distance has been put anywhere from 800 to 2,000 parsecs. The threads are simulated.'],
  ['SN 1987A', 83.8667, -69.2697, 51400, 0.62, 'Young supernova remnant', 'rings', ['Supernova 1987A'], 'The nearest explosion of a star since the telescope was invented. Three rings of gas, thrown off 20,000 years before, lit up when it went. The blast has since hit the inner one and set its knots alight.', [['Seen to explode', '23 February 1987'], ['Inner ring', '1.4 light-years across']], 'The rings are placed as Hubble measured them. The knots along them are simulated.'],
  ['Homunculus Nebula', 161.265, -59.6844, 2300, 0.115, 'Erupted shell of a dying star', 'lobes', ['Eta Carinae Nebula', 'Homunculus'], 'In the 1840s Eta Carinae threw off more than ten times the weight of the Sun, became the second brightest star of the night, and somehow survived. The dust still races away at 650 km/s.', [['Erupted', 'about 1843']], 'Its shape follows measurements of its two lobes and skirt. The cells of dust are simulated.'],
  ['V838 Monocerotis', 106.0202, -3.8472, 6100, 1.35, 'Light echo', 'echo', ['V838 Mon', 'Light echo'], 'In 2002 a star flared up 600,000 times brighter than the Sun, probably as two stars merged. The dust did not move: the flash spread outward through it, lighting one shell after another.', [['Flared', 'early 2002'], ['Drawn as it looked', 'around 2004']], 'The size of the echo is measured; the swirls of dust are simulated.'],
  ['Zeta Ophiuchi’s Bow Shock', 249.2897, -10.5671, 135, 0.95, 'Bow shock of a runaway star', 'bow', ['Zeta Ophiuchi bow shock', 'Runaway star'], 'This star is a castaway. Its companion exploded and let it go, and now it plows through the gas between the stars and pushes a wave ahead of itself, like a ship.', [['Speeds along at', '≈ 30 km/s', 'against the gas around it'], ['Wave ahead', '≈ 0.4 light-years', 'from the star']], 'The wave has the shape that the push of a stellar wind against moving gas must have. It glows in infrared; the color is chosen.', 81377],
  ['HL Tauri', 67.9102, 18.2327, 147.3, 0.00062, 'Planets being born', 'disc', ['HL Tau', 'Protoplanetary disk'], 'A star less than a million years old, still wrapped in the disc it formed from. The dark lanes are most likely swept clean by young planets.', [['Disc', '≈ 240 au across', 'four times as wide as Neptune’s orbit'], ['Dark lanes', '8 found', 'the innermost 14 au out']], 'The lanes sit where ALMA measured them. The disc glows in millimeter waves; the color is chosen.'],
  ['HH 212', 85.961, -1.0532, 400, 1.02, 'Jets of a newborn star', 'jets', ['Herbig-Haro 212', 'Protostar jet'], 'A star so young that it is still hidden in its cocoon. As it feeds it throws gas from both poles in bursts, and each burst shows up twice, once on either side.', [['From tip to tip', '≈ 6.5 light-years'], ['Gas flies at', '≈ 170 km/s']], 'Its length is measured. It shines in infrared, from hydrogen struck by the shock; the color is chosen. The spacing of the knots is simulated.'],
  ['Fermi Bubbles', 0, 0, 0, 14500, 'Bubbles blown by our own galaxy', 'bubbles', ['eROSITA Bubbles'], 'Two bubbles stand on the center of the Milky Way, one above and one below, each as tall as the Sun is far from it. Our black hole, or a burst of newborn stars, blew them a few million years ago.', [['Gamma-ray bubbles', '33,000 light-years tall', 'found in 2010'], ['X-ray bubbles', '46,000 light-years tall', 'around them, found in 2020']], 'Their height and outline are measured. They shine in gamma rays and X-rays; the colors are chosen.'],
  ['Sagittarius Stream', 0, 0, 0, 46000, 'River of stars from a torn galaxy', 'sagittarius', ['Sagittarius Tidal Stream', 'Sgr stream'], 'The Milky Way is eating a small galaxy. Its stars trail along its path in a ribbon that runs over the poles and wraps all the way around us, twice.', [['Swings between', '13 and 41 kpc', 'from the center of the Milky Way']], 'Its plane, the galaxy it comes from and how near and far it swings are measured. The path between is calculated from the pull of the Milky Way.'],
  ['GD-1 Stream', 0, 0, 0, 22000, 'River of stars from a torn cluster', 'gd1', ['GD-1'], 'All that is left of a ball of stars, drawn out into a thread too thin to see without a computer. Gaps in it may be where something dark and heavy flew through.', [['Length', '63° of our sky'], ['Width', '≈ 230 light-years'], ['Swings between', '14 and 27 kpc']], 'Its line across the sky is measured, its distance less well. The single stars are simulated.'],
  ['Palomar 5 Tails', 0, 0, 0, 24000, 'Star cluster being pulled apart', 'pal5', ['Pal 5 stream', 'Palomar 5 stream'], 'A star cluster caught in the act of dissolving. The Milky Way pulls stars out of it on two sides, and they drift ahead and behind on the same road.', [['Distance', '≈ 75,000 light-years'], ['Tails', '13,000 and 31,000 light-years long']], 'The line of the tails is measured roughly; the single stars are simulated.'],
  ['Hanny’s Voorwerp', 145.2658, 34.7262, 199.3e6, 26000, 'Ghost of a quasar', 'voorwerp', ['Hanny', 'IC 2497'], 'A schoolteacher sorting galaxy pictures asked what the green thing was. It is gas the size of a galaxy, still glowing from the beam of a quasar next door that has gone out since.', [['Found by', 'Hanny van Arkel', 'in 2007, in the Galaxy Zoo']], 'Green is its real color, from oxygen. Its size and its hole are measured; its filaments, and the galaxy IC 2497 beside it, are simulated.'],
  ['Perseus Cluster Bubbles', 49.9507, 41.5117, 75e6, 110000, 'Sound waves in a galaxy cluster', 'ripples', ['Perseus sound waves', 'Lowest note'], 'A black hole blows bubbles into the hot gas of this cluster, and each one sends out a ripple. That makes it the lowest note known: a B flat, 57 octaves below middle C.', [['One beat lasts', '≈ 10 million years'], ['Inner bubbles', '≈ 50,000 light-years out']], XRAY + ' The bubbles and ripples are spaced as measured and drawn stronger than they are.'],
  ['Bullet Cluster', 104.6579, -55.95, 1.16e9, 950000, 'Two clusters after a crash', 'bullet', ['1E 0657-56', 'Dark matter'], 'Two clusters of galaxies ran through each other. Their gas (pink) crashed and stayed behind. What weighs most (blue) flew on as if nothing had happened. It is some of the best evidence that dark matter exists.', [['Fell together at', 'thousands of km/s']], 'The blue is where gravity bends light the most, and nobody would see it glow. The pink gas shines in X-rays. Where the parts lie is measured; the galaxies are simulated.'],
  ['ORC 1', 315.7429, -62.0044, 2.05e9, 260000, 'Odd radio circle', 'orc', ['Odd Radio Circle', 'ORC J2103-6200'], 'A ring of radio light, found in 2019, that nothing in the textbooks explained. It seems to be a ball ten times wider than a big galaxy, perhaps a shock from a burst of newborn stars or from two black holes merging.', [['Across', '≈ 1.7 million light-years']], RADIO],
  ['Porphyrion', 232.3841, 60.2596, 3.02e9, 3.4e6, 'The longest jets known', 'porphyrion', ['Longest jets', 'Giant radio galaxy'], 'A black hole has been throwing out these jets for about a billion years. They reach so far that a hundred and forty Milky Ways would fit along them, right across the voids of the cosmic web.', [['From tip to tip', '≈ 23 million light-years']], RADIO + ' Its direction, length and hot spots are measured.'],
  ['LAB-1', 334.3582, 0.2108, 6.48e9, 52000, 'Lyman-alpha blob', 'blob', ['Lyman-alpha blob 1', 'SSA22 blob'], 'A cloud of glowing hydrogen bigger than the Milky Way, seen when the universe was two billion years old. In its heart a few galaxies are being born, and their light bounces its way out through the gas.', [['Redshift', 'z = 3.09']], 'It shone in ultraviolet, which has stretched to green on its way here. Its size is measured; its threads are simulated.'],
  ['Pillars of Creation', 274.7167, -13.8483, 1740, 0.95, 'Pillars of gas in the Eagle Nebula', 'pillars', ['Creation pillars', 'M16 pillars', 'Eagle pillars', 'Elephant trunks'], 'Hot young stars above these towers are boiling the cloud away. The densest knots resist, and shelter a column of gas behind them. Inside the tips, new stars are being born.', [['Tallest pillar', '≈ 4 light-years'], ['Being worn away by', 'the star cluster NGC 6611']], 'The size and place are measured. The pillars are simulated: light eats into a clumpy cloud, and these are left. They are not the exact shapes in the famous photograph.'],
  ['Runaway Black Hole RBH-1', 40.4393, -8.3487, 3.23e9, 36000, 'Black hole thrown out of its galaxy', 'wake', ['RBH-1', 'Runaway black hole', 'Black hole wake', 'Star birth in a wake', 'van Dokkum streak'], 'A black hole of at least ten million Suns was flung out of its galaxy and is tearing through the thin gas outside. The gas it shocks cools behind it, and stars are born there: a line of them longer than the Milky Way is wide.', [['Speeds along at', '≈ 950 km/s', 'Webb measured the shock at its tip'], ['Length', '200,000 light-years', 'from its galaxy to the tip'], ['Weighs', 'at least 10 million Suns']], 'The length, the speed and the shape of the shock are measured (van Dokkum 2023 and 2025). Each knot of young stars is simulated. A few astronomers think it is a thin galaxy seen from the side instead.'],
  ['Henize 2-10’s Star Maker', 129.0625, -26.4096, 10.5e6, 155, 'Black hole that makes stars', 'spout', ['Henize 2-10', 'He 2-10', 'Black hole giving birth to stars'], 'Black holes are blamed for ending star birth. This one starts it: gas streams from it at a million miles an hour like a hose on a pile of dirt, and where it lands on a dense cloud, stars light up.', [['Length', '≈ 500 light-years', 'the stream of gas'], ['Landing place', '≈ 230 light-years', 'from the black hole']], 'The stream, its swaying and the nursery it feeds are where Hubble found them (Schutte and Reines 2022). The gas between is simulated.'],
  ['Minkowski’s Object', 21.4458, -1.3722, 78e6, 7500, 'Galaxy lit by a jet', 'struck', ['Minkowski Object', 'Arp 133', 'NGC 541 jet', 'Jet making stars'], 'The jet of a black hole in the galaxy next door ran into cold gas here, and instead of blowing it away squeezed it into stars. Almost all of them are younger than 10 million years.', [['Stars in it', '19 million Suns', 'about 7.5 million years old'], ['Makes', 'half a Sun a year'], ['The jet comes from', 'NGC 541', 'about 60,000 light-years off']], 'Its place, weight and age are measured (Croft 2006). Its size and the way the jet breaks up are drawn from pictures.'],
  ['Infinity Galaxy', 150.0591, 2.2199, 3.7e9, 16000, 'Two galaxies, and a black hole between them', 'infinity', ['Infinity', 'Direct collapse black hole'], 'Two disc galaxies went right through each other, face on, and each came out as a ring. Between them, where there is no galaxy at all, sits a feeding black hole. It may have fallen straight together out of the gas of the crash.', [['Between the centers', '33,000 light-years'], ['Each center weighs', '100 billion Suns']], 'Found by Webb in 2025 (van Dokkum). The spacing of the centers is measured; the size of the rings is read off the picture.'],
  ['Mira’s Tail', 34.8366, -2.9776, 92, 4.3, 'Star with a tail', 'tail', ['Mira tail', 'Omicron Ceti tail', 'Wonderful star'], 'Mira is an old, swollen star losing its skin as it rushes through space. What it sheds is left behind in a tail like a comet’s, thirteen light-years long. What lies at the far end left the star 30,000 years ago.', [['Length', '13 light-years'], ['Speeds along at', '130 km/s'], ['Seen by', 'GALEX, 2007', 'in ultraviolet light']], 'The length and speed are measured. It shines only in ultraviolet; the color is chosen and the eddies are simulated.', 10826],
  ['WR 140’s Dust Rings', 305.1166, 43.8545, 1518, 0.345, 'Dust shells of two stars', 'shells', ['WR 140', 'Wolf-Rayet 140', 'Dust rings', 'Tree rings'], 'Two enormous stars swing close past each other every 7.9 years. Each time their winds crash together and a shell of soot is thrown out, always in the same broken shape. Webb counted at least 17 of them, one inside the next, like the rings of a tree.', [['New shell every', '7.9 years'], ['Shells', 'at least 17'], ['The oldest is', '≈ 70,000 AU out']], 'The spacing and number of the shells are measured (Lau 2022). Their broken outline is simplified. They glow in infrared; the color is chosen.'],
  ['Hoag’s Object', 229.31, 21.5855, 182.2e6, 21000, 'Ring galaxy', 'hoag', ['Hoag', 'Ring galaxy', 'PGC 54559'], 'A ball of old yellow stars, a gap with almost nothing in it, and then a perfect ring of young blue ones. No one has worked out for sure how it came to be. Hardly one galaxy in a thousand looks like this.', [['Ring', '81,000 to 130,000 light-years across'], ['Heart', '17,000 light-years across']], 'The sizes of the heart, the gap and the ring are measured. The stars and knots in it are simulated.'],
  ['Teacup Galaxy', 217.6245, 13.6533, 357e6, 12500, 'Quasar blowing a handle of gas', 'teacup', ['Teacup', 'Teacup quasar', 'Storm in a teacup'], 'A dying quasar has blown a loop of glowing gas out of one side of its galaxy, like the handle of a cup. Bigger bubbles, seen only in radio waves, stand on both sides.', [['Handle reaches', '16,000 light-years', 'from the middle'], ['Radio bubbles', '33,000 to 39,000 light-years', 'from the middle']], 'The reach of the loop and the bubbles is measured. The bubbles shine in radio waves; their color is chosen.'],
  ['Local Void', 279.5, 18, 23e6, 23e6, 'Cosmic void', 'void', [], 'The emptiness next door. It begins at the edge of our own group of galaxies, and as its rim falls outward we are pushed along with it.', [], ''],
  ['Boötes Void', 222.5, 46, 215e6, 62e6, 'Cosmic void', 'void', ['Bootes Void', 'Great Nothing'], 'There ought to be thousands of galaxies here. About sixty are known. If the Milky Way stood in the middle, nobody would have known of other galaxies until the 1960s.', [], ''],
  ['Sculptor Void', 357, -24.65, 85e6, 25e6, 'Cosmic void', 'void', [], 'One of the great empty rooms close to us, with a wall of galaxies along its side.', [], ''],
  ['Giant Void', 195.25, 38.7, 460e6, 175e6, 'Cosmic void', 'void', ['Canes Venatici Supervoid'], 'Over a billion light-years wide. A few clusters of galaxies are scattered inside, thinly.', [], ''],
  ['Eridanus Supervoid', 48.77, -19.58, 920e6, 276e6, 'Cosmic void', 'void', ['CMB Cold Spot', 'Cold Spot'], 'In this direction the oldest light in the universe is a little too cold. A huge underdense region lies in front of it, though it explains only a small part of the chill.', [], ''],
];
export const VOIDS = LIST.filter(r => r[6] === 'void').map(r => ({ n: r[0], p: dir(r[1], r[2]).map(v => v * r[3]), r: r[4] }));
/** Position angles on the sky, where measured: which way the long axis points. */
const LEAN = { wake: [40, 78], spout: [80, 74], struck: [55, 72], infinity: [20, 16], tail: [100, 82], shells: [60, 40], hoag: [10, 19], teacup: [70, 76], porphyrion: [84, 27], jets: [86, 23], lobes: [48, 132], rings: [43, 0], disc: [47, 48], pillars: [86, 12], arcs: [80, 45], bow: [80, 30], ripples: [70, 150], bullet: [90, 97] };

export function wonders(cat) {
  return LIST.map(([id, ra, dec, pc, r, kind, what, also, lead, more, made, hip]) => {
    let v = dir(ra, dec); if (!pc) { v = HUB; pc = R0; ra = 266.4051; dec = -28.936; }
    const star = hip && cat.stars.find(s => s.hip === hip); if (star?.dist > 0) { v = [...(star.v ?? cat.starPos.subarray(star.i * 3, star.i * 3 + 3))]; pc = star.dist; }
    return { kind: 'dso', id, name: '', type: 'won', typeName: kind, what, ra, dec, mag: null, dim: '', alt: '', also, extra: true, v, wonder: { lead, more, made }, quiet: /^(bubbles|sagittarius|gd1|pal5|void)$/.test(what), deep: { pc, r, what } };
  });
}
export const leanOf = what => LEAN[what] ?? null;
export const poleOfAll = what => what === 'bubbles' ? POLE : null;
export const ownFrame = what => /^(sagittarius|gd1|pal5)$/.test(what);

/* ---------- how each is built ---------- */
const ball = (p, r) => [p[0] * r, p[1] * r, p[2] * r];
/** A blast wave: a thin skin of lights, brightest where one looks along it. */
function skin(L, next, { n, r = 1, thick = 0.02, tint, bright, size = 0.03, where = () => 1, dents = 0.05, shape = ball }) {
  const seeds = Array.from({ length: 26 }, () => [onSphere(next), normal(next)]);
  for (let i = 0; i < n; i++) { const p = onSphere(next), w = where(p); if (w <= 0) continue; let d = 0, s = 0; for (const [q, h] of seeds) { const k = Math.exp((dot(p, q) - 1) * 9); d += h * k; s += k; } L.add(...shape(p, r * (1 + dents * d / s - thick * next() ** 2)), tint, bright * w * (0.3 + 1.4 * next()), size * (0.6 + next())); }
}
/** Some stretches of a shell shine more than others. */
function patchy(next) { const s = Array.from({ length: 34 }, () => [onSphere(next), 0.15 + 1.9 * next() ** 1.6]); return p => { let a = 0, w = 0; for (const [q, h] of s) { const e = Math.exp((dot(p, q) - 1) * 16); a += e * h; w += e; } return a / w; }; }
/** Tufts that ran ahead of the rest, each dragging a tail inward. */
function tufts(L, next, { n, near, far, tint, bright, size, cone = 0.05 }) {
  for (let i = 0; i < n; i++) { const p = onSphere(next), top = near + (far - near) * next() ** 0.7, c = tint(next, top), b = bright * (0.3 + 1.7 * next() ** 2), m = 22; for (let k = 0; k < m; k++) { const t = next(), r = top * (1 - 0.3 * t ** 1.4), w = cone * (0.25 + t); L.add(p[0] * r + normal(next) * w, p[1] * r + normal(next) * w, p[2] * r + normal(next) * w, c, b * (1.1 - t), size * (0.5 + next())); } }
}
/** An old blast, broken into sheets: what looks like threads are its folds seen from the side. */
function weave(L, next, cells, teal) {
  const seeds = Array.from({ length: cells }, () => [onSphere(next), 0.7 + 0.32 * next(), next() ** 2]), wind = Array.from({ length: 9 }, () => [onSphere(next), onSphere(next)]);
  for (let k = 0; k < cells * 5; k++) {
    let p = onSphere(next); const lit = seeds.reduce((m, q) => dot(q[0], p) > dot(m[0], p) ? q : m)[2]; if (next() > 0.18 + lit * 1.3) continue;
    // Neighbors were bent by the same gusts, so threads run side by side in strands.
    const flow = q => { let v = [0, 0, 0]; for (const [at, w] of wind) v = add(v, w, Math.exp((dot(at, q) - 1) * 2.6)); return unit(add(v, q, -dot(v, q))); }, c = next() < 0.45 * teal ? GAS.oxygen : next() < 0.6 ? [1, 0.25, 0.23] : [1, 0.42, 0.24], strand = 2 + Math.floor(7 * next()), len = 40 + Math.floor(170 * next() ** 1.5), step = 0.0045, lay = 0.03 + 0.05 * next();
    for (let j = 0; j < strand; j++) {
      let q = unit(add(p, onSphere(next), lay * next())), bend = 0; const b = 0.3 + 1.3 * next() ** 2, dip = 0.05 * normal(next), cut = Math.floor(len * (0.4 + 0.6 * next())), tone = next() < 0.18 ? GAS.oxygen : c, start = Math.floor(next() * len * 0.3);
      for (let i = 0; i < cut; i++) {
        const t = flow(q); bend = bend * 0.985 + normal(next) * 0.012; q = unit(add(add(q, t, step * Math.cos(bend)), cross(q, t), step * Math.sin(bend))); if (i < start) continue;
        let a = 0, w = 0; for (const s of seeds) { const e = Math.exp((dot(s[0], q) - 1) * 22); a += s[1] * e; w += e; } const r = Math.min(1.04, a / w) - Math.abs(dip) * (i / cut), fade = Math.min(1, (i - start) / 12, (cut - i) / 25);
        L.add(q[0] * r + normal(next) * 0.0012, q[1] * r + normal(next) * 0.0012, q[2] * r + normal(next) * 0.0012, tone, 0.04 * b * (0.35 + lit) * fade * (0.6 + 0.8 * next()), 0.0036 + 0.004 * next());
      }
    }
  }
  // The finer net of folds between the strands, patchy like the rest.
  const lit = patchy(next), tone = seeds.map(() => next() < 0.4 * teal ? GAS.oxygen : next() < 0.6 ? [1, 0.25, 0.23] : [1, 0.42, 0.24]), net = new Lights();
  cage(net, next, { cells: 85, count: 34000, bright: 1, size: 0.0045, fray: 0.035, shape: (p, r) => ball(p, 0.42 + r * 0.55), tint: (r, n, k, id) => tone[Math.floor(id * tone.length) % tone.length] });
  for (let i = 0; i < net.n; i++) { const p = [net.p[i * 3], net.p[i * 3 + 1], net.p[i * 3 + 2]], b = lit(unit(p)); if (b > 0.35) L.add(...p, [net.c[i * 4], net.c[i * 4 + 1], net.c[i * 4 + 2]], net.c[i * 4 + 3] * 0.02 * (b - 0.3), net.s[i]); }
  for (const p of clumps(next, [9, 7, 6, 5, 3], 0.45)) { const r = Math.hypot(...p); if (r < 0.95) L.add(...p, next() < 0.5 ? [0.8, 0.2, 0.2] : [0.25, 0.55, 0.75], 0.0006, 0.05 + 0.08 * next()); }
}
/** A handful of stars about a place. */
function stars(L, next, x, y, z, wide, n, bright) { for (let i = 0; i < n; i++) { const d = onSphere(next), r = wide * next() ** 0.8, hot = next(); L.add(x + d[0] * r, y + d[1] * r, z + d[2] * r, colorOf(hot < 0.5 ? 9000 + 16000 * next() : 3600 + 3000 * next()), bright * (0.15 + 2 * next() ** 6)); } }
/** Combed threads on any surface: each starts somewhere, runs its own way, thins out, and carries a few lights with it. `at(a, b)` says where (a, b) lies. */
function comb(L, next, { n, from, step, points = 44, wander = 0.002, w = 0.004, at, tint, bright, size, stars: k = 0, hot = [9000, 24000] }) {
  for (let i = 0; i < n; i++) {
    let [a, b, much = 1] = from(), da = 0, db = 0; if (much <= 0) continue; const [sa, sb] = step(a, b), c = tint(a, b), long = Math.floor(points * (0.35 + next())), q = bright * much * (0.25 + 1.6 * next() ** 2);
    for (let m = 0; m < long; m++) { da = da * 0.94 + normal(next) * wander; db = db * 0.94 + normal(next) * wander; a += sa + da; b += sb + db; const p = at(a, b), e = Math.min(1, (m + 1) / 9, (long - m) / 14); L.add(p[0] + normal(next) * w, p[1] + normal(next) * w, p[2] + normal(next) * w, c, q * e, size * (0.6 + next())); if (k && next() < k) L.add(p[0] + normal(next) * w, p[1] + normal(next) * w, p[2] + normal(next) * w, colorOf(hot[0] + (hot[1] - hot[0]) * next()), much * (0.02 + 0.5 * next() ** 7)); }
  }
}
/** A knot of newborn stars, with the gas they light. */
function nursery(L, next, c, r, n, bright, heat = 1) { for (let i = 0; i < n; i++) { const d = onSphere(next); L.add(...add(c, d, r * next() ** 0.8), colorOf(8000 + 18000 * heat * next()), bright * (0.08 + 1.8 * next() ** 7)); } for (let i = 0; i < 5; i++) L.add(...add(c, onSphere(next), r * 0.7 * next()), next() < 0.55 ? [1, 0.34, 0.4] : [0.45, 0.62, 1], 0.012 * bright, r * (0.6 + next())); }
const BUILD = {
  cas(L, next) {
    const shape = (p, r) => [p[0] * r * 0.66, p[1] * r * 0.62, p[2] * r * 0.6];
    cage(L, next, { cells: 95, count: 17000, bright: 0.05, size: 0.011, fray: 0.24, shape, tint: (r, n, k, id) => id > 0.62 ? [0.3, 0.85, 0.75] : id > 0.25 ? [1, 0.36, 0.2] : [1, 0.6, 0.25] });
    tufts(L, next, { n: 260, near: 0.6, far: 0.86, bright: 0.03, size: 0.012, cone: 0.012, tint: n => n() < 0.5 ? [1, 0.42, 0.22] : [0.4, 0.85, 0.8] });
    skin(L, next, { n: 16000, r: 0.95, tint: [0.32, 0.5, 1], bright: 0.0055, size: 0.015, dents: 0.04, thick: 0.03 });
    for (const p of clumps(next, [6, 6, 5, 5], 0.24)) if (Math.hypot(...p) < 0.55) L.add(...p, [0.6, 0.35, 0.8], 0.0026, 0.05 + 0.06 * next());
    for (let i = 0; i < 1500; i++) { const t = next() ** 0.7, s = next() < 0.75 ? 1 : -1; L.add(s * (0.55 + 0.6 * t), normal(next) * 0.05 * (0.6 + t) + 0.05, normal(next) * 0.05 * (0.6 + t), [1, 0.5, 0.26], 0.02 * (1.1 - t), 0.014); }   // the jet that broke out on one side
    L.add(0.02, 0.01, 0, [0.7, 0.85, 1], 0.25);
  },
  tycho(L, next) {
    tufts(L, next, { n: 950, near: 0.7, far: 0.95, bright: 0.012, size: 0.028, cone: 0.035, tint: (n, r) => mix([1, 0.42, 0.2], [0.75, 0.85, 0.35], Math.max(0, Math.min(1, (r - 0.72) * 5 * n() + 0.1))) });
    for (const p of clumps(next, [8, 6, 5, 5], 0.42)) if (Math.hypot(...p) < 0.8) L.add(...p, [0.8, 0.28, 0.16], 0.003, 0.05 + 0.07 * next());
    skin(L, next, { n: 20000, tint: [0.36, 0.5, 1], bright: 0.0065, size: 0.014, dents: 0.04, thick: 0.012 });
  },
  arcs(L, next) {
    skin(L, next, { n: 38000, tint: [0.42, 0.62, 1], bright: 0.06, size: 0.01, dents: 0.03, thick: 0.03, where: p => 0.012 + Math.max(0, (Math.abs(p[2]) - 0.5) * 2) ** 1.6 });
    tufts(L, next, { n: 300, near: 0.4, far: 0.85, bright: 0.0015, size: 0.05, cone: 0.06, tint: () => [1, 0.36, 0.3] });
    skin(L, next, { n: 5000, r: 0.985, tint: [1, 0.3, 0.26], bright: 0.006, size: 0.012, dents: 0.035, where: p => p[0] > 0.55 ? 1 : 0 });   // one thin line of hydrogen
  },
  vela(L, next) { weave(L, next, 46, 0.9); L.add(0.06, -0.03, 0.02, [0.6, 0.76, 1], 0.6); for (let i = 0; i < 900; i++) { const p = onSphere(next), r = 0.1 * next(); L.add(0.06 + p[0] * r, -0.03 + p[1] * r, 0.02 + p[2] * r * 0.5, [0.4, 0.55, 1], 0.003, 0.02); } },
  loop(L, next) { weave(L, next, 24, 1.3); },
  threads(L, next) { weave(L, next, 60, 0.35); },
  rings(L, next) {
    const loop = (r, z, n, b, c, w, lop) => { for (let i = 0; i < n; i++) { const a = next() * 6.28318; L.add(r * Math.cos(a) + lop + normal(next) * w, r * Math.sin(a) + normal(next) * w, z + normal(next) * w * 0.7, c, b * (0.4 + 1.2 * next()), 0.012 * (0.6 + next())); } };
    loop(0.345, 0, 5000, 0.013, [1, 0.5, 0.3], 0.012, 0); loop(0.71, 0.63, 4200, 0.0075, [1, 0.36, 0.3], 0.007, 0.03); loop(0.71, -0.63, 4200, 0.0075, [1, 0.36, 0.3], 0.007, -0.04);
    let a = 0; while (a < 6.28) { a += 0.1 + 0.24 * next(); const b = 0.3 + next(), r = 0.335 + 0.012 * next(); for (let k = 0; k < 40; k++) L.add(r * Math.cos(a) + normal(next) * 0.009, r * Math.sin(a) + normal(next) * 0.009, normal(next) * 0.008, [1, 0.78, 0.6], 0.05 * b, 0.012); }   // where the blast has struck
    for (const p of clumps(next, [5, 5, 5, 4], 0.3)) L.add(p[0] * 0.13, p[1] * 0.13, p[2] * 0.3, next() < 0.5 ? [1, 0.36, 0.26] : [0.45, 0.6, 1], 0.03, 0.012 + 0.014 * next());
    for (let i = 0; i < 3500; i++) { const z = (next() * 2 - 1) * 0.63, k = 0.345 + (0.71 - 0.345) * (Math.abs(z) / 0.63) ** 0.8, b = next() * 6.28318; L.add(k * Math.cos(b), k * Math.sin(b), z, [0.9, 0.3, 0.35], 0.0011, 0.035); }
  },
  lobes(L, next, dark) {
    // Two hollow lobes blown out along the axis, their skins boiled into cells like the top of a storm cloud.
    const bulge = patchy(next), skinAt = (h, a) => { const w = (h < 0.64 ? 0.05 + 0.33 * Math.pow(h / 0.64, 0.75) : 0.38 * Math.sqrt(Math.max(0, 1 - ((h - 0.64) / 0.38) ** 2))) * (0.86 + 0.16 * bulge(unit([Math.cos(a), Math.sin(a), h * 3 - 1.5]))); return [w * Math.cos(a), w * Math.sin(a), h]; };
    // The skin itself: continuous dust, thick in some parts and torn thin in others, with creases between the billows.
    const thick = patchy(next), fold = patchy(next);
    for (const up of [1, -1]) for (let i = 0; i < 21000; i++) {
      const h = 0.05 + 0.96 * next() ** 0.75, a = next() * 6.28318, m = skinAt(h, a), at = unit([m[0], m[1], (h - 0.55) * 0.9]), f = Math.abs(fold([at[0] * 1.7 + up, at[1] * 1.7, at[2] * 1.7])), crease = Math.min(1, f * 3.2), puff = 1 + 0.07 * crease + 0.018 * normal(next), t = Math.max(0.12, 0.6 + 1.15 * thick([at[0], at[1], at[2] + up * 2])) * (0.08 + 0.92 * crease ** 1.5);
      L.add(m[0] * puff, m[1] * puff, up * (m[2] * (1 + 0.03 * crease)), mix([0.95, 0.34, 0.15], [1, 0.76, 0.56], Math.min(1, t * 0.7 * (0.5 + 0.5 * next()))), 0.0075 * t ** 1.4 / (0.45 + h), 0.02 + 0.032 * next());
      if (i % 6 === 0 && crease < 0.6) dark.add(m[0], m[1], up * m[2], [0.45, 0.72, 1], 0.085, 0.02 + 0.02 * next());
    }
    for (let i = 0; i < 150; i++) { const a = next() * 6.28318, m = 0.25 + 0.4 * next() ** 1.4, w = 0.02 + 0.03 * next(); for (let k = 0; k < 24; k++) { const r = m * (0.2 + 0.8 * next()), b = a + normal(next) * w; L.add(r * Math.cos(b), r * Math.sin(b), normal(next) * 0.02 * (1 + r), [0.95, 0.5, 0.45], 0.014, 0.012); } }   // the ragged skirt between them
    L.add(0, 0, 0, [1, 0.9, 0.8], 2.2);
  },
  echo(L, next, dark) {
    const S = [[0.62, 0.05], [0.85, 0.06], [0.42, 0.05]];
    for (const p of clumps(next, [9, 7, 6, 6, 6, 3], 0.4)) { let r = Math.hypot(...p); if (r < 0.1) continue; const [m, w] = S[Math.floor(next() * 2.6)], k = (m + normal(next) * w + 0.1 * p[0] / r) / r; const lit = Math.exp(-(((r - m) / 0.4) ** 2)); L.add(p[0] * k, p[1] * k * 0.94, p[2] * k, mix([1, 0.42, 0.2], [0.36, 0.52, 1], Math.min(1, Math.max(0, (r * k - 0.35) * 1.5 + 0.35 * normal(next)))), 0.012 * (0.15 + lit) * (0.2 + 1.6 * next() ** 2), 0.012 + 0.04 * next() ** 2); }
    for (const p of clumps(next, [8, 6, 6, 4], 0.5)) { const r = Math.hypot(...p); if (r > 0.3 && r < 1) dark.add(...p, [0.5, 0.75, 1], 0.05, 0.015 + 0.04 * next()); }
    L.add(0, 0, 0, [1, 0.32, 0.14], 1.7);
  },
  bow(L, next) {
    // Where the wind's push equals the ram of the oncoming gas: the exact outline of a thin bow shock.
    const so = 0.15, at = th => th < 1e-3 ? so : so * Math.sqrt(3 * (1 - th / Math.tan(th))) / Math.sin(th);
    for (let i = 0; i < 520; i++) {
      const th0 = 1.95 * next() ** 0.8, turn0 = next() * 6.28318, lag = normal(next) * 0.035, b = 0.3 + 1.5 * next() ** 2, c = next() < 0.72 ? [1, 0.34, 0.16] : [0.5, 0.95, 0.42]; let turn = turn0;
      for (let k = 0; k < 46; k++) { const th = th0 + k * 0.011; if (th > 2.35) break; turn += normal(next) * 0.004; const r = at(th) * (1.05 + lag + 0.05 * next()); L.add(r * Math.sin(th) * Math.cos(turn), r * Math.sin(th) * Math.sin(turn), r * Math.cos(th), c, 0.016 * b * Math.exp(-r * 1.6) * Math.min(1, k / 8), 0.007 + 0.01 * r); }
    }
    for (let i = 0; i < 9000; i++) { const th = 2.2 * Math.sqrt(next()), a = next() * 6.28318, r = at(th) * (1 + 0.25 * next()); L.add(r * Math.sin(th) * Math.cos(a), r * Math.sin(th) * Math.sin(a), r * Math.cos(th), [0.95, 0.26, 0.16], 0.0035 * Math.exp(-r * 1.4), 0.03 + 0.03 * r); }
    L.add(0, 0, 0, [0.55, 0.72, 1], 3);
  },
  disc(L, next) {
    const AU = 1 / 128, gaps = [[13.9, 3.6], [34, 4.6], [44, 1.5], [53, 1.8], [67.5, 4], [77.5, 3], [95.8, 3.2], [107.5, 2]];
    for (let i = 0; i < 90000; i++) { const r = 124 * Math.sqrt(next()), open = gaps.reduce((s, [g, w]) => s * (1 - 0.96 * Math.exp(-(((r - g) / w) ** 2))), 1); if (next() > open * (r > 112 ? (124 - r) / 12 : 1)) continue; const a = next() * 6.28318, heat = Math.pow(20 / (r + 6), 0.85); L.add(r * AU * Math.cos(a), r * AU * Math.sin(a), normal(next) * 0.012 * r * AU, mix([1, 0.34, 0.1], [1, 0.78, 0.45], Math.min(1, heat * 0.8)), 0.034 * (0.3 + heat) * (0.5 + next()), 0.009 + 0.004 * next()); }
    L.add(0, 0, 0, [1, 0.72, 0.46], 1.2);
  },
  jets(L, next, dark) {
    // Every burst leaves both poles at once, so the two sides mirror each other.
    const knots = []; let z = 0.05; while (z < 0.97) { knots.push([z, 0.4 + next(), 0.008 + 0.02 * z * (0.6 + next())]); z += 0.022 + 0.13 * next() * (0.3 + z); } knots.push([0.985, 1.5, 0.045]);
    for (const s of [1, -1]) {
      for (const [d, b, w] of knots) { const D = d * (1 + 0.014 * normal(next)), off = 0.02 * d * d; for (let i = 0; i < 420; i++) { const u = Math.abs(normal(next)) * 0.8, a = next() * 6.28318, back = 1.5 * u * u; L.add(w * u * Math.cos(a) + off, w * u * Math.sin(a), s * (D - w * back + normal(next) * w * 0.12), mix([1, 0.52, 0.3], [1, 0.74, 0.62], next()), 0.03 * b * Math.exp(-u * 0.9), w * 0.2 + 0.0025); } }
      for (let i = 0; i < 3500; i++) { const t = next() ** 1.6 * 0.8; L.add(normal(next) * 0.004 * (1 + t) + 0.02 * t * t, normal(next) * 0.004 * (1 + t), s * (0.015 + t), [1, 0.48, 0.42], 0.013 * (1 - t), 0.006); }
      for (let i = 0; i < 3500; i++) { const t = next(), a = next() * 6.28318, w = 0.045 * Math.sqrt(t) * Math.abs(normal(next)); L.add(w * Math.cos(a), w * Math.sin(a), s * t * 0.6, [0.75, 0.32, 0.34], 0.0019 * (1 - t), 0.035); }
    }
    for (const p of clumps(next, [7, 6, 6, 4], 0.4)) { L.add(p[0] * 0.24, p[1] * 0.24, p[2] * 0.1, [0.6, 0.3, 0.2], 0.0028, 0.03); dark.add(p[0] * 0.13, p[1] * 0.13, p[2] * 0.03, [0.5, 0.75, 1], 0.12, 0.018); }
  },
  bubbles(L, next) {
    const lobe = (n, tall, wide, tint, b, size, rim) => { const s = Array.from({ length: 30 }, () => [onSphere(next), normal(next)]); for (let i = 0; i < n; i++) { const p = onSphere(next), up = next() < 0.5 ? 1 : -1; let d = 0, w = 0; for (const [q, h] of s) { const k = Math.exp((dot(p, q) - 1) * 8); d += h * k; w += k; } const k = (next() < rim ? 1 : Math.cbrt(next())) * (1 + 0.07 * d / w), h = (p[2] * k + 1) / 2, pinch = Math.min(1, 0.32 + 1.1 * h); L.add(p[0] * wide * pinch * k, p[1] * wide * pinch * k, up * Math.max(0.015, h * tall), tint, b * (0.4 + 1.2 * next()), size * (0.7 + 0.6 * next())); } };
    lobe(17000, 0.69, 0.3, [0.42, 0.4, 1], 0.0042, 0.028, 0.6); lobe(24000, 0.97, 0.46, [1, 0.42, 0.22], 0.0026, 0.026, 0.85);
  },
  sagittarius(L, next) {
    // The path of the dwarf galaxy, followed both ways in the pull of a galaxy whose stars all circle equally fast.
    const pole = galactic(273.8, -13.5), here = add(galactic(5.6, -14.2).map(v => v * 24600), AT_HUB, -1), flat = unit(add(here, pole, -dot(here, pole))), U = 46000, side = cross(pole, flat);
    for (const way of [1, -1]) {
      let p = [Math.hypot(...here), 0], r0 = p[0]; const E = r => Math.log(r), Lz = Math.sqrt(2 * (E(41000) - E(13000)) / (13000 ** -2 - 41000 ** -2)); let vt = Lz / r0, v = [way * Math.sqrt(Math.max(0, 2 * (E(41000) - E(r0)) + Lz * Lz / 41000 ** 2 - vt * vt)), way * vt]; const N = 1500, dt = 190; let lag = 0;
      for (let i = 0; i < N; i++) { const r2 = p[0] ** 2 + p[1] ** 2; v = [v[0] - p[0] / r2 * dt, v[1] - p[1] / r2 * dt]; p = [p[0] + v[0] * dt, p[1] + v[1] * dt]; lag = i / N; const thick = 900 + 2600 * lag, many = Math.round(16 * (1 - lag * 0.75)); for (let k = 0; k < many; k++) { const j = [normal(next) * thick, normal(next) * thick, normal(next) * thick * 0.6], q = [0, 1, 2].map(m => (flat[m] * (p[0] + j[0]) + side[m] * (p[1] + j[1]) + pole[m] * j[2]) / U); L.add(...q, k % 4 ? colorOf(4200 + 2200 * next()) : [1, 0.8, 0.58], k % 4 ? 0.0065 * (1.1 - lag) : 0.0058 * (1.1 - lag), k % 4 ? 0 : 0.014 + 0.016 * next()); } }
    }
    for (let i = 0; i < 5000; i++) { const d = onSphere(next), r = 2200 * (next() ** -0.6 - 1) * 0.5; if (r > 5000) continue; L.add(...[0, 1, 2].map(m => (here[m] + d[m] * r) / U), colorOf(4300 + 1500 * next()), 0.02, i % 5 ? 0 : 0.012); }
  },
  gd1(L, next) {
    const A = [[-0.4776303088, -0.1738432154, 0.8611897727], [0.510844589, -0.8524449229, 0.111245042], [0.7147776536, 0.4930681392, 0.4959603976]], U = 22000;
    for (let i = 0; i < 9000; i++) { const f = -60 + 63 * next(), gap = Math.min(1, 0.12 + Math.abs(f + 40) / 4) * Math.min(1, 0.12 + Math.abs(f + 20) / 3.4), ends = Math.min(1, (f + 60) / 9, (3 - f) / 7); if (next() > gap * ends) continue; const d = 7800 + 3.2 * (f + 35) ** 2 * 0.9, b = -0.0028 * (f + 32) ** 2 + 0.6 + normal(next) * 0.24, c = Math.cos(b * DEG), q = [c * Math.cos(f * DEG), c * Math.sin(f * DEG), Math.sin(b * DEG)], p = [0, 1, 2].map(m => ((A[0][m] * q[0] + A[1][m] * q[1] + A[2][m] * q[2]) * (d + normal(next) * 45) - AT_HUB[m]) / U); L.add(...p, i % 3 ? colorOf(4600 + 2600 * next()) : [0.8, 0.86, 1], i % 3 ? 0.03 * (0.3 + 1.4 * next()) : 0.028, i % 3 ? 0 : 0.006); }
  },
  pal5(L, next) {
    const U = 24000, way = t => { const ra = 229.02 + (t > 0 ? 16.5 * t : 5.6 * t), x = ra - 229.02; return add(dir(ra, -0.11 + 0.71 * x - 0.0135 * x * x).map(v => v * (23000 - 2600 * Math.max(0, t) + 500 * Math.min(0, t))), AT_HUB, -1); };
    for (let i = 0; i < 9500; i++) { const long = next() < 0.68, t = next() ** 1.25 * (long ? 1 : -1), p = way(t), w = 55 + 70 * Math.abs(t); if (next() > 1.1 - 0.7 * Math.abs(t)) continue; L.add(...p.map(v => (v + normal(next) * w) / U), i % 3 ? colorOf(4600 + 2000 * next()) : [1, 0.86, 0.68], i % 3 ? 0.03 * (0.3 + 1.4 * next()) : 0.024, i % 3 ? 0 : 0.006); }
    const at = way(0); for (let i = 0; i < 1600; i++) { const d = onSphere(next), r = 70 * next() ** 1.6; L.add(...at.map((v, m) => (v + d[m] * r) / U), colorOf(4400 + 2400 * next()), 0.02); }
  },
  voorwerp(L, next) {
    for (const p of clumps(next, [9, 6, 6, 6, 5, 2], 0.3)) { const q = [p[0] * 1.25 - 0.3, p[1] * 0.8, p[2] * 0.75], hole = Math.hypot(q[0] + 0.32, q[1] - 0.05); if (hole < 0.115 || Math.hypot(...q) > 1) continue; L.add(...q, mix([0.32, 1, 0.5], [0.5, 0.9, 0.95], next() ** 2), 0.0125 * (hole < 0.16 ? 1.8 : 1) * (0.2 + 1.4 * next() ** 2), 0.01 + 0.03 * next() ** 2); }
    const n = unit([0.5, -0.4, 0.8]), u = unit(cross(n, [0, 0, 1])), w = cross(n, u), g = [0.52, 0.42, 0.1];
    for (let i = 0; i < 12000; i++) { const r = -0.085 * Math.log(1 - 0.985 * next()), arm = next() < 0.5 ? 0 : Math.PI, a = next() < 0.6 ? arm + Math.log(r / 0.04 + 0.4) * 2.3 + normal(next) * 0.34 : next() * 6.28318; L.add(...[0, 1, 2].map(m => g[m] + u[m] * r * Math.cos(a) + w[m] * r * Math.sin(a) + n[m] * normal(next) * 0.008), r > 0.12 && next() < 0.4 ? [0.55, 0.68, 1] : [1, 0.78, 0.54], i % 4 ? 0.006 : 0.011, i % 4 ? 0 : 0.015); }
  },
  ripples(L, next) {
    const holes = [[0.1, 0.05, 0.1, 0.075], [-0.09, 0.03, -0.11, 0.08], [0.32, -0.12, 0.36, 0.11], [-0.2, 0.1, -0.44, 0.1]], beat = []; let r = 0.16; while (r < 0.98) { beat.push([r, 0.6 + 0.8 * next()]); r += 0.085 + 0.05 * next(); }
    const seeds = beat.map(() => Array.from({ length: 14 }, () => [onSphere(next), normal(next)]));
    for (let i = 0; i < 70000; i++) { const p = onSphere(next); let q, b, k = 0; if (i % 3) { k = Math.floor(next() * beat.length); let d = 0, s = 0; for (const [v, h] of seeds[k]) { const e = Math.exp((dot(p, v) - 1) * 6); d += h * e; s += e; } const R = beat[k][0] * (1 + 0.12 * d / s) + normal(next) * 0.012; q = ball(p, R); b = 0.0052 * beat[k][1] / (0.25 + R) * Math.max(0.05, 0.6 + 0.6 * d / s); } else { const R = 0.13 * Math.sqrt((1 - next()) ** -0.9 - 1); if (R > 1) continue; q = ball(p, R); b = 0.0065; } if (holes.some(h => Math.hypot(q[0] - h[0], q[1] - h[1], q[2] - h[2]) < h[3])) continue; const R = Math.hypot(...q); L.add(...q, mix([0.95, 0.6, 1], [0.35, 0.35, 0.95], Math.min(1, R * 1.4)), b, i % 3 ? 0.02 : 0.03 + 0.05 * R); }
    for (const h of holes.slice(0, 2)) for (let i = 0; i < 2600; i++) { const p = onSphere(next), k = h[3] * (0.99 + 0.05 * next()); L.add(h[0] + p[0] * k, h[1] + p[1] * k, h[2] + p[2] * k, [0.8, 0.7, 1], 0.0048, 0.011); }
    for (let i = 0; i < 2600; i++) { const d = onSphere(next), s = 0.045 * (next() ** -0.55 - 1); if (s < 0.3) L.add(...ball(d, s), colorOf(4300 + 800 * next()), 0.012, i % 3 ? 0 : 0.02); }
  },
  bullet(L, next) {
    for (const p of clumps(next, [8, 6, 6, 5, 4], 0.2)) L.add(p[0] * 1.15 - 0.12, p[1] * 1.0, p[2] * 1.25, [1, 0.26, 0.42], 0.0034, 0.05 + 0.05 * next());
    for (let i = 0; i < 15000; i++) { const th = 1.25 * Math.sqrt(next()), a = next() * 6.28318, back = next() ** 1.7, r = 0.19 * th * (1 - 0.3 * back); L.add(0.42 - 0.15 * th * th - 0.32 * back, r * Math.cos(a), r * Math.sin(a), [1, 0.4, 0.52], 0.0125 * (1.05 - back) * (1.1 - th * 0.6), 0.014 + 0.03 * back); }   // the bullet, blunt end first
    for (const [x, w, n, gal] of [[-0.42, 0.24, 9000, 260], [0.68, 0.17, 6000, 120]]) {
      for (let i = 0; i < n; i++) { const d = onSphere(next), r = w * Math.sqrt((1 - next()) ** -0.8 - 1) * 0.85; if (r > w * 2.2) continue; L.add(x + d[0] * r, d[1] * r, d[2] * r, [0.16, 0.3, 1], 0.0032, 0.06 + 0.05 * next()); }
      for (let i = 0; i < gal; i++) { const d = onSphere(next), r = w * Math.sqrt((1 - next()) ** -0.9 - 1) * 0.55; if (r > 0.6) continue; const b = 0.2 + 1.2 * next() ** 4; for (let k = 0; k < 9; k++) L.add(x + d[0] * r + normal(next) * 0.004, d[1] * r + normal(next) * 0.003, d[2] * r + normal(next) * 0.003, [1, 0.82, 0.58], 0.09 * b, 0.0045 + 0.004 * b); }
    }
  },
  orc(L, next) {
    skin(L, next, { n: 30000, tint: [0.28, 0.75, 0.72], bright: 0.0052, size: 0.03, dents: 0.05, thick: 0.13, r: 0.97, where: patchy(next) });
    for (let k = 0; k < 7; k++) { const n = onSphere(next), u = unit(cross(n, onSphere(next))), w = cross(n, u), at = 0.55 * (next() * 2 - 1), a0 = next() * 6.28, long = 1.2 + 2.6 * next(); for (let i = 0; i < 900; i++) { const a = a0 + long * next(), r = Math.sqrt(1 - at * at) * (0.84 + 0.045 * normal(next)); L.add(...[0, 1, 2].map(m => n[m] * at + (u[m] * Math.cos(a) + w[m] * Math.sin(a)) * r), [0.4, 0.85, 0.8], 0.0036 * Math.min(1, 4 * (a - a0) / long, 4 * (a0 + long - a) / long), 0.05); } }
    for (const p of clumps(next, [6, 6, 5, 4], 0.36)) if (Math.hypot(...p) < 0.85) L.add(...p, [0.2, 0.45, 0.6], 0.0022, 0.09);
    for (let i = 0; i < 1500; i++) { const d = onSphere(next), r = 0.016 * (next() ** -0.55 - 1); if (r < 0.08) L.add(...ball(d, r), [1, 0.78, 0.55], 0.02, i % 3 ? 0 : 0.008); }
  },
  porphyrion(L, next) {
    const arm = (s, end, spots, lobe) => {
      let x = 0, y = 0, vx = 0, vy = 0; for (let i = 0; i < 420; i++) { const t = i / 420; vx = vx * 0.97 + normal(next) * 0.00007; vy = vy * 0.97 + normal(next) * 0.00007; x += vx; y += vy; const b = 0.35 + 1.1 * next() ** 3; for (let k = 0; k < 16; k++) L.add(x + normal(next) * 0.0045 * (0.4 + t), y + normal(next) * 0.0045 * (0.4 + t), s * (t + next() / 420) * end, mix([0.6, 0.72, 1], [1, 0.6, 0.35], t * 0.7), 0.02 * b, 0.0045 + 0.005 * t); }
      for (const [z, w, b] of spots) for (let i = 0; i < 700; i++) L.add(x * z + normal(next) * w, y * z + normal(next) * w, s * (z * end + normal(next) * w * 0.8), [1, 0.72, 0.48], 0.022 * b, w * 0.7);
      for (const p of clumps(next, [7, 6, 5, 5, 3], 0.32)) { const back = Math.abs(p[2]) * lobe; L.add(x + p[0] * 0.13, y + p[1] * 0.13, s * (end - back * 0.75 + 0.02), mix([1, 0.42, 0.22], [0.75, 0.24, 0.42], Math.min(1, back * 1.8)), 0.0075 * (1.1 - Math.min(1, back)), 0.016 + 0.03 * next()); }
    };
    arm(1, 0.96, [[0.97, 0.012, 1]], 0.55); arm(-1, 0.98, [[0.42, 0.009, 0.7], [0.985, 0.014, 1.3]], 0.75);
    for (let i = 0; i < 1200; i++) { const d = onSphere(next), r = 0.004 * (next() ** -0.55 - 1); if (r < 0.02) L.add(...ball(d, r), [1, 0.86, 0.66], 0.05, i % 3 ? 0 : 0.004); }
  },
  blob(L, next) {
    const hubs = Array.from({ length: 6 }, (_, i) => i ? onSphere(next).map(v => v * (0.2 + 0.5 * next())) : [0, 0, 0]);
    for (const p of clumps(next, [9, 7, 6, 6, 4, 2], 0.36)) { const near = Math.min(...hubs.map(h => Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]))), r = Math.hypot(...p); if (r > 1) continue; L.add(...p, mix([0.45, 1, 0.55], [0.15, 0.62, 0.42], Math.min(1, near * 2)), 0.0042 / (0.18 + near) * (0.25 + 1.5 * next() ** 2), 0.014 + 0.05 * next() ** 2); }
    for (let a = 0; a < hubs.length; a++) for (let b = a + 1; b < hubs.length; b++) { if (next() < 0.45) continue; let j = [0, 0, 0]; for (let i = 0; i < 700; i++) { const t = i / 700, e = Math.min(t, 1 - t) * 4; j = j.map(v => v * 0.985 + normal(next) * 0.0035); const w = 0.012; L.add(...[0, 1, 2].map(m => hubs[a][m] * (1 - t) + hubs[b][m] * t + j[m] * Math.min(1, e) + normal(next) * w), [0.4, 1, 0.6], 0.0065, 0.018); } }
    for (const h of hubs) for (let i = 0; i < 500; i++) { const d = onSphere(next), r = 0.018 * (next() ** -0.5 - 1); if (r < 0.08) L.add(...add(h, d, r), next() < 0.5 ? [1, 0.9, 0.8] : [0.65, 0.78, 1], 0.018, i % 3 ? 0 : 0.01); }
  },
  pillars(L, next) { stars(L, next, 0, 0, 1.15, 0.22, 120, 0.05); stars(L, next, 0, 0, 0, 1.1, 260, 0.004); return 'pillars'; },
  globules(L, next) { stars(L, next, 0, 0, 0, 1.1, 420, 0.01); return 'globules'; },
  region(L, next) { stars(L, next, 0, 0, 0, 0.35, 160, 0.03); stars(L, next, 0, 0, 0, 1, 200, 0.004); return 'region'; },
  wake(L, next) {
    // The path the hole took. The gas it shocked keeps breaking into threads, tight near the tip, older and more ragged toward the galaxy it left.
    const tip = 0.86, home = -0.87; let x = 0, y = 0, vx = 0, vy = 0; const road = Array.from({ length: 700 }, () => { vx = vx * 0.985 + normal(next) * 0.00003; vy = vy * 0.985 + normal(next) * 0.00003; x += vx; y += vy; return [x, y]; }), on = t => { const p = road[Math.max(0, Math.min(699, Math.floor(t * 699)))]; return [p[0], p[1], tip - (tip - home) * t]; };
    const rich = Array.from({ length: 26 }, () => [next(), 0.012 + 0.03 * next(), 0.4 + 1.8 * next() ** 2]), much = t => rich.reduce((q, [m, w, h]) => q + h * Math.exp(-(((t - m) / w) ** 2)), 0.16);
    for (let k = 0; k < 620; k++) { const t0 = next(), W = 0.004 + 0.017 * t0 ** 0.8, a = next() * 6.28318, R = W * Math.sqrt(next()) * 1.4, l = 0.02 + 0.06 * next(), n = 46, b = much(t0) * (0.2 + 1.3 * next() ** 2), c = next() < 0.35 + 0.4 * t0 ? [1, 0.36, 0.36] : next() < 0.6 ? [0.45, 0.8, 1] : [0.45, 0.95, 0.75]; let ox = R * Math.cos(a), oy = R * Math.sin(a), wx = 0, wy = 0; for (let i = 0; i < n; i++) { const p = on(t0 + l * i / n); wx = wx * 0.95 + normal(next) * 0.00016; wy = wy * 0.95 + normal(next) * 0.00016; ox += wx; oy += wy; L.add(p[0] + ox, p[1] + oy, p[2], c, 0.007 * b * Math.min(1, i / 8, (n - i) / 12), 0.0035 + 0.006 * t0); } }
    for (const [m, w, h] of rich) for (let k = 0; k < 7; k++) { const t = Math.max(0.01, Math.min(0.98, m + normal(next) * w)), p = on(t), W = 0.005 + 0.014 * t; nursery(L, next, [p[0] + normal(next) * W, p[1] + normal(next) * W, p[2]], 0.003 + 0.006 * next(), 10 + Math.floor(34 * h * next()), 0.55, 1.1 - t); }
    // The shock ahead of the hole, folded and uneven.
    const so = 0.033, at = th => th < 1e-3 ? so : so * Math.sqrt(3 * (1 - th / Math.tan(th))) / Math.sin(th), [hx, hy] = on(0);
    comb(L, next, { n: 330, from: () => [0.05 + 1.5 * next(), next() * 6.28318, 0.3 + next()], step: () => [0.012, 0], points: 50, wander: 0.003, w: 0.0006, size: 0.0035, bright: 0.012, tint: () => next() < 0.5 ? [0.45, 0.95, 0.85] : [1, 0.42, 0.38], at: (th, a) => { const k = at(Math.min(2.2, Math.max(0.02, th))); return [hx + k * Math.sin(th) * Math.cos(a), hy + k * Math.sin(th) * Math.sin(a), tip + k * Math.cos(th)]; } });
    // The galaxy it was thrown out of, small and lopsided from its last merger.
    const g = on(1), n = unit([0.5, 0.65, 0.55]), u = unit(cross(n, [0, 0, 1])), v = cross(n, u), flat = (a, R) => { const lop = 1 + 0.35 * Math.cos(a); return [0, 1, 2].map(m => g[m] + (u[m] * Math.cos(a) + v[m] * Math.sin(a)) * R * lop); };
    comb(L, next, { n: 260, from: () => { const R = -0.03 * Math.log(1 - 0.97 * next()); return [next() < 0.65 ? Math.log(R / 0.014 + 0.4) * 2 + (next() < 0.6 ? 0 : 3.1) + normal(next) * 0.3 : next() * 6.28318, R]; }, step: (a, R) => [0.02, 0.0004], points: 34, w: 0.003, at: flat, size: 0.006, bright: 0.012, tint: (a, R) => R > 0.035 ? [0.6, 0.72, 1] : [1, 0.8, 0.58], stars: 0.06 });
    for (let i = 0; i < 1400; i++) { const d = onSphere(next), q = 0.007 * (next() ** -0.5 - 1); if (q < 0.05) L.add(...add(g, d, q), [1, 0.82, 0.6], 0.03, i % 3 ? 0 : 0.005); }
  },
  spout(L, next, dark) {
    const end = 0.45, sway = t => [0.045 * Math.sin(t * 9.4 + 0.6) * (0.25 + t), 0.04 * Math.sin(t * 7.1 + 2) * (0.25 + t)];
    for (const s of [1, -1]) { let j = [0, 0]; for (let i = 0; i < 15000; i++) { const t = i / 15000; if (i % 9 === 0) j = j.map(v => v * 0.995 + normal(next) * 0.0011); const w = 0.006 + 0.026 * t ** 1.3, q = sway(t); if (s < 0 && t > 0.8) break; L.add(q[0] * s + j[0] + normal(next) * w, q[1] * s + j[1] + normal(next) * w, s * t * end, mix([0.6, 0.9, 1], [1, 0.38, 0.32], Math.min(1, t * 1.3 + 0.18 * normal(next))), s > 0 ? 0.0085 * (1.15 - 0.6 * t) : 0.0035 * (0.82 - t), 0.006 + 0.016 * t); } }
    // The cloud it lands on: dark where it is still cold, lit and full of hot young stars where it was struck.
    const c = [...sway(1), end + 0.05]; for (const p of clumps(next, [9, 7, 6, 5, 3], 0.4)) { const q = [c[0] + p[0] * 0.26, c[1] + p[1] * 0.26, c[2] + p[2] * 0.12], far = Math.hypot(q[0] - c[0], q[1] - c[1]); L.add(...q, mix([1, 0.42, 0.4], [0.5, 0.16, 0.2], Math.min(1, far * 5)), 0.007 * Math.exp(-far * 7), 0.012 + 0.03 * next()); if (next() < 0.4) dark.add(q[0], q[1], q[2] + 0.05, [0.5, 0.75, 1], 0.09, 0.02 + 0.02 * next()); }
    for (let k = 0; k < 9; k++) { const a = next() * 6.28318, d = 0.1 * Math.sqrt(next()); nursery(L, next, [c[0] + d * Math.cos(a), c[1] + d * Math.sin(a), c[2] + normal(next) * 0.015], 0.012 + 0.02 * next(), 90, 0.9); }
    // The crowded middle of this small galaxy.
    for (const p of clumps(next, [8, 7, 6, 5], 0.55)) { const R = Math.hypot(...p); if (R < 1.05) L.add(p[0], p[1], p[2] * 0.7, next() < 0.3 ? [0.55, 0.68, 1] : [0.85, 0.42, 0.34], 0.0016 * (1.1 - R), 0.04 + 0.05 * next()); }
    stars(L, next, 0, 0, 0, 1, 2600, 0.006); for (let i = 0; i < 800; i++) { const d = onSphere(next), q = 0.006 * (next() ** -0.55 - 1); if (q < 0.05) L.add(...ball(d, q), [1, 0.88, 0.7], 0.03, i % 3 ? 0 : 0.005); }
  },
  struck(L, next, dark) {
    // The jet comes up from below, meets the cloud, and frays.
    let x = 0, y = 0, vx = 0, vy = 0; for (let i = 0; i < 520; i++) { const t = i / 520, z = -1 + 0.92 * t; vx = vx * 0.97 + normal(next) * 0.00012; vy = vy * 0.97 + normal(next) * 0.00012; x += vx; y += vy; const b = 0.4 + 1.1 * next() ** 3, w = 0.016 + 0.03 * t; for (let k = 0; k < 18; k++) L.add(x + normal(next) * w, y + normal(next) * w, z + next() / 520, [0.5, 0.6, 1], 0.0048 * b, 0.012 + 0.012 * t); }
    for (const p of clumps(next, [8, 6, 6, 5], 0.36)) { const q = p[2] * 0.55 + 0.42; if (q > -0.1) L.add(x + p[0] * (0.22 + 0.4 * Math.max(0, q)), y + p[1] * (0.22 + 0.4 * Math.max(0, q)), q, [0.42, 0.42, 0.95], 0.0011 * (1.1 - Math.min(1, q)), 0.05 + 0.03 * next()); }
    // Threads of newborn stars, combed the way the jet was going.
    for (let k = 0; k < 64; k++) { const a = next() * 6.28318, R = 0.34 * Math.sqrt(next()), z0 = -0.12 + 0.3 * next() + R * 0.3, l = 0.05 + 0.26 * next() ** 1.6, rich = next() ** 2, n = 60 + Math.floor(300 * rich); let ox = 0, oy = 0; const c = [x + R * Math.cos(a) * 1.25, y + R * Math.sin(a) * 0.8]; for (let i = 0; i < n; i++) { const t = i / n; ox = ox * 0.99 + normal(next) * 0.0016; oy = oy * 0.99 + normal(next) * 0.0016; const w = 0.004 + 0.012 * t; { const star = i % 3 === 0; L.add(c[0] + ox + normal(next) * w, c[1] + oy + normal(next) * w, z0 + l * t, star ? colorOf(9000 + 16000 * next()) : rich > 0.4 && i % 3 === 1 ? [1, 0.36, 0.4] : [0.42, 0.6, 1], star ? (1.1 - t) * (0.03 + 0.7 * next() ** 7) : 0.012 * (1.1 - t), star ? 0 : 0.006 + 0.009 * t); } } if (next() < 0.35) L.add(c[0], c[1], z0, [1, 0.4, 0.42], 0.03, 0.02 + 0.03 * rich); if (next() < 0.3) dark.add(c[0] + 0.02, c[1], z0 - 0.02, [0.5, 0.75, 1], 0.1, 0.02); }
  },
  infinity(L, next) {
    for (const s of [1, -1]) {
      const R = 0.345, lumps = Array.from({ length: 26 }, () => [next() * 6.28318, 0.25 + 1.9 * next() ** 2]), glow = a => lumps.reduce((q, [b, h]) => q + h * Math.exp((Math.cos(a - b) - 1) * 26), 0.2), dent = Array.from({ length: 6 }, () => [next() * 6.28318, normal(next) * 0.05]);
      const at = (a, q) => { const k = q * (1 + dent.reduce((m, [b, h]) => m + h * Math.exp((Math.cos(a - b) - 1) * 5), 0)); return [s * 0.313 + k * Math.cos(a), k * Math.sin(a) * 0.94, s * 0.05 + 0.02 * Math.cos(a * 2 + s)]; };
      comb(L, next, { n: 900, from: () => { const a = next() * 6.28318; return [a, R + normal(next) * 0.02, glow(a)]; }, step: () => [0.009, 0.00035], points: 50, wander: 0.0008, w: 0.004, at, size: 0.008, bright: 0.0065, tint: () => next() < 0.6 ? [1, 0.72, 0.5] : [0.66, 0.76, 1], stars: 0.03 });
      // Spokes: the wave that made the ring left stars behind it on its way out.
      comb(L, next, { n: 260, from: () => [next() * 6.28318, 0.05 + 0.2 * next()], step: a => [0.004 * Math.cos(a * 3), 0.0028], points: 46, wander: 0.0016, w: 0.006, at, size: 0.016, bright: 0.0016, tint: () => [1, 0.62, 0.4], stars: 0.008, hot: [3800, 6500] });
      for (let i = 0; i < 9000; i++) { const d = onSphere(next), q = 0.022 * (next() ** -0.5 - 1); if (q < 0.17) L.add(s * 0.313 + d[0] * q, d[1] * q, s * 0.05 + d[2] * q * 0.7, [1, 0.66, 0.42], 0.024, i % 3 ? 0 : 0.012); }
    }
    // Between them: gas torn out by the crash, lit by the hole in its midst.
    for (let k = 0; k < 420; k++) { let q = ball(onSphere(next), 0.02 + 0.05 * next()), way = unit(add(unit([q[0] * 0.5, q[1] * 1.8, q[2] * 0.6]), onSphere(next), 0.5)); const n = 30 + Math.floor(60 * next()), b = 0.3 + 1.5 * next() ** 2; for (let i = 0; i < n; i++) { way = unit(add(way, onSphere(next), 0.13)); q = add(q, way, 0.0032); const R = Math.hypot(...q); L.add(...q, mix([0.42, 1, 0.62], [0.2, 0.6, 0.5], Math.min(1, R * 3)), 0.0085 * b * Math.exp(-R * 5) * Math.min(1, (n - i) / 14), 0.005 + 0.02 * R); } }
    L.add(0, 0, 0, [0.85, 0.95, 1], 0.9);
  },
  tail(L, next) {
    // The star runs up; what it sheds is swept back, first as a hood, then a long street of slow eddies.
    const so = 0.028, at = th => th < 1e-3 ? so : so * Math.sqrt(3 * (1 - th / Math.tan(th))) / Math.sin(th);
    for (let i = 0; i < 12000; i++) { const th = 2.35 * Math.sqrt(next()), a = next() * 6.28318, k = at(th) * (1 + 0.05 * normal(next)); if (k > 0.1) continue; L.add(k * Math.sin(th) * Math.cos(a), k * Math.sin(th) * Math.sin(a), k * Math.cos(th), [0.5, 0.72, 1], 0.006 * Math.exp(-k * 20), 0.004 + 0.03 * k); }
    let x = 0, y = 0, vx = 0, vy = 0; const road = Array.from({ length: 900 }, () => { vx = vx * 0.988 + normal(next) * 0.000022; vy = vy * 0.988 + normal(next) * 0.000022; x += vx; y += vy; return [x, y]; });
    for (let k = 0; k < 520; k++) { const t0 = next() ** 1.15, a = next() * 6.28318, w0 = 0.018 + 0.06 * t0 ** 0.7, off = w0 * Math.sqrt(next()), n = 70, l = 0.03 + 0.1 * next(), b = 0.25 + 1.4 * next() ** 2, curl = (next() - 0.5) * 9; let ox = off * Math.cos(a), oy = off * Math.sin(a), ang = a; for (let i = 0; i < n; i++) { const t = t0 + l * i / n; if (t > 1) break; ang += curl / n; ox += Math.cos(ang) * 0.0006; oy += Math.sin(ang) * 0.0006; const p = road[Math.min(899, Math.floor(t * 899))]; L.add(p[0] + ox + normal(next) * 0.003, p[1] + oy + normal(next) * 0.003, -0.02 - 0.92 * t, mix([0.62, 0.8, 1], [0.32, 0.42, 0.95], t), 0.011 * b * Math.max(0, 1.02 - t) ** 0.9 * Math.min(1, i / 9, (n - i) / 14), 0.005 + 0.013 * t); } }
    for (let i = 0; i < 9000; i++) { const t = next(), p = road[Math.floor(t * 899)], w = 0.02 + 0.045 * t; L.add(p[0] + normal(next) * w, p[1] + normal(next) * w, -0.92 * t, [0.35, 0.48, 1], 0.0014 * (1 - t), 0.03 + 0.02 * t); }
    L.add(0, 0, 0, [1, 0.42, 0.18], 2.6); L.add(0.0016, 0.0008, 0, [0.75, 0.86, 1], 0.25);
  },
  shells(L, next) {
    // Dust forms only where the crashed winds stream away, so every shell is the same broken bowl, a little larger each time.
    const lip = Array.from({ length: 40 }, () => [onSphere(next), 0.15 + 1.7 * next() ** 1.7]), rough = p => { let a = 0, b = 0; for (const [v, h] of lip) { const e = Math.exp((dot(p, v) - 1) * 18); a += e * h; b += e; } return a / b; };
    const where = (th, a) => { const y = Math.sin(th) * Math.sin(a); return (Math.exp(-(((th - 1.12) / 0.15) ** 2)) * (y > -0.72 ? 1 : 0.1) + 0.9 * Math.exp(-(((y - 0.86) / 0.11) ** 2)) + 0.03) * rough([Math.sin(th) * Math.cos(a), y, Math.cos(th)]); };
    for (let k = 1; k <= 18; k++) {
      const R = k / 18 * 0.985, slip = 1 + 0.004 * normal(next), hot = Math.max(0, 1 - k / 7), n = Math.floor(260 + k * 70);
      comb(L, next, { n, from: () => { let th, a, m, tries = 0; do { th = Math.acos(1 - 1.7 * next()); a = next() * 6.28318; m = where(th, a); } while (m < 0.25 && ++tries < 6); return [th, a, m]; }, step: () => [normal(next) * 0.0012, 0.008], points: 40, wander: 0.0009, w: R * 0.0022, size: 0.0022 + 0.0085 * R, bright: 0.0155 / (0.35 + k * 0.11), tint: () => mix([0.9, 0.34 + 0.1 * next(), 0.16], [1, 0.74, 0.45], hot), at: (th, a) => [R * slip * Math.sin(th) * Math.cos(a), R * slip * Math.sin(th) * Math.sin(a), R * slip * Math.cos(th)] });
    }
    L.add(0, 0, 0, [0.62, 0.78, 1], 2.4); L.add(0.0012, 0, 0, [0.7, 0.85, 1], 1.2);
  },
  hoag(L, next) {
    for (let i = 0; i < 26000; i++) { const d = onSphere(next), q = 0.05 * (next() ** -0.5 - 1); if (q > 0.3) continue; L.add(d[0] * q, d[1] * q, d[2] * q * 0.86, colorOf(4300 + 900 * next()), i % 4 ? 0.02 : 0.016, i % 4 ? 0 : 0.016 + 0.02 * q); }
    // The ring: a tightly wound swirl of threads, crowded into arms here and thin there, bright along its inner edge.
    const arms = Array.from({ length: 13 }, () => [next() * 6.28318, 0.4 + 1.5 * next()]), crowd = (a, R) => arms.reduce((q, [b, h]) => q + h * Math.exp((Math.cos(a - (R - 0.62) * 6.5 - b) - 1) * 22), 0.14), at = (a, R) => [R * Math.cos(a), R * Math.sin(a) * 0.985, 0.006 * Math.cos(a * 2 + R * 9)];
    const place = () => { const a = next() * 6.28318, t = Math.abs(normal(next)), R = 0.7 + (next() < 0.42 ? -0.045 * t : 0.095 * t); return [a, R, R < 0.58 || R > 0.99 ? 0 : crowd(a, R)]; };
    comb(L, next, { n: 2300, from: place, step: () => [0.008, 0.0011], points: 46, wander: 0.0011, w: 0.0035, at, size: 0.008, bright: 0.0085, tint: () => next() < 0.7 ? [0.5, 0.66, 1] : [0.86, 0.82, 0.86], stars: 0.05 });
    comb(L, next, { n: 500, from: place, step: () => [0.012, 0.0012], points: 30, w: 0.012, at, size: 0.034, bright: 0.0016, tint: () => [0.5, 0.6, 0.95] });
    for (let k = 0; k < 170; k++) { const [a, R, m] = place(); if (m > 0.5) nursery(L, next, at(a, R), 0.004 + 0.008 * next(), 26, 0.6 * Math.min(1.6, m)); }
    comb(L, next, { n: 90, from: () => [next() * 6.28318, 0.3 + 0.28 * next()], step: () => [0.012, 0.0012], w: 0.01, at, size: 0.026, bright: 0.0008, tint: () => [0.95, 0.8, 0.66] });
  },
  teacup(L, next, dark) {
    // The galaxy, swollen by a merger, with a streak of dust across its middle and faint shells of flung-out stars.
    for (let i = 0; i < 26000; i++) { const d = onSphere(next), q = 0.05 * (next() ** -0.55 - 1); if (q > 0.42) continue; L.add(d[0] * q, d[1] * q, d[2] * q * 0.72, [1, 0.8, 0.58], i % 4 ? 0.02 : 0.012, i % 4 ? 0 : 0.02 + 0.03 * q); }
    for (const [R, a0, l] of [[0.34, 0.4, 1.1], [0.47, 3.3, 0.9], [0.56, 1.9, 0.7]]) comb(L, next, { n: 120, from: () => [a0 + l * next(), R + normal(next) * 0.012], step: () => [0.007, 0], w: 0.007, at: (a, q) => [q * Math.cos(a), q * Math.sin(a), 0.1 * Math.cos(a + R * 9)], size: 0.015, bright: 0.0022, tint: () => [1, 0.8, 0.6], stars: 0.01, hot: [4000, 6500] });
    // The handle: a bubble's torn edge.
    for (let k = 0; k < 420; k++) { const a0 = -0.5 + 3.9 * next(), R = 0.2 * (1 + 0.1 * normal(next)), out = normal(next) * 0.04, b = 0.15 + 1.6 * next() ** 3, n = 60, l = 0.1 + 0.4 * next(), c = next() < 0.72 ? [0.34, 0.95, 0.72] : [1, 0.42, 0.4]; let wob = 0, lift = 0; for (let i = 0; i < n; i++) { const a = a0 + l * i / n; wob = wob * 0.98 + normal(next) * 0.0017; lift = lift * 0.98 + normal(next) * 0.002; const q = R + wob; L.add(out + lift, -q * Math.cos(a) * 0.86, 0.2 + q * Math.sin(a) - 0.02, c, 0.013 * b * Math.min(1, i / 8, (n - i) / 12), 0.0035 + 0.004 * next()); } }
    for (const p of clumps(next, [8, 6, 5, 5], 0.4)) { const R = Math.hypot(...p); if (R < 1) L.add(p[0] * 0.3, p[1] * 0.3, p[2] * 0.3 - 0.12, [0.3, 0.85, 0.66], 0.002 * (1.1 - R), 0.02 + 0.025 * next()); }
    // The radio bubbles: ragged arcs, bright only where they push on something.
    for (const s of [1, -1]) { const lit = patchy(next), lump = patchy(next); comb(L, next, { n: 700, from: () => { const th = 1.9 * next() ** 0.7, a = next() * 6.28318, m = lit([Math.sin(th) * Math.cos(a), Math.sin(th) * Math.sin(a), Math.cos(th)]); return [th, a, Math.max(0, m - 0.35) * (1.25 - th * 0.5)]; }, step: () => [normal(next) * 0.004, 0.011], points: 46, wander: 0.002, w: 0.005, size: 0.011, bright: s > 0 ? 0.004 : 0.0028, tint: () => next() < 0.5 ? [0.62, 0.42, 0.95] : [0.42, 0.42, 0.95], at: (th, a) => { const p = [Math.sin(th) * Math.cos(a), Math.sin(th) * Math.sin(a), Math.cos(th)], q = 0.36 * (0.86 + 0.16 * lump(p)); return [p[0] * q, p[1] * q * 1.05, s * (0.46 + p[2] * q * 1.15)]; } }); }
    for (let i = 0; i < 1600; i++) { const a = next() * 6.28318, R = 0.05 + 0.05 * next(); dark.add(R * Math.cos(a), R * Math.sin(a) * 0.4, normal(next) * 0.008, [0.5, 0.75, 1], 0.03, 0.01); }
    L.add(0, 0, 0, [0.85, 0.92, 1], 1.6);
  },
  void(L) { L.add(0, 0, 0, [0, 0, 0], 0); },
};
export function build(object, next) { const L = new Lights(), dark = new Lights(); const gas = BUILD[object.what](L, next, dark); return { lights: L, dark, gas: typeof gas === 'string' ? gas : null }; }
