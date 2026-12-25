// The view from outside: universes hanging in the dark, each seen as the shell of its own first light. There is no end to them,
// so only those within a certain reach are drawn, the farthest thinning out, and the crowd is made anew as the camera wanders.
import { compileAll } from './gpu.js?v=4347bdabb9';
import { bubble, here, beside, cellOf, nameOf, hue, GAP, REACH } from './universe.js?v=0aa567a5f6';

const LANE = 28;      // cells from one universe to the next on a long journey
export const R = 13900;      // Mpc: the shell of first light, and the yardstick of whichever universe one is in
const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec4 aAt; layout(location=1) in vec3 aCool; layout(location=2) in vec3 aGlow; layout(location=3) in vec3 aShift;
uniform vec3 uRight, uUp, uLook, uCam; uniform vec2 uTan; uniform float uFocal, uFar;
flat out vec4 ball; flat out vec3 cool, glow, shift; flat out float show, px; out vec3 ray;
void main() {
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); vec3 d = aAt.xyz - uCam; float l = length(d), z = dot(d, uLook); ball = vec4(d, aAt.w); cool = aCool; glow = aGlow; shift = aShift; ray = vec3(0.0); px = aAt.w / l * uFocal; show = 0.0;
  if (l < aAt.w * 1.001 || z < -aAt.w) return;
  // The far ones fade by distance, and what is too small to have a face is a spark.
  show = smoothstep(uFar, uFar * 0.5, l) * min(1.0, 0.25 + px * 0.5) / (1.0 + l * l / 700.0); if (show < 0.004) return;
  float grow = 1.0 / sqrt(max(1e-4, 1.0 - aAt.w * aAt.w / (l * l))), h = aAt.w * grow * (1.0 + 1.5 / max(px, 0.75)); if (px < 1.0) h *= 1.0 / max(px, 0.2);
  vec3 w = d / l, r = normalize(cross(w, abs(w.z) < 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0))), u = cross(r, w); vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  ray = d + (r * q.x + u * q.y) * h; float k = dot(ray, uLook); gl_Position = vec4(dot(ray, uRight) / uTan.x, dot(ray, uUp) / uTan.y, k * (1.0 - 2.0 / (1.0 + max(l - aAt.w, 0.0) * 0.4)), k);
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler3D;
flat in vec4 ball; flat in vec3 cool, glow, shift; flat in float show, px; in vec3 ray; uniform sampler3D uWeb; out vec4 o;
void main() {
  vec3 e = normalize(ray); float t = dot(ball.xyz, e), d2 = dot(ball.xyz, ball.xyz) - t * t, R = ball.w, b = sqrt(max(d2, 0.0)) / R; vec3 c;
  if (px < 3.0) { c = mix(cool, glow, 0.35) * exp(-b * b * 1.6) * 0.8 * show; o = vec4(c, max(c.r, max(c.g, c.b))); return; }
  else {
    float rim = clamp((1.0 - b) * px / 1.6, 0.0, 1.0); if (rim <= 0.0) discard; float s = sqrt(max(0.0, 1.0 - b * b)); c = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec3 p = (e * (t + (i == 0 ? -s : s) * R) - ball.xyz) / R * ${R.toFixed(1)}; float lod = max(2.8, log2(260.0 / px)), m = textureLod(uWeb, p / 9000.0 + shift, lod + 0.2).r * 0.55 + textureLod(uWeb, p.zxy / 3600.0 + shift.zxy, lod).r * 0.2 + textureLod(uWeb, p.yzx / 21000.0 + shift.yzx, max(1.5, lod - 1.2)).r * 0.25, tight = exp2(-(lod - 2.8) * 0.42) * 0.045, y = smoothstep(0.187 - tight, 0.187 + tight, m);
      c += mix(mix(cool * 0.17, cool * 0.075 + glow * 0.06, smoothstep(0.0, 0.5, y)), glow * 0.5, smoothstep(0.5, 1.0, y)) * (i == 0 ? 0.2 + 0.75 * pow(1.0 - s, 2.2) + 1.6 * pow(1.0 - s, 12.0) : 0.1);
    }
    c = pow(1.0 - exp(-c * 1.35 * show), vec3(1.0 / 2.2)); o = vec4(c * rim, rim); return;
  }
}`;

export class Many {
  static async create(gl) { return Object.assign(new Many(), { gl }, await compileAll(gl, { pass: [VS, FS] })); }
  /** Work the neighbors out ahead of time, a slice at a time, so that leaving does not stutter. */
  async warm(slow) {
    const key = here.low.join(); if (this.warming === key || key === this.key && !this.shifted) return; this.warming = key; const got = [];
    for (const _ of this.near(slow, got)) { await new Promise(r => setTimeout(r, 10)); if (here.low.join() !== key) { if (this.warming === key) this.warming = null; return; } }
    this.warming = null; if (this.key === key && !this.shifted) return; got.sort((a, b) => a.l - b.l); await new Promise(r => setTimeout(r, 10)); if (here.low.join() === key) { this.key = null; this.gather(slow, got); }
  }
  *near(slow, list, c = here.low, own = here.b.at.map(v => v * GAP)) {
    const N = slow ? 14 : REACH;
    for (let x = -N; x <= N; x++) { for (let y = -N; y <= N; y++) for (let z = -N; z <= N; z++) { if (x * x + y * y + z * z > N * N) continue; const b = bubble(c[0] + x | 0, c[1] + y | 0, c[2] + z | 0), at = b.at.map((v, i) => (v + [x, y, z][i]) * GAP - own[i]); list.push({ d: [x, y, z], at, r: b.r, b, l: Math.hypot(...at), cool: hue(b.cold), glow: hue(b.warm) }); } yield list; }
  }
  /** Everything within reach of the universe one is in. Lengths are in radii of an ordinary one. */
  gather(slow, got) {
    const key = here.low.join(); if (key === this.key) return this.list; this.own = here.b.at.map(v => v * GAP); let list = got;
    // Next door the same neighbors are around, only seen from one of them: move them over, and look up the new ones at leisure.
    const step = this.key != null && !got && here.low.map((v, i) => v - this.low[i] | 0), mid = step && step.every(v => Math.abs(v) < 9) && this.list.find(o => o.d.every((v, i) => v === step[i]));
    if (mid) { const { at: A, d: D } = mid, a0 = [...A], d0 = [...D]; for (const o of this.list) { for (let i = 0; i < 3; i++) { o.at[i] -= a0[i]; o.d[i] -= d0[i]; } o.l = Math.hypot(o.at[0], o.at[1], o.at[2]); } list = this.list; this.shifted = true; setTimeout(() => this.warm(slow), 300); }
    else { if (!list) for (const _ of this.near(slow, list = [])); this.shifted = false; }
    this.key = key; this.low = [...here.low];
    if (!got && !mid) list.sort((a, b) => a.l - b.l); return this.load(list);
  }
  load(list) {
    this.list = list; const n = list.length, at = new Float32Array(n * 4), cool = new Float32Array(n * 3), glow = new Float32Array(n * 3), shift = new Float32Array(n * 3);
    list.forEach((o, i) => { at.set([...o.at, o.r], i * 4); cool.set(o.cool, i * 3); glow.set(o.glow, i * 3); shift.set(o.b.shift, i * 3); });
    const gl = this.gl; if (!this.vao) { this.vao = gl.createVertexArray(); this.bufs = [4, 3, 3, 3].map(() => gl.createBuffer()); }
    gl.bindVertexArray(this.vao); [at, cool, glow, shift].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i ? 3 : 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null); this.n = n; return list;
  }
  /** The way to any other universe. Next door it is simply there. Most are farther off than anyone could fly past in a lifetime, so the crowd
   *  round such a one is brought near, in the direction where it really lies. Gives where it is and how large, in parsecs, once it is there to be seen. */
  async lane(name, slow) {
    this.slow = slow; const from = here.cell, cell = cellOf(name), step = cell.map((v, i) => v - from[i]), scale = R * 1e6 / here.b.r; await this.warm(slow); if (here.cell !== from) return null; if (this.key !== here.low.join()) this.gather(slow);
    if (step.every(v => v > -9n && v < 9n)) { const o = this.list.find(o => !o.alien && o.d.every((v, i) => v === Number(step[i]))); if (o) return { C: this.place(o), r: o.r, name }; }
    const big = step.reduce((m, v) => { const a = v < 0n ? -v : v; return a > m ? a : m; }, 1n), way = step.map(v => Number(v * 1000000n / big)), l = Math.hypot(...way), V = way.map(v => v / l * LANE * GAP), low = cell.map(v => Number(BigInt.asIntN(32, v))), b = bubble(...low), got = [];
    for (const _ of this.near(slow, got, low, b.at.map(v => v * GAP))) { await new Promise(r => setTimeout(r, 4)); if (here.cell !== from) return null; }
    // Each keeps the half of the way that is its own.
    const side = at => at[0] * V[0] + at[1] * V[1] + at[2] * V[2], half = LANE * LANE * GAP * GAP / 2, list = this.list.filter(o => side(o.at) < half), there = [];
    for (const o of got) { o.at = o.at.map((v, i) => v + V[i]); if (side(o.at) >= half) { o.alien = [cell, o.d]; there.push(o); } }
    await new Promise(r => setTimeout(r, 4)); if (here.cell !== from) return null; this.load([...list, ...there]); this.lent = { V, there, from }; return { C: V.map(v => v * scale), r: b.r, name };
  }
  /** One now belongs to the universe at the other end: the same crowd, measured from there. */
  arrive() {
    const L = this.lent; this.lent = null; if (!L) return; const those = new Set(L.there); for (const o of this.list) { for (let i = 0; i < 3; i++) o.at[i] -= L.V[i]; o.l = Math.hypot(...o.at); if (those.has(o)) o.alien = null; else { o.alien ??= [L.from, o.d]; o.d = [1e6, 0, 0]; } }
    this.key = here.low.join(); this.low = [...here.low]; this.shifted = true; this.load(this.list); setTimeout(() => this.warm(this.slow), 2800);
  }
  /** Where a bubble's middle is, in parsecs from the middle of this universe. */
  place(o) { return o.at.map(v => v / here.b.r * R * 1e6); }
  size(o) { return o.r / here.b.r * R * 1e6; }
  name(o) { return o.name ??= o.alien ? nameOf(o.alien[0].map((v, i) => v + BigInt(o.alien[1][i]))) : beside(o.d); }
  /** P: parsecs from the middle of this universe. */
  draw(cam, P, web, show, slow) {
    const list = this.gather(slow), gl = this.gl, u = this.pass.u; gl.useProgram(this.pass.p); gl.uniform3fv(u.uRight, cam.right); gl.uniform3fv(u.uUp, cam.up); gl.uniform3fv(u.uLook, cam.look); gl.uniform2f(u.uTan, ...cam.tan); gl.uniform1f(u.uFocal, cam.focal);
    gl.uniform3fv(u.uCam, P.map(v => v / 1e6 / R * here.b.r)); gl.uniform1f(u.uFar, (slow ? 14 : REACH) * GAP * 0.9 * show); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, web); gl.uniform1i(u.uWeb, 0); gl.bindVertexArray(this.vao);
    // What is in front hides what is behind. Sparks are only added.
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
  }
}
