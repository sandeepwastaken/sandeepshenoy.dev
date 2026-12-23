// A black hole. Every ray of light is followed backwards through curved, turning space (Kerr's
// solution, 1963), so the shadow, its flattened side, the ring of light, the lopsided glow, the
// doubled stars and the color shifts all come from the same physics, and from that hole's own
// spin and tilt. Outside the shader, lengths are in Schwarzschild radii (twice the mass).
import { cross, unit } from './engine.js?v=f01916226a';
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';

const STEPS = 84;

const FS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook, uN, uAxis;
uniform vec2 uTan, uSize;
uniform float uHigh, uTrap, uLit, uR0, uSpin, uTime, uHot, uInner, uOuter, uFocal, uGain, uPuffy, uThin, uRadio, uJet;
uniform sampler2D uBack, uHeat, uMap, uCrowd; uniform vec2 uSlide; uniform float uAll, uGrow, uStars;
out vec4 o;
const float PI = 3.14159265, REACH = 420.0;
uniform vec3 uSide, uFront, uJetTone;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 blackbody(float T) {      // Planck's law at three wavelengths, absolute brightness kept
  vec3 x = 14388.0 / (vec3(0.61, 0.54, 0.455) * T);
  return vec3(1.18, 2.17, 5.13) / (exp(min(x, 60.0)) - 1.0);
}
float FOOT;      // how much of the pattern one pixel covers; finer than that is only grain
// Gas carried round, the inside fastest. Two copies take turns so that the winding never runs away.
float foot(float size, float reps) { return max(0.0, log2(FOOT * size * reps)); }
vec2 swirl(float r, float a, float omega, bool fine) {
  FOOT = uR0 / uFocal / r * 0.8; float big = float(textureSize(uHeat, 0).x), map = float(textureSize(uMap, 0).x);
  vec2 s = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    float c = uTime / 9.0 + float(i) * 0.5, t = (fract(c) - 0.5) * 9.0, turn = floor(c) * 0.37, share = 1.0 - abs(fract(c) * 2.0 - 1.0);
    vec2 q = vec2((a - omega * t * 5.0) / (2.0 * PI) + turn, log(r) * 1.1 + turn * 1.7);
    vec4 m = fine ? textureLod(uMap, q * vec2(1.0, 3.0), foot(map, 3.0)) : vec4(0.0);
    float broad = textureLod(uHeat, q * vec2(1.0, 2.0), foot(big, 2.0)).r;
    s += share * vec2(fine ? broad * 0.55 + textureLod(uHeat, q * vec2(3.0, 9.0) + 0.3, foot(big, 9.0)).r * 0.45 : broad, m.g * smoothstep(0.0, 0.25, m.r));
  }
  return s;
}
// One geodesic of a spinning hole (Kerr, mass 1). w = 1/r and m = cos(latitude from the pole) obey
// polynomials, which the light's energy, spin about the axis (L) and Carter's constant fix for good.
float A, L, K, Q;
vec2 bend(float w, float m) {
  float w2 = w * w, k = A * A - A * L, p = 1.0 + k * w2;
  return vec2(2.0 * p * k * w - K * (w - 3.0 * w2 + 2.0 * A * A * w2 * w), m * (A * A - L * L - Q) - 2.0 * A * A * m * m * m);
}
// Turning round the axis: the part space itself adds, and the part any orbit has. The second is
// taken as an arc of a great circle, so a ray may pass right over the pole.
float drag(float w) { float w2 = w * w; return A * (1.0 + (A * A - A * L) * w2) / (1.0 - 2.0 * w + A * A * w2) - A; }
float arc(float m, float dm, float h) {
  float s2 = max(1.0 - m * m, 1e-7), J = sqrt((dm * dm + L * L) / s2) + 1e-9, t = sin(J * h) / J;
  return -atan(L * t, s2 * cos(J * h) - m * dm * t);
}

float blackT(float r) { return uHot * pow(uInner / r, 0.75) * pow(max(1.0 - sqrt(uInner / r) * 0.985, 0.0), 0.25) * 2.05; }
// The jets: one from each pole. Magnetic field lines, wound up by the spinning hole, fling gas out along them,
// so what shines is a hollow, widening tube of twisted strands. Out there space is all but flat, and each ray is
// followed as two straight pieces, before and after it swings past the hole. x: strands, y: the white-hot root.
float spread(float z) { return 0.22 + 0.3 * z + 0.0009 * z * z; }      // half-width squared: near a parabola, as M87's is
// A number that wanders smoothly along the jet.
float drift(float x, float k) { float i = floor(x), t = x - i; t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0); return mix(hash(vec2(i, k)), hash(vec2(i + 1.0, k)), t); }
float strands(vec3 at, float z, float n, float wide, float side, int shell) {
  float N = shell == 0 ? 3.0 : shell == 1 ? 3.0 : 2.0, hand = shell == 1 ? -1.0 : 1.0, s = float(shell), lz = log(z + 4.0);
  // Nothing in it is even: every strand wanders, swells, frays and goes out in places of its own.
  float roam = drift(lz * 1.7 - uTime * 0.05, s * 5.0 + side * 2.0) - 0.5;
  float u = atan(dot(at, uSide), dot(at, uFront)) / (2.0 * PI) * N + side * hand * (lz * (1.25 + 0.3 * s) - uTime * 0.1) + roam * 1.1, sum = 0.0;
  for (int k = -1; k < 2; k++) {
    float id = floor(u) + float(k), e = mod(id, N) + s * 7.0 + side * 31.0, a = hash(vec2(e, 3.7)), b = hash(vec2(e, 9.1));
    float d = (u - id - 0.2 - 0.6 * a) / N * 2.0 * PI * n * wide * (a > 0.5 ? 1.0 : -1.0);
    float life = 0.6 * drift(lz * 2.6 - uTime * 0.22, e) + 0.4 * drift(lz * 6.1 - uTime * 0.5, e + 50.0); d += (drift(lz * 3.3 - uTime * 0.13, e + 90.0) - 0.5) * wide * n * 0.55; float w = wide * (0.03 + 0.11 * b) * (0.5 + 1.3 * life);
    // Each is a sheet seen edge on: crisp along one side, smoke down the other.
    sum += (d < 0.0 ? exp(-d * d / (w * w * 0.05)) : 0.62 * exp(-d / w) + 0.38 * exp(-d * d / (w * w * 0.05))) * (0.25 + 0.75 * a) * smoothstep(0.18, 0.7, life);
  }
  return sum;
}
vec2 beam(vec3 p, vec3 d, float hush, float to, float side) {      // hush: strands nearer than this to the eye melt away
  float from = 0.0;
  float pz = dot(p, uAxis) * side, dz = dot(d, uAxis) * side; if (abs(dz) < 1e-5) dz = 1e-5;
  float a = (1.0 - pz) / dz, b = (REACH - pz) / dz; from = max(from, min(a, b)); to = min(to, max(a, b)); if (to <= from) return vec2(0.0);
  vec3 q = p - uAxis * pz * side, e = d - uAxis * dz * side;
  float qq = dot(q, q), qe = dot(q, e), ee = dot(e, e), S0 = spread(pz), S1 = (0.3 + 0.0018 * pz) * dz * 0.5, S2 = 0.0009 * dz * dz; vec2 sum = vec2(0.0);
  for (int k = 0; k < 3; k++) {
    float n = 1.0 - 0.24 * float(k), n2 = n * n, A2 = ee - n2 * S2, B2 = qe - n2 * S1, C2 = qq - n2 * S0, D = B2 * B2 - A2 * C2; if (D <= 0.0) { if (A2 > 0.0) break; continue; }
    D = sqrt(D);
    for (int j = 0; j < 2; j++) {
      float t = (-B2 + (j == 0 ? -D : D)) / A2; if (t < from || t > to) continue;
      float z = pz + dz * t, wide = sqrt(spread(max(z, 0.0))); vec3 at = q + e * t;
      vec3 face = normalize(at - uAxis * side * n2 * (0.15 + 0.0009 * z));                 // seen edge on, a sheet is thicker
      float thick = min(1.0 / max(abs(dot(face, d)), 0.05), 3.2), rise = smoothstep(1.0, 6.0, z), old = (1.0 - smoothstep(REACH * 0.12, REACH, z)) / (1.0 + z / 38.0);
      sum.x += (strands(at, z, n, wide, side, k) + 0.016) * thick * rise * old * (1.0 - 0.18 * float(k)) * (hush > 0.0 ? smoothstep(hush * 0.25, hush, t) : 1.0);
    }
  }
  // Its root, where the gas is densest: a drawn-out bead of light.
  vec3 f = vec3(1.0 / 1.05), c0 = q * f.x, c1 = e * f.x; float h0_ = (pz - 9.5) / 4.6, h1_ = dz / 4.6;
  float aa = dot(c1, c1) + h1_ * h1_, bb = dot(c0, c1) + h0_ * h1_, cc = dot(c0, c0) + h0_ * h0_, tm = -bb / aa;
  sum.y = exp(-(cc - bb * bb / aa) * 2.0) * smoothstep(-2.0, 2.0, (tm - from) * sqrt(aa)) * smoothstep(-2.0, 2.0, (to - tm) * sqrt(aa));
  return sum;
}

void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y);
  A = uSpin;
  float r0 = uR0, m0 = clamp(dot(uN, uAxis), -0.99995, 0.99995), s0 = sqrt(1.0 - m0 * m0);
  vec3 ePhi = normalize(cross(uAxis, uN)), eTheta = cross(ePhi, uN), e1 = normalize(uN - uAxis * m0);
  // The camera hovers, turning with space itself; its measurements fix the light's constants.
  float sig = r0 * r0 + A * A * m0 * m0, del = r0 * r0 - 2.0 * r0 + A * A, big = (r0 * r0 + A * A) * (r0 * r0 + A * A) - A * A * del * s0 * s0;
  float omega = 2.0 * A * r0 / big, lapse = sqrt(sig * del / big), around = sqrt(big / sig) * s0;
  vec3 k = -rd;
  float pPhi = around * dot(k, ePhi), E = lapse + omega * pPhi;
  L = pPhi / E;
  float pT = sqrt(sig) * dot(k, eTheta) / E, pR = sqrt(sig * del) * dot(k, uN) / E;
  Q = pT * pT + m0 * m0 * (L * L / (s0 * s0) - A * A);
  K = (L - A) * (L - A) + Q;
  float mine = E;        // light of unit energy far away, as the camera sees it: 1 / E
  float w = 1.0 / r0, m = m0, dw = pR * w * w, dm = s0 * pT, phi = 0.0;   // traced backwards in time
  // Rays that pass wide hardly bend, and need fewer, longer steps.
  float h0 = mix(0.105, 0.25, smoothstep(9.0, 34.0, sqrt(max(K, 0.0)))) / sqrt(max(K, 0.0) + 3.0), hole = 1.0 / (1.0 + sqrt(1.0 - A * A));
  vec3 col = vec3(0.0); float left = 1.0; bool gone = false, out1 = false;
  float jump = hash(gl_FragCoord.xy) ;
  for (int i = 0; i < ${STEPS}; i++) {
    float h = h0 * (i < 2 && uPuffy > 0.0 && uThin == 0.0 ? 0.3 + 0.7 * jump : 1.0);
    vec2 a1 = bend(w, m);
    float w2 = w + 0.5 * h * dw, m2 = m + 0.5 * h * dm; vec2 v2 = vec2(dw, dm) + 0.5 * h * a1, a2 = bend(w2, m2);
    float w3 = w + 0.5 * h * v2.x, m3 = m + 0.5 * h * v2.y; vec2 v3 = vec2(dw, dm) + 0.5 * h * a2, a3 = bend(w3, m3);
    float w4 = w + h * v3.x, m4 = m + h * v3.y; vec2 v4 = vec2(dw, dm) + h * a3, a4 = bend(w4, m4);
    float nw = w + h / 6.0 * (dw + 2.0 * v2.x + 2.0 * v3.x + v4.x), nm = m + h / 6.0 * (dm + 2.0 * v2.y + 2.0 * v3.y + v4.y);
    vec2 nd = vec2(dw, dm) + h / 6.0 * (a1 + 2.0 * a2 + 2.0 * a3 + a4);
    float np = phi + arc(m, dm, h) - h / 6.0 * (drag(w) + 4.0 * drag(w2) + drag(min(w4, hole * 0.999)));
    if (uLit > 0.5 && left > 0.004) {
      // The disc has depth: a flared, lumpy layer that is walked through, not a sheet. It glows from inside, cooler on top.
      if (uThin > 0.0 && (m * nm < 0.0 || min(abs(m), abs(nm)) < uHigh * 2.2)) {
        float top = uHigh * 2.2, dm_ = nm - m, ta = 0.0, tb = 1.0;
        if (abs(dm_) > 1e-6) { float q1 = (-top - m) / dm_, q2 = (top - m) / dm_; ta = clamp(min(q1, q2), 0.0, 1.0); tb = clamp(max(q1, q2), 0.0, 1.0); }
        float cw = mix(w, nw, 0.5 * (ta + tb)), r = 1.0 / max(cw, 1e-6);
        if (tb > ta && cw > 0.0 && r > uInner * 0.98 && r < uOuter) {
          float sr = r * sqrt(r), om = 1.0 / (sr + A), ut = (1.0 + A / sr) / sqrt(max(1.0 - 3.0 / r + 2.0 * A / sr, 1e-3));
          float g = 1.0 / (ut * (1.0 - om * L) * mine), heat = blackT(r);
          vec2 s = swirl(r, mix(phi, np, 0.5 * (ta + tb)), om, true);
          float dw_ = (nw - w) / cw, da = np - phi, way = sqrt(dw_ * dw_ + dm_ * dm_ + da * da) * (tb - ta);
          // Swells that face the bright middle catch its light; the far sides of them do not.
          float relief = clamp(1.0 + 3.6 * (swirl(r * 1.04, phi, om, false).x - swirl(r * 0.9, phi, om, false).x), 0.45, 1.8);
          int n = m * nm < 0.0 ? 3 : 2; float each = way / float(n) / uHigh;
          for (int j = 0; j < n && left > 0.01; j++) {
            float t = mix(ta, tb, (float(j) + 0.36 + 0.28 * jump) / float(n)), mm = mix(m, nm, t), rr = 1.0 / max(mix(w, nw, t), 1e-6);
            float b = swirl(rr, mix(phi, np, t) + mm * 2.0, om, false).x;
            float tall = uHigh * (0.35 + 1.25 * smoothstep(0.25, 0.75, b)) * (0.35 + 0.65 * smoothstep(uInner, uInner * 2.6, rr)), y = mm / tall;
            float edge = smoothstep(uInner, uInner * 1.1, rr) * (1.0 - smoothstep(uOuter * 0.5, uOuter, rr + (b - 0.5) * uOuter * 0.4));
            float cover = 1.0 - exp(-exp(-y * y * 1.6) * edge * (0.45 + 0.9 * s.y) * each * 1.7 * uThin);
            float lit = max(0.18 + 1.5 * (s.x - 0.25) + 1.1 * (b - 0.3) + 0.55 * s.y, 0.04) * (0.72 + 0.28 * exp(-y * y)) * relief;
            vec3 glow = blackbody(heat * g * (0.86 + 0.28 * s.x) * (1.0 - 0.05 * min(y * y, 2.0))) * uGain;
            // The bright side outshines the far one hundreds of times over. An eye evens that out, and so does this.
            col += left * cover * glow * pow(max(dot(glow, vec3(0.3, 0.5, 0.2)), 1e-5), -0.42) * lit * 0.8;
            left *= 1.0 - cover;
          }
        }
      }
      if (uPuffy > 0.0 && (i & 1) == 0 && w > 0.036 && abs(m) < 0.95) {                 // thin hot gas filling the space around: glows, hides nothing
        float r = 1.0 / w, sr = r * sqrt(r), z = m / 0.42, thick = exp(-0.5 * z * z) * pow(r, -1.4) * smoothstep(24.0, 6.0, r); if (thick > 0.0012) {
        float in1 = smoothstep(uInner * 1.25, uInner * 0.8, r), om = mix(1.0 / (sr + A), 2.0 * A / (r * r * r + A * A * r + 2.0 * A * A), in1);
        float gc = sqrt(max(1.0 - 3.0 / r + 2.0 * A / sr, 0.02)) / (1.0 + A / sr), gz = sqrt(max(1.0 - 2.0 * w + A * A * w * w, 0.0));
        float g = mix(gc, gz, in1) / max((1.0 - om * L) * mine, 0.05);
        vec2 s = swirl(r, phi + m * 1.3, om, false);
        float j = thick * w * w * (0.1 + 3.4 * s.x * s.x * s.x) * g * g * g;
        vec3 tone = uRadio > 0.5 ? mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.72, 0.32), clamp(j * r * 2.4, 0.0, 1.0)) : vec3(0.72, 0.82, 1.0);
        col += left * tone * j * h * r * r * uPuffy * 48.0; }
      }
    }
    // Below the last orbit light can keep, whatever falls inward never comes back.
    if (nw >= hole * 0.985 || nw != nw || nw > uTrap && nd.x > 0.0) { gone = true; break; }
    if (nw <= 0.0) { float t = w / (w - nw); phi = mix(phi, np, t); m = mix(m, nm, t); out1 = true; break; }
    w = nw; m = clamp(nm, -0.99999, 0.99999); dw = nd.x; dm = nd.y; phi = np;
  }
  vec3 d = rd;
  if (out1) d = uAxis * m + (e1 * cos(phi) + ePhi * sin(phi)) * sqrt(max(1.0 - m * m, 0.0));
  if (uJet > 0.0) {
    // A turning hole drags its own shadow sideways; the light from the jets' roots is carried along with it.
    vec3 p = uN * r0, aside = ePhi * -1.75 * A * s0; float near = max(-dot(p, rd), 0.0), mine_ = m0 >= 0.0 ? 1.0 : -1.0; vec3 turnAt = p + rd * near + aside; p += aside;
    // It shines most toward where it flies: the nearer beam is the brighter one.
    float far = pow((1.0 - 0.35 * abs(m0)) / (1.0 + 0.35 * abs(m0)), 2.0); vec2 sum = beam(p, rd, r0 * 0.75, near, mine_) + left * far * beam(p, rd, r0 * 0.75, near, -mine_);
    if (out1) sum += left * (beam(turnAt, d, 0.0, 1e4, mine_) + far * beam(turnAt, d, 0.0, 1e4, -mine_));
    col += uJet * (uJetTone * sum.x + vec3(0.5, 0.6, 0.85) * sum.x * sum.x * 0.22 + vec3(1.5, 1.6, 2.0) * sum.y * 0.6);
  }
  col = min(col, vec3(40.0));
  if (!out1) { o = vec4(col, 1.0); return; }
  // Where that ray would have met the picture of the sky behind. Unbent light lands on its own pixel.
  vec3 e = vec3(dot(d, uRight), dot(d, uUp), dot(d, uLook)); float side = length(e.xy), th = atan(side, e.z);
  vec2 at = e.xy / max(side, 1e-9) * (th < 1.0 ? tan(th) : 1.5574 + (th - 1.0) * 3.42) / uTan, moved = (at - v) * uSize * 0.5;
  float bent = max(uAll, smoothstep(0.15, 1.2, length(moved)));
  vec2 from = at * 0.5 + uSlide;
  // Falling into a galaxy's core, its picture swells until single stars come out of the glow.
  vec3 back = pow(texture(uBack, from / uGrow + 0.5).rgb, vec3(2.2)); if (uStars > 0.0) back = mix(back, pow(texture(uCrowd, from + 0.5).rgb, vec3(2.2)), uStars); back = -log(1.0 - min(back, 0.985)) / 1.35;
  // Light falling toward the camera arrives bluer and brighter the deeper the camera sits.
  float up = clamp(1.0 / mine, 0.2, 6.0);
  o = vec4(col + left * bent * min(back * pow(vec3(up), vec3(2.0, 3.0, 4.0)), vec3(40.0)), 1.0 - left * (1.0 - bent));
}`;

/** The smallest steady orbit, in units of the mass (Bardeen, Press & Teukolsky 1972). */
export function innermost(a) {
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a)), z2 = Math.sqrt(3 * a * a + z1 * z1);
  return 3 + z2 - Math.sign(a || 1) * Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
}

export class Hole {
  static async create(engine) {
    return Object.assign(new Hole(), { e: engine }, await compileAll(engine.gl, { pass: [FULL_VS, FS] }));
  }
  /** spin: 0 to 1. thin, puffy, jet: how much of each kind of gas. hot: the disc's peak, K. gap: where the disc ends inside, in masses. */
  open({ at, spin = 0, thin = 0, puffy = 0, jet = 0, radio, hot = 9000, gap, outer = 34, high = 0.085, axis }) {
    Object.assign(this, { at, spin: Math.min(0.998, spin), thin, puffy, jet, radio, hot, outer, high, axis }); this.budget = puffy ? 1.3 : thin || jet ? 1.6 : 2.4;
    this.inner = gap ?? innermost(this.spin);
  }

  draw(cam) {
    const e = this.e, gl = e.gl, r0 = Math.max(1.02, cam.alt + 1), lit = this.thin || this.puffy || this.jet;
    // How wide the dark disc looks (Synge, 1966).
    const sin = Math.min(1, 1.5 * Math.sqrt(3) * Math.sqrt(1 - 1 / r0) / r0), shadow = e.focal * Math.tan(Math.min(r0 < 1.5 ? 1.5 : Math.asin(sin), 1.5));
    if (lit && shadow > 1) e.boil(3);
    const u = e.use(this.pass, cam);
    gl.uniform3fv(u.uAxis, this.axis); gl.uniform1f(u.uR0, 2 * r0); gl.uniform1f(u.uSpin, this.spin); gl.uniform1f(u.uAll, cam.held ? 1 : 0); gl.uniform2fv(u.uSlide, cam.slide ?? [0, 0]);
    const grow = cam.grow ?? 1; gl.uniform1f(u.uGrow, grow); gl.uniform1f(u.uStars, cam.held ? Math.min(1, Math.max(0, (grow - 2) / 4)) : 0); bind(gl, this.pass, 'uCrowd', 5, e.crowd ?? e.black);
    gl.uniform1f(u.uHot, this.hot); gl.uniform1f(u.uInner, this.inner); gl.uniform1f(u.uOuter, this.outer);
    gl.uniform1f(u.uThin, this.thin); gl.uniform1f(u.uPuffy, this.puffy); gl.uniform1f(u.uJet, this.jet); gl.uniform1f(u.uRadio, this.radio ? 1 : 0);
    bind(gl, this.pass, 'uBack', 2, e.behind ?? e.black); bind(gl, this.pass, 'uHeat', 3, e.gas.temperature); bind(gl, this.pass, 'uMap', 4, e.gas.map.tex);
    gl.uniform1f(u.uLit, this.thin || this.puffy ? 1 : 0); gl.uniform1f(u.uHigh, this.high);
    gl.uniform1f(u.uTrap, this.puffy ? 9 : 1.03 / (2 * (1 + Math.cos(2 / 3 * Math.acos(-this.spin)))));
    if (lit) {
      // Exposed for the disc's own typical brightness.
      const T = this.hot * 0.92, a = this.axis, s = unit(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); gl.uniform1f(u.uGain, (Math.exp(14388 / (0.56 * T)) - 1) / 2.2);
      gl.uniform3fv(u.uSide, s); gl.uniform3fv(u.uFront, cross(s, a)); gl.uniform3fv(u.uJetTone, [0.13, 0.36, 0.85]);
    }
    e.full();
    return { disc: shadow, tint: this.radio ? [1, 0.6, 0.3] : [1, 0.9, 0.78], glare: lit ? Math.max(0, 1 - shadow / 14) * (this.puffy && !this.thin ? 0.4 : 1) : 0, bloom: 1.1 };
  }
}
