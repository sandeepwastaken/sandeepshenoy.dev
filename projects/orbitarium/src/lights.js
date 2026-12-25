// Which worlds have auroras, of what color, and where.
import { rng } from './engine.js?v=86b263817c';

// Oxygen: green, red far above, a violet hem of nitrogen. Hydrogen on giants: pink, violet above. Nitrogen alone: blue and violet.
export const GLOWS = {
  oxygen: { low: [0.7, 0.22, 0.85], mid: [0.16, 1, 0.42], top: [0.95, 0.1, 0.16], say: 'green, red higher up' },
  hydrogen: { low: [1, 0.5, 0.62], mid: [0.95, 0.4, 0.66], top: [0.46, 0.24, 1], say: 'pink and violet, from hydrogen' },
  nitrogen: { low: [0.95, 0.25, 0.6], mid: [0.36, 0.4, 1], top: [0.52, 0.2, 0.95], say: 'blue and violet, from nitrogen' },
  thin: { low: [0.6, 0.1, 0.1], mid: [0.95, 0.16, 0.12], top: [0.9, 0.1, 0.1], say: 'faint red, from a breath of oxygen' },
  sodium: { low: [1, 0.36, 0.1], mid: [1, 0.72, 0.16], top: [0.85, 0.3, 0.2], say: 'orange-yellow, from sodium' },
  dioxide: { low: [0.3, 0.7, 0.35], mid: [0.3, 1, 0.42], top: [0.3, 0.35, 0.9], say: 'faint green, from oxygen torn out of carbon dioxide' },
};
// Magnetic poles: [latitude, longitude], how far from them the oval lies (degrees), feet and tops (km), how strong.
const KNOWN = {
  Earth: { gas: 'oxygen', at: [80.8, -72.8], oval: 18.6, high: [98, 420], much: 1 },
  Jupiter: { gas: 'hydrogen', at: [79.7, 159], oval: 15.5, high: [300, 1900], much: 1.25 },
  Saturn: { gas: 'hydrogen', at: [89.9, 0], oval: 14, high: [700, 2400], much: 0.6 },
  Uranus: { gas: 'hydrogen', at: [31.4, 60], oval: 17, high: [500, 1500], much: 0.3 },
  Neptune: { gas: 'hydrogen', at: [43, 72], oval: 19, high: [500, 1500], much: 0.25 },
  Ganymede: { gas: 'thin', at: [86, 20], oval: 38, high: [20, 170], much: 0.16, even: true },
  // No field of its own, only magnetized old crust in the south: small arcs over that, and a glow.
  Mars: { gas: 'dioxide', at: [-52, 178], oval: 13, high: [60, 150], much: 0.13, one: true, even: true },
};
/** What auroras a world has, or null. Known ones as measured; the rest from what its air would be, how near its star is, and whether it turns fast enough to have a field. */
export function auroraOf(b, sys) {
  if (b.lights !== undefined) return b.lights; if (!b || b.craft || b.lump || b.mini) return b.lights = null; const own = KNOWN[b.name]; if (own && (b.name !== 'Earth' || b.map === 'earth')) return b.lights = own;
  if (!(b.T > 0) || !b.deep && !(b.sky?.[3] > 0) || b.name === 'Venus' || b.name === 'Titan' || b.name === 'Triton' || b.parent) return b.lights = null;
  const next = rng((b.seed ?? 7) * 911 + 31); next(); const R = b.km / 6371, c = b.chem; if (c && !(c.field > 0.08 && c.glow) || !c && next() > 0.7) return b.lights = null;      // no field, or no air, no aurora
  const star = sys?.star?.facts?.T ?? 5700, near = Math.max(0.4, Math.min(2, (b.T / 288) ** 0.7 * (star < 3900 ? 1.35 : 1))), gas = c?.glow ?? (b.deep ? 'hydrogen' : 'nitrogen'), strong = c ? Math.min(1.25, 0.45 + (c.field || 0)) : 1, k = b.deep ? 3 : Math.max(0.6, Math.min(1.8, 1 / Math.sqrt(R)));
  return b.lights = { gas, at: [90 - 38 * next() ** 2, next() * 360 - 180], oval: 12 + 16 * next() * Math.min(1.3, near), high: [98 * k, (260 + 260 * next()) * k], much: strong * (gas === 'dioxide' ? 0.5 : 0.95) * near * (0.6 + 0.6 * next()), guess: true };
}
export const auroraSay = b => { const a = b.lights; return a ? GLOWS[a.gas].say : ''; };

