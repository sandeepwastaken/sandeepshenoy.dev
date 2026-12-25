// Clouds of gas and dust, solid enough to throw shadows. Nobody drew their shapes: a cold, clumpy cloud is set beside hot
// stars, and their light eats its way in. Dense knots stand in that light and shelter what lies behind them, and so the
// pillars, trunks and lone dark drops of real nebulae are left standing, all of them pointing at the stars that carved them.
import { bind } from './gpu.js?v=4347bdabb9';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Lumps within lumps, each size pushed about by the next larger one, as turbulence leaves a cloud. */
function stirred(next) {
  const S = 32, m = S - 1, r = Float32Array.from({ length: S ** 3 }, next), at = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), a = i & m, b = i + 1 & m, c = (j & m) * S, d = (j + 1 & m) * S, e = (k & m) * S * S, l = (k + 1 & m) * S * S;
    return ((r[a + c + e] * (1 - u) + r[b + c + e] * u) * (1 - v) + (r[a + d + e] * (1 - u) + r[b + d + e] * u) * v) * (1 - w) + ((r[a + c + l] * (1 - u) + r[b + c + l] * u) * (1 - v) + (r[a + d + l] * (1 - u) + r[b + d + l] * u) * v) * w - 0.5; };
  const o = Array.from({ length: 6 }, () => [next() * 32, next() * 32, next() * 32]);
  return (x, y, z, fine) => { let s = 0, a = 1, F = 1.7; for (let k = 0; k < fine; k++) { const [p, q, t] = o[k], n = at(x * F + p, y * F + q, z * F + t); s += a * n * (k > 1 ? 1 : 1.15); const w = 0.34 / F; const c = n * w * 2.4; x += c * (k % 3 === 0 ? 0.5 : 1); y -= c * (k % 3 === 1 ? 0.4 : 1); z += c * (k % 3 === 2 ? 0.3 : 0.8); a *= 0.7; F *= 2.13; } return s; };
}
/** kind: 'pillars', 'globules' or 'region'. Returns a block of { shelter, glow, how fierce the light is, lit dust }. */
export function carve(kind, next, light) {
  const N = light ? 72 : 128, W = N, H = N, D = kind === 'pillars' ? Math.round(N * 1.25) : N, n = W * H * D, field = stirred(next), rho = new Float32Array(n), inside = kind === 'region', cores = [], wide = inside ? 1 : 0.9;
  const blow = next() < 0.75 ? 1 : 0.3, S = inside ? [0.16 * (next() - 0.5), 0.16 * (next() - 0.5), 0.16 * (next() - 0.5)] : [(next() - 0.5) * 0.9, (next() - 0.5) * 0.9, 2.1];
  // Each pillar has a dense head and, in its shade, a ragged trunk that widens toward the cloud it was cut from. All lean away from the light.
  if (kind === 'pillars') { const many = 3 + Math.floor(2.6 * next()), turn = next() * 3.14; for (let i = 0; i < many; i++) { const t = (i + 0.25 + 0.5 * next()) / many * 1.4 - 0.7, x = t * Math.cos(turn) + (next() - 0.5) * 0.3, y = t * Math.sin(turn) + (next() - 0.5) * 0.3, z = i === 1 ? 0.72 : 0.62 - 0.95 * next(), R = (i === 1 ? 0.085 : 0.045) + 0.045 * next(), away = [x - S[0], y - S[1], z - S[2]], l = Math.hypot(...away), len = z + 1.15; cores.push([x, y, z, R, 44]);
    let wx = 0, wy = 0; for (let k = 1; k < 14; k++) { const h = (k + 0.6 * (next() - 0.5)) / 13, H_ = h * len, fat = R * (0.62 + 0.95 * h + 0.55 * (next() - 0.5)); wx += (next() - 0.5) * R * 0.75; wy += (next() - 0.5) * R * 0.75; cores.push([x + away[0] / l * H_ + wx, y + away[1] / l * H_ + wy, z + away[2] / l * H_, fat, 15 + 14 * next()]); }
    if (next() < 0.6) cores.push([x + (next() - 0.5) * 0.4, y + (next() - 0.5) * 0.4, z + 0.05 + 0.25 * next(), 0.016 + 0.02 * next(), 40]); } }
  if (kind === 'globules') for (let i = 0; i < 26; i++) { const a = next() * 6.28, r = 0.75 * Math.sqrt(next()); cores.push([r * Math.cos(a), r * Math.sin(a), 1.3 * (next() - 0.5), 0.03 + 0.09 * next() ** 2.4, 46]); }
  if (inside) for (let i = 0; i < 60; i++) { const z = 2 * next() - 1, a = next() * 6.28, r = 0.3 + 0.5 * next(), q = Math.sqrt(1 - z * z); cores.push([r * q * Math.cos(a), r * q * Math.sin(a), r * z, 0.012 + 0.045 * next() ** 2, 30]); }
  const X = i => ((i + 0.5) / W * 2 - 1), Z = k => ((k + 0.5) / D * 2 - 1) * (D / W);
  for (let k = 0, i = 0; k < D; k++) { const z = Z(k); for (let j = 0; j < H; j++) { const y = X(j); for (let l = 0; l < W; l++, i++) {
    const x = X(l), f = field(x, y, z, light ? 4 : 5), r = Math.hypot(x, y, inside ? z : z * 0.72);
    let body = kind === 'pillars' ? 0.05 + 2.6 * ease(-0.5, -1.25, z + 0.6 * f + 0.2 * x) : kind === 'globules' ? 0.12 : 0.1 + 1.15 * ease(0.15, 0.7, r + 0.75 * f + 0.22 * x * blow) * ease(1.15, 0.7, r + 0.3 * f + 0.35 * x * blow); body *= Math.exp(f * 5.2);
    for (const [a, b, c, R, w] of cores) { const g = f * R * 2.4 + f * 0.05, u = (x - a + g) / R, v = (y - b - g * 0.7) / R, t = (z - c + g * 0.8) / R, q = u * u + v * v + t * t; if (q < 9) body += w * Math.exp(-q * 1.3 + f * 4.6); }
    rho[i] = body * ease(1.02, 0.5, r + 0.55 * f);
  } } }
  // Light spreads outward from the stars. What each spot receives depends on all that lies on the way there.
  const s = [(S[0] + 1) / 2 * W - 0.5, (S[1] + 1) / 2 * H - 0.5, (S[2] / (D / W) + 1) / 2 * D - 0.5], far = new Float32Array(n), order = new Uint32Array(n), most = 4 * D, count = new Uint32Array(most + 2);
  for (let k = 0, i = 0; k < D; k++) for (let j = 0; j < H; j++) for (let l = 0; l < W; l++, i++) { far[i] = Math.hypot(l - s[0], j - s[1], k - s[2]); count[Math.min(most, Math.floor(far[i])) + 1]++; } for (let i = 0; i < most + 1; i++) count[i + 1] += count[i]; for (let i = 0; i < n; i++) order[count[Math.min(most, Math.floor(far[i]))]++] = i;
  const col = new Float32Array(n), step = 2 / W; for (const i of order) {
    const k = Math.floor(i / (W * H)), j = Math.floor(i / W) % H, l = i % W, q = 1.75 / Math.max(1e-6, far[i]); let c = 0; if (far[i] > 1.8) { const x = l + (s[0] - l) * q, y = j + (s[1] - j) * q, z = k + (s[2] - k) * q; if (x >= 0 && y >= 0 && z >= 0 && x < W - 1 && y < H - 1 && z < D - 1) { const a = Math.floor(x), b = Math.floor(y), e = Math.floor(z), u = x - a, v = y - b, w = z - e, p = (e * H + b) * W + a, Q = W, R = W * H; c = ((col[p] * (1 - u) + col[p + 1] * u) * (1 - v) + (col[p + Q] * (1 - u) + col[p + Q + 1] * u) * v) * (1 - w) + ((col[p + R] * (1 - u) + col[p + R + 1] * u) * (1 - v) + (col[p + R + Q] * (1 - u) + col[p + R + Q + 1] * u) * v) * w; } }
    col[i] = c + rho[i] * step * 1.75;
  }
  const limit = kind === 'pillars' ? 0.62 : kind === 'globules' ? 0.8 : 0.75, out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const c = col[i] / limit, cold = ease(0.75, 1.5, c), r0 = rho[i], far_ = far[i] * step, thin = inside ? 1 / (0.1 + far_ * far_ * 1.6) : 1, edge = Math.exp(-(((c - 1) / 0.42) ** 2)), l = i % W, j = Math.floor(i / W) % H, x = X(l), y = X(j), z = Z(Math.floor(i / (W * H))), rim = ease(1, 0.72, Math.hypot(x, y, inside ? z : z * 0.76));
    out[i * 4] = 255 * Math.sqrt(clamp(cold * (r0 * 0.05 + 0.1 * ease(0.02, 0.4, r0)) * (inside ? 0.6 : 1.5) * rim));
    out[i * 4 + 1] = 255 * Math.sqrt(clamp(((1 - cold) * Math.min(1, r0 * 0.42) * 0.2 + edge * Math.min(1, r0 * 0.5) * 0.9) * thin * rim));
    out[i * 4 + 2] = 255 * clamp(1 - c * 0.85); out[i * 4 + 3] = 255 * Math.exp(-Math.max(0, c - 0.8) * 0.5) * clamp(thin);
  }
  return { bytes: out, w: W, h: H, d: D, star: S };
}

export const FS = `#version 300 es
precision highp float; precision highp sampler3D;
uniform vec3 uRight, uUp, uLook, uCam, uBox, uHot, uEdge, uDust; uniform mat3 uFrame; uniform vec2 uTan, uSize; uniform float uFrameNo, uGain; uniform sampler3D uGas; uniform sampler2D uHeat; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0; vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y), c = uCam * uFrame, d = rd * uFrame; d += vec3(lessThan(abs(d), vec3(1e-5))) * 1e-5;
  vec3 a = (-uBox - c) / d, b = (uBox - c) / d, lo = min(a, b), hi = max(a, b); float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0), t1 = min(hi.x, min(hi.y, hi.z)); o = vec4(0.0); if (t1 <= t0) return;
  const int N = 84; float dt = (t1 - t0) / float(N), t = t0 + dt * hash(gl_FragCoord.xy + uFrameNo * 5.3); vec3 clear = vec3(1.0), col = vec3(0.0);
  for (int i = 0; i < N; i++, t += dt) {
    vec3 p = c + d * t; float near = clamp(log2(t * 6.0 + 1.0), 0.0, 5.0);
    // Between the points of the block the gas goes on curling, from the same boiling that drives the stars.
    float n1 = textureLod(uHeat, p.xz * 0.7 + p.y * 0.31, near).r - 0.46, n2 = textureLod(uHeat, p.yz * 0.7 - p.x * 0.27 + 0.4, near).r - 0.46, n3 = textureLod(uHeat, p.xy * 2.1 + p.z * 0.53, near).r - 0.46;
    vec4 m = texture(uGas, (p + vec3(n1, n2, n3 * 0.6) * 0.15) / uBox * 0.5 + 0.5); float dust = m.r * m.r, glow = m.g * m.g; if (dust + glow < 0.002) continue;
    float n4 = textureLod(uHeat, p.zx * 5.3 + p.y * 1.7, near).r - 0.46; dust *= max(0.0, 1.0 + 2.2 * (n1 + n3 + n4)); glow *= max(0.0, 1.0 + 2.0 * (n2 + n3 + n4));
    vec3 e = glow * mix(uEdge, uHot, smoothstep(0.05, 0.62, m.b)) * 2.6 + dust * m.a * uDust * 7.0, k = dust * vec3(12.0, 16.0, 22.0) * 1.5; vec3 T = exp(-k * dt); col += clear * e * dt * uGain; clear *= T; if (clear.r < 0.01) break;
  }
  o = vec4(col, 1.0 - dot(clear, vec3(0.333)));
}`;
export const load = (gl, v) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, v.w, v.h, v.d, 0, gl.RGBA, gl.UNSIGNED_BYTE, v.bytes); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); return t; };
/** How the gas is colored: by the oxygen near the stars, the hydrogen and sulfur at the edge, and the dust. */
export const LOOKS = [[[0.2, 0.62, 0.66], [1, 0.42, 0.24], [0.5, 0.26, 0.13]], [[0.62, 0.3, 0.42], [1, 0.2, 0.2], [0.42, 0.22, 0.14]], [[0.28, 0.5, 0.85], [0.95, 0.5, 0.3], [0.46, 0.27, 0.17]], [[0.5, 0.42, 0.5], [1, 0.3, 0.32], [0.55, 0.3, 0.16]], [[0.16, 0.7, 0.5], [0.95, 0.62, 0.25], [0.42, 0.25, 0.12]], [[0.4, 0.55, 0.95], [0.6, 0.55, 0.95], [0.3, 0.3, 0.42]]];
export function paint(e, P, cam, vol, frame, look, gain) {
  const gl = e.gl, u = e.use(P, cam), [a, b, c] = LOOKS[look % LOOKS.length]; gl.uniform3fv(u.uCam, cam.n.map(v => v * cam.alt)); gl.uniformMatrix3fv(u.uFrame, false, frame); gl.uniform3f(u.uBox, 1, 1, vol.d / vol.w); gl.uniform1f(u.uFrameNo, e.frame % 64); gl.uniform1f(u.uGain, gain);
  gl.uniform3fv(u.uHot, a); gl.uniform3fv(u.uEdge, b); gl.uniform3fv(u.uDust, c); bind(gl, P, 'uHeat', 3, e.gas.temperature); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, vol.tex); gl.uniform1i(u.uGas, 4); e.full();
}
