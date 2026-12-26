// Weather. Close to a world its clouds stop being a picture and become bodies: a block of billows is walked through ray by ray,
// lit by the sun through its own thickness, over the same map that shows them from space. Below them it rains whatever that
// world's air can rain, and lightning lights them from inside.
import { tune } from './tune.js?v=8fc950e9bc';
import { bind, compileAll, target, FULL_VS } from './gpu.js?v=4347bdabb9';
import { AIR } from './land.js?v=9943d122e7';
import { rng, cross, unit } from './engine.js?v=86b263817c';

const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], fract = x => x - Math.floor(x);
export const PUFF = 96;
/** A block of billows that joins up on every side. R: heaped cells inside larger cells, G: fine torn wisps. */
export function puffs(next) {
  const N = PUFF, out = new Uint8Array(N ** 3 * 2), cells = [5, 11, 23].map(n => ({ n, p: Float32Array.from({ length: n ** 3 * 3 }, next) })), M = 32, r = Float32Array.from({ length: M ** 3 }, next);
  const near = ({ n, p }, x, y, z) => { x *= n; y *= n; z *= n; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let best = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = (((k + c + n) % n) * n * n + ((j + b + n) % n) * n + (i + a + n) % n) * 3, u = i + a + p[q] - x, v = j + b + p[q + 1] - y, w = k + c + p[q + 2] - z, d = u * u + v * v + w * w; if (d < best) best = d; } return Math.sqrt(best); };
  const soft = (x, y, z, F) => { x *= F; y *= F; z *= F; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let s = 0; for (let e = 0; e < 8; e++) { const a = e & 1, b = e >> 1 & 1, c = e >> 2, u = x - i, v = y - j, w = z - k, f = t => t * t * (3 - 2 * t); s += r[((k + c) % F) * M * M + ((j + b) % F) * M + (i + a) % F] * (a ? f(u) : 1 - f(u)) * (b ? f(v) : 1 - f(v)) * (c ? f(w) : 1 - f(w)); } return s; };
  for (let k = 0, i = 0; k < N; k++) for (let j = 0; j < N; j++) for (let l = 0; l < N; l++, i += 2) {
    const x = l / N, y = j / N, z = k / N, g = soft(x, y, z, 4) * 0.55 + soft(x, y, z, 8) * 0.28 + soft(x, y, z, 16) * 0.17, h = (g - 0.5) * 0.11, X = x + h + 1, Y = y - h + 1, Z = z + h * 0.7 + 1, w = 1 - near(cells[0], X, Y, Z) * 0.62 - near(cells[1], X, Y, Z) * 0.27 - near(cells[2], X, Y, Z) * 0.13;
    out[i] = 255 * Math.max(0, Math.min(1, w * 1.15 * 0.72 + g * 0.42)); out[i + 1] = 255 * (soft(x, y, z, 8) * 0.45 + soft(x, y, z, 16) * 0.33 + soft(x, y, z, 32) * 0.22);
  }
  return out;
}

/* What falls where. look: 0 drops, 1 flakes, 2 shards, 3 glowing metal, 4 gems, 5 pebbles of ice. fall and blow in meters a second. */
const FALLS = {
  water: { look: 0, tone: [0.62, 0.7, 0.8], fall: 9, blow: 2, long: 0.055, big: 0.0022, many: 1, say: ['Rain', 'water'] },
  snow: { look: 1, tone: [0.92, 0.95, 1], fall: 1.4, blow: 1.6, long: 0, big: 0.011, many: 1, say: ['Snow', 'water ice'] },
  methane: { look: 0, tone: [0.95, 0.72, 0.42], fall: 1.6, blow: 0.4, long: 0.05, big: 0.006, many: 0.5, say: ['Methane rain', 'big drops that fall as slowly as snow'] },
  acid: { look: 0, tone: [0.95, 0.88, 0.55], fall: 7, blow: 5, long: 0.045, big: 0.002, many: 0.8, say: ['Acid rain', 'sulfuric acid that boils away before it lands'] },
  ammonia: { look: 0, tone: [0.78, 0.8, 0.74], fall: 7, blow: 2, long: 0.05, big: 0.0028, many: 0.9, say: ['Ammonia rain', 'ammonia and water'] },
  nitrogen: { look: 0, tone: [0.8, 0.84, 0.92], fall: 3, blow: 1, long: 0.04, big: 0.003, many: 0.6, say: ['Nitrogen rain', 'what we breathe, fallen as a liquid'] },
  dioxide: { look: 0, tone: [0.82, 0.88, 0.95], fall: 4, blow: 1, long: 0.04, big: 0.0025, many: 0.8, say: ['Carbon dioxide rain', 'liquid only under heavy air'] },
  brimstone: { look: 0, tone: [0.9, 0.86, 0.62], fall: 6, blow: 2, long: 0.05, big: 0.0025, many: 0.8, say: ['Sulfur dioxide rain', ''] },
  dryice: { look: 1, tone: [0.93, 0.94, 0.97], fall: 1.1, blow: 1.2, long: 0, big: 0.006, many: 0.9, say: ['Dry ice', 'carbon dioxide snow'] },
  frost: { look: 1, tone: [0.93, 0.9, 0.88], fall: 0.6, blow: 0.6, long: 0, big: 0.006, many: 0.5, say: ['Nitrogen snow', 'the air itself, freezing out'] },
  sulfur: { look: 1, tone: [0.98, 0.86, 0.3], fall: 2, blow: 2.2, long: 0, big: 0.01, many: 0.8, say: ['Sulfur snow', 'yellow flakes'] },
  mush: { look: 5, tone: [0.93, 0.9, 0.86], fall: 16, blow: 7, long: 0, big: 0.02, many: 0.5, say: ['Mushballs', 'hail of ammonia and water'] },
  diamond: { look: 4, tone: [0.8, 0.93, 1], fall: 5, blow: 3, long: 0, big: 0.014, many: 0.5, say: ['Diamond rain', 'carbon crushed into crystals; seen in the lab, expected deep down here'] },
  glass: { look: 2, tone: [0.7, 0.86, 1], fall: 3, blow: 60, long: 0.05, big: 0.011, many: 1, say: ['Glass rain', 'blown sideways, faster than sound'] },
  gems: { look: 4, tone: [1, 0.3, 0.34], fall: 5, blow: 22, long: 0, big: 0.011, many: 0.7, say: ['Ruby and sapphire rain', 'crystals of aluminum oxide'] },
  iron: { look: 3, tone: [1, 0.36, 0.08], fall: 12, blow: 14, long: 0.05, big: 0.004, many: 0.9, say: ['Iron rain', 'metal that boils on the day side and falls at night'] },
};
/** The weather of a world, or null. T: how warm its star makes it. */
export function climate(b, T = 280) {
  if (b.climate !== undefined) return b.climate; const km = b.km, C = b.crust, own = b.name; let w = null; const seed = (b.seed ?? [...own].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 7) >>> 0) % 997, luck = rng(seed + 3); luck();
  if (own === 'Earth') w = { lo: 1.4 / km, hi: 11 / km, fall: 'water', strikes: 0.5, much: 0 };
  else if (own === 'Venus') w = { deep: 1, lo: 45 / km, hi: 70 / km, much: 0.95, fall: 'acid', strikes: 0.25, tone: [0.97, 0.88, 0.66], murk: [0.62, 0.36, 0.13] };
  else if (b.deep) {
    const giant = km > 32000, name = own === 'Jupiter' || own === 'Saturn' ? 'mush' : own === 'Uranus' || own === 'Neptune' ? 'diamond' : T > 1900 ? 'iron' : T > 1350 ? 'gems' : T > 850 ? 'glass' : T > 260 && T < 420 ? 'water' : giant ? 'mush' : 'diamond', pale = b.bands ? b.bands[0].map((v, i) => v * 0.72 + 0.28 * [0.95, 0.93, 0.9][i]) : { Jupiter: [0.95, 0.87, 0.76], Saturn: [0.95, 0.86, 0.66], Uranus: [0.74, 0.92, 0.95], Neptune: [0.62, 0.79, 0.95] }[own] ?? [0.9, 0.86, 0.8], dark = b.bands ? b.bands[1] : { Jupiter: [0.42, 0.2, 0.1], Saturn: [0.42, 0.27, 0.12], Uranus: [0.09, 0.3, 0.36], Neptune: [0.05, 0.16, 0.36] }[own] ?? [0.3, 0.2, 0.15];
    w = { deep: 1, lo: 0.0014, hi: giant ? 0.0066 : 0.0072, much: 0.6 + 0.16 * luck(), fall: name, strikes: own === 'Jupiter' ? 1.5 : 0.35 + 1.1 * luck(), tone: pale, murk: dark.map(v => v * 0.8 + 0.01), hot: b.glow ?? 0 };
    // How thick the clouds of a giant are follows from its gravity and warmth: a few times the height in which its air thins to a third. On Jupiter that is some 90 km, a thousandth of the way in.
    const M = b.mass ?? { Jupiter: 318, Saturn: 95, Uranus: 14.5, Neptune: 17.1 }[own] ?? (km / 6371) ** 2 * 1.2, H = 8.314 * Math.max(60, { Jupiter: 165, Saturn: 134, Uranus: 76, Neptune: 72 }[own] ?? T) / (0.0024 * 9.81 * M / (km / 6371) ** 2) / 1000; w.hi = Math.min(0.0066, 3.3 * H / km); w.lo = w.hi * 0.24;
  } else if (b.cloud && b.sky && (!b.lava || b.chem) || b.cloud && C?.rain) { const h = Math.min(0.0055, (b.chem?.H ? Math.max(3, b.chem.H) : 8.5 / (0.5 + 0.5 * km / 6371)) / km), name = b.chem?.falls ? b.chem.falls : T < 135 ? 'methane' : T > 390 && T < 700 ? 'sulfur' : T < 255 ? 'snow' : 'water'; w = { lo: h * 0.2, hi: h * (0.9 + 0.7 * luck()), fall: name, strikes: luck() * (/^(snow|frost|dryice|nitrogen)$/.test(name) ? 0.1 : 0.9), much: 0, tone: b.mist }; if (b.chem?.stew) Object.assign(w, { strikes: 0.25, much: 0 }); }
  if (w) { w.seed = seed; w.drop = FALLS[w.fall]; w.tone ??= b.mist ?? [0.97, 0.97, 0.97]; w.murk ??= [0, 0, 0]; w.hot ??= 0; }
  return b.climate = w;
}
/** How warm sunlight alone keeps a world, with a little help from its air. */
export function warmth(sys, home) { const L = sys.star.facts?.L ?? (sys.star.name === 'Sun' ? 1 : (sys.star.km / 695700) ** 2 * ((sys.star.T ?? 5772) / 5772) ** 4); return 279 * L ** 0.25 / Math.sqrt(Math.max(1e-6, home / 149597870.7)); }
/** How near to a giant one can come: down through its clouds, to where the light gives out. */
export const floorOf = (b, T) => { const w = climate(b, T); return w?.deep ? w.lo * 0.28 : 0.0004; };
/** The weather in words, for the panel. */
export const forecast = (b, T) => { const w = climate(b, T); return w ? [w.drop.say[0], w.drop.say[1]] : null; };

/** The wind carries the whole sky round together: how far by now. */
export const drift = (b, time) => -time * 0.012 / b.km;
/** Clouds are soft: more points than this nobody can see. */
const MOST = 5.2e5;
const COMMON = `#version 300 es
precision highp float; precision highp sampler3D;
uniform vec3 uN, uSun, uTone, uMurk, uB0, uB1, uB2; uniform mat3 uFrame; uniform float uAlt, uTime, uMuch, uHot, uGas, uNight, uLit, uF0; uniform vec2 uDeck; uniform vec4 uCloud;
uniform sampler3D uPuff; uniform sampler2D uClouds, uMap; uniform vec4 uFlash[2];
vec2 globe(vec3 q) { return vec2(atan(q.y, q.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(q.z, -1.0, 1.0)) / 3.14159265); }
// How cloudy it is here, 0 to 1: from the map that shows from space, or, on a gas giant, from great heaps of its own.
float cover(vec3 db, out float swell) {
  vec3 pb = normalize(uFrame * uN * (1.0 + uAlt) + db); vec2 lf = textureLod(uPuff, uB0 + db * uF0, 0.0).rg; swell = lf.r;
  if (uGas > 0.5) { float big = textureLod(uPuff, uB2 + db * uF0 * 0.21, 0.0).r; return clamp((lf.r * 0.6 + big * 0.75 - 0.62 + (uMuch - 0.6) * 0.8) * 2.6, 0.0, 1.0); }
  vec2 uv = globe(pb), cuv = vec2(uv.x * uCloud.z + uCloud.y, uCloud.w > 0.0 ? uv.y : 1.0 - uv.y); float d = clamp((textureLod(uClouds, cuv, 0.0).r - 0.035 - (1.0 - uCloud.x) * 0.365) / 0.965, 0.0, 1.0); return clamp(d * 1.25 + (lf.r - 0.5) * 0.7 * smoothstep(0.02, 0.3, d), 0.0, 1.0);
}`;
const FS = `${COMMON}
uniform vec3 uRight, uUp, uLook; uniform vec2 uTan, uSize; uniform float uFrameNo, uShow, uOut, uStride; uniform sampler2D uGround; uniform float uHasGround; layout(location=0) out vec4 o; layout(location=1) out float away; layout(location=2) out vec2 past_;
${AIR}
float heightAt(float t, float mu) { float A = 1.0 + uAlt, q = (2.0 * A * mu + t) * t; return uAlt + q / (A + sqrt(max(A * A + q, 0.0))); }
// Where a ray leaves or enters the shell of a given height: x near, y far, both negative if it never does.
vec2 shell(float H, float mu) { float A = 1.0 + uAlt, b = A * mu, c = (uAlt - H) * (2.0 + uAlt + H), d = b * b - c; if (d < 0.0) return vec2(-1.0); d = sqrt(d); float q = b > 0.0 ? -b - d : -b + d; float a1 = q, a2 = abs(q) > 1e-12 ? c / q : 0.0; return vec2(min(a1, a2), max(a1, a2)); }
// How much cloud there is at a point. Nothing here knows about time or about the eye: a cloud is the same cloud from every side.
float body(vec3 db, float h, bool fine, float foot, out float hn, out float cov) {
  float swell; cov = cover(db, swell); hn = (h - uDeck.x) / (uDeck.y - uDeck.x); if (cov < 0.02) return 0.0;
  // Thin cover lies in low flat sheets; where it is thick, towers climb out of it. Undersides hang unevenly.
  float base_ = uGas > 0.5 ? 0.0 : 0.05 * (1.0 - swell) * smoothstep(1.0, 0.5, cov), top = uGas > 0.5 ? 0.28 + 0.72 * pow(cov, 1.4) * (0.6 + 0.6 * swell) : (0.1 + 0.9 * cov * cov) * (0.42 + 0.95 * swell * swell), y = (hn - base_) / max(top - base_, 0.03); if (y <= 0.0 || y >= 1.0) return 0.0;
  float shape = smoothstep(0.0, 0.07, y) * (1.0 - smoothstep(0.35, 1.0, y)) * min(cov * 1.25, 1.0); if (!fine) return clamp(shape * 1.25 - 0.2, 0.0, 1.0);
  float lod = max(0.0, log2(foot * uF0 * 5.0 * ${PUFF}.0)); vec3 q = uB1 + db * uF0 * 5.0; vec2 e = textureLod(uPuff, q, lod).rg; float k = 0.98 - 0.42 * cov, d = (shape - (1.0 - e.r) * k) / max(1.0 - (1.0 - e.r) * k, 0.05); if (d <= 0.0) return 0.0;
  // Two finer sizes: cauliflower on the crowns, torn wisps below, where dry air eats in.
  vec2 f = textureLod(uPuff, q * 4.0 + 0.37, lod + 2.0).rg, g = textureLod(uPuff, q * 13.0 + 0.71 + f.g * 0.05, lod + 3.7).rg; float up_ = smoothstep(0.1, 0.45, y), bite = mix(f.g, 1.0 - f.r, up_) * 0.68 + mix(g.g, 1.0 - g.r, up_) * 0.32;
  return clamp((d - bite * (0.95 - 0.55 * d) * (1.0 - 0.25 * step(0.5, uGas))) * 2.4, 0.0, 1.0);
}
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0; vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y); float mu = dot(uN, rd), mu0 = dot(uN, uSun), thick = uDeck.y - uDeck.x; past_ = vec2(1.0);
  // How far away along this ray each stroke of lightning stands.
  vec2 bolt = vec2(1e9); for (int k = 0; k < 2; k++) if (uFlash[k].w > 0.0) { vec3 f = uFlash[k].xyz - uN * dot(uFlash[k].xyz, uN); float n = dot(rd, f); if (n > 0.0) bolt[k] = dot(f, f) / n; }
  float far = 1e3; vec2 g = shell(0.0, mu); if (uGas < 1.5) { if (mu < 0.0 && g.x > 0.0) far = g.x; }      // a gas giant has no ground: the look sinks on into the gloom
  if (uHasGround > 0.5 && uGas < 1.5) { ivec2 at = ivec2(gl_FragCoord.xy * uOut), end = textureSize(uGround, 0) - 1; float s = texelFetch(uGround, at, 0).r;
    // The very edge of a hill is half sky, and that half has these clouds before it like the rest of the sky.
    if (s > 0.0) { far = s; for (int i = 0; i < 9; i++) { ivec2 q = at + (ivec2(i % 3, i / 3) - 1) * int(ceil(uOut)); if (all(greaterThanEqual(q, ivec2(0))) && all(lessThanEqual(q, end)) && texelFetch(uGround, q, 0).r <= 0.0) far = 1e3; } } }
  vec2 top = shell(uDeck.y, mu); float t0 = 0.0, t1 = min(far, top.y); if (uAlt > uDeck.y) { if (top.x <= 0.0) { o = vec4(0.0); away = 0.0; return; } t0 = top.x; } if (t1 <= t0) { o = vec4(0.0); away = 0.0; return; }
  float reach = thick * (uGas > 0.5 ? 34.0 : 60.0); t1 = min(t1, t0 + reach + (uAlt > uDeck.y ? thick * 14.0 : 0.0));
  float sig = uGas > 0.5 ? 34.0 / thick : 105.0 / thick, dim_ = uGas > 0.5 ? sig : 44.0 / thick, T = 1.0, first = -1.0, seen_ = 0.0, far_ = 0.0, jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrameNo * 0.61803399);
  float c = dot(rd, uSun), ph0 = mix(hg(c, -0.2), hg(c, 0.82), 0.7), ph1 = mix(hg(c, -0.12), hg(c, 0.42), 0.72); vec3 sum = vec3(0.0), sunL = uAir.w > 0.0 ? sunlight(mu0, 0.4) : vec3(smoothstep(-0.03, 0.06, mu0)), own = uAir.rgb / max(max(uAir.r, uAir.g), max(uAir.b, 1e-4));
  vec3 sky = mix(vec3(0.75), own, 0.62) * (0.13 * smoothstep(-0.12, 0.35, mu0) + uNight * 0.7), below = uMurk * (0.3 * smoothstep(-0.1, 0.3, mu0) + uNight) + vec3(1.0, 0.22, 0.04) * uHot * 0.5;
  // Long strides through clear air; on meeting a cloud, one stride back and then short careful steps, but never back over what has been searched already:
  // along the ragged edge of a cloud that would go on until no steps are left for the cloud behind it.
  float lit_ = 0.0; int since = 9; float least = thick * uStride, t = t0, wide_ = 5.0, step_ = 0.0, done_ = t0; bool in_ = false; int clear_ = 0; t += max(least, t0 * 0.004) * wide_ * jump;
  for (int i = 0; i < 176; i++) {
    float gait = max(least, (t - t0) * 0.0085 + t0 * 0.0022); if (i > 88) gait = max(gait, (t - t0 + least) * (pow((t1 - t0 + least) / (t - t0 + least), 1.0 / float(176 - i)) - 1.0) * 1.1); step_ = in_ ? gait * (clear_ > 2 ? 2.0 : 1.0 + 0.8 * (1.0 - T) * (1.0 - T)) : gait * wide_; if (t >= t1 || T < 0.012) break; vec3 p = rd * t, db = uFrame * p; float h = heightAt(t, mu), hn, cov, fade = 1.0 - smoothstep(0.6, 1.0, (t - t0) / reach);
    if (h > uDeck.x && !in_) { if (body(db, h, false, 0.0, hn, cov) * fade > 0.0) { in_ = true; clear_ = 0; t = max(done_, t - step_ + gait * jump); continue; } }
    float d = h > uDeck.x ? body(db, h, true, t * 2.0 * uTan.y / uSize.y, hn, cov) * fade : 0.0;
    if (d > 0.0) {
      clear_ = 0; float x = d * sig * step_, tr = exp(-x); if (++since > 1) { since = 0; float tau = 0.0, q = thick * 0.035; vec3 s = p; for (int k = 0; k < 3; k++) { s += uSun * q * (0.75 + 0.5 * jump); float hh = heightAt(t, mu) + dot(s - p, uN), a, b_; if (hh > uDeck.y) break; tau += body(uFrame * s, max(hh, uDeck.x + thick * 0.02), k < 1, 0.0, a, b_) * dim_ * q; q *= 2.8; } lit_ = tau; } float tau = lit_;
      // Sunlight that is scattered once, a few times, and many times. What lies overhead shuts out the sky.
      float ms = (exp(-tau) * (ph0 + 0.03) + 0.62 * exp(-tau * 0.36) * ph1 + 0.5 * exp(-tau * 0.13) * 0.0796) * 7.2, lid = exp(-cov * max(1.0 - hn, 0.0) * 3.2 * (uGas > 0.5 ? 0.6 : 1.0)), powder = 1.0 - 0.55 * exp(-d * 7.0) * smoothstep(0.6, -0.2, c);
      vec3 S = sunL * ms * powder * mix(0.55, 1.0, smoothstep(0.0, 0.4, hn)) * (uGas > 0.5 ? mix(uMurk * 1.6 + uTone * 0.25, vec3(1.0), smoothstep(-0.05, 0.4, hn + cov * 0.12)) : vec3(1.0)) + sky * (0.12 + 0.8 * lid) * (0.5 + 0.5 * exp(-d * 2.0)) + below * (1.0 - hn);
      for (int k = 0; k < 2; k++) if (uFlash[k].w > 0.0) { vec3 w = (p - uFlash[k].xyz) / thick; S += vec3(0.75, 0.82, 1.0) * uFlash[k].w * exp(-dot(w, w) * 3.2) * 0.75; }
      if (first < 0.0) first = t; far_ += t * T * (1.0 - tr); seen_ += T * (1.0 - tr); sum += T * uTone * S * (1.0 - tr); T *= tr;
    } else if (in_ && ++clear_ > 5) in_ = false;
    // Under the clouds: sheets of whatever falls, and on a gas giant a gloom that only thickens.
    if (h < uDeck.x + thick * 0.12) { float sw, cv = cover(db, sw), rain = smoothstep(0.62, 0.95, cv) * (0.25 + 1.5 * smoothstep(0.35, 0.7, textureLod(uPuff, uB1 * 3.0 + db * uF0 * 9.0, 0.0).g)) * 1.5 * fade * smoothstep(uDeck.x + thick * 0.12, uDeck.x * 0.7, h), m = rain * (uGas > 0.5 ? 0.9 : 1.5) / thick;
      float a = 1.0 - exp(-m * step_); vec3 S = uTone * (sunL * 0.15 + sky * 0.75) + below * 0.5; for (int k = 0; k < 2; k++) if (uFlash[k].w > 0.0) { vec3 w = (p - uFlash[k].xyz) / thick; S += vec3(0.7, 0.8, 1.0) * uFlash[k].w * exp(-dot(w, w) * 5.0) * 0.16; } sum += T * S * a; far_ += t * T * a; seen_ += T * a; T *= 1.0 - a; }
    if (uGas > 0.5) { float m = (h < uDeck.x ? 0.75 + 2.5 * smoothstep(0.0, -uDeck.x, h) * step(1.5, uGas) : 0.75 * exp(-(h - uDeck.x) / (thick * 0.16))) / thick, a = 1.0 - exp(-m * step_), deep_ = clamp(h / uDeck.x, 0.0, 1.0); sum += T * a * (mix(uMurk * 0.5, uMurk * 0.6 + uTone * 0.4, deep_) * (sunL * mix(0.13, 0.36, deep_) + uNight) + below * 0.7); far_ += t * T * a; seen_ += T * a; T *= 1.0 - a; }
    if (t < bolt.x) past_.x = T; if (t < bolt.y) past_.y = T; t += step_; if (in_ || clear_ > 5) done_ = t;
  }
  past_ = mix(vec2(1.0), past_, uShow); away = seen_ > 0.004 ? far_ / seen_ : 0.0;
  // The air between the eye and the first of it.
  float a = 1.0 - T; if (first > 0.0 && uAir.w > 0.0) { float m = (1.0 - exp(-first / uAir.w * 0.35)) * exp(-uAlt / uAir.w), k = clamp(m * 0.55, 0.0, 0.8); vec3 mist = own * (0.24 * smoothstep(-0.1, 0.35, mu0) + 0.1 * pow(max(c, 0.0), 6.0)) * mix(vec3(1.0), sunL, 0.6); sum = mix(sum, mist * a, k); }
  o = vec4(sum * uLit, a) * uShow;
}`;
// Each frame looks at the clouds a little differently; together they see them well. What was seen before is carried along with
// the clouds as the eye moves, so that they stay as firm in flight as at rest.
const HOLD = `#version 300 es
precision highp float; uniform sampler2D uNow, uAway, uPast; uniform vec3 uRight, uUp, uLook, uWasR, uWasU, uWasL, uMoved; uniform vec2 uTan, uSize; uniform float uTrust; out vec4 o;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), S = ivec2(uSize) - 1; vec4 now = texelFetch(uNow, at, 0), m = vec4(0.0), m2 = vec4(0.0); float d = texelFetch(uAway, at, 0).r; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 q = clamp(at + ivec2(x, y), ivec2(0), S); vec4 v = texelFetch(uNow, q, 0); m += v; m2 += v * v; if (d <= 0.0) d = texelFetch(uAway, q, 0).r; } m /= 9.0; vec4 s = sqrt(max(m2 / 9.0 - m * m, 0.0));
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0; vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y), p = d > 0.0 ? rd * d + uMoved : rd; float z = dot(p, uWasL); vec2 was = vec2(dot(p, uWasR), dot(p, uWasU)) / uTan / z * 0.5 + 0.5;
  if (uTrust <= 0.0 || z <= 0.0 || any(lessThan(was, vec2(0.0))) || any(greaterThan(was, vec2(1.0)))) { o = m; return; }
  vec4 past = clamp(texture(uPast, was), m - s * 1.6 - 0.004, m + s * 1.6 + 0.004); o = mix(mix(now, m, 0.35), past, uTrust);
}`;
/* Whatever falls, in a box round the eye that drifts through the world as the eye does. */
const DROP_VS = `${COMMON}
uniform vec3 uRight, uUp, uLook, uGo, uAts[3]; uniform vec2 uTan, uSize; uniform float uBox, uKm, uLong, uBig, uLook_, uAmount, uFocal; out vec2 q; out float glint, away, soft; out vec4 tone; flat out vec4 roll; flat out vec3 sunny; flat out float tall;
float rnd(float n) { n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
void main() {
  float id = float(gl_InstanceID); vec3 s = vec3(rnd(id + 1.3), rnd(id + 71.7), rnd(id + 311.1)); float vary = 0.7 + 0.6 * rnd(id + 911.0), sw; vec3 cell, p; int tier = uLook_ == 0.0 ? gl_InstanceID % 3 : 0; float big_ = tier == 0 ? 1.0 : tier == 1 ? 3.0 : 9.0; cell = fract(s + uGo * vary / big_ - uAts[tier]) - 0.5; p = transpose(uFrame) * cell * uBox * big_; vec3 drift = transpose(uFrame) * uB2 * 0.0;
  if (uLook_ == 1.0) p += uRight * sin(uTime * 1.3 * vary + id) * 0.12 + uUp * cos(uTime * 0.9 * vary + id * 2.0) * 0.05;
  float z = dot(p, uLook); vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; q = c; vec3 way = transpose(uFrame) * uB2; float size = uBig * vary * pow(big_, 0.75), least = z / uFocal * 0.75; soft = min(1.0, size / least); size = max(size, least); vec3 e;
  roll = vec4(rnd(id + 17.1), rnd(id + 39.3), rnd(id + 57.9), uTime * (0.6 + 2.4 * rnd(id + 77.7)) * (uLook_ == 1.0 ? 0.35 : 1.0)); sunny = vec3(dot(uSun, uRight), dot(uSun, uUp), -dot(uSun, uLook)); tall = 1.0;
  if (uLook_ > 1.5) { vec3 a = way * (1.0 - 0.3 * abs(dot(way, uLook))); float l = uLook_ == 2.0 ? 2.6 : uLook_ == 3.0 ? 2.2 : 1.25; tall = l; vec2 s2 = vec2(dot(way, uRight), dot(way, uUp)); s2 = normalize(s2 + 1e-5); vec3 A = uRight * s2.x + uUp * s2.y, B = uRight * -s2.y + uUp * s2.x; e = p + (B * c.x + A * c.y * l) * size * 1.35; sunny = vec3(dot(uSun, B), dot(uSun, A), dot(uSun, uLook)); q = c * vec2(1.35, 1.35 * l); }
  else if (uLong > 0.0) { vec3 a = way * uLong * vary * 3.0 * pow(big_, 0.45), side = normalize(cross(a, p) + 1e-6); e = p + a * c.y + side * c.x * size; } else e = p + (uRight * c.x + uUp * c.y) * size;
  z = dot(e, uLook); away = length(p) / uKm / 1000.0; float edge = (1.0 - smoothstep(0.3, 0.5, length(cell))) * smoothstep(0.7, 2.2, length(p)) * mix(1.0, 0.45 + 1.1 * smoothstep(0.35, 0.65, textureLod(uPuff, vec3(p.xy, p.z + uTime * 3.0) * 0.013 + 0.2, 1.0).g), step(1.5, big_)), here = mix(smoothstep(0.55, 0.85, cover(vec3(0.0), sw)), 1.0, 0.45 * step(1.5, uGas)) * smoothstep(uDeck.x + (uDeck.y - uDeck.x) * mix(0.12, 0.5, step(0.5, uGas)), uDeck.x * 0.95, uAlt);
  glint = rnd(id * 3.1 + floor(uTime * 5.0 * vary + id)); tone = vec4(s, edge * here * uAmount); if (dot(p, uLook) < uLong * 5.0 + 0.4 || z < 0.05 || tone.a * soft < 0.01) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; } gl_Position = vec4(dot(e, uRight) / uTan.x, dot(e, uUp) / uTan.y, 0.0, z);
}`;
const DROP_FS = `#version 300 es
precision highp float; precision highp sampler3D; in vec2 q; in float glint, away, soft; in vec4 tone; flat in vec4 roll; flat in vec3 sunny; flat in float tall; uniform vec3 uDrop; uniform float uLook_, uShine, uHasGround, uNight; uniform sampler2D uGround; uniform sampler3D uPuff; out vec4 o;
mat3 tumble(vec4 r) { float z = r.x * 2.0 - 1.0, a = r.y * 6.2832, s = sqrt(1.0 - z * z), t = r.z * 6.2832 + r.w, C = cos(t), S = sin(t); vec3 k = vec3(s * cos(a), s * sin(a), z); return mat3(C) + mat3(0.0, k.z, -k.y, -k.z, 0.0, k.x, k.y, -k.x, 0.0) * S + (1.0 - C) * outerProduct(k, k); }
vec2 grain(vec3 p) { return textureLod(uPuff, p * 0.11 + tone.xyz * 3.0, 0.0).rg - 0.45; }
// How far a point lies outside the thing that falls. No two are alike, and none has a straight side.
float solid(vec3 p) {
  vec2 a = grain(p), b = grain(p * 3.1 + 0.4);
  if (uLook_ == 2.0) {      // spun glass: a bent, swollen thread, broken off in hollow curved bites
    float bend = (tone.x - 0.5) * 0.9; p.x += bend * (p.y * p.y * 0.35 - 0.4); p.z += (tone.y - 0.5) * 0.5 * p.y * p.y * 0.3; float y = p.y / 2.1, w = (0.16 + 0.34 * tone.z) * pow(max(1.0 - y * y, 0.0), 0.7) * (1.0 + 0.5 * y * (tone.x * 2.0 - 1.0)) * (0.8 + 1.1 * a.x + 0.35);
    float d = length(p.xz * vec2(1.0, 1.0 + 0.9 * tone.y)) - w; vec3 c1 = vec3(0.75 * (tone.x > 0.5 ? 1.0 : -1.0), 0.9 - tone.z, 0.4), c2 = vec3(-0.5, -1.1 + tone.y, -0.75); d = max(d, 0.72 - length(p - c1)); d = max(d, 0.8 - length(p - c2)); d = max(d, abs(p.y) - 2.0); return d * 0.6 + b.x * 0.035; }
  if (uLook_ == 3.0) { float y = p.y / 1.5; return (length(p.xz * (1.0 + 0.16 * sin(roll.w * 7.0 + p.y * 2.0))) - 0.52 * sqrt(max(1.0 - y * y, 0.0)) * (1.0 - 0.45 * y) - a.x * 0.35) * 0.6; }      // a drop of melt, wobbling as it falls
  if (uLook_ == 4.0) {      // corundum and diamond: a barrel of six sides or eight, its edges knocked round, its ends unlike
    float d; vec3 k = abs(p); if (uDrop.r > 0.95) { float s6 = max(k.x * 0.866 + k.z * 0.5, k.z); d = max(s6 - 0.62 + 0.16 * p.y * p.y + 0.07 * p.y, k.y - 0.95 + 0.2 * tone.z); } else d = (k.x + k.y * (0.8 + 0.4 * tone.y) + k.z - 1.05) * 0.577;
    float worn = length(p) - 0.9; return max(d, worn) * 0.8 + a.x * 0.12 + b.x * 0.05; }
  return (length(p * vec3(1.0, 1.0 + 0.4 * tone.x, 1.0 + 0.5 * tone.y)) - 0.86 - a.x * 1.15 - b.x * 0.22) * 0.55;      // hail: layer on layer, knobbed where drops froze on
}
void main() {
  if (uHasGround > 0.5) { float s = texelFetch(uGround, ivec2(gl_FragCoord.xy), 0).r; if (s > 0.0 && away > s) discard; }
  float a, light = uShine + uNight; vec3 c = uDrop * (uShine * 0.55 + uNight);
  if (uLook_ == 0.0) { float w = 0.72 + 0.9 * grain(vec3(q.y * 1.7, tone.xy * 5.0)).x, x = q.x + 0.3 * grain(vec3(q.y * 0.9 + 3.0, tone.yz * 4.0)).y; x /= max(w, 0.2); a = exp(-x * x * 3.2) * smoothstep(1.0, 0.75, abs(q.x)) * smoothstep(1.0, 0.1, abs(q.y)) * (0.32 + 0.45 * grain(vec3(q.y * 4.0, tone.zx * 6.0)).x + 0.12); a = max(a, 0.0); c = uDrop * (uShine * 0.42 + uNight); }
  else if (uLook_ == 1.0) {      // a flake, tilted any way: six arms that grew alike but never the same, or a few flakes caught together
    mat3 R = tumble(roll); vec2 m = vec2(0.0); a = 0.0; for (int i = 0; i < 3; i++) { if (i > 0 && tone.x < 0.45) break; vec2 at = i == 0 ? vec2(0.0) : (vec2(fract(tone.x * float(17 * i)), fract(tone.y * float(23 * i))) - 0.5) * 0.9; vec3 pl = R * vec3(q - at, 0.0); vec2 f = (transpose(mat2(R[0].xy, R[1].xy)) * (q - at)) / max(abs(R[2].z), 0.28) * (i == 0 && tone.x < 0.45 ? 1.0 : 1.5); float r = length(f); if (r > 1.0) continue; float an = atan(f.y, f.x) / 1.0472 + tone.z * 6.0, arm = floor(an + 0.5), off = abs(an - arm) * r, own = fract(sin(mod(arm, 6.0) * 12.9 + tone.y * 78.0 + float(i)) * 43758.5), reach = 0.62 + 0.36 * own;
      float n = grain(vec3(f * 2.0, tone.z * 4.0)).x, spine = smoothstep(0.075, 0.02, off + n * 0.05), comb = smoothstep(0.32, 0.6, fract(r * (4.0 + 3.0 * tone.y) - off * 2.2 + own * 0.3)) * smoothstep(0.34 * (1.15 - r) + 0.06, 0.05, off), core = smoothstep(0.24, 0.16, r + n * 0.1); a = max(a, max(max(spine, comb * 0.75), core * 0.8) * smoothstep(reach, reach - 0.12, r)); }
    a = mix(smoothstep(1.0, 0.0, length(q)) * 0.75, a, smoothstep(0.03, 0.012, fwidth(q.x) * 0.5)) * 0.9; c *= 0.85 + 0.6 * step(0.86, glint); }
  else {
    // The thing itself, felt out along the look, then lit.
    bool still = uLook_ != 3.0; mat3 R = tumble(still ? roll : vec4(0.0)); if (uLook_ == 2.0) { float t = roll.y * 6.28 + roll.w; R = mat3(cos(t), 0.0, sin(t), 0.0, 1.0, 0.0, -sin(t), 0.0, cos(t)); float s = (roll.x - 0.5) * 1.1; R = R * mat3(cos(s), sin(s), 0.0, -sin(s), cos(s), 0.0, 0.0, 0.0, 1.0); }
    float t = -1.5, d = 1.0; vec3 ro = vec3(q, 0.0), rd = vec3(0.0, 0.0, 1.0); for (int i = 0; i < 18; i++) { d = solid(R * (ro + rd * t)); if (d < 0.012 || t > 1.5) break; t += max(d, 0.03); } float px = fwidth(q.x); if (d > 0.02 + px * 0.5) discard; a = smoothstep(0.02 + px * 0.5, 0.012, d);
    vec3 p = R * (ro + rd * t); vec2 e = vec2(0.05 + px * 0.5, 0.0); vec3 n = normalize(vec3(solid(p + e.xyy), solid(p + e.yxy), solid(p + e.yyx)) - solid(p) + 1e-5) * R, L = normalize(sunny + 1e-4), H = normalize(L - rd); float lam = max(dot(n, L), 0.0), edge_ = pow(1.0 - max(-dot(n, rd), 0.0), 3.0), spec = pow(max(dot(n, H), 0.0), 60.0), stain = grain(p * 5.0).x;
    if (uLook_ == 3.0) { float crust_ = smoothstep(0.05, 0.3, grain(p * 2.2).x + 0.18 + 0.2 * p.y); c = mix(vec3(1.9, 0.75, 0.2), uDrop * vec3(0.7, 0.4, 0.3), crust_) * (0.7 + 0.5 * max(-dot(n, rd), 0.0)); }
    else if (uLook_ == 5.0) { c = uDrop * (0.8 + 0.7 * stain) * (0.34 + 0.85 * lam + 0.2 * edge_) * light + vec3(0.5) * spec * light; }
    else { vec3 body = uLook_ == 4.0 && tone.z > 0.5 && uDrop.r > 0.95 ? vec3(0.16, 0.3, 0.95) : uDrop, back_ = normalize(refract(rd, n, 0.62) + 1e-4); float inner = pow(max(dot(back_, L), 0.0), 3.0), cloud_ = 0.5 + 0.9 * grain(p * 2.0).y;      // light that went in, bent, and came out again
      c = body * (0.12 + 0.3 * lam + 0.8 * inner + 0.28 * cloud_ * (0.5 + 0.5 * n.y)) * light + vec3(1.0) * (spec * 1.7 + edge_ * 0.28) * light; a *= uLook_ == 2.0 ? 0.62 + 0.5 * max(edge_, spec) + 0.25 * cloud_ : 0.94; a = min(a, 1.0); } }
  a *= uLook_ > 3.5 ? smoothstep(0.1, 0.45, tone.a) * soft : tone.a * soft; o = vec4(c * a, uLook_ == 3.0 ? a * 0.3 : a);
}`;
/* Where drops land: a small crown of spray on the ground, a ring on water. Each is put on a spot of ground that is in view. */
const HIT_VS = `${COMMON}
uniform vec3 uRight, uUp, uLook; uniform vec2 uTan, uSize; uniform float uKm, uAmount, uFocal; uniform sampler2D uGround; out vec2 q; out float age, much, id_;
float rnd(float n) { n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
void main() {
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); q = vec2(0.0); age = much = 0.0; id_ = 0.0; float id = float(gl_InstanceID), clock = uTime * 4.5 + rnd(id + 3.7) * 17.0, turn = floor(clock); age = fract(clock); vec2 at = vec2(rnd(id * 1.7 + turn * 13.1), rnd(id * 2.3 + turn * 7.7)); float d = texelFetch(uGround, ivec2(at * uSize), 0).r * uKm * 1000.0; if (d <= 0.2 || d > 32.0) return;
  float sw, here = smoothstep(0.55, 0.85, cover(vec3(0.0), sw)); if (here <= 0.0) return; vec2 v = at * 2.0 - 1.0; vec3 p = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y) * d, side = normalize(cross(uN, p)); vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); id_ = rnd(id + turn); float r = (0.018 + 0.035 * id_) * (0.35 + 0.9 * sqrt(age)); q = vec2(c.x * 2.0 - 1.0, c.y);
  vec3 e = p + side * q.x * r + uN * c.y * r * 1.5; float z = dot(e, uLook); if (z < 0.1) return; much = uAmount * here * (1.0 - age) * smoothstep(32.0, 12.0, d) * min(1.0, r * uFocal / d); gl_Position = vec4(dot(e, uRight) / uTan.x, dot(e, uUp) / uTan.y, 0.0, z);
}`, HIT_FS = `#version 300 es
precision highp float; in vec2 q; in float age, much, id_; uniform float uShine, uNight; out vec4 o;
void main() { float x = q.x, y = q.y, arc = 0.0; for (int i = 0; i < 5; i++) { float k = float(i) / 4.0 * 2.0 - 1.0 + (fract(id_ * float(7 + i * 5)) - 0.5) * 0.4, t = age * (0.8 + 0.5 * fract(id_ * float(13 + i * 3))), h = 4.0 * t * (1.0 - t) * (0.35 + 0.6 * fract(id_ * float(3 + i * 11))); vec2 d = (vec2(x, y) - vec2(k * (0.2 + 0.75 * t), h)) * vec2(1.0, 1.5); arc += smoothstep(0.17, 0.02, length(d)); } arc += 0.5 * smoothstep(0.12, 0.0, y) * smoothstep(1.0, 0.7, abs(x)); float a = min(arc, 1.0) * much * 0.55; o = vec4(vec3(0.72, 0.78, 0.84) * (uShine * 0.5 + uNight) * a, a * 0.7); }`;
// A stroke seen through a nearer cloud: what comes straight through is dimmed, the rest is scattered into a soft glow round it.
const BOLT_VS = `${COMMON}
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aEnd; uniform vec3 uRight, uUp, uLook, uFoot; uniform vec2 uTan, uSize; uniform float uDpr; uniform sampler2D uVeil; out vec2 at; out float away; flat out float strong, long_, thin, wide; flat out int one;
void main() { float sw; one = int(aEnd.w); vec3 a = aPos.xyz - uFoot, b = aEnd.xyz - uFoot; float za = dot(a, uLook), zb = dot(b, uLook), k = float(gl_VertexID >> 1); strong = long_ = thin = wide = away = 0.0; at = vec2(0.0); if (za < 1e-7 || zb < 1e-7 || cover(uFrame * uFlash[one].xyz, sw) < 0.45) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  vec2 A = vec2(dot(a, uRight), dot(a, uUp)) / uTan / za, B = vec2(dot(b, uRight), dot(b, uUp)) / uTan / zb, w = (B - A) * uSize * 0.5, d = normalize(w + 1e-5), n = vec2(-d.y, d.x); long_ = length(w); float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  strong = aPos.w * uFlash[one].w; thin = uDpr * 1.3 * (0.45 + 0.8 * aPos.w); wide = uSize.y * 0.03; vec2 v0 = textureLod(uVeil, A * 0.5 + 0.5, 0.0).rg, v1 = textureLod(uVeil, B * 0.5 + 0.5, 0.0).rg; bool hazy = min(v0[one], v1[one]) < 0.97; float r = hazy ? wide * 2.2 : thin, more = hazy ? r : 0.0;
  at = vec2(mix(-more, long_ + more, k), side * r); away = length(mix(a, b, k)); gl_Position = vec4(A + (d * at.x + n * at.y) / uSize * 2.0, 0.0, 1.0); }`;
const BOLT_FS = `#version 300 es
precision highp float; in vec2 at; in float away; flat in float strong, long_, thin, wide; flat in int one; uniform vec2 uSize; uniform float uHasGround; uniform sampler2D uGround, uVeil; out vec4 o;
void main() {
  if (uHasGround > 0.5) { float s = texelFetch(uGround, ivec2(gl_FragCoord.xy), 0).r; if (s > 0.0 && away > s * 1.02) discard; }
  vec2 uv = gl_FragCoord.xy / uSize, px = 1.5 / vec2(textureSize(uVeil, 0)); vec2 v = texture(uVeil, uv).rg * 0.28; for (int i = 0; i < 4; i++) { vec2 q = vec2(i & 1, i >> 1) * 2.0 - 1.0; v += texture(uVeil, uv + q * px).rg * 0.18; } float through = clamp(v[one], 0.0, 1.0);
  float x = at.y / thin, core = at.x >= 0.0 && at.x <= long_ && abs(x) < 1.0 ? exp(-x * x * 9.0) * 5.0 + exp(-x * x * 2.0) * 0.5 : 0.0;
  // Each piece of the stroke spread out so that neighboring pieces add up to one unbroken glow.
  float w = wide * (0.35 + 0.65 * (1.0 - through)), y = at.y / w, soft = exp(-y * y) * 0.5 * (tanh(1.2 * at.x / w) - tanh(1.2 * (at.x - long_) / w)) * smoothstep(2.2, 1.6, abs(at.y) / wide), glow = 1.7 * thin / w * (1.0 - through) * (0.25 + 0.75 * through);
  o = vec4(vec3(0.72, 0.8, 1.0) * (core * pow(through, 1.5) + soft * glow) * strong, 0.0);
}`;

export class Storm {
  constructor(e, worlds) { Object.assign(this, { e, worlds, flash: [0, 1].map(() => ({ on: 0, at: [0, 0, 0], born: -9, life: 0 })), wait: 1, next: rng(41) }); }
  load() {
    if (this.loading) return; this.loading = true; const e = this.e, gl = e.gl;
    Promise.all([compileAll(gl, { sky: [FULL_VS, FS], hold: [FULL_VS, HOLD], drop: [DROP_VS, DROP_FS], bolt: [BOLT_VS, BOLT_FS], hit: [HIT_VS, HIT_FS] }), this.worlds.make('puffs', {}, 5)]).then(([p, { bytes }]) => {
      Object.assign(this, p); this.puff = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.puff); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, PUFF, PUFF, PUFF, 0, gl.RG, gl.UNSIGNED_BYTE, bytes); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.generateMipmap(gl.TEXTURE_3D); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, 160 * 32, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(e.none); this.ready = true;
    }).catch(err => console.warn('weather', err));
  }
  /** How much of the weather stands up from the map, 0 from afar. */
  rises(b, cam, T) {
    const w = this.e.plain || b.lump || b.craft ? null : climate(b, T); if (!w || cam.alt > w.hi * (b.deep ? 17 : 9)) return 0; if (!this.ready) { this.load(); return 0; } if (!w.deep && !this.worlds.maps.get('clouds')?.tex) return 0; return b.deep ? 1 - ease(w.hi * 9, w.hi * 16, cam.alt) : 1 - ease(w.hi * 4, w.hi * 8, cam.alt);
  }
  room(w, h) {
    const gl = this.e.gl, t = f => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; }; if (this.now) { gl.deleteTexture(this.now); gl.deleteTexture(this.away); gl.deleteTexture(this.veil); gl.deleteFramebuffer(this.nowFb); this.holds.forEach(x => x.free()); }
    this.w = w; this.h = h; this.now = t(gl.RGBA16F); this.away = t(gl.R32F); this.veil = t(gl.RG8); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); this.nowFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.nowFb); [this.now, this.away, this.veil].forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]); this.holds = [target(gl, w, h), target(gl, w, h)]; this.past = null;
  }
  /** How the sky stands: the ground's own turning, and the wind's on top of it. */
  turned(b) { const turn = drift(b, this.e.time), C = Math.cos(turn), S = Math.sin(turn), f = b.frame; return [...[0, 1, 2].map(i => C * f[i] - S * f[i + 3]), ...[0, 1, 2].map(i => S * f[i] + C * f[i + 3]), ...f.slice(6, 9)]; }
  /** Where the last look at the clouds was taken from, as seen by the clouds: they have since gone round with their world. */
  carry(p, b, sky) { if (!p || p.b !== b) return p; const go = v => { const q = [0, 3, 6].map(i => dot(p.sky.slice(i, i + 3), v)); return [0, 1, 2].map(i => sky[i] * q[0] + sky[i + 3] * q[1] + sky[i + 6] * q[2]); }; return { ...p, eye: go(p.eye), look: go(p.look), right: go(p.right), up: go(p.up) }; }
  /** What all three programs must know of the place. */
  where(P, b, w, cam, sun) {
    const e = this.e, gl = e.gl, u = e.use(P, cam), F = 1 / (w.hi - w.lo) / (w.deep ? 7 : 5), frame = this.turned(b), nb = [0, 3, 6].map(i => dot(frame.slice(i, i + 3), cam.n)), base = k => nb.map((v, i) => fract(v * (1 + cam.alt) * F * k + w.seed * 0.137 * (i + 1)));      // from the eye itself, not the ground below it: or every cloud would slide up as one climbs
    gl.uniform3fv(u.uB0, base(1)); gl.uniform3fv(u.uB1, base(5)); if (u.uB2) gl.uniform3fv(u.uB2, base(0.21)); gl.uniform1f(u.uF0, F); gl.uniformMatrix3fv(u.uFrame, true, frame); gl.uniform3fv(u.uSun, sun); gl.uniform3fv(u.uTone, w.tone); gl.uniform3fv(u.uMurk, w.murk); gl.uniform2f(u.uDeck, w.lo, w.hi); gl.uniform1f(u.uMuch, w.much); gl.uniform1f(u.uGas, w.deep ? b.deep && b.name !== 'Venus' ? 2 : 1 : 0); gl.uniform1f(u.uHot, w.hot); gl.uniform1f(u.uAlt, cam.alt);
    gl.uniform4fv(u.uCloud, b.cloud ?? [0, 0, 1, 1]); bind(gl, P, 'uClouds', 5, this.worlds.maps.get('clouds')?.tex ?? e.black); if (u.uPuff) { gl.activeTexture(gl.TEXTURE0 + 1); gl.bindTexture(gl.TEXTURE_3D, this.puff); gl.uniform1i(u.uPuff, 1); } gl.uniform4fv(u.uFlash, this.flash.flatMap(f => [...f.at, f.on])); return u;
  }
  /** Lightning: it strikes at odd moments, flickers a few times, and is gone. */
  strike(w, cam, foot) {
    const e = this.e, now = e.time, next = this.next, thick = w.hi - w.lo, segs = []; this.wait -= Math.min(0.1, now - (this.was ?? now)); this.was = now;
    if (this.wait < 0 && w.strikes > 0) { this.wait = (0.5 + 3.5 * next() ** 1.5) / w.strikes; const f = this.flash.find(f => now - f.born > f.life); if (f) {
      // Mostly where the eye is looking: what strikes behind one's back is never seen.
      const ahead = unit(cam.look.map((v, i) => v - cam.n[i] * dot(cam.look, cam.n) + cam.up[i] * 1e-3)), side = cross(cam.n, ahead), r = Math.max(thick * (0.7 + 5 * next()), cam.alt * 0.7), a = (next() - 0.5) * 2.2, p = [0, 1, 2].map(i => (ahead[i] * Math.cos(a) + side[i] * Math.sin(a)) * r); f.n = [...cam.n]; f.eye = [...foot]; f.p = p; f.born = now; f.life = 0.35 + 0.5 * next(); f.beat = Array.from({ length: 4 }, () => next()); f.path = this.grow(cam.n, p, w, next); f.ground = next() < (w.deep ? 0.55 : 0.6); } }
    this.flash.forEach((f, i) => { const t = now - f.born; f.on = 0; if (t < 0 || t > f.life || !f.p) return; for (const [k, b] of f.beat.entries()) { const s = t - b * f.life * 0.6 * (k ? 1 : 0); if (s >= 0) f.on = Math.max(f.on, (k ? 0.75 : 1) * Math.exp(-s * 16)); } f.on *= 4 / (this.worlds.opened ?? 1) ** 0.8; const moved = foot.map((v, k) => v - f.eye[k]); f.at = f.p.map((v, k) => v - moved[k] + cam.n[k] * (w.lo + thick * 0.22 - cam.alt)); if (f.ground && f.on > 0.05) for (const s of f.path) segs.push(...[0, 1, 2].map(k => s[k] - moved[k]), s[3], ...[0, 1, 2].map(k => s[k + 4] - moved[k]), i); });
    return segs;
  }
  /** A bolt feels its way down, forking as it goes. Its places are given from the point on the ground below the eye. */
  grow(n, p, w, next) {
    const t = unit(cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), s = cross(n, t), high = w.lo * 1.15, out = [], run = (x, y, h, lean, much, left) => { const step = high / 26; while (h > 0 && left-- > 0 && out.length < 78) { const X = x + lean[0] * step + (next() - 0.5) * step * 1.7, Y = y + lean[1] * step + (next() - 0.5) * step * 1.7, H = Math.max(0, h - step * (0.5 + 0.8 * next())); const at = (x, y, h) => [0, 1, 2].map(i => p[i] + t[i] * x + s[i] * y + n[i] * h); out.push([...at(x, y, h), much, ...at(X, Y, H)]); [x, y, h] = [X, Y, H]; if (next() < 0.13 && much > 0.3) run(x, y, h, [lean[0] + (next() - 0.5) * 2.4, lean[1] + (next() - 0.5) * 2.4], much * 0.4, 4 + next() * 9 | 0); } };
    run(0, 0, high, [(next() - 0.5) * 0.5, (next() - 0.5) * 0.5], 1, 40); return out;
  }
  draw(b, cam, sys, { sun, seen, much, T, ground, lit, near }) {
    const w = climate(b, T); if (!w || !this.ready) { near?.(); return; } const e = this.e, gl = e.gl, night = sys.hole ? 0.016 : Math.max(0.004, cam.starlit ?? 0), foot = cam.n.map(v => v), segs = this.strike(w, cam, foot), far = this.worlds.relief.far?.tex;
    // Drawn at part of the size, then laid over what earlier frames saw.
    const part = Math.min(tune.puff, Math.max(0.25, Math.sqrt(MOST / (e.W * e.H)))), W_ = Math.max(8, Math.round(e.W * part)), H_ = Math.max(8, Math.round(e.H * part)), full = [e.W, e.H, e.focal, e.dpr]; if (this.w !== W_ || this.h !== H_) this.room(W_, H_);
    const eye = cam.n.map(v => v * (1 + cam.alt)), sky = this.turned(b), p = this.carry(this.past, b, sky), shift = p?.b === b ? eye.map((v, i) => v - p.eye[i]) : null, leap = shift && Math.hypot(...shift) < Math.max(cam.alt, w.lo) * 0.6 && dot(p.look, cam.look) > 0.86, lit_ = Math.max(...this.flash.map(f => f.on));
    Object.assign(e, { W: W_, H: H_, focal: full[2] * part, dpr: full[3] * part }); gl.bindFramebuffer(gl.FRAMEBUFFER, this.nowFb); gl.viewport(0, 0, W_, H_); gl.disable(gl.BLEND);
    { const u = this.where(this.sky, b, w, cam, sun); gl.uniform4fv(u.uAir, b.veil); gl.uniform1f(u.uShow, much * seen); gl.uniform1f(u.uLit, lit); gl.uniform1f(u.uNight, night); gl.uniform1f(u.uFrameNo, e.frame % 1024); gl.uniform1f(u.uStride, tune.stride); gl.uniform1f(u.uOut, full[0] / W_); gl.uniform1f(u.uHasGround, ground ? 1 : 0); bind(gl, this.sky, 'uGround', 11, ground ? far : e.black); e.full(); }
    const [past, next] = this.holds; gl.bindFramebuffer(gl.FRAMEBUFFER, next.fb); { const u = e.use(this.hold, cam); bind(gl, this.hold, 'uNow', 0, this.now); bind(gl, this.hold, 'uAway', 1, this.away); bind(gl, this.hold, 'uPast', 2, past.tex); gl.uniform1f(u.uTrust, !leap ? 0 : lit_ > 0.03 || this.flashed > 0.03 ? 0.55 : 0.93); if (leap) { gl.uniform3fv(u.uMoved, shift); gl.uniform3fv(u.uWasR, p.right); gl.uniform3fv(u.uWasU, p.up); gl.uniform3fv(u.uWasL, p.look); } e.full(); }
    this.flashed = lit_; this.holds.reverse(); this.past = { b, sky, eye, look: [...cam.look], right: [...cam.right], up: [...cam.up] }; [e.W, e.H, e.focal, e.dpr] = full;
    e.toHdr(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(e.spread.p); bind(gl, e.spread, 'uSrc', 0, next.tex); gl.uniform2f(e.spread.u.uTexel, 1 / W_, 1 / H_); gl.uniform2f(e.spread.u.uOut, e.W, e.H); e.full();
    // Whatever grows close by stands before every cloud, and rain falls before it.
    if (near) { near(); gl.bindVertexArray(e.none); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    if (segs.length && cam.alt < w.hi * 3) { const u = this.where(this.bolt, b, w, cam, sun), n = Math.min(160, segs.length / 8); gl.uniform3fv(u.uFoot, cam.n.map(v => v * cam.alt)); gl.uniform1f(u.uHasGround, ground ? 1 : 0); bind(gl, this.bolt, 'uGround', 11, ground ? far : e.black); bind(gl, this.bolt, 'uVeil', 2, this.veil); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(segs.slice(0, n * 8))); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    if (cam.alt < w.lo + (w.hi - w.lo) * 0.5) {
      const d = w.drop, u = this.where(this.drop, b, w, cam, sun), box = 7, up = [0, 3, 6].map(i => dot(b.frame.slice(i, i + 3), cam.n)), east = unit(cross([0, 0, 1], up).map((v, i) => v + (i === 0 ? 1e-6 : 0))), gust = 1 + 0.35 * Math.sin(e.time * 0.37) * Math.sin(e.time * 0.83 + 2), v = up.map((x, i) => -x * d.fall + east[i] * d.blow * gust), speed = Math.hypot(...v), gap = Math.min(0.1, e.time - (this.last ?? e.time)); this.last = e.time;
      // Things that blow past faster than the eye could follow are slowed until they can be seen as streaks.
      const show_ = Math.min(1, 11 / speed); this.go = (this.go ?? [0, 0, 0]).map((x, i) => x + v[i] * show_ * gap / box); const M = b.km * 1000 / box; gl.uniform3fv(u.uGo, this.go); gl.uniform3fv(u.uAts, [1, 3, 9].flatMap(k => up.map(x => fract(x * (1 + cam.alt) * M / k)))); gl.uniform1f(u.uBox, box); gl.uniform1f(u.uKm, b.km); gl.uniform1f(u.uLong, d.long); gl.uniform1f(u.uBig, d.big); gl.uniform1f(u.uLook_, d.look); gl.uniform3fv(u.uB2, v.map(x => x / speed)); gl.uniform1f(u.uNight, night);
      gl.uniform1f(u.uAmount, much * seen * (w.fall === 'acid' ? Math.max(0, Math.min(1, (cam.alt - w.lo * 0.75) / (w.lo * 0.25))) : 1)); gl.uniform3fv(u.uDrop, d.tone); gl.uniform1f(u.uShine, Math.max(0, Math.min(1, dot(sun, cam.n) * 3 + 0.25)) * 0.8 + this.flash.reduce((s, f) => s + f.on, 0) * 0.3); gl.uniform1f(u.uHasGround, ground ? 1 : 0); bind(gl, this.drop, 'uGround', 11, ground ? far : e.black); gl.bindVertexArray(e.none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round((d.look === 0 ? 13500 : 4200) * tune.drops * d.many));
      if (d.look === 0 && w.fall !== 'acid' && ground && cam.alt * b.km < 0.03) { const u = this.where(this.hit, b, w, cam, sun); bind(gl, this.hit, 'uGround', 11, far); gl.uniform1f(u.uKm, b.km); gl.uniform1f(u.uNight, night); gl.uniform1f(u.uAmount, much * seen); gl.uniform1f(u.uShine, Math.max(0, Math.min(1, dot(sun, cam.n) * 3 + 0.25)) * 0.8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(1500 * tune.drops)); }
    }
    gl.bindVertexArray(e.none);
  }
}
