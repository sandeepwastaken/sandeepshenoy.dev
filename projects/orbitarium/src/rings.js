// Rings, as strips of color and thickness from their inner edge to their outer one.
// Jupiter's, Uranus's and Neptune's follow what spacecraft measured (Showalter+ 1987, French+ 1991, Porco+ 1995,
// de Pater+ 2006). Those of other stars' planets are imagined: nobody has surely seen one yet.
import { rng } from './engine.js?v=86b263817c';

const N = 4096;
// [from, to in km, how solid it is drawn, color, how the edges look: 0 a band, 1 fading inward, 2 faded on both sides]
const RED = [196, 150, 118], COAL = [150, 152, 158], PALE = [168, 160, 158];
const REAL = {
  // Jupiter's is one thin, faint band of dust, with a breath of a halo inside it. What lies farther out is too thin to see at all.
  Jupiter: { dust: 1, view: 3.7, parts: [[122000, 127850, 0.014, RED, 1], [127850, 128130, 0.006, RED, 0], [128130, 129000, 0.036, RED, 0]] },
  Uranus: { dust: 0.25, view: 4.2, parts: [[41780, 41880, 0.12, COAL, 0], [42184, 42270, 0.12, COAL, 0], [42525, 42605, 0.12, COAL, 0], [44660, 44775, 0.18, COAL, 0], [45600, 45720, 0.18, COAL, 0], [47130, 47220, 0.14, COAL, 0], [47580, 47675, 0.18, COAL, 0], [48250, 48350, 0.18, COAL, 0],
    [49980, 50060, 0.07, COAL, 0], [51050, 51230, 0.42, PALE, 0]] },
  Neptune: { dust: 0.8, view: 4.8, parts: [[41000, 42800, 0.012, RED, 2], [53130, 53270, 0.22, RED, 0], [57150, 57250, 0.05, RED, 0], [62870, 62990, 0.3, RED, 0]] },
};
/** What a ringed world carries: { rings: [from, to] in its own radii, hoops: how to draw them, dust, view }. */
export function realRings(name, km) {
  const r = REAL[name]; if (!r) return null;
  const from = r.parts[0][0] * 0.995, to = r.parts.at(-1)[1] * 1.005;
  return { rings: [from / km, to / km], hoops: { from, to, parts: r.parts }, dust: r.dust, view: r.view };
}

/** Rings for a planet of another star, or null. Drawn apart from its looks, so that having them changes nothing else. */
export function maybeRings(name, R, T, P, seed, earth) {
  const suspected = name === 'HIP 41378 f', next = rng(seed * 7919 + 101), big = R >= 1.75;
  for (let i = 0; i < 4; i++) next();
  // Close in, the star's pull and light clear them away; ice lasts only where it is cold; small worlds seldom keep any.
  const chance = suspected ? 1 : P < 40 || T > 1000 ? 0 : !big ? earth ? 0.25 : 0.07 : T < 200 ? 0.6 : T < 400 ? 0.42 : 0.22; if (next() >= chance) return null;
  const icy = T < 200, sort = suspected || big && next() < (icy ? 0.42 : 0.3) ? 'broad' : next() < 0.5 ? 'hoops' : 'dusty', lean = (sort === 'broad' ? 0.2 : 0.12) + 0.75 * next(), leanTo = next() * 6.283;
  const tone = icy ? [[226, 214, 192], [206, 212, 220], [214, 190, 168]][Math.floor(next() * 3)] : [[176, 140, 112], [158, 150, 146], [186, 160, 122]][Math.floor(next() * 3)];
  const from = 1.25 + 0.5 * next(), to = sort === 'broad' ? from + 0.5 + 0.7 * next() : from + 0.5 + 1.1 * next();
  return { rings: [from, to], hoops: { from, to, sort, tone, seed }, dust: sort === 'dusty' ? 1 : sort === 'hoops' ? 0.3 : 0, view: sort === 'broad' ? to * 2.3 : 4.4, lean, leanTo, ringed: sort, suspected };
}

/** Uneven stretches, about n of them along the strip, each blending into the next: numbers round 1. */
function wander(next, n, much) { const p = Array.from({ length: n + 2 }, () => 1 + much * 2 * (next() - 0.5)); return Float32Array.from({ length: N }, (_, i) => { const x = i / N * n, k = Math.floor(x), t = x - k, s = t * t * (3 - 2 * t); return p[k] * (1 - s) + p[k + 1] * s; }); }
/** The strip itself: N by 1 points of color, with how solid they are. */
export function strip({ from, to, parts, sort, tone, seed }) {
  const out = new Uint8Array(N * 4), thick = new Float32Array(N), color = new Float32Array(N * 3), next = rng((seed ?? 3) + 5), per = (to - from) / N;
  const lay = ([a, b, solid, c, edge]) => {
    // A ring narrower than one point still covers its share of it.
    for (let i = Math.max(0, Math.floor((a - from) / per)); i < Math.min(N, Math.ceil((b - from) / per)); i++) {
      const lo = from + i * per, share = Math.max(0, Math.min(b, lo + per) - Math.max(a, lo)) / per, x = Math.max(0, Math.min(1, (lo + per / 2 - a) / (b - a)));
      const t = solid * share * (edge === 1 ? x * x : edge === 2 ? (1 - Math.abs(2 * x - 1) ** 2) : 1); if (t > thick[i]) { thick[i] = t; color.set(c, i * 3); }
    }
  };
  const coal = tone?.map(v => v * 0.86);
  if (parts) parts.forEach(lay);
  else if (sort === 'hoops') { const n = 4 + Math.floor(next() * 7), W = to - from; for (let i = 0; i < n; i++) { const a = from + W * (0.03 + 0.92 * next()), w = W * (0.002 + 0.012 * next() ** 3); lay([a, a + w, 0.35 + 0.55 * next(), coal, 0]); if (next() < 0.35) lay([a, a + W * (0.03 + 0.12 * next()), 0.05 + 0.05 * next(), coal, 1]); } }
  else if (sort === 'dusty') {
    // Dust drifts inward from wherever small moons shed it: each swath rises steeply at its outer edge and trails off toward the planet.
    const W = to - from; for (let m = 3 + Math.floor(next() * 4); m > 0; m--) {
      const edge = 0.12 + 0.86 * next(), long = 0.06 + 0.3 * next(), steep = 0.004 + 0.02 * next(), much = 0.03 + 0.09 * next() ** 2;
      for (let i = 0; i < N; i++) { const x = i / N, v = x < edge ? Math.exp(-(((edge - x) / long) ** 1.3)) : Math.exp(-(((x - edge) / steep) ** 2)); thick[i] += much * v * Math.min(1, i / 300); }
      if (next() < 0.5) { const a = from + W * (edge - 0.004), w = W * (0.0015 + 0.004 * next()); lay([a, a + w, 0.14 + 0.2 * next(), tone, 0]); }
    }
    const e = wander(next, 90, 0.35), f = wander(next, 700, 0.3); for (let i = 0; i < N; i++) { thick[i] *= e[i] * f[i]; color.set(tone, i * 3); }
  }
  else {
    // A broad sheet, built as they are: crowded and thin regions with sharp borders, split into ever finer ringlets...
    const split = (i, j, level, step) => { if (j - i < 2) { thick[i] = level; return; } const k = Math.round(i + (j - i) * (0.3 + 0.4 * next())), d = step * (next() - 0.5); split(i, k, level + d, step * 0.8); split(k, j, level - d, step * 0.8); };
    let i = 0; while (i < N) { const j = Math.min(N, i + Math.floor(N * (0.1 + 0.3 * next()))); split(i, j, 0.15 + 0.75 * next(), 0.32); i = j; }
    // ...and small moons, which sweep gaps clear and set the crowd beside them rippling, ever tighter outward.
    for (let m = 1 + Math.floor(next() * 4); m > 0; m--) {
      const at = Math.floor(N * (0.08 + 0.84 * next())), w = Math.floor(N * (0.004 + 0.035 * next() ** 2));
      for (let k = 0; k < w && at + k < N; k++) thick[at + k] *= 0.03;
      let k = at + w, wave = 52; while (wave > 3 && k < N) { for (let q = 0; q < wave && k < N; q++, k++) thick[k] *= q < wave * 0.4 ? 1 + wave * 0.012 : 1 - wave * 0.014; wave *= 0.86; }
    }
    const warm = wander(next, 9, 0.16), dim = wander(next, 40, 0.1);
    for (let k = 0; k < N; k++) { const t = thick[k] = Math.max(0, Math.min(0.96, thick[k])) * Math.min(1, k / 28, (N - 1 - k) / 10), c = 0.72 + 0.28 * t; color.set(tone.map((v, j) => Math.min(255, v * c * dim[k] * (1 + (warm[k] - 1) * (j - 1) * 0.6))), k * 3); }
  }
  // Empty stretches keep the color of the nearest ring, so nothing darkens where they blend.
  let last = parts?.[0][3] ?? tone; for (let i = 0; i < N; i++) { if (thick[i] > 0) last = color.slice(i * 3, i * 3 + 3); for (let k = 0; k < 3; k++) out[i * 4 + k] = last[k]; out[i * 4 + 3] = Math.round(thick[i] * 255); }
  return { width: N, bytes: out };
}
