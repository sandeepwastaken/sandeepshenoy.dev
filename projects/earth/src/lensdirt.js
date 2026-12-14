// Procedural window/lens grime, rendered once on the GPU into a square mipmapped texture.
//
// Modelled on what dirty glass actually carries, which is mostly clean glass with sparse,
// distinct things on it — never a uniform texture:
//   • a handful of oily smears: irregular wobbly outlines, brushed streaks inside
//   • a few partial fingerprints: broken ridge whorls, partly pressed flat
//   • wipe marks: bundles of thin, faint, slightly wavering arcs left by a cloth
//   • dust: hundreds of specks of every size, none of them a clean disc, plus a few fibres
// It only shows where light hits it (the composite lights it from the Sun and the scene).
//   R  scattering density of the grime (0 clean … 1 heavy)
//   G  sensor dust: faint dark shadows at small apertures
//   B  smear coverage, softened — modulates the out-of-focus veil
//   A  wipe-mark orientation, 0..1 ↔ 0..π (scratches diffract light perpendicular to it)
// Everything is seeded so the same grime is there on every visit.

export const LENS_DIRT_FRAG = /* glsl */ `
varying vec2 vUv;
const float TAU = 6.28318530718;

float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 h22(vec2 p) { return vec2(h21(p), h21(p + 19.19)); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8) * 2.02;
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vn(p); p = ROT * p + 7.3; a *= 0.5; }
  return s / 0.969;
}
mat2 rot(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

// One dust speck per grid cell (with probability prob): irregular outline, soft edge.
float specks(vec2 p, float cells, float prob, float rMin, float rMax, float seed) {
  vec2 g = p * cells, cell = floor(g);
  float s = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = cell + vec2(i, j);
    if (h21(c + seed) > prob) continue;
    vec2 o = g - c - (0.15 + 0.7 * h22(c + seed * 1.3));
    float k = h21(c + seed + 5.0);
    float rad = mix(rMin, rMax, k * k * k);                       // mostly small, a few big
    o = rot(h21(c + seed + 9.0) * TAU) * o;
    o.x *= 1.0 + 0.8 * h21(c + seed + 11.0);                      // elongated
    float len = length(o);
    vec2 dir = o / max(len, 1e-5);
    float wob = 1.0 + 0.45 * (vn(dir * 2.3 + c * 3.1) - 0.5) + 0.2 * (vn(dir * 6.0 + c) - 0.5);
    float d = len / (rad * wob);
    float soft = mix(0.25, 0.7, h21(c + seed + 13.0));            // some crisp, some hazy
    s += (1.0 - smoothstep(1.0 - soft, 1.0, d)) * mix(0.25, 0.8, h21(c + seed + 17.0));
  }
  return s;
}

void main() {
  vec2 p = vUv;
  float R = 0.0, cover = 0.0;
  float angSum = 0.0, angW = 0.0;

  // ── Oily smears
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 c = vec2(h11(fi * 7.3 + 1.0), h11(fi * 3.9 + 2.0)) * 1.1 - 0.05;
    float th = h11(fi + 20.0) * TAU;
    vec2 q = rot(th) * (p - c);
    vec2 ext = vec2(0.07 + 0.12 * h11(fi + 30.0), 0.045 + 0.06 * h11(fi + 40.0));
    vec2 qw = q + 0.04 * (vec2(fbm(p * 5.0 + fi * 3.0), fbm(p * 5.0 + fi * 3.0 + 9.0)) - 0.5);  // irregular outline
    float e = length(qw / ext) + 0.9 * (fbm(p * 4.0 + fi * 13.0) - 0.5);
    float mask = (1.0 - smoothstep(0.15, 1.05, e)) * (0.55 + 0.45 * fbm(p * 11.0 + fi * 5.0));
    if (mask <= 0.0) continue;
    vec2 sdir = rot(th + 0.3 * (h11(fi + 50.0) - 0.5)) * vec2(1.0, 0.0);
    float stri = 0.0;                                             // brushed streaks along sdir
    for (int k = 0; k < 16; k++) {
      float t = (float(k) - 7.5) * 0.004;
      stri += vn((p + sdir * t) * 380.0 + fi * 17.0);
    }
    stri = clamp(0.5 + (stri / 16.0 - 0.5) * 2.5, 0.0, 1.0);
    float drag = 0.6 + 0.4 * vn(vec2(dot(p, vec2(-sdir.y, sdir.x)) * 70.0, fi * 9.0));  // finger drag bands
    float amt = mix(0.1, 0.3, h11(fi + 60.0));
    R += mask * amt * (0.35 + 0.65 * stri) * drag;
    cover += mask * amt * 2.0;
  }

  // ── Partial fingerprints
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 c = mix(vec2(0.1), vec2(0.9), vec2(h11(fi * 5.1 + 3.0), h11(fi * 2.7 + 8.0)));
    vec2 q = rot(h11(fi + 70.0) * TAU) * (p - c);
    float sz = 0.035 + 0.02 * h11(fi + 80.0);
    q /= vec2(sz, sz * 1.4);
    float e = length(q + 0.12 * (vec2(vn(q * 2.0 + fi), vn(q * 2.0 + fi + 4.0)) - 0.5));
    float mask = (1.0 - smoothstep(0.3, 1.1, e + 0.45 * (fbm(q * 1.2 + fi) - 0.5)))
               * smoothstep(-0.9, 0.3, q.x + 0.4 * (vn(q * 1.5 + fi * 3.0) - 0.5));   // partial print
    if (mask <= 0.0) continue;
    float ridge = smoothstep(0.3, 0.7, 0.5 + 0.5 * sin((e * 24.0 + 2.0 * fbm(q * 3.0 + fi)) * 3.14159));
    ridge *= smoothstep(0.3, 0.55, vn(q * 16.0 + fi));            // broken ridges
    float pressed = smoothstep(0.4, 0.75, fbm(q * 0.8 + fi * 7.0));
    R += mask * mix(0.08 + 0.22 * ridge, 0.16, pressed);
    cover += mask * 0.5;
  }

  // ── Wipe-mark bundles: thin wavering arcs around a pivot off the glass
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 piv = vec2(h11(fi + 90.0), h11(fi + 91.0)) * 2.4 - 0.7;
    vec2 d = p - piv;
    float r = length(d);
    vec2 dir = d / max(r, 1e-5);
    float r0 = length(vec2(0.5) - piv) + (h11(fi + 92.0) - 0.5) * 0.3;
    float band = exp(-pow((r - r0) / (0.05 + 0.05 * h11(fi + 93.0)), 2.0));
    float along = smoothstep(0.35, 0.6, fbm(dir * 3.0 + fi * 11.0));
    float rr = r + 0.012 * (vn(dir * 5.0 + fi) - 0.5) + 0.004 * (vn(dir * 23.0 + fi * 2.0) - 0.5);  // waver
    float idx = floor(rr * 520.0);
    float keep = step(0.8, h11(idx + fi * 100.0));                // sparse, irregular spacing
    float line = exp(-pow((fract(rr * 520.0) - 0.5) / 0.14, 2.0));
    float dash = smoothstep(0.45, 0.7, vn(dir * (20.0 + 30.0 * h11(idx)) + idx * 3.7));      // broken strokes
    float m = band * along;
    R += m * keep * line * dash * mix(0.05, 0.2, h11(idx * 1.7 + fi));
    float ta = atan(dir.x, -dir.y);
    angSum += (ta < 0.0 ? ta + 3.14159265 : ta) * m; angW += m;
  }

  // ── Dust: many tiny specks, fewer small ones, a handful of larger irregular blotches
  R += 0.55 * specks(p, 170.0, 0.32, 0.06, 0.22, 1.0);
  R += 0.45 * specks(p, 55.0, 0.14, 0.05, 0.2, 2.0);
  R += 0.3 * specks(p, 14.0, 0.18, 0.04, 0.16, 3.0);

  // ── Fibres: a couple of thin curved hairs
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 a = vec2(h11(fi + 110.0), h11(fi + 111.0)) * 0.8 + 0.1;
    float ang = h11(fi + 112.0) * TAU, bend = (h11(fi + 113.0) - 0.5) * 6.0;
    float dmin = 1e9;
    vec2 pt = a;
    for (int k = 0; k < 24; k++) {
      float t = float(k) / 23.0;
      vec2 nxt = pt + vec2(cos(ang + bend * t), sin(ang + bend * t)) * 0.0035;
      vec2 ab = nxt - pt, ap = p - pt;
      float h = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
      dmin = min(dmin, length(ap - ab * h));
      pt = nxt;
    }
    R += 0.35 * exp(-pow(dmin / 0.0006, 2.0));
  }

  R = clamp(R + 0.02 * fbm(p * 30.0), 0.0, 1.0);

  // ── Sensor dust: a handful of soft, irregular dark blobs.
  float dust = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    vec2 c = vec2(h11(fi * 4.1 + 0.7), h11(fi * 6.3 + 1.9));
    vec2 d = (p - c) / (0.006 + 0.012 * h11(fi + 40.0));
    float dd = length(d) + 0.35 * (vn(d * 1.8 + fi) - 0.5);
    dust += (1.0 - smoothstep(0.45, 1.0, dd)) * (0.3 + 0.6 * h11(fi + 50.0));
  }

  float ang = angW > 1e-3 ? angSum / angW / 3.14159265 : fbm(p * 1.3);
  gl_FragColor = vec4(R, clamp(dust, 0.0, 1.0), clamp(cover, 0.0, 1.0), ang);
}`;
