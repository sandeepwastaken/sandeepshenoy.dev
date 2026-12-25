// The kinds of galaxies the threads are strung with. One list serves both the small pictures seen from afar and the galaxy
// found on arrival. How common each is follows surveys: about two in three spirals have a bar, a tenth trail tidal tails,
// one in ten ellipticals keeps the shells of something it swallowed, one galaxy in a few hundred wears a ring over its poles.
export const KINDS = [
  { arms: 2, pitch: 12, wave: 0.9, bulge: 0.07 },                                              // 0 two clean arms
  { arms: 2, pitch: 20, wave: 1, bar: 0.34, bulge: 0.05 },                                     // 1 barred
  { arms: 3, pitch: 17, wave: 0.6, bulge: 0.06 },                                              // 2
  { arms: 4, pitch: 24, wave: 0.45, bulge: 0.04 },                                             // 3
  { arms: 2, pitch: 9, wave: 0.55, bulge: 0.1 },                                               // 4 tightly wound
  { arms: 0, wave: 0, ragged: 0.3, bulge: 0.02, irregular: true },                             // 5
  { arms: 0, wave: 0, ragged: 0.06, bulge: 0.05, catch: 0.242, star: 1.15, dust: 1.4, word: 'Its arms are only scraps: births that spread from cloud to cloud and are drawn out by the turning disc.' },   // 6 woolly
  { arms: 0, wave: 0, ring: 0.8, ragged: 0.12, bulge: 0.06, star: 1.5, word: 'Something fell straight through its middle. The splash is still running outward as a ring of newborn stars.' },              // 7 splashed ring
  { arms: 2, pitch: 14, wave: 0.8, bar: 0.4, inner: 0.44, bulge: 0.06, word: 'Its bar ends in a ring, where gas driven by the bar piles up.' },                                                          // 8 bar and ring
  { arms: 1, pitch: 21, wave: 0.85, bar: 0.2, ragged: 0.16, bulge: 0.025, star: 1.2, word: 'A single arm and an off-center bar: the mark of a small galaxy pulled about by a larger one.' },              // 9 one arm
  { arms: 0, wave: 0, star: 0.03, dust: 0.12, scale: 0.27, bulge: 0.15, lenticular: true },    // 10 a disc with its gas gone
  { arms: 0, wave: 0, ragged: 0.2, star: 2.3, dust: 1.9, bulge: 0.03, wind: true, word: 'Stars are being born here so fast that their explosions blow the gas out above and below.' },                     // 11 starburst
  { arms: 2, pitch: 8, wave: 0.7, bulge: 0.028, star: 0.4, dust: 0.45, scale: 0.4, word: 'Huge, but so thinly filled that most surveys look straight through it.' },                                    // 12 pale giant
  { arms: 2, pitch: 33, wave: 1, ragged: 0.24, bulge: 0.06, star: 1.6, dust: 1.5, tails: true, word: 'Two galaxies are becoming one. The tails are stars and gas flung out by the tide of the first pass.' },      // 13 merging
  { arms: 2, pitch: 29, wave: 1, bar: 0.17, bulge: 0.045, star: 1.2 },                         // 14 wide open arms
  { arms: 0, wave: 0, hole: 0.7, star: 0.45, dust: 2.4, bulge: 0.17, glow: 1.5, scale: 0.3, word: 'A great swollen middle, cut by a dark ring of dust.' },                                          // 15 broad brim
];
const often = [[0, 7], [1, 11], [2, 5], [3, 6], [4, 6], [5, 5], [6, 7], [7, 1], [8, 5], [9, 3], [11, 1], [12, 2], [13, 2], [14, 2], [15, 1]];
export const PICK = often.flatMap(([k, n]) => Array(n).fill(k));      // 64 of them
if (PICK.length !== 64) throw new Error('kinds: ' + PICK.length);
/** Things a galaxy may carry besides its disc. next: its own dice; crowd: 0 in the open to 1 in a cluster. */
export function extras(kind, next, crowd) {
  const o = {}, a = next(), b = next(), c = next(), d = next();
  if (kind === 'e') { if (a < 0.11) o.shells = 4 + Math.floor(5 * b); else if (a < 0.19) Object.assign(o, { lobes: 2.5 + 5 * b * b }); if (c < 0.3) o.streams = 1; return o; }
  if (kind !== 'i') { if (a < 0.012) o.polar = 0.7 + 0.5 * b; if (c < 0.45) o.warp = [(b - 0.5) * 0.085, (d - 0.5) * 0.085]; }
  if (crowd > 0.6 && d < 0.07) o.jelly = true; else if (c > 0.72) o.streams = 1 + Math.floor(b * 2.4);
  return o;
}
export const WORDS = { shells: 'Faint shells around it are ripples of a galaxy it swallowed.', lobes: 'Jets from its black hole have blown two vast bubbles. They shine only in radio waves; here they are made visible.', polar: 'A second ring of stars circles over its poles, stolen from a passing neighbor.', jelly: 'It is falling into a cluster, and the hot gas there strips its own away in long trails where new stars are born.', streams: 'The pale loops are small galaxies it has pulled apart.' };
