// The deep-space engine: a clear canvas laid over the live sky, and the eyepiece that turns raw
// light into a picture. What is being looked at is a scene plugged into it; everything behind
// that scene is the sky itself, so nothing changes back there when a journey begins.
import { Convection } from './convection.js?v=0649119364';
import { compileAll, target, bind, FULL_VS } from './gpu.js?v=4347bdabb9';

// Read the map of the sky: the haze comes off by brightness, so no false color is left in the dark.
export const BAND = `vec3 band(vec3 c) { c = pow(c, vec3(2.2)); float l = dot(c, vec3(0.35, 0.45, 0.2)); return mix(vec3(l), c, 0.72) * max(1.0 - 0.034 / max(l, 1e-4), 0.0); }
`;
export const FOV = 45 * Math.PI / 180, TAN = Math.tan(FOV / 2);
const DOWN = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uTexel; out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy * 2.0 * uTexel; vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) c += min(texture(uSrc, p + vec2(x, y) * uTexel).rgb, 12.0);
  o = vec4(c * 0.25, 1.0);
}`;
const UP = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uTexel, uOut; out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy / uOut; vec3 c = texture(uSrc, p).rgb * 4.0;
  for (int i = 0; i < 4; i++) { vec2 d = i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : vec2(0, -1);
    c += texture(uSrc, p + d * uTexel).rgb * 2.0; }
  for (int i = 0; i < 4; i++) c += texture(uSrc, p + vec2(i & 1, i >> 1) * 2.0 * uTexel - uTexel).rgb;
  o = vec4(c / 16.0 * 0.62, 1.0);
}`;
// Soft light drawn small is spread back over the full picture through a tent, so no pixel edges show.
const SPREAD = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uTexel, uOut; out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy / uOut; vec4 c = texture(uSrc, p) * 2.0;
  for (int i = 0; i < 4; i++) c += texture(uSrc, p + (vec2(i & 1, i >> 1) - 0.5) * 1.3 * uTexel);
  o = c / 6.0;
}`;
// The eyepiece: hot gas bends light, more for blue than for red, so the edge of the star swims
// and splits into color. Then the glare of a point too bright for the optics, and film.
const FINISH = `#version 300 es
precision highp float;
uniform sampler2D uSrc, uBloom, uHeat;
uniform vec2 uSize, uCenter;
uniform float uGrain, uDisc, uTime, uDpr, uGlare, uHaze, uFrame, uLimb, uGlow, uExpose, uSolid;
uniform vec3 uTint;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 px = gl_FragCoord.xy, d = px - uCenter;
  float r = length(d), s = (r - uDisc) / max(uDisc, 1.0);
  vec2 dir = d / max(r, 1.0);
  float limb = uLimb * exp(-s * s / 0.0035);
  float haze = uHaze * smoothstep(-0.2, 1.0, px.y / uSize.y);
  vec2 q = px / uDpr;
  vec2 bend = vec2(textureLod(uHeat, q / 900.0 + vec2(0.0, -uTime * 0.021), 4.5).r, textureLod(uHeat, q / 1130.0 + vec2(0.37, -uTime * 0.017), 4.5).r) - 0.5;
  bend += (vec2(textureLod(uHeat, q / 330.0 + vec2(0.6, -uTime * 0.05), 4.0).r, textureLod(uHeat, q / 390.0 + vec2(0.1, uTime * 0.043), 4.0).r) - 0.5) * 0.5;
  vec2 way = bend * (limb * 15.0 + haze * 14.0) * uDpr, split = way * 0.38 + dir * limb * 1.3 * uDpr;
  vec3 c = vec3(texture(uSrc, (px + way + split) / uSize).r, texture(uSrc, (px + way) / uSize).g, texture(uSrc, (px + way - split) / uSize).b);
  c += texture(uBloom, px / uSize).rgb * 0.11 * uGlow;
  if (uGlare > 0.0) {
    float l = r / uDpr, g = uGlare, R = uDisc / uDpr;
    float core = exp(-pow(l / (1.2 + g * 1.5), 2.0));
    float halo = 0.5 * g / (1.0 + pow(max(l - R * 0.7, 0.0) / (3.0 + 5.0 * g), 2.2));
    // Four vanes hold the telescope's small mirror; each color bends off them by its own width.
    vec2 k = vec2(abs(d.x * 0.7986 + d.y * 0.6018), abs(d.y * 0.7986 - d.x * 0.6018)) / uDpr;
    float a = min(k.x, k.y), along = max(k.x, k.y);
    vec3 vane = exp(-a * a / 1.1) * exp(-along / (vec3(30.0, 26.0, 22.0) * (0.4 + g))) * (0.72 + 0.28 * vec3(hash(vec2(floor(along / 5.0), 1.0)))) * g * 0.42;
    c += (mix(uTint, vec3(1.0), 0.75) * core * 2.4 * min(1.0, g * 2.0) + uTint * halo * 0.36 + mix(uTint, vec3(1.0), 0.4) * vane);
  }
  c = 1.0 - exp(-c * 1.35 * uExpose);
  c = pow(c, vec3(1.0 / 2.2));
  c += (hash(px + uFrame * 7.1) - 0.5) * uGrain * (0.35 + c) * smoothstep(0.0, 0.1, max(c.r, max(c.g, c.b)));
  // What covers the sky hides it; what only glows lets it through.
  float a = clamp(max(texture(uSrc, (px + way) / uSize).a, max(c.r, max(c.g, c.b))), 0.0, 1.0);
  o = vec4(clamp(c, 0.0, 1.0), max(a, uSolid));
}`;

export const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
export const wrap = v => v - Math.floor(v / 128) * 128;


const idle = () => new Promise(r => requestAnimationFrame(r));

export class Engine {
  static async create(canvas) {
    const e = new Engine();
    e.canvas = canvas;
    const gl = e.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('This graphics chip cannot draw distant worlds');
    gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
    canvas.addEventListener('webglcontextlost', x => { x.preventDefault(); e.lost = true; });
    const make = rng(77), noise = n => new Uint8Array(n * n * 4).map(() => make() * 256);
    e.rand = e.picture(256, 256, noise(256)); e.coarse = e.picture(32, 32, noise(32));
    e.black = e.picture(1, 1, new Uint8Array(4));
    Object.assign(e, await compileAll(gl, { down: [FULL_VS, DOWN], up: [FULL_VS, UP], spread: [FULL_VS, SPREAD], finish: [FULL_VS, FINISH] }));
    e.gas = await Convection.create(gl, e.coarse, (window.Pace?.level ?? 0) ? 256 : 512);
    e.none = gl.createVertexArray();
    e.scale = (window.Pace?.level ?? 0) ? 0.55 : 0.8; e.gaps = []; e.time = 0; e.frame = 0; e.rest = 0; e.wait = 1;
    for (let i = 0; i < 24; i++) { for (let k = 0; k < 3; k++) e.gas.draw(0.06); await idle(); }
    return e;
  }
  picture(w, h, data) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (data.BYTES_PER_ELEMENT) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }
  /** The picture of the sky behind, for scenes that bend its light. */
  backdrop(canvas, slot = 'behind') {
    const gl = this.gl, fresh = !this[slot]; this[slot] ??= gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this[slot]); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (fresh) { for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT); }
  }
  points(columns) {
    const gl = this.gl, vao = gl.createVertexArray(); vao.parts = [];
    gl.bindVertexArray(vao);
    columns.forEach(([data, type = gl.FLOAT, size = 1], i) => {
      const b = gl.createBuffer(); vao.parts.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, false, 0, 0);
    });
    gl.bindVertexArray(null);
    return vao;
  }
  scrap(vao) { if (!vao) return; vao.parts.forEach(b => this.gl.deleteBuffer(b)); this.gl.deleteVertexArray(vao); }
  resize(w, h, dpr) { this.cssW = w; this.cssH = h; this.dprFull = dpr; this.build(); }
  build() {
    // Each scene says how many million pixels it is worth: a Retina screen has four times as many as the eye needs for soft light.
    const full = this.cssW * this.cssH * this.dprFull ** 2, scale = this.shown = Math.min(this.scale, this.plain ? 9 : Math.sqrt((this.budget ?? 3.4) * 1e6 / full));
    const gl = this.gl, W = Math.max(8, Math.round(this.cssW * this.dprFull * scale)), H = Math.max(8, Math.round(this.cssH * this.dprFull * scale));
    this.canvas.width = W; this.canvas.height = H;
    this.hdr?.free(); this.mips?.forEach(m => m.free());
    this.hdr = target(gl, W, H); this.mips = [];
    for (let i = 0, w = W, h = H; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.mips.push(target(gl, w, h)); }
    this.dpr = this.dprFull * scale; this.scaleOut = 1; this.W = W; this.H = H;
    this.focal = Math.min(W, H) / 2 / TAN * (this.lens ?? 1); this.tan = [W / 2 / this.focal, H / 2 / this.focal];
  }
  adapt(gap) {
    if ((this.wait -= gap) > 0) { this.gaps.length = 0; return; }
    this.gaps.push(gap);
    // A slow machine is noticed within a dozen frames, and helped in one step rather than many.
    if (this.gaps.length < 14 || this.gaps.length < 45 && this.gaps.slice().sort((a, b) => a - b)[7] < 0.024) return;
    const typical = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1]; this.gaps.length = 0;
    if (typical > 0.021 && this.shown > 0.3) { this.scale = Math.max(0.3, this.shown * Math.max(0.6, Math.min(0.88, Math.sqrt(0.0165 / typical)))); this.top = true; this.build(); this.wait = 0.5; }
    else if (typical < 0.0172 && this.scale < 1 && this.shown >= this.scale && !this.top) { this.scale = Math.min(1, this.scale * 1.12); this.build(); this.wait = 0.8; }
  }
  /** Turn a program on and tell it where the camera is. */
  use(p, cam) {
    const gl = this.gl, u = p.u;
    gl.useProgram(p.p);
    gl.uniform3fv(u.uRight, cam.right); gl.uniform3fv(u.uUp, cam.up); gl.uniform3fv(u.uLook, cam.look);
    if (u.uN) gl.uniform3fv(u.uN, cam.n);
    if (u.uAlt) gl.uniform1f(u.uAlt, cam.alt);
    gl.uniform2f(u.uTan, ...this.tan);
    if (u.uSize) gl.uniform2f(u.uSize, this.W, this.H);
    if (u.uDpr) gl.uniform1f(u.uDpr, this.dpr);
    if (u.uTime) gl.uniform1f(u.uTime, this.time);
    if (u.uFocal) gl.uniform1f(u.uFocal, this.focal);
    return u;
  }
  full() { this.gl.bindVertexArray(this.none); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
  /** One still picture of a scene on black, through a long lens. take() must copy it at once. */
  portrait(scene, cam, size, lens, take) {
    const was = [this.cssW, this.cssH, this.dprFull, this.scale];
    this.plain = true; this.lens = lens; this.scale = 1; this.resize(size, size, 1); this.wait = 1;
    for (let i = 0; i < 2; i++) this.render(scene, cam, 0.001);
    const out = take(this.canvas);
    this.plain = false; this.lens = 1; this.scale = was[3]; this.resize(...was.slice(0, 3)); this.wait = 1;
    return out;
  }
  /** Draw something soft and costly at part of the size. While the camera rests, frames are averaged, so its grain melts away. */
  soft(cam, part, draw, average = true) {
    const gl = this.gl, was = [this.W, this.H, this.focal, this.dpr], w = Math.max(8, Math.round(this.W * part)), h = Math.max(8, Math.round(this.H * part));
    if (this.low?.w !== w || this.low?.h !== h) { this.low?.free(); this.low = target(gl, w, h); this.lowKey = null; }
    const key = [...cam.n, ...cam.look, Math.log(cam.alt)], k = this.lowKey, moved = !k || this.lowOf !== draw.of ? 9 : Math.hypot(...key.map((v, i) => v - k[i])); this.lowKey = key; this.lowOf = draw.of;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.low.fb); gl.viewport(0, 0, w, h);
    const a = !average || moved > 0.02 ? 1 : moved > 1e-6 ? 0.6 : 0.16;
    if (a < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, a); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } else gl.disable(gl.BLEND);
    Object.assign(this, { W: w, H: h, focal: was[2] * part, dpr: was[3] * part }); draw(); [this.W, this.H, this.focal, this.dpr] = was;
    this.toHdr(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(this.spread.p);
    bind(gl, this.spread, 'uSrc', 0, this.low.tex); gl.uniform2f(this.spread.u.uTexel, 1 / w, 1 / h); gl.uniform2f(this.spread.u.uOut, this.W, this.H); this.full();
  }
  add() { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); }
  boil(every) {
    if (this.frame % every) return;
    this.gas.step(Math.min(0.07, this.rest)); this.rest = 0;
    this.toHdr();
  }
  toHdr() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdr.fb); gl.viewport(0, 0, this.W, this.H); }

  /** cam: { n: from the thing to the camera, right, up, look, alt (in the scene's own unit), far (parsecs) } */
  render(scene, cam, dt) {
    if (this.lost) return;
    if (!this.plain && (scene.budget ?? 3.4) !== this.budget) { this.budget = scene.budget ?? 3.4; if (this.cssW) this.build(); this.wait = Math.max(this.wait, 0.4); }
    const gl = this.gl, W = this.W, H = this.H;
    this.adapt(dt); this.time += dt; this.frame++; this.rest += dt;
    this.toHdr(); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    // The scene draws, and says how the eyepiece should treat it.
    const seen = scene.draw(cam, dt), { disc = 0, tint = [1, 1, 1], glare = 0, haze = 0, limb = 0, bloom = 1, exposure = 1 } = seen;
    gl.bindVertexArray(this.none); gl.disable(gl.BLEND);
    let src = this.hdr;
    gl.useProgram(this.down.p);
    for (const m of this.mips) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.viewport(0, 0, m.w, m.h);
      bind(gl, this.down, 'uSrc', 0, src.tex); gl.uniform2f(this.down.u.uTexel, 1 / src.w, 1 / src.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3); src = m;
    }
    gl.useProgram(this.up.p); this.add();
    for (let i = this.mips.length - 1; i > 0; i--) {
      const a = this.mips[i], b = this.mips[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h);
      bind(gl, this.up, 'uSrc', 0, a.tex); gl.uniform2f(this.up.u.uTexel, 1 / a.w, 1 / a.h); gl.uniform2f(this.up.u.uOut, b.w, b.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    const F = this.finish, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], k = -dot(cam.look, cam.n);
    gl.useProgram(F.p);
    bind(gl, F, 'uSrc', 0, this.hdr.tex); bind(gl, F, 'uBloom', 1, this.mips[0].tex); bind(gl, F, 'uHeat', 2, this.gas.temperature);
    const cy = k > 0.05 ? -dot(cam.up, cam.n) / k : -50, cx = k > 0.05 ? -dot(cam.right, cam.n) / k : 0;
    gl.uniform2f(F.u.uSize, W, H); gl.uniform2f(F.u.uCenter, W / 2 + this.focal * cx, H / 2 + this.focal * cy);
    gl.uniform1f(F.u.uGrain, this.plain ? 0 : 0.016); gl.uniform1f(F.u.uDisc, Math.min(disc, 1e5)); gl.uniform1f(F.u.uTime, this.time); gl.uniform1f(F.u.uDpr, this.dpr);
    gl.uniform1f(F.u.uGlare, glare); gl.uniform1f(F.u.uHaze, haze); gl.uniform1f(F.u.uLimb, limb); gl.uniform1f(F.u.uGlow, bloom); gl.uniform1f(F.u.uExpose, exposure);
    gl.uniform1f(F.u.uSolid, this.plain ? 1 : 0); gl.uniform1f(F.u.uFrame, this.frame % 61); gl.uniform3fv(F.u.uTint, tint);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return seen;
  }
}
