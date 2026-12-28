// Two black holes on their last few turns. Light is followed step by step past both of them at once, each bending it as a lone
// hole would; they close in as fast as the waves they give off carry their energy away (Peters, 1964).
import { bind, compileAll, FULL_VS, ROUND } from './gpu.js?v=8be80949d0';
import { cross, unit } from './engine.js?v=c5f6e576e7';

const FS = `#version 300 es
precision highp float; uniform vec3 uRight, uUp, uLook, uCam; uniform mat3 uFrame; uniform vec2 uTan, uSize; uniform vec4 uA, uB, uWave; uniform float uGas, uApart, uTime, uTurn, uHot, uFade, uOmega; uniform sampler2D uBack, uHeat; out vec4 o; ${ROUND}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 blackbody(float T) { vec3 x = 14388.0 / (vec3(0.61, 0.54, 0.455) * T); return vec3(1.18, 2.17, 5.13) / (exp(min(x, 60.0)) - 1.0); }
float flow(float r, float a, float w) { float l = log(r), s = 0.0, p = 0.0; for (int i = 0; i < 2; i++) { float c = uTime / 7.0 + float(i) * 0.5, t = (fract(c) - 0.5) * 7.0, k = 1.0 - abs(fract(c) * 2.0 - 1.0), x = (a - w * t + l * 1.4) / 6.2831853 + floor(c) * 0.37 + float(i) * 0.21; float b = texture(uHeat, vec2(x, l * 0.5)).r - 0.46, m = texture(uHeat, vec2(x * 3.0 + b * 0.3, l * 1.6 + b * 0.4)).r - 0.46; s += k * (b * 0.9 + m * 0.7 + (texture(uHeat, vec2(x * 9.0 + m * 0.3, l * 5.0)).r - 0.46) * 0.4 * smoothstep(26.0, 9.0, r)); p += k * k; } return 0.46 + s / sqrt(p); }
// Gas lying in the plane of their path: a small disc round each, streams, and the great ring they have hollowed out.
vec4 gas(vec3 q, vec3 d) {
  float R = length(q.xy), ang = atan(q.y, q.x), bright = 0.0, thick = 0.0, T = 0.0; vec2 v = vec2(0.0);
  for (int k = 0; k < 2; k++) { vec4 H = k == 0 ? uA : uB; if (H.w < 0.001) continue; vec2 e = q.xy - H.xy; float r = length(e), m = H.w, in_ = 5.2 * m, out_ = max(uApart * (0.18 + 0.24 * sqrt(m)), in_ * 1.05); if (r < in_ || r > out_) continue; float f = flow(r / m, atan(e.y, e.x), 1.6), w = smoothstep(in_, in_ * 1.25, r) * smoothstep(out_, out_ * 0.72, r + (f - 0.46) * out_ * 0.3); bright += w * (0.12 + 1.5 * f * f); thick += w * (0.25 + 1.3 * f); T = max(T, uHot * pow(in_ / r, 0.7) * w); v = vec2(-e.y, e.x) / r * sqrt(m / r) * 0.9; }
  float in2 = uApart * 1.75 + 3.0, out2 = in2 * 2.0 + 10.0; if (R > in2 * 0.55 && R < out2) { float f = flow(R, ang, 0.55), w = smoothstep(in2 * 0.92, in2 * 1.18, R + (f - 0.46) * in2 * 0.45) * smoothstep(out2, out2 * 0.55, R + (f - 0.46) * 8.0); float arm = pow(0.5 + 0.5 * cos(2.0 * (ang - uTurn) + 5.0 * log(R / uApart)), 12.0) * smoothstep(in2 * 0.55, in2 * 0.7, R) * smoothstep(in2 * 1.3, in2 * 0.9, R) * smoothstep(1.0, 3.0, uApart); w += arm * 0.55; bright += w * (0.07 + 1.1 * f * f); thick += w * (0.18 + 1.1 * f); T = max(T, uHot * 0.62 * pow(in2 / R, 0.7) * min(w * 1.5, 1.0)); if (w > 0.1) v = vec2(-q.y, q.x) / R * sqrt(1.0 / R); }
  if (thick < 0.004) return vec4(0.0); float g = sqrt(max(1.0 - dot(v, v), 0.1)) / (1.0 + dot(vec3(v, 0.0), d)); vec3 c = blackbody(max(T, 1500.0) * g); c /= max(dot(c, vec3(0.3, 0.5, 0.2)), 1e-6); float slant = min(1.0 / max(abs(d.z), 0.12), 5.0); return vec4(c * bright * g * g * g * 0.8, 1.0 - exp(-thick * slant * 0.55));
}
void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0; vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y), p = transpose(uFrame) * uCam, d = transpose(uFrame) * rd, start = p; float far = length(p), left = 1.0; vec3 col = vec3(0.0); bool gone = false;
  // The first stretch is all but straight.
  float reach = max(44.0, uApart * 5.0 + 26.0), b = dot(p, d), c = dot(p, p) - reach * reach, D = b * b - c; vec3 out_ = d; float near = 1e9;
  if (far < reach || D > 0.0 && b < 0.0) {
    if (far > reach) p += d * (-b - sqrt(D)); vec3 vel = d;
    for (int i = 0; i < 150; i++) {
      vec3 ra = p - uA.xyz, rb = p - uB.xyz; float la = length(ra), lb = uB.w > 0.0 ? length(rb) : 1e6; if (la < 2.02 * uA.w || lb < 2.02 * uB.w) { gone = true; break; } float tight = min(la / max(uA.w, 0.02), lb / max(uB.w, 0.02)); near = min(near, tight);
      float h = clamp(min((la - 1.6 * uA.w) * 0.22, uB.w > 0.0 ? (lb - 1.6 * uB.w) * 0.22 : 9.0), 0.02, 3.0) * (i == 0 ? 0.4 + 0.6 * hash(gl_FragCoord.xy) : 1.0); if (abs(p.z) < h * 1.5 && uGas > 0.0) h = min(h, max(abs(p.z) * 1.1, 0.35));
      vec3 xa = cross(ra, vel), xb = cross(rb, vel), acc = -3.0 * uA.w * dot(xa, xa) * ra / pow(la, 5.0) - 3.0 * uB.w * dot(xb, xb) * rb / pow(lb, 5.0); vec3 m = p + vel * h * 0.5 + acc * h * h * 0.125, w = vel + acc * h * 0.5; ra = m - uA.xyz; rb = m - uB.xyz; la = length(ra); lb = uB.w > 0.0 ? length(rb) : 1e6; xa = cross(ra, w); xb = cross(rb, w); acc = -3.0 * uA.w * dot(xa, xa) * ra / pow(la, 5.0) - 3.0 * uB.w * dot(xb, xb) * rb / pow(lb, 5.0);
      vec3 n = p + vel * h + acc * h * h * 0.5; vel = normalize(vel + acc * h);
      if (uGas > 0.0 && p.z * n.z < 0.0 && left > 0.01) { vec3 q = mix(p, n, p.z / (p.z - n.z)); vec4 g = gas(q, vel); g *= uGas; col += left * g.rgb * g.a; left *= 1.0 - g.a; }
      p = n; if (dot(p, p) > reach * reach && dot(p, vel) > 0.0) break;
    }
    out_ = vel;
  }
  if (!gone) { float b2 = max(dot(start, start) - b * b, 1.0), im = sqrt(b2), whole = 1.0 - b / far, in_ = 2.0 * sqrt(max(reach * reach - b2, 0.0)) / reach; if (far < reach) in_ = max(0.0, whole - 0.0 - (1.0 - sqrt(max(reach * reach - b2, 0.0)) / reach)); vec3 inward = -p + out_ * dot(p, out_); if (length(inward) > 1e-3 && (b < 0.0 || far < reach || im > reach)) out_ = normalize(out_ + normalize(inward) * 2.0 / im * clamp(whole - in_, 0.0, 2.0)); }
  if (gone) { o = vec4(min(col, vec3(30.0)), 1.0) * uFade; return; }
  // Waves in space itself, running outward two crests to a turn. Far too faint to see in truth, so they are drawn thousands of times stronger.
  if (uWave.x > 0.0) { float t = -start.z / (abs(d.z) < 0.02 ? 0.02 * sign(d.z + 1e-6) : d.z); vec3 q = start + d * max(t, 0.0); if (t <= 0.0) q = start + d * 60.0; float r = max(length(q), 6.0), ago = r * 0.55; float s = sin(2.0 * atan(q.y, q.x) - uWave.y + uWave.z * ago), on = smoothstep(uWave.w, uWave.w + 14.0, ago) * smoothstep(8.0, 26.0, r) / (1.0 + r * 0.014); vec3 e = normalize(q); out_ = normalize(out_ + e * s * on * uWave.x); near = min(near, 20.0); }
  d = uFrame * out_; vec3 e = vec3(dot(d, uRight), dot(d, uUp), dot(d, uLook)); float side = length(e.xy), th = atan(side, e.z); vec2 at = e.xy / max(side, 1e-9) * (th < 1.0 ? tan(th) : 1.5574 + (th - 1.0) * 3.42) / uTan, moved = (at - v) * uSize * 0.5; float bent = smoothstep(0.15, 1.2, length(moved)); vec3 back = pow(skyFrom(d, at, texture(uBack, at * 0.5 + 0.5).rgb), vec3(2.2)); back = -log(1.0 - min(back, 0.985)) / 1.35;
  o = vec4(min(col, vec3(30.0)) + left * bent * back, 1.0 - left * (1.0 - bent)) * uFade;
}`;

export class Merge {
  static async create(e) { return Object.assign(new Merge(), { e }, await compileAll(e.gl, { program: [FULL_VS, FS] })); }
  /** m: the smaller one's share of the whole weight. gas: 0 none, 1 a full disc. */
  open({ playing = false, m = 0.45, gas = 0, hot = 9000, axis, long = 16 }) { this.playing = playing; this.over = false; this.budget = 1.3; this.m = m; this.gas = gas; this.hot = hot; const z = unit(axis ?? [0.2, 0.3, 0.93]), x = unit(cross(z, Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), y = cross(z, x); this.frame = new Float32Array([...x, ...y, ...z]); this.long = long; this.ready = true; this.again(); }
  again() { const k = this.m * (1 - this.m); this.a = this.a0 = 13.5 * Math.max(0.55, (4 * k) ** 0.12); this.turn = 0.6; this.t = 0; this.met = -1; this.over = false; this.life = 5 / 256 * this.a0 ** 4 / k; }
  /** sec: seconds of watching. */
  pass(sec) {
    if (sec <= 0) return; const k = this.m * (1 - this.m); let dt = sec * this.life / this.long;
    // The last turns take milliseconds. They are slowed, or there would be nothing to see.
    if (this.met >= 0) dt = sec * 26; else dt *= Math.max(0.05, Math.min(1, (this.a / this.a0) ** 1.6)); for (let left = dt; left > 0;) { const h = Math.min(left, 0.25 * this.a ** 1.5 * 0.2); left -= h; this.t += h; this.turn += Math.sqrt(1 / this.a ** 3) * h; if (this.met < 0) { this.a -= 64 / 5 * k / this.a ** 3 * h * (this.a < 5 ? 1.6 : 1); if (this.a < 2.6) this.met = this.t; } else this.a = Math.max(0.02, this.a * Math.exp(-h / 5)); }
  }
  /** How close they still are to the end: 1 at first, 0 once they are one. */
  get gap() { return this.met >= 0 ? 0 : Math.max(0, (this.a - 2.6) / (this.a0 - 2.6)); }
  /** What is left of it, in the hole's own time, and how fast they go against light. */
  get toGo() { return Math.max(0, 5 / 256 * (this.a ** 4 - 2.6 ** 4) / (this.m * (1 - this.m))); }
  get pace_() { return Math.min(0.6, 1 / Math.sqrt(this.a)); }
  draw(cam, dt = 0) {
    if (this.playing) this.pass(Math.min(dt, 0.05)); if (this.met >= 0 && this.t - this.met > 420) { this.over = true; this.playing = false; }
    const e = this.e, gl = e.gl, since = this.met >= 0 ? this.t - this.met : 0, one = this.met >= 0 && this.a < 0.25, c = Math.cos(this.turn), s = Math.sin(this.turn), m = this.m, M = this.met >= 0 ? 1 - 0.05 * Math.min(1, since / 8) * 4 * m * (1 - m) : 1, w = Math.sqrt(1 / this.a ** 3); if (this.gas) e.boil(3); gl.disable(gl.BLEND); const u = e.use(this.pass_, cam);
    gl.uniform3fv(u.uCam, cam.n.map(v => v * (cam.alt + 1))); gl.uniformMatrix3fv(u.uFrame, false, this.frame); gl.uniform4f(u.uA, -c * this.a * m, -s * this.a * m, 0, one ? M : (1 - m) * M); gl.uniform4f(u.uB, c * this.a * (1 - m), s * this.a * (1 - m), 0, one ? 0 : m * M); gl.uniform1f(u.uApart, Math.max(this.a, 0.05)); gl.uniform1f(u.uGas, this.gas); gl.uniform1f(u.uTurn, this.turn); gl.uniform1f(u.uHot, this.hot); gl.uniform1f(u.uFade, 1);
    const amp = 0.05 * 4 * m * (1 - m) * (this.met >= 0 ? 1 : Math.min(1, 4 / this.a)); if (this.met < 0) { this.lastW = w; } gl.uniform4f(u.uWave, amp * (since > 900 ? 0 : 1), 2 * (this.met >= 0 ? this.lastW * this.t : this.turn), 2 * (this.lastW ?? w), this.met >= 0 ? since * 0.55 : -20);
    e.lookRound(this.pass_); bind(gl, this.pass_, 'uBack', 2, e.behind ?? e.black); bind(gl, this.pass_, 'uHeat', 3, e.gas.temperature); e.full(); return { bloom: 0.7, dim: 0 };
  }
}
Object.defineProperty(Merge.prototype, 'pass_', { get() { return this.program; } });
