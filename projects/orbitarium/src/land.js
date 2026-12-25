// The lie of the land, shared by the ground itself and by whatever grows on it, so that both agree on every shore.
export const TILES = [14, 133, 1240, 11000, 94000, 1300000];      // how often the scarred ground repeats round a quarter turn
/** How much each of those sizes lifts or sinks a shore, in points of the map. Small hills are low hills. */
export const LIFT = [0, 0.95, 0.15, 0.02, 0.0024, 0.0002];
// How much of each size's painted height the ground really has once one is near it, and how strongly it is shaded then.
const AMP = [0, 0.13, 0.42, 0.42, 0.3, 0.32];
export const SMOOTH = LIFT.map((_, k) => [0.3, 0.42, 0.72, 0.8, 0.7, 1.0][k]);

export const LAND = `
uniform vec2 uBase[${TILES.length * 3}], uFrac; uniform ivec2 uCell;
uniform sampler2D uMap, uSlopes, uScars, uHills;
uniform float uCraters, uWorn, uSeed, uWater, uMolten;
const float TILE[${TILES.length}] = float[](${TILES.map(t => (t / (Math.PI / 2)).toFixed(5)).join(', ')});
const float LIFT[${TILES.length}] = float[](${LIFT.map(t => t.toFixed(5)).join(', ')});
const float RISE[${TILES.length}] = float[](${TILES.map((t, k) => (AMP[k] * 56.25 / 1024 / (t / (Math.PI / 2))).toExponential(5)).join(', ')});
const float SMOOTH[${TILES.length}] = float[](${SMOOTH.map(t => t.toFixed(5)).join(', ')});
uniform float uRelief, uNearby, uWoods; uniform vec3 uCrown;
// The photographs from orbit show green land as dark, bluish forest. Seen from close by, grass is olive and much paler, and has dry straw in it.
vec3 verdure(vec3 a, float wood) { if (uWater >= 0.0) return a; vec3 deep_ = vec3(0.066, 0.098, 0.022) * (0.75 + 6.0 * min(dot(a, vec3(0.3, 0.55, 0.15)), 0.09)); float lum = dot(a, vec3(0.3, 0.55, 0.15)), leafy = smoothstep(0.98, 1.3, a.g / max(a.r, 1e-3)); return mix(a, vec3(0.99, 1.13, 0.43) * mix(lum, 0.115, 0.7), leafy * uNearby * 0.92 * (1.0 - wood)) * (1.0 - wood * uNearby) + deep_ * wood * uNearby; }
vec3 turn(vec3 p, int f) { return f == 0 ? p.yzx : f == 1 ? p.zxy : p; }
vec3 back(vec3 p, int f) { return f == 0 ? p.zxy : f == 1 ? p.yzx : p; }
// Measured from the point straight below, whose place was worked out in double precision.
vec2 place(vec3 p, vec3 n, vec3 dn, int f, int s) {
  vec3 a = turn(p, f), b = turn(n, f), d = turn(dn, f);
  if (dot(dn, dn) < 0.01 && abs(b.z) > 0.35) { vec2 q = (d.xy * b.z - b.xy * d.z) / (b.z * (b.z + d.z)), q0 = b.xy / b.z; return uBase[s * 3 + f] + atan(q / (1.0 + q0 * (q0 + q))) * TILE[s]; }
  return atan(a.xy / a.z) * TILE[s];
}
vec4 lucks(ivec2 c, int s) { uint h = uint(c.x & 127) * 374761393u + uint(c.y & 127) * 668265263u + uint(s) * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435761u; h ^= h >> 15; return vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0; }
float luck(ivec2 c, int s) { uint h = uint(c.x & 127) * 374761393u + uint(c.y & 127) * 668265263u + uint(s) * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return float(h & 65535u) / 65536.0; }
// Every patch of ground is cut from another part of the scarred square and turned another way, so nothing repeats.
vec4 scarred(sampler2D ground, vec2 q, int s, float l) {
  vec2 c = floor(q), f = q - c; ivec2 I = ivec2(c); bool low = f.x + f.y < 1.0;
  vec3 w = low ? vec3(1.0 - f.x - f.y, f.x, f.y) : vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x); vec4 sum = vec4(0.0); float all = 0.0, most = max(w.x, max(w.y, w.z));
  for (int i = 0; i < 3; i++) {
    float k = pow(w[i] / most, 7.0) - 0.02; if (k <= 0.0) continue;      // fades to nothing before it is left out, or the ground would have a step there
    ivec2 at = low ? (i == 0 ? I : i == 1 ? I + ivec2(1, 0) : I + ivec2(0, 1)) : (i == 0 ? I + ivec2(1, 1) : i == 1 ? I + ivec2(1, 0) : I + ivec2(0, 1));
    float a = luck(at, s) * 6.2831853, C = cos(a), S = sin(a); vec2 d = q - vec2(at); vec4 m = textureLod(ground, vec2(C * d.x - S * d.y, S * d.x + C * d.y) * (0.8 + 0.5 * luck(at, s + 9)) + vec2(luck(at, s + 3), luck(at, s + 6)), l);
    vec2 g = m.rg * 255.0 - 128.0; sum += k * vec4(C * g.x + S * g.y, C * g.y - S * g.x, m.ba); all += k;
  }
  return sum / all;
}
// Close to the ground one point of the map is wider than the view. Where in it we are is counted from the point below, and
// the map is drawn through smooth curves.
vec2 within(vec3 pb, vec3 nb, vec3 db, float W) {
  float a = length(nb.xy), b = length(pb.xy), east = atan(nb.x * db.y - nb.y * db.x, nb.x * pb.x + nb.y * pb.y), north = asin(clamp(db.z * a - nb.z * (2.0 * dot(nb.xy, db.xy) + dot(db.xy, db.xy)) / (a + b), -1.0, 1.0));
  return uFrac + vec2(east, -north) * W / 6.2831853;
}
vec4 spline(sampler2D s, vec2 q) {
  ivec2 size = textureSize(s, 0), I = ivec2(floor(q)); vec2 f = q - vec2(I); I += uCell; vec2 g = 1.0 - f, f2 = f * f, f3 = f2 * f; vec4 X = vec4(g.x * g.x * g.x, 4.0 - 6.0 * f2.x + 3.0 * f3.x, 1.0 + 3.0 * (f.x + f2.x - f3.x), f3.x) / 6.0, Y = vec4(g.y * g.y * g.y, 4.0 - 6.0 * f2.y + 3.0 * f3.y, 1.0 + 3.0 * (f.y + f2.y - f3.y), f3.y) / 6.0, sum = vec4(0.0);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { ivec2 at = I + ivec2(i - 1, j - 1); at.x = (at.x + size.x * 4) % size.x; at.y = clamp(at.y, 0, size.y - 1); sum += X[i] * Y[j] * texelFetch(s, at, 0); }
  return sum;
}
vec3 shares(vec3 pb) { vec3 w = abs(pb); float first = max(w.x, max(w.y, w.z)); w = smoothstep(vec3(first - 0.1), vec3(first), w); return w / (w.x + w.y + w.z); }
// Old scarred plains here, stream-cut hills there; where nothing ever wore the ground down, only scars.
float wornAt(vec3 pb, int F) { return uWorn > 0.0 && uWorn < 1.0 ? smoothstep(0.38, 0.62, textureLod(uHills, turn(pb, F).xy * 0.83 + uSeed * 0.13, 3.0).a + uWorn - 0.5) : uWorn; }
// Plains here, mountains there.
float rugged(float a) { return mix(0.1, 1.0, smoothstep(0.22, 0.6, a)); }
vec2 polar2(vec3 q) { return vec2(atan(q.y, q.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(q.z, -1.0, 1.0)) / 3.14159265); }
// Closed forest: where the map is dark with it, broken by clearings and ragged at its edges. a: how much grows there, where that is known.
float wooded(vec3 g) { return smoothstep(0.98, 1.22, g.g / max(g.r, 1e-3)) * smoothstep(0.075, 0.035, dot(g, vec3(0.3, 0.55, 0.15))) * smoothstep(1.05, 1.5, g.g / max(g.b, 1e-3)); }
float forest(vec3 g, float a, vec3 pb, vec3 nb, vec3 db, int F, float l) {
  if (uWoods <= 0.0) return 0.0; float k = uWater < 0.0 ? wooded(g) * smoothstep(0.35, 0.05, a) : smoothstep(0.4, 0.78, a); if (k <= 0.0) return 0.0;
  vec2 q = place(pb, nb, db, F, 3); float v = scarred(uHills, q + 0.37, 11, l).a * 0.6 + textureLod(uHills, q * 5.0 + 0.61, l + 2.3).a * 0.4; return smoothstep(0.3, 0.52, k * 0.62 + (v - 0.4) * 1.1) * smoothstep(0.0, 0.2, k);
}
/** How high the ground stands, in radii. step_: how far apart the points are that ask. E: how far above the sea, as for the shore. */
float terrain(vec3 pb, vec3 nb, vec3 db, float step_, out float E, out float wild) {
  vec3 share = shares(pb); float h = 0.0, fine = 0.0, big = 0.0;
  for (int F = 0; F < 3; F++) { float part = share[F]; if (part < 0.002) continue; float worn = wornAt(pb, F);
    for (int k = 0; k < ${TILES.length}; k++) { float l = log2(max(1.0, step_ * TILE[k] * 1024.0)), a = 0.0; if (l > 9.0) { a = 0.4; h += part * a * RISE[k] * (k == 0 ? 0.0 : 1.0); continue; } vec2 q = place(pb, nb, db, F, k);
      if (worn < 0.98) a += (1.0 - worn) * scarred(uScars, q, k, l).a; float s = a * 0.34; if (worn > 0.02) { float v = worn * scarred(uHills, q + 31.0, k, l).a; a += v; s += v; }
      if (k == 0) big += part * a; h += part * s * RISE[k]; fine += part * (a - 0.35) * LIFT[k]; } }
  wild = rugged(big); h *= wild; E = 9.0;
  if (uWater != 0.0) { float W = float(textureSize(uMap, 0).x); vec2 in_ = within(pb, nb, db, W);
    if (uWater > 0.0) E = (spline(uSlopes, in_).a * 255.0 - 128.0) / 15.875; else { float k = spline(uMap, in_).a; E = 1.6 * (0.5 - k) - 9.0 * max(k - 0.5, 0.0) * textureLod(uMap, polar2(pb), 3.0).a; }
    E += fine * W / 2048.0; h = h * smoothstep(0.0, 0.09, E) + clamp(E, 0.0, 0.4) * 5e-5; }
  // Melt finds its own level. Along its shore lies what it froze to and shoved up: a low broken bank.
  if (uMolten > 0.0) { float hot = spline(uSlopes, within(pb, nb, db, float(textureSize(uSlopes, 0).x))).b; h = mix(h, h * 0.05, smoothstep(0.2, 0.44, hot)); h += smoothstep(0.1, 0.28, hot) * (1.0 - smoothstep(0.34, 0.46, hot)) * 5e-7 * max(0.0, 0.4 + fine * 9.0); }
  return h * uRelief;
}
`;

/** Air, after the Earth project (projects/earth), boiled down to closed forms so that it costs next to nothing. */
export const AIR = `
uniform vec4 uAir;      // how much air stands overhead for red, green and blue, and how fast it thins with height
// How much air a ray crosses, in units of the air straight overhead (Rozenberg).
float mass(float mu) { mu = max(mu, 0.0); return 1.0 / (mu + 0.025 * exp(-11.0 * mu)); }
// Past the edge of day only the upper air is still in sunlight.
float dusk(float mu0, float high) { float d = max(-mu0 - high, 0.0); return exp(-min(0.5 * d * d / max(uAir.w, 0.0015), 40.0)); }
// What the air takes away grows toward blue, whatever color it wears itself: that is why every sunset is warm.
#define TAKES (dot(uAir.rgb, vec3(0.333)) * vec3(0.5, 0.95, 1.6))
vec3 sunlight(float mu0, float lift) { return exp(-TAKES * lift * mass(mu0)) * dusk(mu0, 0.0); }
float phase(float c) { return 0.75 * (1.0 + c * c) + 2.2 * pow(max(c, 0.0), 9.0); }
// Light the air adds between the eye and the ground. T: what it lets through. lift: the share of the air that lies above.
vec3 airOver(float mu, float mu0, float c, float lift, out vec3 T) {
  vec3 tau = TAKES * lift, own = min(uAir.rgb / max(TAKES, 1e-5), 1.7); float m = mass(mu), m0 = mass(mu0); T = exp(-tau * m);
  vec3 once = 0.25 * phase(c) * m / (m + m0) * (1.0 - exp(-tau * (m + m0)));
  own *= mix(uAir.rgb / max(uAir.r, max(uAir.g, uAir.b)), vec3(1.0), smoothstep(-0.05, 0.45, mu0));      // at dusk the high air keeps its own color
  return own * (once * 1.25 + 0.42 * (1.0 - T) * (1.0 - exp(-2.2 * tau)) * max(mu0 + 0.04, 0.0)) * dusk(mu0, 0.0);
}
// Air crossed on the way to the sun from one spot, against the air standing over it. The world is round, so even a look below level comes out again.
float toward(float m, float h, float H) {
  float k = 1.2533 / sqrt(H), a = abs(m), up = 1.0 / (a + exp(-a * k * 0.55) / k); if (m >= 0.0) return up; float r = 1.0 + h, low = r * sqrt(max(1.0 - m * m, 0.0)); return low < 0.9985 ? 1e4 : max(2.0 * k * exp(min((r - low) / H, 6.0)) - up, k);
}
/** The same light gathered step by step, for an eye down inside the air. high: how high the eye is, c: how near the look is to the sun, far: where the look ends, below 0 for open sky. */
vec3 airWithin(float high, float mu, float mu0, float c, float far, int N, out vec3 T) {
  float H = uAir.w, A = 1.0 + high, top = max(9.0 * H, high + H), b = A * mu, end = far > 0.0 ? far : -b + sqrt(max(b * b + (1.0 + top) * (1.0 + top) - A * A, 0.0)); vec3 L = vec3(0.0), take = TAKES, own = min(uAir.rgb / max(take, 1e-5), 3.4); T = vec3(1.0);
  float blue = smoothstep(1.0, 2.2, uAir.b / max(uAir.r, 1e-4)), haze = min(0.24 * dot(take, vec3(0.333)), 0.09); vec3 thirst = vec3(0.014, 0.02, 0.0015) * blue; float ray = 0.75 * (1.0 + c * c), g2 = 0.58, sharp = 0.42 * (1.0 + c * c) / pow(1.0 + g2 - 1.523 * c, 1.5), was = 0.0;
  for (int i = 0; i < N; i++) {
    float e = float(i + 1) / float(N), t1 = end * e * e * mix(1.0, e, 0.6), t = 0.5 * (was + t1), dt = t1 - was; was = t1; float q = (2.0 * b + t) * t, h = max(high + q / (A + sqrt(max(A * A + q, 0.0))), 0.0), thin = exp(-h / H), ms = (A * mu0 + t * c) / (1.0 + h), way = toward(ms, h, H);
    vec3 sun = way > 9e3 ? vec3(0.0) : exp(-take * thin * way * 0.9 - thirst * min(way, 34.0) - haze * exp(-h / H * 5.0) * min(way, 14.0) * vec3(0.7, 0.9, 1.1)), dtau = take * thin * dt / H, gone = exp(-dtau - haze * exp(-h / H * 5.0) * dt / H * 0.6);
    vec3 spread_ = own * smoothstep(-0.13, 0.3, ms) * (0.10 + 0.16 * max(ms, 0.0)) * exp(-thirst * 9.0);      // light that has bounced more than once comes from everywhere
    vec3 S = dtau * own * (0.31 * ray * sun + spread_) + haze * exp(-h / H * 5.0) * dt / H * (0.30 * sharp * sun + 0.5 * spread_); L += T * S; T *= gone;
  }
  return L;
}
/** How deep in the air the eye is, 1 at the ground. */
float sunk(float high) { return uAir.w > 0.0 ? smoothstep(6.0, 1.6, high / uAir.w) : 0.0; }
`;
