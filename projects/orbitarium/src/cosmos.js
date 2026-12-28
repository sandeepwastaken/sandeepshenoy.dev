// Everything there is, from the next star to the edge of what can be seen, drawn from wherever the camera floats.
// Nearby galaxies are real ones at their measured distances. Farther out they stand on threads that a simulation
// of gravity grew from the ripples of the young universe (tools/build-web.py), space being cut into uneven
// regions that each show their own piece of it, so nothing repeats.
import { tune, Watch } from './tune.js?v=8fc950e9bc';
import { compileAll, target, bind, FULL_VS } from './gpu.js?v=8be80949d0';
import { cross, unit, rng } from './engine.js?v=c5f6e576e7';
import { blackbody, describe } from './physics.js?v=6eb61a9070';
import { FS as GALAXY } from './galaxy.js?v=20a4162c5f';
import { make } from './cloud.js?v=7f94d7301a';
import { STAR_FS, bvToRgb } from './skygl.js?v=7928a73770';
import { LAYERS, cell, crowding, island, chart, CENTER, AXES, RIM } from './endless.js?v=17eab2ddc2';
import { poleOf } from './galaxy.js?v=20a4162c5f';
import { BAND } from './engine.js?v=c5f6e576e7';
import { here, own, OWN } from './universe.js?v=0aa567a5f6';
import { KINDS, PICK } from './kinds.js?v=a97022b44f';
import { ROCK_VS, julian } from './small.js?v=25485faec1';
import { Many } from './many.js?v=fcc052f9f9';

const AU = 206264.806;      // in a parsec
export const BOX = 560, EDGE = 14000;       // Mpc: the box, and how far light has had time to come from
const STEP = 300;      // Mpc between the hearts of the regions, more or less
const hash = (a, b, c) => { let h = Math.imul(a + 511, 0x9e3779b1) ^ Math.imul(b + 733, 0x85ebca6b) ^ Math.imul(c + 997, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return h >>> 0; };
const stirred = a => { a >>>= 0; a ^= a >>> 15; a = Math.imul(a, 0x2c1b3c6d) >>> 0; a ^= a >>> 12; a = Math.imul(a, 0x297a2d39) >>> 0; return (a ^ (a >>> 15)) >>> 0; };
const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// Which regions a place belongs to: the nearest of the eight hearts around it, and the next, mixed where they meet.
const REGION = `
uint mix_(uint a) { a ^= a >> 15; a *= 0x2c1b3c6du; a ^= a >> 12; a *= 0x297a2d39u; return a ^ (a >> 15); }
${OWN}
uint salt(vec3 t) { return own(uint(dot(t + 64.0, vec3(16384.0, 128.0, 1.0))) * 2654435761u); }
vec3 three(vec3 t, uint k) { uint n = salt(t) + k; return vec3(mix_(n) >> 8, mix_(n + 1u) >> 8, mix_(n + 2u) >> 8) / 16777216.0; }
vec3 heart(vec3 t) { return (t + 0.4 * (three(t, 101u) - 0.5)) * ${STEP.toFixed(1)}; }
void region(vec3 p, out vec3 a, out vec3 b, out float w) {
  vec3 f = floor(p / ${STEP.toFixed(1)}); float da = 1e9, db = 1e9; a = b = f;
  for (int i = 0; i < 8; i++) { vec3 t = f + vec3(i & 1, i >> 1 & 1, i >> 2), q = p - heart(t); float d = dot(q, q); if (d < da) { db = da; b = a; da = d; a = t; } else if (d < db) { db = d; b = t; } }
  w = 0.5 * smoothstep(26.0, 0.0, sqrt(db) - sqrt(da));      // how much of the second
}
// Most regions hold a great void. Its emptiness has pushed everything out toward its rim, as gravity does with real ones.
uniform float uWide;
float hollow(vec3 p, vec3 t, out vec3 c, out vec3 v, out float q) {
  vec3 k = three(t, 304u), s = 0.74 + 0.26 * three(t, 307u); c = heart(t) + (three(t, 301u) - 0.5) * 24.0; v = p - c; q = mix(0.3, 0.75, k.z); float R = k.x < 0.16 ? 0.0 : min(88.0, mix(34.0, 84.0, k.y) * uWide);
  return R > 0.0 ? max(length(v / s), 0.01) / R : 2.0;
}
vec3 sweep(vec3 p, vec3 t) { vec3 c, v; float q, l = hollow(p, t, c, v, q); return l < 1.0 ? c + v * pow(l, q - 1.0) : p; }
vec3 unsweep(vec3 p, vec3 t, out float dense) { vec3 c, v; float q, l = hollow(p, t, c, v, q); dense = 1.0; if (l >= 1.0) return p; float k = pow(l, 1.0 / q - 1.0); dense = mix(1.0, k * k * k / q, smoothstep(1.0, 0.94, l)); return c + v * k; }`;
// Everything drawn as a dot smears along the way it really moved across the picture while the shutter was open:
// near stars more than far ones, and all of them when the head turns.
const CAM = `uniform vec3 uRight, uUp, uLook, uWasR, uWasU, uWasL, uMove; uniform vec2 uTan; uniform float uFocal, uDpr, uBlur, uMost; flat out vec3 vTrail;
bool aim(vec3 d) { vTrail = vec3(0.0, 0.0, 1.0); float z = dot(d, uLook); gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; if (z <= 0.0) return false; vec2 p = vec2(dot(d, uRight), dot(d, uUp)) / z / uTan; gl_Position = vec4(p, 0.0, 1.0); return max(abs(p.x), abs(p.y)) < 1.4; }
void streak(vec3 d, float h) {
  if (uBlur <= 0.0) return; vec3 was = d + uMove; float z = dot(was, uWasL); if (z <= 0.0) return;
  vec2 t = (vec2(dot(d, uRight), dot(d, uUp)) / dot(d, uLook) - vec2(dot(was, uWasR), dot(was, uWasU)) / z) * uFocal * uBlur; float l = length(t); if (l < 0.7) return; t *= min(1.0, uMost / l); l = min(l, uMost);
  float H = h + l * 0.5; vTrail = vec3(t * 0.5 / H, h / H); gl_PointSize = H * 2.0 * uDpr;
}
`;
const TRAIL = `flat in vec3 vTrail;
vec2 dot_() { vec2 q = gl_PointCoord * 2.0 - 1.0; if (vTrail.z >= 1.0) return q; vec2 t = vec2(vTrail.x, -vTrail.y); return (q - t * clamp(dot(q, t) / max(dot(t, t), 1e-9), -1.0, 1.0)) / vTrail.z; }
`;
const STARS_FS = STAR_FS.replace('out vec4 o;', TRAIL + 'out vec4 o;').replace('(gl_PointCoord * 2.0 - 1.0) * vHalf', 'dot_() * vHalf');
const ROCK_FS = `#version 300 es
precision highp float; in vec4 col; out vec4 o; ${TRAIL}
void main() { vec2 q = dot_(); float r = dot(q, q); if (r > 1.0) discard; vec3 c = col.rgb * exp(-r * 2.6) * sqrt(vTrail.z); o = vec4(c, max(c.r, max(c.g, c.b))); }`;
const STAR_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in float aMag; layout(location=2) in vec3 aCol;      // parsecs from the Sun, absolute magnitude
${CAM}
uniform vec3 uHi, uLo; uniform vec4 uGone, uHush; uniform float uLim, uShow, uTwinkle, uTime, uSpike; uniform vec3 uZen; uniform float uAir;
out vec3 vCol; out float vA, vCore, vHalf, vSoft, vLen; out vec3 vFlick;
float h(float n) { return fract(sin(n) * 43758.5453); }
float flick(float t, float id) { return mix(h(floor(t) + id * 1.7), h(floor(t) + 1.0 + id * 1.7), smoothstep(0.0, 1.0, fract(t))) - 0.5; }
void main() {
  vec3 d = (aPos - uHi) - uLo; float r = length(d); vCol = aCol; vA = 0.0; vCore = 0.0; vHalf = 1.0; vSoft = 1.0; vLen = 0.0; vFlick = vec3(1.0);
  if (!aim(d)) return;
  float mine = distance(aPos, uGone.xyz) <= 1e-6 * length(aPos) + 1e-9 ? uGone.w : 1.0, up = dot(d, uZen) / r, m = aMag + 5.0 * log(max(r, 1e-8) * 0.1) * 0.4342945;
  if (uAir > 0.0) m += 0.25 * uAir * (min(1.0 / (max(up, 0.0) + 0.025 * exp(-11.0 * max(up, 0.0))), 38.0) - 1.0);
  float rel = pow(10.0, -0.4 * (m - uLim)); if (rel < 0.6 || mine <= 0.002) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  float id = h(aPos.x * 1.7 + aPos.y * 3.3 + aPos.z * 5.1) * 900.0, t = uTime * 7.0 + id, k = uTwinkle * 0.5 * uAir;
  vFlick = 1.0 + k * vec3(flick(t, id), flick(t + 0.6, id + 3.0), flick(t + 1.2, id + 7.0));
  float b = rel * (1.0 + k * flick(t, id)), sz = clamp(1.35 + 0.78 * pow(b, 0.3), 1.8, 10.0);
  // Out here no air blurs a star: it is a point, and only the few brightest dazzle.
  // On the way to a moon or a black hole nothing glints where it lies: the star it belongs to stays a plain dot.
  bool hush = distance(aPos, uHush.xyz) <= uHush.w; vSoft = sz * 1.3; vLen = b > 400.0 && !hush ? uSpike * clamp(6.0 * pow(b - 399.0, 0.18), 0.0, 70.0) : 0.0; vHalf = max(vSoft, vLen * 2.1); gl_PointSize = vHalf * 2.0 * uDpr;
  vA = clamp(0.44 + 0.4 * log(b) / 2.3, 0.26, 1.0) * uShow * mine * smoothstep(0.6, 0.9, rel); vCore = clamp((b - 40.0) / 500.0, 0.0, 1.0) - 0.2; streak(d, vHalf); vA *= sqrt(sqrt(vTrail.z));
}`;
// The brightest stars of our own galaxy as a model of it holds them, for when it is seen from outside.
const LIGHT_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aLook;
${CAM}
uniform vec3 uCam; uniform mat3 uFrame; uniform float uShow; out vec3 col;
void main() { vec3 d = uFrame * aPos - uCam; col = vec3(0.0); if (!aim(d)) return; float f = aLook.a * uShow / max(dot(d, d), 1e-5), s = clamp(1.3 + 0.8 * pow(f, 0.3), 1.5, 5.0); gl_PointSize = s * 2.4 * uDpr; col = aLook.rgb * min(f * 0.6, 0.35 + 0.16 * log(f + 1.0)); streak(d, s * 1.2); col *= sqrt(vTrail.z); }`;
const LIGHT_FS = `#version 300 es
precision highp float; in vec3 col; out vec4 o; ${TRAIL}
void main() { vec2 q = dot_(); float r = dot(q, q); vec3 c = 1.0 - exp(-col * (exp(-r * 13.0) + 0.1 * exp(-r * 3.5)) * smoothstep(1.0, 0.7, r) * 1.6); o = vec4(c, max(c.r, max(c.g, c.b))); }`;

const PLACE = web => `${web ? `layout(location=0) in vec3 aBox; layout(location=1) in float aDense;
layout(location=2) in vec3 aTile; uniform vec3 uHi, uLo; uniform float uKeep, uReal, uOld; uniform vec3 uGoneTile; const int PICK[64] = int[64](${PICK.join()});
float roll(uint k) { return float(mix_(uint(gl_VertexID) * 7u + k + salt(aTile)) >> 8) / 16777216.0; }` : `layout(location=0) in vec3 aPos; layout(location=1) in vec4 aTurn; layout(location=2) in vec2 aBig; uniform vec3 uHi, uLo;`}
uniform float uRef, uShow; uniform vec2 uGone; uniform vec3 uDepth;
// So deep a crowd would only add up to fog. What lies about as far off as the thing looked at is brought out, the rest held back.
float layer(float l) { float q = (l - uDepth.x) / uDepth.y; return mix(uDepth.z, 1.0, exp(-q * q)); }
`;
const GAL_VS = web => `#version 300 es
precision highp float; precision highp int;
${web ? REGION : ''}
${PLACE(web)}
${CAM}
out float vA; flat out float vPx, vHalf, vKind; flat out vec3 vE1, vE2, vN; flat out vec3 vTone;
void main() {
  vA = 0.0; vPx = 0.0; vHalf = 1.0; vKind = 0.0; vE1 = vE2 = vN = vTone = vec3(0.0);
  ${web ? `vec3 mine = heart(aTile) + (fract(aBox + three(aTile, 201u)) - 0.5) * ${BOX.toFixed(1)}, d = (mine - uHi) - uLo; float rank = float(gl_VertexID) / 240000.0;
  float l = length(d), home = length(mine), w; if (dot(d, uLook) < -90.0 || layer(l) < 0.004 || float(gl_VertexID) / 240000.0 > uKeep) return; { float z_ = max(dot(d, uLook), 0.0); if (abs(dot(d, uRight)) > z_ * uTan.x + 100.0 * sqrt(1.0 + uTan.x * uTan.x) || abs(dot(d, uUp)) > z_ * uTan.y + 100.0 * sqrt(1.0 + uTan.y * uTan.y)) return; } vec3 ra, rb; region(mine, ra, rb, w); w = ra == aTile ? 1.0 - w : rb == aTile ? w : 0.0; if (roll(6u) >= w) return;
  mine = sweep(mine, ra); d = (mine - uHi) - uLo; if (!aim(d)) return; l = length(d);
  // Far off, only the brightest speak for all; nearby space holds the real ones instead.
  float keep = uKeep, show = layer(l) * smoothstep(1.0, 0.75, rank / keep) * smoothstep(${EDGE.toFixed(1)}, ${(EDGE * 0.985).toFixed(1)}, home) * step(roll(1u), smoothstep(uReal, uReal * 2.6, home));
  float crowd = clamp((aDense * 8.0 - 1.0) / 6.0, 0.0, 1.0), R = min(42.0, 6.0 + 9.0 * pow(1.0 / (rank + 1e-5), 0.17)), lum = clamp(0.45 * pow(1.0 / (rank + 1e-5), 0.2), 0.4, 4.0) * (1.0 + 0.6 * (1.0 - keep));
  float cz = roll(2u) * 2.0 - 1.0, a = roll(3u) * 6.2831853, s = sqrt(1.0 - cz * cz); vec3 n = vec3(s * cos(a), s * sin(a), cz); float old = step(roll(4u), (0.12 + 0.6 * crowd) * uOld), kind = old > 0.5 ? roll(5u) < 0.4 ? 10.0 : 31.0 : float(PICK[int(roll(5u) * 64.0)]);`
  : `vec3 d = (aPos - uHi) - uLo; if (!aim(d)) return; float l = length(d), show = mix(layer(l), 1.0, smoothstep(0.6, 3.0, aBig.x * 1e-3 / l * uFocal)), R = aBig.x, lum = aBig.y, kind = floor(aTurn.w * 255.0 + 0.5); vec3 n = normalize(aTurn.xyz * 2.0 - 1.0);`}
  if (float(gl_VertexID) == uGone.x${web ? ' && aTile == uGoneTile' : ''}) show *= uGone.y;
  float px = R * 1e-3 / l * uFocal;
  // This is a small picture for galaxies far off. Up close, and from inside, there is a real one to see instead.
  show *= 1.0 - smoothstep(95.0, 155.0, px);
  if (show < 0.004) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  float f = lum * pow(uRef / l, 1.15), dot_ = 1.0 + 0.95 * pow(f, 0.38);
  vPx = px; vKind = kind; vHalf = max(min(px * 1.35, 220.0), min(dot_, 5.0)); gl_PointSize = vHalf * 2.0 * uDpr;
  vA = show * uShow * (px > 2.2 ? min(1.0, 0.35 + 0.5 * f) : min(1.0, 0.62 * f));
  vec3 c = -d / l, r = normalize(uRight - c * dot(uRight, c)), u = cross(c, r); vec3 e1 = normalize(cross(abs(n.z) < 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0), n)), e2 = cross(n, e1);
  vN = vec3(dot(n, r), dot(n, u), dot(n, c)); vE1 = vec3(dot(e1, r), dot(e1, u), dot(e1, c)); vE2 = vec3(dot(e2, r), dot(e2, u), dot(e2, c));
  vTone = kind > 30.5 ? vec3(1.0, 0.8, 0.58) : mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.9, 0.76), fract(kind * 0.37 + R * 0.7));
  streak(d, vHalf); vA *= sqrt(vTrail.z);
}`;
const GAL_FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in float vA; flat in float vPx, vHalf, vKind; flat in vec3 vE1, vE2, vN, vTone; uniform sampler2DArray uDiscs; out vec4 o; ${TRAIL}
void main() {
  vec2 q = dot_(); q.y = -q.y; float edge = dot(q, q); if (edge > 1.0) discard; vec3 c;
  vec3 speck = vTone * (exp(-edge * 5.0) + 0.16 * exp(-edge * 2.0)) * smoothstep(1.0, 0.7, edge);
  vec2 p = q * vHalf / max(vPx, 0.01);
  if (vKind > 30.5) { vec2 m = vN.xy / max(length(vN.xy), 1e-4); float a = dot(p, m), r = length(vec2(a / 0.76, dot(p, vec2(-m.y, m.x)))); c = vTone * (1.5 * exp(-5.2 * pow(r + 0.004, 0.42)) * 6.0) * smoothstep(1.3, 0.6, r); }
  else {
    // A flat disc, met by the line of sight wherever that line crosses it.
    float lie = vN.z < 0.0 ? min(vN.z, -0.13) : max(vN.z, 0.13); vec3 at = vec3(p, -dot(p, vN.xy) / lie); vec2 s = vec2(dot(at, vE1), dot(at, vE2));
    vec4 t = texture(uDiscs, vec3(s / 2.7 + 0.5, vKind)); float r = length(s), deep = min(3.2, 1.0 / abs(lie)), in_ = smoothstep(1.35, 1.1, r); t *= t;
    c = (vec3(1.0, 0.72, 0.46) * t.r * 1.5 + vec3(0.62, 0.78, 1.0) * t.g * 3.2 + vec3(1.0, 0.3, 0.36) * t.a * 1.6) * pow(deep, 0.6) * exp(-t.b * vec3(1.6, 2.2, 3.0) * deep * 0.7) * in_;
    c += vec3(1.0, 0.8, 0.56) * 1.3 * exp(-dot(p, p) * 90.0) + vec3(1.0, 0.76, 0.5) * 0.12 * exp(-dot(p, p) * 9.0);
  }
  c = mix(speck, (1.0 - exp(-c * 1.5)) * smoothstep(1.0, 0.8, edge), smoothstep(1.6, 4.5, vPx)) * vA;
  o = vec4(c, max(c.r, max(c.g, c.b)));
}`;
// Between the galaxies runs far more matter than in them: dark, with a breath of thin gas. No eye would see it; here it glows.
const MIST_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
${REGION}
uniform vec3 uRight, uUp, uLook, uAt, uDepth; uniform vec2 uTan, uSize; uniform sampler3D uWeb, uNear; uniform float uShow, uSeed, uSteps, uFine, uFirst, uOurs, uGain; uniform vec3 uStrand, uKnot, uCool, uGlow, uMid, uShift; out vec4 o;
vec2 web(vec3 p, vec3 t) { float dense; vec3 s = unsweep(p, t, dense); float m = textureLod(uWeb, (s - heart(t)) / ${BOX.toFixed(1)} + 0.5 - three(t, 201u), uFine).r; return vec2(0.182 + (m - 0.182) * uGain * (0.86 + 0.3 * three(t, 310u).x), dense); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0; vec3 e = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y), c = vec3(0.0);
  float a = max(3.0, uDepth.x - uDepth.y * 1.9), b = uDepth.x + uDepth.y * 1.9, h = (b - a) / uSteps, l = a + h * hash(gl_FragCoord.xy + uSeed);
  for (; l < b; l += h) {
    vec3 p = uAt + e * l; float home = length(p); if (home > ${EDGE.toFixed(1)}) continue;
    float k = uOurs > 0.5 ? max(smoothstep(85.0, 140.0, home), smoothstep(260.0, 620.0, uDepth.x)) : 1.0, m = 0.0, dense = 1.0; if (k > 0.0) { vec3 ra, rb; float w; region(p, ra, rb, w); vec2 g = web(p, ra); if (w > 0.0) g = mix(g, web(p, rb), w); m = g.x * k; dense = mix(1.0, g.y, k); } if (k < 1.0) m += (1.0 - k) * texture(uNear, p / 320.0 + 0.5).r;
    m = max(0.0, 0.182 + (m - 0.182) * (1.0 + 0.75 * uFine)); float q = (l - uDepth.x) / uDepth.y, x = (exp2(m * 9.8) - 1.0) * 0.25 * dense, w = exp(-q * q) * smoothstep(${EDGE.toFixed(1)}, ${(EDGE * 0.97).toFixed(1)}, home) * smoothstep(3.0, 25.0, l);
    // Voids stay black; strands glow blue, and where they meet, gas is hot.
    // Seen from very far the strands are finer than the eye: what is left are great swells, crowded here and bare there.
    x *= mix(1.0, 0.12 + 2.6 * smoothstep(0.13, 0.4, textureLod(uWeb, p.yzx / 3100.0 + uShift + 0.37, 0.6).r), smoothstep(700.0, 3200.0, uDepth.x));
    float strand = x * x * x / (x * x + 9.0), knot = smoothstep(9.0, 60.0, x); c += w * (uStrand * min(strand, 9.0) + uKnot * knot * 1.6 + vec3(0.12, 0.05, 0.16) * min(strand, 14.0) * 0.5);
  }
  // Far out the light gathers round the place looked at, and thins toward the edges of the view.
  float off = length(e - uLook * dot(e, uLook)) / uTan.y; c *= h / uDepth.y * uShow * mix(1.0, 0.1 + 1.25 * exp(-off * off * 1.5), smoothstep(900.0, 4000.0, uDepth.x));
  // The edge: the first light there ever was, from when the young gas turned clear. Its blotches were the seeds of the threads.
  if (uFirst > 0.0) { float t = dot(uAt, e), d2 = dot(uAt, uAt) - t * t, R = 13900.0; if (d2 < R * R) { float s = sqrt(R * R - d2), pix = 2.0 * uTan.y / uSize.y * max(t < 0.0 ? -t : 0.0, 1.0), rim = clamp((R - sqrt(d2)) / (pix * 2.5), 0.0, 1.0); for (int i = 0; i < 2; i++) { float q = -t + (i == 0 ? s : -s); if (q < 0.0) continue; vec3 p = uAt + e * q; float m = textureLod(uWeb, p / 9000.0 + uShift, 3.0).r * 0.55 + textureLod(uWeb, p.zxy / 3600.0 + uShift.zxy, 2.8).r * 0.2 + textureLod(uWeb, p.yzx / 21000.0 + uShift.yzx, 1.6).r * 0.25, y = smoothstep(0.142, 0.232, m); c += rim * mix(mix(uCool, uMid, smoothstep(0.0, 0.5, y)), uGlow, smoothstep(0.5, 1.0, y)) * mix(min(5.0, 0.42 * R / (s + 0.03 * R)) * (i == 0 ? 0.5 : 0.24), i == 0 ? 0.2 + 0.75 * pow(1.0 - s / R, 2.2) + 1.6 * pow(1.0 - s / R, 12.0) : 0.1, smoothstep(R * 1.1, R * 1.9, length(uAt))) * uFirst; } } }
  o = vec4(c, 1.0);
}`;
const BACK_FS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook; uniform vec2 uTan, uSize; uniform sampler2D uMap; uniform float uShow; out vec4 o;
${BAND}
void main() { vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0; vec3 e = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y); vec3 c = vec3(0.0055, 0.0068, 0.0115);
  if (uShow > 0.0) { float u = fract(atan(e.y, e.x) / 6.2831853); vec2 at = vec2(0.5 - u, acos(clamp(e.z, -1.0, 1.0)) / 3.14159265); vec3 m = textureLod(uMap, at, 0.0).rgb;
    // At the map's two poles its columns crowd together into needles: there, a small round patch of sky is averaged.
    float pole = smoothstep(0.3, 0.1, length(e.xy)); if (pole > 0.0) { vec3 s = vec3(0.0), r = normalize(cross(e, vec3(1.0, 0.0, 0.0))), t = cross(e, r); for (int i = 0; i < 24; i++) { float a = float(i) * 2.39996, w = 0.035 * sqrt((float(i) + 0.5) / 24.0); vec3 q = normalize(e + (r * cos(a) + t * sin(a)) * w); s += textureLod(uMap, vec2(0.5 - fract(atan(q.y, q.x) / 6.2831853), acos(clamp(q.z, -1.0, 1.0)) / 3.14159265), 1.0).rgb; } m = mix(m, s / 24.0, pole); }
    c += pow(band(m), vec3(0.62)) * vec3(0.92, 0.95, 1.06) * 0.56 * uShow; }
  o = vec4(c, 1.0); }`;
const LAY_FS = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform vec2 uSize, uTexel; uniform float uSeed; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() { vec2 p = gl_FragCoord.xy / uSize; vec3 c = texture(uSrc, p).rgb * 2.0; for (int i = 0; i < 4; i++) c += texture(uSrc, p + (vec2(i & 1, i >> 1) - 0.5) * 1.4 * uTexel).rgb * 0.5; c = pow(1.0 - exp(-c * 0.25 * 1.35), vec3(1.0 / 2.2)); c = max(c - 0.004, 0.0) + (hash(gl_FragCoord.xy + uSeed) - 0.5) / 255.0; o = vec4(c, max(c.r, max(c.g, c.b))); }`;

// Our galaxy as it would look from outside: a bar, and four arms of which two are strong.
const OURS = { type: 's', arms: 4, pitch: 13, wave: 0.62, bar: 0.3, bulge: 0.075, dust: 1.2, star: 1.05, thick: 0.02 };
const lean = 27 * Math.PI / 180, barWay = unit(AXES.MID.map((v, i) => -v * Math.cos(lean) + AXES.TURN[i] * Math.sin(lean)));
export const FRAME = new Float32Array([...barWay, ...cross(AXES.UP, barWay), ...AXES.UP]);
export const MILKY = { r: RIM, at: CENTER };

export class Cosmos {
  static middle = CENTER;
  constructor(sky, cat) { this.sky = sky; this.gl = sky.gl; this.cat = cat; this.low = null; this.made = { n: 0 }; this.lastCells = ''; }
  /** What it needs is fetched the first time anyone leaves. */
  prepare(engine) { return this.ready ??= this.load(engine).catch(err => { this.ready = null; throw err; }); }
  async load(engine) {
    const gl = this.gl, slow = this.slow = (window.Pace?.level ?? 0) > 0; gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear');
    const get = f => fetch(`data/${f}`).then(r => { if (!r.ok) throw new Error('the map of galaxies did not load'); return r.arrayBuffer(); });
    const files = (this.hold ?? Promise.resolve()).then(() => Promise.all([get('near.bin'), get('web.bin'), get('matter.bin')]));
    Object.assign(this, await compileAll(gl, { stars: [STAR_VS, STARS_FS], rocks: [ROCK_VS(CAM), ROCK_FS], lights: [LIGHT_VS, LIGHT_FS], real: [GAL_VS(false), GAL_FS], web: [GAL_VS(true), GAL_FS], mist: [FULL_VS, MIST_FS], back: [FULL_VS, BACK_FS], lay: [FULL_VS, LAY_FS], milky: [FULL_VS, GALAXY] }));
    this.web.most = 7; this.real.most = 16; this.lights.most = 24; this.rocks.most = 5;      // there are hundreds of thousands of these: long smears would cost more than they show
    this.stars.unit = 1; this.real.unit = this.web.unit = 1e-6; this.rocks.unit = AU; this.lights.unit = 1 / MILKY.r; this.many = await Many.create(gl); this.placeStars(); this.none = gl.createVertexArray(); this.black = this.texture(1, 1, new Uint8Array([0, 0, 0, 255])); this.up = true;
    // The stars are enough to set out by. The galaxies and the threads follow while one is still looking at Earth.
    this.whole = this.fill(engine, files, slow); this.whole.catch(err => { console.warn('galaxies', err); this.failed = err; });
  }
  async fill(engine, files, slow) {
    const gl = this.gl, [near, web, matter] = await files, breath = () => new Promise(r => setTimeout(r, 30)); this.placeReal(near); await breath(); this.placeWeb(web); await breath(); this.matter = this.solid(128, new Uint8Array(matter), true); this.matterNear = this.solid(96, this.crowdMap(96, 320), false); chart((tile, id) => this.islandAt(tile, id)); await breath();
    this.heat = this.copyHeat(engine);
    const maps = gl.createTexture(), S = 256; gl.bindTexture(gl.TEXTURE_2D_ARRAY, maps); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, S, S, KINDS.length); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE); this.discs = maps;
    const ours = await make('galaxy', OURS, 4242, slow); this.map = this.texture(512, 512, ours.bytes);
    this.own = this.points([[ours.lights.p, 3], [ours.lights.c, 4]], ours.lights.n); this.full = true; this.many.warm(this.slow);
    // The faces of the rest come one by one, while the journey is already on.
    (async () => { for (const [i, k] of KINDS.entries()) { const m = await make('galaxy', { type: 's', dust: 1.2, ...k, tails: false, wind: false }, 900 + i * 31, true), half = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 4; c++) { const a = (y * 2 * 512 + x * 2) * 4 + c; half[(y * S + x) * 4 + c] = (m.bytes[a] + m.bytes[a + 4] + m.bytes[a + 2048] + m.bytes[a + 2052]) >> 2; } gl.bindTexture(gl.TEXTURE_2D_ARRAY, maps); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, half); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } })().catch(err => console.warn('faces', err));
  }
  texture(w, h, data, type) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, type ? gl.RGBA16F : gl.RGBA, w, h, 0, gl.RGBA, type ?? gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; }
  solid(n, data, round) { const gl = this.gl, t = gl.createTexture(), T = gl.TEXTURE_3D; gl.bindTexture(T, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(T, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.generateMipmap(T); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(T, k, round ? gl.REPEAT : gl.CLAMP_TO_EDGE); return t; }
  /** How crowded space near us is, from the real galaxies: farther ones stand for the fainter ones the survey missed. */
  crowdMap(n, wide) {
    const m = new Float32Array(n ** 3), s = n / wide, A = this.realAt, far = new Float32Array(64), room = 4 / 3 * Math.PI, step = 6; for (let i = 0; i < A.length; i += 3) far[Math.min(63, Math.floor(Math.hypot(A[i], A[i + 1], A[i + 2]) / step))]++;
    const usual = far.map((c, k) => { let q = 0, v = 0; for (let j = Math.max(0, k - 4); j <= Math.min(63, k + 4); j++) { q += far[j]; v += room * ((j + 1) ** 3 - j ** 3) * step ** 3; } return Math.max(2e-4, q / v); });
    for (let i = 0; i < A.length; i += 3) { const x = (A[i] + wide / 2) * s - 0.5, y = (A[i + 1] + wide / 2) * s - 0.5, z = (A[i + 2] + wide / 2) * s - 0.5, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); if (Math.min(X, Y, Z) < 1 || Math.max(X, Y, Z) > n - 3) continue; const w = s ** 3 / usual[Math.min(63, Math.floor(Math.hypot(A[i], A[i + 1], A[i + 2]) / step))]; for (let q = 0; q < 8; q++) m[((Z + (q >> 2)) * n + Y + (q >> 1 & 1)) * n + X + (q & 1)] += w * (q & 1 ? x - X : 1 - x + X) * (q & 2 ? y - Y : 1 - y + Y) * (q & 4 ? z - Z : 1 - z + Z); }
    for (let pass = 0; pass < 2; pass++) for (const d of [1, n, n * n]) { let was = m.slice(); for (let i = d; i < m.length - d; i++) m[i] = 0.5 * was[i] + 0.25 * (was[i - d] + was[i + d]); }
    return Uint8Array.from(m, v => Math.min(255, Math.log2(1 + v * 4) * 26));
  }
  /** The same boiled gas that gives other galaxies their fine grain, carried over from the other canvas. */
  copyHeat(e) { const gl = e.gl, t = e.gas.map, w = t.w ?? 512, h = t.h ?? w, px = new Float32Array(w * h * 4), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, e.gas.temperature, 0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); return this.texture(w, h, px, this.gl.FLOAT); }
  points(cols, n) { const gl = this.gl, vao = gl.createVertexArray(), parts = []; gl.bindVertexArray(vao); cols.forEach(([data, size, type = gl.FLOAT, norm = false, stride = 0, off = 0], i) => { let b = data; if (!(data instanceof WebGLBuffer)) { b = gl.createBuffer(); parts.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); } gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, norm, stride, off); }); gl.bindVertexArray(null); return { vao, n, parts }; }

  async placeRocks() { this.rockSet = { n: 0 }; try { const b = new Uint8Array(await (await fetch('data/rocks.bin')).arrayBuffer()), gl = this.gl, buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW); this.rockSet = this.points([[buf, 1, gl.FLOAT, false, 16, 0], [buf, 4, gl.UNSIGNED_SHORT, true, 16, 4], [buf, 2, gl.UNSIGNED_SHORT, true, 16, 12]], b.length / 16); } catch (err) { console.warn('rocks', err); } }
  /** Every star with a known distance, in parsecs from the Sun, by how bright it really is. */
  placeStars() {
    const { cat } = this, all = [...cat.stars, ...(cat.faint ?? [])], n = all.length + 1, pos = this.starAt = new Float32Array(n * 3), mag = this.starAbs = new Float32Array(n), col = new Float32Array(n * 3); this.starOf = [cat.bodies[0], ...all]; mag[0] = 4.83; col.set(bvToRgb(0.65), 0);
    all.forEach((o, k) => { const i = k + 1, far = !(o.dist > 0) || o.dist > 9e4, d = far ? 500 : o.dist, v = o.v ?? cat.starPos.subarray(o.i * 3, o.i * 3 + 3), f = o.record || o.teff && o.dist > 1500 ? describe(o) : null; for (let a = 0; a < 3; a++) pos[i * 3 + a] = v[a] * d; mag[i] = f ? 4.74 - 2.5 * Math.log10(f.L) + (f.T < 3900 ? 1.9 : f.T > 10000 ? 1.4 : 0.15) : o.mag - 5 * Math.log10(d / 10); col.set(o.tone ? o.tone.map(v => v * 0.9) : bvToRgb(o.bv), i * 3); });
    if (this.catalogue) for (const b of this.catalogue.parts) this.gl.deleteBuffer(b); this.catalogue = this.points([[pos, 3], [mag, 1], [col, 3]], n); this.indexOf = new Map(this.starOf.map((o, i) => [o, i]));
  }
  /** Stars no list holds, grown around the camera: the bright kinds far out, the faint kinds close in. */
  grow(P) {
    const near = Math.hypot(...P.map((v, i) => v - CENTER[i])); if (near > RIM * 1.5) { this.made.n = 0; this.grownRows = []; return; }
    const key = LAYERS.map(l => P.map(v => Math.floor(v / (l[3] / 2))).join()).join('|'); if (key === this.lastCells) return; const was = this.cells ?? new Map(), now = new Map(), rows = []; this.lastCells = key;
    LAYERS.forEach(([, , thick, reach], L) => { const s = reach / 2, c = P.map(v => Math.floor(v / s)), R = 2; for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) { if (x * x + y * y + z * z > 6.5) continue; const k = `${L},${c[0] + x},${c[1] + y},${c[2] + z}`, list = was.get(k) ?? cell(L, c[0] + x, c[1] + y, c[2] + z); now.set(k, list); for (const r of list) rows.push(r); } });
    this.cells = now; this.grownRows = rows; const n = Math.min(rows.length, 60000), pos = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = rows[i]; pos[i * 3] = r[0]; pos[i * 3 + 1] = r[1]; pos[i * 3 + 2] = r[2]; mag[i] = r[3]; const c = r.tone ??= bvToRgb(Math.max(-0.3, Math.min(2, 8600 / r[4].T - 0.85))); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
    const gl = this.gl; if (this.made.parts) { for (const [i, d] of [pos, mag, col].entries()) { gl.bindBuffer(gl.ARRAY_BUFFER, this.made.parts[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); } this.made.n = n; } else this.made = this.points([[pos, 3], [mag, 1], [col, 3]], n);
  }

  /** Real galaxies: the drawn ones first, at their own size and tilt, then the survey's. */
  placeReal(buf) {
    const d = new DataView(buf), m = buf.byteLength / 12, own = this.cat.dsos.filter(o => /^(s|e|i|sd|s0|g)$/.test(o.type) && o.deep?.pc && o.deep.r), rows = [];
    for (const o of own) { const f = o.deep, p = [...o.v].map(v => v * f.pc / 1e6), round = /^(e|sd)$/.test(o.type), next = rng(o.id.length * 77 + Math.floor(f.pc)); rows.push({ p, n: poleOf([...o.v], f.ratio ?? 0.7, f.angle ?? 0), kind: round ? 31 : o.type === 'i' || f.ragged ? 5 : f.bar ? 1 : f.pitch < 11 ? 4 : f.arms > 2 ? 2 : 0, R: f.r / 1000, L: Math.max(0.16, Math.min(3, (f.r / 14000) ** 1.6)), o, luck: next() }); }
    const taken = own.map(o => ({ v: [...o.v], d: o.deep.pc / 1e6 }));
    for (let i = 0; i < m; i++) {
      const a = i * 12, p = [d.getInt16(a, true) / 60, d.getInt16(a + 2, true) / 60, d.getInt16(a + 4, true) / 60], id = d.getUint32(a + 6, true), K = d.getUint8(a + 10) / 20, crowd = d.getUint8(a + 11), far = Math.hypot(...p);
      if (far < 45 && taken.some(t => t.v[0] * p[0] + t.v[1] * p[1] + t.v[2] * p[2] > far * 0.9999985)) continue;
      const M = K - 5 * Math.log10(far * 1e5), L = 10 ** (-0.4 * (M + 23.9)), h = hash(id, 3, 9), u = n => (hash(id, n, 5) >>> 8) / 16777216, z = u(1) * 2 - 1, t = u(2) * 6.283, s = Math.sqrt(1 - z * z), old = u(3) < 0.12 + Math.min(0.62, crowd / 45);
      rows.push({ p, n: [s * Math.cos(t), s * Math.sin(t), z], kind: old ? 9 : L > 0.35 ? h % 5 : h % 6, R: Math.max(3, Math.min(60, 15 * L ** 0.38)), L: Math.max(0.25, Math.min(3, L ** 0.5)), id, crowd });
    }
    const n = rows.length, pos = this.realAt = new Float32Array(n * 3), turn = new Uint8Array(n * 4), big = new Float32Array(n * 2); this.realOf = rows;
    rows.forEach((r, i) => { pos.set(r.p, i * 3); for (let a = 0; a < 3; a++) turn[i * 4 + a] = Math.round((r.n[a] * 0.5 + 0.5) * 255); turn[i * 4 + 3] = r.kind; big[i * 2] = r.R; big[i * 2 + 1] = r.L; });
    this.realSet = this.points([[pos, 3], [turn, 4, this.gl.UNSIGNED_BYTE, true], [big, 2]], n);
  }
  placeWeb(buf) {
    const n = Math.floor(buf.byteLength / 7), src = new DataView(buf), out = new Uint8Array(n * 8), to = new DataView(out.buffer); this.webAt = new Float32Array(n * 3); this.webCrowd = new Float32Array(n);
    for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) { const v = src.getUint16(i * 7 + a * 2, true); to.setUint16(i * 8 + a * 2, v, true); this.webAt[i * 3 + a] = v / 65535 - 0.5; } const d = src.getUint8(i * 7 + 6); out[i * 8 + 6] = d; this.webCrowd[i] = Math.max(0, Math.min(1, (d / 255 * 8 - 1) / 6)); }
    const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW); const at = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, at); gl.bufferData(gl.ARRAY_BUFFER, 16, gl.DYNAMIC_DRAW); this.webSet = this.points([[b, 3, gl.UNSIGNED_SHORT, true, 8, 0], [b, 1, gl.UNSIGNED_BYTE, true, 8, 6], [at, 3]], n); this.tileBuf = at; gl.bindVertexArray(this.webSet.vao); gl.vertexAttribDivisor(2, 1); gl.bindVertexArray(null);
  }
  /** The same voids as in the shaders. */
  hollow(p, t) { const k = this.three(t, 304), s = this.three(t, 307), c = this.heart(t).map((v, a) => v + (this.three(t, 301)[a] - 0.5) * 24), R = k[0] < 0.16 ? 0 : Math.min(88, (34 + 50 * k[1]) * here.wide), v = p.map((x, a) => x - c[a]); return { c, v, R, q: 0.3 + 0.45 * k[2], l: R ? Math.max(0.01, Math.hypot(...v.map((x, a) => x / (0.74 + 0.26 * s[a])))) / R : 2 }; }
  sweep(p, t) { const h = this.hollow(p, t); return h.l < 1 ? h.c.map((c, a) => c + h.v[a] * h.l ** (h.q - 1)) : p; }
  unsweep(p, t) { const h = this.hollow(p, t); return h.l < 1 ? h.c.map((c, a) => c + h.v[a] * h.l ** (1 / h.q - 1)) : p; }
  webPoint(t, id) { const p = this.boxPoint(t, id); return this.sweep(p, this.region(p).a); }
  boxPoint(t, id) { const h = this.heart(t), o = this.three(t, 201); return h.map((v, a) => { const x = this.webAt[id * 3 + a] + 0.5 + o[a]; return v + (x - Math.floor(x) - 0.5) * BOX; }); }
  three(t, k) { const n = this.salt(t) + k; return [0, 1, 2].map(i => (stirred(n + i) >>> 8) / 16777216); }
  heart(t) { return this.three(t, 101).map((v, a) => (t[a] + 0.4 * (v - 0.5)) * STEP); }
  /** The regions a place belongs to, as in the shader. */
  region(p) { const f = p.map(v => Math.floor(v / STEP)), all = []; for (let i = 0; i < 8; i++) { const t = [f[0] + (i & 1), f[1] + (i >> 1 & 1), f[2] + (i >> 2)]; all.push([Math.hypot(...this.heart(t).map((v, a) => v - p[a])), t]); } all.sort((a, b) => a[0] - b[0]); return { a: all[0][1], b: all[1][1], w: 0.5 * (1 - ease(0, 26, all[1][0] - all[0][0])) }; }
  webSize(id) { return Math.min(42, 6 + 9 * (1 / (id / 240000 + 1e-5)) ** 0.17); }
  /** One galaxy of the threads as something to visit. */
  islandAt(tile, id) { if (!(id < this.webSet.n)) return null; const k = `${tile}/${id}`; return (this.known ??= new Map()).get(k) ?? (o => { this.known.set(k, o); return o; })(island(tile, id, this.webPoint(tile, id), this.webCrowd[id], this.webSize(id), this.face(tile, id))); }
  /** Its kind and the way it is turned, from the same dice as its small picture. */
  face(tile, id) { const s = this.salt(tile), old = this.roll(id, 4, s) <= (0.12 + 0.6 * this.webCrowd[id]) * here.old, k = this.roll(id, 5, s), z = this.roll(id, 2, s) * 2 - 1, a = this.roll(id, 3, s) * 6.2831853, r = Math.sqrt(1 - z * z); return { kind: old ? k < 0.4 ? 10 : 31 : PICK[Math.floor(k * 64)], pole: [r * Math.cos(a), r * Math.sin(a), z] }; }
  /** A galaxy of the survey, likewise. */
  realObject(i) {
    const r = this.realOf[i]; if (r.o) return r.o; const pc = Math.hypot(...r.p) * 1e6, v = r.p.map(x => x * 1e6 / pc), h = hash(r.id, 1, 2), type = r.kind === 31 ? 'e' : r.kind === 5 ? 'i' : 's', k = KINDS[r.kind] ?? {};
    const ratio = 0.18 + 0.82 * Math.abs(r.n[0] * v[0] + r.n[1] * v[1] + r.n[2] * v[2]);
    return r.o = { kind: 'dso', id: `PGC ${r.id}`, name: '', type, typeName: { e: 'Elliptical galaxy', s: 'Spiral galaxy', i: 'Irregular galaxy' }[type], extra: true, survey: true, mag: null, dim: '', alt: '', v, ra: (Math.atan2(v[1], v[0]) * 57.29577951 + 360) % 360, dec: Math.asin(v[2]) * 57.29577951, real: i, pole: r.n, found: 'the 2MASS Redshift Survey',
      deep: { pc, z: pc / 1e6 * 70 / 299792, r: r.R * 1000, guessed: true, ratio, angle: h % 180, ...k, pitch: (k.pitch ?? 15) * (0.8 + (h >> 8) % 40 / 100), ...(type === 'e' ? { core: 0.06, flat: 0.6 + (h >> 5) % 38 / 100, swarm: 300 } : {}) } };
  }
  /** The nearest galaxy to a place (Mpc from here), and how far. */
  nearestGalaxy(Q) {
    let out = null; if (!this.full || Math.hypot(...Q) > EDGE * 1.1) return null;
    if (here.ours) { let best = -1, near = Infinity; const A = this.realAt; for (let i = 0; i < A.length; i += 3) { const d = (A[i] - Q[0]) ** 2 + (A[i + 1] - Q[1]) ** 2 + (A[i + 2] - Q[2]) ** 2; if (d < near) { near = d; best = i / 3; } } out = { real: best, d: Math.sqrt(near) }; }
    const g = (!here.ours || Math.hypot(...Q) > 60) && this.region(Q); for (const tile of g ? g.w > 0 ? [g.a, g.b] : [g.a] : []) {
      // Looked for in the box as it was before the voids opened, then measured where it stands now.
      const o = this.three(tile, 201), h = this.heart(tile), W = this.webAt, q = this.unsweep(Q, tile).map((v, a) => (v - h[a]) / BOX - o[a]); let id = -1, least = Infinity; for (let i = 0, k = 0; k < W.length; i++, k += 3) { let x = W[k] - q[0], y = W[k + 1] - q[1], z = W[k + 2] - q[2]; x -= Math.round(x); y -= Math.round(y); z -= Math.round(z); const d = x * x + y * y + z * z; if (d < least && this.standsHere(tile, i)) { least = d; id = i; } }
      if (id >= 0) { const p = this.webPoint(tile, id), d = Math.hypot(p[0] - Q[0], p[1] - Q[1], p[2] - Q[2]); if (!out || d < out.d) out = { tile, id, d }; }
    }
    return out;
  }
  /** Simulated galaxies make way for real ones near home: the same throw of the dice as in the shader. */
  standsHere(tile, id) { const p = this.boxPoint(tile, id), home = Math.hypot(...p); if (home > EDGE) return false; const g = this.region(p), mine = g.a.join() === tile.join() ? 1 - g.w : g.b.join() === tile.join() ? g.w : 0; if (this.roll(id, 6, this.salt(tile)) >= mine) return false; if (!here.ours) return true; const x = ease(60, 156, Math.hypot(...this.sweep(p, g.a))); return x >= 1 || this.roll(id, 1, this.salt(tile)) < x; }
  salt([x, y, z]) { return own(Math.imul((x + 64) * 16384 + (y + 64) * 128 + z + 64, 2654435761)); }
  roll(id, k, salt) { let a = (Math.imul(id, 7) + k + salt) >>> 0; a ^= a >>> 15; a = Math.imul(a, 0x2c1b3c6d) >>> 0; a ^= a >>> 12; a = Math.imul(a, 0x297a2d39) >>> 0; a = (a ^ (a >>> 15)) >>> 0; return (a >>> 8) / 16777216; }

  /** Into another universe: nothing of the last one stays. */
  reset() { this.lastCells = ''; this.cells = null; this.grownRows = []; this.made.n = 0; this.known?.clear(); this.key = null; }
  use(p, cam) { const gl = this.gl, u = p.u; gl.useProgram(p.p); gl.uniform3fv(u.uRight, cam.right); gl.uniform3fv(u.uUp, cam.up); gl.uniform3fv(u.uLook, cam.look); gl.uniform2f(u.uTan, ...cam.tan); if (u.uFocal) gl.uniform1f(u.uFocal, cam.focal); if (u.uDpr) gl.uniform1f(u.uDpr, cam.dpr); if (u.uWorld) gl.uniform3ui(u.uWorld, ...here.words); if (u.uWide) gl.uniform1f(u.uWide, here.wide); if (u.uBlur) { const w = cam.was; gl.uniform1f(u.uBlur, w ? w.k : 0); if (w) { gl.uniform1f(u.uMost, p.most ?? 72); gl.uniform3fv(u.uWasR, w.right); gl.uniform3fv(u.uWasU, w.up); gl.uniform3fv(u.uWasL, w.look); gl.uniform3fv(u.uMove, w.move.map(v => v * p.unit)); } } return u; }
  split(u, P) { const hi = P.map(Math.fround); this.gl.uniform3fv(u.uHi, hi); this.gl.uniform3fv(u.uLo, P.map((v, i) => v - hi[i])); }
  /** cam: { P: parsecs from the Sun, right, up, look, tan, focal (css pixels), limit, gone: {star, galaxy}, air, zen, scale: how far out the view is, parsecs } */
  render(cam) {
    const gl = this.gl, { P } = cam, W = this.sky.canvas.width, H = this.sky.canvas.height, home = Math.hypot(...P), Q = P.map(v => v / 1e6), dpr = cam.dpr = this.sky.dpr * (cam.fine ?? 1); this.frame = (this.frame ?? 0) + 1; (this.watch ??= new Watch(gl)).begin();
    const mid = P.map((v, i) => v - CENTER[i]), away = Math.hypot(...mid), high = Math.abs(mid[0] * AXES.UP[0] + mid[1] * AXES.UP[1] + mid[2] * AXES.UP[2]), model = here.ours && this.full ? Math.max(ease(900, 5000, high), ease(RIM, RIM * 1.4, away)) : 0, galaxies = ease(4e3, 1.2e5, home) * 0.85 + 0.15, wide = Math.max(Math.min(home, 6e7), cam.scale ?? 0) / 1e6;
    // How deep a layer of galaxies is brought out, and how many of each box speak for all in it.
    const from = cam.scale ? cam.scale / 1e6 : 0, thick = Math.max(50, Math.min(150, 0.1 * from)), depth = this.depth = [Math.max(from, 20), thick, 0.05 + 0.7 * (1 - ease(4, 40, cam.scale ? cam.scale / 1e6 : wide))], room = 4 * cam.tan[0] * cam.tan[1] * (depth[0] + thick * 0.5) ** 2 * thick * 3, keep = this.keep = Math.max(3e-5, Math.min(1, 1.3e5 * (this.some = this.some ? this.some + (tune.dots - this.some) * 0.06 : tune.dots) / (room * 1.37e-3)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.none);
    // In broad daylight no star shows, so none is drawn.
    if ((cam.night ?? 1) < 0.004) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.watch.end(); return; }
    const host = cam.host && Object.assign(cam.host, { tan: cam.tan, focal: cam.focal, dpr }); let u = this.use(this.back, host ?? cam); gl.uniform2f(u.uSize, W, H); gl.uniform1f(u.uShow, (host ? host.show : here.ours ? 1 - model : 0) * (cam.night ?? 1)); bind(gl, this.back, 'uMap', 0, this.sky.mwTex); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const milkyPx = MILKY.r / Math.max(1, away) * cam.focal, mist = this.full ? ease(70, 520, wide) * (1 - ease(26000, 40000, wide)) : 0; let soft = false;
    if (model > 0.002 && milkyPx > 0.7 || mist > 0) {
      soft = true; const k = Math.min(0.5, Math.sqrt(6e5 * tune.soft ** 2 / (W * H))), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)); if (this.low?.w !== w || this.low?.h !== h) { this.low?.free(); this.low = target(gl, w, h); this.key = null; }
      const key = [...cam.look, ...cam.up, ...P.map(v => v / Math.max(1, away)), Math.log(Math.max(1, home, cam.scale ?? 0))], moved = this.key ? Math.max(...key.map((v, i) => Math.abs(v - this.key[i]))) : 9; this.key = key; const a = moved > 0.012 ? 1 : moved > 1e-7 ? 0.5 : 0.14, look_ = [mist, model, this.full, cam.focal, W, ...here.b.shift, ...here.strand, here.gain].join(); this.calm = moved > 1e-7 || look_ !== this.look_ ? 0 : (this.calm ?? 0) + 1; this.look_ = look_;
      if (this.calm < 50) {      // once the grain has settled and nothing moves, the picture is kept as it is
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.low.fb); gl.viewport(0, 0, w, h);
      if (a >= 1) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } else { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, a); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_CONSTANT_ALPHA); u = this.use(this.lay, cam); bind(gl, this.lay, 'uSrc', 0, this.black); gl.uniform2f(u.uSize, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, a);
      if (model > 0.002 && milkyPx > 0.7) {
        u = this.use(this.milky, cam); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE); gl.uniform3fv(u.uCam, mid.map(v => v / MILKY.r)); gl.uniformMatrix3fv(u.uFrame, false, FRAME); gl.uniform2f(u.uSize, w, h);
        const inside = 0.25 + 0.2 * ease(0.8, 2.2, away / MILKY.r), g = model * inside * (1 - 0.4 * ease(9000, 2500, home)), tone = (T, p, s) => blackbody(T).map(v => Math.pow(v, p) * s * g); gl.uniform3fv(u.uOld, tone(4400, 1.55, 1)); gl.uniform3fv(u.uYoung, tone(19000, 1.35, 1)); gl.uniform3fv(u.uGas, [g, 0.22 * g, 0.3 * g]);
        gl.uniform4f(u.uBulge, OURS.bulge, 0.7, 1, 0.25); gl.uniform1f(u.uDisc, 1); gl.uniform1f(u.uThick, OURS.thick); gl.uniform1f(u.uDust, OURS.dust); gl.uniform1f(u.uTurn, 0); gl.uniform1f(u.uFrameNo, this.frame % 64); bind(gl, this.milky, 'uDiscMap', 0, this.map); bind(gl, this.milky, 'uHeat', 3, this.heat);
        // Only the part of the picture it can reach.
        const f = -(mid[0] * cam.look[0] + mid[1] * cam.look[1] + mid[2] * cam.look[2]); if (away > MILKY.r * 3) { if (f > 0) { const x = -(mid[0] * cam.right[0] + mid[1] * cam.right[1] + mid[2] * cam.right[2]) / f / cam.tan[0], y = -(mid[0] * cam.up[0] + mid[1] * cam.up[1] + mid[2] * cam.up[2]) / f / cam.tan[1], R = milkyPx * 2.2 * k * dpr + 4, x0 = (x + 1) / 2 * w, y0 = (y + 1) / 2 * h, lo = [Math.max(0, Math.floor(x0 - R)), Math.max(0, Math.floor(y0 - R))], hi = [Math.min(w, Math.ceil(x0 + R)), Math.min(h, Math.ceil(y0 + R))]; if (hi[0] > lo[0] && hi[1] > lo[1]) { gl.enable(gl.SCISSOR_TEST); gl.scissor(lo[0], lo[1], hi[0] - lo[0], hi[1] - lo[1]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); } } } else gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (mist > 0) { gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE); this.thread(cam, Q, mist, w, h); }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    if (soft) { u = this.use(this.lay, cam); gl.bindVertexArray(this.none); bind(gl, this.lay, 'uSrc', 0, this.low.tex); gl.uniform2f(u.uSize, W, H); gl.uniform2f(u.uTexel, 1 / this.low.w, 1 / this.low.h); gl.uniform1f(u.uSeed, this.frame % 61); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    // Galaxies. The eye opens as the camera pulls out, so there is always a crowd to see and never a white wall.
    const ref = this.ref = Math.max(9 + 50 * ease(0.15, 1.2, wide), Math.min(9000, wide * 1.05)) * (1 + 2.4 * ease(20, 60, wide) * (1 - ease(20, 90, cam.scale ? cam.scale / 1e6 : wide))); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.discs);
    if (this.full && here.ours) { u = this.use(this.real, cam); this.split(u, Q); gl.uniform1i(u.uDiscs, 0); gl.uniform1f(u.uRef, ref); gl.uniform3fv(u.uDepth, depth); gl.uniform1f(u.uShow, galaxies * (cam.night ?? 1) * (1 - 0.85 * ease(220, 800, wide)) * (1 - ease(1000, 2200, wide))); const g = cam.gone?.galaxy; gl.uniform2f(u.uGone, g && g.real !== undefined ? g.real : -1, g?.fade ?? 1); gl.bindVertexArray(this.realSet.vao); gl.drawArrays(gl.POINTS, 0, Math.ceil(this.realSet.n * Math.min(1, keep + 0.0008))); }
    const g = cam.gone?.galaxy; if (this.full && (wide > 12 || !here.ours) && wide < 3400) {
      u = this.use(this.web, cam); gl.uniform1i(u.uDiscs, 0); gl.uniform1f(u.uRef, ref); gl.uniform1f(u.uShow, (here.ours ? galaxies * ease(12, 60, wide) : 1) * (1 - 0.72 * ease(500, 2200, wide)) * (1 - ease(1800, 3400, wide))); gl.uniform1f(u.uReal, here.ours ? 60 : 0.001); gl.uniform1f(u.uOld, here.old); gl.uniform3fv(u.uDepth, depth); gl.uniform1f(u.uKeep, keep); gl.bindVertexArray(this.webSet.vao);
      this.split(u, Q); gl.uniform2f(u.uGone, g?.tile ? g.id : -1, g?.fade ?? 1); gl.uniform3fv(u.uGoneTile, g?.tile ?? [99, 99, 99]); const list = this.inView(cam, Q, depth); gl.bindBuffer(gl.ARRAY_BUFFER, this.tileBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flat()), gl.DYNAMIC_DRAW); if (list.length) gl.drawArraysInstanced(gl.POINTS, 0, Math.ceil(this.webSet.n * keep), list.length);
    }
    // Past the first light, the others.
    if (this.full && wide > 17000) this.many.draw(cam, P, this.matter, ease(17000, 60000, wide), this.slow);
    // Stars, ours and the ones that fill in for the uncounted.
    if (here.ours && away < RIM * 8 || host) {
      const at = host ? host.P : P; this.grow(at); u = this.use(this.stars, host ?? cam); this.split(u, at); const s = cam.gone?.star; gl.uniform4f(u.uGone, ...(s ? [...s.at.map(Math.fround), s.fade] : [1e9, 0, 0, 1])); gl.uniform4f(u.uHush, ...(cam.hush && !host ? cam.hush : [0, 0, 0, -1])); gl.uniform1f(u.uLim, cam.limit ?? 6.8); gl.uniform1f(u.uShow, (cam.night ?? 1) * (host?.show ?? 1)); gl.uniform1f(u.uTwinkle, cam.twinkle ?? 0); gl.uniform1f(u.uTime, performance.now() / 1000 % 4096); gl.uniform1f(u.uSpike, cam.spike ?? 0.6); gl.uniform3fv(u.uZen, cam.zen ?? [0, 0, 1]); gl.uniform1f(u.uAir, cam.air ?? 0);
      if (!host) { gl.bindVertexArray(this.catalogue.vao); gl.drawArrays(gl.POINTS, 0, this.catalogue.n); } if (this.made.n) { gl.bindVertexArray(this.made.vao); gl.drawArrays(gl.POINTS, 0, this.made.n); }
      }
    // The rocks between the planets. No eye would see one from here; they are brought out as the view draws back.
    const span = Math.max(cam.scale ?? 0, home * 0.35) * AU, rocks = here.ours ? ease(0.012, 0.5, span) * (1 - ease(140, 1100, span)) * (cam.night ?? 1) : 0;
    if (rocks > 0.01) { if (!this.rockSet) this.placeRocks(); else if (this.rockSet.n) { u = this.use(this.rocks, cam); this.split(u, P.map(v => v * AU)); gl.uniform1f(u.uDays, julian(cam.time ?? Date.now()) - 2461200.5); gl.uniform1f(u.uShow, rocks); gl.uniform1f(u.uReach, Math.max(0.6, span)); gl.bindVertexArray(this.rockSet.vao); gl.drawArrays(gl.POINTS, 0, this.rockSet.n); } }
    if (model > 0.002 && milkyPx > 6) { u = this.use(this.lights, cam); gl.uniform3fv(u.uCam, mid.map(v => v / MILKY.r)); gl.uniformMatrix3fv(u.uFrame, false, FRAME); gl.uniform1f(u.uShow, model * 0.8 * ease(6, 60, milkyPx)); gl.bindVertexArray(this.own.vao); gl.drawArrays(gl.POINTS, 0, this.own.n); }
    gl.bindVertexArray(null); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.watch.end();
  }
  /** Copies of the box that reach into both the picture and the layer brought out. */
  inView(cam, Q, [mid, thick]) {
    const R = 275, out = [], lo = mid - thick * 2.2 - R, hi = mid + thick * 2.2 + R, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sx = R * Math.hypot(1, cam.tan[0]), sy = R * Math.hypot(1, cam.tan[1]), c = Q.map(v => Math.round(v / STEP)), n = Math.ceil(hi / STEP) + 1;
    for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) {
      const t = [c[0] + x, c[1] + y, c[2] + z], o = [t[0] * STEP - Q[0], t[1] * STEP - Q[1], t[2] * STEP - Q[2]], d = o[0] * o[0] + o[1] * o[1] + o[2] * o[2]; if (d > hi * hi || lo > 0 && d < lo * lo) continue; const f = dot(o, cam.look); if (f < -R || Math.abs(dot(o, cam.right)) > f * cam.tan[0] + sx || Math.abs(dot(o, cam.up)) > f * cam.tan[1] + sy || Math.hypot(...t) * STEP > EDGE + R) continue; out.push(t);
    }
    return out;
  }
  thread(cam, Q, show, w, h) { const gl = this.gl, u = this.use(this.mist, cam), D = this.depth; gl.uniform3fv(u.uAt, Q); gl.uniform3fv(u.uDepth, D); gl.uniform2f(u.uSize, w, h); gl.uniform1f(u.uShow, show); gl.uniform1f(u.uSeed, this.frame % 61 * 17); gl.uniform1f(u.uFirst, ease(5000, 16000, D[0])); gl.uniform1f(u.uOurs, here.ours ? 1 : 0); gl.uniform1f(u.uGain, here.gain); gl.uniform3fv(u.uStrand, here.strand); gl.uniform3fv(u.uKnot, here.knot); gl.uniform3fv(u.uCool, here.first[0]); gl.uniform3fv(u.uGlow, here.first[1]); gl.uniform3fv(u.uMid, here.first[2]); gl.uniform3fv(u.uShift, here.b.shift); gl.uniform1f(u.uSteps, Math.round(tune.steps * (this.calm ? 1 : 0.7))); gl.uniform1f(u.uFine, Math.max(0, Math.log2(D[0] / cam.focal / 4)));
    gl.bindVertexArray(this.none); [this.matter, this.matterNear].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_3D, t); }); gl.uniform1i(u.uWeb, 0); gl.uniform1i(u.uNear, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}
