// Planets, moons and the star they share, at their true places and sizes, lit from where the star
// really is. Used on its own when a world is the destination, and by star.js for what circles it.
import { lumpShape } from './moons.js?v=43705c6b92';
import { strip } from './rings.js?v=8fc8dcf9a2';
import { compileAll, bind } from './gpu.js?v=4347bdabb9';
import { cross, unit, wrap } from './engine.js?v=cd27b04083';
import { blackbody } from './physics.js?v=67a626209c';
import { make } from './cloud.js?v=2dd4b44257';

const TILES = [14, 133, 1240, 11000];      // how often the scarred ground repeats round a quarter turn
const VS = `#version 300 es
uniform vec2 uCenter, uHalf;
void main() { gl_Position = vec4(uCenter + (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * uHalf, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uRight, uUp, uLook, uN, uSun, uTint, uPole, uMist;
uniform vec2 uTan, uSize, uRings, uCenter;
uniform float uAlt, uPixel, uStarR, uCraters, uLava, uGlow, uTime, uDpr, uShow, uDisc, uDetail, uLit, uWater, uSeed, uNightly, uWorn;
uniform vec2 uSloped; uniform vec4 uAir;      // uAir: how much air stands overhead for red, green and blue, and how fast it thins with height
uniform vec4 uShade[4], uCloud;      // clouds: how thick, where, and which way round
uniform vec2 uBase[${TILES.length * 3}];
uniform mat3 uFrame;
uniform int uKind;                      // 0 rock, 1 clouds, 2 the star, 3 too small to see as a disc, 4 a lump of rock
uniform sampler2D uMap, uSlopes, uScars, uRing, uHeat, uClouds, uNight, uShape, uHills, uWaves;
out vec4 o;
const float PI = 3.14159265;
const float TILE[${TILES.length}] = float[](${TILES.map(t => (t / (Math.PI / 2)).toFixed(5)).join(', ')});
vec3 turn(vec3 p, int f) { return f == 0 ? p.yzx : f == 1 ? p.zxy : p; }
vec3 back(vec3 p, int f) { return f == 0 ? p.zxy : f == 1 ? p.yzx : p; }
// Measured from the point straight below, whose place was worked out in double precision.
vec2 place(vec3 p, vec3 n, vec3 dn, int f, int s) {
  vec3 a = turn(p, f), b = turn(n, f), d = turn(dn, f);
  if (dot(dn, dn) < 0.01 && abs(b.z) > 0.35) { vec2 q = (d.xy * b.z - b.xy * d.z) / (b.z * (b.z + d.z)), q0 = b.xy / b.z; return uBase[s * 3 + f] + atan(q / (1.0 + q0 * (q0 + q))) * TILE[s]; }
  return atan(a.xy / a.z) * TILE[s];
}
float luck(ivec2 c, int s) { uint h = uint(c.x & 127) * 374761393u + uint(c.y & 127) * 668265263u + uint(s) * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return float(h & 65535u) / 65536.0; }
// Every patch of ground is cut from another part of the scarred square and turned another way, so nothing repeats.
vec4 scarred(sampler2D ground, vec2 q, int s, float l) {
  vec2 c = floor(q), f = q - c; ivec2 I = ivec2(c); bool low = f.x + f.y < 1.0;
  vec3 w = low ? vec3(1.0 - f.x - f.y, f.x, f.y) : vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x); vec4 sum = vec4(0.0); float all = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = pow(w[i], 7.0); if (k < 0.0004) continue;
    ivec2 at = low ? (i == 0 ? I : i == 1 ? I + ivec2(1, 0) : I + ivec2(0, 1)) : (i == 0 ? I + ivec2(1, 1) : i == 1 ? I + ivec2(1, 0) : I + ivec2(0, 1));
    float a = luck(at, s) * 6.2831853, C = cos(a), S = sin(a); vec2 d = q - vec2(at); vec4 m = textureLod(ground, vec2(C * d.x - S * d.y, S * d.x + C * d.y) * (0.8 + 0.5 * luck(at, s + 9)) + vec2(luck(at, s + 3), luck(at, s + 6)), l);
    vec2 g = m.rg * 255.0 - 128.0; sum += k * vec4(C * g.x + S * g.y, C * g.y - S * g.x, m.ba); all += k;
  }
  return sum / all;
}
// A picture enlarged through smooth curves (cubic B-splines) rather than straight lines, so its own points never show.
vec3 curved(vec2 uv, float W) {
  vec2 S = vec2(W, W * 0.5), q = uv * S - 0.5, f = fract(q), i = q - f; vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (i - 0.5 + w1 / g0) / S, b = (i + 1.5 + w3 / g1) / S;
  return g0.y * (g0.x * textureLod(uMap, a, 0.0).rgb + g1.x * textureLod(uMap, vec2(b.x, a.y), 0.0).rgb) + g1.y * (g0.x * textureLod(uMap, vec2(a.x, b.y), 0.0).rgb + g1.x * textureLod(uMap, b, 0.0).rgb);
}
uniform float uDust;
uniform vec3 uSun2, uLight2;      // a second sun, where there is one
vec2 polar(vec3 q) { return vec2(atan(q.y, q.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(q.z, -1.0, 1.0)) / PI); }
float hash1(float n) { n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
float ripple(float x) { float i = floor(x), t = x - i; return mix(hash1(i), hash1(i + 1.0), t * t * (3.0 - 2.0 * t)); }
// Rings are countless separate ringlets. The strip holds the broad ones; between its points ever finer ones are grown,
// each size only once it is wide enough to be seen.
vec4 ringAt(float r, float wide) {
  float span = uRings.y - uRings.x, u = (r - uRings.x) / span, pix = max(wide / span, 1e-5), whole = clamp(0.5 + min(u, 1.0 - u) / pix, 0.0, 1.0); if (whole <= 0.0) return vec4(0.0);
  vec4 there = textureLod(uRing, vec2(clamp(u, 0.0, 1.0), 0.5), clamp(log2(pix * float(textureSize(uRing, 0).x)), 0.0, 9.0));
  float grain = 0.0, F = 900.0, A = 0.55; for (int k = 0; k < 4; k++) { float seen = smoothstep(0.7, 0.25, pix * F); if (seen <= 0.0) break; grain += A * seen * (ripple(u * F + uSeed + float(k) * 71.0) - 0.5); F *= 2.7; A *= 0.8; }
  there.a = clamp(there.a * (1.0 + grain * (1.25 - there.a)), 0.0, 0.985) * whole; there.rgb *= 1.0 + 0.16 * grain; return there; }

// ---- Air, after the Earth project (projects/earth), boiled down to closed forms so that it costs next to nothing.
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
float cloudAt(vec2 uv, float l) { return clamp((textureLod(uClouds, uv, l).r - 0.1 - (1.0 - uCloud.x) * 0.3) / 0.9, 0.0, 1.0); }
// How much sunlight a cloud this deep throws back (two-stream, for droplets that scatter mostly forward).
float bright(float d, float mu0) { float t = 0.225 * 60.0 * pow(d, 2.2) / (0.5 + max(mu0, 0.0)); return t / (1.3333 + t); }

void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0, off = (v - uCenter) * uSize * 0.5;
  if (uKind == 3) { float r = length(off) / uDpr; float g = exp(-r * r / 1.6) + 0.12 * exp(-r * r / 14.0); o = vec4(uTint * g * uShow, 0.0); return; }
  vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y);
  float c = dot(uN, rd), b = (1.0 + uAlt) * c, q = uAlt * (2.0 + uAlt), s = length(cross(uN, rd)) * (1.0 + uAlt);
  float hit2 = uAlt < 40.0 ? b * b - q : 1.0 - s * s, foot = sqrt(q) * uPixel;
  float cover = c < 0.0 ? clamp(0.5 + (1.0 - s) / max(foot, 1e-9), 0.0, 1.0) : 0.0, t = 1e9;
  vec3 col = vec3(0.0); float a = 0.0;
  if (uKind == 2) {
    // Only the glare in the eye, for a star too small to show its face. The face itself is drawn by star.js.
    // A sun lights up the eye as much as its distance lets it: a near one dazzles, a far one is a star among the others.
    float r = length(off) / uDpr, R = uDisc / uDpr, l = max(r - R * 0.7, 0.0) / max(uGlow, 0.05), small = 1.0 - smoothstep(4.0, 26.0, R);
    vec3 glare = mix(uTint, vec3(1.0), 0.35) * (0.9 / (1.0 + pow(l / 1.9, 2.6))) + uTint * 0.05 * exp(-l / 11.0);
    o = vec4((glare * small + mix(uTint, vec3(1.0), 0.5) * cover * 1.6 * (1.0 - smoothstep(1.5, 3.0, R))) * uShow * min(1.0, 0.35 + uGlow), 0.0); return;
  }
  vec3 near = uAlt < 40.0 ? (1.0 + uAlt) * uN - rd * b : (1.0 + uAlt) * (uN - rd * c), p, dn;
  float root = sqrt(max(hit2, 0.0));
  if (uAlt < 40.0) { t = q / (-b + root); dn = uAlt * uN + rd * t; p = normalize(uN + dn); } else { t = -b - root; p = normalize(near - rd * root); dn = vec3(9.0); }
  vec3 out0 = p; float open_ = 1.0;
  if (uKind == 4) {
    // Too small to pull itself round: the ray is walked inward until it meets the real, uneven ground.
    cover = 0.0; if (c < 0.0 && root > 0.0) {
      vec3 Q = uFrame * near, D = uFrame * rd, q = Q, at_ = Q; float go = -root, was = go, best = 1e9, close_ = max(foot * 0.35, 2e-5); bool in_ = false;
      for (int i = 0; i < 76; i++) { q = Q + D * go; float l = length(q), f = l - textureLod(uShape, polar(q / l), 0.0).a; if (f < best) { best = f; at_ = q; } if (f < close_) { in_ = true; break; } was = go; go += max(f * 0.55, close_); if (go > root) break; }
      if (in_) for (int i = 0; i < 5; i++) { float mid = 0.5 * (was + go); q = Q + D * mid; float l = length(q); if (l - textureLod(uShape, polar(q / l), 0.0).a < close_) { go = mid; at_ = q; } else was = mid; }
      cover = clamp(1.0 - (best - close_) / max(foot, 1e-6), 0.0, 1.0);
      vec3 qb = normalize(at_); out0 = normalize(textureLod(uShape, polar(qb), max(0.0, log2(foot * 40.0))).rgb) * uFrame; p = qb * uFrame; t = length(at_ - uFrame * uN * (1.0 + uAlt)); if (uAlt < 40.0) dn = p - uN;
      // Its own hills stand in its light.
      vec3 S = uFrame * uSun; float w = 0.02; at_ += uFrame * out0 * 0.012; for (int i = 0; i < 14; i++) { vec3 h = at_ + S * w; float l = length(h); if (l > 1.0) break; float f = l - textureLod(uShape, polar(h / l), 0.0).a; open_ = min(open_, 0.5 + f * 14.0 / (0.25 + w * 4.0)); if (open_ <= 0.0) break; w += max(0.022, abs(f) * 0.6); } open_ = clamp(open_, 0.0, 1.0);
    }
  }
  if (cover > 0.0) {
    vec3 pb = uFrame * p, nb = uFrame * uN, db = uFrame * dn;
    float mu = max(-dot(p, rd), 0.02), spread = max(t, uAlt) * uPixel / sqrt(mu), W = float(textureSize(uMap, 0).x);
    vec2 uv = vec2(atan(pb.y, pb.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(pb.z, -1.0, 1.0)) / PI);
    float lod = max(0.0, log2(spread * W / 6.2832));
    // Close to the clouds the map runs out: finer wisps, drawn out along the winds, carry on from it.
    vec3 alb = pow(textureLod(uMap, uv, lod).rgb, vec3(2.2)) * uTint, n = out0;
    if (uKind == 1 && uDetail > 0.0) {
      // Down among the clouds the map runs out. Between its points it is drawn through smooth curves, then finer weather is
      // grown: grains smeared along the way the wind blows there, round every storm and down every belt, each size bending the next.
      float close_ = uDetail * smoothstep(1.6, 0.0, lod); vec3 east0 = normalize(cross(uPole, p) + 1e-6), north0 = cross(p, east0); float lat = max(sqrt(1.0 - pb.z * pb.z), 0.12);
      vec3 even = curved(uv, W); alb = mix(alb, pow(even, vec3(2.2)) * uTint, smoothstep(1.0, 0.0, lod));
      vec2 px = vec2(1.0 / W, 2.0 / W) * 2.5; vec3 lum = vec3(0.3, 0.55, 0.15);
      vec2 rise = vec2(dot(textureLod(uMap, uv + vec2(px.x, 0.0), 1.5).rgb - textureLod(uMap, uv - vec2(px.x, 0.0), 1.5).rgb, lum) / lat, dot(textureLod(uMap, uv + vec2(0.0, px.y), 1.5).rgb - textureLod(uMap, uv - vec2(0.0, px.y), 1.5).rgb, lum));
      vec2 along = vec2(rise.y, -rise.x); if (along.x < 0.0) along = -along; along = normalize(along + vec2(0.035, 0.0));        // where nothing stands out, the wind runs along the belts
      vec2 sunward = normalize(vec2(dot(uSun, east0), -dot(uSun, north0)) + 1e-5); float amount = 1.0, relief = 0.0, size = 1.0 / W * 1.6;
      for (int k = 0; k < 4; k++) {
        float seen = smoothstep(1.2, 3.5, size * 6.2832 * lat / spread); if (seen <= 0.0) break;
        vec2 at = vec2(uv.x, uv.y * 0.5) / size + float(k) * 17.3; vec2 step_ = along * vec2(1.0 / lat, 1.0) * 0.85, off = normalize(sunward - along * dot(sunward, along) * 0.8 + 1e-5) * vec2(1.0 / lat, 1.0) * 0.9; float a = 0.0, b_ = 0.0;
        for (int t = -5; t <= 5; t++) { float g = 1.0 - abs(float(t)) * 0.165; vec2 c = at + step_ * float(t); a += g * (textureLod(uScars, c / 128.0, 0.0).r - 0.5); b_ += g * (textureLod(uScars, (c + off) / 128.0, 0.0).r - 0.5); }
        // Calm here, torn there: the streaks come and go in drifts, strongest where the map itself is busy.
        float torn = smoothstep(0.32, 0.68, textureLod(uScars, at / 128.0 / 11.0 + 0.4, 0.0).g) * (0.35 + 0.65 * smoothstep(0.0, 0.1, length(rise))) + 0.12, part = seen * torn * (1.0 - 0.17 * float(k));
        amount += part * a * 0.11; relief += part * (a - b_) * 0.15;
        float w = a * 0.9, C = cos(w), S = sin(w); along = vec2(C * along.x - S * along.y, S * along.x + C * along.y); size *= 0.36;
      }
      // Bright clouds stand higher: the side toward the sun is lit, the far side falls into shade.
      vec2 reach_ = sunward * vec2(1.0 / lat, 1.0) * vec2(1.0, 2.0) / W * 1.6; relief += dot(even - curved(uv + reach_, W), lum) * 2.6;
      alb *= clamp(mix(1.0, amount + relief * (0.5 + 0.8 * (1.0 - clamp(dot(p, uSun), 0.0, 1.0))), close_), 0.45, 1.7);
    }
    vec3 east = normalize(cross(uPole, p) + 1e-6), north = cross(p, east);
    if (uSloped.x != 0.0) { vec2 g = (textureLod(uSlopes, uv, max(0.0, log2(spread * float(textureSize(uSlopes, 0).x) / 6.2832))).rg * 255.0 - 128.0) / 200.0; n -= (east * g.x * uSloped.x + north * g.y * uSloped.y) * (uWater < 0.0 ? 1.0 - textureLod(uMap, uv, lod).a : 1.0); }
    float low = 1.0, high = 0.0; vec3 lean = vec3(0.0), share = vec3(0.0);
    { vec3 w = abs(pb); float first = max(w.x, max(w.y, w.z)); share = smoothstep(vec3(first - 0.1), vec3(first), w); share /= share.x + share.y + share.z; }
    if (uCraters > 0.0 || uWorn > 0.0) {
      float shade = 0.0;
      for (int F = 0; F < 3; F++) { float part = share[F]; if (part < 0.002) continue;
        // Old scarred plains here, stream-cut hills there; where nothing ever wore the ground down, only scars.
        float worn = uWorn; if (worn > 0.0 && worn < 1.0) worn = smoothstep(0.38, 0.62, textureLod(uHills, turn(pb, F).xy * 0.83 + uSeed * 0.13, 3.0).a + uWorn - 0.5);
        float force = mix(uCraters, 0.85, worn);
        for (int k = 0; k < ${TILES.length}; k++) {
          float l = max(0.0, log2(spread * TILE[k] * float(textureSize(uScars, 0).x))); if (l > 9.0) continue; vec2 q = place(pb, nb, db, F, k); vec4 m = vec4(0.0);
          if (worn < 0.98) m += (1.0 - worn) * scarred(uScars, q, k, l); if (worn > 0.02) m += worn * scarred(uHills, q + 31.0, k, l);
          vec2 sl = m.rg / 100.0; lean += part * force * back(vec3(sl * sign(turn(pb, F).z), 0.0), F) * (k == 0 ? 0.75 : 1.0);
          shade += part * force * (m.b - 0.5) * (k == 0 ? 0.8 : 0.5); if (k == 0) low += part * (m.a - 1.0); high += part * (m.a - 0.35) * (k == 0 ? 0.6 : k == 1 ? 0.5 : k == 2 ? 0.3 : 0.18);
        } }
      float steep = dot(lean, lean); lean /= sqrt(1.0 + steep * 2.0);      // loose rock slides before it stands steeper than about 35 degrees
      alb *= clamp(1.0 + shade * 1.3, 0.4, 2.0);
      // Soil slides off steep slopes and leaves bare stone; it gathers in the hollows.
      alb = mix(alb, vec3(dot(alb, vec3(0.33))) * vec3(0.92, 0.86, 0.8) + 0.012, uWorn * 0.55 * smoothstep(0.12, 0.6, steep));
    }
    float wet = 0.0;
    if (uWater != 0.0) {
      float k = textureLod(uMap, uv, lod).a; wet = uWater > 0.0 ? 1.0 - k : k * (1.0 - smoothstep(0.15, 0.45, min(alb.r, min(alb.g, alb.b))));
      if (uWater < 0.0) alb *= mix(vec3(1.0), vec3(2.4, 2.9, 2.7), wet * (1.0 - smoothstep(0.012, 0.05, max(alb.g, alb.b))));      // the photographs show open sea darker than it is
      // Between the points of the map the shore follows the lie of the land: bays, capes and islands.
      float near_ = smoothstep(0.6, 0.12, spread * W / 6.2832); if (near_ > 0.0) {
        float shore = wet - high * 3.2 * wet * (1.0 - wet), e = clamp(spread * W * 0.16, 0.012, 0.5), sharp = smoothstep(0.5 - e, 0.5 + e, shore);
        alb = mix(alb, (alb + 0.03) * vec3(1.7, 1.55, 1.25), near_ * (1.0 - sharp) * smoothstep(0.36, 0.5, shore) * 0.8); wet = mix(wet, sharp, near_);
      }
    }
    // Shallow or deep, water changes color slowly: the map's own grain would show as blotches.
    if (wet > 0.0) { vec3 wide = pow(textureLod(uMap, uv, lod + 4.0).rgb, vec3(2.2)) * uTint, w3 = vec3(0.3, 0.55, 0.15); alb = mix(alb, wide * clamp(dot(alb, w3) / max(dot(wide, w3), 1e-4), 0.75, 1.4), wet * smoothstep(1.5, 0.0, lod)); }
    n -= (lean * uFrame) * (1.0 - wet);
    n = normalize(n);
    float up = dot(out0, uSun), lam = max(dot(n, uSun), 0.0) * smoothstep(-uStarR - 0.004, uStarR + 0.02, up), sun = open_, m = max(dot(n, -rd), 0.03);
    for (int i = 0; i < 4; i++) if (uShade[i].w > 0.0) { vec3 k = uShade[i].xyz - p; float al = dot(k, uSun); if (al > 0.0) { float soft = uStarR * al + 1e-4; sun *= smoothstep(uShade[i].w - soft, uShade[i].w + soft, length(k - uSun * al)); } }
    if (uRings.y > 0.0) { float h = dot(uSun, uPole), k = -dot(p, uPole) / (abs(h) < 1e-4 ? 1e-4 : h); if (k > 0.0) sun *= 1.0 - 0.82 * ringAt(length(p + uSun * k), spread + uStarR * k * 2.0).a; }
    vec3 Tsun = uAir.w > 0.0 ? sunlight(up, 1.0) : vec3(1.0); float haze = smoothstep(0.03, 0.2, uAir.g), day = max(up, 0.0);
    // Bare ground throws light back at the sun, so a full moon has no dark edge. Clouds and the ground under real air do have one.
    float shine = uKind != 1 ? mix(lam / max(lam + m, 1e-3) * 1.7 * pow(lam, 0.18), lam * 1.05, haze) : pow(lam, 0.96) * pow(m, 0.12) * 1.05;
    vec3 skyLight = uAir.rgb * 0.8 * day;
    vec3 other = uLight2 * max(dot(n, uSun2), 0.0) * smoothstep(-0.02, 0.05, dot(out0, uSun2)), lit = alb * (shine * sun * Tsun + skyLight * sun + 0.0012 + uNightly + other);
    if (wet > 0.0) {
      // Open water: dark, a mirror at the edges, and a broad blaze where waves tip the star's light our way. Winds roughen it in patches.
      float wind = textureLod(uHeat, uv * vec2(5.0, 2.5), max(0.0, log2(spread * 400.0))).r, slick = textureLod(uHeat, uv * vec2(23.0, 9.0) + 0.3, max(0.0, log2(spread * 1900.0))).r;
      // The same sea laid over itself at four sizes, each running its own way. What is too fine to see still roughens the glitter.
      vec3 tip = vec3(0.0); float foam = 0.0, a2 = 0.0, blow = 0.55 + 0.9 * wind + 0.5 * (slick - 0.45);
      for (int F = 0; F < 3; F++) { float part = share[F]; if (part < 0.002) continue; vec2 q2 = place(pb, nb, db, F, 2), q3 = place(pb, nb, db, F, 3), sum = vec2(0.0); float left = 0.0, white = 0.0;
        for (int k = 0; k < 4; k++) {
          float F2 = k == 0 ? TILE[2] : k == 1 ? TILE[3] : k == 2 ? TILE[3] * 2.23607 : TILE[3] * 9.8995, hold = k == 0 ? 0.5 : k == 1 ? 1.0 : k == 2 ? 0.7 : 0.6;
          vec2 q = k == 0 ? q2 + uTime * vec2(0.0021, 0.0009) : k == 1 ? q3 + uTime * vec2(0.013, 0.0055) : k == 2 ? vec2(2.0 * q3.x + q3.y, 2.0 * q3.y - q3.x) + uTime * vec2(0.021, -0.017) : vec2(7.0 * (q3.x - q3.y), 7.0 * (q3.x + q3.y)) + uTime * vec2(-0.03, 0.062);
          vec4 m = textureLod(uWaves, q, max(0.0, log2(spread * F2 * 512.0))); vec2 g = (m.rg * 255.0 - 128.0) / 160.0; left += hold * hold * max(m.a * 0.398 - dot(g, g), 0.0);
          if (k == 2) g = vec2(2.0 * g.x - g.y, g.x + 2.0 * g.y) / 2.23607; else if (k == 3) g = vec2(g.x + g.y, g.y - g.x) * 0.7071;
          sum += g * hold; if (k == 1 || k == 2) white += m.b * smoothstep(0.35, 0.7, wind + (k == 1 ? 0.1 : 0.0));
        }
        tip += part * back(vec3(sum * sign(turn(pb, F).z), 0.0), F); a2 += part * left; foam += part * white; }
      vec3 wn = normalize(p - (tip * uFrame) * blow * 1.1), V = -rd, Hh = normalize(uSun + V); a2 = max(a2 * blow * blow * 0.5, 0.0016);
      float NoV = max(dot(wn, V), 0.03), NoL = max(dot(wn, uSun), 0.0) * smoothstep(-0.02, 0.03, up), NoH = max(dot(wn, Hh), 0.0), dd = NoH * NoH * (a2 - 1.0) + 1.0;
      float D = a2 / (PI * dd * dd), Vis = 0.5 / (NoL * sqrt(NoV * NoV * (1.0 - a2) + a2) + NoV * sqrt(NoL * NoL * (1.0 - a2) + a2) + 1e-5), F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Hh), 0.0), 5.0), Fv = 0.02 + 0.98 * pow(1.0 - NoV, 5.0) / (1.0 + 18.0 * a2);
      // Light that has gone into a wave comes out through its thin crest.
      float crest = clamp(dot(tip * uFrame, uSun) * 1.6 + 1.0, 0.45, 2.2);
      vec3 sea = alb * 0.78 * crest * (day * sun * Tsun + skyLight) * (1.0 - Fv) + Fv * (skyLight * 1.5 + 0.12 * Tsun * day) + Tsun * sun * min(PI * D * Vis * F * NoL, 6.0) * 0.8;
      sea = mix(sea, vec3(0.72) * (day * sun * Tsun + skyLight), clamp(foam, 0.0, 1.0) * 0.8);
      lit = mix(lit, sea, wet);
    }
    if (uWater < 0.0) { float town = textureLod(uNight, uv, lod).r; lit += mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.74, 0.42), smoothstep(0.5, 1.0, town)) * pow(town, 2.2) * smoothstep(0.02, -0.12, up) * 1.1; }
    if (uLava > 0.0) { // A lava sea wears a dark skin of plates that drift, crack and glow along their seams.
      float pool = textureLod(uSlopes, uv, lod).b, S = float(textureSize(uShape, 0).x), seam = 0.0;
      for (int k = 0; k < 2; k++) { float F = k == 0 ? 0.8 : 2.7, l = max(0.0, log2(spread * F * S)); vec3 w = pow(abs(pb), vec3(9.0)); w /= w.x + w.y + w.z; for (int f = 0; f < 3; f++) if (w[f] > 0.02) { vec3 c = textureLod(uShape, turn(pb, f).xy * F + float(k * 3 + f) * 0.37, l).rgb; seam += w[f] * (k == 0 ? 0.6 : 0.3) * smoothstep(0.17, 0.0, c.r) * (0.4 + c.g); } }
      float hot = smoothstep(0.05, 0.6, pool) * (0.13 + seam) * (0.55 + 0.45 * uLava) + pool * pool * 0.1;
      lit = mix(lit, lit * 0.35, smoothstep(0.3, 0.8, pool)) + mix(vec3(0.9, 0.07, 0.008), vec3(2.2, 0.75, 0.14), clamp(hot, 0.0, 1.0)) * hot * 1.3; }
    vec3 T = vec3(1.0), air = vec3(0.0); float cs = dot(rd, uSun);
    float below = uAlt < 0.1 ? 1.0 - exp(-uAlt / max(uAir.w, 1e-5)) : 1.0;      // the air thins out overhead as the camera sinks into it
    if (uAir.w > 0.0) air = airOver(m, up, cs, below, T);
    col = (lit * T + air) * uLit;
    if (uCloud.x > 0.0) {
      // Clouds stand kilometers high: seen aslant they shift, their sunward flanks are lit, and their shadows fall beside them.
      vec2 flip = vec2(uCloud.z, uCloud.w), cuv = vec2(uv.x * uCloud.z + uCloud.y, uCloud.w > 0.0 ? uv.y : 1.0 - uv.y); float lat = max(sqrt(1.0 - pb.z * pb.z), 0.15), cl = max(0.0, log2(spread * float(textureSize(uClouds, 0).x) / 6.2832) - 0.25);
      vec2 to = vec2(dot(uSun, east) / lat, -2.0 * dot(uSun, north)) / 6.2832 * flip, view = vec2(-dot(rd, east) / lat, 2.0 * dot(rd, north)) / 6.2832 * flip / m;
      vec2 foot_ = cuv; cuv += view * 0.0011;
      float d = cloudAt(cuv, cl);
      // Between the points of the map the edges are eaten into billows, by the same boiling that drives the stars.
      float fine = smoothstep(1.2, 0.0, cl) * smoothstep(0.02, 0.2, d) * (1.0 - smoothstep(0.55, 0.95, d));
      if (fine > 0.0) { float e = 0.0; for (int k = 0; k < 2; k++) { float Fq = k == 0 ? 34.0 : 131.0; e += (textureLod(uHeat, cuv * vec2(Fq * 2.0, Fq), max(0.0, log2(spread * Fq * 163.0))).r - 0.46) * (k == 0 ? 0.6 : 0.4); } d = clamp(d + e * fine * 0.55, 0.0, 1.0); }
      float reach = 0.0016 / max(up, 0.16), ahead = 0.6 * cloudAt(cuv + to * reach, cl + 0.4) + 0.4 * cloudAt(cuv + to * reach * 2.6, cl + 1.2);
      float R = bright(d, up), dark = bright(cloudAt(foot_ + to * 0.0011 / max(up, 0.12), cl + 0.7), up), grazing = 1.0 - smoothstep(0.1, 0.8, up);
      vec3 Tc = vec3(1.0), airC = vec3(0.0), Ts = vec3(1.0); if (uAir.w > 0.0) { airC = airOver(m, up, cs, min(0.5, below), Tc); Ts = sunlight(up, 0.5); }
      float flank = clamp(1.0 + (d - ahead) * (1.0 + 2.2 * grazing), 0.35, 1.5) * (0.9 + 0.1 * m);
      vec3 top_ = uMist * 1.12 * Ts * smoothstep(-0.02, 0.05, up) * max(up, 0.02) * flank * sun + uMist * (skyLight * 0.5 + uNightly + uLight2 * max(dot(p, uSun2), 0.0));
      float hide = R / (R + (1.0 - R) * 0.55) * smoothstep(0.0012, 0.006, uAlt);
      col = mix((lit * (1.0 - 0.72 * dark * smoothstep(-0.05, 0.1, up)) * T + air) * uLit, (top_ * Tc + airC) * uLit, hide);
    }
    if (uGlow > 0.0) col += vec3(1.0, 0.24, 0.05) * uGlow * 0.32 * (0.35 + 1.6 * dot(alb, vec3(0.4)));
    col *= cover; a = cover;
  }
  if (uAir.w > 0.0 && cover < 1.0 && (c < 0.0 || uAlt < uAir.w * 9.0)) {
    // The thin bright line of air standing up from the edge.
    float H = max(uAir.w, 1.1 * foot), h = max(s - 1.0, 0.0), thin = exp(-h / H), mu0 = dot(normalize(near), uSun); float half_ = 0.5 * sqrt(6.2832 / uAir.w), here = exp(-uAlt / uAir.w), up_ = here / (abs(c) + exp(-11.0 * abs(c)) / half_), way = c < 0.0 ? max(2.0 * half_ * thin * uAir.w / H - up_, 0.0) : up_; if (c >= 0.0) { thin = here; mu0 = dot(uN, uSun); h = uAlt; } vec3 crossed = uAir.rgb * way;
    vec3 seen = 1.0 - exp(-crossed), sunny = exp(-TAKES * mass(mu0) * 0.55 * thin) * dusk(mu0, sqrt(2.0 * h));
    vec3 g = 0.25 * phase(dot(rd, uSun)) * 1.5 * seen * sunny * mix(1.0, smoothstep(-0.05, 0.35, mu0), 0.6);
    col += (1.0 - cover) * g * uLit; a += (1.0 - cover) * dot(seen, vec3(0.3)) * smoothstep(-0.3, 0.1, mu0);
  }
  if (uRings.y > 0.0) {
    vec3 O = (1.0 + uAlt) * uN; float den = dot(rd, uPole), tr = -dot(O, uPole) / (abs(den) < 1e-6 ? 1e-6 : den); vec3 k = O + rd * tr;
    vec3 out_ = k / max(length(k), 1e-6); vec4 r = tr > 0.0 ? ringAt(length(k), tr * uPixel * length(out_ - uPole * dot(out_, rd) / (abs(den) < 1e-4 ? 1e-4 : den))) : vec4(0.0);
    if (tr > 0.0 && r.a > 0.0) {
      // The pieces are never spread quite evenly round: clumps shear out into long trailing streaks.
      float rad = length(k); vec3 kb = uFrame * k; float az = atan(kb.y, kb.x) / 6.2832, see = max(0.0, log2(tr * uPixel * 420.0 / max(abs(den), 0.15)));
      float clump = textureLod(uHeat, vec2(rad * 5.0, az * 3.0 + rad * 2.2), max(see - 1.0, 1.0)).r - 0.46, streak = textureLod(uHeat, vec2(rad * 31.0, az * 9.0 + rad * 19.0), see + 1.6).r - 0.46;
      float al = dot(k, uSun), d1 = sqrt(max(dot(k, k) - al * al, 0.0)), soft = 0.02 + uStarR * abs(al), dark = al < 0.0 ? smoothstep(1.0 - soft, 1.0 + soft, d1) : 1.0;
      // Sunlight scatters among the pieces: off the lit face, or through it to the dark one, where thin rings outshine thick.
      float solid = clamp(r.a * (1.0 + clump * 0.35 + streak * 0.3), 0.0, 0.985), deep_ = -log(1.0 - solid), mv = max(abs(den), 0.06), ms = max(abs(dot(uSun, uPole)), 0.32);      // near an equinox the real ones go nearly dark; these do not
      bool front = dot(O, uPole) * dot(uSun, uPole) > 0.0; float cloth = 1.0 - exp(-deep_ * min(1.0 / mv, 2.2 + 0.6 / mv));
      float off_ = ms / (mv + ms) * (1.0 - exp(-deep_ * (1.0 / mv + 1.0 / ms))), through = deep_ / mv * exp(-deep_ * 0.5 * (1.0 / ms + 1.0 / mv)) * 0.5, look = front ? off_ * 1.5 + 0.12 * solid : min(through, 0.5) * 1.1 + 0.05 * solid;
      vec3 rc = pow(r.rgb, vec3(2.2)) * vec3(1.0, 0.94, 0.84) * uLit * look * (dark + 0.012) * (1.0 + clump * 0.4);
      rc *= 1.0 + 0.35 * pow(max(-dot(rd, uSun), 0.0), 12.0);           // no shadows show with the sun behind us
      rc *= 1.0 + uDust * 4.0 * pow(max(dot(rd, uSun), 0.0), 5.0);      // fine dust shines brightest when its star is behind it
      if (cover < 0.5 || tr < t) { col = rc + col * (1.0 - cloth); a = cloth + a * (1.0 - cloth); } else { col += rc * (1.0 - a); a += cloth * (1.0 - a); }
    }
  }
  o = vec4(col, a) * uShow;
}`;
const PATH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; uniform vec3 uRight, uUp, uLook; uniform vec2 uTan; out float along;
void main() { float f = dot(aPos, uLook); along = float(gl_VertexID) / 160.0; gl_Position = vec4(dot(aPos, uRight) / uTan.x, dot(aPos, uUp) / uTan.y, 0.0, f); }`;
const PATH_FS = `#version 300 es
precision highp float;
in float along; uniform vec3 uTint; uniform float uShow; out vec4 o; void main() { o = vec4(uTint * uShow * (0.25 + 0.75 * along * along), 0.0); }`;

// The Earth map keeps its water in the alpha channel, which must not be multiplied into its colors on the way.
const picture = async src => /webp$/.test(src) ? createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => no(new Error('map missing')); i.src = src; });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Earth itself wears the maps of the Earth project: large screens the first of each, small ones the second.
const MAPS = '../earth/textures/', EARTH = { earth: [MAPS + 'albedo_4k.webp', 'assets/worlds/earth-2k.webp'], clouds: ['assets/worlds/clouds-4k.webp', 'assets/worlds/clouds.jpg'], lights: [MAPS + 'lights_4k.jpg', MAPS + 'lights_4k.jpg'], 'earth-slopes': [MAPS + 'normal_4k.jpg', MAPS + 'normal_2k.jpg'] };
/** How much air stands over a world, for red, green and blue, and how fast it thins (in its radii). */
function airOf(b) {
  if (b.haze) return b.haze; if (!b.sky) return [0, 0, 0, 0];
  const [r, g, u, h] = b.sky, most = Math.max(r, g, u), much = b.deep ? 0.09 : Math.min(0.7, h * 24);
  return [...[r, g, u].map(v => much * (v / most) ** 1.7), b.deep ? 0.002 : 0.0014 + h * 0.09];
}

export class Worlds {
  static create(e) { return e.worlds ??= compileAll(e.gl, { pass: [VS, FS], path: [PATH_VS, PATH_FS] }).then(p => new Worlds(e, p)); }
  constructor(e, p) {
    Object.assign(this, { e }, p); this.maps = new Map(); this.marks = [];
    const gl = e.gl; this.white = e.picture(1, 1, new Uint8Array([255, 255, 255, 255])); this.level = e.picture(1, 1, new Uint8Array([128, 128, 128, 255]));
    this.line = gl.createBuffer(); this.lineVao = gl.createVertexArray();
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line); gl.bufferData(gl.ARRAY_BUFFER, 161 * 12, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  map(name, load) {
    if (!this.maps.has(name)) {
      const slot = { tex: null }; this.maps.set(name, slot);
      slot.wait = load().then(t => { slot.tex = t; }).catch(err => { console.warn('map', name, err); });
    }
    return this.maps.get(name);
  }
  file(name) {
    return this.map(name, async () => {
      const small = (window.Pace?.level ?? 0) || Math.min(innerWidth, innerHeight) < 700, img = await picture(EARTH[name] ? EARTH[name][small ? 1 : 0] : name === 'moon' ? `assets/moon-lroc-${small ? 2 : 4}k.jpg` : name === 'rings' ? 'assets/worlds/rings.png' : `assets/worlds/${name}.jpg`);
      const gl = this.e.gl, t = this.e.picture(img.width, img.height, img), x = gl.getExtension('EXT_texture_filter_anisotropic');
      if (name === 'rings') gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return t;
    });
  }
  /** How much of its ground has been worn into hills, by rain, wind or ice, instead of keeping its craters. */
  worn(b) { return b.lump ? 0 : b.map ? { earth: 1, mars: 0.62 }[b.map] ?? 0 : !b.crust ? 0 : b.crust.rain ? 1 : b.crust.molten ? 0.6 : b.parent ? b.craters < 0.8 ? 0.45 : 0.3 : 0.72; }
  /** Fetch or grow what a world is covered with. */
  dress(b) {
    const need = [];
    if (b.lump) need.push(b.shapeSlot = this.map(b.name + ' shape', async () => { const s = lumpShape(b.lump), gl = this.e.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, s.width, s.height, 0, gl.RGBA, gl.FLOAT, s.data); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }));
    if (b.map) need.push(b.mapSlot = this.file(b.map));
    if (b.slopes) need.push(b.slopeSlot = this.file(b.slopes));
    if (b.hoops) need.push(b.ringSlot = this.map(b.name + ' rings', async () => { const s = strip(b.hoops), gl = this.e.gl, t = this.e.picture(s.width, 1, s.bytes); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); return t; }));
    else if (b.rings) need.push(b.ringSlot = this.file('rings'));
    if (b.bands) need.push(b.mapSlot = this.map(b.name, async () => { const m = await make('weather', { bands: b.bands, ...b.air }, b.seed); return this.e.picture(2048, 1024, m.bytes); }));
    if (b.crust) { const made = make('crust', b.crust, b.seed); need.push(b.mapSlot = this.map(b.name, async () => this.e.picture(2048, 1024, (await made).bytes)), b.slopeSlot = this.map(b.name + ' slopes', async () => this.e.picture(2048, 1024, (await made).slopes))); }
    if (b.cloud) need.push(this.file('clouds')); if (b.map === 'earth') need.push(b.nightSlot = this.file('lights'));
    if (this.worn(b)) need.push(this.map('hills', async () => { const m = await make('hills', {}, 8); return this.e.picture(1024, 1024, m.bytes); }));
    if (b.crust?.sea || b.map === 'earth') need.push(this.map('waves', async () => { const m = await make('waves', {}, 3); return this.e.picture(512, 512, m.bytes); }));
    if (b.craters || this.worn(b)) need.push(this.map('scars', async () => { const m = await make('scars', {}, 5); return this.e.picture(1024, 1024, m.bytes); }));
    return Promise.all(need.map(s => s.wait));
  }

  /** target: the world the camera is over, or null for the star. Its camera distances are in its own radii. */
  draw(cam, sys, target, { star = true } = {}) {
    const e = this.e, gl = e.gl, R = target ? target.km : sys.star.km, O = target ? target.p : [0, 0, 0], eye = O.map((v, i) => v + cam.n[i] * (cam.alt + 1) * R), show = cam.seen ?? 1;
    this.marks = [];
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const blocked = d => {       // hidden behind the disc being visited
      const l = Math.hypot(...d), c = dot(cam.n, d) / l * (cam.alt + 1), q = (cam.alt + 1) ** 2 - (target?.lump ? 0.3 : 1); return c < 0 && c * c > q && l > R * Math.sqrt(q);
    };
    // A star larger on the sky than the planet before it still shows all round the edge.
    const covered = (d, l, size) => Math.acos(Math.max(-1, Math.min(1, -dot(cam.n, d) / l))) + Math.asin(Math.min(1, size / l)) < Math.asin(1 / (1 + cam.alt));
    if (show > 0.01 && sys.path) {
      const u = e.use(this.path, cam), lines = new Float32Array(161 * 3); gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line);
      for (const b of sys.bodies) {
        if (b.parent && !(target && (target === b.parent || target.parent === b.parent)) ) continue; const w = sys.path(b); if (!w) continue;
        const away = Math.hypot(...b.p.map((v, i) => v - eye[i])), fade = show * Math.min(1, Math.max(0, away / b.km / 60 - 1)) * (target || sys.hole ? 0.2 : 0.42); if (fade < 0.01) continue;
        // The line ends exactly at the planet.
        const S = 1 / Math.max(1, Math.hypot(...eye));
        w.forEach((p, i) => { for (let k = 0; k < 3; k++) lines[i * 3 + k] = (p[k] - eye[k]) * S; });
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines); gl.uniform3fv(u.uTint, [0.32, 0.42, 0.6]); gl.uniform1f(u.uShow, b.parent ? fade * (b.lump ? 0.55 : 1) : fade);
        let from = 0; for (let i = 0; i <= 161; i++) if (i === 161 || blocked(w[i].map((v, k) => v - eye[k]))) { if (i - from > 1) gl.drawArrays(gl.LINE_STRIP, from, i - from); from = i + 1; }
      }
    }
    if (show > 0.01 && sys.mates) {
      const u = e.use(this.path, cam), lines = new Float32Array(161 * 3), S = 1 / Math.max(1, Math.hypot(...eye)); gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line);
      for (const n of sys.mates.orbits) {
        const w = sys.mates.path(n), end = w[160], away = Math.hypot(...end.map((v, i) => v - eye[i])), km = sys.mates.side(n).leaf?.km ?? 0, fade = show * Math.min(1, Math.max(0, away / Math.max(km, 1) / 12 - 0.5)) * (target ? 0.3 : 0.42) * (n.sure ? 1 : 0.7); if (fade < 0.01) continue;
        w.forEach((p, i) => { for (let k = 0; k < 3; k++) lines[i * 3 + k] = (p[k] - eye[k]) * S; });
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines); gl.uniform3fv(u.uTint, [0.6, 0.46, 0.3]); gl.uniform1f(u.uShow, fade);
        let from = 0; for (let i = 0; i <= 161; i++) if (i === 161 || blocked(w[i].map((v, k) => v - eye[k]))) { if (i - from > 1) gl.drawArrays(gl.LINE_STRIP, from, i - from); from = i + 1; }
      }
    }
    const list = sys.bodies.map(b => ({ b, d: b === target ? cam.n.map(v => -v * (cam.alt + 1) * R) : b.p.map((v, i) => v - eye[i]), R: b.km }));
    if (star) list.push({ b: null, d: eye.map(v => -v), R: sys.star.km });
    for (const m of sys.mates?.stars ?? []) if (m !== target) list.push({ b: null, mate: m, d: m.p.map((v, i) => v - eye[i]), R: m.km });
    for (const x of list) x.l = Math.hypot(...x.d);
    list.sort((a, b) => b.l - a.l); gl.bindVertexArray(e.none);
    let main = 0; const corner = Math.atan(Math.hypot(...e.tan)) + 0.2;
    for (const x of list) {
      const { b, d, l, mate } = x, S = mate ?? sys.star, own = b === target && !!target; if (!own && show < 0.01) continue;
      const n = own ? cam.n : d.map(v => -v / l), alt = own ? cam.alt : l / x.R - 1, f = dot(d, cam.look), px = e.focal / Math.sqrt(Math.max(1e-9, alt * (2 + alt)));
      if (alt <= 0 || !own && Math.acos(Math.max(-1, Math.min(1, f / l))) - Math.asin(Math.min(1, x.R / l)) > corner || !own && (b || mate || target) && blocked(d) && covered(d, l, x.R)) continue;
      // Something huge can reach into view while its middle is behind us: its middle then lies far off that side.
      const F = own ? f : Math.max(f, l * 0.02), cx = F > 0 ? dot(d, cam.right) / F / e.tan[0] : 0, cy = F > 0 ? dot(d, cam.up) / F / e.tan[1] : 0, dim = own ? 1 : show;
      const point = b && px < 1.3 * e.dpr, reach = b ? point ? 9 * e.dpr : px * (b.rings ? b.rings[1] * 1.15 : 1) * (1 + (b.sky?.[3] ?? 0) * 9) * 1.12 + 4 : px * 1.1 + 130 * e.dpr;
      const wide = own && alt < 1.6 || px > Math.min(e.W, e.H) * 0.6;
      if (!wide && (Math.abs(cx) > 1 + reach / e.W * 2 || Math.abs(cy) > 1 + reach / e.H * 2)) continue;
      if (own) main = px;
      else if (f > 0 && Math.abs(cx) < 1 && Math.abs(cy) < 1 && show > 0.5 && !(target && blocked(d))) { const m = { name: b ? b.short ?? b.name : mate ? mate.name ?? mate.short : sys.star.name, body: b ?? mate ?? null, sun: !b, x: (cx + 1) / 2, y: (1 - cy) / 2, r: px / e.dpr / e.scaleOut, of: b?.of }; this.marks.push(m); }
      if (!b && sys.hole) continue;      // a black hole is drawn by hole.js, behind everything here
      if (b && !point && !b.dressed && (px > 4 * e.dpr || !b.parent)) { b.dressed = true; this.dress(b); }
      const u = e.use(this.pass, { ...cam, n, alt });
      gl.uniform2f(u.uCenter, cx, cy); gl.uniform2f(u.uHalf, ...(wide ? [3, 3] : [reach / e.W * 2, reach / e.H * 2]));
      if (wide) gl.uniform2f(u.uHalf, 1 + Math.abs(cx), 1 + Math.abs(cy));
      gl.uniform1f(u.uPixel, 1 / e.focal); gl.uniform1f(u.uShow, dim); gl.uniform1f(u.uDisc, px); gl.uniform1i(u.uKind, !b ? 2 : point ? 3 : b.shapeSlot?.tex ? 4 : b.kind === 'air' && b.map !== 'earth' ? 1 : 0); bind(gl, this.pass, 'uShape', 7, b?.shapeSlot?.tex ?? (b?.lava ? e.gas.map.tex : e.black));
      gl.uniform4fv(u.uAir, b ? b.veil ??= airOf(b) : [0, 0, 0, 0]); gl.uniform1f(u.uWater, !b?.mapSlot?.tex ? 0 : b.map === 'earth' ? -1 : b.crust?.sea ? 1 : 0); gl.uniform1f(u.uNightly, sys.hole ? 0.016 : 0); gl.uniform1f(u.uSeed, (b?.seed ?? 7) % 97); bind(gl, this.pass, 'uNight', 6, b?.nightSlot?.tex ?? e.black);
      bind(gl, this.pass, 'uHeat', 3, e.gas.temperature);
      if (!b) { const lit = S.facts && !sys.hole ? Math.log10(S.facts.L / Math.max(1e-12, (l / 149597870.7) ** 2)) : 0; gl.uniform1f(u.uGlow, sys.mates ? Math.max(0.42, Math.min(2.2, 1.25 + 0.16 * lit)) : 1); const c = S.facts?.tone ?? blackbody(S.T); gl.uniform3fv(u.uTint, c.map((v, i) => v ** [1, 1.6, 2.2][i])); this.blank(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (px > 1.5 * e.dpr && this.star?.system === sys) {
          const face = mate ? mate.look ??= this.star.like(mate.facts, mate.seed, n) : this.star;
          const far = px * 7 + 8, x0 = (cx + 1) / 2 * e.W, y0 = (cy + 1) / 2 * e.H, lo = [Math.max(0, x0 - far), Math.max(0, y0 - far)].map(Math.floor), hi = [Math.min(e.W, x0 + far), Math.min(e.H, y0 + far)].map(Math.ceil);
          if (hi[0] > lo[0] && hi[1] > lo[1]) face.face({ ...cam, n, alt }, { gain: this.squint(px, Math.min(e.W, e.H)), show: dim * Math.min(1, (px / e.dpr - 1.5) / 1.5), box: [...lo, hi[0] - lo[0], hi[1] - lo[1]] });
        }
        continue; }
      const home = Math.hypot(...b.p), sun = b.p.map(v => -v / home);
      if (point) { const lit = 0.35 + 0.65 * (dot(sun, n) * 0.5 + 0.5), c = b.bands ? b.bands[0] : b.crust ? b.crust.tone : b.lump ? b.tint : b.map === 'mars' ? [1, 0.5, 0.28] : b.map === 'neptune' || b.map === 'uranus' ? [0.6, 0.85, 1] : [1, 0.94, 0.84]; gl.uniform3fv(u.uTint, c.map(v => (0.25 + 0.75 * v) * lit * (b.parent ? b.lump ? 0.3 : 0.75 : 1.5))); this.blank(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); continue; }
      gl.uniform3fv(u.uSun, sun); gl.uniform1f(u.uStarR, (sys.star.glow ?? sys.star.km) / home); gl.uniform3fv(u.uTint, b.bands ? [1, 1, 1] : b.crust && !b.mapSlot?.tex ? b.crust.tone : b.tint); gl.uniform3fv(u.uPole, b.pole); gl.uniformMatrix3fv(u.uFrame, true, b.frame);
      gl.uniform1f(u.uLit, b.map === 'earth' ? 1.3 : b.crust ? 1.2 : 1.08); gl.uniform3fv(u.uMist, b.mist ?? [0.8, 0.8, 0.8]); gl.uniform4fv(u.uCloud, b.cloud && this.maps.get('clouds')?.tex ? b.cloud : [0, 0, 1, 1]); bind(gl, this.pass, 'uClouds', 5, this.maps.get('clouds')?.tex ?? e.black); gl.uniform2fv(u.uRings, b.ringSlot?.tex ? b.rings : [0, 0]); gl.uniform1f(u.uDust, b.dust ?? 0); gl.uniform1f(u.uLava, b.slopeSlot?.tex ? b.lava ?? 0 : 0); gl.uniform1f(u.uGlow, b.glow ?? 0);
      let two = null, bright = 0; for (const m of sys.mates?.stars ?? []) { const v = m.p.map((q, i) => q - b.p[i]), away = Math.hypot(...v), k = m.facts.L / Math.max(1e-9, sys.star.facts.L) * (home / away) ** 2; if (k > bright) { bright = k; two = v.map(q => q / away); } }
      gl.uniform3fv(u.uSun2, two ?? [0, 0, 1]); gl.uniform3fv(u.uLight2, two ? [1, 1, 1].map(v => v * Math.min(1.4, bright)) : [0, 0, 0]);
      gl.uniform1f(u.uDetail, b.deep ? Math.min(1, Math.max(0, 1.6 - alt)) : 0);
      const scars = this.maps.get('scars')?.tex, slopes = b.slopeSlot?.tex;
      const hilly = this.maps.get('hills')?.tex, sea = this.maps.get('waves')?.tex; gl.uniform1f(u.uWorn, hilly && scars && alt < 60 ? this.worn(b) : 0); bind(gl, this.pass, 'uHills', 8, hilly ?? this.level); bind(gl, this.pass, 'uWaves', 9, sea ?? this.level);
      gl.uniform1f(u.uCraters, scars && alt < 60 ? b.craters ?? 0 : 0); gl.uniform2f(u.uSloped, ...(!slopes ? [0, 0] : b.map === 'earth' ? [-4, 4] : [1.25, 1.25]));
      bind(gl, this.pass, 'uMap', 0, b.mapSlot?.tex ?? this.white); bind(gl, this.pass, 'uSlopes', 1, slopes ?? this.level); bind(gl, this.pass, 'uScars', 2, b.deep ? e.rand : scars ?? this.level); bind(gl, this.pass, 'uRing', 4, b.ringSlot?.tex ?? e.black);
      // Whatever stands between this world and its star throws a shadow on it.
      const shade = []; for (const m of sys.bodies) if (m !== b && shade.length < 16) { const k = m.p.map((v, i) => (v - b.p[i]) / b.km), al = dot(k, sun); if (al > 0 && al * b.km < home && Math.hypot(...k.map((v, i) => v - sun[i] * al)) < 1.2 + m.km / b.km + al * (sys.star.glow ?? sys.star.km) / home) shade.push(...k, m.km / b.km); }
      while (shade.length < 16) shade.push(0); gl.uniform4fv(u.uShade, shade);
      const g = b.frame, nb = [0, 3, 6].map(i => g[i] * n[0] + g[i + 1] * n[1] + g[i + 2] * n[2]), base = [];
      for (const T of TILES) for (const [i, j, k] of [[1, 2, 0], [2, 0, 1], [0, 1, 2]]) base.push(wrap(Math.atan(nb[i] / nb[k]) * T / (Math.PI / 2)), wrap(Math.atan(nb[j] / nb[k]) * T / (Math.PI / 2)));
      gl.uniform2fv(u.uBase, base);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // Moons huddled against a far planet go unnamed until they stand apart.
    this.marks = this.marks.filter(m => !m.of || !this.marks.some(q => q.body?.name === m.of && Math.hypot((q.x - m.x) * e.W, (q.y - m.y) * e.H) < 26 * e.dpr));
    return main;
  }
  blank() { const gl = this.e.gl; bind(gl, this.pass, 'uClouds', 5, this.white); bind(gl, this.pass, 'uMap', 0, this.white); bind(gl, this.pass, 'uSlopes', 1, this.level); bind(gl, this.pass, 'uScars', 2, this.level); bind(gl, this.pass, 'uRing', 4, this.white); }
}

/** A world as the destination. */
export class World {
  static async create(e) { const all = await Worlds.create(e), { Star, squint } = await import('./star.js?v=d32b55f061'); return Object.assign(new World(), { e, all, star: await Star.create(e), squint }); }
  async open({ system, body, star, at, facing, hole }) {
    if (hole && !this.hole) { const { Hole } = await import('./hole.js?v=310f3dcb7f'); this.hole = await Hole.create(this.e); }
    if (hole) this.hole.open(hole); this.dark = !!hole; this.budget = hole ? 1.5 : undefined;
    await this.all.dress(body); body.dressed = true; this.system = system; this.body = body;
    if (star) { this.star.open({ ...star, at, facing, system }); Object.assign(this.all, { star: this.star, squint: this.squint }); }
  }
  draw(cam) {
    this.e.boil(4);
    // A blanet's sun is a black hole: it is drawn first, bending the sky, wherever its planet leaves it in view.
    if (this.dark) { const R = this.body.km, eye = this.body.p.map((v, i) => v + cam.n[i] * (cam.alt + 1) * R), l = Math.hypot(...eye); this.hole.draw({ ...cam, n: eye.map(v => v / l), alt: l / this.system.star.km - 1, veil: [...cam.n.map(v => -v), this.body.lump ? 2 : Math.sqrt(1 - 1 / (1 + cam.alt) ** 2)] }); this.e.gl.enable(this.e.gl.BLEND); }
    const disc = this.all.draw(cam, this.system, this.body);
    return { disc, bloom: 0.45, exposure: 1, marks: this.all.marks };
  }
}
