// What a star is like, worked out from what can be measured from Earth: its brightness,
// distance, color and spectrum.
const SUN_KM = 695700, SUN_T = 5772;
export const PC_LY = 3.26156, PC_KM = 3.0857e13;

// Effective temperature by spectral class (Pecaut & Mamajek 2013; giants from van Belle 1999).
const DWARF = { O: [44900, 41000, 38000, 36500, 34500, 33300], B: [31400, 26000, 20600, 17000, 16400, 15700, 14500, 14000, 12300, 10700],
  A: [9700, 9300, 8800, 8600, 8250, 8100, 7910, 7760, 7590, 7400], F: [7220, 7020, 6820, 6750, 6670, 6550, 6350, 6280, 6180, 6050],
  G: [5930, 5860, 5770, 5720, 5680, 5660, 5600, 5550, 5480, 5380], K: [5270, 5170, 5100, 4830, 4600, 4440, 4300, 4100, 3990, 3930],
  M: [3850, 3660, 3560, 3430, 3210, 3060, 2810, 2680, 2570, 2380] };
const GIANT = { G: [5500, 5350, 5250, 5180, 5100, 5010, 4960, 4910, 4870, 4800], K: [4750, 4600, 4450, 4250, 4080, 3950, 3930, 3910, 3890, 3870],
  M: [3820, 3780, 3700, 3600, 3500, 3400, 3270, 3130, 2900, 2700] };

// Measured directly (interferometry, binaries): [radius ☉, temperature K, mass ☉]
const KNOWN = {
  32349: [1.711, 9845, 2.06], 30438: [71, 7400, 8], 69673: [25.4, 4286, 1.08], 71683: [1.217, 5790, 1.08], 71681: [0.859, 5260, 0.91],
  91262: [2.5, 9602, 2.1], 24608: [12, 4970, 2.57], 24436: [78.9, 12100, 21], 37279: [2.05, 6530, 1.5], 7588: [9, 14500, 6.4],
  27989: [764, 3600, 16.5], 97649: [1.79, 7670, 1.86], 60718: [7.3, 24000, 15], 21421: [45.1, 3900, 1.16], 65474: [7.47, 25300, 11.4],
  80763: [680, 3660, 12], 37826: [9.06, 4586, 1.9], 113368: [1.84, 8590, 1.92], 102098: [203, 8525, 19], 49669: [4.2, 11600, 3.8],
  11767: [46, 6015, 5.1], 25336: [5.75, 21800, 7.7], 70890: [0.154, 3040, 0.122], 87937: [0.187, 3195, 0.162], 16537: [0.735, 5084, 0.82],
  8102: [0.793, 5344, 0.78], 104214: [0.665, 4526, 0.7], 104217: [0.595, 4077, 0.63], 14576: [2.73, 13000, 3.17], 10826: [370, 3100, 1.2],
};

const poly = (c, x) => c.reduceRight((s, k) => s * x + k, 0);
/** Bolometric correction in V (Flower 1996, as corrected by Torres 2010). */
function bolometric(T) {
  const x = Math.log10(Math.max(2700, Math.min(50000, T)));
  return x < 3.7 ? poly([-19053.7291496456, 15514.4866764412, -4212.78819301717, 381.476328422343], x)
    : x < 3.9 ? poly([-37051.0203809015, 38567.2629965804, -15065.1486316025, 2617.24637119416, -170.623810323864], x)
    : poly([-118115.450538963, 137145.973583929, -63623.3812100225, 14741.2923562646, -1705.87278406872, 78.8731721804990], x);
}
export function temperature(bv, spectrum = '') {
  const m = spectrum.match(/([OBAFGKM])(\d)?/);
  const lum = /I[ab]|II|Ib/.test(spectrum) || /III/.test(spectrum);
  // The spectrum decides for cool and hot stars, where color stops changing; otherwise color
  // does, unless dust has reddened it far away from its class.
  const byColor = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  if (!m) return byColor;
  const table = (lum && GIANT[m[1]]) || DWARF[m[1]];
  return table[Math.min(table.length - 1, m[2] === undefined ? 5 : +m[2])];
}

/** s: { hip, mag, bv, dist (pc), spect, teff } */
export function describe(s) {
  if (s.kind === 'sun') return finish(1, SUN_T, 1, 1, 'G2V', false);
  const spect = s.spect || '';
  // Stars with planets have been weighed and measured with care.
  const own = s.host?.s, known = KNOWN[s.hip] ?? (own?.[0] && own[1] ? [own[1], own[0], own[2] ?? Math.max(0.08, own[1] > 4 ? 1.4 : own[1])] : null);
  const T = known ? known[1] : s.teff || temperature(s.bv, spect);
  const far = !(s.dist > 0) || s.dist > 9e4;
  const dist = far ? 500 : s.dist;
  const absolute = s.mag - 5 * Math.log10(dist / 10);
  const white = /^D/.test(spect);
  let L = Math.pow(10, -0.4 * (absolute + bolometric(T) - 4.74));
  let R = known ? known[0] : Math.sqrt(L) * (SUN_T / T) ** 2;
  if (known) L = R * R * (T / SUN_T) ** 4;
  const giant = R > 4 && T < 7000, vast = R > 40;
  const M = known ? known[2] : white ? 0.6 : vast ? Math.max(1.2, Math.min(25, Math.pow(L, 0.25))) : giant ? 1.4
    : Math.max(0.08, Math.min(60, L < 0.03 ? Math.pow(L / 0.23, 1 / 2.3) : Math.pow(L, 1 / 3.7)));
  return finish(R, T, L, M, spect, far, !!known);
}
function finish(R, T, L, M, spect, far, measured = true) {
  const g = M / (R * R);
  // Convection cells are a few pressure scale heights wide, which goes as T/g.
  // The largest giants boil in a handful of enormous cells.
  const cellKm = 1400 * (T / SUN_T) / g * (R > 40 ? 2.2 : 1);
  const perRadius = Math.max(4.5, Math.min(2600, R * SUN_KM / cellKm));
  return { R, T, L, M, g, spect, far, measured, km: R * SUN_KM, cellKm: R * SUN_KM / perRadius, perRadius,
    convective: T < 7500 ? 1 : T < 10500 ? 1 - (T - 7500) / 3000 * 0.55 : 0.45 };
}

/** Linear RGB of a black body, brightest channel 1 (Planck integrated on the sRGB primaries' eyes' response). */
export function blackbody(T) {
  // Krystek's chromaticity fit, then xyY → linear sRGB.
  const u = (0.860117757 + 1.54118254e-4 * T + 1.28641212e-7 * T * T) / (1 + 8.42420235e-4 * T + 7.08145163e-7 * T * T);
  const v = (0.317398726 + 4.22806245e-5 * T + 4.20481691e-8 * T * T) / (1 - 2.89741816e-5 * T + 1.61456053e-7 * T * T);
  const x = 3 * u / (2 * u - 8 * v + 4), y = 2 * v / (2 * u - 8 * v + 4), X = x / y, Z = (1 - x - y) / y;
  const rgb = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map(c => Math.max(c, 0.004));
  const m = Math.max(...rgb);
  return rgb.map(c => c / m);
}
