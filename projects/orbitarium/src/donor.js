// A star too close to a black hole. Its near side is pulled into a point, and from that point its gas falls away in a stream
// that swings round and strikes the disc. The star's outline is where all pulls balance (Roche, 1849); the stream is the
// path that gas let go there must take, with the turning of the pair counted in.
import { compileAll, bind } from './gpu.js?v=4347bdabb9';
import { cross, unit, rng } from './engine.js?v=8dbc65ad37';
import { blackbody } from './physics.js?v=6eb61a9070';

const clamp = v => Math.max(0, Math.min(1, v));
const HEAD = `#version 300 es
precision highp float; uniform vec3 uRight, uUp, uLook, uCam; uniform vec2 uTan; uniform mat3 uFrame; uniform float uTime, uFar;
vec4 put(vec3 d) { float z = dot(d, uLook); return z < 1e-3 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(dot(d, uRight) / uTan.x, dot(d, uUp) / uTan.y, 0.0, z); }`;
const STAR_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNor; out vec3 body, nor, ray; out float pull;
void main() { vec3 p = uFrame * aPos * uFar; body = aPos; nor = uFrame * aNor.xyz; pull = aNor.w; ray = p - uCam; gl_Position = put(ray); }`;
const STAR_FS = `#version 300 es
precision highp float; in vec3 body, nor, ray; in float pull; uniform vec3 uHot, uCool, uCam; uniform sampler2D uHeat; uniform float uTime, uSizeOf; out vec4 o;
uniform vec3 uPole; uniform float uEdge; float open_(vec3 r) { float t = length(r); vec3 d = r / t; float n = -dot(uCam, d), b2 = dot(uCam, uCam) - n * n, k = n > 0.0 && n < t ? smoothstep(2.4, 2.8, sqrt(max(b2, 0.0))) : 1.0, h = -dot(uCam, uPole) / dot(d, uPole); if (h > 0.0 && h < t) k *= 1.0 - 0.92 * smoothstep(uEdge, uEdge * 0.6, length(uCam + d * h)); return k; }
float boil(vec3 n, float F, float t) { vec3 w = pow(abs(n), vec3(6.0)); w /= w.x + w.y + w.z; return w.x * texture(uHeat, n.yz * F + t).r + w.y * texture(uHeat, n.zx * F - t).r + w.z * texture(uHeat, n.xy * F + 0.3 + t).r; }
void main() {
  vec3 n = normalize(nor); float mu = max(dot(n, -normalize(ray)), 0.0); vec3 b = (body - vec3(1.0, 0.0, 0.0)) / uSizeOf;
  // Where gravity is weakest, toward the point, the surface is dimmer and redder; there the skin is already streaming away.
  vec3 k_ = normalize(b); float swell = boil(k_, 0.13, uTime * 0.0006), fine = boil(k_ + (swell - 0.46) * 0.12, 0.7, -uTime * 0.001), grain = boil(k_, 3.1, uTime * 0.0016), tiny = boil(k_, 9.0, -uTime * 0.002), g = swell * 0.4 + fine * 0.3 + grain * 0.2 + tiny * 0.1, h = clamp(0.12 + 0.98 * pow(max(pull, 0.0), 0.32) + 2.3 * (g - 0.46), 0.0, 1.35);
  vec3 c = mix(uCool, uHot, smoothstep(0.1, 0.95, h)) * (0.3 + 0.95 * h); o = vec4(c * mix(vec3(0.2, 0.12, 0.07), vec3(1.0), pow(vec3(mu), vec3(0.55, 0.75, 0.95))) * 0.92 * smoothstep(0.0, 0.1 + 0.12 * (grain - 0.3), mu), smoothstep(0.0, 0.08, mu)) * open_(ray);
}`;
const GAS_VS = `${HEAD}
layout(location=0) in vec4 aSeed; uniform sampler2D uPath; uniform float uFocal, uWide, uStart; uniform vec3 uHot, uCool; out vec3 col, ray; out float turn;
void main() {
  // Clumps ride the stream: slowly off the star, ever faster as they fall.
  bool wind = aSeed.w > 0.86; float s = fract(aSeed.x + uTime * 0.016), k = pow(s, 0.62) * 255.0; int i = int(k); vec4 a = texelFetch(uPath, ivec2(i, 0), 0), b = texelFetch(uPath, ivec2(min(i + 1, 255), 0), 0), q = mix(a, b, fract(k)); vec2 side = normalize(vec2(a.y - b.y, b.x - a.x) + 1e-6);
  float ang = aSeed.y * 6.2832, r = sqrt(-log(1.0 - aSeed.z * 0.985)) * 0.55, w = uWide * (0.55 + 0.35 * s + 0.25 * s) * (wind ? 3.2 : 1.0); vec3 p = vec3(q.xy + side * r * cos(ang) * w, r * sin(ang) * w * (0.75 - 0.35 * s));
  vec3 d = uFrame * p * uFar - uCam; ray = d; gl_Position = put(d); float size = w * uFar * (wind ? 0.8 : 0.42 + 0.4 * fract(aSeed.y * 57.0)), px = size * uFocal / max(dot(d, uLook), 1e-3); gl_PointSize = clamp(px * 2.0, 1.5, 220.0); turn = aSeed.y;
  float heat = smoothstep(0.55, 1.0, s), lump = 0.35 + 1.3 * pow(fract(aSeed.x * 23.0), 2.0); col = mix(mix(uCool, uHot, 0.45), vec3(0.9, 0.92, 1.0), heat) * lump * (wind ? 0.003 : 0.0045) * mix(1.0, 0.3, heat) * smoothstep(-0.004, 0.006, s) * smoothstep(1.0, 0.8, s) * min(1.0, 220.0 / max(px * 2.0, 1.0)) * smoothstep(0.4, 3.0, dot(d, uLook));
}`;
const GAS_FS = `#version 300 es
precision highp float; in vec3 col, ray; in float turn; uniform vec3 uCam; uniform sampler2D uHeat; out vec4 o;
uniform vec3 uPole; uniform float uEdge; float open_(vec3 r) { float t = length(r); vec3 d = r / t; float n = -dot(uCam, d), b2 = dot(uCam, uCam) - n * n, k = n > 0.0 && n < t ? smoothstep(2.4, 2.8, sqrt(max(b2, 0.0))) : 1.0, h = -dot(uCam, uPole) / dot(d, uPole); if (h > 0.0 && h < t) k *= 1.0 - 0.92 * smoothstep(uEdge, uEdge * 0.6, length(uCam + d * h)); return k; }
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float n = texture(uHeat, gl_PointCoord * 0.23 + fract(turn * vec2(17.0, 41.0))).r; o = vec4(col * (1.0 - r) * (1.0 - r) * (0.25 + 1.8 * smoothstep(0.3, 0.75, n)) * open_(ray), 0.0); }`;

// The stream itself: one body of gas, drawn out into threads by its own fall. The faster it goes the longer they are pulled.
const FLOW_VS = `${HEAD}
uniform sampler2D uPath; uniform float uWide, uTorn; out vec3 ray; out float across, when, heat, along;
void main() {
  int i = gl_VertexID / 2; vec4 a = texelFetch(uPath, ivec2(max(i - 1, 0), 0), 0), b = texelFetch(uPath, ivec2(min(i + 1, 255), 0), 0), q = texelFetch(uPath, ivec2(i, 0), 0); vec3 d = uFrame * vec3(q.xy, 0.0) * uFar - uCam, t = uFrame * vec3(b.xy - a.xy, 0.0), side = normalize(cross(t, d) + 1e-9); across = float(gl_VertexID & 1) * 2.0 - 1.0; when = q.z; along = float(i) / 255.0; heat = smoothstep(0.35, 1.0, along);
  float lean = abs(dot(normalize(cross(side, d)), uFrame[2])); ray = d + side * across * q.w * uWide * uFar * mix(1.0, 1.0 + 0.8 * lean, heat); gl_Position = put(ray);
}`;
const FLOW_FS = `#version 300 es
precision highp float; in vec3 ray; in float across, when, heat, along; uniform vec3 uCam, uHot, uCool; uniform sampler2D uHeat; uniform float uTime, uTorn; out vec4 o;
uniform vec3 uPole; uniform float uEdge; float open_(vec3 r) { float t = length(r); vec3 d = r / t; float n = -dot(uCam, d), b2 = dot(uCam, uCam) - n * n, k = n > 0.0 && n < t ? smoothstep(2.4, 2.8, sqrt(max(b2, 0.0))) : 1.0, h = -dot(uCam, uPole) / dot(d, uPole); if (h > 0.0 && h < t) k *= 1.0 - 0.92 * smoothstep(uEdge, uEdge * 0.6, length(uCam + d * h)); return k; }
void main() {
  float x = clamp(across, -0.999, 0.999), a = asin(x) * 0.318, u = when * mix(0.055, 0.2, uTorn) - uTime * 0.012, n1 = texture(uHeat, vec2(u * 0.55, a * 0.5 + 0.1)).r - 0.46, n2 = texture(uHeat, vec2(u * 1.5, a * 1.5 + 0.37 + n1 * 0.12)).r - 0.46, n3 = texture(uHeat, vec2(u * 4.1, a * 4.2 + 0.71 + n2 * 0.1)).r - 0.46, n4 = texture(uHeat, vec2(u * 9.0, a * 9.0 + 0.2)).r - 0.46;
  float body = 1.0 - x * x, thick = smoothstep(0.05, 0.95, body * 1.15 + n1 * 1.1 + n2 * 0.9 + n3 * 0.45 - 0.2) * smoothstep(0.0, 0.22, body), threads = clamp(0.75 + 1.7 * n2 + 1.9 * n3 + 1.2 * n4, 0.08, 2.4);
  vec3 c = mix(mix(uCool, uHot, 0.35 + 0.5 * threads * thick), mix(uHot, vec3(0.95, 0.96, 1.0), 0.6), heat * 0.8) * threads * mix(0.45, 1.15, heat); float ends = smoothstep(0.0, mix(0.025, 0.3, uTorn), along) * smoothstep(1.0, mix(0.68, 0.72, uTorn), along), k = thick * ends * open_(ray) * mix(0.95, 0.75, uTorn); o = vec4(c * k, k * mix(0.75, 0.35, heat));
}`;
export class Donor {
  static async create(e) { return Object.assign(new Donor(), { e }, await compileAll(e.gl, { star: [STAR_VS, STAR_FS], gas: [GAS_VS, GAS_FS], flow: [FLOW_VS, FLOW_FS] })); }
  /** far: how far off the star stands, in the hole's radii. q: its weight against the hole's. T: its heat. edge: where the disc begins. */
  open({ far, q, T, edge, seed, turn, torn }, axis) {
    const e = this.e, gl = e.gl, M = 1 / (1 + q), m = q / (1 + q); Object.assign(this, { far, T, axis, edge, torn }); this.free();
    // Lengths in units of their distance, the hole at 0, the star at 1; the pair turns about a point between them.
    const well = (x, y, z) => -M / Math.hypot(x, y, z) - m / Math.hypot(x - 1, y, z) - 0.5 * ((x - m) ** 2 + y * y), slope = (x, y, z) => { const a = Math.hypot(x, y, z) ** 3, b = Math.hypot(x - 1, y, z) ** 3; return [M * x / a + m * (x - 1) / b - (x - m), M * y / a + m * y / b - y, M * z / a + m * z / b]; };
    let lo = 0.05, hi = 0.99; for (let i = 0; i < 50; i++) { const x = (lo + hi) / 2; slope(x, 0, 0)[0] > 0 ? lo = x : hi = x; } const L1 = (lo + hi) / 2, brim = well(L1, 0, 0) - 1e-5, U = 96, V = 48, P = new Float32Array((U + 1) * (V + 1) * 7), I = []; let n = 0, most = 0; this.size = 1 - L1;
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const a = j / V * Math.PI, b = i / U * 6.2831853, d = [-Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)]; let r0 = 0, r1 = (1 - L1) * 1.0001; for (let k = 0; k < 30; k++) { const r = (r0 + r1) / 2; well(1 + d[0] * r, d[1] * r, d[2] * r) < brim ? r0 = r : r1 = r; } const p = [1 + d[0] * r0, d[1] * r0, d[2] * r0], g = slope(...p), l = Math.hypot(...g); most = Math.max(most, l); P.set([...p, ...g.map(v => v / (l || 1)), l], n); n += 7; }
    for (let i = 6; i < n; i += 7) P[i] /= most; for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.bufs = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()]; gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs[0]); gl.bufferData(gl.ARRAY_BUFFER, P, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bufs[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); this.n = I.length;
    // The fall, step by step, seen from the turning pair.
    let x = L1 - 0.004, y = 0, u = -0.03, v = 0, all = [[x, y]]; const dt = 0.0008; for (let i = 0; i < 60000; i++) { const g = slope(x, y, 0); u += (2 * v - g[0]) * dt; v += (-2 * u - g[1]) * dt; x += u * dt; y += v * dt; all.push([x, y]); if (Math.hypot(x, y) < edge / far * 0.86) break; if (Math.hypot(x, y) > 1.4) break; }
    let clock = all.map((_, i) => i * dt * 3.2), girth = t => 0.1 + 0.95 * t ** 0.7;
    // A giant hole does not sip: it takes the whole star at once and draws it out into one thread, which whips round close to the hole, meets itself, and settles into the disc.
    if (torn) { all = []; clock = []; const near = edge / far * 0.62, ecc = 0.955, p = near * (1 + ecc); let c = 0, was = null; for (let k = 0; k <= 3000; k++) { const f = k / 3000, th = -2.93 + f * (2.93 + 3.3), late = Math.max(0, th) / 3.3, r = th < 0 ? p / (1 + ecc * Math.cos(th)) : near * (1 + 0.9 * Math.sin(late * Math.PI) * (1 - late * 0.5)), at = [r * Math.cos(th), r * Math.sin(th)]; if (was) c += Math.hypot(at[0] - was[0], at[1] - was[1]) * Math.sqrt(Math.max(r, 0.02)) * 2.2; all.push(at); clock.push(c); was = at; } girth = t => 0.35 + 1.15 * t ** 3; }
    let long = [0]; for (let i = 1; i < all.length; i++) long.push(long[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1])); const path = new Float32Array(1024); let at = 0; for (let i = 0; i < 256; i++) { const want = i / 255 * long.at(-1); while (at < long.length - 2 && long[at + 1] < want) at++; const f = clamp((want - long[at]) / Math.max(1e-9, long[at + 1] - long[at])); path.set([all[at][0] + (all[at + 1][0] - all[at][0]) * f, all[at][1] + (all[at + 1][1] - all[at][1]) * f, clock[at] + (clock[at + 1] - clock[at]) * f, girth(i / 255)], i * 4); }
    this.path = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.path); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 1, 0, gl.RGBA, gl.FLOAT, path); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    const next = rng(seed + 5), N = this.many = (window.Pace?.level ?? 0) ? 1500 : 4200; this.drops = gl.createVertexArray(); gl.bindVertexArray(this.drops); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs[2]); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: N * 4 }, next), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(e.none);
    const z = unit(axis), s = unit(cross(z, Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), t = cross(z, s), X = s.map((v, i) => v * Math.cos(turn) + t[i] * Math.sin(turn)), Y = cross(z, X); this.X = X; this.frame = new Float32Array([...X, ...Y, ...z]);
  }
  free() { const gl = this.e.gl; if (!this.vao) return; gl.deleteVertexArray(this.vao); gl.deleteVertexArray(this.drops); this.bufs.forEach(b => gl.deleteBuffer(b)); gl.deleteTexture(this.path); this.vao = null; }
  draw(cam) {
    const e = this.e, gl = e.gl, hot = blackbody(this.T).map(v => v ** 1.35), cool = blackbody(this.T * 0.72).map(v => v ** 1.6 * 0.7), set = P => { const u = e.use(P, cam); gl.uniform3fv(u.uCam, cam.n.map(v => v * (cam.alt + 1))); gl.uniformMatrix3fv(u.uFrame, false, this.frame); gl.uniform1f(u.uFar, this.far); gl.uniform3fv(u.uPole, this.axis); gl.uniform1f(u.uEdge, this.edge / 0.62); gl.uniform3fv(u.uHot, hot); gl.uniform3fv(u.uCool, cool); bind(gl, P, 'uHeat', 3, e.gas.temperature); return u; };
    let u; if (!this.torn) { u = set(this.star); gl.uniform1f(u.uSizeOf, this.size); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.frontFace(gl.CCW); gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_SHORT, 0); gl.disable(gl.CULL_FACE); }
    u = set(this.flow); bind(gl, this.flow, 'uPath', 6, this.path); gl.uniform1f(u.uWide, this.torn ? 0.02 : 0.085 * this.size / 0.3); gl.uniform1f(u.uTorn, this.torn ? 1 : 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(e.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 512);
    u = set(this.gas); bind(gl, this.gas, 'uPath', 6, this.path); gl.uniform1f(u.uWide, this.torn ? 0.02 : 0.05 * this.size / 0.3); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.drops); gl.drawArrays(gl.POINTS, 0, this.many); gl.bindVertexArray(e.none);
  }
}
