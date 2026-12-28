// A neutron star. Light leaving it is bent so hard that part of its far side shows round the edge
// (Beloborodov's formula, 2002), and the sky behind it swings aside. Its magnetic field leans away from the
// axis it spins on, so the two beams leaving its magnetic poles sweep round like a lighthouse.
// Lengths are in the star's own radius.
import { cross, unit } from './engine.js?v=c5f6e576e7';
import { compileAll, bind, FULL_VS, ROUND } from './gpu.js?v=8be80949d0';

// Two passes of one program: the star and the bent sky at full size, and the glow round it, which is soft and costly, smaller.
const FS = glow => `#version 300 es
#define GLOW ${glow}
precision highp float;
uniform vec3 uRight, uUp, uLook, uN, uPole, uMag, uSide, uFront, uZero, uEast;
uniform vec2 uTan, uSize;
uniform float uAlt, uPixel, uTime, uRs, uCap, uFast, uFierce, uBeam, uField, uWhirl, uLean; uniform vec3 uTone;
uniform sampler2D uHeat, uMap, uBack, uFar; uniform float uFars; ${ROUND}
out vec4 o;
const float PI = 3.14159265, REACH = 46.0;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float drift(float x, float k) { float i = floor(x), t = x - i; t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0); return mix(hash(vec2(i, k)), hash(vec2(i + 1.0, k)), t); }
float over(vec3 q, float size, float spread, float at) {      // a flat pattern laid on from three sides
  vec3 w = pow(abs(q), vec3(6.0)); w /= w.x + w.y + w.z; float l = max(0.0, log2(spread * size * 1024.0)), s = 0.0;
  if (w.x > 0.01) s += w.x * textureLod(uHeat, q.yz * size + at, l).r;
  if (w.y > 0.01) s += w.y * textureLod(uHeat, q.zx * size + at + 0.31, l).r;
  if (w.z > 0.01) s += w.z * textureLod(uHeat, q.xy * size + at + 0.67, l).r;
  return s;
}
float cracks(vec3 q, float size, float spread) {
  vec3 w = pow(abs(q), vec3(6.0)); w /= w.x + w.y + w.z; float l = max(0.0, log2(spread * size * 1024.0)), s = 0.0;
  for (int i = 0; i < 3; i++) if (w[i] > 0.02) { vec2 p = i == 0 ? q.yz : i == 1 ? q.zx : q.xy; s += w[i] * smoothstep(0.11, 0.0, textureLod(uMap, p * size + float(i) * 0.37, l).r); }
  return s;
}
// A sheet seen edge on is thicker, but its very edge is only thin air.
float soften(float c) { return 1.7 * c / (c * c + 0.12); }
float sheer(float c) { return 1.3 * c / (c * c + 0.06) * smoothstep(0.0, 0.28, c); }
// One beam: a hollow cone round a faint core, crossed by streams of sparks that wander round the pole.
float cone(float z) { return 0.012 + 0.03 * z + 0.02 * z * z; }        // half-width squared
float beam(vec3 p, vec3 d, float to, float side) {
  float pz = dot(p, uMag) * side, dz = dot(d, uMag) * side, from = 0.0; if (abs(dz) < 1e-5) dz = 1e-5;
  float a = (0.97 - pz) / dz, b = (REACH - pz) / dz; from = max(from, min(a, b)); to = min(to, max(a, b)); if (to <= from) return 0.0;
  vec3 q = p - uMag * pz * side, e = d - uMag * dz * side; float qq = dot(q, q), qe = dot(q, e), ee = dot(e, e), sum = 0.0;
  float S0 = cone(pz), S1 = (0.03 + 0.04 * pz) * dz * 0.5, S2 = 0.02 * dz * dz;
  for (int k = 0; k < 3; k++) {
    float n = 1.0 - 0.27 * float(k), n2 = n * n, A2 = ee - n2 * S2, B2 = qe - n2 * S1, C2 = qq - n2 * S0, D = B2 * B2 - A2 * C2;
    float lo = from, hi = to; if (D <= 0.0) { if (A2 > 0.0) break; } else {
      D = sqrt(D); float t1 = (-B2 - D) / A2, t2 = (-B2 + D) / A2;
      if (A2 > 0.0) { lo = max(lo, t1); hi = min(hi, t2); } else if (dz > 0.0) lo = max(lo, max(t1, t2)); else hi = min(hi, min(t1, t2));
      for (int j = 0; j < 2; j++) {
        float t = j == 0 ? t1 : t2; if (t < from || t > to) continue;
        float z = pz + dz * t, wide = sqrt(cone(z)); vec3 at = q + e * t, face = normalize(at - uMag * side * n2 * (0.015 + 0.02 * z));
        float N = 7.0 - 2.0 * float(k), u = atan(dot(at, uSide), dot(at, uFront)) / (2.0 * PI) * N + uTime * 0.05 * (k == 1 ? -1.0 : 1.0) + side * 0.3, id = floor(u), f = u - id, h = hash(vec2(mod(id, N), float(k) + side * 3.0 + 9.0));
        f += (drift(z * 0.35 - uTime * 0.7, h * 37.0) - 0.5) * 0.5; float flow = 0.65 * drift(z * 0.55 - uTime * (1.6 + h), h * 91.0) + 0.35 * drift(z * 1.9 - uTime * (3.1 + h), h * 53.0), spark = exp(-pow((f - 0.3 - 0.4 * h) / (0.1 + 0.12 * h), 2.0)) * (0.35 + 1.2 * flow * flow) * (0.35 + h);
        sum += (0.025 + 0.8 * spark) * soften(abs(dot(face, d))) * pow(max(z, 1.0), -1.05) * (1.0 - smoothstep(REACH * 0.35, REACH, z)) * (0.8 - 0.18 * float(k)) * 0.5;
      }
    }
    if (hi > lo) { float zm = max(pz + dz * (lo + hi) * 0.5, 1.0), way = min(hi - lo, zm * 1.5); sum += way / sqrt(cone(zm)) * 0.05 * pow(zm, -1.15) * (1.0 - smoothstep(REACH * 0.35, REACH, zm)); }
  }
  return sum;
}
// The closed part of the field. Each surface here is made of every field line that reaches equally far out
// (r = L sin²θ), give or take, for each bundle goes its own way. The ray is followed until it passes through one. Trapped gas glows on them in fibres that run
// along the lines, bundled, broken and never alike; seen edge on a surface is thicker, which draws the arches.
const int SHELLS = 6;
float fibres(float u, float f, float N, float soft) {       // u goes once round; N fibres in all
  float x = u * N, i = floor(x), sum = 0.0;
  for (int k = -1; k < 2; k++) { float id = mod(i + float(k), N), h = hash(vec2(id, f + 3.0)), g = hash(vec2(id, f + 11.0)), d = x - i - float(k) - 0.2 - 0.6 * g, w = 0.06 + 0.2 * h * h + soft * N; sum += h * h * h * (0.06 + 0.2 * h * h) / w * exp(-d * d / (w * w)); }
  return sum * 3.0;
}
vec3 fMag, fSide, fFront; float fRate;      // the frame the field is drawn in, and how fast it is seen to turn
vec2 field(vec3 eye, vec3 d, float to, float jump) {        // x: glow, y: how much of it is hot, near the star
  float b = dot(eye, d), R = 10.0, disc = b * b - dot(eye, eye) + R * R; if (disc <= 0.0) return vec2(0.0);
  float t0 = max(-b - sqrt(disc), 0.0), t1 = min(-b + sqrt(disc), to), near = sqrt(max(dot(eye, eye) - b * b, 0.0)) + 0.5; if (t1 <= t0) return vec2(0.0);
  // Steps are short where the ray passes closest.
  float s0 = asinh((t0 + b) / near), s1 = asinh((t1 + b) / near), was = 0.0, tw = t0; vec2 sum = vec2(0.0); const int N = 44;
  for (int i = 0; i <= N; i++) {
    float t = sinh(mix(s0, s1, float(i) / float(N))) * near - b; vec3 p = eye + d * t; float z = dot(p, fMag), rr = dot(p, p), q = max(rr - z * z, 1e-4), l = 1.5 * log(rr) - log(q);
    // Each bundle reaches a little further or less far than the next, by an amount that changes slowly from shell to shell.
    if (l < 2.9) { float u = atan(dot(p, fSide), dot(p, fFront)) / (2.0 * PI) + 0.5; l -= 0.34 * (drift(u * 4.0 + l * 0.8, 1.0) - 0.5) + 0.17 * (drift(u * 11.0 - l * 1.7, 2.0) - 0.5); }
    if (i > 0 && l != was) {
      float lo = min(l, was), hi = max(l, was); int k0 = max(0, int(ceil((lo - 0.42) / 0.33))), k1 = min(SHELLS - 1, int(floor((hi - 0.42) / 0.33)));
      for (int k = k0; k <= k1; k++) {
        float a = (0.42 + 0.33 * float(k) - was) / (l - was); vec3 at;
        float ta = mix(tw, t, a); at = eye + d * ta; float u, r2 = dot(at, at), h = dot(at, fMag), r = sqrt(r2); if (r < 1.0 || r > R) continue;
        vec3 out_ = at - fMag * h, face = normalize(3.0 * at / r2 - 2.0 * out_ / max(r2 - h * h, 1e-4)); float lat = h / r;
        u = atan(dot(at, fSide), dot(at, fFront)) / (2.0 * PI) + 0.5 + uFierce * lat * (0.1 + 0.05 * float(k)) + (drift(lat * 3.0 + float(k) * 9.0, floor(u * 6.0)) - 0.5) * 0.004;
        float wide = sqrt(max(r2 - h * h, 1e-4)), soft = ta * uPixel / wide * 0.35, f = float(k);
        float turn = u - uTime * (fRate + 0.004) * (1.0 + 0.3 * f); turn -= floor(turn);
        // Whole stretches are empty and others crowded; gas slides along the lines and lights them in passing.
        float crowd = smoothstep(0.25, 0.85, 0.6 * drift(turn * 7.0, f * 3.0) + 0.4 * drift(turn * 19.0, f * 5.0 + 2.0)) * smoothstep(0.0, 0.02, turn) * smoothstep(1.0, 0.98, turn);
        float slide = drift(lat * (3.0 + f) + uTime * (hash(vec2(floor(turn * 23.0), f)) - 0.5) * 1.6, floor(turn * 23.0) + f * 31.0);
        float glow = (0.035 + fibres(turn, f, 74.0 + 26.0 * f, soft) * 0.55 + fibres(turn, f + 40.0, 210.0 + 50.0 * f, soft) * 0.3) * (0.12 + crowd) * (0.3 + 1.1 * slide * slide);
        glow *= sheer(abs(dot(face, d))) * pow(r, -1.6) * exp(-0.18 * f) * smoothstep(1.0, 1.05, r) * smoothstep(0.15, 0.9, ta);
        sum += glow * vec2(1.0, 1.0 / (r2 * r));
      }
    }
    was = l; tw = t;
  }
  return sum;
}
// Turning faster than any eye can follow, everything is spread evenly round the axis it spins on. A beam as wide as w, leaning by a,
// then leaves this much light at an angle th from the axis: its average over a whole turn, worked out exactly.
float swept(float th, float a, float w) { float k = 2.0 / (w * w), x = k * max(sin(th) * sin(a), 0.0); return exp(-k * (1.0 - cos(th - a))) / sqrt(1.0 + 2.0 * PI * x); }
vec2 whirl(vec3 eye, vec3 d, float to) {      // x: beams, y: field
  float b = dot(eye, d), disc = b * b - dot(eye, eye) + REACH * REACH; if (disc <= 0.0) return vec2(0.0);
  float t0 = max(-b - sqrt(disc), 0.0), t1 = min(-b + sqrt(disc), to), near = sqrt(max(dot(eye, eye) - b * b, 0.0)) + 0.4; if (t1 <= t0) return vec2(0.0);
  float s0 = asinh((t0 + b) / near), s1 = asinh((t1 + b) / near), ds = (s1 - s0) / 40.0; vec2 sum = vec2(0.0);
  for (int i = 0; i < 40; i++) {
    float t = sinh(s0 + (float(i) + 0.5) * ds) * near - b, r2, r, c; vec3 p = eye + d * t; r2 = dot(p, p); r = sqrt(r2); if (r < 0.98) continue;
    c = clamp(dot(p, uPole) / r, -1.0, 1.0); float th = acos(c), len = sqrt((t + b) * (t + b) + near * near) * ds, w = sqrt(cone(r)) / r * 0.8;
    float up = swept(th, uLean, w) - 0.45 * swept(th, uLean, w * 0.5), down = swept(PI - th, uLean, w) - 0.45 * swept(PI - th, uLean, w * 0.5);
    // The sparks still stream outward, though not evenly.
    float flow = 0.72 + 0.4 * drift(r * 0.42 - uTime * 1.7, 5.0);
    sum.x += (up + 0.85 * down) * flow * pow(r, -1.5) * (1.0 - smoothstep(REACH * 0.35, REACH, r)) * len / w;
    float cl = cos(uLean), sl = sin(uLean), wide = max(1.0 - c * c * cl * cl - 0.5 * (1.0 - c * c) * sl * sl, 0.04), L = r / wide;
    sum.y += 0.35 * exp(-0.62 * L) * (1.0 - exp(-(r - 0.98) * 6.0)) * pow(r, -1.0) * smoothstep(0.1, 0.9, t) * len;
  }
  sum.x *= 0.34;
  // What streams out of a turning beam trails behind it like water from a sprinkler: each spark keeps going straight while the
  // next leaves a little further round. Those trails lie on the cone the beam sweeps out.
  float pz = dot(eye, uPole), dz = dot(d, uPole), dd = dot(eye, d), ee = dot(eye, eye);
  for (int k = 0; k < 4; k++) {
    float a = uLean + 0.075 * (float(k) - 1.4), cc = cos(a) * cos(a), A = dz * dz - cc, B = pz * dz - cc * dd, C = pz * pz - cc * ee, D = B * B - A * C; if (D <= 0.0 || abs(A) < 1e-6) continue; D = sqrt(D);
    for (int j = 0; j < 2; j++) {
      float t = (-B + (j == 0 ? -D : D)) / A; if (t <= 0.02 || t > to) continue; vec3 p = eye + d * t; float r2 = dot(p, p), r = sqrt(r2); if (r < 1.0 || r > REACH) continue;
      float z = dot(p, uPole); vec3 face = normalize(uPole * z - p * cc); float l = log(r), fk = float(k) + (z > 0.0 ? 0.0 : 9.0);
      float u = atan(dot(p, fSide), dot(p, fFront)) / (2.0 * PI) + 0.5 + l * (0.34 + 0.05 * float(k)) + (drift(l * 5.0, fk) - 0.5) * 0.03 - uTime * (0.42 + 0.07 * float(k)); u -= floor(u);
      float soft = t * uPixel / (r * sin(a)) * 0.35, thick = 1.0 - smoothstep(0.004, 0.03, soft), arm = drift(u * 5.0, fk + 20.0); arm = mix(arm, drift(0.0, fk + 20.0), smoothstep(0.85, 1.0, u)); arm = 0.2 + 1.5 * arm * arm;
      float glow = (0.05 + fibres(u, fk, 34.0, soft) * 0.6 + fibres(u, fk + 50.0, 96.0, soft) * 0.4) * arm * (0.45 + 0.9 * drift(l * 3.5 - uTime * 2.2, floor(u * 34.0) + fk));
      sum.x += glow * sheer(abs(dot(face, d))) * pow(r, -0.95) * (1.0 - smoothstep(REACH * 0.3, REACH, r)) * smoothstep(0.15, 0.9, t) * (k == 0 || k == 3 ? 0.45 : 1.0) * 0.8;
    }
  }
  return sum;
}
void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y), col = vec3(0.0), eye = uN * (1.0 + uAlt);
  float D = 1.0 + uAlt, c = -dot(uN, rd), far = 1e4, cover = 0.0; vec3 x = rd + uN * c; float s = length(x), up = 1.0 - uRs; vec3 e = x / max(s, 1e-9);
  // How wide of the star this light would have passed, had it come from very far away.
  float b = D * s / sqrt(1.0 - uRs / D), most = 1.0 / sqrt(up);
  if (c > 0.0) cover = clamp(0.5 + (most - b) / (D * uPixel * 1.2), 0.0, 1.0);
  if (cover > 0.0) {
    float sa = min(b / most, 1.0), ca = sqrt(1.0 - sa * sa);
    float turn = acos(clamp(1.0 - (1.0 - ca) / up, -1.0, 1.0)) - acos(clamp(1.0 - (1.0 - c) / (1.0 - uRs / D), -1.0, 1.0));
    vec3 n = cos(turn) * uN + sin(turn) * e; far = length(n - eye);
#if !GLOW
    vec3 q = vec3(dot(n, uZero), dot(n, uEast), dot(n, uPole));
    float spread = far * uPixel / max(ca, 0.06), m = dot(n, uMag), pole = acos(clamp(abs(m), 0.0, 1.0));
    float broad = over(q, 0.19, spread, 0.1), mid = over(q, 0.83, spread, 0.4), fine = over(q, 5.1, spread, 0.2), dust = over(q, 37.0, spread, 0.7);
    float heat_ = 0.0, mm = m * m, th = acos(clamp(dot(n, uPole), -1.0, 1.0));
    if (uWhirl > 0.0) {      // the crust blurs into bands: each latitude shows the average of all it carries round
      float l = th * 57.0; broad = mix(broad, 0.3 + 0.3 * drift(l * 0.13, 1.0), uWhirl); mid = mix(mid, 0.3 + 0.34 * drift(l * 0.7, 2.0), uWhirl);
      fine = mix(fine, 0.2 + 0.55 * drift(l * 2.9, 3.0), uWhirl); dust = mix(dust, 0.15 + 0.6 * drift(l * 11.0, 4.0), uWhirl); heat_ = uWhirl * ((mid - 0.47) * 0.4 + (fine - 0.47) * 0.22 + (dust - 0.45) * 0.14); mm = mix(mm, pow(cos(th) * cos(uLean), 2.0) + 0.5 * pow(sin(th) * sin(uLean), 2.0), uWhirl);
    }
    // Heat leaks out along the field: warm at the magnetic poles, cooler round the waist. The crust is glassy smooth, faintly stained.
    float heat = 0.2 + 0.34 * mm + 0.2 * smoothstep(0.2, 0.85, broad * 0.7 + mid * 0.3) + (mid - 0.45) * 0.1 + (fine - 0.45) * 0.08 + heat_;
    // Close in: a crust of iron, split into plates, with grain on every scale the eye can reach.
    float close_ = smoothstep(2.6, 0.5, uAlt) * (1.0 - uWhirl); if (close_ > 0.0) heat = max(heat * (1.0 - 0.5 * close_ * cracks(q, 2.3, spread)) * (1.0 - 0.35 * close_ * cracks(q, 13.0, spread)) + close_ * ((fine - 0.45) * 0.3 + (dust - 0.45) * 0.26 + (over(q, 210.0, spread, 0.9) - 0.45) * 0.2), 0.02);
    // The caps where falling particles strike. No two are the same shape.
    float ragged = pole * (1.0 + (mid - 0.45) * 1.3 + (fine - 0.45) * 0.5) * (m > 0.0 ? 1.0 : 1.35), cap = smoothstep(uCap * 1.15, uCap * 0.45, ragged), ring = exp(-pow((ragged / uCap - 0.95) / 0.3, 2.0));
    heat += (cap * 1.5 + ring * 0.6 + 0.3 * exp(-pole / (uCap * 2.6))) * (1.0 - uWhirl);
    if (uWhirl > 0.0) heat += uWhirl * (2.0 * (swept(th, uLean, uCap) + swept(PI - th, uLean, uCap * 0.75)) + 0.4 * (swept(th, uLean, uCap * 3.0) + swept(PI - th, uLean, uCap * 3.0)));
    if (uFierce > 0.0) { float y = cracks(q, 0.33, spread) * 0.75 + cracks(q, 1.4, spread) * 0.3; heat += uFierce * y * smoothstep(0.38, 0.62, broad + 0.16 * m * m) * (0.9 + 1.2 * drift(uTime * 0.7 + broad * 9.0, 4.0)); }
    // Its spin carries one side toward us at a real share of the speed of light.
    float to = 1.0 / max(1.0 + uFast * dot(cross(uPole, n), rd), 0.3);
    vec3 tone = mix(vec3(0.1, 0.3, 1.0), vec3(0.8, 0.91, 1.0), smoothstep(0.02, 1.0, heat)); tone = pow(tone, vec3(1.0 - 1.4 * (to - 1.0), 1.0, 1.0 + 0.6 * (to - 1.0)));
    col = tone * max(heat, 0.03) * (0.22 + 0.78 * pow(ca, 0.8)) * to * to * to * 1.1;
#endif
  }
#if GLOW
  float to_ = mix(1e4, far, step(0.5, cover)), sum = 0.0; vec2 turned = vec2(0.0);
  if (uWhirl < 1.0) sum = (beam(eye, rd, to_, 1.0) + beam(eye, rd, to_, -1.0)) * (1.0 - uWhirl);
  if (uWhirl > 0.0) {
    // Averaged over a turn, a leaning field is an upright one: only the part along the axis is left.
    fMag = uPole; fSide = normalize(cross(uPole, abs(uPole.z) < 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0))); fFront = cross(fMag, fSide); fRate = 0.3;
    turned = whirl(eye, rd, to_) * uWhirl; sum += turned.x * 0.55; col += uTone * turned.y * uField * 0.5;
    vec2 g = uWhirl < 0.5 ? vec2(0.0) : field(eye, rd, to_, 0.0) * uWhirl * uField * 0.8; col += mix(uTone, vec3(0.75, 0.88, 1.0), clamp(g.y / max(g.x, 1e-5) * 0.8, 0.0, 0.8)) * g.x;
  }
  fMag = uMag; fSide = uSide; fFront = uFront; fRate = 0.0;
  col += (vec3(0.16, 0.42, 1.0) * sum + vec3(0.5, 0.55, 0.6) * sum * sum * 0.3) * uBeam;
  vec2 held = uWhirl >= 0.5 ? vec2(0.0) : field(eye, rd, to_, 0.0) * (1.0 - uWhirl) * uField * (1.0 - 0.5 * smoothstep(0.5, 0.95, abs(dot(uN, uMag))));
  col += mix(uTone, vec3(0.75, 0.88, 1.0), clamp(held.y / max(held.x, 1e-5) * 0.8, 0.0, 0.8)) * held.x;
  o = vec4(min(col, vec3(30.0)), 0.0);
#else
  // The air is a few centimeters deep, so there is no soft edge: only the glare round it.
  float glowAt = max(b - most, 0.0); if (c > 0.0) col += (1.0 - cover) * vec3(0.3, 0.5, 1.0) * (0.1 * exp(-glowAt * 6.0) + 0.008 / (1.0 + glowAt * glowAt * 2.0));
  if (cover >= 1.0) { o = vec4(col, 1.0); return; }
  // The sky behind, bent aside.
  vec3 d = rd; if (c > 0.0) { float r = uRs / max(b, most), off = 2.0 * r + 2.945 * r * r, w = atan(s, c) - off; d = -uN * cos(w) + e * sin(w); }
  vec3 k = vec3(dot(d, uRight), dot(d, uUp), dot(d, uLook)); float side = length(k.xy), th = atan(side, k.z);
  vec2 at = k.xy / max(side, 1e-9) * (th < 1.0 ? tan(th) : 1.5574 + (th - 1.0) * 3.42) / uTan;
  float bent = smoothstep(0.15, 1.2, length((at - v) * uSize * 0.5));
  vec3 back = pow(skyFrom(d, at, texture(uBack, at * 0.5 + 0.5).rgb), vec3(2.2)); back = -log(1.0 - min(back, 0.985)) / 1.35;
  vec2 there = at * 0.5 + 0.5; vec4 lone = uFars > 0.0 && th < 1.5 ? textureLod(uFar, there, 0.0) * step(0.0, min(min(there.x, there.y), min(1.0 - there.x, 1.0 - there.y))) : vec4(0.0); col += (1.0 - cover) * lone.rgb; cover = 1.0 - (1.0 - cover) * (1.0 - clamp(lone.a, 0.0, 1.0));
  o = vec4(col + (1.0 - cover) * bent * back, 1.0 - (1.0 - cover) * (1.0 - bent));
#endif
}`;

export class Neutron {
  static async create(e) { return Object.assign(new Neutron(), { e, budget: 1.7 }, await compileAll(e.gl, { pass: [FULL_VS, FS(0)], glow: [FULL_VS, FS(1)] })); }
  /** axis: what it spins on. lean: how far its magnetic field tips from that, degrees. turn: seconds for one turn, never slowed. fast: its real surface speed as a share of light's. */
  async open({ axis, lean, turn, fast, squeeze, cap, fierce = 0, beam = 1, system }) {
    this.system = system; if (system) { const [{ Worlds }, { Star, squint }] = await Promise.all([import('./worlds.js?v=525ea32a65'), import('./star.js?v=933d9cb5b9')]), w = this.worlds ??= await Worlds.create(this.e), s = this.sun ??= await Star.create(this.e), m = system.lamp; if (m) s.open({ facts: m.facts, seed: m.seed, facing: [1, 0, 0], system }); Object.assign(w, { star: s, squint }); }
    Object.assign(this, { axis, lean: lean * Math.PI / 180, turn, fast, squeeze, cap, fierce, beam, phase: 0 });
    // Past a few turns a second the eye keeps seeing where the beams have been. By ten it sees only the shape they sweep out,
    // and that is drawn whole: flashing it instead would strobe against the screen, and could harm someone.
    const hz = 1 / turn, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, k = Math.max(0, Math.min(1, calm ? (hz - 0.2) / 0.6 : (hz - 1.5) / 7.5)); this.whirl = k * k * (3 - 2 * k);
    this.x = unit(cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); this.y = cross(axis, this.x);
  }
  draw(cam, dt = 0) {
    const e = this.e, gl = e.gl, a = this.phase = (this.phase + dt / this.turn) % 1, w = a * 2 * Math.PI, C = Math.cos(w), S = Math.sin(w), z = this.axis;
    const zero = this.x.map((v, i) => v * C + this.y[i] * S), east = cross(z, zero), mag = z.map((v, i) => v * Math.cos(this.lean) + zero[i] * Math.sin(this.lean)), side = east, front = cross(mag, side);
    e.boil(4); const far = this.system ? e.beyond(() => this.worlds.draw(cam, this.system, null, { star: false, part: 'back' })) : null; gl.bindVertexArray(e.none); gl.disable(gl.BLEND);
    const disc = e.focal / Math.sqrt(cam.alt * (2 + cam.alt)) / Math.sqrt(1 - this.squeeze);
    const lay = P => {
      const u = e.use(P, cam);
      gl.uniform3fv(u.uPole, z); gl.uniform3fv(u.uZero, zero); gl.uniform3fv(u.uEast, east); gl.uniform3fv(u.uMag, mag); gl.uniform3fv(u.uSide, side); gl.uniform3fv(u.uFront, front);
      gl.uniform1f(u.uPixel, 1 / e.focal); gl.uniform1f(u.uRs, this.squeeze); gl.uniform1f(u.uCap, this.cap); gl.uniform1f(u.uFast, this.fast); gl.uniform1f(u.uFierce, this.fierce); gl.uniform1f(u.uBeam, this.beam); gl.uniform1f(u.uWhirl, this.whirl); gl.uniform1f(u.uLean, Math.min(this.lean, Math.PI - this.lean));
      bind(gl, P, 'uHeat', 0, e.gas.temperature); bind(gl, P, 'uMap', 1, e.gas.map.tex); e.lookRound(P); bind(gl, P, 'uBack', 2, e.behind ?? e.black); bind(gl, P, 'uFar', 3, far ?? e.black); gl.uniform1f(u.uFars, far ? 1 : 0);
      gl.uniform1f(u.uField, Math.max(0, Math.min(1, (disc - 4) / 30)) * (this.fierce ? 1 : 0.42)); gl.uniform3fv(u.uTone, this.fierce ? [0.56, 0.36, 1] : [0.2, 0.46, 1]);
      e.full();
    };
    lay(this.pass);
    e.soft(cam, Math.min(1, Math.sqrt(0.5e6 / (e.W * e.H))), () => lay(this.glow), false);
    let marks = []; if (this.system) { e.toHdr(); this.worlds.draw(cam, this.system, null, { star: false, part: 'front' }); marks = this.worlds.marks; }
    return { marks, disc, tint: [0.7, 0.82, 1], bloom: 0.55, exposure: 1 };
  }
}
