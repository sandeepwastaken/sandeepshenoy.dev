// The ground, once one is low enough to walk on it: real hills under the painted ones, and whatever grows there.
// The hills are a net thrown over the land, finest at one's feet; the plants are true solids, set out by the land itself.
import { tune } from './tune.js?v=8fc950e9bc';
import { compileAll, bind } from './gpu.js?v=8be80949d0';
import { cross, unit, wrap, rng } from './engine.js?v=c5f6e576e7';
import { LAND, AIR, TILES } from './land.js?v=9943d122e7';
import { garden, grove } from './flora.js?v=2ec82724ac';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** How sure one can be, from its color on a photograph from orbit, that a spot on Earth is forest: greener than red, and dark. */
export const wooded = (r, g, b) => ease(0.98, 1.22, g / Math.max(r, 1e-3)) * ease(0.075, 0.035, r * 0.3 + g * 0.55 + b * 0.15) * ease(1.05, 1.5, g / Math.max(b, 1e-3));
const TOP = 0.0045, SIDE = 160;      // where hills begin to rise, in radii; and how many plants fit on one side of the list
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uN, uT1, uT2; uniform mat3 uFrame; uniform float uAlt;
${LAND}
vec3 afar(vec2 r) { float l = length(r); vec2 d = l > 0.0 ? r / l : vec2(0.0); float s = sin(l * 0.5); return (uT1 * d.x + uT2 * d.y) * sin(l) - uN * (2.0 * s * s); }
float standing(vec3 dn, float step_, out float E, out float wild) { vec3 pb = uFrame * normalize(uN + dn); return terrain(pb, uFrame * uN, uFrame * dn, step_, E, wild); }`;
const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
// How high one stands oneself: the ground below, and what lies close around it, so that no hillside is flown into.
const FOOT_FS = `${HEAD}
out vec4 o; void main() { float E, w, h = standing(vec3(0.0), uAlt * 0.02, E, w), top = h, sum = h; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854, g = standing(afar(uAlt * 1.1 * vec2(cos(a), sin(a))), uAlt * 0.06, E, w); sum += g; top = max(top, g - uAlt * 0.35); } o = vec4(max(mix(h, sum / 9.0, 0.6), top - uAlt * 0.25), 0.0, 0.0, 1.0); }`;
const NET_VS = `${HEAD}
uniform sampler2D uFoot; uniform ivec2 uNet; uniform vec4 uReach; uniform vec3 uRight, uUp, uLook; uniform vec2 uTan; uniform float uNear; out vec3 from;
void main() {
  int i = gl_VertexID % (uNet.x + 1), j = gl_VertexID / (uNet.x + 1); float a = mix(uReach.x, uReach.y, float(i) / float(uNet.x)), v = float(j) / float(uNet.y), r = uReach.z * (exp(v * uReach.w) - 1.0);
  vec3 dn = afar(r * vec2(cos(a), sin(a))), p = normalize(uN + dn); float E, w, h = standing(dn, max(r * uReach.w / float(uNet.y), uAlt * 0.002), E, w) - texelFetch(uFoot, ivec2(0), 0).r;
  from = dn + p * h - uAlt * uN; float z = dot(from, uLook); gl_Position = vec4(dot(from, uRight) / uTan.x, dot(from, uUp) / uTan.y, z - 2.0 * uNear, z);
}`;
const NET_FS = `#version 300 es
precision highp float; in vec3 from; out vec4 o; void main() { o = vec4(length(from), 0.0, 0.0, 1.0); }`;
// Every plant asks the land whether it may stand where it was sown, how high that is, and what color the ground has.
const SOW_FS = `${HEAD}
uniform sampler2D uList, uFoot, uClouds; uniform float uKindOf[10]; uniform mat2 uSlip; uniform vec2 uSlide; uniform vec4 uTaste[10], uCloud; uniform float uRises, uFoggy, uMany; uniform vec3 uSunny, uRight, uUp, uLook; uniform vec2 uTan; uniform sampler2D uWeather; layout(location=0) out vec4 o; layout(location=1) out vec4 c; layout(location=2) out vec4 oThin; layout(location=3) out vec4 oAir;
${AIR}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(uList, at, 0); s.xy = uSlip * s.xy + uSlide; int kind = int(s.w); float fade = fract(s.w) / 0.99; vec4 T = uTaste[kind]; vec3 dn = afar(s.xy), pb = uFrame * normalize(uN + dn), db = uFrame * dn, nb = uFrame * uN; float E, wild, l = length(s.xy), h = terrain(pb, nb, db, max(l * 0.004, uAlt * 0.004), E, wild);
  vec4 m = spline(uMap, within(pb, nb, db, float(textureSize(uMap, 0).x))); vec3 g = pow(max(m.rgb, 0.0), vec3(2.2)); float much = uWater < 0.0 ? smoothstep(1.0, 1.35, g.g / max(g.r, 1e-3)) * 0.6 + smoothstep(0.55, 1.1, g.g / max(g.r, 1e-3)) * smoothstep(0.5, 0.12, g.r) * 0.55 : m.a;
  // Each kind has its own favorite places, so that groves, thickets and clearings follow from the lie of the land.
  vec3 share = shares(pb); int F = share.x > 0.5 ? 0 : share.y > 0.5 ? 1 : 2; vec2 q = place(pb, nb, db, F, 3); float grove = textureLod(uHills, q * 1.7 + T.z, 2.0).a * 0.5 + textureLod(uScars, q * 0.31 + T.z * 1.7, 2.0).a * 0.8 + textureLod(uHills, q * 7.3 + T.z * 0.3, 2.0).a * 0.3;
  float gloom = 0.0; if (uRises > 0.0) { vec2 g2 = polar2(pb); gloom = smoothstep(0.22, 0.72, clamp((textureLod(uClouds, vec2(g2.x * uCloud.z + uCloud.y, uCloud.w > 0.0 ? g2.y : 1.0 - g2.y), 1.5).r - 0.035 - (1.0 - uCloud.x) * 0.365) / 0.965, 0.0, 1.0)) * uRises; }
  float luck_ = s.z, may = smoothstep(T.w - 0.16, T.w + 0.16, grove) * smoothstep(0.04, 0.5, much + T.y) * smoothstep(T.x, T.x + 0.003, E) * 1.0, stem = uKindOf[kind], woods = forest(g, m.a, pb, nb, db, F, 0.0);
  // Trees close ranks where the forest is, each kind thicker here and thinner there. On Earth: needles in the cold north, palms near the equator. Under them little grass finds light.
  if (stem > 0.0) { float zone = 1.0, lat = abs(asin(clamp(pb.z, -1.0, 1.0))); if (uWater < 0.0) zone = stem < 1.5 ? 1.0 - 0.85 * smoothstep(0.86, 1.02, lat) : stem < 2.5 ? smoothstep(0.7, 0.95, lat) : 0.5 * smoothstep(0.4, 0.28, lat); may = max(uWater < 0.0 ? 0.03 * may : may, woods * zone * (0.5 + 0.5 * smoothstep(T.w - 0.25, T.w + 0.1, grove)) * smoothstep(T.x, T.x + 0.003, E)); }
  else if (stem < 0.0) may *= 1.0 - 0.6 * woods;
  if (uMolten > 0.0) { float hot = spline(uSlopes, within(pb, nb, db, float(textureSize(uSlopes, 0).x))).b; may *= 1.0 - smoothstep(0.015, 0.07, hot); }      // near lava everything has burned long ago
  float tilt = 0.0; if (stem > 0.0 && luck_ < may) { float E2, w2, q2 = max(l * 0.035, uAlt * 0.03); vec3 d1 = afar(s.xy + vec2(q2, 0.0)), d2 = afar(s.xy + vec2(0.0, q2)); vec2 g2 = vec2(terrain(uFrame * normalize(uN + d1), nb, uFrame * d1, q2, E2, w2), terrain(uFrame * normalize(uN + d2), nb, uFrame * d2, q2, E2, w2)); g2 = clamp((g2 - terrain(pb, nb, db, q2, E2, w2)) / q2, -0.9, 0.9); tilt = floor((g2.x + 1.0) * 1000.0) * 4096.0 + floor((g2.y + 1.0) * 1000.0) + 1.0; }
  o = vec4(h - texelFetch(uFoot, ivec2(0), 0).r, luck_ < may ? fade * (0.62 + 0.38 * may) : 0.0, gloom, tilt);
  // The air in between and the color of the sunlight are the same for a whole plant, so they are worked out here, once.
  vec3 through = vec3(1.0), air = vec3(0.0), sun = vec3(1.0); if (uAir.w > 0.0) { vec3 from = uT1 * s.x + uT2 * s.y - uN * (0.5 * dot(s.xy, s.xy) + uAlt - o.x); float t = length(from), up = dot(uN, uSunny); vec3 rd = from / t; sun = sunlight(up, 1.0);
    air = airOver(max(-dot(uN, rd), max(uAlt / t, 0.004)), up, dot(rd, uSunny), 1.0 - exp(-uAlt / uAir.w), through); float deep_ = sunk(uAlt); if (deep_ > 0.0) { vec3 T1, L1 = airWithin(uAlt, dot(uN, rd), up, dot(rd, uSunny), t, 6, T1); air = mix(air, L1, deep_); through = mix(through, T1, deep_); } }
  // Cloud and mist before a plant: as thick as they last were before the ground it stands on.
  if (uFoggy > 0.0) { vec3 from = uT1 * s.x + uT2 * s.y - uN * (0.5 * dot(s.xy, s.xy) + uAlt - o.x); float z = dot(from, uLook); vec2 v = vec2(dot(from, uRight), dot(from, uUp)) / (uTan * max(z, 1e-9)); if (z > 0.0 && max(abs(v.x), abs(v.y)) < 1.0) { vec4 w = textureLod(uWeather, v * 0.5 + 0.5, 0.0) * smoothstep(25.0, 150.0, length(from) * uFoggy); through *= 1.0 - w.a; air = air * (1.0 - w.a) + w.rgb; } }
  vec3 dye = verdure(g, woods);
  // Where several sorts of plants meet they mingle: stands of one inside the other, single ones farther still. The seed of a stand came from somewhere near.
  if (uMany > 0.5 && m.a > 0.3) { vec2 q4 = place(pb, nb, db, F, 4) * 1.3 + (vec2(fract(s.z * 313.7), fract(s.z * 771.3)) - 0.5) * 1.1; vec4 u = fract(s.z * 97.1) < 0.7 ? lucks(ivec2(floor(q4)), 77) : fract(s.z * vec4(51.7, 173.9, 419.3, 0.0)); float far_ = min(45.0, 1.6 / (u.x + 0.03)), way = 6.2832 * u.y;
    vec4 w = spline(uMap, within(pb, nb, db, float(textureSize(uMap, 0).x)) + far_ * vec2(cos(way), sin(way))); if (w.a > 0.5) dye = pow(w.rgb, vec3(2.2)); }
  c = vec4(dye, sun.r); oThin = vec4(through, sun.g); oAir = vec4(air, sun.b);
}`;
const PLANT_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aTone; layout(location=3) in vec2 aSoft; layout(location=4) in vec3 aPic; layout(location=5) in vec2 aFoot;
uniform sampler2D uList, uSown, uSoil, uThinned, uHaze, uHeat; uniform vec3 uN, uT1, uT2, uRight, uUp, uLook, uSunny; uniform vec2 uTan; uniform float uAlt, uTall, uNear, uTime, uShade, uVary, uEarthy, uMany; uniform vec3 uFirstLeaf; uniform int uFirst; uniform vec4 uCastX, uCastY, uCastZ, uReachOf; uniform float uThin; uniform mat2 uSlip; uniform vec2 uSlide;
out vec3 tone, nor, from, pic; out vec3 soft; out vec2 spot; flat out float gloom; flat out vec3 thinned, haze, shine;
void main() {
  int k = uFirst + gl_InstanceID; ivec2 at = ivec2(k % ${SIDE}, k / ${SIDE}); vec4 s = texelFetch(uList, at, 0), g = texelFetch(uSown, at, 0), soil = texelFetch(uSoil, at, 0); s.xy = uSlip * s.xy + uSlide; gl_Position = vec4(0.0, 0.0, 2.0, 1.0); from = vec3(0.0); tone = nor = vec3(0.0); soft = vec3(0.0); spot = vec2(0.0); pic = aPic; gloom = g.z; thinned = haze = shine = vec3(0.0); if (g.y <= 0.002) return;
  vec4 th = texelFetch(uThinned, at, 0), hz = texelFetch(uHaze, at, 0); thinned = th.rgb; haze = hz.rgb; shine = vec3(soil.a, th.a, hz.a);
  float a = s.z * 6283.1853, b = fract(s.z * 917.3), c = fract(s.z * 5371.7), size = uTall * g.y * (0.55 + 0.75 * b * b + 0.25 * c); vec3 root = uT1 * s.x + uT2 * s.y - uN * (0.5 * dot(s.xy, s.xy) + uAlt - g.x);
  float C = cos(a), S = sin(a);
  if (uShade > 0.5 && uShade < 1.5) { vec3 flat_ = uSunny - uN * dot(uSunny, uN); float l = length(flat_), rise = max(dot(uSunny, uN), 0.12); vec3 way = l > 1e-3 ? -flat_ / l : uT1, side = cross(uN, way); float run = min(l / rise, 3.5); from = root + size * (way * (aPos.x * 0.5 + 0.5) * (run + 0.7) - way * 0.35 + side * aPos.y * aSoft.x + uN * 0.015); spot = aPos.xy; soft = vec3(smoothstep(0.75, 1.0, length(s.xy - uReachOf.xy) / uReachOf.z)); }
  else {
    vec3 p = aPos, n = aNor; float gust = textureLod(uHeat, s.xy / uTall * 0.004 + vec2(uTime * 0.017, uTime * 0.006), 4.0).r - 0.46, own = textureLod(uHeat, vec2(s.z * 7.0, uTime * 0.05 + b), 3.0).r - 0.46; vec2 lean = vec2(b - 0.5, c - 0.5) * 0.16 * p.y;
    p.xz *= 0.86 + 0.3 * c; vec2 off = vec2(0.0); if (uThin != 0.0) { float w = clamp(length(s.xy) / abs(uThin), 1.0, uThin < 0.0 ? 24.0 : 5.0); off = aFoot * w; p.xz = off + (p.xz - aFoot) * min(w, uThin < 0.0 ? 1.9 : 1.5); off = vec2(C * off.x + S * off.y, C * off.y - S * off.x); } p.xz = vec2(C * p.x + S * p.z, C * p.z - S * p.x); n.xz = vec2(C * n.x + S * n.z, C * n.z - S * n.x); p.xz += lean + aSoft.x * vec2(gust * 0.9 + own * 0.35, gust * 0.4 - own * 0.3) * (0.4 + p.y);
    from = root + size * (uT1 * p.x + uN * p.y + uT2 * p.z) - uN * size * 0.03; if (uThin < 0.0 && g.w > 0.0) { float q = g.w - 1.0, hi = floor(q / 4096.0); from += uN * size * dot(off, vec2(hi, q - hi * 4096.0) / 1000.0 - 1.0); } nor = uT1 * n.x + uN * n.y + uT2 * n.z;
    vec3 base_ = aTone; if (uMany > 0.5 && uEarthy < 0.5 && aSoft.y > 0.05) { const vec3 W = vec3(0.3, 0.55, 0.15); vec3 a_ = soil.rgb / max(dot(soil.rgb, W), 1e-3); float l_ = dot(aTone, W) * sqrt(clamp(dot(soil.rgb, W) / max(dot(uFirstLeaf, W), 1e-3), 0.4, 2.5)); base_ = l_ * a_; }
    vec3 own_ = base_ * mix(vec3(1.0), vec3(0.72 + 0.62 * b, 0.8 + 0.42 * c, 0.75 + 0.5 * fract(s.z * 311.0)), uVary); tone = uEarthy > 0.9 ? soil.rgb * aTone * (0.75 + 0.6 * b) : mix(own_, soil.rgb * 1.25 + own_ * 0.45, uEarthy); spot = vec2(aPos.x + aPos.y * 0.7, aPos.z - aPos.y * 0.6) + s.z * 9.0; if (uEarthy > 0.9) { spot = aPos.xz + s.z * 9.0; pic.x = aPos.y; } soft = vec3(aSoft.y, clamp(0.35 + 0.65 * aPos.y, 0.0, 1.0), aSoft.x); }
  if (uShade > 1.5) { vec4 v = vec4(from, 1.0); gl_Position = vec4(vec3(dot(uCastX, v), dot(uCastY, v), dot(uCastZ, v)) * 2.0 - 1.0, 1.0); return; }
  float z = dot(from, uLook); gl_Position = vec4(dot(from, uRight) / uTan.x, dot(from, uUp) / uTan.y, z - 2.0 * uNear, z);
}`;
const LEAVES = `precision highp sampler2DArray; uniform sampler2DArray uLeaves; uniform float uSheets;
// Leaves are cut out of their photographs; far off, where the picture blurs, a little more is kept so that crowns do not thin out.
vec4 cut(vec3 pic, out float kept) { vec4 x = texture(uLeaves, vec3(pic.xy, floor(pic.z + 0.5))); vec2 d = fwidth(pic.xy) * 1024.0; kept = pic.z < -0.5 || pic.z > 4.5 || uSheets < 0.5 ? 1.0 : x.a * (1.0 + 0.3 * max(0.0, log2(max(d.x, d.y)))); return x; }`;
const CAST_FS = `#version 300 es
precision highp float; in vec3 pic; ${LEAVES}
void main() { float kept; cut(pic, kept); if (kept < 0.45) discard; }`;
const PLANT_FS = `#version 300 es
precision highp float;
in vec3 tone, nor, from, soft, pic; in vec2 spot; flat in float gloom; flat in vec3 thinned, haze, shine; uniform sampler2D uGround; uniform vec3 uN, uSunny; uniform float uAlt, uShade, uShow, uLit, uSize_, uNight, uEarthy; uniform sampler2D uHeat; out vec4 o; precision highp sampler2DShadow; uniform sampler2DShadow uCast; uniform float uCasts; uniform vec4 uCastX, uCastY, uCastZ;
${LEAVES}
uniform sampler2DArray uPhotoC, uPhotoN;
const vec3 LEAF[7] = vec3[](vec3(0.078, 0.136, 0.033), vec3(0.255, 0.2, 0.123), vec3(0.126, 0.204, 0.049), vec3(0.206, 0.297, 0.059), vec3(0.174, 0.302, 0.058), vec3(0.376, 0.361, 0.253), vec3(0.263, 0.203, 0.09));
uniform vec4 uAir;
void main() {
  float t = length(from), g = texelFetch(uGround, ivec2(gl_FragCoord.xy), 0).r; if (g > 0.0 && t > g * (uShade > 0.5 ? 1.08 : 1.004) + uSize_ * (uShade > 0.5 ? 0.6 : 0.04)) discard;
  vec3 rd = from / t; float up = dot(uN, uSunny);
  if (uShade > 0.5) { float d = length(spot); float a = smoothstep(1.0, 0.25, d) * 0.5 * smoothstep(0.02, 0.15, up) * (1.0 - 0.8 * gloom); o = vec4(0.0, 0.0, 0.0, a * uShow * soft.x); return; }
  float kept; vec4 skin = cut(pic, kept); if (kept < 0.45) discard;
  vec3 n = normalize(nor), own_tone = tone; if (dot(n, rd) > 0.0 && soft.x < 0.2) n = -n;
  if (pic.z > -0.5 && uSheets > 0.5) { int L = int(pic.z + 0.5); vec3 k = skin.rgb / LEAF[L]; own_tone *= clamp(mix(vec3(dot(k, vec3(0.333))), k, 0.6), 0.15, 2.6); if (L > 4) { own_tone *= 0.45 + 0.95 * skin.a; float a = skin.a; vec3 px = dFdx(from) / uSize_, py = dFdy(from) / uSize_, r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1); vec3 g = sign(det) * (dFdx(a) * r1 + dFdy(a) * r2); n = normalize(max(abs(det), 1e-12) * n - g * 0.026); } }
  // Broken stone: the big faces carry smaller breaks, pits and stains of their own.
  if (uEarthy > 0.9 && uSheets > 0.5) { vec3 a = abs(n), s1 = normalize(cross(n, uN + vec3(0.013, 0.021, 0.0))), s2 = cross(n, s1); vec3 P = vec3(spot.x, pic.x, spot.y), f = abs(cross(dFdx(P), dFdy(P))); vec2 q = (f.y > f.x && f.y > f.z ? P.xz : f.x > f.z ? P.zy : P.xy) * 0.7; vec3 c = texture(uPhotoC, vec3(q, 2.0)).rgb * 0.6 + texture(uPhotoC, vec3(q * 3.7 + 0.3, 2.0)).rgb * 0.4, m = texture(uPhotoN, vec3(q, 2.0)).rgb; own_tone *= mix(vec3(1.0), clamp(c / vec3(0.121, 0.061, 0.032), 0.2, 2.6), vec3(0.75, 0.68, 0.62)) * (0.55 + 0.9 * m.b); vec2 v = m.rg * 2.0 - 1.0; n = normalize(n + (s1 * v.x + s2 * v.y) * 1.1); }
  else if (uEarthy > 0.9) { vec2 q = spot * 0.11; float w = 0.0, k = 1.0; vec2 g = vec2(0.0); for (int i = 0; i < 3; i++) { vec2 at = q * k * 1.7 + float(i) * 0.31; float h0 = texture(uHeat, at).r, st = 0.012; g += vec2(texture(uHeat, at + vec2(st, 0.0)).r - h0, texture(uHeat, at + vec2(0.0, st)).r - h0); w += (h0 - 0.46) / k; k *= 2.6; }
    vec3 s1 = normalize(cross(n, uN + vec3(0.013, 0.021, 0.0))), s2 = cross(n, s1); n = normalize(n - (s1 * g.x + s2 * g.y) * 1.7); own_tone *= clamp(1.0 + w * 1.3, 0.55, 1.5); } float l = dot(n, uSunny), leaf = soft.x, lam = max(l, 0.0) * (1.0 - 0.3 * leaf) + leaf * (0.18 + 0.42 * max(-l, 0.0) + 0.5 * pow(max(dot(rd, uSunny), 0.0), 6.0) * 0.5), hide = 0.45 + 0.55 * soft.y;
  vec3 sun = shine; sun *= smoothstep(-0.02, 0.06, up); vec3 sky = uAir.rgb * 0.8 * max(up, 0.0) + uAir.rgb * 0.04 * smoothstep(-0.2, 0.0, up); sky = mix(sky, vec3(0.93, 0.98, 1.05) * (dot(sky, vec3(0.3, 0.5, 0.2)) + 0.16 * max(up, 0.0)) * 1.15, gloom); sun *= 1.0 - 0.95 * gloom;
  vec3 spare = sun * max(up, 0.0) * vec3(0.085, 0.08, 0.042) + vec3(dot(sky, vec3(0.3, 0.5, 0.2))) * vec3(0.5, 0.52, 0.4);      // light that sifts through and is passed on from leaf to leaf: warmer than the sky
  if (uCasts > 0.0) { vec4 v = vec4(from, 1.0); vec3 k = vec3(dot(uCastX, v), dot(uCastY, v), dot(uCastZ, v)); vec2 a = abs(k.xy - 0.5); if (max(a.x, a.y) < 0.5) { float d = 1.0 / float(textureSize(uCast, 0).x), r = 0.0; k.z -= 0.0012; for (int i = 0; i < 4; i++) r += texture(uCast, vec3(k.xy + vec2(float(i & 1), float(i >> 1)) * d * 1.6 - d * 0.8, k.z)); r = mix(r * 0.25, 1.0, smoothstep(0.38, 0.5, max(a.x, a.y))); sun *= mix(0.1 * leaf, 1.0, r); sky *= 0.6 + 0.4 * r; } }
  sky = sky * 1.35 + spare + sun * max(up, 0.0) * vec3(0.03, 0.035, 0.02) * (1.0 - 0.5 * max(dot(n, uN), 0.0));
  vec3 lit = own_tone * (lam * sun * hide * 1.05 + sky * (0.55 + 0.45 * dot(n, uN)) * hide + 0.0012) + vec3(dot(tone, vec3(0.3, 0.55, 0.15))) * vec3(0.62, 0.82, 1.25) * uNight; if (leaf < 0.0) lit += tone * -leaf * (0.05 + smoothstep(0.1, -0.1, up)) * 1.4;
  vec3 T = thinned, air = haze;
  air = mix(air, vec3(dot(air, vec3(0.3, 0.5, 0.2))) * vec3(0.9, 0.97, 1.06) * 0.85, gloom * 0.9);
  o = vec4(clamp((lit * T + air) * uLit, 0.0, 60.0), 1.0) * uShow;
}`;
const COPY_FS = `#version 300 es
precision highp float; uniform sampler2D uSrc; out vec4 o; void main() { o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0); }`;

export class Relief {
  constructor(e, worlds) {
    this.e = e; this.worlds = worlds; const gl = e.gl; this.none3 = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.none3); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1); this.dark = this.depth(1);
  }
  depth(size) { const gl = this.e.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); return t; }
  /** Photographs of real ground, leaves and bark, fetched only once somebody comes down to look. */
  photos() {
    return this.fetching ??= (async () => {
      const gl = this.e.gl, S = (window.Pace?.level ?? 0) > 0 ? 512 : 1024, buf = await (await fetch('assets/ground.bin?v=2')).arrayBuffer(), n = new DataView(buf).getUint32(0, true), { pics } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), many = Math.log2(S) + 1, sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      const sheet = (f, layers, fine = S > 512 ? 8 : 4) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, many, f, S, S, layers); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (sharp) gl.texParameteri(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, fine); return t; };
      const C = sheet(gl.SRGB8_ALPHA8, 9), N = sheet(gl.RGBA8, 9), L = sheet(gl.SRGB8_ALPHA8, 7, 2); let at = 4 + n;
      for (let i = 0; i < pics.length; i++) { const p = await createImageBitmap(new Blob([new Uint8Array(buf, at, pics[i])], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: S, resizeHeight: S, resizeQuality: 'high' }); at += pics[i]; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, i < 9 ? C : i < 18 ? N : L); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i < 18 ? i % 9 : i - 18, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); p.close(); await new Promise(r => requestAnimationFrame(r)); }
      for (const t of [C, N, L]) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); await new Promise(r => requestAnimationFrame(r)); } this.sheets = { C, N, L };
    })().catch(err => console.warn('ground photographs', err));
  }
  bind3(P, name, unit, tex) { const gl = this.e.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.uniform1i(P.u[name], unit); }
  /** Give the ground's own program the photographs, and the shadows of what grows on it. */
  lend(P, b, low) {
    const gl = this.e.gl, u = P.u, s = low && this.sheets; if (low) this.photos(); this.bind3(P, 'uPhotoC', 12, s ? s.C : this.none3); this.bind3(P, 'uPhotoN', 13, s ? s.N : this.none3); const over = low && this.painted; bind(gl, P, 'uOver', 15, over ? this.tex : this.e.black); gl.uniform1f(u.uHides, over ? 1 : 0); if (!b) { gl.uniform4f(u.uPhoto, 1, 1, 1, 0); bind(gl, P, 'uCast', 14, this.dark); gl.uniform1f(u.uCasts, 0); return; }
    // The two finest sizes of ground repeat every so many meters on this world; a whole number of photographs goes into each.
    const m = k => b.km * 1000 * Math.PI / 2 / TILES[k]; gl.uniform4f(u.uPhoto, Math.max(1, Math.round(m(5) / 2.3)), Math.max(1, Math.round(m(4) / 19)), b.km * 1000, s ? this.k : 0); gl.uniform1f(u.uLush, b.map === 'earth' || b.crust?.leaf ? 1 : 0); this.shadows(P, low);
  }
  shadows(P, low) { const gl = this.e.gl, u = P.u, c = low && this.casting; bind(gl, P, 'uCast', 14, c ? this.castTex : this.dark); gl.uniform1f(u.uCasts, c ? 1 : 0); if (c) { gl.uniform4fv(u.uCastX, c.X); gl.uniform4fv(u.uCastY, c.Y); gl.uniform4fv(u.uCastZ, c.Z); } }
  /** Where on a world things grow, looked up on a small copy of its map: [place, how much], the thickest first. Earth's woods are the dark green on photographs from orbit. */
  woods(b) {
    if (b.woods) return b.woods; const t = b.mapSlot?.tex, gl = this.e.gl; if (!t) return []; const W = 256, H = 128, fb = gl.createFramebuffer(), px = new Uint8Array(W * H * 4), full = this.worlds.width(b.mapSlot), lod = Math.round(Math.log2(full / W)); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, lod); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; if (ok) gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); this.e.toHdr(); if (!ok) return [];
    const out = [], lin = v => (v / 255) ** 2.2; for (let y = 6; y < H - 6; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, [r, g, q] = [0, 1, 2].map(k => lin(px[i + k])), much = b.map === 'earth' ? wooded(r, g, q) * (1 - px[i + 3] / 255) ** 2 : px[i + 3] / 255; if (much < 0.4) continue; const lon = ((x + 0.5) / W - 0.5) * 2 * Math.PI, lat = (0.5 - (y + 0.5) / H) * Math.PI, c = Math.cos(lat); out.push([[c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)], much]); }
    return b.woods = out.sort((a, c) => c[1] - a[1]);
  }
  load() { return this.loading ??= compileAll(this.e.gl, { foot: [FULL, FOOT_FS], net: [NET_VS, NET_FS], sow: [FULL, SOW_FS], plant: [PLANT_VS, PLANT_FS], cast: [PLANT_VS, CAST_FS], copy: [FULL, COPY_FS] }).then(p => { Object.assign(this, p); this.setUp(); this.ready = true; }).catch(err => console.warn('ground', err)); }
  setUp() {
    const e = this.e, gl = e.gl, few = (window.Pace?.level ?? 0) > 0, A = this.A = few ? 144 : 240, B = this.B = few ? 220 : 420, idx = new Uint32Array(A * B * 6); let n = 0; for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.set([a, a + 1, b, b, a + 1, b + 1], n); n += 6; }
    this.netVao = gl.createVertexArray(); gl.bindVertexArray(this.netVao); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); this.netN = n; gl.bindVertexArray(e.none);
    const plate = (w, h, f) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; }, desk = (...ts) => { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return fb; };
    this.plate = plate; this.desk = desk; this.under = plate(1, 1, gl.R32F); this.underFb = desk(this.under); this.list = plate(SIDE, SIDE, gl.RGBA32F); this.sown = plate(SIDE, SIDE, gl.RGBA32F); this.soil = plate(SIDE, SIDE, gl.RGBA16F); this.thin = plate(SIDE, SIDE, gl.RGBA16F); this.haze = plate(SIDE, SIDE, gl.RGBA16F); this.sowFb = desk(this.sown, this.soil, this.thin, this.haze); this.rows = new Float32Array(SIDE * SIDE * 4);
    this.shadeVao = gl.createVertexArray(); gl.bindVertexArray(this.shadeVao); const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(e.none); e.toHdr();
  }
  room() {
    const e = this.e, gl = e.gl; if (this.w === e.W && this.h === e.H && this.edges === tune.edges) return; this.edges = tune.edges; this.w = e.W; this.h = e.H; if (this.far) { gl.deleteTexture(this.far.tex); gl.deleteFramebuffer(this.far.fb); gl.deleteRenderbuffer(this.far.d); }
    const tex = this.plate(e.W, e.H, gl.R32F), fb = this.desk(tex), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, e.W, e.H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); this.far = { tex, fb, d };
    for (const x of this.bufs ?? []) gl.deleteRenderbuffer(x); if (this.tex) gl.deleteTexture(this.tex); const n = Math.min(tune.edges, gl.getParameter(gl.MAX_SAMPLES)), rb = f => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, e.W, e.H); return b; }, c = rb(gl.RGBA16F), z = rb(gl.DEPTH_COMPONENT24); this.bufs = [c, z];
    this.fb ??= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); this.tex = this.plate(e.W, e.H, gl.RGBA16F); if (this.out) gl.deleteFramebuffer(this.out); this.out = this.desk(this.tex);
  }
  /** What every program here must know of the place. */
  where(P, b, cam, k) { const gl = this.e.gl, u = P.u; gl.useProgram(P.p); gl.uniform3fv(u.uN, cam.n); gl.uniform1f(u.uAlt, cam.alt); gl.uniform3fv(u.uT1, this.t1); gl.uniform3fv(u.uT2, this.t2); this.worlds.lay(P, b, cam.n, cam.alt); gl.uniform1f(u.uRelief, k); return u; }
  /** Draw how far the ground is, for every point of the picture. Returns how much of its height the ground shows: 0 from afar. */
  ground(b, cam, sys) {
    if (cam.alt > 0.012 || b.lump || b.deep || b.craft || !(b.kind === 'rock' || b.kind === 'ice' || b.map === 'earth') || !b.mapSlot?.tex || this.e.plain) return 0; if (!this.ready) { this.load(); return 0; }
    const k = 1 - ease(TOP * 0.35, TOP, cam.alt); if (k <= 0 || !this.worlds.maps.get('scars')?.tex) return 0; const e = this.e, gl = e.gl; this.room();
    const f = add(cam.look, cam.n, -dot(cam.look, cam.n)), flat = Math.hypot(...f); this.t1 = flat > 0.02 ? f.map(v => v / flat) : unit(cross(cam.up, cam.n).map(v => -v)); if (flat <= 0.02) this.t1 = unit(add(cam.up, cam.n, -dot(cam.up, cam.n))); this.t2 = cross(cam.n, this.t1); this.k = k; this.t0 = [0, 3, 6].map(i => dot(b.frame.slice(i, i + 3), cam.n));
    gl.disable(gl.BLEND); gl.bindVertexArray(e.none); gl.bindFramebuffer(gl.FRAMEBUFFER, this.underFb); gl.viewport(0, 0, 1, 1); this.where(this.foot, b, cam, k); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const down = -dot(cam.look, cam.n) > 1e-3 && Math.abs(dot(cam.right, cam.n) / dot(cam.look, cam.n)) < e.tan[0] * 1.1 && Math.abs(dot(cam.up, cam.n) / dot(cam.look, cam.n)) < e.tan[1] * 1.1; let side = 0; for (let i = 0; i <= 16 && !down; i++) for (const [x, y] of [[-1, i / 8 - 1], [1, i / 8 - 1], [i / 8 - 1, -1], [i / 8 - 1, 1]]) { const d = add(add(cam.look, cam.right, x * e.tan[0]), cam.up, y * e.tan[1]); if (dot(d, cam.n) < 0.02) side = Math.max(side, Math.abs(Math.atan2(dot(d, this.t2), dot(d, this.t1)))); }
    const half = down ? Math.PI : Math.min(Math.PI, side + 0.12), far = Math.sqrt(2 * cam.alt) + 0.03 * k, start = cam.alt * 0.2;
    this.half = half; this.near = cam.alt * 0.12; gl.bindFramebuffer(gl.FRAMEBUFFER, this.far.fb); gl.viewport(0, 0, e.W, e.H); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = this.where(this.net, b, cam, k); bind(gl, this.net, 'uFoot', 12, this.under); gl.uniform2i(u.uNet, this.A, this.B); gl.uniform4f(u.uReach, -half, half, start, Math.log(far / start + 1)); this.eye(u, cam); gl.bindVertexArray(this.netVao); gl.drawElements(gl.TRIANGLES, this.netN, gl.UNSIGNED_INT, 0);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(e.none); e.toHdr(); return k;
  }
  eye(u, cam) { const gl = this.e.gl; gl.uniform3fv(u.uRight, cam.right); gl.uniform3fv(u.uUp, cam.up); gl.uniform3fv(u.uLook, cam.look); gl.uniform2f(u.uTan, ...this.e.tan); gl.uniform1f(u.uNear, this.near); }
  /** Sow everything that grows in view, and draw it as the sun sees it, for its shadows. */
  sow_(b, cam, { sun, cloud, rises }) {
    const was = this.jobs && this.kept; this.jobs = null; this.kept = null;
    const e = this.e, gl = e.gl, G = b.plants === undefined ? b.plants = garden(b) : b.plants; if (!G || !this.ready) return; const alt = cam.alt, f = e.focal; const tallest = Math.max(...G.kinds.map(k => k.tall)) / b.km / 1000; if (tallest / alt * f < 1.5) { this.casting = null; return; }
    this.learn(b);
    const nb = [0, 3, 6].map(i => dot(b.frame.slice(i, i + 3), cam.n)), F = Math.abs(nb[0]) > Math.abs(nb[1]) && Math.abs(nb[0]) > Math.abs(nb[2]) ? 0 : Math.abs(nb[1]) > Math.abs(nb[2]) ? 1 : 2, [i, j, k] = [[1, 2, 0], [2, 0, 1], [0, 1, 2]][F], T = TILES[3], h = Math.PI / 2 / T, a0 = nb[i] / nb[k], b0 = nb[j] / nb[k], s = Math.sign(nb[k]), L = Math.hypot(a0, b0, 1);
    // One step along either side of the lattice, as it lies on the ground before us.
    const world = q => [0, 1, 2].map(m => b.frame[m] * q[0] + b.frame[m + 3] * q[1] + b.frame[m + 6] * q[2]), stepOf = (axis, a) => { const w = [0, 0, 0]; w[axis] = s * h * (1 + a * a) / L; const d = dot(w, nb), v = world(add(w, nb, -d)); return [dot(v, this.t1), dot(v, this.t2)]; }, U = stepOf(i, a0), V = stepOf(j, b0), u0 = wrap(Math.atan(a0) / h), v0 = wrap(Math.atan(b0) / h);
    const len = (Math.hypot(...U) + Math.hypot(...V)) / 2, rows = this.rows, jobs = []; let n = 0; const cap = SIDE * SIDE, slow = tune.crowd, near_ = tune.leaf, mid_ = Math.sqrt(near_), { DQ, DR, tags, dist } = this.empty, cosHalf = this.half > 3 ? -2 : Math.cos(Math.min(3.1, this.half + 0.04)), back = tallest * 1.2;
    // While nothing has moved, what was sown stands as it stood.
    const slid = was && was.b === b && this.slide(was, { u0, v0, U, V, alt, half: this.half, F, level: tune.level, f }); const mark = [u0, v0, alt, this.half, ...this.t1, f, tune.level, F, this.empty.turn, ...sun].join(); const same = was && was.mark === mark && was.b === b; if (!same) this.casting = null; const kept = same || slid; if (!slid) this.moved = [1, 0, 0, 1, 0, 0];
    const plain = k => k.low === 2 ? 16 : 2, seen_ = G.kinds.filter(k => k.tall / b.km / 1000 / alt * f >= plain(k)), more = G.kinds.reduce((s, k) => s + k.share, 0) / Math.max(0.05, seen_.reduce((s, k) => s + k.share, 0));      // what is too small to see from up here leaves its room to the rest
    let wide_ = 0; if (kept) { jobs.push(...was.jobs); n = was.n; } else G.kinds.forEach((kind, id) => {
      const S = kind.tall / b.km / 1000, m = Math.round(Math.log2(len * b.km * 1000 / kind.apart)), cell = 2 ** -m, size = len * cell, share = kind.share * cap * slow * more, all = [[], [], [], [], []], tag = [[], [], [], [], []], groves = kind.stem > 0 && kind.tall > 1, many = 128 * 2 ** m;
      if (S / alt * f < plain(kind)) return; const K = Math.min(kind.span ?? 32, Math.max(18, alt * 1.3 / size)) * Math.sqrt(slow); if (kind.stem > 0 && kind.tall > 3) wide_ = Math.max(wide_, 5 * K * size * b.km * 1000); const I0 = Math.round(u0 / cell), J0 = Math.round(v0 / cell); let left = share;
      for (let ring = 0; ring < (groves ? 6 : 9) && left > 0; ring++) {
        const step = 2 ** ring, outer = K * size * step, inner = ring ? outer / 2 : 0; const least = kind.least ?? 1.6; if (S / Math.hypot(alt, inner) * f < least) break; if (outer < alt * 0.25) continue; const A0 = Math.round(I0 / step) * step, B0 = Math.round(J0 / step) * step, N = Math.ceil(K) + 1;
        for (let y = -N; y <= N; y++) for (let x = -N; x <= N; x++) {
          const I = A0 + x * step, J = B0 + y * step; { const lone0 = I | J, stray0 = lone0 ? Math.min(256, lone0 & -lone0) : 256, slack = size * stray0 * 0.75, a_ = I * cell - u0, b_ = J * cell - v0, X0 = U[0] * a_ + V[0] * b_, r0 = Math.hypot(X0, U[1] * a_ + V[1] * b_); if (r0 - slack >= outer || r0 + slack < inner || r0 - slack > back && r0 - slack > alt * 0.15 && X0 + slack < (r0 - slack) * Math.max(0, cosHalf) + Math.min(0, cosHalf) * (r0 + slack)) continue; }
          const wi = ((I % many) + many) % many, wj = ((J % many) + many) % many; let q = Math.imul(wi + 1, 374761393) ^ Math.imul(wj + 1, 668265263) ^ Math.imul(id * 31 + F + 1, 1442695041); q = Math.imul(q ^ (q >>> 13), 1274126177); q ^= q >>> 16; const r1 = (q & 1023) / 1024, r2 = ((q >>> 10) & 1023) / 1024;
          // One that stays when others thin out was sown in a wider circle, so that distance never shows the rows.
          const both = wi | wj, lone = both ? Math.min(8, 31 - Math.clz32(both & -both)) : 8, stray = 2 ** lone * 0.98, du = (I + (r1 - 0.5) * stray) * cell - u0, dv = (J + (r2 - 0.5) * stray) * cell - v0, X = U[0] * du + V[0] * dv, Y = U[1] * du + V[1] * dv, r = Math.hypot(X, Y); if (r >= outer || r < inner) continue; if (r > back && X < r * cosHalf && r > alt * 0.15) continue; const h_ = q & 65535; if (DQ[h_] === (q | 0) && r > DR[h_]) { if (--left <= 0) break; continue; }      // nothing grows on that spot
          const px = S / Math.hypot(alt, r) * f; if (px < least || S > alt * 0.55 && r < S * (0.16 + 0.24 * ease(0.12, 0.35, alt / S)) + alt * 0.4 && !kind.low) continue; const stays = lone > ring, fade = (stays ? 1 : 1 - ease(outer * 0.72, outer, r)) * ease(least, least * 2.2, px); if (fade < 0.02) continue; const lod = groves && ring ? 4 : kind.closest && near_ < 2 && px > kind.fine * 3.4 * near_ ? 3 : px > kind.fine * (kind.fine < 100 ? 1.4 : 1) * near_ ? 0 : px > kind.fine * 0.3 * mid_ ? 1 : 2; tag[lod].push(q | 0, r);
          all[lod].push(X, Y, ((q >>> 3) & 0xfffff) / 1048576, id + Math.min(0.989, fade * 0.99)); if (--left <= 0) break;
        }
      }
      all.forEach((l, lod) => { const take = Math.min(l.length / 4, cap - n); if (take <= 0) return; rows.set(take * 4 === l.length ? l : l.slice(0, take * 4), n * 4); for (let i = 0; i < take; i++) { tags[n + i] = tag[lod][i * 2]; dist[n + i] = tag[lod][i * 2 + 1]; } jobs.push({ kind, lod, first: n, n: take, S, thin: lod === 4 ? -K * size : kind.low === 2 ? K * size * 0.8 : 0 }); n += take; });
    }); this.count = n; if (!n) return; this.kept = slid ? was : { mark, b, jobs, n, at: same ? was.at : { u0, v0, alt, t1: [...this.t1], t2: [...this.t2], half: this.half, F, level: tune.level, f, frame: e.frame } }; this.sownAt = e.frame; const still = same && e.frame % 12 !== 0;
    gl.disable(gl.BLEND); gl.bindVertexArray(e.none); const high = Math.ceil(n / SIDE); let u; if (!kept) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.list); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, high, gl.RGBA, gl.FLOAT, rows.subarray(0, SIDE * high * 4)); }
    if (!still) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.sowFb); gl.viewport(0, 0, SIDE, high); u = this.where(this.sow, b, cam, this.k); this.slip(u); bind(gl, this.sow, 'uList', 13, this.list); bind(gl, this.sow, 'uFoot', 12, this.under); bind(gl, this.sow, 'uClouds', 11, this.worlds.maps.get('clouds')?.tex ?? e.black); gl.uniform4fv(u.uCloud, cloud ?? [0, 0, 1, 1]); gl.uniform1f(u.uRises, cloud ? rises : 0); { const fog = rises > 0 && this.worlds.storm.past?.b === b ? this.worlds.storm.holds?.[0]?.tex : null; bind(gl, this.sow, 'uWeather', 4, fog ?? e.black); gl.uniform1f(u.uFoggy, fog ? b.km * 1000 : 0); gl.uniform3fv(u.uRight, cam.right); gl.uniform3fv(u.uUp, cam.up); gl.uniform3fv(u.uLook, cam.look); gl.uniform2f(u.uTan, ...e.tan); } gl.uniform4fv(u.uAir, b.veil); gl.uniform3fv(u.uSunny, sun); gl.uniform1f(u.uMany, b.crust?.kin ? 1 : 0); this.b = b; const taste = new Float32Array(40); G.kinds.forEach((k, i) => taste.set(k.taste, i * 4)); gl.uniform4fv(u.uTaste, taste); const sorts = new Float32Array(10); G.kinds.forEach((k, i) => sorts[i] = k.stem ?? 0); gl.uniform1fv(u.uKindOf, sorts); gl.drawArrays(gl.TRIANGLES, 0, 3); this.still = same ? (this.still ?? 0) + 1 : 0; if (same) this.ask(b, n, high); }
    // The nearest first, and the large before the small: what they hide need not be painted.
    if (!kept) { const rank = j => (j.lod === 3 ? -1 : j.lod === 4 ? 2 : j.lod) * 2 + (j.kind.stem > 0 ? 0 : 1); jobs.sort((a, b) => rank(a) - rank(b)); }
    if (wide_) this.stands = wide_;      // how far trees stand close together, in meters: past that, the roof of the forest is drawn on the land
    this.jobs = jobs; const up = dot(sun, cam.n); if (up < 0.03) { this.casting = null; return; } if (this.casting && this.castSize === tune.cast && e.frame % tune.rest) return;
    // The sun's own view of the plants near the eye.
    const size = tune.cast; if (this.castSize !== size) { if (this.castTex) { gl.deleteTexture(this.castTex); gl.deleteFramebuffer(this.castFb); } this.castTex = this.depth(size); this.castFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.castFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.castTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); this.castSize = size; }
    const E = Math.max(alt * 2.6, tallest * 1.1, 5e-3 / b.km), mid = add(cam.n.map(v => -v * alt), this.t1, this.half > 3 ? 0 : E * 0.72), X = unit(cross(sun, Math.abs(up) > 0.98 ? this.t1 : cam.n)), Y = cross(sun, X), deep = E * 1.7 + tallest * 3; const row = (v, r) => { const k = v.map(q => q / (2 * r)); return [...k, 0.5 - dot(k, mid)]; };
    this.casting = { X: row(X, E), Y: row(Y, E), Z: row(sun.map(v => -v), deep), E, at: this.half > 3 ? 0 : E * 0.72 };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.castFb); gl.viewport(0, 0, this.castSize, this.castSize); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); this.stand(this.cast, b, cam, sun); u = this.cast.u; gl.uniform1f(u.uShade, 2); gl.uniform4fv(u.uCastX, this.casting.X); gl.uniform4fv(u.uCastY, this.casting.Y); gl.uniform4fv(u.uCastZ, this.casting.Z);
    for (const j of jobs) if (j.S / alt * f > 3 && !(j.thin && j.lod === 2) && !(j.kind.low && j.lod > 0 && j.lod < 3)) this.plants(this.cast, j, j.lod === 4 ? 5 : Math.min(2, j.lod === 3 ? 0 : j.lod + 1)); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.DEPTH_TEST);
  }
  /** For a few frames after sowing, all of it only slides along as one moves, instead of being sown anew. False if one has gone too far for that. */
  slide(was, now) {
    const at = was.at; if (!at || this.e.frame - at.frame > 3 || at.F !== now.F || at.level !== now.level || at.f !== now.f || Math.abs(now.alt / at.alt - 1) > 0.04 || now.half > at.half + 0.03) return false;
    const near = v => v - Math.round(v / 128) * 128, du = near(at.u0 - now.u0), dv = near(at.v0 - now.v0), dx = now.U[0] * du + now.V[0] * dv, dy = now.U[1] * du + now.V[1] * dv, a = dot(at.t1, this.t1), b = dot(at.t2, this.t1), c = dot(at.t1, this.t2), d = dot(at.t2, this.t2); if (a < 0.9992 || Math.hypot(dx, dy) > now.alt * 0.3) return false;
    this.moved = [a, c, b, d, dx, dy]; return true;
  }
  slip(u) { const gl = this.e.gl, m = this.moved ?? [1, 0, 0, 1, 0, 0]; gl.uniformMatrix2fv(u.uSlip, false, m.slice(0, 4)); gl.uniform2f(u.uSlide, m[4], m[5]); }
  /** Which spots turned out bare is asked of the graphics chip, without waiting for it: the answer comes some frames later. */
  ask(b, n, high) {
    const gl = this.e.gl, m = this.empty; if (m.sync || this.still < 20 || m.last === m.turn && m.spot === this.kept?.mark) return; m.last = m.turn; m.spot = this.kept?.mark; m.asked = this.e.frame; m.n = n; m.high = high; m.q = m.tags.slice(0, n); m.r = m.dist.slice(0, n);
    // Written once and read once: the browser keeps a copy of such a buffer at hand, and reading it waits for nothing.
    if (m.buf) gl.deleteBuffer(m.buf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, m.buf = gl.createBuffer()); gl.bufferData(gl.PIXEL_PACK_BUFFER, SIDE * high * 16, gl.STREAM_READ); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, SIDE, high, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); m.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }
  learn(b) {
    const gl = this.e.gl, m = this.empty ??= { DQ: new Int32Array(65536), DR: new Float32Array(65536), tags: new Int32Array(SIDE * SIDE), dist: new Float32Array(SIDE * SIDE), turn: 0, asked: 0, got: new Float32Array(SIDE * SIDE * 4) };
    if (m.b !== b || !m.at || Math.hypot(...m.at.map((v, i) => v - this.t0[i])) > 0.01) { if (m.b) m.DQ.fill(0); m.b = b; m.at = [...this.t0]; m.stale = !!m.sync; }
    if (!m.sync || gl.getSyncParameter(m.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return; gl.deleteSync(m.sync); m.sync = null; if (m.stale) { m.stale = false; return; }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, m.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, m.got, 0, SIDE * m.high * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); let found = 0;
    // From much nearer the land may look different, so there the spot is asked about again.
    for (let i = 0; i < m.n; i++) if (m.got[i * 4 + 1] <= 0) { const q = m.q[i], h = q & 65535; if (m.DQ[h] !== q) { m.DQ[h] = q; found++; } m.DR[h] = m.r[i] * 0.5; } if (found > 24) m.turn++;
  }
  stand(P, b, cam, sun) { const e = this.e, gl = e.gl, u = P.u; gl.useProgram(P.p); bind(gl, P, 'uList', 13, this.list); bind(gl, P, 'uSown', 14, this.sown); bind(gl, P, 'uSoil', 15, this.soil); bind(gl, P, 'uThinned', 9, this.thin); bind(gl, P, 'uHaze', 10, this.haze); bind(gl, P, 'uHeat', 3, e.gas.temperature); this.bind3(P, 'uLeaves', 0, this.sheets?.L ?? this.none3); gl.uniform1f(u.uSheets, this.sheets ? 1 : 0); this.slip(u); this.eye(u, cam); gl.uniform3fv(u.uN, cam.n); gl.uniform3fv(u.uT1, this.t1); gl.uniform3fv(u.uT2, this.t2); gl.uniform1f(u.uAlt, cam.alt); gl.uniform3fv(u.uSunny, sun); gl.uniform1f(u.uTime, e.time); }
  plants(P, j, lod = j.lod) { const gl = this.e.gl, u = P.u, m = this.bed(j.kind, lod); gl.uniform1i(u.uFirst, j.first); gl.uniform1f(u.uTall, j.S); gl.uniform1f(u.uSize_, j.S); gl.uniform1f(u.uVary, j.kind.vary ?? 1); gl.uniform1f(u.uThin, j.thin); gl.uniform1f(u.uEarthy, j.kind.stone ? 1 : j.kind.earthy ?? 0); { const c = this.b?.crust; gl.uniform1f(u.uMany, c?.kin ? 1 : 0); gl.uniform3fv(u.uFirstLeaf, c?.leaf ?? [1, 1, 1]); } gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, j.n); }
  /** Draw everything that was sown, on a sheet of its own: before the ground, which then need not be painted where leaves hide it. */
  paint(b, cam, sys, { sun, seen }) {
    const jobs = this.jobs, e = this.e, gl = e.gl; this.painted = !!jobs; if (!jobs) return; gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, e.W, e.H); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const P = this.plant, u = P.u; this.stand(P, b, cam, sun); bind(gl, P, 'uCast', 2, this.casting ? this.castTex : this.dark); gl.uniform1f(u.uCasts, this.casting ? 1 : 0); this.bind3(P, 'uPhotoC', 1, this.sheets?.C ?? this.none3); this.bind3(P, 'uPhotoN', 4, this.sheets?.N ?? this.none3); if (this.casting) { gl.uniform4fv(u.uCastX, this.casting.X); gl.uniform4fv(u.uCastY, this.casting.Y); gl.uniform4fv(u.uCastZ, this.casting.Z); } gl.uniform4f(u.uReachOf, this.casting?.at ?? 0, 0, this.casting?.E ?? 1e-9, 0);
    bind(gl, P, 'uGround', 11, this.far.tex); gl.uniform4fv(u.uAir, b.veil); gl.uniform1f(u.uShow, seen); gl.uniform1f(u.uLit, b.map === 'earth' ? 1.3 : 1.2); gl.uniform1f(u.uNight, sys.hole ? 0.016 : cam.starlit ?? 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(u.uShade, 1); gl.bindVertexArray(this.shadeVao); for (const j of jobs) if (j.lod !== 2 && j.lod !== 4 && j.kind.shade) { gl.vertexAttrib2f(3, j.kind.shade, 0); gl.uniform1i(u.uFirst, j.first); gl.uniform1f(u.uTall, j.S); gl.uniform1f(u.uSize_, j.S); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, j.n); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(u.uShade, 0);
    for (const j of jobs) this.plants(P, j);
    gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.out); gl.blitFramebuffer(0, 0, e.W, e.H, 0, 0, e.W, e.H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindVertexArray(e.none);
  }
  /** Lay that sheet over the picture. */
  grow() {
    if (!this.painted) return; const e = this.e, gl = e.gl, P = this.copy; e.toHdr(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.p); bind(gl, P, 'uSrc', 0, this.tex); gl.bindVertexArray(e.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  bed(kind, lod) {
    kind.beds ??= []; if (kind.beds[lod]) return kind.beds[lod];
    // Growing a tree takes a while, so only one is grown in a frame. Until its turn comes, the next simpler one stands in.
    if (this.grew === this.e.frame && kind.stem > 0) for (const l of [3, 0, 1, 2]) if (kind.beds[l] && l !== lod && (l === 3 ? -1 : l) >= (lod === 3 ? -1 : lod > 3 ? 9 : lod)) return kind.beds[l]; if (kind.stem > 0) this.grew = this.e.frame; const gl = this.e.gl, data = new Float32Array(lod > 3 ? grove(kind, lod === 5) : kind.build(lod)), vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [[3, 0], [3, 12], [3, 24], [2, 36], [3, 44], [2, 56]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 64, o); }); gl.bindVertexArray(this.e.none); return kind.beds[lod] = { vao, buf, n: data.length / 16 };
  }
}
