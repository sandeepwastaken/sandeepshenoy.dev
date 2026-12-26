// The pieces a ring is made of. From afar a ring is a sheet; within a few hundred kilometers it comes apart into separate
// lumps, from boulders down to pebbles, each on its own orbit. How many there are of each size follows what Cassini's radio
// signals found (Zebker+ 1985, Cuzzi+ 2009): every size up to about ten meters covers as much of the ring as the next, and
// larger ones quickly grow rare. The camera drifts along with the ring, so only the difference in speed shows: the inner
// rows overtake the outer ones, as Kepler's law has it.
import { cross } from './engine.js?v=86b263817c';
import { bind, compileAll } from './gpu.js?v=4347bdabb9';
import { lumpShape } from './moons.js?v=58e4c67e69';

const KINDS = 6, W = 512, H = 256, LEAST = 0.5, SIZES = 21, KNEE = 64, FLOATS = 16, MOST = 20000, DEEP = 24;
/** From far off the largest pieces are drawn bigger than they are, never wider than this on the sky (radians), and shrink to
 * their true size as one comes near: there would be nothing to see until the last few kilometers. */
const SWELL = 0.013;
/** Orbits run this many times faster than they do, or their drift past each other could hardly be seen. */
const HASTE = 40;
const VS = `#version 300 es
precision highp float; precision highp sampler2DArray;
layout(location=0) in vec3 aDir; layout(location=1) in vec4 aAt; layout(location=2) in vec4 aTurn; layout(location=3) in vec4 aTone; layout(location=4) in vec4 aMore;
uniform vec3 uRight, uUp, uLook; uniform vec2 uTan; uniform sampler2DArray uShapes; uniform float uFocal;
out vec3 vDir, vPos, vN; flat out vec4 vTone, vMore; flat out vec4 vTurn; flat out float vSize, vLod;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  float d = length(aAt.xyz), px = aAt.w / max(d, 1e-3) * uFocal; vLod = clamp(log2(${W}.0 / 6.2832 / max(px, 1.0)), 0.0, 6.0);
  vec2 uv = vec2(atan(aDir.y, aDir.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(aDir.z, -1.0, 1.0)) / 3.14159265);
  vec3 stretch = vec3(1.0, aMore.y, aMore.z); vec3 q = aDir * textureLod(uShapes, vec3(uv, aMore.x), max(vLod - 1.0, 0.0)).a * stretch, p = aAt.xyz + turn(aTurn, q * aAt.w);
  vDir = aDir; vN = q; vPos = p; vTone = aTone; vMore = aMore; vTurn = aTurn; vSize = aAt.w;
  // Pebbles at arm's length and boulders at the horizon share one depth scale, so it runs by powers.
  float w = dot(p, uLook); gl_Position = vec4(dot(p, uRight) / uTan.x, dot(p, uUp) / uTan.y, (log2(max(w, 0.02) / 0.02) / 32.0 * 2.0 - 1.0) * w, w);
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vDir, vPos, vN; flat in vec4 vTone, vMore; flat in vec4 vTurn; flat in float vSize, vLod;
uniform sampler2DArray uShapes, uPhotoC, uPhotoN; uniform vec3 uSun, uTo; uniform float uShow, uShine, uIcy, uPhotos; out vec4 o;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 d = normalize(vDir), stretch = vec3(1.0, vMore.y, vMore.z); vec2 uv = vec2(atan(d.y, d.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(d.z, -1.0, 1.0)) / 3.14159265);
  vec4 s = textureLod(uShapes, vec3(uv, vMore.x), vLod); vec3 n = normalize(s.xyz / stretch); float hollow = s.a - textureLod(uShapes, vec3(uv, vMore.x), 5.0).a;
  // The grain is photographs of real broken rock, laid on from three sides.
  vec3 tone = vTone.rgb; float pit = 1.0;
  if (uPhotos > 0.5) {
    vec3 q = vN * min(vSize, 9.0) / 1.7 + vMore.w * 7.3, a = pow(abs(n), vec3(4.0)); a /= a.x + a.y + a.z; vec3 g = vec3(0.0), c = vec3(0.0), far = vec3(0.0);
    vec2 P[3] = vec2[](q.yz, q.zx, q.xy); vec3 A[3] = vec3[](vec3(0, 1, 0), vec3(0, 0, 1), vec3(1, 0, 0)), B[3] = vec3[](vec3(0, 0, 1), vec3(1, 0, 0), vec3(0, 1, 0));
    for (int i = 0; i < 3; i++) {
      vec3 m = texture(uPhotoN, vec3(P[i], 2.0)).rgb, m2 = texture(uPhotoN, vec3(P[i] * 0.13 + 0.4, 2.0)).rgb; vec2 v = (m.rg * 2.0 - 1.0) * 0.9 + (m2.rg * 2.0 - 1.0) * 1.1; g += a[i] * (A[i] * v.x - B[i] * v.y);
      c += a[i] * texture(uPhotoC, vec3(P[i], 2.0)).rgb / vec3(0.121, 0.061, 0.032); far += a[i] * texture(uPhotoC, vec3(P[i] * 0.13 + 0.4, 2.0)).rgb / vec3(0.121, 0.061, 0.032); pit = mix(pit, m.b, a[i] * 0.5);
    }
    n = normalize(n + g * 0.75); float k = dot(c, vec3(0.33)), k2 = dot(far, vec3(0.33)); tone *= clamp(mix(1.0, k, 0.5) * mix(1.0, k2, 0.55), 0.25, 1.9);
    // Dust and soot gather in the hollows of dirty ice.
    float dirt = smoothstep(1.05, 0.55, k2) * uIcy; tone = mix(tone, tone * vec3(0.5, 0.4, 0.31), dirt * 0.65);
  }
  tone *= clamp(1.0 + hollow * 3.0, 0.5, 1.25);
  n = normalize(turn(vTurn, n)); vec3 v = normalize(-vPos), r = normalize(turn(vTurn, d)); float mu0 = max(dot(n, uSun), 0.0), mu = max(dot(n, v), 0.04);
  float round_ = smoothstep(-0.12, 0.16, dot(r, uSun)), lit = mu0 * (0.45 + 0.9 / (mu0 + mu + 0.35)) * round_;
  vec3 h = normalize(uSun + v); float glint = uIcy * pow(max(dot(n, h), 0.0), 60.0) * 0.5 * round_ * step(0.001, mu0);
  // Ice lets a little light through its thin edges.
  float edge = uIcy * 0.1 * pow(max(dot(-v, uSun), 0.0), 3.0) * pow(1.0 - mu, 2.0);
  vec3 near = vec3(1.0, 0.9, 0.74) * uShine * (0.5 + 0.5 * dot(n, uTo)) * (0.4 + 0.6 * clamp(1.0 + hollow * 4.0, 0.0, 1.0));
  vec3 col = tone * (vec3(1.0, 0.975, 0.94) * vTone.a * (lit + edge) * 1.12 + near) + glint * vTone.a * vec3(0.9, 0.95, 1.0);
  o = vec4(col, 1.0) * uShow;
}`;
/** A ball of triangles, cut finer each round. */
function ball(rounds) {
  const g = (1 + Math.sqrt(5)) / 2, unit = p => { const l = Math.hypot(...p); return p.map(v => v / l); }; let P = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < rounds; k++) { const mid = new Map(), half = (a, b) => { const key = a < b ? a * 1e5 + b : b * 1e5 + a; if (!mid.has(key)) mid.set(key, P.push(unit(P[a].map((v, i) => v + P[b][i]))) - 1); return mid.get(key); }; F = F.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
  return { points: new Float32Array(P.flat()), faces: new Uint16Array(F.flat()) };
}
const mixed = h => { h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 13), 0x3335b369); return (h ^ (h >>> 16)) >>> 0; };
const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);

export class Rubble {
  constructor(e, relief) { this.e = e; this.relief = relief; this.T = 0; this.lead = 0; this.count = 0; }
  load() {
    return this.loading ??= (async () => {
      const gl = this.e.gl; this.relief.load(); this.relief.photos(); const [{ rock }] = await Promise.all([compileAll(gl, { rock: [VS, FS] }), this.relief.loading]); this.rock = rock;
      const t = this.shapes = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 7, gl.RGBA16F, W, H, KINDS);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, k === gl.TEXTURE_MIN_FILTER ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      for (let i = 0; i < KINDS; i++) { const s = lumpShape(4177 + i * 311); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, W, H, 1, gl.RGBA, gl.FLOAT, s.data); await new Promise(r => setTimeout(r, 30)); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      const few = this.few = (window.Pace?.level ?? 0) > 0; this.half = few ? 30 : 46; this.data = [0, 1, 2].map(k => new Float32Array(FLOATS * [MOST, 3000, 240][k]));
      this.lods = [0, few ? 2 : 3, few ? 4 : 5].map((rounds, k) => {
        const { points, faces } = ball(rounds), vao = gl.createVertexArray(), at = gl.createBuffer(); gl.bindVertexArray(vao); const p = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        const f = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, f); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, at); gl.bufferData(gl.ARRAY_BUFFER, this.data[k].byteLength, gl.DYNAMIC_DRAW);
        for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); } gl.bindVertexArray(null); return { vao, at, n: faces.length };
      });
      this.ready = true;
    })().catch(err => console.warn('ring pieces', err));
  }
  /** How far the camera is from a world's ring, and where over it. eye: from the world's middle, in km. */
  /** Is what lies along dir, far km off, behind a thick part of the ring? */
  static veils(b, eye, dir, far) { const bytes = b.ringSlot?.bytes; if (!b.rings || !bytes) return false; const dt = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], t = -dt(eye, b.pole) / dt(dir, b.pole); if (!(t > 0 && t < far * 0.98)) return false; const u = (Math.hypot(...eye.map((v, i) => v + dir[i] * t)) / b.km - b.rings[0]) / (b.rings[1] - b.rings[0]); return u > 0 && u < 1 && bytes[Math.floor(u * bytes.length / 4) * 4 + 3] >= 110; }
  static over(b, eye) { const h = eye[0] * b.pole[0] + eye[1] * b.pole[1] + eye[2] * b.pole[2], r = Math.sqrt(Math.max(0, eye[0] ** 2 + eye[1] ** 2 + eye[2] ** 2 - h * h)), out = Math.max(b.rings[0] * b.km - r, r - b.rings[1] * b.km, 0); return { h, r, gap: Math.hypot(h, out) }; }
  /** Near enough for the sheet to show its grain. */
  nigh(b, eye) { return Rubble.over(b, eye).gap < 21000; }
  /** Drift along with the ring below: where over it the camera is, and how far the ring there has carried it. */
  follow(b, eye) {
    const Z = b.pole, seed = Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; let X = cross(Z, seed); const xl = Math.hypot(...X); X = X.map(v => v / xl); const Y = cross(Z, X), rc = Rubble.over(b, eye).r;
    let a = Math.atan2(eye[0] * Y[0] + eye[1] * Y[1] + eye[2] * Y[2], eye[0] * X[0] + eye[1] * X[1] + eye[2] * X[2]); if (this.b === b && this.a !== undefined) a += Math.round((this.a - a) / 6.283185307) * 6.283185307; else this.lead = 0, this.T = 0; this.b = b; this.a = a;
    const now = performance.now(), dt = Math.min(0.1, (now - (this.at ?? now)) / 1000); this.at = now; const mass = b.mass ?? ({ Saturn: 95.2, Jupiter: 317.8, Uranus: 14.5, Neptune: 17.1 }[b.name] ?? 20), GM = 3.986e14 * mass, spin = m => Math.sqrt(GM / (m * m * m)), R = rc * 1000; this.T += dt * HASTE; this.lead += dt * HASTE * spin(R);
    const co = Math.cos(a), si = Math.sin(a), along = (a - spin(R) * this.T + this.lead) * R; this.way = { Z, X, Y, a, R, spin, out: X.map((v, i) => v * co + Y[i] * si), along: X.map((v, i) => -v * si + Y[i] * co) };
    // Where the grain of the sheet begins, for each of its sizes.
    this.way.grit = Array.from({ length: 16 }, (_, k) => { const l = 256 * 2 ** (k - 1); return [R / l % 1, along / l % 1]; }).flat(); return this.way;
  }
  /** Sort out which pieces can be seen, and where they are now. */
  gather(b, eye, cam, sun, { h, r: rc }) {
    const e = this.e, { Z, X, Y, a, R, spin } = this.way;
    const co = Math.cos(a), si = Math.sin(a), out = X.map((v, i) => v * co + Y[i] * si), along = X.map((v, i) => -v * si + Y[i] * co), bytes = b.ringSlot.bytes, wide = bytes.length / 4, from = b.rings[0] * b.km * 1000, span = (b.rings[1] - b.rings[0]) * b.km * 1000, up = h * 1000, N = this.half, D = this.data, n = [0, 0, 0], far = e.focal;
    const cl = cam.look, sideX = Math.hypot(e.tan[0], 1), sideY = Math.hypot(e.tan[1], 1), k = sun[0] * Z[0] + sun[1] * Z[1] + sun[2] * Z[2], ms = Math.max(0.32, Math.abs(k)), sunny = Math.sign(k) || 1, high = Math.max(0, Math.abs(up) - DEEP * 2); this.nearest = 1e9;
    const dotOf = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], lo = [dotOf(out, cl), dotOf(along, cl), dotOf(Z, cl)], ro = [dotOf(out, cam.right), dotOf(along, cam.right), dotOf(Z, cam.right)], uo = [dotOf(out, cam.up), dotOf(along, cam.up), dotOf(Z, cam.up)], so = [dotOf(out, sun), dotOf(along, sun), k], Rp = b.km * 1000;
    for (let L = SIZES - 1; L >= 0; L--) {
      const s = LEAST * 2 ** L, large = s > KNEE, reach = (large ? N * 0.8 : N) * s; if (reach < high) break; const rare = large ? 0.62 : 1, cap = large ? 0.2 * KNEE * (s / KNEE) ** 0.32 : 1e9, deep = Math.min(DEEP, 9 + s) + Math.min(s, KNEE) * 0.1, i0 = Math.floor(R / s), flat = Math.sqrt(reach * reach - high * high), rows = Math.ceil(flat / s), B = 8;
      for (let i = i0 - rows; i <= i0 + rows; i++) {
        const m = (i + 0.5) * s, u = (m - from) / span; if (u <= 0 || u >= 1) continue; const t = Math.min(wide - 1, Math.floor(u * wide)) * 4, solid = bytes[t + 3] / 255; if (solid < 0.004) continue;
        // Even a ring too thin to see has its pieces: only far between.
        const dx = m - R, most = Math.sqrt(Math.max(0, flat * flat - dx * dx)), full = Math.min(0.8, 0.9 * solid ** 0.62) * rare, thick = -Math.log(1 - Math.min(0.97, solid)), c0 = linear[bytes[t]], c1 = linear[bytes[t + 1]], c2 = linear[bytes[t + 2]], turned = (this.a - spin(m) * this.T + this.lead) * m / s, j0 = Math.floor(turned), J = Math.ceil(most / s);
        for (let q = -J; q <= J; q += B) {
          // Leave out whole stretches that lie outside the view.
          const y = (q + B / 2 - (turned - j0)) * s, z = -up, w = dx * lo[0] + y * lo[1] + z * lo[2], loose = s * B * 0.75 + deep * 2; if (w < -loose || Math.abs(dx * ro[0] + y * ro[1] + z * ro[2]) > w * e.tan[0] + loose * sideX || Math.abs(dx * uo[0] + y * uo[1] + z * uo[2]) > w * e.tan[1] + loose * sideY) continue;
          for (let jj = q; jj < q + B; jj++) {
            const j = j0 + jj; let g = mixed(Math.imul(i, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ (L * 0x1b873593)); const roll = () => (g = Math.imul(g, 1664525) + 1013904223 >>> 0, (g >>> 8) / 16777216);
            // Their own weak pull herds them into long loose clumps, which the shear drags askew.
            const herd = mixed(Math.imul(i >> 2, 0x9e3779b1) ^ Math.imul((j + i * 2) >> 4, 0x5bd1e995) ^ L) / 4294967296; if (roll() > full * (0.35 + 1.3 * herd)) continue;
            const size = s * (0.075 + 0.2 * roll() ** 2.2), px = dx + (roll() - 0.5) * s * 0.8, ang = (jj + 0.1 + 0.8 * roll() - (turned - j0)) * s / m, half = Math.sin(ang / 2), py = m * Math.sin(ang), qx = px - 2 * m * half * half, fz = (roll() + roll() + roll() - 1.5) / 1.5, pz = fz * deep - up;
            let d = Math.sqrt(qx * qx + py * py + pz * pz), grow = Math.min(1, Math.max(0, (reach - d) / (reach * 0.3))); if (grow <= 0) continue; const true_ = large ? Math.min(size, cap * size / s * 5) : size, r = (large ? Math.min(size, true_ + d * SWELL * (0.35 + size / s * 2.4)) : size) * grow, away = Math.sqrt(1 + (1.7 * r / d) ** 2); d *= away; const pix = r / d * far; if (pix < 0.55) continue; { const near_ = -(R * qx + up * pz) / (qx * qx + py * py + pz * pz); if (near_ > 0 && near_ < 1 && (R + qx * near_) ** 2 + (py * near_) ** 2 + (up + pz * near_) ** 2 < Rp * Rp) continue; }      // behind the planet
            const w2 = (qx * lo[0] + py * lo[1] + pz * lo[2]) * away; if (w2 < -r) continue; if (Math.abs(qx * ro[0] + py * ro[1] + pz * ro[2]) * away > w2 * e.tan[0] + r * sideX * 1.1 || Math.abs(qx * uo[0] + py * uo[1] + pz * uo[2]) * away > w2 * e.tan[1] + r * sideY * 1.1) continue;
            let kind = pix > 70 ? 2 : pix > 5 ? 1 : 0; while (kind >= 0 && n[kind] * FLOATS >= D[kind].length) kind--; if (kind < 0) continue; const A = D[kind], o = n[kind]++ * FLOATS; if (d - r < this.nearest) this.nearest = d - r;
            for (let v = 0; v < 3; v++) A[o + v] = (out[v] * qx + along[v] * py + Z[v] * pz) * away; A[o + 3] = r;
            // Struck now and then, they all tumble; the small ones faster.
            const tz = roll() * 2 - 1, ta = roll() * 6.283, tr = Math.sqrt(1 - tz * tz), turnBy = roll() * 6.283 + this.T / HASTE * (roll() - 0.5) * 0.9 / Math.sqrt(1 + size), sh = Math.sin(turnBy / 2); A[o + 4] = tr * Math.cos(ta) * sh; A[o + 5] = tr * Math.sin(ta) * sh; A[o + 6] = tz * sh; A[o + 7] = Math.cos(turnBy / 2);
            const shade = 0.78 + 0.6 * roll(), warm = (roll() - 0.5) * 0.16, X_ = m + qx - dx, al = (X_ * so[0] + py * so[1] + pz * so[2]) / Rp, off = Math.sqrt(Math.max(0, (X_ * X_ + py * py) / (Rp * Rp) - al * al)), open = al < 0 ? Math.min(1, Math.max(0, (off - 0.9985) / 0.003)) : 1;
            A[o + 8] = c0 * shade * (1 + warm); A[o + 9] = c1 * shade; A[o + 10] = c2 * shade * (1 - warm); A[o + 11] = open * (1 + 1.5 * Math.min(1, d / 5000)) * (0.34 + 0.66 * Math.exp(-Math.min(1.5, thick) * (0.5 - 0.5 * fz * sunny) / ms));
            A[o + 12] = Math.floor(roll() * KINDS); A[o + 13] = 0.72 + 0.4 * roll(); A[o + 14] = 0.62 + 0.42 * roll(); A[o + 15] = roll();
          }
        }
      }
    }
    return n;
  }
  /** eye: where the camera is from the world's middle, in km. sun: the way to the light. */
  draw(b, eye, cam, sun, show) {
    this.count = 0; if (!b.rings || !b.ringSlot?.bytes || show < 0.02 || this.e.plain) return; const above = Math.hypot(...eye) / b.km - 1; if (above < 0.12) return;      // from the ground, and from under the sky, a ring is only a band of light: no piece of it can be told apart
    show *= Math.min(1, (above - 0.12) / 0.06); const there = Rubble.over(b, eye), reach = (this.half ?? 46) * LEAST * 2 ** (SIZES - 1) / 1000; if (there.gap > reach * 2.5) return; this.load(); if (!this.ready || there.gap > reach) return;
    const e = this.e, gl = e.gl, n = (this.b === b || this.follow(b, eye), this.gather(b, eye, cam, sun, there)); this.count = n[0] + n[1] + n[2]; if (!this.count) return; const S = this.relief; S.room();
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(0, 0, e.W, e.H); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
    const P = this.rock, u = e.use(P, cam), l = Math.hypot(...eye), to = eye.map(v => -v / l), photos = S.sheets; S.bind3(P, 'uShapes', 0, this.shapes); S.bind3(P, 'uPhotoC', 1, photos?.C ?? S.none3); S.bind3(P, 'uPhotoN', 2, photos?.N ?? S.none3); gl.uniform1f(u.uPhotos, photos ? 1 : 0);
    gl.uniform3fv(u.uSun, sun); gl.uniform3fv(u.uTo, to); gl.uniform1f(u.uFocal, e.focal); gl.uniform1f(u.uShow, show); gl.uniform1f(u.uShine, 0.075 + 0.12 * (b.km / l) ** 2 * Math.max(0, 0.5 - 0.5 * to.reduce((q, v, i) => q + v * sun[i], 0))); gl.uniform1f(u.uIcy, b.name === 'Saturn' || (b.exo || b.T) && b.T < 200 ? 1 : 0.15); gl.uniform2fv(u.uTan, e.tan);
    for (let k = 0; k < 3; k++) if (n[k]) { const m = this.lods[k]; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.at); gl.bufferData(gl.ARRAY_BUFFER, this.data[k].byteLength, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data[k], 0, n[k] * FLOATS); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, n[k]); }
    gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.out); gl.blitFramebuffer(0, 0, e.W, e.H, 0, 0, e.W, e.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    e.toHdr(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(S.copy.p); bind(gl, S.copy, 'uSrc', 0, S.tex); gl.bindVertexArray(e.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
