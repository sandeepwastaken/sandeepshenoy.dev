// Planets, moons and the star they share, at their true places and sizes, lit from where the star
// really is. Used on its own when a world is the destination, and by star.js for what circles it.
import { lumpShape } from './moons.js?v=96245585d5';
import { strip } from './rings.js?v=0e747a4602';
import { compileAll, bind } from './gpu.js?v=8be80949d0';
import { cross, unit, wrap } from './engine.js?v=c5f6e576e7';
import { blackbody } from './physics.js?v=6eb61a9070';
import { Aurora } from './aurora.js?v=3110fecea3';
import { Glow } from './glow.js?v=c71c57e8e7';
import { Crafts } from './craft.js?v=378a5aa1b7';
import { Tails, lively } from './small.js?v=25485faec1';
import { Rubble } from './rubble.js?v=9bb57f3e70';
import { Boil, SPAN } from './boil.js?v=760a0f0768';
import { Relief } from './relief.js?v=5f7051cd1d';
import { Storm, warmth, drift } from './storm.js?v=c179d2cf33';
import { make } from './cloud.js?v=7f94d7301a';
import { LAND, AIR, TILES } from './land.js?v=9943d122e7';


const VS = `#version 300 es
uniform vec2 uCenter, uHalf;
void main() { gl_Position = vec4(uCenter + (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * uHalf, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uRight, uUp, uLook, uN, uSun, uTint, uPole, uMist; uniform vec4 uWash;
uniform vec2 uTan, uSize, uRings, uCenter, uClose, uGrit[16]; uniform vec3 uOutward, uAlong;      // uClose: how high over the ring's sheet, and this world's size in km where the sheet comes apart into pieces
uniform float uAlt, uPixel, uStarR, uLava, uGlow, uTime, uDpr, uShow, uDisc, uDetail, uLit, uNightly;
uniform float uMany; uniform vec4 uMate; uniform vec3 uDeepB, uShelfB, uUnder;      // uMate: a second sea. x: 0 none, 1 where the two will not mix, 2 in the cold; y: how much; z: a number of its own
uniform float uBoil; uniform vec3 uDeep, uShelf, uSand;      // open water, shallow water, and what the shores are made of
uniform vec2 uSloped; uniform sampler2D uGround, uOver; uniform float uHides;
uniform vec4 uShade[4], uCloud;      // clouds: how thick, where, and which way round
uniform mat3 uFrame;
uniform int uKind;                      // 0 rock, 1 clouds, 2 the star, 3 too small to see as a disc, 4 a lump of rock
uniform sampler2D uRing, uHeat, uClouds, uNight, uShape, uWaves, uSkin;
out vec4 o;
const float PI = 3.14159265;
${LAND}// A picture enlarged through smooth curves (cubic B-splines) rather than straight lines, so its own points never show.
vec3 curved(vec2 uv, float W) {
  vec2 S = vec2(W, W * 0.5), q = uv * S - 0.5, f = fract(q), i = q - f; vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (i - 0.5 + w1 / g0) / S, b = (i + 1.5 + w3 / g1) / S;
  return g0.y * (g0.x * textureLod(uMap, a, 0.0).rgb + g1.x * textureLod(uMap, vec2(b.x, a.y), 0.0).rgb) + g1.y * (g0.x * textureLod(uMap, vec2(a.x, b.y), 0.0).rgb + g1.x * textureLod(uMap, b, 0.0).rgb);
}
uniform float uStands, uDust, uRises, uCirrus, uRains, uLush; precision highp sampler2DArray; precision highp sampler2DShadow;
uniform sampler2DArray uPhotoC, uPhotoN; uniform vec4 uPhoto, uCastX, uCastY, uCastZ; uniform sampler2DShadow uCast; uniform float uCasts;
uniform vec3 uSun2, uLight2;      // a second sun, where there is one
vec2 polar(vec3 q) { return vec2(atan(q.y, q.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(q.z, -1.0, 1.0)) / PI); }
float hash1(float n) { n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
// Which of two seas lies here, 0 or 1. Ragged at every scale down to what one can see: foot, in radii.
float lattice(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); ivec3 I = ivec3(i); float v[2]; for (int k = 0; k < 2; k++) { vec4 h = vec4(lucks(I.xy + ivec2(0, 0), I.z + k).x, lucks(I.xy + ivec2(1, 0), I.z + k).x, lucks(I.xy + ivec2(0, 1), I.z + k).x, lucks(I.xy + ivec2(1, 1), I.z + k).x); v[k] = mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); } return mix(v[0], v[1], f.z); }
float mated(vec3 p, float foot) {
  if (uMate.x < 0.5) return 0.0; vec3 q = p * 2.6 + 40.0 + uMate.z * 20.0; q += 0.6 * (vec3(lattice(q * 1.3 + 5.0), lattice(q * 1.3 + 17.0), lattice(q * 1.3 + 31.0)) - 0.5); float v = 0.0, a = 0.5, s = 1.0;
  float bias = uMate.x < 1.5 ? (uMate.y - 0.5) * 0.386 : 0.0;
  for (int i = 0; i < 18; i++) { if (foot * s * 2.6 > 0.7 || uMate.x < 1.5 && abs(v + bias) > a * 1.5) break; v += a * (lattice(q * s + float(i) * 9.0) - 0.5); a *= 0.6; s *= 2.03; q = q.yzx * vec3(1.0, -1.0, 1.0); }      // where nothing finer could change the answer, it stops
  if (uMate.x > 1.5) { float lean_ = uUnder.x == 0.0 && uUnder.y == 0.0 && uUnder.z == 0.0 ? abs(p.z) : 0.5 - 0.5 * dot(p, uUnder); return smoothstep(-0.07, 0.07, lean_ - (1.0 - uMate.y) + v * 0.35); }
  return smoothstep(-1.0, 1.0, (v + bias) / max(2e-6, foot * 2.5)); }
float inland = 0.0;      // how much of what is seen here is dry land
float ripple(float x) { float i = floor(x), t = x - i; return mix(hash1(i), hash1(i + 1.0), t * t * (3.0 - 2.0 * t)); }
// A boiling sea, close by, stands up in domes, rings and spurts (boil.js), and what is in front hides what is behind. at: where the view meets flat water;
// run: how far along the ground it moves for each meter it sinks. Back: slope, froth, how pale; far off all of it settles to its own average.
const vec3 SETTLED = vec3(0.0, 0.29, 0.46);
vec4 boiling(vec2 at, vec2 run, float pix, float tile, float seen, out float high) {
  float l = max(0.0, log2(pix * 1024.0 / ${SPAN}.0)); vec2 q = at / ${SPAN}.0, go = run / ${SPAN}.0; high = 0.0;
  if (seen > 0.0) { float top = 2.6, was = top, gap = top; vec2 a = q - go * top, b = a; for (int i = 1; i <= 32; i++) { float z = top - (top + 0.45) * float(i) / 32.0; vec2 c = q - go * z; float h = textureLod(uSkin, c, l).r * seen, g = z - h; if (g < 0.0) { float za = was, zb = z; for (int j = 0; j < 4; j++) { float zm = 0.5 * (za + zb); if (zm - textureLod(uSkin, q - go * zm, l).r * seen < 0.0) zb = zm; else za = zm; } b = q - go * 0.5 * (za + zb); high = 0.5 * (za + zb); break; } a = c; b = c; gap = g; was = z; } q = b; }
  float st = exp2(l) / 1024.0; vec4 m = textureLod(uSkin, q, l); vec2 g = vec2(textureLod(uSkin, q + vec2(st, 0.0), l).r - textureLod(uSkin, q - vec2(st, 0.0), l).r, textureLod(uSkin, q + vec2(0.0, st), l).r - textureLod(uSkin, q - vec2(0.0, st), l).r) / (2.0 * st * ${SPAN}.0 * tile);
  // A second, finer boil riding on the first.
  float l2 = l + 2.6; vec2 q2 = mat2(0.8, 0.6, -0.6, 0.8) * q * 5.0 + 0.37; q2 = vec2(4.0 * q.x - 3.0 * q.y, 3.0 * q.x + 4.0 * q.y) + 0.37; vec4 m2 = textureLod(uSkin, q2, l2); float s2 = exp2(min(l2, 9.0)) / 1024.0; vec2 g2 = vec2(textureLod(uSkin, q2 + vec2(s2, 0.0), l2).r - textureLod(uSkin, q2 - vec2(s2, 0.0), l2).r, textureLod(uSkin, q2 + vec2(0.0, s2), l2).r - textureLod(uSkin, q2 - vec2(0.0, s2), l2).r) / (2.0 * s2 * ${SPAN}.0 * tile) ; g += vec2(4.0 * g2.x + 3.0 * g2.y, 4.0 * g2.y - 3.0 * g2.x) / 5.0 * 0.55;
  return vec4(g, m.g + (m2.g - SETTLED.y) * (0.4 + 0.75 * m.g), m.b); }
// Rings are countless separate ringlets. The strip holds the broad ones; between its points ever finer ones are grown,
// each size only once it is wide enough to be seen.
vec4 ringAt(float r, float wide) {
  float span = uRings.y - uRings.x, u = (r - uRings.x) / span, pix = max(wide / span, 1e-5), whole = clamp(0.5 + min(u, 1.0 - u) / pix, 0.0, 1.0); if (whole <= 0.0) return vec4(0.0);
  vec4 there = textureLod(uRing, vec2(clamp(u, 0.0, 1.0), 0.5), clamp(log2(pix * float(textureSize(uRing, 0).x)), 0.0, 9.0));
  float grain = 0.0, F = 900.0, A = 0.55; for (int k = 0; k < 4; k++) { float seen = smoothstep(0.7, 0.25, pix * F); if (seen <= 0.0) break; grain += A * seen * (ripple(u * F + uSeed + float(k) * 71.0) - 0.5); F *= 2.7; A *= 0.8; }
  there.a = clamp(there.a * (1.0 + grain * (1.25 - there.a)), 0.0, 0.985) * whole; there.rgb *= 1.0 + 0.16 * grain; return there; }

${AIR}float cloudAt(vec2 uv, float l) { return clamp((textureLod(uClouds, uv, l).r - 0.035 - (1.0 - uCloud.x) * 0.365) / 0.965, 0.0, 1.0); }
// How much sunlight a cloud this deep throws back (two-stream, for droplets that scatter mostly forward).
float bright(float d, float mu0) { float t = 0.225 * 40.0 * pow(d, 2.0) / (0.5 + max(mu0, 0.0)); return t / (1.3333 + t); }

// How bright each photograph is on the whole, so that it can be laid over any color.
const vec3 MEAN[9] = vec3[](vec3(0.081, 0.049, 0.0125), vec3(0.291, 0.249, 0.119), vec3(0.121, 0.061, 0.032), vec3(0.382, 0.256, 0.148), vec3(0.381, 0.305, 0.162), vec3(0.218, 0.101, 0.061), vec3(0.38, 0.38, 0.39), vec3(0.208, 0.184, 0.152), vec3(0.172, 0.123, 0.03));
// One photograph, cut into patches that are each shifted and turned another way, so that nothing repeats. c: its grain, 1 on the whole; s: how it slopes, and how high it stands.
void photo(int L, vec2 q, vec2 dx, vec2 dy, float k, out vec3 c, out vec3 s) {
  c = s = vec3(0.0); q *= k; dx *= k; dy *= k; float all = 0.0; vec2 I = floor(q), f = q - I; bool low = f.x + f.y < 1.0; vec3 w3 = low ? vec3(1.0 - f.x - f.y, f.x, f.y) : vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x);
  float most = max(w3.x, max(w3.y, w3.z)); for (int i = 0; i < 3; i++) { float w = pow(w3[i] / most, 6.0) - 0.02; if (w <= 0.0) continue; ivec2 at = ivec2(I) + (low ? (i == 0 ? ivec2(0) : i == 1 ? ivec2(1, 0) : ivec2(0, 1)) : (i == 0 ? ivec2(1) : i == 1 ? ivec2(1, 0) : ivec2(0, 1)));
    float a = luck(at, 21) * 6.2831853, C = cos(a), S = sin(a); vec2 d = q - vec2(at), o = vec2(luck(at, 22), luck(at, 23)); mat2 M = mat2(C, S, -S, C); vec3 p = vec3(M * d + o, float(L)); vec2 gx = M * dx, gy = M * dy;
    vec3 m = textureGrad(uPhotoN, p, gx, gy).rgb; w *= 0.25 + m.b; vec2 v = m.rg * 2.0 - 1.0; v = vec2(-v.x, v.y) / sqrt(max(1.0 - dot(v, v), 0.12)); c += w * textureGrad(uPhotoC, p, gx, gy).rgb; s += w * vec3(v * M, m.b); all += w; }
  c /= MEAN[L] * all; s /= all;
}
float shaded(sampler2DShadow s, vec3 k) { float r = 0.0, d = 1.0 / float(textureSize(s, 0).x); for (int i = 0; i < 5; i++) { float a = float(i) * 2.4; r += texture(s, vec3(k.xy + vec2(cos(a), sin(a)) * sqrt(float(i)) * d * 0.9, k.z)); } return r / 5.0; }
void main() {
  // Behind leaves that let nothing through there is nothing to paint. Four points together or none, since each is measured against its neighbors.
  if (uHides > 0.5) { ivec2 I = ivec2(gl_FragCoord.xy) & ~1, most = textureSize(uOver, 0) - 1; if (min(min(texelFetch(uOver, I, 0).a, texelFetch(uOver, min(I + ivec2(1, 0), most), 0).a), min(texelFetch(uOver, min(I + ivec2(0, 1), most), 0).a, texelFetch(uOver, min(I + 1, most), 0).a)) > 0.998) discard; }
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
  // Low over the ground its hills have been drawn already, as far as each stands from the eye.
  if (uRelief > 0.0) {
    ivec2 at = ivec2(gl_FragCoord.xy); float g = texelFetch(uGround, at, 0).r;
    if (g > 0.0) { t = g; vec3 d = uAlt * uN + rd * g; float k = 2.0 * dot(uN, d) + dot(d, d), e = k / (sqrt(1.0 + k) + 1.0); dn = (d - uN * e) / (1.0 + e); p = normalize(uN + dn); near = (1.0 + uAlt) * uN + rd * g;
      float all = 0.0; for (int i = 0; i < 4; i++) all += step(1e-20, texelFetch(uGround, at + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), 0).r); cover = min(1.0, 0.3 + all * 0.2); if (any(equal(at, ivec2(0))) || any(equal(at, ivec2(uSize) - 1))) cover = 1.0; }
    else if (c > -0.2) cover = 0.0;
  }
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
    float mu = max(-dot(p, rd), 0.02), spread = max(t, uRelief > 0.0 ? 0.0 : uAlt) * uPixel / sqrt(mu), W = float(textureSize(uMap, 0).x);
    vec3 dbx = uFrame * dFdx(dn), dby = uFrame * dFdy(dn);
    vec2 uv = vec2(atan(pb.y, pb.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(pb.z, -1.0, 1.0)) / PI);
    float lod = max(0.0, log2(spread * W / 6.2832));
    // Close to the clouds the map runs out: finer wisps, drawn out along the winds, carry on from it.
    vec3 n = out0; vec4 map = textureLod(uMap, uv, lod); float points = W / 6.2832, tight = uKind == 0 && uAlt < 0.02 && dot(dn, dn) < 0.004 ? smoothstep(0.35, 0.12, spread * points) : 0.0; vec2 in_ = vec2(0.0);
    if (tight > 0.0) { in_ = within(pb, nb, db, W); map = mix(map, spline(uMap, in_), tight); }
    vec3 alb = pow(map.rgb, vec3(2.2)) * uTint;
    if (uCirrus > 0.0) {
      // Frozen methane, lifted high above the blue: white shreds drawn out along the wind, in a few loose belts, with shade beneath them.
      float la_ = asin(clamp(pb.z, -1.0, 1.0)), belt = exp(-pow((la_ + 0.52) / 0.2, 2.0)) + 0.7 * exp(-pow((la_ - 0.5) / 0.13, 2.0)) + 0.35 * exp(-pow((la_ + 1.15) / 0.07, 2.0)) + 0.06, q_ = 0.0, u_ = 0.0;
      float bend = textureLod(uScars, vec2(uv.x * 2.0, uv.y * 3.0) / 16.0 + 0.21, 3.0).r - 0.5, where = textureLod(uScars, vec2(uv.x * 5.0, uv.y * 7.0) / 32.0 + 0.63, 2.0).r;
      for (int k = 0; k < 3; k++) { float F = pow(2.7, float(k)), lv = max(0.0, log2(spread * F * 60.0)); vec2 c_ = vec2(uv.x * 11.0 + float(k) * 0.37, (uv.y + bend * 0.07) * 32.0) * F / 32.0; q_ += (textureLod(uScars, c_, lv).r - 0.5) * pow(0.42, float(k)); }
      u_ = smoothstep(0.05, 0.5, q_ + (where - 0.62) * 2.0 + (belt - 0.8) * 0.3) * min(belt * 1.2, 1.0); alb = mix(alb * (1.0 - 0.12 * uCirrus * smoothstep(-0.15, 0.1, q_ + (where - 0.56) * 1.5) * belt), vec3(0.92, 0.96, 1.0), u_ * 0.6 * uCirrus);
    }
    if (uKind == 1 && uDetail > 0.0) {
      // Down among the clouds the map runs out. Between its points it is drawn through smooth curves, then finer weather is
      // grown: grains smeared along the way the wind blows there, round every storm and down every belt, each size bending the next.
      float close_ = uDetail * smoothstep(1.6, 0.0, lod); vec3 east0 = normalize(cross(uPole, p) + 1e-6), north0 = cross(p, east0); float lat = max(sqrt(1.0 - pb.z * pb.z), 0.12);
      vec3 even = curved(uv, W); alb = mix(alb, pow(even, vec3(2.2)) * uTint, smoothstep(1.0, 0.0, lod));
      vec2 px = vec2(1.0 / W, 2.0 / W) * 2.5; vec3 lum = vec3(0.3, 0.55, 0.15);
      vec2 rise = vec2(dot(curved(uv + vec2(px.x, 0.0), W * 0.25) - curved(uv - vec2(px.x, 0.0), W * 0.25), lum) / lat, dot(curved(uv + vec2(0.0, px.y), W * 0.25) - curved(uv - vec2(0.0, px.y), W * 0.25), lum));
      vec2 along = vec2(rise.y, -rise.x); if (along.x < 0.0) along = -along; along = normalize(along + vec2(0.035, 0.0));        // where nothing stands out, the wind runs along the belts
      vec2 sunward = normalize(vec2(dot(uSun, east0), -dot(uSun, north0)) + 1e-5); float amount = 1.0, relief = 0.0, size = 1.0 / W * 1.6;
      for (int k = 0; k < 4; k++) {
        float seen = smoothstep(1.2, 3.5, size * 6.2832 * lat / spread); if (seen <= 0.0) break;
        vec2 at = vec2(uv.x, uv.y * 0.5) / size + float(k) * 17.3; vec2 step_ = along * vec2(1.0 / lat, 1.0) * 0.85, off = normalize(sunward - along * dot(sunward, along) * 0.8 + 1e-5) * vec2(1.0 / lat, 1.0) * 0.9; float a = 0.0, b_ = 0.0;
        for (int t = -5; t <= 5; t++) { float g = 1.0 - abs(float(t)) * 0.165; vec2 c = at + step_ * float(t); a += g * (textureLod(uScars, c / 128.0, 0.8).r - 0.5); b_ += g * (textureLod(uScars, (c + off) / 128.0, 0.8).r - 0.5); }
        // Calm here, torn there: the streaks come and go in drifts, strongest where the map itself is busy.
        float torn = smoothstep(0.32, 0.68, textureLod(uScars, at / 128.0 / 11.0 + 0.4, 0.0).g) * (0.35 + 0.65 * smoothstep(0.0, 0.1, length(rise))) + 0.12, part = seen * torn * (1.0 - 0.17 * float(k));
        amount += part * a * 0.10; relief += part * (a - b_) * 0.055;
        float w = a * 0.4, C = cos(w), S = sin(w); along = vec2(C * along.x - S * along.y, S * along.x + C * along.y); size *= 0.36;
      }
      // Bright clouds stand higher: the side toward the sun is lit, the far side falls into shade.
      vec2 reach_ = sunward * vec2(1.0 / lat, 1.0) * vec2(1.0, 2.0) / W * 1.6; relief += dot(even - curved(uv + reach_, W), lum) * 2.6;
      alb *= clamp(mix(1.0, amount + relief * (0.5 + 0.8 * (1.0 - clamp(dot(p, uSun), 0.0, 1.0))), close_), 0.45, 1.7);
    }
    if (uWash.a > 0.0) alb = mix(alb, dot(alb, vec3(0.3, 0.55, 0.15)) * uWash.rgb, uWash.a);      // maps colored too strongly, brought back to what was measured
    vec3 east = normalize(cross(uPole, p) + 1e-6), north = cross(p, east);
    if (uSloped.x != 0.0) { vec2 g = (textureLod(uSlopes, uv, max(0.0, log2(spread * float(textureSize(uSlopes, 0).x) / 6.2832))).rg * 255.0 - 128.0) / 200.0; n -= (east * g.x * uSloped.x + north * g.y * uSloped.y) * (uWater < 0.0 ? 1.0 - textureLod(uMap, uv, lod).a : 1.0); }
    float low = 1.0, high = 0.0, fine_ = 0.0, broad_ = 0.0, steep = 0.0; vec3 lean = vec3(0.0), share = vec3(0.0); float wild = 1.0; vec2 mottle = vec2(0.0);
    share = shares(pb); float calm = uWater < 0.0 ? smoothstep(1.0, 1.25, map.g / max(map.r, 1e-3)) : 0.0;
    if (uCraters > 0.0 || uWorn > 0.0) {
      float shade = 0.0;
      for (int F = 0; F < 3; F++) { float part = share[F]; if (part < 0.002) continue;
        float worn = wornAt(pb, F);
        float force = mix(uCraters, 0.85, worn);
        for (int k = 0; k < ${TILES.length}; k++) {
          float l = max(0.0, log2(spread * TILE[k] * float(textureSize(uScars, 0).x))); if (l > 9.0) continue; vec2 q = place(pb, nb, db, F, k); vec4 m = vec4(0.0);
          if (worn < 0.98) m += (1.0 - worn) * scarred(uScars, q, k, l); if (worn > 0.02) m += worn * scarred(uHills, q + 31.0, k, l);
          vec2 sl = m.rg / 100.0; if (k == 0) wild = rugged(m.a); if (k == 1) mottle.x += part * (m.a - 0.4); if (k == 2) mottle.x += part * (m.a - 0.4) * 0.7; if (k == 3 || k == 4) mottle.y += part * (m.a - 0.4); if (uRelief > 0.0) sl *= mix(1.0, SMOOTH[k] * (k < 4 ? wild : mix(1.0, wild, 0.5)), uRelief); lean += part * force * back(vec3(sl * sign(turn(pb, F).z), 0.0), F) * (k == 0 ? 0.75 : k == 5 ? 1.0 - 0.9 * uPhoto.w : k == 4 ? 0.7 - 0.45 * uPhoto.w * calm : k == 3 ? 1.0 - 0.45 * calm : 1.0);
          shade += part * force * (m.b - 0.5) * (k == 0 ? 0.8 : k == 5 ? 1.0 : 0.5) * (uWorn > 0.0 ? 0.7 : 1.0); if (k == 0) low += part * (m.a - 1.0); high += part * (m.a - 0.35) * (k == 0 ? 0.6 : k == 1 ? 0.5 : k == 2 ? 0.3 : 0.18); fine_ += part * (m.a - 0.35) * LIFT[k]; if (k < 3) broad_ += part * (m.a - 0.35) * LIFT[k];
        } }
      steep = dot(lean, lean); lean /= sqrt(1.0 + steep * 2.0);      // loose rock slides before it stands steeper than about 35 degrees
      alb *= clamp(1.0 + shade * 1.3, 0.4, 2.0);
      // Soil is never one color: darker and redder where it lies deep, paler where wind has swept it thin.
      alb *= clamp(1.0 + vec3(0.5, 0.36, 0.2) * mottle.x + vec3(0.34, 0.3, 0.26) * mottle.y, 0.55, 1.5);
      // Soil slides off steep slopes and leaves bare stone; it gathers in the hollows.
      alb = mix(alb, vec3(dot(alb, vec3(0.33))) * vec3(0.92, 0.86, 0.8) + 0.012, uWorn * 0.5 * smoothstep(0.16, 0.7, steep));
    }
    // Green country is a patchwork: straw where the soil is thin, dark copses in the folds.
    float wood = 0.0; if (uWoods > 0.0 && uPhoto.z > 1.0) wood = forest(pow(max(map.rgb, 0.0), vec3(2.2)), map.a, pb, nb, db, share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2, max(0.0, log2(spread * TILE[3] * 1024.0))) * (1.0 - smoothstep(0.5, 0.9, steep));
    { float green = calm * uNearby * (1.0 - wood), g2 = mottle.x * 0.8 + mottle.y; alb = verdure(alb, wood); alb = mix(alb, alb * vec3(1.55, 1.14, 1.0), green * smoothstep(-0.02, 0.24, g2)); alb = mix(alb, alb * vec3(0.42, 0.55, 0.5), green * 0.7 * smoothstep(0.02, 0.24, mottle.y * 1.2 - mottle.x * 0.9) * smoothstep(0.15, 0.9, spread * uPhoto.z)); }
    // The shore. How far a place stands above the water is known from the map and, between its points, from the hills themselves;
    // it is counted in points of the map, so that one stands for some twenty kilometers of gently rising ground.
    float wet = 0.0, beach = 0.0, damp_ = 0.0, D = 0.0, surf = 0.0; vec3 seaC = vec3(0.0);
    if (uWater != 0.0) {
      float px = spread * points, icy = 0.0, E, other_ = 0.0; vec3 sand = uSand, deepC = uDeep, shelfC = uShelf;
      if (uWater > 0.0) { float a_ = textureLod(uSlopes, uv, lod).a; if (tight > 0.0) a_ = mix(a_, spline(uSlopes, in_).a, tight); E = (a_ * 255.0 - 128.0) / 15.875; other_ = E < 0.4 ? mated(pb, spread) : 0.0; deepC = mix(uDeep, uDeepB, other_); shelfC = mix(uShelf, uShelfB, other_); seaC = mix(deepC, shelfC, 0.75 * exp(min(E, 0.0) * 0.85)); }
      else {
        float k = map.a, k3 = textureLod(uMap, uv, lod + 3.0).a, off_ = 1.5 / W; vec2 g = vec2(textureLod(uMap, uv + vec2(off_, 0.0), max(lod, 1.0)).a - textureLod(uMap, uv - vec2(off_, 0.0), max(lod, 1.0)).a, textureLod(uMap, uv + vec2(0.0, off_ * 2.0), max(lod, 1.0)).a - textureLod(uMap, uv - vec2(0.0, off_ * 2.0), max(lod, 1.0)).a);
        E = 1.6 * (0.5 - k) - 9.0 * max(k - 0.5, 0.0) * k3; vec2 way = g / max(length(g), 0.25) * vec2(1.0, 2.0) * 1.8 / W;
        // One point of the photograph mixes land and sea. Each takes its color from a little farther its own way.
        float mixed = smoothstep(0.0, 0.06, k) * smoothstep(1.0, 0.94, k) * (1.0 - smoothstep(0.6, 1.5, px)); seaC = pow(textureLod(uMap, uv + way * mixed, lod).rgb, vec3(2.2)); if (k > 0.004 && px < 1.5) { vec4 dry = vec4(0.0); for (int i = 0; i < 10; i++) { float a_ = float(i) * 2.4, far_ = 1.6 + 0.55 * float(i); vec4 m_ = textureLod(uMap, uv + vec2(cos(a_), 2.0 * sin(a_)) * far_ / W, max(lod, 0.5)); float w_ = pow(1.0 - m_.a, 5.0) / far_ + 1e-6; dry += vec4(m_.rgb * w_, w_); } alb = mix(alb, pow(dry.rgb / dry.a, vec3(2.2)) * uTint, smoothstep(0.004, 0.08, k) * smoothstep(1.5, 0.7, px)); }
        icy = smoothstep(0.15, 0.45, min(seaC.r, min(seaC.g, seaC.b))); vec3 wide = pow(textureLod(uMap, uv + way * mixed, lod + 3.0).rgb, vec3(2.2)); seaC = mix(seaC, min(wide, vec3(0.05, 0.1, 0.12)), 0.6 * smoothstep(1.5, 0.0, lod));
        seaC *= mix(vec3(1.0), vec3(2.4, 2.9, 2.7), 1.0 - smoothstep(0.012, 0.05, max(seaC.g, seaC.b)));      // the photographs show open sea darker than it is
        seaC = mix(seaC, shelfC, 0.3 * exp(min(E, 0.0) * 2.6) * smoothstep(1.2, 0.2, px));
      }
      float near_ = smoothstep(1.6, 0.4, px), size_ = W / 2048.0, E0 = E + broad_ * size_ * near_; E += fine_ * size_ * near_;
      // Every wave runs up the sand and slides back again.
      float t_ = uTime / 7.0, lap = near_ * (px < 0.004 ? 0.0007 * (ripple(t_ + E0 * 90.0) - 0.4) : 0.0); E += lap;
      float w = max(px * 0.75, 1e-7), rough_ = textureLod(uScars, turn(pb, share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2).xy * 37.0, 3.0).a, rocky = clamp(smoothstep(0.55, 0.72, rough_) + smoothstep(0.25, 0.9, steep), 0.0, 1.0);
      wet = smoothstep(w, -w, E) * (1.0 - icy); D = max(-E, 0.0);
      // Sand lies where waves have ground the shore down; elsewhere bare rock goes straight into the sea.
      float broad = (0.004 + 0.02 * smoothstep(0.62, 0.3, rough_)) * (0.35 + 1.3 * clamp(0.5 + high * 1.6, 0.0, 1.0)), strip = near_ * (1.0 - smoothstep(broad - w, broad + w + broad * 0.35, E));
      beach = strip * (1.0 - icy) * (1.0 - rocky); vec3 bank = mix(sand * (0.86 + 0.28 * low), alb * vec3(0.5, 0.5, 0.52), rocky); damp_ = near_ * smoothstep(0.0022 + w, 0.0006 - w, E) * (1.0 - wet);
      alb = mix(alb, bank, strip * (1.0 - icy)); alb *= 1.0 - 0.55 * damp_; lean *= 1.0 - 0.8 * strip * (1.0 - rocky); steep *= 1.0 - strip;
      if (wet > 0.0) {
        // Clear shallows: the ground shows through, less and less of it, and red goes first.
        vec3 thirst = 1.35 - shelfC / max(shelfC.r, max(shelfC.g, shelfC.b)); float see = near_ * exp(-D * 7.0); seaC = mix(seaC, shelfC * 1.15, 0.55 * see); seaC += bank * 0.5 * exp(-D * thirst * 85.0) * near_ * (1.0 - smoothstep(0.02, 0.2, px));
        // Swell feels the ground, slows, stands up and breaks in long torn lines.
        if (px < 0.0022) { float De = max(-E0 - fine_ * 0.0, 0.0), torn = textureLod(uWaves, place(pb, nb, db, share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2, 3) * 3.0 + uTime * vec2(0.004, 0.006), max(0.0, log2(spread * TILE[3] * 1536.0))).b, reach = 0.0045 + 0.008 * rough_, ph = D / 0.0021 + t_ * 0.8 + 1.7 * ripple(De * 60.0 + rough_ * 9.0) + 2.2 * low, f = fract(ph), n_ = floor(ph), line = smoothstep(0.55, 0.96, f) * smoothstep(1.0, 0.97, f) * smoothstep(0.2, 0.75, hash1(n_ + 5.0) + 0.6 * torn + 0.4 * (low - 0.4));
          surf = smoothstep(reach, reach * 0.25, D) * line * (0.55 + 0.9 * torn) + smoothstep(0.0011, 0.0, D) * (0.55 + 0.6 * torn); surf *= smoothstep(0.0022, 0.0008, px); }
        else surf = smoothstep(0.004, 0.0, D) * 0.25 * smoothstep(0.02, 0.003, px);
      }
    }
    inland = 1.0 - wet;
    // Lava lies in the hollows, with a shore as crisp as water's.
    float melt = 0.0, rim = 0.0, pool = 0.0, shore_ = 0.0; if (uLava > 0.0) {
      pool = 0.5 * (textureLod(uSlopes, uv, max(lod, 1.0)).b + textureLod(uSlopes, uv, max(lod, 1.8)).b); float near_ = smoothstep(0.7, 0.2, spread * W / 6.2832), shore = pool - high * 2.6 * pool * (1.0 - pool), e = clamp(spread * W * 0.16, 0.02, 0.5);
      shore_ = shore; melt = mix(smoothstep(0.3, 0.8, pool), smoothstep(0.42 - e, 0.42 + e, shore), near_); rim = near_ * (1.0 - melt) * smoothstep(0.32, 0.42, shore); wet *= 1.0 - melt; }
    // Under a thick cloud there is no sun and no blue: only an even gray light from the whole of it. Where it rains, soil soaks and darkens.
    float gloom = 0.0, soak = 0.0; if (uCloud.x > 0.0 && uRises > 0.0) { float dd = cloudAt(vec2(uv.x * uCloud.z + uCloud.y, uCloud.w > 0.0 ? uv.y : 1.0 - uv.y), max(1.5, log2(max(spread * float(textureSize(uClouds, 0).x) / 6.2832, 1.0)))); gloom = smoothstep(0.22, 0.72, dd) * uRises; soak = smoothstep(0.45, 0.8, dd) * uRises * uRains * (1.0 - wet); alb *= 1.0 - 0.38 * soak * (0.7 + 0.6 * smoothstep(-0.2, 0.2, mottle.y)); }
    // Close by, the ground is made of photographs of real ground, laid by what lies there: turf and leaf litter, bare rock on the
    // steeps, gravel, sand, snow. Only their grain is taken; the color stays the world's own.
    float mpx = spread * uPhoto.z; if (uPhoto.w > 0.0 && mpx < 5.0 && wet < 1.0) {
      int F = share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2; vec2 q = place(pb, nb, db, F, 5), qx = place(pb, nb, db + dbx, F, 5) - q, qy = place(pb, nb, db + dby, F, 5) - q, q4 = place(pb, nb, db, F, 4), hx = qx * (TILE[4] / TILE[5]), hy = qy * (TILE[4] / TILE[5]); float on = smoothstep(5.0, 2.0, mpx) * (1.0 - wet), patch_ = textureLod(uHills, q4 * 2.0 + 0.55, 1.0).a - 0.4;
      float cold = smoothstep(0.3, 0.5, min(map.r, min(map.g, map.b)) - 0.8 * (max(map.r, max(map.g, map.b)) - min(map.r, min(map.g, map.b)))), leafy = (uWater < 0.0 ? smoothstep(1.0, 1.2, map.g / max(map.r, 1e-3)) : map.a) * uLush * (1.0 - cold) * (1.0 - beach), bare = 1.0 - leafy, warm = alb.r / max(alb.b, 1e-3), W_[8];
      W_[0] = leafy * (0.75 - patch_); W_[1] = leafy * (0.42 + patch_ * 1.6 + wood * 0.7); W_[2] = smoothstep(0.12, 0.6, steep) * 1.5; W_[3] = bare * (0.42 + patch_ * 1.4) * (1.0 - cold); W_[4] = beach * 1.3 + bare * 0.5 * smoothstep(1.2, 1.9, warm) * (1.0 - cold); W_[5] = bare * 0.62 * smoothstep(2.2, 3.6, warm); W_[6] = cold * 1.1; W_[7] = uAir.w > 0.0 ? 0.0 : 1.1 * (1.0 - cold);
      int A = 0, B = 1; if (W_[1] > W_[0]) { A = 1; B = 0; } for (int i = 2; i < 8; i++) if (W_[i] > W_[A]) { B = A; A = i; } else if (W_[i] > W_[B]) B = i;
      vec3 ca, sa, cb = vec3(1.0), sb = vec3(0.0), far1, far2; photo(A, q, qx, qy, uPhoto.x, ca, sa); float mixed_ = 0.0; if (W_[A] - W_[B] < 0.45) { photo(B, q, qx, qy, uPhoto.x, cb, sb); mixed_ = smoothstep(-0.12, 0.12, W_[B] - W_[A] + (sb.z - sa.z) * 0.5); }
      vec3 grain = mix(ca, cb, mixed_), sl = mix(sa, sb, mixed_); photo(A < 2 ? 8 : A, q4, hx, hy, uPhoto.y, far1, far2); sl.xy += far2.xy * 0.45; grain *= mix(vec3(1.0), far1, 0.5 * smoothstep(1.2, 0.2, mpx));
      grain = mix(vec3(dot(grain, vec3(0.333))), grain, uLush > 0.0 ? 0.7 : 0.15);      // the photographs are of Earth: where nothing lives, no moss may show
      alb *= mix(vec3(1.0), clamp(grain, 0.12, 3.2) * mix(1.0, 0.45 + 1.1 * sl.z, 0.6), on); lean += back(vec3(sl.xy * sign(turn(pb, F).z), 0.0), F) * on * 0.85;
    }
    // Past the trees that stand as solids one looks down on the roof of the forest: crown beside crown, each a dome of its own height, dark in between.
    { float canopy = wood * uRelief * smoothstep(0.5, 1.0, t * uPhoto.z / uStands) * (1.0 - wet) * (1.0 - beach); if (canopy > 0.01) {
      float fine = smoothstep(9.0, 2.5, mpx / sqrt(mu)), flat_ = smoothstep(0.5, 0.08, mu), top = 0.0; int F = share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2; vec2 q = place(pb, nb, db, F, 5), tip = vec2(0.0), q4 = place(pb, nb, db, F, 4), q3 = place(pb, nb, db, F, 3); vec3 own = vec3(1.0);
      if (fine > 0.0) { q += (textureLod(uHills, q4 * 5.0, 1.0).rg - 0.5) * 2.4; ivec2 I = ivec2(floor(q)); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 at = I + ivec2(i, j); vec4 u = lucks(at, 31); vec2 d = q - vec2(at) - 0.5 - 0.95 * (u.xy - 0.5); float r = 0.5 + 0.5 * u.z, h = (0.5 + 0.5 * u.w) * (1.0 - dot(d, d) / (r * r)); if (h > top) { top = h; tip = d / (r * r); own = vec3(u.x, u.z, u.x); } } own = own * vec3(0.6, 0.45, 0.4) + vec3(0.72, 0.78, 0.75);
        vec2 g = textureLod(uHills, q * 0.75 + 0.2, max(0.0, log2(mpx * 100.0))).rg * 255.0 - 128.0; lean += back(vec3((tip * mix(1.5, 0.55, flat_) + g / 90.0) * sign(turn(pb, F).z), 0.0), F) * canopy * fine; top = mix(top, max(top, 0.5 + 0.3 * top), flat_); }
      // Stands of older and younger trees, seen long after single crowns have run together.
      float l4 = log2(max(1.0, spread * TILE[4] * 1024.0)); vec4 s4 = scarred(uHills, q4 * 2.0 + 0.13, 4, l4 + 0.8), s5 = textureLod(uScars, q4 * 5.0 + 0.4, l4 + 2.3); s5.rg = s5.rg * 255.0 - 128.0; float wide_ = textureLod(uScars, q3 * 3.0 + 0.71, max(0.0, log2(spread * TILE[3] * 3072.0))).a - 0.4;
      lean += back(vec3((s4.rg / 110.0 + s5.rg / 130.0) * sign(turn(pb, F).z), 0.0), F) * canopy * 0.8; float grit = 0.0, l5 = log2(max(1.0, spread * TILE[5] * 2048.0)); if (l5 < 9.0) grit = 1.5 * (scarred(uHills, place(pb, nb, db, F, 5) * 2.0 + 0.3, 5, max(0.0, l5 - 1.2)).a - 0.4) * (1.0 - smoothstep(7.0, 9.0, l5));
      own = mix(vec3(1.0), own, fine) * (1.0 + clamp(grit * 1.7, -0.6, 0.9)) * clamp(1.0 + vec3(0.95, 0.75, 0.45) * (s4.a - 0.4) + vec3(0.8, 0.65, 0.5) * (s5.a - 0.4) + vec3(0.8, 0.5, 0.3) * wide_, 0.4, 1.8);
      vec3 crown_ = uCrown; if (uMany > 0.5) { vec3 g_ = pow(max(textureLod(uMap, uv, max(lod, 1.0)).rgb, 0.0), vec3(2.2)); crown_ = g_ * dot(uCrown, vec3(0.333)) / max(dot(g_, vec3(0.333)), 1e-3); crown_ = max(mix(vec3(dot(crown_, vec3(0.333))), crown_, 1.25), 0.0); }      // where several sorts grow, the map knows which
      alb = mix(alb, crown_ * own * mix(0.44, 0.1 + 0.74 * smoothstep(0.0, 0.75, top), fine), canopy * 0.9); } }
    n -= (lean * uFrame) * (1.0 - max(wet, melt * smoothstep(0.0015, 0.0005, spread)));
    n = normalize(n);
    float up = dot(out0, uSun), lam = max(dot(n, uSun), 0.0) * smoothstep(-uStarR - 0.004, uStarR + 0.02, up), sun = open_, m = max(dot(n, -rd), 0.03);
    float veil = 1.0; for (int i = 0; i < 4; i++) if (uShade[i].w > 0.0) { vec3 k = uShade[i].xyz - p; float al = dot(k, uSun); if (al > 0.0) { float soft = uStarR * al + 1e-4; veil *= smoothstep(uShade[i].w - soft, uShade[i].w + soft, length(k - uSun * al)); } } sun *= veil; float hush = 0.05 + 0.95 * veil;      // under a moon's shadow the air goes dark too
    if (uRings.y > 0.0) { float h = dot(uSun, uPole), k = -dot(p, uPole) / (abs(h) < 1e-4 ? 1e-4 : h); if (k > 0.0) sun *= 1.0 - 0.82 * ringAt(length(p + uSun * k), spread + uStarR * k * 2.0).a; }
    float shut = 1.0; if (uCasts > 0.0) { vec4 v4 = vec4(rd * t, 1.0); vec3 k = vec3(dot(uCastX, v4), dot(uCastY, v4), dot(uCastZ, v4)); vec2 a = abs(k.xy - 0.5); if (max(a.x, a.y) < 0.5) shut = mix(shaded(uCast, k), 1.0, smoothstep(0.38, 0.5, max(a.x, a.y))); sun *= shut; }
    vec3 Tsun = uAir.w > 0.0 ? sunlight(up, 1.0) : vec3(1.0); float haze = smoothstep(0.03, 0.2, uAir.g), day = max(up, 0.0);
    // Bare ground throws light back at the sun, so a full moon has no dark edge. Clouds and the ground under real air do have one.
    float shine = uKind != 1 ? mix(lam / max(lam + m, 1e-3) * 1.7 * pow(lam, 0.18), lam * 1.05, max(haze, smoothstep(0.35, 0.03, uAlt))) : pow(lam, 0.96) * pow(m, 0.12) * 1.05;
    // The light of the whole sky: blue at noon, dim and rosy as the sun goes.
    vec3 skyLight = uAir.rgb * 0.8 * day * hush * (0.55 + 0.45 * shut); if (uAir.w > 0.0) skyLight = mix(vec3(dot(uAir.rgb, vec3(0.333))) * vec3(0.95, 0.85, 1.05) * 0.8 * (0.03 * smoothstep(-0.16, 0.0, up) + day), skyLight, smoothstep(0.02, 0.4, up)) * mix(hush, 1.0, 0.0);
    { float even_ = dot(skyLight, vec3(0.3, 0.5, 0.2)) + 0.16 * day; skyLight = mix(skyLight, vec3(0.93, 0.98, 1.05) * even_ * 0.92, gloom); sun *= 1.0 - 0.95 * gloom; }
    vec3 other = uLight2 * max(dot(n, uSun2), 0.0) * smoothstep(-0.02, 0.05, dot(out0, uSun2)), lit = alb * (shine * sun * Tsun + skyLight * mix(sun, 0.55 + 0.45 * dot(n, out0), gloom) + 0.0012 + other) + mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(0.62, 0.82, 1.25), 0.8) * uNightly * (0.25 + 1.5 * pow(max(dot(n, normalize(out0 + 0.8 * east)), 0.0), 3.0));      // by night the eye sees no color
    // Wet sand holds a thin film of water, and the sky lies in it.
    if (damp_ > 0.0) { float fr = 0.03 + 0.97 * pow(1.0 - m, 5.0); lit += damp_ * fr * (skyLight * 1.2 + Tsun * sun * 0.6 * pow(max(dot(n, normalize(uSun - rd)), 0.0), 90.0)); }
    if (wet > 0.0) {
      // Open water: dark, a mirror at the edges, and a broad blaze where waves tip the star's light our way. Winds roughen it in patches.
      float wind = textureLod(uHeat, uv * vec2(5.0, 2.5), max(0.0, log2(spread * 400.0))).r, slick = textureLod(uHeat, uv * vec2(23.0, 9.0) + 0.3, max(0.0, log2(spread * 1900.0))).r;
      // The same sea laid over itself at four sizes, each running its own way. What is too fine to see still roughens the glitter.
      vec3 tip = vec3(0.0); float foam = 0.0, a2 = 0.0, blow = 0.55 + 0.9 * wind + 0.5 * (slick - 0.45);
      for (int F = 0; F < 3; F++) { float part = share[F]; if (part < 0.002) continue; vec2 q2 = place(pb, nb, db, F, 2), q3 = place(pb, nb, db, F, 3), sum = vec2(0.0); float left = 0.0, white = 0.0;
        vec2 q4 = uRelief > 0.0 ? place(pb, nb, db, F, 4) : vec2(0.0);
        for (int k = 0; k < (uRelief > 0.0 ? 6 : 4); k++) {
          float F2 = k == 0 ? TILE[2] : k == 1 ? TILE[3] : k == 2 ? TILE[3] * 2.23607 : k == 3 ? TILE[3] * 9.8995 : k == 4 ? TILE[4] * 4.0 : TILE[4] * 18.385, hold = k == 0 ? 0.5 : k == 1 ? 1.0 : k == 2 ? 0.7 : k == 3 ? 0.6 : k == 4 ? 0.7 : 0.6; if (spread * F2 > 1.0) { left += hold * hold * 0.03; continue; }
          vec2 q = k == 0 ? q2 + uTime * vec2(0.0021, 0.0009) : k == 1 ? q3 + uTime * vec2(0.013, 0.0055) : k == 2 ? vec2(2.0 * q3.x + q3.y, 2.0 * q3.y - q3.x) + uTime * vec2(0.021, -0.017) : k == 3 ? vec2(7.0 * (q3.x - q3.y), 7.0 * (q3.x + q3.y)) + uTime * vec2(-0.03, 0.062) : k == 4 ? q4 * 4.0 + uTime * vec2(0.09, 0.05) : vec2(13.0 * (q4.x - q4.y), 13.0 * (q4.x + q4.y)) + uTime * vec2(-0.16, 0.11);
          vec4 m = textureLod(uWaves, q, max(0.0, log2(spread * F2 * 512.0))); vec2 g = (m.rg * 255.0 - 128.0) / 160.0; left += hold * hold * max(m.a * 0.398 - dot(g, g), 0.0);
          if (k == 2) g = vec2(2.0 * g.x - g.y, g.x + 2.0 * g.y) / 2.23607; else if (k == 3 || k == 5) g = vec2(g.x + g.y, g.y - g.x) * 0.7071;
          sum += g * hold; if (k == 1 || k == 2) white += m.b * smoothstep(0.35, 0.7, wind + (k == 1 ? 0.1 : 0.0));
        }
        sum *= mix(1.0, smoothstep(0.0, 0.03, D), 0.75); tip += part * back(vec3(sum * sign(turn(pb, F).z), 0.0), F); a2 += part * left; foam += part * white; }
      float froth = 0.0, crown = 0.0; if (uBoil > 0.0) seaC = mix(seaC, uDeep * 0.75, 0.85); vec3 welled = seaC; if (uBoil > 0.0) { int F = share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2; vec4 B = vec4(0.0, 0.0, SETTLED.yz);
        if (uBoil > 1.5) { float rise = dot(rd, uN), R_ = max(uPhoto.z, 1.0), tile = R_ / TILE[5]; vec2 q = place(pb, nb, db, F, 5), run = (place(normalize(pb + uFrame * (rd - uN * rise) / R_), nb, db + uFrame * (rd - uN * rise) / R_, F, 5) - q) / max(-rise, 0.11); float off = t * R_, near_ = smoothstep(900.0, 160.0, off); B = mix(B, boiling(q, run, spread * TILE[5], tile, uPhoto.z > 1.0 ? smoothstep(260.0, 90.0, off) : 0.0, crown), near_); }
        froth = clamp(B.z * (1.0 + 1.5 * (textureLod(uHeat, place(pb, nb, db, F, 3) * 0.75, max(0.0, log2(spread * TILE[3] * 400.0))).r - 0.46)), 0.0, 1.0) * smoothstep(0.0, 0.0016, D); tip = tip * 0.6 + back(vec3(B.xy * sign(turn(pb, F).z), 0.0), F) * smoothstep(0.0, 0.0016, D); a2 += 0.012; welled = mix(seaC, seaC * 1.8 + 0.018, clamp(B.w, 0.0, 1.0)); }      // water full of small bubbles is paler
      vec3 wn = normalize(p - (tip * uFrame) * blow * 1.1), V = -rd, Hh = normalize(uSun + V); a2 = max(a2 * blow * blow * 0.5, 0.0016);
      float NoV = max(dot(wn, V), 0.03), NoL = max(dot(wn, uSun), 0.0) * smoothstep(-0.02, 0.03, up), NoH = max(dot(wn, Hh), 0.0), dd = NoH * NoH * (a2 - 1.0) + 1.0;
      float D = a2 / (PI * dd * dd), Vis = 0.5 / (NoL * sqrt(NoV * NoV * (1.0 - a2) + a2) + NoV * sqrt(NoL * NoL * (1.0 - a2) + a2) + 1e-5), F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Hh), 0.0), 5.0), Fv = 0.02 + 0.98 * pow(1.0 - NoV, 5.0) / (1.0 + 18.0 * a2);
      // Light that has gone into a wave comes out through its thin crest.
      float crest = clamp(dot(tip * uFrame, uSun) * 1.6 + 1.0, 0.45, 2.2);
      vec3 mirror_ = skyLight * 1.5 + 0.12 * Tsun * day; float in_sea = sunk(uAlt); if (in_sea > 0.0 && Fv > 0.03) { vec3 T1, up_way = reflect(rd, normalize(mix(p, wn, 0.55))); mirror_ = mix(mirror_, airWithin(uAlt, max(dot(uN, up_way), 0.02), dot(uN, uSun), dot(up_way, uSun), -1.0, 6, T1), in_sea); }
      mirror_ = mix(mirror_, skyLight * (0.95 + 0.25 * (wind - 0.45)), gloom);
      vec3 sea = welled * 0.78 * crest * (day * sun * Tsun + skyLight) * (1.0 - Fv) + Fv * mirror_ + Tsun * sun * min(PI * D * Vis * F * NoL, 6.0) * 0.8;
      sea = mix(sea, vec3(0.72) * (day * sun * Tsun + skyLight), clamp(max(foam * 0.8 + surf, 0.0), 0.0, 0.92)); if (froth > 0.0) sea = mix(sea, vec3(0.94) * ((0.35 * day + 0.85 * max(dot(wn, uSun), 0.0)) * sun * Tsun + skyLight * (0.62 + 0.5 * clamp(crown, -0.4, 1.0))), froth * 0.95);
      sea += uNightly * (seaC * 3.0 + Fv * vec3(0.5, 0.6, 0.8)); lit = mix(lit, sea, wet);
    }
    if (uWater < 0.0) { float town = textureLod(uNight, uv, lod).r; lit += mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.74, 0.42), smoothstep(0.5, 1.0, town)) * pow(town, 1.9) * smoothstep(0.02, -0.12, up) * mix(1.1, 2.6, smoothstep(0.5, 0.05, uAlt)) * smoothstep(0.0004, 0.006, uAlt); }
    if (uLava > 0.0 && pool + rim > 0.01) { // A lava sea wears a dark skin of plates that drift, crack and glow along their seams.
      float S = float(textureSize(uShape, 0).x), seam = 0.0;
      for (int k = 0; k < 2; k++) { float F = k == 0 ? 0.8 : 2.7, l = max(0.0, log2(spread * F * S)); vec3 w = pow(abs(pb), vec3(9.0)); w /= w.x + w.y + w.z; for (int f = 0; f < 3; f++) if (w[f] > 0.02) { vec3 c = textureLod(uShape, turn(pb, f).xy * F + float(k * 3 + f) * 0.37, l).rgb; seam += w[f] * (k == 0 ? 0.6 : 0.3) * smoothstep(0.17, 0.0, c.r) * (0.4 + c.g); } }
      float hot = smoothstep(0.05, 0.6, pool) * (0.13 + seam) * (0.55 + 0.45 * uLava) + pool * pool * 0.1;
      vec3 far_ = mix(lit, lit * 0.35, smoothstep(0.3, 0.8, pool)) + mix(vec3(0.9, 0.07, 0.008), vec3(2.2, 0.75, 0.14), clamp(hot, 0.0, 1.0)) * hot * 1.3;
      // Nearer, the skin itself: plates of four sizes, the smaller riding on the larger, all carried along by one slow current.
      float close_ = smoothstep(0.0015, 0.0005, spread); vec3 skin = far_;
      if (close_ > 0.0) {
        vec4 crack = vec4(0.0); vec3 slope = vec3(0.0); float high_ = 0.0;
        vec2 near2 = vec2(0.14); float speed_ = 0.4 + 0.6 * smoothstep(0.4, 0.95, pool); for (int k = 0; k < 6; k++) { float l = max(0.0, log2(spread * TILE[k] * 1024.0)); if (l > 7.0) { if (k < 4) crack[k] = 0.14; continue; } float seen_ = k < 4 ? 1.0 : smoothstep(6.5, 4.0, l); float grown = mix(0.4, 1.0, smoothstep(0.012, 0.12, spread * TILE[k] * 1024.0));      // a wide channel, seen from close by, is a place of many small cracks
          for (int F = 0; F < 3; F++) { float part = share[F]; if (part < 0.002) continue; vec4 m = scarred(uSkin, place(pb, nb, db, F, k) + 61.0 + uTime * vec2(0.00042, 0.00017) * (TILE[k] / TILE[3]) * (k > 3 ? 0.25 : 1.0), k + 11, l);
            if (k < 4) crack[k] += part * m.b * grown; else near2[k - 4] += part * (m.b - 0.14) * seen_; slope += part * back(vec3(m.rg / 100.0 * sign(turn(pb, F).z), 0.0), F) * (k == 0 ? 0.25 : k == 1 ? 0.55 : k == 2 ? 0.8 : k == 3 ? 0.9 : 1.25 * seen_); high_ += part * (m.a - 0.5) * (k < 4 ? 0.4 : 0.9 * seen_); } }
        // An open channel soon grows a thin skin of its own, with finer cracks in it.
        float flow = smoothstep(0.02, 0.3, seam) * 0.5 + 0.5 * smoothstep(0.55, 0.95, pool);
        float g = crack.w * (0.1 + 0.3 * flow); g = max(g, crack.z * (0.3 + 0.35 * flow) * (0.5 + crack.w)); g = max(g, crack.y * (0.42 + 0.3 * flow) * (0.4 + 0.9 * max(crack.z, crack.w)));
        g = max(g, crack.x * (0.24 + 1.1 * max(crack.y, max(crack.z, crack.w)))) * (0.75 + 0.5 * flow);
        // At arm's length each plate is a raft of smaller ones, wrinkled into ropes, with the melt showing between them where the raft is thin.
        float thin_ = clamp(0.35 + 0.9 * flow + 0.7 * g, 0.0, 1.3); g = max(g, near2.x * thin_ * 0.85); g = max(g * (0.72 + 0.5 * near2.y), near2.y * thin_ * (0.25 + 0.9 * max(near2.x, g)));
        // What flows in the open channels carries broken crust along: dark rafts, turning over, bunched where it is narrow.
        { int F = share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2; float l = log2(max(1.0, spread * TILE[5] * 1024.0)), on_ = smoothstep(7.0, 4.0, l) * smoothstep(0.25, 0.6, g); if (on_ > 0.0) { vec2 q = place(pb, nb, db, F, 5); vec4 r1 = textureLod(uSkin, q * 2.0 + uTime * vec2(0.006, 0.0025), max(0.0, l + 1.0)), r2 = textureLod(uSkin, q * 7.0 + uTime * vec2(0.013, 0.004) + r1.a, max(0.0, l + 2.8)); float raft = smoothstep(0.44, 0.6, r1.a * 0.7 + r2.a * 0.4) * (1.0 - r1.b); g *= 1.0 - on_ * (0.62 * raft - 0.25 * (r2.b - 0.2)); slope += back(vec3((r1.rg * 0.6 + r2.rg * 0.5) / 100.0, 0.0), F) * on_ * raft; } }
        // Away from the open melt the crust has set: only the deepest cracks still glow, and then none.
        float heat_ = max(melt, smoothstep(0.16, 0.42, shore_)); g *= heat_ * heat_ * (0.35 + 0.65 * heat_); flow *= heat_;
        vec3 sn = normalize(p - slope * uFrame), Hh = normalize(uSun - rd); float lamb = max(dot(sn, uSun), 0.0) * smoothstep(-0.02, 0.04, up) * sun;
        // Fresh crust is glassy: nearly black, with a dull silver sheen where it faces the light.
        // Where it froze against cold ground it froze to glass: obsidian, black, broken in curved flakes that flash as one passes, heaped along the shore.
        float glass_ = smoothstep(0.1, 0.3, shore_) * (1.0 - smoothstep(0.38, 0.47, shore_)) * smoothstep(0.3, 0.5, low + 0.3 * (crack.w + crack.z)); vec4 chip = textureLod(uSkin, place(pb, nb, db, share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2, 5) * 2.0 + 0.4, max(0.0, log2(spread * TILE[5] * 2048.0))); sn = normalize(sn - glass_ * (vec3(chip.a - 0.5, chip.b - 0.3, chip.r - 0.5) * 0.7) * uFrame); lamb = max(dot(sn, uSun), 0.0) * smoothstep(-0.02, 0.04, up) * sun; float gleam = pow(max(dot(sn, Hh), 0.0), 140.0) * 0.55 + pow(1.0 - max(-dot(sn, rd), 0.0), 5.0) * 0.07;
        vec3 stone_ = mix(vec3(0.021, 0.0195, 0.0195), vec3(0.007, 0.007, 0.009), glass_) * (0.75 + high_) * (lamb * 1.3 * Tsun + skyLight * 1.2 + uNightly) + vec3(0.05) * pow(max(dot(sn, Hh), 0.0), 18.0) * lamb * Tsun + glass_ * gleam * (lamb * Tsun + skyLight * 0.8);
        // Glow by heat: dull red where it has nearly set, yellow where it is wide open. Cracks light the lips of the plates beside them.
        float T_ = clamp(g * 1.25, 0.0, 1.0); skin = stone_ + vec3(1.0, 0.1, 0.008) * smoothstep(0.02, 0.45, g) * 0.55 + vec3(1.5, 0.42, 0.045) * T_ * T_ * 1.2 + vec3(0.9, 0.75, 0.3) * pow(T_, 5.0);
        skin += vec3(0.045, 0.005, 0.0005) * flow;
      }
      vec3 ground_ = lit * (1.0 - 0.35 * rim) + alb * vec3(1.6, 0.34, 0.05) * rim * rim * 1.1;      // the shore is singed, and lit from below
      lit = mix(far_, mix(ground_, skin, max(melt, smoothstep(0.03, 0.16, pool + (low - 0.4) * 0.12))), close_); }
    vec3 T = vec3(1.0), air = vec3(0.0); float cs = dot(rd, uSun);
    float below = uAlt < 0.1 ? 1.0 - exp(-uAlt / max(uAir.w, 1e-5)) : 1.0;      // the air thins out overhead as the camera sinks into it
    if (uAir.w > 0.0) air = airOver(mu, up, cs, below, T) * hush; float in_air = sunk(uAlt); if (in_air > 0.0) { vec3 T1, L1 = airWithin(uAlt, dot(uN, rd), dot(uN, uSun), cs, length(p - (1.0 + uAlt) * uN), 9, T1); air = mix(air, L1 * hush, in_air); T = mix(T, T1, in_air); }
    air *= 1.0 - 0.6 * melt * smoothstep(0.0015, 0.0005, spread);      // over the heat the haze boils away
    air = mix(air, vec3(dot(air, vec3(0.3, 0.5, 0.2))) * vec3(0.9, 0.97, 1.06) * 0.85, gloom * 0.9);
    col = (lit * T + air) * uLit;
    if (uCloud.x > 0.0) {
      // Clouds stand kilometers high: seen aslant they shift, their sunward flanks are lit, and their shadows fall beside them.
      vec2 flip = vec2(uCloud.z, uCloud.w), cuv = vec2(uv.x * uCloud.z + uCloud.y, uCloud.w > 0.0 ? uv.y : 1.0 - uv.y); float lat = max(sqrt(1.0 - pb.z * pb.z), 0.15), cl = max(0.0, log2(spread * float(textureSize(uClouds, 0).x) / 6.2832) - 0.25);
      vec2 to = vec2(dot(uSun, east) / lat, -2.0 * dot(uSun, north)) / 6.2832 * flip, view = vec2(-dot(rd, east) / lat, 2.0 * dot(rd, north)) / 6.2832 * flip / max(mu, 0.08);
      vec2 foot_ = cuv; cuv += view * 0.0011;
      float d = cloudAt(cuv, cl);
      // Between the points of the map the edges are eaten into billows, by the same boiling that drives the stars.
      float fine = smoothstep(1.2, 0.0, cl) * smoothstep(0.02, 0.2, d) * (1.0 - smoothstep(0.55, 0.95, d));
      if (fine > 0.0) { float e = 0.0; for (int k = 0; k < 2; k++) { float Fq = k == 0 ? 34.0 : 131.0; e += (textureLod(uHeat, cuv * vec2(Fq * 2.0, Fq), max(0.0, log2(spread * Fq * 163.0))).r - 0.46) * (k == 0 ? 0.6 : 0.4); } d = clamp(d + e * fine * 0.55, 0.0, 1.0); }
      float reach = 0.0016 / max(up, 0.16), ahead = 0.6 * cloudAt(cuv + to * reach, cl + 0.4) + 0.4 * cloudAt(cuv + to * reach * 2.6, cl + 1.2);
      float R = bright(d, up), dark = bright(cloudAt(foot_ + to * 0.0011 / max(up, 0.12), cl + 0.7), up), grazing = 1.0 - smoothstep(0.1, 0.8, up);
      vec3 Tc = vec3(1.0), airC = vec3(0.0), Ts = vec3(1.0); if (uAir.w > 0.0) { airC = airOver(mu, up, cs, min(0.5, below), Tc) * hush; Ts = sunlight(up, 0.5); }
      float flank = clamp(1.0 + (d - ahead) * (1.0 + 2.2 * grazing), 0.35, 1.5) * (0.9 + 0.1 * m);
      vec3 top_ = uMist * 1.12 * Ts * smoothstep(-0.02, 0.05, up) * max(up, 0.02) * flank * sun + uMist * (skyLight * 0.5 + uNightly * vec3(0.5, 0.66, 1.0) + uLight2 * max(dot(p, uSun2), 0.0));
      float hide = R / (R + (1.0 - R) * 0.55) * smoothstep(0.0012, 0.006, uAlt) * (1.0 - uRises);
      col = mix((lit * (1.0 - 0.72 * dark * (1.0 - gloom) * smoothstep(-0.05, 0.1, up)) * T + air) * uLit, (top_ * Tc + airC) * uLit, hide);
    }
    if (uGlow > 0.0) col += vec3(1.0, 0.24, 0.05) * uGlow * 0.32 * (0.35 + 1.6 * dot(alb, vec3(0.4)));
    if (uRelief > 0.0) { ivec2 at = ivec2(gl_FragCoord.xy); float k = 0.0; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) k += step(1e-12, texelFetch(uGround, clamp(at + ivec2(i, j), ivec2(0), textureSize(uGround, 0) - 1), 0).r); cover *= clamp((k - 2.5) / 5.5, 0.0, 1.0); }
    col *= cover; a = cover;
  }
  vec3 left_ = vec3(1.0); if (uAir.w > 0.0 && cover < 1.0 && (c < 0.0 || uAlt < uAir.w * 9.0)) {
    // The thin bright line of air standing up from the edge.
    float H = max(uAir.w, 1.1 * foot), h = max(s - 1.0, 0.0), thin = exp(-h / H), mu0 = dot(normalize(near), uSun); float half_ = 0.5 * sqrt(6.2832 / uAir.w), here = exp(-uAlt / uAir.w), up_ = here / (abs(c) + exp(-11.0 * abs(c)) / half_), way = c < 0.0 ? max(2.0 * half_ * thin * uAir.w / H - up_, 0.0) : up_; if (c >= 0.0) { thin = here; mu0 = dot(uN, uSun); h = uAlt; } vec3 crossed = uAir.rgb * way;
    if (uWater < 0.0 && c < 0.0) { float k_ = (s - 1.0149) / 0.0021; col += (1.0 - cover) * vec3(0.4, 0.72, 0.3) * exp(-k_ * k_) * 0.018 * smoothstep(0.6, 0.15, uAlt) * smoothstep(0.05, -0.3, dot(normalize(near), uSun)) * smoothstep(0.02, 0.04, uAlt); }      // the night air shines by itself, faintly, some 95 km up
    vec3 seen = 1.0 - exp(-crossed), sunny = exp(-TAKES * mass(mu0) * 0.55 * thin) * dusk(mu0, sqrt(2.0 * h));
    vec3 g = 0.25 * phase(dot(rd, uSun)) * 1.5 * seen * sunny * mix(1.0, smoothstep(-0.05, 0.35, mu0), 0.6);
    float in_air = sunk(uAlt), veil_ = dot(seen, vec3(0.3)); if (in_air > 0.0) { vec3 T1, L1 = airWithin(uAlt, dot(uN, rd), dot(uN, uSun), dot(rd, uSun), -1.0, 16, T1);
      // Too bright to look at: a small hard disc in a wide soft blaze, reddened by the air it shines through.
      float off_ = length(rd - uSun), wide_ = max(uStarR, 0.0046); L1 += T1 * (3.2 * smoothstep(wide_ * 1.08 + uPixel, wide_ * 0.94, off_) + 0.55 * exp(-max(off_ - wide_, 0.0) / 0.012) + 0.12 * exp(-off_ / 0.06)) * smoothstep(-0.03, 0.0, dot(uN, uSun) + uStarR); left_ = mix(vec3(1.0), T1, in_air); g = mix(g, L1, in_air); veil_ = mix(veil_, 1.0 - dot(T1, vec3(0.333)), in_air); }
    col += (1.0 - cover) * g * uLit; a += (1.0 - cover) * veil_ * smoothstep(-0.3, 0.1, mu0);
  }
  // Steam: it leaves the water where the boil is fiercest, climbs in wisps that lean with the wind, and thins out. Drawn as veils one behind another,
  // standing up for whoever looks across the water, lying flat for whoever looks down on it.
  if (uBoil > 1.5 && uPhoto.z > 1.0 && uRelief > 0.0) { float high = uAlt * uPhoto.z, near_ = smoothstep(1400.0, 250.0, high), rise = dot(rd, uN), flat_ = smoothstep(-0.1, -0.3, rise);
    if (near_ > 0.0) {
      vec3 nb = uFrame * uN, across = uFrame * (rd - uN * rise), A_ = abs(nb); int F = A_.x > A_.y && A_.x > A_.z ? 0 : A_.y > A_.z ? 1 : 2; vec2 way = normalize(turn(across, F).xy + 1e-5), aside = vec2(-way.y, way.x); float wall = texelFetch(uGround, ivec2(gl_FragCoord.xy), 0).r * uPhoto.z; if (wall <= 0.0) wall = 1e9; float T_ = 1.0, glow_ = 0.0, blaze = pow(max(dot(rd, uSun), 0.0), 6.0), sunlit = max(dot(uN, uSun), 0.0);
      for (int i = 0; i < 12; i++) {
        bool lying = i > 7; float w = lying ? flat_ : 1.0 - flat_; if (w <= 0.0) continue; float h, s_; if (lying) { h = 3.0 + 9.0 * float(i - 8); if (h > high) continue; s_ = (high - h) / max(-rise, 0.05); } else { s_ = 9.0 * exp2(float(i) * 1.12); h = high + rise * s_; } if (h < 0.0) continue; if (h > 110.0) continue;
        vec3 db = across * (s_ / uPhoto.z); vec3 at_ = normalize(nb + db); vec2 q = place(at_, nb, db, F, 5); if (textureLod(uSlopes, polar(at_), 0.0).a > 0.5) continue;
        float size_ = lying ? 0.13 : 0.3 / (1.0 + s_ * 0.0035), per = TILE[5] / uPhoto.z * size_, l_ = max(0.0, log2(max(s_, high * 0.7) * uPixel * per * 1024.0)), climb = h * per * 0.62 - uTime * 0.021, n_ = 0.0, n2 = 0.0;
        for (int e = 0; e < 2; e++) { float much = lying ? 1.0 - float(e) : smoothstep(0.1, 0.9, e == 0 ? aside.x * aside.x : aside.y * aside.y); if (much <= 0.0) continue; vec2 c_ = lying ? q * size_ + uTime * vec2(0.012, 0.004) : e == 0 ? vec2(q.x * size_ + 0.3 * climb + float(i) * 0.37, climb + q.y * size_ * 0.21) : vec2(q.y * size_ + 0.3 * climb + float(i) * 0.37, climb + q.x * size_ * 0.21);
          c_.x += 0.05 * (textureLod(uSkin, c_ * 0.4 + 0.3, l_).a - 0.5) * (1.0 + h * 0.05); n_ += much * (textureLod(uSkin, c_, l_).a * 0.55 + textureLod(uSkin, c_ * 0.31 + 0.17, l_).a * 0.45); n2 += much * (textureLod(uSkin, c_ + vec2(0.0, 0.035), l_ + 2.0).a * 0.55 + textureLod(uSkin, c_ * 0.31 + vec2(0.17, 0.181), l_ + 2.0).a * 0.45); }
        n_ += 0.55 * (textureLod(uHeat, q * 0.0078 + 0.1, 5.0).r - 0.46) + 0.3 * (textureLod(uHeat, q.yx * 0.0234 + 0.4, 5.0).r - 0.46);      // it leaves some places thickly and others hardly at all
        float d_ = smoothstep(0.6 + h * 0.004, 0.86 + h * 0.004, n_) * exp(-h / 26.0) * smoothstep(0.0, 4.0 + 0.014 * s_, h) * (lying ? 0.4 : 0.75) * w * smoothstep(5.0, 40.0, s_) * smoothstep(0.0, 12.0, wall - s_); glow_ += T_ * d_ * (0.6 + 2.4 * clamp(n_ - n2 + 0.12, 0.0, 0.3)); T_ *= 1.0 - d_; }
      vec3 beam_ = uAir.w > 0.0 ? sunlight(dot(uN, uSun), 1.0) : vec3(1.0); vec3 light_ = mix(beam_, vec3(dot(beam_, vec3(0.333))), 0.55) * smoothstep(-0.06, 0.2, dot(uN, uSun)) * (0.3 + 0.45 * sunlit + 0.6 * blaze) + clamp(uAir.rgb, 0.0, 0.3) * sunlit * 0.8 + 0.003; float veil_ = (1.0 - T_) * near_ * (1.0 - 0.8 * inland); col = mix(col, light_ * uLit * 1.15 * glow_ / max(1.0 - T_, 1e-3), veil_); a = max(a, veil_);
    } }
  if (uRings.y > 0.0) {
    vec3 O = (1.0 + uAlt) * uN; float den = dot(rd, uPole), tr = -uClose.x / (abs(den) < 1e-6 ? 1e-6 : den), apart = uClose.y > 0.0 ? smoothstep(-4.0, 5.2, log(max(tr * uClose.y, 1e-3))) : 1.0; vec3 k = O + rd * tr;
    // Seen from almost within its own sheet a ring is thinner than a point of the picture: it dims, where it would break into a flickering line.
    apart *= mix(min(1.0, abs(uClose.x) * (uRings.y - uRings.x) / max(tr * tr * uPixel, 1e-9)), 1.0, smoothstep(0.015, 0.05, abs(den)));
    vec3 out_ = k / max(length(k), 1e-6); vec4 r = tr > 0.0 ? ringAt(length(k), tr * uPixel * length(out_ - uPole * dot(out_, rd) / (abs(den) < 1e-4 ? 1e-4 : den))) : vec4(0.0);
    if (tr > 0.0 && r.a > 0.0) {
      // The pieces are never spread quite evenly round: clumps shear out into long trailing streaks.
      float rad = length(k); vec3 kb = uFrame * k; float az = atan(kb.y, kb.x) / 6.2832, see = max(0.0, log2(tr * uPixel * 420.0 / max(abs(den), 0.15)));
      float clump = textureLod(uHeat, vec2(rad * 5.0, az * 3.0 + rad * 2.2), max(see - 1.0, 1.0)).r - 0.46, streak = textureLod(uHeat, vec2(rad * 31.0, az * 9.0 + rad * 19.0), see + 1.6).r - 0.46;
      float al = dot(k, uSun), d1 = sqrt(max(dot(k, k) - al * al, 0.0)), soft = 0.02 + uStarR * abs(al), dark = al < 0.0 ? smoothstep(1.0 - soft, 1.0 + soft, d1) : 1.0;
      // Sunlight scatters among the pieces: off the lit face, or through it to the dark one, where thin rings outshine thick.
      float solid = clamp(r.a * (1.0 + clump * 0.35 + streak * 0.3), 0.0, 0.985), deep_ = -log(1.0 - solid), mv = max(abs(den), 0.06), ms = max(abs(dot(uSun, uPole)), 0.32);      // near an equinox the real ones go nearly dark; these do not
      bool front = uClose.x * dot(uSun, uPole) > 0.0; float cloth = 1.0 - exp(-deep_ * min(1.0 / mv, 2.2 + 0.6 / mv));
      float off_ = ms / (mv + ms) * (1.0 - exp(-deep_ * (1.0 / mv + 1.0 / ms))), through = deep_ / mv * exp(-deep_ * 0.5 * (1.0 / ms + 1.0 / mv)) * 0.5, look = front ? off_ * 1.5 + 0.12 * solid : min(through, 0.5) * 1.1 + 0.05 * solid;
      vec3 rc = pow(r.rgb, vec3(2.2)) * vec3(1.0, 0.94, 0.84) * uLit * look * (dark + 0.012) * (1.0 + clump * 0.4);
      rc *= 1.0 + 0.35 * pow(max(-dot(rd, uSun), 0.0), 12.0);           // no shadows show with the sun behind us
      rc *= 1.0 + uDust * 4.0 * pow(max(dot(rd, uSun), 0.0), 5.0);      // fine dust shines brightest when its star is behind it
      // What is too small to be drawn as a solid lump still shows as grain, until it too runs together with distance.
      if (uClose.y > 0.0) { vec3 w = rd * tr * uClose.y * 1000.0; float foot = max(length(w) * uPixel / pow(max(abs(den), 0.03), 0.8) * 1.9, 0.5), step_ = clamp(log2(foot) + 1.0, 0.0, 14.0), j = floor(step_), show_ = 1.0 - smoothstep(20.0, 420.0, foot); if (show_ > 0.0) { vec2 at = vec2(dot(w, uOutward), dot(w, uAlong)); float g = 0.0;
        for (int i = 0; i < 2; i++) { float l = exp2(j + float(i) - 1.0); vec4 m = textureLod(uScars, at / (l * 256.0) + uGrit[int(j) + i], 0.0); g += (i == 0 ? 1.0 - (step_ - j) : step_ - j) * smoothstep(0.42, 0.8, m.r); } float gap_ = mix(1.0, 0.45 + 1.35 * g, show_ * 0.7 * (1.0 - 0.45 * solid)); rc *= gap_; cloth *= min(1.0, 0.35 + gap_ * 0.65); } }
      rc *= apart; cloth *= apart; if (cover < 0.5 && sunk(uAlt) > 0.0) { col += rc * left_ * (1.0 - cover); a += cloth * (1.0 - a); }      // seen from the ground a ring stands behind all the air: dimmed and reddened by it, with the light of the sky laid over
      else if (cover < 0.5 || tr < t) { col = rc + col * (1.0 - cloth); a = cloth + a * (1.0 - cloth); } else { col += rc * (1.0 - a); a += cloth * (1.0 - a); }
    }
  }
  o = vec4(col, a) * uShow;
}`;
const PATH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; uniform vec3 uRight, uUp, uLook; uniform vec2 uTan; uniform float uDot; out float along;
void main() { float f = dot(aPos, uLook); along = float(gl_VertexID) / 160.0; gl_Position = vec4(dot(aPos, uRight) / uTan.x, dot(aPos, uUp) / uTan.y, 0.0, f); gl_PointSize = uDot; }`;
const PATH_FS = `#version 300 es
precision highp float;
in float along; uniform vec3 uTint; uniform float uShow; out vec4 o; void main() { o = vec4(uTint * uShow * (0.25 + 0.75 * along * along), 0.0); }`;

// The Earth map keeps its water in the alpha channel, which must not be multiplied into its colors on the way.
const picture = async src => /webp$/.test(src) ? createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => no(new Error('map missing')); i.src = src; });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Earth itself wears the maps of the Earth project: large screens the first of each, small ones the second.
const MAPS = '../earth/textures/', EARTH = { earth: [MAPS + 'albedo_4k.webp', 'assets/worlds/earth-2k.webp'], clouds: ['assets/worlds/clouds-4k.webp', 'assets/worlds/clouds.jpg'], lights: [MAPS + 'lights_4k.jpg', 'assets/worlds/lights-2k.webp'], 'earth-slopes': [MAPS + 'normal_4k.jpg', MAPS + 'normal_2k.jpg'] };
/** What rain and waves grind a world's rock into: paler than the rock, and warm. */
function sandOf(b) { return b.sand ??= b.crust ? b.crust.tone.map((v, k) => Math.min(0.62, 0.55 * v * 1.5 + 0.45 * [0.5, 0.42, 0.3][k])) : [0.5, 0.41, 0.28]; }
/** How much air stands over a world, for red, green and blue, and how fast it thins (in its radii). */
function airOf(b) {
  if (b.haze) return b.haze; if (!b.sky) return [0, 0, 0, 0];
  const [r, g, u, h] = b.sky, most = Math.max(r, g, u), much = b.deep ? 0.09 : Math.min(0.7, h * 24);
  return [...[r, g, u].map(v => much * (v / most) ** 1.7), b.deep ? 0.002 : 0.0014 + h * 0.09];
}

export class Worlds {
  static create(e) { return e.worlds ??= compileAll(e.gl, { pass: [VS, FS], path: [PATH_VS, PATH_FS] }).then(p => new Worlds(e, p)); }
  constructor(e, p) {
    Object.assign(this, { e, make }, p); this.maps = new Map(); this.marks = []; this.tails = new Tails(e); this.crafts = new Crafts(e); this.glow = new Glow(e); this.lights = new Aurora(e); this.relief = new Relief(e, this); this.rubble = new Rubble(e, this.relief); this.storm = new Storm(e, this);
    const gl = e.gl; this.white = e.picture(1, 1, new Uint8Array([255, 255, 255, 255])); this.level = e.picture(1, 1, new Uint8Array([128, 128, 128, 255]));
    this.line = gl.createBuffer(); this.lineVao = gl.createVertexArray();
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line); gl.bufferData(gl.ARRAY_BUFFER, 161 * 12, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); this.dots = gl.createBuffer(); this.dotVao = gl.createVertexArray(); gl.bindVertexArray(this.dotVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dots); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  map(name, load) {
    if (!this.maps.has(name)) {
      const slot = { tex: null }; this.maps.set(name, slot);
      slot.wait = load().then(t => { slot.tex = t; slot.wide = t.wide; slot.bytes ??= t.bytes; }).catch(err => { console.warn('map', name, err); });
    }
    return this.maps.get(name);
  }
  file(name) {
    if (this.maps.has(name)) return this.maps.get(name);
    const small = (window.Pace?.level ?? 0) || Math.min(innerWidth, innerHeight) < 700, two = EARTH[name], slot = this.map(name, () => this.fetchMap(name, two ? two[1] : name === 'moon' ? `assets/moon-lroc-${small ? 2 : 4}k.jpg` : name === 'rings' ? 'assets/worlds/rings.png' : `assets/worlds/${name}.jpg`));
    // The Earth is what everyone waits for first: it comes in small maps, and the sharp ones take their place one by one.
    if (two && !small) slot.wait.then(() => new Promise(r => setTimeout(r, 1800))).then(() => this.sharper = (this.sharper ?? Promise.resolve()).then(() => this.fetchMap(name, two[0])).then(t => { const old = slot.tex; slot.tex = t; slot.wide = t.wide; if (old) this.e.gl.deleteTexture(old); }).catch(err => console.warn('map', name, err)));
    return slot;
  }
  async fetchMap(name, src) {
    const img = await picture(src);
    // Unpacked beside the main thread, so that no frame waits for it.
    const flat = await createImageBitmap(img, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => img);
    const gl = this.e.gl, t = this.e.picture(img.width, img.height, flat), x = gl.getExtension('EXT_texture_filter_anisotropic'); t.wide = img.width;
    flat.close?.();
    if (name === 'rings') gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }
  /** How much of its ground has been worn into hills, by rain, wind or ice, instead of keeping its craters. */
  worn(b) { return b.lump ? 0 : b.map ? { earth: 1, mars: 0.62 }[b.map] ?? 0 : !b.crust ? 0 : b.crust.rain ? 1 : b.crust.molten ? 0.6 : b.parent ? b.craters < 0.8 ? 0.45 : 0.3 : 0.72; }
  /** Fetch or grow what a world is covered with. */
  dress(b) {
    const need = [];
    if (b.lump) need.push(b.shapeSlot = this.map(b.name + ' shape', async () => { const s = lumpShape(b.lump, b.form), gl = this.e.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, s.width, s.height, 0, gl.RGBA, gl.FLOAT, s.data); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }));
    if (b.map) need.push(b.mapSlot = this.file(b.map));
    if (b.slopes) need.push(b.slopeSlot = this.file(b.slopes));
    if (b.hoops) need.push(b.ringSlot = this.map(b.name + ' rings', async () => { const s = strip(b.hoops), gl = this.e.gl, t = this.e.picture(s.width, 1, s.bytes); t.bytes = s.bytes; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); return t; }));
    else if (b.rings) { need.push(b.ringSlot = this.file('rings')); this.ringPicture ??= fetch('assets/worlds/rings.png').then(r => r.blob()).then(createImageBitmap).then(p => { const c = document.createElement('canvas'); c.width = p.width; c.height = 1; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(p, 0, 0, p.width, 1); return g.getImageData(0, 0, p.width, 1).data; }); const slot = b.ringSlot; this.ringPicture.then(d => (slot.bytes = d)).catch(err => console.warn('ring pieces', err)); }
    if (b.bands) need.push(b.mapSlot = this.map(b.name, async () => { const m = await make('weather', { bands: b.bands, ...b.air }, b.seed); return this.e.picture(2048, 1024, m.bytes); }));
    if (b.crust) { const made = make('crust', b.crust, b.seed); need.push(b.mapSlot = this.map(b.name, async () => this.e.picture(2048, 1024, (await made).bytes)), b.slopeSlot = this.map(b.name + ' slopes', async () => this.e.picture(2048, 1024, (await made).slopes))); }
    if (b.cloud) need.push(this.file('clouds')); if (b.map === 'earth') need.push(b.nightSlot = this.file('lights'));
    if (this.worn(b)) need.push(this.map('hills', async () => { const m = await make('hills', {}, 8); return this.e.picture(1024, 1024, m.bytes); }));
    if (b.crust?.sea || b.map === 'earth') need.push(this.map('waves', async () => { const m = await make('waves', {}, 3); return this.e.picture(512, 512, m.bytes); }));
    if (b.lava) need.push(this.map('skin', async () => { const m = await make('skin', {}, 6); return this.e.picture(1024, 1024, m.bytes); }));
    if (b.craters || this.worn(b)) need.push(this.map('scars', async () => { const m = await make('scars', {}, 5); return this.e.picture(1024, 1024, m.bytes); }));
    return Promise.all(need.map(s => s.wait));
  }

  /** target: the world the camera is over, or null for the star. Its camera distances are in its own radii. */
  draw(cam, sys, target, { star = true, part = '' } = {}) {      // part: only what lies behind the thing in the middle, or only what does not
    const e = this.e, gl = e.gl, R = target ? target.km : sys.star.km, O = target ? target.p : [0, 0, 0], eye = O.map((v, i) => v + cam.n[i] * (cam.alt + 1) * R), show = cam.seen ?? 1;
    this.marks = []; const depth = Math.hypot(...eye), past = d => -dot(d, cam.n) > depth;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const blocked = d => {       // hidden behind the disc being visited
      if (target?.craft) return false;
      const l = Math.hypot(...d), c = dot(cam.n, d) / l * (cam.alt + 1), q = (cam.alt + 1) ** 2 - (target?.lump ? 0.3 : 1); return c < 0 && c * c > q && l > R * Math.sqrt(q);
    };
    // A star larger on the sky than the planet before it still shows all round the edge.
    const covered = (d, l, size) => Math.acos(Math.max(-1, Math.min(1, -dot(cam.n, d) / l))) + Math.asin(Math.min(1, size / l)) < Math.asin(1 / (1 + cam.alt));
    const lowly = target && (target.sky || target.deep) && cam.alt < 0.03;      // through air this thick no lines are drawn on the sky
    if (show > 0.01 && part !== 'back' && sys.path && cam.paths !== false && !lowly) {
      const u = e.use(this.path, cam), lines = new Float32Array(161 * 3); gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line);
      // Close to a world, the paths of all the others would only be lines across the picture.
      const near_ = target ? Math.max(0, Math.min(1, (60 - cam.alt) / 50)) : 0;
      // The crumbs a giant holds far out: no more than specks, and still drawn far brighter than they are.
      const lord = target?.parent ?? target, wee = lord?.brood === 0 ? [] : sys.bodies.filter(b => b.mini && b.parent === lord && b !== target && !b.hidden && !blocked(b.p.map((v, i) => v - eye[i])));
      if (wee.length) { const dots = new Float32Array(wee.length * 3), away = Math.hypot(...lord.p.map((v, i) => v - eye[i])); wee.forEach((b, i) => { for (let k = 0; k < 3; k++) dots[i * 3 + k] = (b.p[k] - eye[k]) / away; }); gl.bindVertexArray(this.dotVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dots); gl.bufferData(gl.ARRAY_BUFFER, dots, gl.DYNAMIC_DRAW); gl.uniform1f(u.uDot, 1.6 * e.dpr); gl.uniform3fv(u.uTint, [1.1, 1, 0.88]); gl.uniform1f(u.uShow, show * 0.5); gl.drawArrays(gl.POINTS, 0, wee.length); gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line); }
      for (const b of sys.bodies) {
        if (b.mini && b !== target) continue; if (b.hidden || b.craft && b !== target) continue; if (b.el && b !== target && !(b.of && target && (b.of === target.name || b.of === target.of))) continue;
        if (b.parent && !(target && (target === b.parent || target.parent === b.parent)) ) continue; const w = sys.path(b); if (!w) continue;
        const away = Math.hypot(...b.p.map((v, i) => v - eye[i])), fade = show * Math.min(1, Math.max(0, away / b.km / 60 - 1)) * (target || sys.hole ? 0.2 : 0.42) * (near_ && !b.of && b !== target ? 1 - 0.88 * near_ : 1); if (fade < 0.01) continue;
        // The line ends exactly at the planet.
        const S = 1 / Math.max(1, Math.hypot(...eye));
        w.forEach((p, i) => { for (let k = 0; k < 3; k++) lines[i * 3 + k] = (p[k] - eye[k]) * S; });
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines); gl.uniform3fv(u.uTint, [0.32, 0.42, 0.6]); gl.uniform1f(u.uShow, b.parent ? fade * (b.lump ? 0.55 : 1) : fade);
        let from = 0; for (let i = 0; i <= 161; i++) if (i === 161 || blocked(w[i].map((v, k) => v - eye[k]))) { if (i - from > 1) gl.drawArrays(gl.LINE_STRIP, from, i - from); from = i + 1; }
      }
    }
    if (show > 0.01 && part !== 'back' && sys.mates && cam.paths !== false) {
      const u = e.use(this.path, cam), lines = new Float32Array(161 * 3), S = 1 / Math.max(1, Math.hypot(...eye)); gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line);
      for (const n of sys.mates.orbits) {
        const w = sys.mates.path(n), end = w[160], away = Math.hypot(...end.map((v, i) => v - eye[i])), km = sys.mates.side(n).leaf?.km ?? 0, fade = show * Math.min(1, Math.max(0, away / Math.max(km, 1) / 12 - 0.5)) * (target ? 0.3 : 0.42) * (n.sure ? 1 : 0.7); if (fade < 0.01) continue;
        w.forEach((p, i) => { for (let k = 0; k < 3; k++) lines[i * 3 + k] = (p[k] - eye[k]) * S; });
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines); gl.uniform3fv(u.uTint, [0.6, 0.46, 0.3]); gl.uniform1f(u.uShow, fade);
        let from = 0; for (let i = 0; i <= 161; i++) if (i === 161 || blocked(w[i].map((v, k) => v - eye[k]))) { if (i - from > 1) gl.drawArrays(gl.LINE_STRIP, from, i - from); from = i + 1; }
      }
    }
    // By day the bright air hides whatever is only a point of light.
    const day = lowly && dot(target.p, cam.n) < -0.08 * Math.hypot(...target.p);
    const list = sys.bodies.filter(b => !b.mini || b === target || Math.hypot(b.p[0] - eye[0], b.p[1] - eye[1], b.p[2] - eye[2]) < b.km * e.focal * 2.5).map(b => ({ b, d: b === target ? cam.n.map(v => -v * (cam.alt + 1) * R) : b.p.map((v, i) => v - eye[i]), R: b.km }));
    if (star) list.push({ b: null, d: eye.map(v => -v), R: sys.star.km });
    for (const m of sys.mates?.stars ?? []) if (m !== target) list.push({ b: null, mate: m, d: m.p.map((v, i) => v - eye[i]), R: m.km });
    for (const x of list) x.l = Math.hypot(...x.d);
    for (const x of list) if (x.b?.comet && part !== 'back' && show > 0.01 && !(day && x.b !== target)) { const much = lively(x.b, Math.hypot(...x.b.p)); if (much > 0 && x.l < 9e8 && !(x.b !== target && target && blocked(x.d))) this.tails.draw(x.b, x.d, cam, sys.ms, much * show); }
    list.sort((a, b) => b.l - a.l); gl.bindVertexArray(e.none);
    let main = 0; const corner = Math.atan(Math.hypot(...e.tan)) + 0.2;
    for (const x of list) {
      if (x.b?.hidden || part === 'back' && !past(x.d)) continue; const { b, d, l, mate } = x, S = mate ?? sys.star, own = b === target && !!target; if (!own && show < 0.01) continue;
      const n = own ? cam.n : d.map(v => -v / l), alt = own ? cam.alt : l / x.R - 1, f = dot(d, cam.look), px = e.focal / Math.sqrt(Math.max(1e-9, alt * (2 + alt)));
      if (alt <= 0 || !own && Math.acos(Math.max(-1, Math.min(1, f / l))) - Math.asin(Math.min(1, x.R / l)) > corner || !own && part !== 'back' && (b || mate || target) && blocked(d) && covered(d, l, x.R)) continue;
      // Something huge can reach into view while its middle is behind us: its middle then lies far off that side.
      const F = own ? f : Math.max(f, l * 0.02), cx = F > 0 ? dot(d, cam.right) / F / e.tan[0] : 0, cy = F > 0 ? dot(d, cam.up) / F / e.tan[1] : 0, dim = own ? 1 : show;
      const point = b && px < 1.3 * e.dpr, reach = b ? point ? 9 * e.dpr : px * (b.rings ? b.rings[1] * 1.15 : 1) * (1 + (b.sky?.[3] ?? 0) * 9) * 1.12 + 4 : px * 1.1 + 130 * e.dpr;
      const wide = own && alt < 1.6 || px > Math.min(e.W, e.H) * 0.6;
      if (!wide && (Math.abs(cx) > 1 + reach / e.W * 2 || Math.abs(cy) > 1 + reach / e.H * 2)) continue;
      // The small ones are named only from nearby: there are too many of them.
      const hush = b?.mini && !own && px < 2 * e.dpr || b?.el && !own && !(b.comet && lively(b, Math.hypot(...b.p)) > 0.3) && !(target && (b.of === target.name || b.name === target.of || b.of && b.of === target.of)) && px < 2 * e.dpr || b?.craft && !own && !(b.far && Math.hypot(...eye) > 3e9 && !(target && cam.alt < 1e5)) && !(cam.sats && b.name === 'ISS' && target?.name === 'Earth' && alt > 0 && cam.alt < 6);
      if (hush && px < 0.4 || day && point && !own) continue;
      if (own) main = px;
      else if (f > 0 && Math.abs(cx) < 1 && Math.abs(cy) < 1 && show > 0.5 && !hush && !(target && blocked(d))) { const m = { name: b ? b.short ?? b.name : mate ? mate.name ?? mate.short : sys.star.name, body: b ?? mate ?? null, sun: !b, x: (cx + 1) / 2, y: (1 - cy) / 2, r: px / e.dpr / e.scaleOut, of: b?.of }; this.marks.push(m); }
      if (part === 'front' && past(d)) continue;
      if (b?.craft) { if (px > 0.8 * e.dpr) { this.crafts.draw(b, d, cam, sys, dim); gl.bindVertexArray(e.none); } continue; }
      if (!b && !mate && sys.hole) continue;      // a black hole is drawn by hole.js, behind everything here
      if (b && !point && !b.dressed && (px > 4 * e.dpr || !b.parent)) { b.dressed = true; this.dress(b); }
      const low = own && b && !point && this.relief.ground(b, cam, sys); gl.bindVertexArray(e.none); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const u = e.use(this.pass, { ...cam, n, alt }); gl.uniform1f(u.uRelief, low || 0); bind(gl, this.pass, 'uGround', 11, low ? this.relief.far.tex : e.black);
      gl.uniform2f(u.uCenter, cx, cy); gl.uniform2f(u.uHalf, ...(wide ? [3, 3] : [reach / e.W * 2, reach / e.H * 2]));
      if (wide) gl.uniform2f(u.uHalf, 1 + Math.abs(cx), 1 + Math.abs(cy));
      gl.uniform1f(u.uPixel, 1 / e.focal); gl.uniform1f(u.uShow, dim); gl.uniform1f(u.uDisc, px); gl.uniform1i(u.uKind, !b ? 2 : point ? 3 : b.shapeSlot?.tex ? 4 : b.kind === 'air' && b.map !== 'earth' ? 1 : 0); bind(gl, this.pass, 'uShape', 7, b?.shapeSlot?.tex ?? (b?.lava ? e.gas.map.tex : e.black));
      gl.uniform4fv(u.uAir, b ? b.veil ??= airOf(b) : [0, 0, 0, 0]); gl.uniform1f(u.uWater, !b?.mapSlot?.tex ? 0 : b.map === 'earth' ? -1 : b.crust?.sea ? 1 : 0); gl.uniform1f(u.uNightly, sys.hole ? 0.016 : own ? cam.starlit ?? 0 : 0); gl.uniform1f(u.uSeed, (b?.seed ?? 7) % 97); bind(gl, this.pass, 'uNight', 6, b?.nightSlot?.tex ?? e.black);
      bind(gl, this.pass, 'uHeat', 3, e.gas.temperature);
      if (!b) { const lit = S.facts && (mate || !sys.hole) ? Math.log10(S.facts.L / Math.max(1e-12, (l / 149597870.7) ** 2)) : 0; gl.uniform1f(u.uGlow, sys.mates ? Math.max(0.42, Math.min(2.2, 1.25 + 0.16 * lit)) : 1); const c = S.facts?.tone ?? blackbody(S.T); gl.uniform3fv(u.uTint, c.map((v, i) => v ** [1, 1.6, 2.2][i])); this.blank(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (px > 1.5 * e.dpr && this.star?.system === sys) {
          const face = mate ? mate.look ??= this.star.like(mate.facts, mate.seed, n) : this.star;
          const far = px * 7 + 8, x0 = (cx + 1) / 2 * e.W, y0 = (cy + 1) / 2 * e.H, lo = [Math.max(0, x0 - far), Math.max(0, y0 - far)].map(Math.floor), hi = [Math.min(e.W, x0 + far), Math.min(e.H, y0 + far)].map(Math.ceil);
          if (hi[0] > lo[0] && hi[1] > lo[1]) face.face({ ...cam, n, alt }, { gain: this.squint(px, Math.min(e.W, e.H)) * (face.bright ?? 1), show: dim * Math.min(1, (px / e.dpr - 1.5) / 1.5), box: [...lo, hi[0] - lo[0], hi[1] - lo[1]] });
        }
        continue; }
      const lamp = sys.lamp, from = lamp ? b.p.map((v, i) => v - lamp.p[i]) : b.p, home = Math.hypot(...from), sun = from.map(v => -v / home);      // round a dead star, daylight comes from whatever keeps it company
      if (point) { const lit = 0.35 + 0.65 * (dot(sun, n) * 0.5 + 0.5), c = b.bands ? b.bands[0] : b.crust ? b.crust.tone : b.lump ? b.tint : b.craft ? [0.9, 0.95, 1] : b.map === 'mars' ? [1, 0.58, 0.36] : b.map === 'neptune' || b.map === 'uranus' ? [0.6, 0.85, 1] : [1, 0.94, 0.84]; gl.uniform3fv(u.uTint, c.map(v => (0.25 + 0.75 * v) * lit * (b.parent ? b.lump ? 0.3 : 0.75 : 1.5))); this.blank(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); continue; }
      gl.uniform3fv(u.uSun, sun); gl.uniform1f(u.uStarR, (lamp?.km ?? sys.star.glow ?? sys.star.km) / home); gl.uniform3fv(u.uTint, b.bands ? [1, 1, 1] : b.crust && !b.mapSlot?.tex ? b.crust.tone : b.tint); gl.uniform4fv(u.uWash, b.wash ?? [1, 1, 1, 0]); gl.uniform3fv(u.uPole, b.pole); gl.uniformMatrix3fv(u.uFrame, true, b.frame);
      gl.uniform1f(u.uCirrus, b.name === 'Neptune' ? 1 : b.name === 'Uranus' ? 0.22 : 0); gl.uniform1f(u.uLit, b.map === 'earth' ? 1.3 : b.crust ? 1.2 : 1.08); gl.uniform3fv(u.uMist, b.mist ?? [0.8, 0.8, 0.8]); const cloud = b?.cloud && this.maps.get('clouds')?.tex ? [b.cloud[0], b.cloud[1] + drift(b, e.time) / 6.2831853 * b.cloud[2], b.cloud[2], b.cloud[3]] : null; gl.uniform4fv(u.uCloud, cloud ?? [0, 0, 1, 1]); this.overcast = cloud; bind(gl, this.pass, 'uClouds', 5, this.maps.get('clouds')?.tex ?? e.black); gl.uniform2fv(u.uRings, b.ringSlot?.tex ? b.rings : [0, 0]); { const over = -dot(d, b.pole) / b.km; const near_ = this.rubble.ready && b.ringSlot?.bytes && this.rubble.nigh(b, d.map(v => -v)); gl.uniform2f(u.uClose, over, near_ ? b.km : 0); if (near_) { const way = this.rubble.follow(b, d.map(v => -v)); gl.uniform2fv(u.uGrit, way.grit); gl.uniform3fv(u.uOutward, way.out); gl.uniform3fv(u.uAlong, way.along); } } gl.uniform1f(u.uDust, b.dust ?? 0); gl.uniform1f(u.uLava, b.slopeSlot?.tex ? b.lava ?? 0 : 0); gl.uniform1f(u.uGlow, b.glow ?? 0);
      let two = null, bright = 0; for (const m of lamp ? [] : sys.mates?.stars ?? []) { const v = m.p.map((q, i) => q - b.p[i]), away = Math.hypot(...v), k = m.facts.L / Math.max(1e-9, sys.star.facts.L) * (home / away) ** 2; if (k > bright) { bright = k; two = v.map(q => q / away); } }
      gl.uniform3fv(u.uSun2, two ?? [0, 0, 1]); gl.uniform3fv(u.uLight2, two ? [1, 1, 1].map(v => v * Math.min(1.4, bright)) : [0, 0, 0]);
      gl.uniform1f(u.uDetail, b.deep ? Math.min(1, Math.max(0, 1.6 - alt)) : 0);
      const scars = this.maps.get('scars')?.tex, slopes = b.slopeSlot?.tex;
      const hilly = this.maps.get('hills')?.tex, sea = this.maps.get('waves')?.tex, boil_ = b.chem?.boil && hilly && alt * b.km < 12 ? (this.boil ??= new Boil(e)).now(hilly) : null; gl.useProgram(this.pass.p); gl.uniform1f(u.uWorn, hilly && scars && alt < 60 ? this.worn(b) : 0); bind(gl, this.pass, 'uHills', 8, hilly ?? this.level); bind(gl, this.pass, 'uWaves', 9, sea ?? this.level); bind(gl, this.pass, 'uSkin', 10, boil_ ?? (b.lava && this.maps.get('skin')?.tex || this.level));
      gl.uniform1f(u.uCraters, scars && alt < 60 ? b.craters ?? 0 : 0); gl.uniform2f(u.uSloped, ...(!slopes ? [0, 0] : b.map === 'earth' ? [-4, 4] : b.smog ? [0.12, 0.12] : [1.25, 1.25]));
      bind(gl, this.pass, 'uMap', 0, b.mapSlot?.tex ?? this.white); bind(gl, this.pass, 'uSlopes', 1, slopes ?? this.level); bind(gl, this.pass, 'uScars', 2, b.deep ? e.rand : scars ?? this.level); bind(gl, this.pass, 'uRing', 4, b.ringSlot?.tex ?? e.black);
      // Whatever stands between this world and its star throws a shadow on it.
      const shade = []; for (const m of sys.bodies) if (m !== b && !m.craft && !m.mini && shade.length < 16) { const k = m.p.map((v, i) => (v - b.p[i]) / b.km), al = dot(k, sun); if (al > 0 && al * b.km < home && Math.hypot(...k.map((v, i) => v - sun[i] * al)) < 1.2 + m.km / b.km + al * (sys.star.glow ?? sys.star.km) / home) shade.push(...k, m.km / b.km); }
      while (shade.length < 16) shade.push(0); gl.uniform4fv(u.uShade, shade);
      const T = sys.hole || sys.remnant ? b.T : warmth(sys, home), rises = own ? this.storm.rises(b, cam, T) : 0; gl.useProgram(this.pass.p); gl.uniform1f(u.uRises, rises); gl.uniform1f(u.uRains, rises > 0 && b.climate?.drop?.look === 0 ? 1 : 0);
      if (low) { this.relief.sow_(b, cam, { sun, cloud, rises }); this.relief.paint(b, cam, sys, { sun, seen: show }); e.toHdr(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(e.none); gl.useProgram(this.pass.p); bind(gl, this.pass, 'uHeat', 3, e.gas.temperature); bind(gl, this.pass, 'uGround', 11, this.relief.far.tex); bind(gl, this.pass, 'uWaves', 9, sea ?? this.level); bind(gl, this.pass, 'uSkin', 10, boil_ ?? (b.lava && this.maps.get('skin')?.tex || this.level)); }      // sowing used these places for its own
      this.relief.lend(this.pass, b, low > 0); this.lay(this.pass, b, n, alt);
      { const c = b.crust; gl.uniform3fv(u.uDeep, c?.deep ?? [0.006, 0.018, 0.046]); gl.uniform3fv(u.uShelf, c?.shelf ?? [0.045, 0.24, 0.25]); gl.uniform3fv(u.uSand, sandOf(b)); gl.uniform1f(u.uBoil, b.chem?.boil ? boil_ ? 2 : 1 : 0); const m = c?.mate; gl.uniform4f(u.uMate, !m ? 0 : m.by === 'cold' ? 2 : 1, m?.share ?? 0, (b.seed ?? 7) % 97 / 97, 0); gl.uniform3fv(u.uDeepB, m?.deep ?? [0, 0, 0]); gl.uniform3fv(u.uShelfB, m?.shelf ?? [0, 0, 0]); gl.uniform3fv(u.uUnder, b.locked ? [1, 0, 0] : [0, 0, 0]); gl.uniform1f(u.uMany, c?.kin ? 1 : 0); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const near = low ? () => { this.relief.grow(); gl.bindVertexArray(e.none); } : null;
      // Far above the weather, so that clouds pass before it when seen from below.
      if (!point && px > 12 * e.dpr && !e.plain) { this.lights.draw(b, sys, d.map(v => v / b.km), sun, cam, show, low ? this.relief.far.tex : null); gl.bindVertexArray(e.none); }
      if (!(rises > 0)) near?.(); else this.storm.draw(b, cam, sys, { near, sun, seen: show, much: rises, T, ground: low > 0, lit: b.map === 'earth' ? 1.3 : b.crust ? 1.2 : 1.08 });
      if (b.stats && px > 12 * e.dpr && !e.plain && (b.name === 'Io' || b.name === 'Enceladus')) { const f = d.map(v => v / b.km); if (alt > 0.02) this.glow.erupt(b, f, sun, cam, show); gl.bindVertexArray(e.none); }
      if (b.name === 'Earth' && b.map === 'earth' && cam.sats && !e.plain) { this.crafts.swarm(d, sun, cam, sys.now ?? sys.ms, show * Math.min(1, Math.max(0, (90 - alt) / 60)) * Math.min(1, alt / 0.03)); gl.bindVertexArray(e.none); }
    }
    for (const { b, d } of list) if (b?.rings && b.ringSlot?.bytes && !b.hidden) { const home = Math.hypot(...b.p); this.rubble.draw(b, d.map(v => -v), cam, b.p.map(v => -v / home), b === target ? 1 : show); gl.bindVertexArray(e.none); }
    // Nothing is named through a thick ring.
    for (const { b, d } of list) if (b?.rings && !b.hidden) this.marks = this.marks.filter(m => { const x = (m.x * 2 - 1) * e.tan[0], y = (1 - m.y * 2) * e.tan[1]; return !Rubble.veils(b, d.map(v => -v), cam.look.map((v, i) => v + cam.right[i] * x + cam.up[i] * y), m.body === target ? 0 : dot((m.body?.p ?? [0, 0, 0]).map((v, i) => v - eye[i]), cam.look)); });
    // Moons huddled against a far planet go unnamed until they stand apart.
    this.marks = this.marks.filter(m => !m.of || !this.marks.some(q => q.body?.name === m.of && Math.hypot((q.x - m.x) * e.W, (q.y - m.y) * e.H) < 26 * e.dpr));
    return main;
  }
  /** Tell a program where on a world it is: the maps, and the place below the camera, worked out in double precision. */
  lay(P, b, n, alt) {
    const e = this.e, gl = e.gl, u = P.u, slopes = b.slopeSlot?.tex, scars = this.maps.get('scars')?.tex, hilly = this.maps.get('hills')?.tex, g = b.frame, nb = [0, 3, 6].map(i => g[i] * n[0] + g[i + 1] * n[1] + g[i + 2] * n[2]), base = [];
    gl.uniformMatrix3fv(u.uFrame, true, g); gl.uniform1f(u.uWater, !b.mapSlot?.tex ? 0 : b.map === 'earth' ? -1 : b.crust?.sea ? 1 : 0); gl.uniform1f(u.uSeed, (b.seed ?? 7) % 97); gl.uniform1f(u.uMolten, b.slopeSlot?.tex && (b.lava || b.crust?.molten) ? 1 : 0); gl.uniform1f(u.uStands, this.relief.stands ?? 250); gl.uniform1f(u.uWoods, b.map === 'earth' || b.crust?.leaf ? 1 : 0); gl.uniform3fv(u.uCrown, b.crust?.leaf ? b.crust.leaf.map(v => v * 1.35 + 0.006) : [0.066, 0.098, 0.022]);
    gl.uniform1f(u.uWorn, hilly && scars && alt < 60 ? this.worn(b) : 0); gl.uniform1f(u.uCraters, scars && alt < 60 ? b.craters ?? 0 : 0);
    bind(gl, P, 'uMap', 0, b.mapSlot?.tex ?? this.white); bind(gl, P, 'uSlopes', 1, slopes ?? this.level); bind(gl, P, 'uScars', 2, b.deep ? e.rand : scars ?? this.level); bind(gl, P, 'uHills', 8, hilly ?? this.level);
    for (const T of TILES) for (const [i, j, k] of [[1, 2, 0], [2, 0, 1], [0, 1, 2]]) base.push(wrap(Math.atan(nb[i] / nb[k]) * T / (Math.PI / 2)), wrap(Math.atan(nb[j] / nb[k]) * T / (Math.PI / 2)));
    gl.uniform1f(u.uNearby, Math.max(0, Math.min(1, 1.15 - alt * b.km / 9))); gl.uniform2fv(u.uBase, base); const W = b.mapSlot?.tex ? this.width(b.mapSlot) : 0, x = (Math.atan2(nb[1], nb[0]) / (2 * Math.PI) + 0.5) * W - 0.5, y = (0.5 - Math.asin(Math.max(-1, Math.min(1, nb[2]))) / Math.PI) * W / 2 - 0.5; gl.uniform2i(u.uCell, Math.floor(x), Math.floor(y)); gl.uniform2f(u.uFrac, x - Math.floor(x), y - Math.floor(y)); return nb;
  }
  width(slot) { return slot.wide ?? 2048; }
  blank() { const gl = this.e.gl; this.relief.lend(this.pass, null, false); bind(gl, this.pass, 'uClouds', 5, this.white); bind(gl, this.pass, 'uMap', 0, this.white); bind(gl, this.pass, 'uSlopes', 1, this.level); bind(gl, this.pass, 'uScars', 2, this.level); bind(gl, this.pass, 'uRing', 4, this.white); }
}

/** A world as the destination. */
export class World {
  static async create(e) { const all = await Worlds.create(e), { Star, squint } = await import('./star.js?v=933d9cb5b9'); return Object.assign(new World(), { e, all, star: await Star.create(e), squint }); }
  async open({ system, body, star, at, facing, hole }) {
    const turn = this.turn = (this.turn ?? 0) + 1;      // maps can take a while: a slow one must not take the scene back from whatever was opened after it
    if (hole && !this.hole) { const { Hole } = await import('./hole.js?v=efada7f071'); this.hole = await Hole.create(this.e); }
    await this.all.dress(body); body.dressed = true; if (turn !== this.turn) return;
    if (hole) this.hole.open(hole); this.dark = !!hole; this.budget = hole ? 1.5 : undefined; this.system = system; this.body = body;
    if (star) { this.star.open({ ...star, at, facing, system }); Object.assign(this.all, { star: this.star, squint: this.squint }); }
  }
  draw(cam) {
    // Down by the ground every point of the picture costs several times what it does from space.
    if (!this.dark) { this.near = cam.alt < (this.near ? 0.024 : 0.016); this.budget = this.near ? 2.1 : undefined; }
    this.e.boil(4);
    // A blanet's sun is a black hole: it is drawn first, bending the sky, wherever its planet leaves it in view.
    if (this.dark) { const R = this.body.km, eye = this.body.p.map((v, i) => v + cam.n[i] * (cam.alt + 1) * R), l = Math.hypot(...eye); this.hole.draw({ ...cam, n: eye.map(v => v / l), alt: l / this.system.star.km - 1, veil: [...cam.n.map(v => -v), this.body.lump ? 2 : Math.sqrt(1 - 1 / (1 + cam.alt) ** 2)] }); this.e.gl.enable(this.e.gl.BLEND); }
    let disc = 0;
    // Eyes open wider as the day goes, down inside the air.
    const b = this.body, ease = (a, c, x) => { x = Math.max(0, Math.min(1, (x - a) / (c - a))); return x * x * (3 - 2 * x); }, H = b.veil?.[3] ?? 0, d = Math.hypot(...b.p), s = d ? -(b.p[0] * cam.n[0] + b.p[1] * cam.n[1] + b.p[2] * cam.n[2]) / d : 1, open_ = H && !b.deep ? ease(5.5, 1.5, cam.alt / H) * (0.7 * ease(0.35, 0.04, s) + 5.2 * ease(0.06, -0.13, s) - 2.6 * ease(-0.14, -0.32, s)) : 0;
    this.all.opened = 1 + open_; disc = this.all.draw(cam, this.system, this.body); return { disc, bloom: 0.45, exposure: 1 + open_, marks: this.all.marks };
  }
}
