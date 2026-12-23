// A black hole. Every ray of light is followed backwards through curved, turning space (Kerr's
// solution, 1963), so the shadow, its flattened side, the ring of light, the lopsided glow, the
// doubled stars and the color shifts all come from the same physics, and from that hole's own
// spin and tilt. Outside the shader, lengths are in Schwarzschild radii (twice the mass).
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';

const STEPS = 110;

const FS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook, uN, uAxis;
uniform vec2 uTan, uSize;
uniform float uR0, uSpin, uTime, uHot, uInner, uOuter, uFocal, uPart, uGain, uPuffy, uThin, uRadio, uJet;
uniform sampler2D uBack, uHeat, uMap, uCrowd; uniform vec2 uSlide; uniform float uAll, uGrow, uStars;
out vec4 o;
const float PI = 3.14159265;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 blackbody(float T) {      // Planck's law at three wavelengths, absolute brightness kept
  vec3 x = 14388.0 / (vec3(0.61, 0.54, 0.455) * T);
  return vec3(1.18, 2.17, 5.13) / (exp(min(x, 60.0)) - 1.0);
}
// Gas carried round, the inside fastest. Two copies take turns so that the winding never runs away.
vec2 swirl(float r, float a, float omega, bool fine) {
  vec2 s = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    float c = uTime / 9.0 + float(i) * 0.5, t = (fract(c) - 0.5) * 9.0, turn = floor(c) * 0.37, share = 1.0 - abs(fract(c) * 2.0 - 1.0);
    vec2 q = vec2((a - omega * t * 5.0) / (2.0 * PI) + turn, log(r) * 1.1 + turn * 1.7);
    vec4 m = fine ? textureLod(uMap, q * vec2(1.0, 3.0), 0.0) : vec4(0.0);
    float broad = textureLod(uHeat, q * vec2(1.0, 2.0), 0.0).r;
    s += share * vec2(fine ? broad * 0.55 + textureLod(uHeat, q * vec2(3.0, 9.0) + 0.3, 0.0).r * 0.45 : broad, m.g * smoothstep(0.0, 0.25, m.r));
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
  float h0 = 0.082 / sqrt(max(K, 0.0) + 3.0), hole = 1.0 / (1.0 + sqrt(1.0 - A * A));
  vec3 col = vec3(0.0); float left = 1.0; bool gone = false, out1 = false;
  float jump = hash(gl_FragCoord.xy) ;
  for (int i = 0; i < ${STEPS}; i++) {
    float h = h0 * (i == 0 && uPuffy > 0.0 ? 0.3 + 0.7 * jump : 1.0);
    vec2 a1 = bend(w, m);
    float w2 = w + 0.5 * h * dw, m2 = m + 0.5 * h * dm; vec2 v2 = vec2(dw, dm) + 0.5 * h * a1, a2 = bend(w2, m2);
    float w3 = w + 0.5 * h * v2.x, m3 = m + 0.5 * h * v2.y; vec2 v3 = vec2(dw, dm) + 0.5 * h * a2, a3 = bend(w3, m3);
    float w4 = w + h * v3.x, m4 = m + h * v3.y; vec2 v4 = vec2(dw, dm) + h * a3, a4 = bend(w4, m4);
    float nw = w + h / 6.0 * (dw + 2.0 * v2.x + 2.0 * v3.x + v4.x), nm = m + h / 6.0 * (dm + 2.0 * v2.y + 2.0 * v3.y + v4.y);
    vec2 nd = vec2(dw, dm) + h / 6.0 * (a1 + 2.0 * a2 + 2.0 * a3 + a4);
    float np = phi + arc(m, dm, h) - h / 6.0 * (drag(w) + 4.0 * drag(w2) + drag(min(w4, hole * 0.999)));
    if (uPart > 0.5) {
      if (uThin > 0.0 && m * nm < 0.0) {               // through the plane of the disc
        float t = m / (m - nm), cw = mix(w, nw, t), r = 1.0 / max(cw, 1e-6);
        if (cw > 0.0 && r > uInner && r < uOuter) {
          float sr = r * sqrt(r), om = 1.0 / (sr + A), ut = (1.0 + A / sr) / sqrt(max(1.0 - 3.0 / r + 2.0 * A / sr, 1e-3));
          float g = 1.0 / (ut * (1.0 - om * L) * mine);
          float a = mix(phi, np, t); vec2 s = swirl(r, a, om, true);
          float T = uHot * pow(uInner / r, 0.75) * pow(max(1.0 - sqrt(uInner / r) * 0.985, 0.0), 0.25) * 2.05;
          float edge = smoothstep(uInner, uInner * 1.1, r) * (1.0 - smoothstep(uOuter * 0.5, uOuter, r + (s.x - 0.5) * uOuter * 0.4));
          float cover = clamp((0.5 + 0.75 * s.y) * edge, 0.0, 0.94) * edge * uThin;
          col += left * cover * blackbody(T * g * (0.86 + 0.28 * s.x)) * uGain * max(0.18 + 2.5 * (s.x - 0.25) + 0.55 * s.y, 0.04);
          left *= 1.0 - cover;
        }
      }
      if (uPuffy > 0.0 && w > 0.036 && abs(m) < 0.95) {                 // thin hot gas filling the space around: glows, hides nothing
        float r = 1.0 / w, sr = r * sqrt(r), z = m / 0.42;
        float in1 = smoothstep(uInner * 1.25, uInner * 0.8, r), om = mix(1.0 / (sr + A), 2.0 * A / (r * r * r + A * A * r + 2.0 * A * A), in1);
        float gc = sqrt(max(1.0 - 3.0 / r + 2.0 * A / sr, 0.02)) / (1.0 + A / sr), gz = sqrt(max(1.0 - 2.0 * w + A * A * w * w, 0.0));
        float g = mix(gc, gz, in1) / max((1.0 - om * L) * mine, 0.05);
        vec2 s = swirl(r, phi + m * 1.3, om, false);
        float j = exp(-0.5 * z * z) * pow(r, -3.4) * smoothstep(24.0, 6.0, r) * (0.1 + 3.4 * s.x * s.x * s.x) * g * g * g;
        vec3 tone = uRadio > 0.5 ? mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.72, 0.32), clamp(j * r * 2.4, 0.0, 1.0)) : vec3(0.72, 0.82, 1.0);
        col += left * tone * j * h * r * r * uPuffy * 24.0;
      }
      if (uJet > 0.0 && w > 0.002) {                   // plasma flung out along the spin axis
        float r = 1.0 / w, x = r * sqrt(max(1.0 - m * m, 0.0)), z = r * abs(m), wide = 0.9 + 0.5 * pow(z, 0.6);
        float shell = exp(-pow((x - wide * 0.8) / (wide * 0.36), 2.0)) * smoothstep(1.5, 6.0, z) * exp(-z / 170.0);
        // Moving at most of light's speed, it shines ahead and is all but dark behind.
        float toward = m * m0 > 0.0 ? 1.0 : 0.035;
        float knot = textureLod(uHeat, vec2(phi / 6.283 + log(z + 1.0) * 0.35, log(z + 1.0) * 0.9 - uTime * 0.05), 0.0).r;
        col += left * vec3(1.0, 0.5, 0.22) * shell * toward * (0.2 + 1.5 * knot * knot) * h * r * r * uJet * 0.05 / (wide * wide);
      }
    }
    if (nw >= hole * 0.985 || nw != nw) { gone = true; break; }
    if (nw <= 0.0) { float t = w / (w - nw); phi = mix(phi, np, t); m = mix(m, nm, t); out1 = true; break; }
    w = nw; m = clamp(nm, -0.99999, 0.99999); dw = nd.x; dm = nd.y; phi = np;
  }
  if (uPart > 0.5) { o = vec4(min(col, vec3(40.0)), 1.0 - left); return; }
  if (!out1) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float s = sqrt(max(1.0 - m * m, 0.0));
  vec3 d = uAxis * m + (e1 * cos(phi) + ePhi * sin(phi)) * s;
  // Where that ray would have met the picture of the sky behind. Unbent light lands on its own pixel.
  vec3 e = vec3(dot(d, uRight), dot(d, uUp), dot(d, uLook)); float side = length(e.xy), th = atan(side, e.z);
  vec2 at = e.xy / max(side, 1e-9) * (th < 1.0 ? tan(th) : 1.5574 + (th - 1.0) * 3.42) / uTan, moved = (at - v) * uSize * 0.5;
  float bent = max(uAll, smoothstep(0.15, 1.2, length(moved)));
  vec2 from = at * 0.5 + uSlide;
  // Falling into a galaxy's core, its picture swells until single stars come out of the glow.
  vec3 back = pow(texture(uBack, from / uGrow + 0.5).rgb, vec3(2.2)); if (uStars > 0.0) back = mix(back, pow(texture(uCrowd, from + 0.5).rgb, vec3(2.2)), uStars); back = -log(1.0 - min(back, 0.985)) / 1.35;
  // Light falling toward the camera arrives bluer and brighter the deeper the camera sits.
  float up = clamp(1.0 / mine, 0.2, 6.0);
  o = vec4(min(back * pow(vec3(up), vec3(2.0, 3.0, 4.0)), vec3(40.0)), 1.0) * bent;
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
  open({ at, spin = 0, thin = 0, puffy = 0, jet = 0, radio, hot = 9000, gap, outer = 34, axis }) {
    Object.assign(this, { at, spin: Math.min(0.998, spin), thin, puffy, jet, radio, hot, outer, axis });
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
    gl.uniform1f(u.uPart, 0); e.full();
    if (lit) {
      gl.useProgram(this.pass.p); gl.uniform1f(u.uPart, 1);
      // Exposed for the disc's own typical brightness.
      const T = this.hot * 0.92; gl.uniform1f(u.uGain, (Math.exp(14388 / (0.56 * T)) - 1) / 2.2);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); e.full();
    }
    return { disc: shadow, tint: this.radio ? [1, 0.6, 0.3] : [1, 0.9, 0.78], glare: lit ? Math.max(0, 1 - shadow / 14) * (this.puffy && !this.thin ? 0.4 : 1) : 0, bloom: 1.1 };
  }
}
