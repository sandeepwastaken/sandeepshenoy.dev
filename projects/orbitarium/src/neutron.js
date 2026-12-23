// A neutron star. Light leaving it is bent so hard that part of its far side shows round the edge
// (Beloborodov's formula, 2002), and the sky behind it swings aside. Its magnetic field leans away from the
// axis it spins on, so the two beams leaving its magnetic poles sweep round like a lighthouse.
// Lengths are in the star's own radius.
import { cross, unit } from './engine.js?v=f01916226a';
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';

const FS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook, uN, uPole, uMag, uSide, uFront, uZero, uEast;
uniform vec2 uTan, uSize;
uniform float uAlt, uPixel, uTime, uRs, uCap, uFast, uFierce, uBeam;
uniform sampler2D uHeat, uMap, uBack;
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
        float flow = drift(z * 0.55 - uTime * (1.6 + h), h * 91.0) , spark = exp(-pow((f - 0.3 - 0.4 * h) / (0.1 + 0.12 * h), 2.0)) * (0.35 + 1.2 * flow * flow) * (0.35 + h);
        sum += (0.05 + 0.85 * spark) * min(1.0 / max(abs(dot(face, d)), 0.12), 3.0) * pow(max(z, 1.0), -1.05) * (1.0 - smoothstep(REACH * 0.35, REACH, z)) * (0.8 - 0.18 * float(k)) * 0.5;
      }
    }
    if (hi > lo) { float zm = max(pz + dz * (lo + hi) * 0.5, 1.0), way = min(hi - lo, zm * 1.5); sum += way / sqrt(cone(zm)) * 0.035 * pow(zm, -1.0) * (1.0 - smoothstep(REACH * 0.35, REACH, zm)); }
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
    vec3 q = vec3(dot(n, uZero), dot(n, uEast), dot(n, uPole));
    float spread = far * uPixel / max(ca, 0.06), m = dot(n, uMag), pole = acos(clamp(abs(m), 0.0, 1.0));
    float broad = over(q, 0.19, spread, 0.1), mid = over(q, 0.83, spread, 0.4), fine = over(q, 5.1, spread, 0.2), dust = over(q, 37.0, spread, 0.7);
    // Heat leaks out along the field: warm at the magnetic poles, cooler round the waist. The crust is glassy smooth, faintly stained.
    float heat = 0.1 + 0.26 * m * m + 0.34 * smoothstep(0.28, 0.76, broad * 0.6 + mid * 0.4) + (fine - 0.45) * 0.16;
    // Close in: a crust of iron, split into plates, with grain on every scale the eye can reach.
    float close_ = smoothstep(2.6, 0.5, uAlt); if (close_ > 0.0) heat = max(heat * (1.0 - 0.5 * close_ * cracks(q, 2.3, spread)) * (1.0 - 0.35 * close_ * cracks(q, 13.0, spread)) + close_ * ((fine - 0.45) * 0.3 + (dust - 0.45) * 0.26 + (over(q, 210.0, spread, 0.9) - 0.45) * 0.2), 0.02);
    // The caps where falling particles strike. No two are the same shape.
    float ragged = pole * (1.0 + (mid - 0.45) * 1.3 + (fine - 0.45) * 0.5) * (m > 0.0 ? 1.0 : 1.35), cap = smoothstep(uCap * 1.15, uCap * 0.45, ragged), ring = exp(-pow((ragged / uCap - 0.95) / 0.3, 2.0));
    heat += cap * 1.5 + ring * 0.6 + 0.3 * exp(-pole / (uCap * 2.6));
    if (uFierce > 0.0) { float y = cracks(q, 0.33, spread) * 0.75 + cracks(q, 1.4, spread) * 0.3; heat += uFierce * y * smoothstep(0.38, 0.62, broad + 0.16 * m * m) * (0.9 + 1.2 * drift(uTime * 0.7 + broad * 9.0, 4.0)); }
    // Its spin carries one side toward us at a real share of the speed of light.
    float to = 1.0 / max(1.0 + uFast * dot(cross(uPole, n), rd), 0.3);
    vec3 tone = mix(vec3(0.1, 0.3, 1.0), vec3(0.8, 0.91, 1.0), smoothstep(0.02, 1.0, heat)); tone = pow(tone, vec3(1.0 - 1.4 * (to - 1.0), 1.0, 1.0 + 0.6 * (to - 1.0)));
    col = tone * max(heat, 0.03) * (0.22 + 0.78 * pow(ca, 0.8)) * to * to * to * 1.1;
  }
  // The air is a few centimeters deep, so there is no soft edge: only the glare round it.
  float glowAt = max(b - most, 0.0); if (c > 0.0) col += (1.0 - cover) * vec3(0.3, 0.5, 1.0) * (0.1 * exp(-glowAt * 6.0) + 0.008 / (1.0 + glowAt * glowAt * 2.0));
  float sum = beam(eye, rd, mix(1e4, far, step(0.5, cover)), 1.0) + beam(eye, rd, mix(1e4, far, step(0.5, cover)), -1.0);
  col += (vec3(0.16, 0.42, 1.0) * sum + vec3(0.5, 0.55, 0.6) * sum * sum * 0.3) * uBeam;
  col = min(col, vec3(30.0));
  if (cover >= 1.0) { o = vec4(col, 1.0); return; }
  // The sky behind, bent aside.
  vec3 d = rd; if (c > 0.0) { float r = uRs / max(b, most), off = 2.0 * r + 2.945 * r * r, w = atan(s, c) - off; d = -uN * cos(w) + e * sin(w); }
  vec3 k = vec3(dot(d, uRight), dot(d, uUp), dot(d, uLook)); float side = length(k.xy), th = atan(side, k.z);
  vec2 at = k.xy / max(side, 1e-9) * (th < 1.0 ? tan(th) : 1.5574 + (th - 1.0) * 3.42) / uTan;
  float bent = smoothstep(0.15, 1.2, length((at - v) * uSize * 0.5));
  vec3 back = pow(texture(uBack, at * 0.5 + 0.5).rgb, vec3(2.2)); back = -log(1.0 - min(back, 0.985)) / 1.35;
  o = vec4(col + (1.0 - cover) * bent * back, 1.0 - (1.0 - cover) * (1.0 - bent));
}`;

// The closed part of the field: gas is trapped on these loops and rides them round.
const LOOPS = 26, BITS = 72;
const LOOP_VS = `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uLook, uN, uMag, uSide, uFront; uniform vec2 uTan, uSize; uniform float uAlt, uDpr, uTime, uTwist;
out float across, shine;
float hash(float n) { n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
vec3 on(float t, float L, float a) { float top = asin(sqrt(1.0 / L)), c = mix(top, 3.14159265 - top, t), r = L * sin(c) * sin(c); a += uTwist * (t - 0.5) * 1.6; return r * (sin(c) * (cos(a) * uSide + sin(a) * uFront) + cos(c) * uMag); }
void main() {
  float id = float(gl_InstanceID), t = float(gl_VertexID >> 1) / ${BITS - 1}.0, h = hash(id + 3.0), L = 1.35 + 5.2 * h * h + 0.4 * hash(id + 9.0), a = id * 2.399963 + 0.7 * hash(id + 5.0);
  vec3 p = on(t, L, a), q = on(min(t + 0.012, 1.0), L, a), P = p - (1.0 + uAlt) * uN, Q = q - (1.0 + uAlt) * uN;
  across = float(gl_VertexID & 1) * 2.0 - 1.0; shine = 0.0; gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  float f = dot(P, uLook), g = dot(Q, uLook); if (f < 0.05 || g < 0.05) return;
  vec2 A = vec2(dot(P, uRight), dot(P, uUp)) / f / uTan, B = vec2(dot(Q, uRight), dot(Q, uUp)) / g / uTan, way = (B - A) * uSize; vec2 n = normalize(vec2(-way.y, way.x) + 1e-6);
  float px = clamp(uSize.y / uTan.y * 0.011 / f, 1.3 * uDpr, 5.0 * uDpr);
  gl_Position = vec4(A + n * across * px / uSize * 2.0, 0.0, 1.0);
  // Whatever passes behind the star is hidden.
  float far = length(P); vec3 rd = P / far; float c = dot(uN, rd) * (1.0 + uAlt), k = c * c - uAlt * (2.0 + uAlt); if (k > 0.0 && c < 0.0 && -c - sqrt(k) < far * 0.999) return;
  float run = fract(t * 1.0 - uTime * (0.05 + 0.06 * hash(id + 1.0)) + hash(id + 2.0)), bead = exp(-pow((run - 0.5) / 0.09, 2.0));
  shine = (0.16 + 0.25 * hash(id + 7.0) + 0.85 * bead) / (0.7 + 0.42 * L) * smoothstep(0.0, 0.35, uAlt + 0.05) * smoothstep(0.3, 1.2, f);
}`;
const LOOP_FS = `#version 300 es
precision highp float;
in float across, shine; uniform vec3 uTone; uniform float uGain; out vec4 o; void main() { o = vec4(uTone * shine * uGain * exp(-across * across * 3.2), 0.0); }`;

export class Neutron {
  static async create(e) { return Object.assign(new Neutron(), { e, budget: 2.2 }, await compileAll(e.gl, { pass: [FULL_VS, FS], loops: [LOOP_VS, LOOP_FS] })); }
  /** axis: what it spins on. lean: how far its magnetic field tips from that, degrees. turn: seconds for one turn as shown. fast: its real surface speed as a share of light's. */
  open({ axis, lean, turn, fast, squeeze, cap, fierce = 0, beam = 1 }) {
    Object.assign(this, { axis, lean: lean * Math.PI / 180, turn, fast, squeeze, cap, fierce, beam, phase: 0 });
    this.x = unit(cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); this.y = cross(axis, this.x);
  }
  draw(cam, dt = 0) {
    const e = this.e, gl = e.gl, a = this.phase = (this.phase + dt / this.turn) % 1, w = a * 2 * Math.PI, C = Math.cos(w), S = Math.sin(w), z = this.axis;
    const zero = this.x.map((v, i) => v * C + this.y[i] * S), east = cross(z, zero), mag = z.map((v, i) => v * Math.cos(this.lean) + zero[i] * Math.sin(this.lean)), side = east, front = cross(mag, side);
    e.boil(4);
    const u = e.use(this.pass, cam);
    gl.uniform3fv(u.uPole, z); gl.uniform3fv(u.uZero, zero); gl.uniform3fv(u.uEast, east); gl.uniform3fv(u.uMag, mag); gl.uniform3fv(u.uSide, side); gl.uniform3fv(u.uFront, front);
    gl.uniform1f(u.uPixel, 1 / e.focal); gl.uniform1f(u.uRs, this.squeeze); gl.uniform1f(u.uCap, this.cap); gl.uniform1f(u.uFast, this.fast); gl.uniform1f(u.uFierce, this.fierce); gl.uniform1f(u.uBeam, this.beam);
    bind(gl, this.pass, 'uHeat', 0, e.gas.temperature); bind(gl, this.pass, 'uMap', 1, e.gas.map.tex); bind(gl, this.pass, 'uBack', 2, e.behind ?? e.black);
    e.full();
    const disc = e.focal / Math.sqrt(cam.alt * (2 + cam.alt)) / Math.sqrt(1 - this.squeeze);
    if (disc > 6) {
      e.add(); const l = e.use(this.loops, cam); gl.bindVertexArray(e.none);
      gl.uniform3fv(l.uMag, mag); gl.uniform3fv(l.uSide, side); gl.uniform3fv(l.uFront, front); gl.uniform1f(l.uTwist, this.fierce); gl.uniform3fv(l.uTone, this.fierce ? [0.5, 0.42, 1] : [0.26, 0.5, 1]); gl.uniform1f(l.uGain, Math.min(1, (disc - 6) / 40) * (this.fierce ? 0.75 : 0.42));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, BITS * 2, LOOPS);
    }
    return { disc, tint: [0.7, 0.82, 1], bloom: 0.55, exposure: 1 };
  }
}
