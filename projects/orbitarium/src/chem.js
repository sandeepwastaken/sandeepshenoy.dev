// What worlds are made of, and all that follows from it. A planet starts with what its star had to give and with how far
// out it formed. Its pull and its star's glare decide which gases it can keep. Those decide how warm its ground is and
// how hard the air presses on it, and that decides what lies there as ice, as sea, or boils away. Every color is worked
// out from what the stuff really does to light: what it swallows, what it scatters.
import { rng } from './engine.js?v=c5f6e576e7';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), hex = h => [0, 2, 4].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const mark = (s, k) => [...s].reduce((h, c) => (Math.imul(h, k) + c.charCodeAt(0)) | 0, 9) >>> 1;

/* m: weight of a molecule. ray: how strongly it scatters light, against nitrogen. eats: what it swallows of red, green, blue. */
export const GASES = {
  H2: { name: 'hydrogen', m: 2, ray: 0.23 }, He: { name: 'helium', m: 4, ray: 0.014 }, N2: { name: 'nitrogen', m: 28, ray: 1 }, O2: { name: 'oxygen', m: 32, ray: 0.86, eats: [0.012, 0.004, 0] }, CO2: { name: 'carbon dioxide', m: 44, ray: 2.5 }, CO: { name: 'carbon monoxide', m: 28, ray: 1.2 },
  H2O: { name: 'water vapor', m: 18, ray: 0.7 }, CH4: { name: 'methane', m: 16, ray: 2.1, eats: [1.5, 0.24, 0.02] }, NH3: { name: 'ammonia', m: 17, ray: 1.4, eats: [0.18, 0.03, 0.02] }, SO2: { name: 'sulfur dioxide', m: 64, ray: 3.8, eats: [0, 0.05, 0.7] }, H2S: { name: 'hydrogen sulfide', m: 34, ray: 3.2 }, Ar: { name: 'argon', m: 40, ray: 0.87 }, Ne: { name: 'neon', m: 20, ray: 0.05 },
  NO2: { name: 'nitrogen dioxide', m: 46, ray: 1, eats: [2, 60, 260] }, Na: { name: 'sodium', m: 23, ray: 1, eats: [0.5, 90, 4] }, K: { name: 'potassium', m: 39, ray: 1, eats: [40, 2, 1] }, SiO: { name: 'rock vapor', m: 44, ray: 1.5, eats: [0, 0.2, 1.2] }, Fe: { name: 'iron vapor', m: 56, ray: 1.4, eats: [0.1, 0.5, 1.5] }, TiO: { name: 'titanium oxide', m: 64, ray: 1.5, eats: [60, 25, 8] },
};
/* What can lie on the ground as a sea: where it freezes (K), the least pressure at which it can be liquid (bar), where it boils under one bar, and where liquid and gas become one. */
export const LIQUIDS = {
  water: { gas: 'H2O', melts: 273.15, least: 0.0061, boils: 373.1, end: [647, 221], rain: 'water', snow: 'snow' }, ammonia: { gas: 'NH3', name: 'ammonia and water', melts: 176, least: 0.004, boils: 239.8, end: [405, 113], rain: 'ammonia', snow: 'snow' }, methane: { gas: 'CH4', name: 'methane and ethane', melts: 88, least: 0.09, boils: 111.7, end: [190.6, 46], rain: 'methane', snow: 'methane' },
  nitrogen: { gas: 'N2', melts: 63.2, least: 0.125, boils: 77.4, end: [126.2, 34], rain: 'nitrogen', snow: 'frost' }, dioxide: { gas: 'CO2', name: 'carbon dioxide', melts: 216.6, least: 5.18, boils: 216.7, end: [304.1, 73.8], rain: 'dioxide', snow: 'dryice' }, brimstone: { gas: 'SO2', name: 'sulfur dioxide', melts: 197.6, least: 0.0167, boils: 263, end: [430.6, 78.8], rain: 'brimstone', snow: 'sulfur' },
  sulfur: { gas: 'S', name: 'molten sulfur', melts: 388, least: 2e-5, boils: 717.8, end: [1314, 207], rain: 'sulfur', snow: 'sulfur' }, rock: { gas: 'SiO', name: 'molten rock', melts: 1400, least: 1e-9, boils: 2600, end: [5400, 1300], rain: 'iron', snow: 'iron' },
};
/** Where a liquid boils under a given pressure. In thin air water boils in the cold, under heavy air it stays liquid far past 100 °C (Clausius and Clapeyron). */
export function boilsAt(l, P) { const L = LIQUIDS[l]; if (P <= L.least) return L.melts; if (P >= L.end[1]) return L.end[0]; const [T0, P0, T1, P1] = P < 1.013 && L.boils > L.melts + 1 ? [L.melts, L.least, L.boils, 1.013] : L.boils > L.melts + 1 ? [L.boils, 1.013, ...L.end] : [L.melts, L.least, ...L.end], x = Math.log(P / P0) / Math.log(P1 / P0); return 1 / (1 / T0 + (1 / T1 - 1 / T0) * x); }
/** How hard its vapor presses at some warmth. */
export function vapor(l, T) { let a = 1e-9, b = LIQUIDS[l].end[1]; if (T >= LIQUIDS[l].end[0]) return b; for (let i = 0; i < 30; i++) { const m = Math.sqrt(a * b); if (boilsAt(l, m) < T) a = m; else b = m; } return T < LIQUIDS[l].melts ? LIQUIDS[l].least * Math.exp(-6100 * (LIQUIDS[l].melts / 273) * (1 / T - 1 / LIQUIDS[l].melts)) : a; }

/* What makes a sea its color: how much red, green and blue it swallows in a meter, how much it throws back. */
const PURE = { water: [[0.28, 0.055, 0.0098], [0.0006, 0.001, 0.0022]], ammonia: [[0.2, 0.05, 0.012], [0.0007, 0.0012, 0.0025]], methane: [[0.34, 0.1, 0.05], [0.0004, 0.0007, 0.0014]], nitrogen: [[0.012, 0.007, 0.005], [0.0004, 0.0008, 0.0018]], dioxide: [[0.03, 0.012, 0.008], [0.0006, 0.0012, 0.0026]], brimstone: [[0.02, 0.02, 0.07], [0.0006, 0.0011, 0.002]], sulfur: [[0.02, 0.5, 4], [0.02, 0.016, 0.01]] };
const SOLUTES = {
  iron: { say: 'dissolved iron', word: 'green', a: [0.35, 0.035, 0.5], b: [0.011, 0.02, 0.012] }, rust: { say: 'iron rust', word: 'rust-red', a: [0.05, 1.7, 3.8], b: [0.11, 0.05, 0.03] }, flour: { say: 'rock ground fine by glaciers', word: 'milky turquoise', a: [0.12, 0.02, 0.03], b: [0.05, 0.062, 0.06] }, retinal: { say: 'microbes that catch light with retinal', word: 'purple', a: [0.05, 0.95, 0.12], b: [0.026, 0.02, 0.034] },
  algae: { say: 'something like algae', word: 'olive', a: [0.18, 0.05, 0.5], b: [0.014, 0.018, 0.01] }, tar: { say: 'tar that falls from the haze', word: 'black', a: [1.2, 2.2, 3.6], b: [0.006, 0.005, 0.004] }, amber: { say: 'tar that falls from the haze', word: 'amber', a: [0.1, 0.5, 1.9], b: [0.012, 0.01, 0.006] }, colloid: { say: 'specks of sulfur', word: 'pale yellow-green', a: [0.12, 0.03, 0.34], b: [0.05, 0.058, 0.044] }, copper: { say: 'dissolved copper', word: 'bright blue-green', a: [2.4, 0.1, 0.11], b: [0.016, 0.022, 0.024] }, salt: { say: '', word: '', a: [0, 0, 0], b: [0, 0, 0] }, bubbles: { say: 'the bubbles in it', word: 'white', a: [0, 0, 0], b: [0.05, 0.055, 0.06] },
};
/** The color of a sea from above: deep, and over a few meters of pale bottom. */
export function seaColor(l, solutes, T = 288) {
  const p = PURE[l] ?? PURE.water, a = [...p[0]], b = [...p[1]]; for (const s of solutes) for (let i = 0; i < 3; i++) { a[i] += SOLUTES[s].a[i]; b[i] += SOLUTES[s].b[i]; } if (l === 'sulfur') { const k = clamp((T - 400) / 90); a[1] += 5 * k; a[0] += 0.35 * k; }      // sulfur melts yellow and turns dark red as it warms
  const deep = a.map((v, i) => 0.36 * b[i] / (v + b[i]) + [0.0035, 0.005, 0.0055][i]), shelf = a.map((v, i) => { const t = Math.exp(-7 * (v + b[i] * 0.5)); return clamp(deep[i] * (1 - t) + [0.36, 0.34, 0.28][i] * t * 0.95, 0.003, 0.8); }); return { deep, shelf };
}

/* Two seas on one world. Most liquids cannot share one: where methane is liquid, water is frozen as hard as rock. These can.
   by: 'float' where they will not mix, like oil and water, and each fills basins of its own; 'cold' where one keeps to the warm parts and the other to the cold. */
export const PAIRS = [['water', 'dioxide', 'float', 'Under this much air carbon dioxide turns liquid, and it does not mix with water'], ['water', 'brimstone', 'float', 'Sulfur dioxide is heavier than water and hardly mixes with it'], ['water', 'sulfur', 'float', 'Heavy air keeps water liquid where sulfur melts, and the two do not mix'], ['water', 'ammonia', 'cold', 'Ammonia keeps water from freezing, so the cold parts have seas too'], ['ammonia', 'methane', 'float', 'Heavy air keeps methane liquid this warm, and like oil it does not mix'], ['methane', 'nitrogen', 'float', 'In such cold, nitrogen and the oily methane part ways']];
/** Whether some world could have seas of all these at once. */
export const share = l => { const s = [...new Set(l)]; return s.length < 2 || s.length === 2 && PAIRS.some(p => s.includes(p[0]) && s.includes(p[1])); };
export const seasOf = c => [c?.liquid, c?.mate?.liquid].filter(Boolean);

/* Bare ground, by what it is. */
const GROUND = { basalt: ['basalt', '3f3e40'], gabbro: ['dark volcanic rock', '54555a'], rust: ['iron rust', '8c4c28'], ochre: ['rusty clay', 'b5874c'], salt: ['salt', 'd8d0c0'], clay: ['clay', 'a99272'], grey: ['gray-green clay, never rusted', '6f7768'], olivine: ['olivine', '757a52'], feldspar: ['pale feldspar', '9a948a'], graphite: ['graphite', '232225'], carbide: ['silicon carbide', '3a4240'], sulfur: ['sulfur', 'c4a545'], lime: ['limestone', 'c9c2ae'], tar: ['frozen tar', '7a4a2a'], ice: ['water ice', 'cdd6dc'], dirty: ['dirty ice', '9aa0a4'], nitro: ['nitrogen frost', 'e2d6cc'], iron: ['iron and slag', '57504c'] };

/** Weight and size of a molecule against what a world can hold: gases whose fast ones outrun its pull leak away for good. */
const keeps = (m, ve, Tx) => ve > 6 * 0.1579 * Math.sqrt(Tx / m);

/**
 * A rocky world. R, M in Earths; T: what starlight alone warms it to (K); star: { T, locked, name }. how: 'wet' to insist on water, 'calm' for the best there is.
 * Everything about it is drawn from its own name, so it is the same whenever it is looked at.
 */
export function rockyChem(R, M, T, star, name, how = '') {
  const d = rng(mark(name, 43)), home = rng(mark(name.replace(/ ?(?:[b-p]|\.0\d|[IVXL]+| [IVX]+)$/, '').replace(/ [b-p]$/, ''), 29)); d(); d(); home(); home();
  const bell = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.28318 * r()), ratio = 0.55 + 0.11 * bell(home), metal = clamp(1 + 0.35 * bell(home), 0.25, 2.4), carbon = ratio > 0.83 && T > 190 && !how, g = M / R ** 2, ve = 11.19 * Math.sqrt(M / R), red = star.T < 3900, xuv = red ? 3 : star.T < 5200 ? 1.5 : 1, S = (T / 259) ** 4, hold = (ve / 11.19) ** 4 / (S * xuv), Tx = T * (1.5 + 2.1 * Math.min(1.5, Math.sqrt(S))) * Math.sqrt(xuv);      // the topmost air: far hotter than the ground near a star, hardly at all in the cold
  // How dense it is says how much is iron, and how much water or ice. Where nobody has weighed it, it is guessed from where it formed.
  const plain = Math.max(0.03, M) ** 0.27, dense = star.weighed ? R / plain : 1, icy = T < 190 ? 0.18 + 0.4 * d() : dense > 1.07 ? clamp((dense - 1) * 2.2, 0.08, 0.6) : d() < 0.12 ? 0.05 + 0.2 * d() : 0.0002 + 0.002 * d(), iron = clamp((dense < 0.95 ? 0.33 + (1 - dense) * 2.6 : 0.2 + 0.2 * d()) * (0.7 + 0.3 * metal), 0.08, 0.78) * (1 - icy), redox = clamp(0.5 + 0.28 * bell(d)), wealth = Math.exp(0.9 * bell(d));
  const c = { R, M, g, T, iron, icy, carbon, ratio, metal, air: [], P: 0, Ts: T, solutes: [], ground: [], tags: [], frost: null }, has = {}, gas = (k, p) => { if (p > 0 && (how && how !== 'bare' || keeps(GASES[k].m, ve, Tx))) has[k] = (has[k] ?? 0) + p; };
  let liquid = null, sea = 0, life = false, boil = false, fluid = '';
  const bare = how === 'bare' || !how && (hold < 0.035 || hold < 0.16 && d() < 0.35 || d() < (T > 205 && T < 345 ? 0.16 : 0.3)), lot = d();
  if (T > 1000) {      // the ground itself boils off: a thin air of sodium, oxygen and rock
    const P = 1e-4 * Math.exp((T - 1000) / 210); gas('Na', P * 0.4); gas('K', P * 0.06); gas('O2', P * 0.3); if (T > 1500) { gas('SiO', P * 0.8); gas('Fe', P * 0.2); } fluid = 'rock'; c.molten = true; c.Ts = T * 1.04;
  } else if (bare) { if (T < 60 && hold > 0.02) { gas('N2', 2e-5 * wealth); gas('CH4', 5e-7); } }
  else if (T < 62) { gas('N2', vapor('nitrogen', T + 3)); gas('CH4', 1e-5); gas('CO', 1e-6); c.Ts = T + 3; if (how !== 'wet' && T > 54 && hold > 0.3 && lot < 0.5) { has.N2 = 0.3 + 1.6 * d(); c.Ts = clamp(boilsAt('nitrogen', has.N2) - 1 - 5 * d(), 63.5, 90); fluid = 'nitrogen'; } }
  else if (T < 134) { gas('N2', 0.9 * wealth); gas('CH4', 0.05 * wealth); gas('H2', 0.004); c.haze = 0.55 + 0.6 * d(); c.Ts = T + 8; if (hold > 0.14 && lot < 0.62 && T > 76) { fluid = 'methane'; const P = has.N2 ?? 0; c.Ts = clamp(T + 6, 90, Math.max(91, boilsAt('methane', P) - 1.5)); } }
  else if (T < 205 && how !== 'wet') {
    gas('N2', 0.8 * wealth); gas('CO2', 0.02 * wealth); gas('CH4', redox < 0.45 ? 0.03 * wealth : 0); if (hold > 0.9) gas('H2', 3 * wealth); c.Ts = T + 12 + 10 * d(); if (has.CH4) c.haze = 0.4 * d();
    if (hold > 0.2 && lot < 0.4) { fluid = 'ammonia'; gas('NH3', 0.03); c.Ts = clamp(T + 26 + 16 * d(), 184, 226); if (has.N2 < 0.6) has.N2 = 0.6 + d(); } else if (lot > 0.9 && hold > 0.2) { fluid = 'brimstone'; gas('SO2', 0.25); c.Ts = clamp(T + 34, 200, 240); }
  } else if (T < (how ? 1000 : star.locked ? 312 : 298)) {
    // Neither too hot nor too cold. Rain washes carbon dioxide out of the air, faster where it is warm, and volcanoes give it back: so a wet world
    // keeps itself warm enough for rain, with the more of that gas the farther out it is (Walker, Hays & Kasting 1981).
    const cold = T < 262 && !how && d() < 0.16, thin = !how && hold < 0.2, dry = !how && (thin || lot < 0.2);
    if (thin) { gas('CO2', 0.008 * wealth); gas('N2', 0.0006); gas('Ar', 0.0003); c.Ts = T + 6; if (d() < 0.35) { const P = vapor('water', 276 + 8 * d()); has.CO2 = P * 1.02; c.Ts = Math.max(274.5, T + 9); fluid = 'water'; } }
    else {
      gas('N2', clamp(0.85 * wealth, 0.25, 6)); gas('Ar', 0.009 * wealth);
      if (dry && T > 215 && d() < 0.22) { gas('CO2', 9 + 40 * d()); c.Ts = clamp(T + 20, 219, 296); fluid = 'dioxide'; }
      else if (dry) { gas('CO2', 0.02 * wealth); c.Ts = T + 18 + 14 * d(); }
      else {
        c.Ts = cold ? T + 14 : how ? 286 + 9 * (d() - 0.4) : clamp(286 + (T - 259) * 0.62 + 11 * bell(d), 256, 338); const warm = Math.max(0, c.Ts - T - 33); gas('CO2', cold ? 3e-4 : 4e-4 * Math.exp(warm / 4.4)); fluid = 'water';
        life = how === 'calm' || !cold && c.Ts > 266 && c.Ts < 324 && d() < 0.5; if (redox < 0.36 && !life) { gas('CH4', 0.004 + 0.05 * d()); gas('CO', 0.01); if (hold > 2.2 && T < 250) gas('H2', 2 * wealth); c.haze = has.CH4 / Math.max(has.CO2 ?? 0, 1e-4) > 0.1 ? 0.25 + 0.5 * d() : 0; }
        if (life) { gas('O2', 0.09 + 0.28 * d() ** 1.4); gas('CH4', 2e-6); has.CO2 = Math.min(has.CO2 ?? 0, 0.9); } else if (red && d() < 0.16) { gas('O2', 0.2 + 2 * d()); c.stale = true; }      // a dim red star's glare splits water; the hydrogen flees and the oxygen stays
        if (!life && d() < 0.18 * metal) gas('SO2', 0.0008 + 0.004 * d());
      }
    }
  } else if (how === 'wet' || T < 640 && hold > 0.12 && lot < (T < 345 ? 0.34 : 0.14)) {      // seas under heavy air, far hotter than 100 °C, or right at the point of boiling
    c.Ts = clamp(T + 45 + 50 * d(), 335, 560); boil = d() < 0.4; const P = vapor('water', c.Ts); gas('H2O', P * (boil ? 0.9 : 0.55)); const need = boil ? P * 0.1 : P * 0.9 + 1.5; gas('N2', need * 0.4); has.CO2 = (has.CO2 ?? 0) + need * 0.6; fluid = 'water';
  } else if (T < 700 && T > 372 && lot > 0.82) { gas('SO2', 0.12 * wealth); gas('N2', 0.3 * wealth); gas('CO2', 0.2 * wealth); c.Ts = clamp(T + 14, 390, 700); fluid = 'sulfur'; }
  else if (T > 262 && hold > 0.14 && lot > 0.3) {      // the seas boiled long ago, and all the carbon is in the air
    gas('CO2', 12 + 90 * d()); gas('N2', 2 * wealth); gas('SO2', 0.02 * wealth); c.Ts = T + 180 + 260 * d(); c.stew = true;
  } else { gas('CO2', 0.003); }
  // Now and then there is a second liquid. Drawn from dice of its own, so that every other world stays as it was.
  const two = rng(mark(name, 83)); two(); const x = two(), y = two(); let mate = '';
  if (!how && !boil && !life && hold > 0.3 && fluid === 'water' && c.Ts > 268) {
    if (c.Ts > 392) { if (x < 0.5) mate = 'sulfur'; }
    else if (x < 0.13 && T < 290) { mate = 'dioxide'; c.Ts = clamp(c.Ts, Math.max(275, T + 4), 298); has.CO2 = vapor('dioxide', c.Ts) * 1.02; delete has.SO2; }
    else if (x >= 0.13 && x < 0.26 && T < 308) { mate = 'brimstone'; c.Ts = clamp(c.Ts, Math.max(275, T + 4), 318); has.SO2 = vapor('brimstone', c.Ts) * 1.02; delete has.O2; }
    else if (x >= 0.26 && x < 0.5 && c.Ts < 300 && T < 270) { mate = 'ammonia'; c.Ts = 274 + 10 * y; has.NH3 = 0.04 + 0.05 * y; has.CO2 = Math.min(has.CO2 ?? 0, 3e-4); has.N2 = Math.min(has.N2 ?? 1, 1.4); delete has.SO2; delete has.O2; c.stale = false; }
  } else if (!how && fluid === 'ammonia' && hold > 0.3 && x < 0.3 && T < 176) { mate = 'methane'; c.Ts = 178 + 9 * y; has.CH4 = vapor('methane', c.Ts) * 1.02; c.haze = 0.3 + 0.3 * y; }
  else if (!how && fluid === 'methane' && hold > 0.2 && x < 0.3 && T < 90) { mate = 'nitrogen'; c.Ts = 90.5 + 7 * y; has.N2 = vapor('nitrogen', c.Ts) * 1.03; }
  if (T < 1000) for (const k of ['CO2', 'SO2']) if (has[k]) { const l = k === 'CO2' ? 'dioxide' : 'brimstone', most = vapor(l, c.Ts) * 0.98; if (fluid !== l && mate !== l && has[k] > most) { has[k] = most; c.frosty = k; } }      // what the cold will not let float lies on the ground
  if (fluid === 'water' && !boil && c.Ts < 335) gas('H2O', vapor('water', c.Ts) * 0.55); let P = Object.values(has).reduce((a, b) => a + b, 0);
  if (fluid && fluid !== 'rock') { let hot = boilsAt(fluid, P); if (P < LIQUIDS[fluid].least) fluid = ''; else { if (c.Ts > hot + 0.5) { c.Ts = hot; boil = true; } else if (hot - c.Ts < 2.5) boil = true; c.boils = hot; c.melts = LIQUIDS[fluid].melts; } }
  // How much of it there is.
  if (fluid && fluid !== 'rock') { liquid = fluid; const k = d(); sea = fluid === 'water' ? c.icy > 0.03 && !how ? 1 : k < 0.13 && !life && !how ? 1 : k < 0.32 && !life && !how ? 0.05 + 0.2 * d() : 0.34 + 0.5 * d() : fluid === 'methane' ? 0.08 + 0.55 * d() : fluid === 'sulfur' ? 0.08 + 0.4 * d() : 0.1 + 0.6 * d(); if (hold < 0.2) sea = Math.min(sea, 0.12); }
  if (life && (sea > 0.95 || boil || P > 60)) life = false;
  if (mate && (fluid !== liquid || !liquid || boil)) mate = ''; if (mate) sea = clamp(sea, 0.3, 0.8);
  c.P = P; c.liquid = liquid; c.sea = sea; c.life = life; c.boil = boil && !!liquid; const total = P || 1, mean = P ? Object.entries(has).reduce((a, [k, p]) => a + p * GASES[k].m, 0) / total : 28; c.mean = mean; c.H = P ? 8.314 * c.Ts / (mean / 1000 * 9.81 * g) / 1000 : 0;      // how high one climbs until the air has thinned to a third, km
  c.air = Object.entries(has).map(([k, p]) => [k, p / total]).filter(x => x[1] > 1e-7).sort((a, b) => b[1] - a[1]); const part = k => has[k] ?? 0, share = k => part(k) / total;
  // Ice: everywhere when the air is too cold for the sea, at the poles when it is not.
  const melts = liquid ? c.melts - (liquid === 'water' ? 2 : 0) : 273, water = !liquid || liquid === 'water'; c.ice = !P && T < 190 ? 0 : liquid ? clamp(((melts + 19 - c.Ts) / 34), 0, 1.5) * (liquid === 'water' ? 1 : liquid === 'methane' || liquid === 'nitrogen' ? 0.25 : 0.5) : c.Ts < 268 && T > 190 && c.icy > 0.0008 ? clamp((285 - c.Ts) / 120) : 0; if (life) c.ice = Math.min(c.ice, 0.22); c.frozen = !!liquid && c.ice > 0.93; if (boil) c.ice = 0;
  // What is in the water. Iron dissolves only where there is no oxygen; with oxygen it rusts, and sinks or hangs there red.
  if (liquid === 'water') { const k = d(), w = d(); c.solutes.push(c.haze > 0.45 ? 'tar' : life ? k < 0.3 ? 'algae' : k < 0.5 && c.ice > 0.1 ? 'flour' : 'salt' : part('O2') > 0.05 ? k < 0.6 ? 'rust' : 'salt' : part('SO2') > 0 ? k < 0.65 ? 'colloid' : 'copper' : k < 0.42 ? 'iron' : k < 0.6 && c.Ts < 330 ? 'retinal' : c.ice > 0.12 && w < 0.7 ? 'flour' : 'salt'); }
  if (liquid === 'methane') c.solutes.push(c.haze > 0.7 ? 'tar' : 'amber'); if (liquid === 'ammonia' && c.haze > 0.25) c.solutes.push('amber'); if (liquid === 'brimstone') c.solutes.push('colloid');
  if (liquid) { const s = seaColor(liquid, c.solutes, c.Ts); c.deep = s.deep; c.shelf = s.shelf; c.word = c.frozen ? 'frozen over' : liquid === 'sulfur' ? c.Ts < 432 ? 'yellow' : 'dark red' : SOLUTES[c.solutes.find(x => SOLUTES[x].word)]?.word ?? (liquid === 'water' || liquid === 'ammonia' ? 'blue' : 'clear'); }
  if (mate && !c.frozen) {
    // Tar dissolves in ammonia but hardly in liquid methane, so of those two only the first is stained.
    if (mate === 'methane' && !c.solutes.length) { c.solutes = ['amber']; const k = seaColor(liquid, c.solutes, c.Ts); c.deep = k.deep; c.shelf = k.shelf; c.word = SOLUTES.amber.word; }
    const s = mate === 'ammonia' ? y < 0.5 ? ['amber'] : [] : mate === 'brimstone' && !c.solutes.includes('colloid') ? ['colloid'] : [], tone = seaColor(mate, s, c.Ts), P_ = PAIRS.find(p => p.includes(liquid) && p.includes(mate));
    c.mate = { liquid: mate, solutes: s, ...tone, by: P_[2], why: P_[3], share: 0.32 + 0.3 * two(), word: mate === 'sulfur' ? c.Ts < 432 ? 'yellow' : 'dark red' : SOLUTES[s[0]]?.word ?? (mate === 'ammonia' ? 'blue' : 'clear') };
  }
  // The ground. Oxygen rusts it, water turns it to clay, dried seas leave salt, carbon-rich stars make worlds of graphite.
  const pick = list => { const l = list.filter(x => x[0] > 0); let t = d() * l.reduce((a, x) => a + x[0], 0); for (const x of l) if ((t -= x[0]) <= 0) return x[1]; return l.at(-1)[1]; }, rusts = part('O2') > 0.02 || !bare && redox > 0.6 && T < 700, wetish = liquid === 'water';
  const list = c.molten ? [[3, 'basalt'], [1, iron > 0.5 ? 'iron' : 'gabbro']] : carbon ? [[3, 'graphite'], [2, 'carbide']] : c.haze && T < 134 ? [[3, 'tar'], [1, 'dirty']] : T < 62 ? [[2, 'nitro'], [2, 'dirty'], [1, 'tar']] : T < 205 && !wetish ? [[3, 'ice'], [2, 'dirty'], [0.5, 'tar']] : liquid === 'sulfur' ? [[3, 'sulfur'], [1, 'basalt']] : bare ? [[2, 'basalt'], [1.6, 'gabbro'], [1, 'feldspar'], [T > 400 ? 1.4 : 0.5, 'olivine'], [iron > 0.45 ? 3 : 0, 'iron']] : [[rusts ? 3 : 0, 'rust'], [rusts && wetish ? 2 : 0, 'ochre'], [rusts ? 0 : 1.6, 'grey'], [1.3, 'basalt'], [wetish ? 1.2 : 0.3, 'clay'], [sea < 0.3 && c.icy > 0.0008 ? 1.2 : 0.2, 'salt'], [0.6, 'gabbro'], [wetish ? 0.7 : 0, 'lime'], [part('SO2') > 0.002 ? 1 : 0, 'sulfur']];
  const g1 = pick(list), g2 = pick(list); c.ground = [...new Set([g1, g2])]; c.soil = hex(GROUND[g1][1]).map(v => v * (0.86 + 0.28 * d())); c.other = hex(GROUND[g2][1]).map(v => v * (g1 === g2 ? 0.62 : 0.9 + 0.2 * d())); c.frost = T < 62 ? [0.8, 0.74, 0.69] : c.frosty === 'CO2' ? [0.82, 0.82, 0.84] : c.frosty === 'SO2' ? [0.78, 0.74, 0.5] : liquid === 'methane' ? [0.62, 0.5, 0.4] : liquid === 'ammonia' && c.haze ? [0.7, 0.68, 0.62] : null;
  // The sky: air scatters blue light most, the more the more of it there is; what floats or is dissolved in it takes its own share out.
  if (P > 1e-5) {
    const column = P / g * (28.97 / mean), ray = c.air.reduce((a, [k, s]) => a + s * GASES[k].ray, 0), eats = [0, 1, 2].map(i => c.air.reduce((a, [k, s]) => a + s * (GASES[k].eats?.[i] ?? 0), 0) * Math.min(column, 40) * (c.molten ? 3 : 0.55) + (c.haze ?? 0) * [0, 1.45, 2.8][i]), dust = !liquid && T > 190 && P < 0.2 ? 0.6 * Math.sqrt(P / 0.01) * (rusts ? 1 : 0.5) : 0, smog = (c.haze ?? 0) * 0.5;
    const tar = [1, 0.56, 0.2], grit = rusts ? [1, 0.68, 0.42] : [0.9, 0.85, 0.75], glow = [0.036, 0.082, 0.2].map((v, i) => 0.62 * (1 - Math.exp(-(v * column * ray + smog * tar[i] + Math.min(dust, 0.5) * 0.12 * grit[i]) / 0.62)) * Math.exp(-Math.min(eats[i], 5) * 0.8) + 1e-5);
    const most = Math.max(...glow), H = c.H / (R * 6371); c.haze_ = [...glow, clamp(H * 1.2, 0.0005, 0.011)]; c.sky = [...glow.map(v => (v / most) ** (1 / 1.7)), clamp(most / 24, 0.0001, 0.03)];
  }
  // Clouds are whatever the air holds near its dew point. In the thinnest air there are none.
  const [rain, tone, much] = !P || P < 0.003 ? ['', null, 0] : c.molten ? T > 1700 && P > 0.01 ? ['iron', '8a7466', 0.25] : ['', null, 0] : c.stew ? ['acid', 'ead9a0', 1.7] : liquid ? [c.Ts < LIQUIDS[liquid].melts - (liquid === 'water' ? 4 : 0) ? LIQUIDS[liquid].snow : LIQUIDS[liquid].rain, { methane: 'e2b173', sulfur: 'e8d592', brimstone: 'e6e0c0', nitrogen: 'dfe2e8', dioxide: 'e4e8ee', ammonia: 'ddd9cc' }[liquid] ?? (part('SO2') > 0.001 ? 'e3dfc4' : c.haze > 0.3 ? 'd9c4a4' : 'e8e8e8'), (boil ? 0.75 : 0.3) + 0.45 * d() ** 0.7 * (life ? 0.8 : 1)] : c.frosty === 'CO2' ? ['dryice', 'dfe3ea', 0.25 + 0.3 * d()] : T < 134 && c.haze ? ['methane', 'dcae74', 0.5 + 0.4 * d()] : T > 190 && c.icy > 0.0008 ? ['snow', 'e2ddd4', 0.12 + 0.2 * d()] : ['', null, 0]; c.falls = rain; if (tone) c.cloud = { much, tone: hex(tone).map(v => Math.min(0.86, v * 1.04)) };
  // A field to shelter it needs iron that is still liquid, and turning to stir it.
  c.core = coreOf(M, iron, d(), star.locked); c.field = c.core.field;
  c.glow = !P || P < 1e-6 ? '' : c.molten && has.Na ? 'sodium' : part('O2') / total > 0.004 ? 'oxygen' : share('CO2') > 0.55 ? 'dioxide' : share('H2') > 0.4 ? 'hydrogen' : 'nitrogen';
  c.breathe = part('O2') > 0.13 && part('O2') < 0.5 && part('CO2') < 0.01 && part('CO') < 1e-4 && part('SO2') < 1e-5 && P < 4 && c.Ts > 262 && c.Ts < 314;
  if (liquid) c.tags.push('sea-' + liquid); if (c.mate) c.tags.push('sea-' + c.mate.liquid); if (c.boil) c.tags.push('boiling'); if (c.frozen) c.tags.push('frozen'); for (const [k, s] of c.air) if (s > 0.01 || k === 'O2' && s > 0.002 || k === 'SO2' && s > 1e-4 || k === 'CH4' && s > 1e-3) c.tags.push('air-' + k); if (c.breathe) c.tags.push('breathe'); if (carbon) c.tags.push('carbon'); if (c.stew) c.tags.push('stew');
  return c;
}
/** An iron core: how large, and how much of it has set. Small ones cooled through; large ones are slow to. */
function coreOf(M, iron, luck, locked) {
  const wide = clamp(Math.sqrt(iron) * 0.985, 0.12, 0.92), solid = M < 0.015 ? luck < 0.7 ? 1 : 0.6 : M < 0.08 ? 0.35 + 0.6 * luck : M < 0.35 ? luck < 0.55 ? 0 : 0.3 * luck : M < 2.6 ? 0.2 + 0.35 * luck : luck < 0.35 ? 0 : 0.35 + 0.45 * luck, melt = solid < 0.97;
  return { wide, solid, field: !melt ? 0 : clamp(M ** 0.4 * (1 - solid) * (locked ? 0.35 : 1) * (0.5 + luck)) };
}

/** A world wrapped in deep gas. */
export function giantChem(R, M, T, star, name) {
  const d = rng(mark(name, 47)); d(); d(); const small = R < 5.5, heavy = M ?? (R < 9 ? 2.7 * R ** 1.3 : 318), wrap = small ? clamp(0.005 * (R / 2) ** 3.4, 0.003, 0.35) : clamp(1 - 14 / heavy ** 0.62, 0.5, 0.97), Z = small ? 30 + 90 * d() : 2 + 12 * d(), k = Z * 5e-4, cold = clamp((160 - T) / 80), has = { H2: 0.84, He: 0.155 }, put = (g, x) => { if (x > 1e-8) has[g] = x; };
  put('CH4', T < 950 ? k * clamp((1100 - T) / 300) : 0); put('CO', T > 850 ? k * clamp((T - 750) / 300) : 0); put('H2O', T > 170 ? k * 1.4 : 0); put('NH3', T > 110 && T < 800 ? k * 0.22 : 0); put('H2S', T > 200 && T < 900 ? k * 0.05 : 0); put('Na', T > 900 ? 4e-6 * Z : 0); put('K', T > 900 && T < 2200 ? 3e-7 * Z : 0); put('TiO', T > 1900 ? 2e-7 * Z : 0); put('SiO', T > 1500 ? 6e-5 * Z : 0); put('Fe', T > 1900 ? 4e-5 * Z : 0);
  const total = Object.values(has).reduce((a, b) => a + b, 0), clouds = T > 1900 ? 'iron and rock' : T > 1350 ? 'corundum: the stuff of rubies' : T > 850 ? 'glass and rock dust' : T > 420 ? 'salts and zinc sulfide' : T > 260 ? 'water' : T > 110 ? 'ammonia, over ammonium hydrosulfide, over water' : 'methane, over hydrogen sulfide';
  return { deepGas: true, R, M: heavy, T, small, wrap, Z, air: Object.entries(has).map(([g, x]) => [g, x / total]).sort((a, b) => b[1] - a[1]), clouds, hazy: small && T > 120 && T < 900 ? d() : d() * 0.3, field: small ? 0.5 + 0.4 * d() : 1, glow: 'hydrogen', core: { fuzzy: d() < 0.6 }, tags: ['air-H2', ...(has.CH4 ? ['air-CH4'] : []), ...(has.NH3 ? ['air-NH3'] : []), ...(has.H2O && T < 420 ? ['air-H2O'] : [])], cold };
}

/* Our own, as measured. air: shares; P in bar at the ground; layers from the middle out: [name, how far out it reaches, color, state]. */
const A = (s) => s.split(' ').map(x => { const [k, v] = x.split(':'); return [k, +v / 100]; });
export const KNOWN = {
  Mercury: { P: 0, Ts: 440, air: [], thin: 'a trace of sodium, oxygen and helium, torn from the ground', layers: [['Iron core, set', 0.41, 'c9a46a', 'solid'], ['Iron core, liquid', 0.83, 'e08a3c', 'liquid'], ['Rock mantle', 0.985, '7a5a48', 'solid'], ['Crust', 1, '8d8781', 'solid']], ground: 'dark rock, with graphite', field: 'weak: a hundredth of Earth’s' },
  Venus: { P: 92, Ts: 737, air: A('CO2:96.5 N2:3.5 SO2:0.015'), clouds: 'sulfuric acid', layers: [['Iron core, probably liquid', 0.53, 'e08a3c', 'liquid'], ['Rock mantle', 0.99, 'a3512c', 'solid'], ['Basalt crust', 1, '6a5a4c', 'solid']], ground: 'basalt', field: 'none: it turns too slowly' },
  Earth: { P: 1.013, Ts: 288, liquid: 'water', solutes: ['salt'], air: A('N2:78.08 O2:20.95 Ar:0.93 CO2:0.043'), clouds: 'water', breathe: true, layers: [['Inner core: solid iron and nickel', 0.191, 'fff0c0', 'solid'], ['Outer core: liquid iron', 0.546, 'f29a3a', 'liquid'], ['Rock mantle', 0.994, 'a8472a', 'solid, but it creeps'], ['Crust and seas', 1, '5d7d92', 'solid']], ground: 'granite, basalt, clay', field: 'strong: made by the liquid iron' },
  Mars: { P: 0.006, Ts: 210, air: A('CO2:95 N2:2.8 Ar:2 O2:0.17 CO:0.07'), clouds: 'water ice and dry ice', layers: [['Iron and sulfur core, liquid', 0.49, 'e8a04c', 'liquid'], ['Rock mantle', 0.985, '8d4a30', 'solid'], ['Crust', 1, 'b5673f', 'solid']], ground: 'basalt covered in iron rust', field: 'gone: only old rocks still hold some' },
  Moon: { P: 0, Ts: 250, air: [], layers: [['Iron core', 0.21, 'e8a04c', 'liquid around a solid middle'], ['Rock mantle', 0.97, '6e6a66', 'solid'], ['Crust', 1, 'a5a19b', 'solid']], ground: 'feldspar, and basalt in the dark seas', field: 'none' },
  Jupiter: { air: A('H2:89.8 He:10.2 CH4:0.3 NH3:0.026'), clouds: 'ammonia, over ammonium hydrosulfide, over water', layers: [['Rock and ice, dissolved into the hydrogen around', 0.45, 'c99a6a', 'blurred'], ['Hydrogen squeezed into a liquid metal', 0.84, 'b8b4c4', 'liquid metal'], ['Liquid hydrogen', 0.98, '8f7f86', 'liquid'], ['Gas and clouds', 1, 'd8b48c', 'gas']], field: 'the strongest of any planet: 20 times Earth’s at the clouds' },
  Saturn: { air: A('H2:96.3 He:3.25 CH4:0.45 NH3:0.013'), clouds: 'ammonia, over ammonium hydrosulfide, over water', layers: [['Rock and ice, blurred far out', 0.55, 'c99a6a', 'blurred'], ['Liquid metal hydrogen, with helium raining through it', 0.66, 'b8b4c4', 'liquid metal'], ['Liquid hydrogen', 0.97, '9a8a7a', 'liquid'], ['Gas and clouds', 1, 'e2cc98', 'gas']], field: 'a little weaker than Earth’s at the clouds' },
  Uranus: { air: A('H2:82.5 He:15.2 CH4:2.3 H2S:0.0001'), clouds: 'methane, over hydrogen sulfide', layers: [['Rock and iron', 0.2, 'b0805a', 'solid'], ['Water, ammonia and methane, hot and crushed', 0.8, '4a8ea8', 'a dense, conducting fluid'], ['Hydrogen and helium', 1, 'a8dce0', 'gas']], field: 'tipped by 59° and off center' },
  Neptune: { air: A('H2:80 He:19 CH4:1.5'), clouds: 'methane, over hydrogen sulfide', layers: [['Rock and iron', 0.25, 'b0805a', 'solid'], ['Water, ammonia and methane, hot and crushed', 0.82, '3f7fae', 'a dense, conducting fluid'], ['Hydrogen and helium', 1, '9cc8e0', 'gas']], field: 'tipped by 47° and off center' },
  Io: { P: 1e-9, Ts: 110, air: A('SO2:90 Na:3'), layers: [['Iron and iron sulfide core', 0.5, 'e8a04c', 'liquid'], ['Rock mantle, partly molten', 0.98, 'c25a28', 'mush'], ['Sulfur-covered crust', 1, 'd8c05a', 'solid']], ground: 'sulfur and sulfur dioxide frost', field: 'none of its own' },
  Europa: { P: 1e-12, Ts: 102, air: A('O2:100'), layers: [['Iron core', 0.35, 'e8a04c', 'probably liquid'], ['Rock mantle', 0.92, '7a5a48', 'solid'], ['Salt water ocean', 0.985, '2a5f8a', 'liquid'], ['Ice shell', 1, 'dfe8ec', 'solid']], ground: 'water ice, stained by salt', field: 'only what Jupiter stirs up in its ocean' },
  Ganymede: { P: 1e-12, Ts: 110, air: A('O2:100'), layers: [['Iron core', 0.27, 'e8a04c', 'liquid'], ['Rock mantle', 0.65, '7a5a48', 'solid'], ['Ice under high pressure', 0.88, '9ab4c8', 'solid'], ['Salt water ocean', 0.94, '2a5f8a', 'liquid'], ['Ice shell', 1, 'c4c8c8', 'solid']], ground: 'water ice and dark dust', field: 'its own: the only moon that has one' },
  Callisto: { P: 1e-12, Ts: 134, air: A('CO2:100'), layers: [['Rock and ice, never quite separated', 0.94, '7d756c', 'solid'], ['Perhaps an ocean', 0.95, '2a5f8a', 'liquid'], ['Ice and dust', 1, '6b645c', 'solid']], ground: 'dirty water ice', field: 'none' },
  Titan: { P: 1.45, Ts: 94, liquid: 'methane', solutes: ['tar'], air: A('N2:94.2 CH4:5.65 H2:0.1'), clouds: 'methane', layers: [['Rock, soaked in water', 0.8, '7d6a55', 'solid'], ['Ice under high pressure', 0.86, '9ab4c8', 'solid'], ['Water ocean with ammonia', 0.96, '2a5f8a', 'liquid'], ['Ice shell under frozen tar', 1, 'a8743a', 'solid']], ground: 'water ice under grains of tar', field: 'none' },
  Enceladus: { P: 0, Ts: 75, air: A('H2O:97 CO2:1 CH4:0.3'), layers: [['Loose wet rock', 0.74, '7d756c', 'solid'], ['Warm salt ocean', 0.9, '2a5f8a', 'liquid'], ['Ice shell', 1, 'eef4f6', 'solid']], ground: 'fresh water ice', field: 'none' },
  Triton: { P: 1.4e-5, Ts: 38, air: A('N2:99.9 CH4:0.03 CO:0.05'), layers: [['Rock and iron', 0.7, '7a5a48', 'solid'], ['Perhaps an ocean with ammonia', 0.85, '2a5f8a', 'liquid'], ['Water ice under nitrogen frost', 1, 'e2cfc4', 'solid']], ground: 'nitrogen, methane and water ice', field: 'none' },
  Pluto: { P: 1.1e-5, Ts: 44, air: A('N2:99 CH4:0.5 CO:0.05'), layers: [['Rock', 0.72, '7a5a48', 'solid'], ['Perhaps an ocean', 0.83, '2a5f8a', 'liquid'], ['Water ice under nitrogen glaciers', 1, 'd8bfa2', 'solid']], ground: 'nitrogen and methane ice, and red tar', field: 'none' },
};
/** What a world is made of: measured, or worked out when it was drawn. */
export const chemOf = b => b.craft || b.lump || b.mini ? null : KNOWN[b.name] ?? b.chem ?? null;

/** From the middle out: [name, how far out, color, state]. */
export function layersOf(b) {
  const c = chemOf(b); if (!c) return null; if (c.layers) return c.layers; const out = [];
  if (c.deepGas) {
    const heart = c.M * (1 - c.wrap), rc = clamp(heart ** 0.27 / c.R * (c.core.fuzzy && !c.small ? 1.9 : 1.05), 0.08, 0.86);
    if (c.small) { const wet = c.T < 1200 && c.Z > 60; out.push(['Iron core', rc * 0.45, 'e8a04c', 'probably liquid'], [c.T > 700 ? 'Sea of molten rock' : 'Rock', wet ? rc * 0.75 : rc, c.T > 700 ? 'd8551e' : '8d5a40', c.T > 700 ? 'liquid' : 'solid']); if (wet) out.push(['Water, ammonia and methane, hot and crushed', rc, '4a8ea8', 'a dense, conducting fluid']); out.push(['Hydrogen and helium', 1, 'a8c8d8', 'gas']); }
    else { out.push([c.core.fuzzy ? 'Rock and ice, dissolved into the hydrogen around' : 'Rock and ice', rc, 'c99a6a', c.core.fuzzy ? 'blurred' : 'solid']); if (c.M > 60) out.push(['Hydrogen squeezed into a liquid metal', clamp(0.5 + 0.13 * Math.log10(c.M / 40) * 2, rc + 0.05, 0.9), 'b8b4c4', 'liquid metal']); out.push(['Liquid hydrogen', 0.97, '8f7f86', 'liquid'], ['Gas and clouds', 1, 'd8b48c', 'gas']); } return out;
  }
  const k = c.core, body = 1 - 0.36 * Math.min(1, c.icy * 1.5), r = k.wide * body, metal = c.carbon ? 'iron carbide' : 'iron'; if (k.solid > 0.97) out.push([`Core: ${metal}, set through and through`, r, 'c9a46a', 'solid']); else { if (k.solid > 0.05) out.push([`Inner core: solid ${metal}`, r * k.solid, 'fff0c0', 'solid']); out.push([`${k.solid > 0.05 ? 'Outer core' : 'Core'}: liquid ${metal}`, r, 'f29a3a', 'liquid']); }
  const wet = c.icy > 0.03, top = wet ? body : 0.992; out.push(c.carbon ? ['Diamond and silicon carbide', top, '7f97a8', 'solid'] : [c.M > 6 ? 'Rock crushed into dense crystals' : 'Rock mantle', c.molten ? Math.max(0.82, r + (0.997 - r) * 0.45) : top, 'a8472a', 'solid, but it creeps']);
  if (wet) { if (c.icy > 0.1) out.push(['Ice under high pressure', body + (1 - body) * 0.62, '9ab4c8', 'solid, though hot']); if (c.liquid === 'water' && !c.frozen) out.push(['Water ocean', 1, '2a5f8a', c.boil ? 'boiling at the top' : 'liquid']); else out.push(['Water ocean', body + (1 - body) * 0.9, '2a5f8a', c.M > 0.02 ? 'liquid, kept warm from below' : 'perhaps liquid'], ['Ice shell', 1, 'dfe8ec', 'solid']); }
  else if (c.molten) out.push(['Sea of molten rock', 0.997, 'e8641e', 'liquid'], ['Thin black crust', 1, '3a3432', 'solid in places']); else out.push([`Crust: ${GROUND[c.ground[0]]?.[0] ?? 'rock'}`, 1, 'a08a78', 'solid']); return out;
}
const percent = s => s >= 0.995 ? 'nearly all' : s >= 0.1 ? `${Math.round(s * 100)}%` : s >= 0.001 ? `${+(s * 100).toPrecision(1)}%` : 'a trace';
const celsius = T => `${Math.round(T - 273.15).toLocaleString('en-US').replace('-', '−')} °C`, press = P => P >= 10 ? `${Math.round(P).toLocaleString('en-US')} times Earth’s` : P >= 0.095 ? `${+P.toPrecision(2)} × Earth’s` : P >= 1e-4 ? `${+(P * 100).toPrecision(1)}% of Earth’s` : 'almost nothing';
/** Why its sky has the color it has. */
function skySays(c) { const has = k => c.air.find(a => a[0] === k)?.[1] ?? 0; return c.molten ? 'a faint yellow glow of sodium over a black sky' : c.P < 0.003 ? 'the sky is black even by day' : c.haze > 0.25 ? 'orange smog: sunlight knits methane into tar' : c.stew ? 'yellow gloom under clouds of acid' : c.P < 0.05 ? 'a thin dusty sky' : has('SO2') > 0.05 ? 'sulfur dioxide takes the blue out of its sky' : has('CH4') > 0.02 ? 'methane takes the red out of its sky' : c.P > 12 ? 'so thick that the sky is pale all over' : 'blue, as all clear air is'; }
/** All this in lines for the panel: [what, how, why]. */
export function chemStats(b) {
  const c = chemOf(b); if (!c) return []; const out = [], own = !!KNOWN[b.name], air = c.air.filter(a => a[1] > 5e-5).slice(0, 4).map(([k, s], i) => `${i ? GASES[k].name : GASES[k].name[0].toUpperCase() + GASES[k].name.slice(1)} ${percent(s)}`).join(', ');
  if (c.air.length) out.push(['Air', air, c.deepGas || c.P === undefined ? '' : own ? `pressure ${press(c.P)}` : `pressure ${press(c.P)}; ${skySays(c)}`]); else out.push(['Air', 'None', c.thin ?? 'too light, or too near its star, to hold any']);
  if (c.clouds) out.push(['Clouds of', c.clouds, '']); else if (c.falls) out.push(['Clouds of', { water: 'water', snow: 'water ice', methane: 'methane', acid: 'sulfuric acid', sulfur: 'sulfur', ammonia: 'ammonia and water', nitrogen: 'nitrogen', dioxide: 'carbon dioxide', brimstone: 'sulfur dioxide', dryice: 'dry ice', iron: 'iron and rock', frost: 'nitrogen frost' }[c.falls] ?? c.falls, '']);
  if (!own && c.Ts && !c.deepGas) out.push(['Ground', celsius(c.Ts), c.Ts - c.T > 4 ? `${Math.round(c.Ts - c.T)} °C of that is its air keeping it warm` : '']);
  if (c.liquid && !own) { const L = LIQUIDS[c.liquid], s = c.solutes.filter(x => SOLUTES[x].say).map(x => SOLUTES[x].say)[0]; out.push([c.frozen ? 'Seas, frozen over' : c.boil ? 'Boiling seas' : 'Seas', L.name ? L.name[0].toUpperCase() + L.name.slice(1) : c.liquid === 'nitrogen' ? 'Nitrogen' : 'Water', `${c.word}${s ? `, from ${s}` : ''}${c.boil ? ', white with froth' : ''}; here it freezes at ${celsius(c.melts)} and boils at ${celsius(c.boils)}`]); }
  if (c.mate) { const m = c.mate, L = LIQUIDS[m.liquid], s = SOLUTES[m.solutes[0]]?.say, n = L.name ?? m.liquid; out.push(['And seas of', n[0].toUpperCase() + n.slice(1), `${m.word}${s ? `, from ${s}` : ''}. ${m.why}`]); }
  const f = typeof c.field === 'string' ? c.field : c.field > 0.45 ? 'strong: made by its churning inside' : c.field > 0.08 ? 'weak' : 'none: nothing inside is both liquid and stirred'; out.push(['Magnetic field', f[0].toUpperCase() + f.slice(1).split(':')[0], f.split(': ')[1] ?? '']);
  if (c.ground) out.push(['Ground of', Array.isArray(c.ground) ? c.ground.map(g => GROUND[g][0]).join(' and ') : c.ground, c.carbon ? 'its star has more carbon than oxygen' : '']);
  if (!c.deepGas && b.name !== 'Earth') out.push(['Without a suit', c.breathe ? 'you could breathe' : c.Ts > 1000 ? 'you would burn at once' : c.P < 0.063 ? 'you would last some 15 seconds' : c.Ts > 340 ? 'you would be boiled' : c.P > 30 ? 'you would be crushed and poisoned' : c.air.find(a => a[0] === 'O2' && a[1] * c.P > 0.1) ? 'you could breathe, but not for long' : c.Ts < 220 ? 'you would freeze' : 'you would suffocate', c.breathe ? 'the air is close to our own' : '']);
  return out.map(([k, v, s]) => [k, v[0].toUpperCase() + v.slice(1), s]);
}
export const airNames = Object.fromEntries(Object.entries(GASES).map(([k, g]) => [k, g.name]));
/** What a search can ask of a world's chemistry. */
export function chemTags(b) {
  if (b.tags_) return b.tags_; const c = chemOf(b); if (!c) return b.tags_ = new Set(); const t = new Set(c.tags ?? []); if (KNOWN[b.name]) { for (const [k, s] of c.air) if (s > 0.01 || k === 'O2' && c.P > 1e-3 || k === 'CH4' && s > 1e-3 || k === 'SO2' && s > 1e-4 || k === 'NH3') t.add('air-' + k); if (c.liquid) t.add('sea-' + c.liquid); if (c.breathe) t.add('breathe'); if (/^(Earth|Jupiter|Saturn|Uranus|Neptune|Ganymede|Mercury)$/.test(b.name)) t.add('field'); }
  else if (c.field > 0.08) t.add('field'); if (!c.air.length || !c.deepGas && !(c.P > 1e-5)) { t.add('airless'); for (const k of [...t]) if (k.startsWith('air-')) t.delete(k); } const l = layersOf(b) ?? []; if (l.some(x => /ocean/i.test(x[0]) && !/^(boiling|liquid)$/.test(x[3]) || /Salt water ocean|Warm salt ocean|Water ocean with/.test(x[0]))) t.add('hidden'); if (l[0] && /^solid/.test(l[0][3])) t.add('solid'); return b.tags_ = t;
}
