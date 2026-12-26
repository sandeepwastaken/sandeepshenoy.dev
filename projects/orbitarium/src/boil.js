// Water at a rolling boil, as a moving map of heights. Steam comes up in gulps: each heaves the surface into a dome, breaks through, throws a
// ring outward and a spurt upward. Between the large ones smaller bubbles swell, thin and burst. The froth they leave is pushed into the seams between.
// Kept as a picture that joins up at its edges; smaller copies of it are its true averages, so from afar the sea has the color it has close by.
import { compileAll, FULL_VS, target } from './gpu.js?v=4347bdabb9';

/** How many ground tiles (each some 8 m on Earth) one picture covers. */
export const SPAN = 8;
const FS = `#version 300 es
precision highp float; precision highp int; uniform float uTime, uSide; uniform sampler2D uHills; out vec4 o;
vec4 lucks(ivec2 c, int s) { uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u + uint(s) * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435761u; h ^= h >> 15; return vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0; }
void main() {
  vec2 uv = gl_FragCoord.xy / uSide; float high = 0.0, froth = 0.0, pale = 0.0;
  // Nothing is round for long: the whole surface is dragged about by its own currents.
  vec4 n1 = textureLod(uHills, uv * 2.0 + uTime * vec2(0.004, 0.003), 4.0), n2 = textureLod(uHills, uv * 5.0 - uTime * vec2(0.013, 0.006), 3.6), n3 = textureLod(uHills, uv * 13.0 + uTime * vec2(0.02, -0.031), 2.4); float torn = (n2.a - 0.4) * 0.6 + (n3.a - 0.4) * 0.5;
  uv += (n1.rg - 0.5) * 0.022 + (n2.rg - 0.5) * 0.011;
  for (int k = 0; k < 4; k++) {
    float fz = k == 0 ? 1.0 : k == 1 ? 0.85 : k == 2 ? 0.4 : 0.16; int N = k == 0 ? 9 : k == 1 ? 19 : k == 2 ? 53 : 131; float C = float(N), tall = k == 0 ? 1.3 : k == 1 ? 0.55 : k == 2 ? 0.17 : 0.06; vec2 Q = uv * C; ivec2 I = ivec2(floor(Q));
    for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) {
      ivec2 cell = I + ivec2(i, j), at = (cell % N + N) % N; vec4 u = lucks(at, 41 + k); float T = (k == 0 ? 3.4 : k == 1 ? 2.1 : k == 2 ? 1.2 : 0.7) * (0.7 + 0.8 * u.z), ph = uTime / T + u.w * 7.0, n = floor(ph), f = ph - n; vec4 v = lucks(at + ivec2(int(mod(n, 97.0)) * 131), 61 + k); if (v.w < 0.12) continue;
      vec2 d = Q - vec2(cell) - 0.5 - 0.7 * (v.xy - 0.5); float R = 0.5 * (0.45 + 0.7 * v.z), l = length(d) * (1.0 + torn * (k < 2 ? 0.9 : 0.35)), big = tall * (0.35 + 0.9 * v.z);
      if (f < 0.46) {      // rising
        float up = smoothstep(0.0, 0.46, f), rr = R * (0.45 + 0.55 * up), x = l / rr; if (x < 1.0) { float h = 1.0 - x * x; h = mix(h * h, sqrt(h), k < 2 ? 0.55 * up : 0.9); high += big * up * h; pale = max(pale, h * up * (k < 2 ? 1.0 : 0.4)); froth *= 1.0 - 0.75 * h * up; } froth = max(froth, smoothstep(0.86, 1.02, x) * smoothstep(1.4, 1.08, x) * up * 0.7 * fz);
      } else {      // broken: a hollow, a ring running out, a spurt from the middle that falls back
        float go = (f - 0.46) / 0.54, left = 1.0 - go, at_ = R * (0.75 + 1.05 * sqrt(go)), w = R * (0.15 + 0.22 * go), ring = exp(-pow((l - at_) / w, 2.0)), jet = k < 3 ? exp(-pow(l / (R * 0.16), 2.0)) * 4.0 * go * max(0.0, 1.0 - 2.1 * go) : 0.0;
        high += big * (ring * left * left * 0.62 * (1.0 + 1.6 * torn) - 0.4 * exp(-pow(l / (R * 0.6), 2.0)) * left * left * smoothstep(0.0, 0.12, go) + jet * 1.5);
        float inside = smoothstep(at_ * 1.05, at_ * 0.5, l), lace = smoothstep(0.02 + 0.3 * go, 0.16 + 0.3 * go, torn + 0.3 * left); froth = max(froth, max(ring * smoothstep(-0.25, 0.12, torn + 0.3 * left) * (0.25 + 0.75 * left), max(inside * lace * left, min(jet * 2.0, 1.0))) * fz); pale = max(pale, inside * left);
      }
    }
  }
  // Old froth gathers in the low seams, stretched into strings.
  float seam = smoothstep(0.12, -0.12, high) * smoothstep(0.03, 0.12, torn + 0.4 * (n1.a - 0.4)); froth = max(froth, seam * 0.55);
  // Billows for the steam: heaped round lumps inside larger ones.
  float puff = 0.0; vec2 P = gl_FragCoord.xy / uSide; for (int k = 0; k < 4; k++) { int N = k == 0 ? 4 : k == 1 ? 9 : k == 2 ? 21 : 47; vec2 Q = P * float(N); ivec2 I = ivec2(floor(Q)); float near_ = 2.0; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { ivec2 cell = I + ivec2(i, j); vec2 v = lucks((cell % N + N) % N, 91 + k).xy; vec2 d = vec2(cell) + 0.5 + 0.42 * vec2(sin(v.x * 6.283 + uTime * 0.12), cos(v.y * 6.283 + uTime * 0.1)) - Q; near_ = min(near_, dot(d, d)); } puff += (k == 0 ? 0.46 : k == 1 ? 0.28 : k == 2 ? 0.17 : 0.09) * (1.0 - min(near_ * 1.1, 1.0)); }
  o = vec4(high, clamp(froth, 0.0, 1.0), clamp(pale, 0.0, 1.0), puff);
}`;
export class Boil {
  constructor(e) { this.e = e; compileAll(e.gl, { pass: [FULL_VS, FS] }).then(p => { this.pass = p.pass; }); }
  /** The picture as it is now, or null while it is still being made ready. */
  now(hills) {
    if (!this.pass) return null; const e = this.e, gl = e.gl; if (this.at === e.frame) return this.map.tex; this.at = e.frame; const N = 1024; gl.activeTexture(gl.TEXTURE0); this.map ??= target(gl, N, N, { mips: true, repeat: true });
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, this.map.fb); gl.viewport(0, 0, N, N); gl.useProgram(this.pass.p); gl.uniform1f(this.pass.u.uTime, e.time % 36000); gl.uniform1f(this.pass.u.uSide, N); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hills); gl.uniform1i(this.pass.u.uHills, 0); gl.bindVertexArray(e.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, this.map.tex); gl.generateMipmap(gl.TEXTURE_2D); e.toHdr(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); return this.map.tex;
  }
}
