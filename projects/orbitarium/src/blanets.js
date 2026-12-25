// Blanets: worlds born from the dust round a giant black hole, not round a star (Wada, Tsukamoto & Kokubo 2019, 2021).
// Theory says a single hole may keep thousands. Nobody has seen one. The few drawn here are where its faint glow
// would keep a planet neither boiled nor frozen, and where its pull could not tear one apart.
import { rng } from './engine.js?v=86b263817c';

const AU = 149597870.7;
/** The same for a quasar, whose glare would sterilize anything near it, and most likely strip it bare. One quasar in 25 is given
 *  planets here all the same. They are scorched, every one, but for one planet in 10,000 that is somehow mild and green. */
export const QUASAR = { any: 0.04, garden: 0.0001 };
/** hole: { name, mass in Suns, km: its Schwarzschild radius, disc: how far its glowing gas reaches, in the same radii }. A row like those of planets.json, or null. */
export function blanetsOf({ name, mass, km, disc, seed, quasar }) {
  if (!(mass > 1e5)) return null;
  const next = rng(seed * 6151 + 29), bell = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next()); for (let i = 0; i < 3; i++) next();
  if (next() > (quasar ? QUASAR.any : 0.02)) return null;      // exceedingly rare: most holes blow such dust away, or have long since swallowed it
  // Torn apart any closer than this: a rock where the hole's tide beats its own weight (Roche).
  const torn = 2.5 * 6371 * Math.cbrt(mass * 332946) / km, w = []; let r = Math.max(disc * 1.9, torn * 1.3, 34) * (1 + 0.5 * next());
  // How warm the glow leaves a world at a hundred radii: a starved hole gives off about as much light as a few hundred Suns.
  const warm = quasar ? 1500 * Math.exp(0.3 * bell()) : 270 * Math.exp(0.34 * bell());
  for (let i = 2 + Math.floor(next() * 6); i > 0; i--) {
    const garden = quasar && next() < QUASAR.garden, luck = garden ? 0 : next(), R = garden ? 0.85 + 0.4 * next() : luck < 0.62 ? Math.max(0.4, 1.05 * Math.exp(0.35 * bell())) : luck < 0.9 ? 2 + 1.9 * next() : 7 + 6 * next(), a = r * km / AU, T = garden ? 281 + 14 * next() : quasar ? Math.max(720, warm * Math.sqrt(100 / r)) : warm * Math.sqrt(100 / r);
    w.push(['bcdefghij'[w.length], +R.toPrecision(3), +(R < 1.6 ? R ** 3.6 : R < 9 ? 2.7 * R ** 1.3 : 318 * Math.exp(bell() * 0.6)).toPrecision(3), 365.25 * Math.sqrt(a ** 3 / mass), a, 0.02 * next(), null, T, null, -1, garden]); r *= 1.28 + 0.5 * next();
  }
  return { n: name, s: [null, null, mass], w, drawn: true, hole: true, quasar };
}
/** How much slower a clock runs on a circular path r Schwarzschild radii out, as a share. */
export const slowed = r => 1 - Math.sqrt(1 - 1.5 / r);
