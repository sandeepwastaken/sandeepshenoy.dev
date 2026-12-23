// Planets, moons and the star they share, at their true places and sizes, lit from where the star
// really is. Used on its own when a world is the destination, and by star.js for what circles it.
import { strip } from './rings.js?v=dfac6583e9';
import { compileAll, bind } from './gpu.js?v=4347bdabb9';
import { cross, unit, wrap } from './engine.js?v=f01916226a';
import { blackbody } from './physics.js?v=430b849635';
import { make } from './cloud.js?v=2dd4b44257';

const TILES = [14, 133, 1240];      // how often the scarred ground repeats round a quarter turn
const VS = `#version 300 es
uniform vec2 uCenter, uHalf;
void main() { gl_Position = vec4(uCenter + (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * uHalf, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uRight, uUp, uLook, uN, uSun, uTint, uPole, uMist;
uniform vec2 uTan, uSize, uRings, uCenter;
uniform float uAlt, uPixel, uStarR, uCraters, uSloped, uLava, uGlow, uTime, uDpr, uShow, uDisc, uDetail, uLit;
uniform vec4 uSky, uShade[4], uCloud;      // clouds: how thick, where, and which way round
uniform vec2 uBase[${TILES.length * 3}];
uniform mat3 uFrame;
uniform int uKind;                      // 0 rock, 1 clouds, 2 the star, 3 too small to see as a disc
uniform sampler2D uMap, uSlopes, uScars, uRing, uHeat, uClouds;
out vec4 o;
const float PI = 3.14159265;
const float TILE[${TILES.length}] = float[](${TILES.map(t => (t / (Math.PI / 2)).toFixed(5)).join(', ')});
vec3 turn(vec3 p, int f) { return f == 0 ? p.yzx : f == 1 ? p.zxy : p; }
vec3 back(vec3 p, int f) { return f == 0 ? p.zxy : f == 1 ? p.yzx : p; }
// Measured from the point straight below, whose place was worked out in double precision.
vec2 place(vec3 p, vec3 n, vec3 dn, int f, int s) {
  vec3 a = turn(p, f), b = turn(n, f), d = turn(dn, f);
  if (dot(dn, dn) < 0.01 && abs(b.z) > 0.35) { vec2 q = (d.xy * b.z - b.xy * d.z) / (b.z * (b.z + d.z)), q0 = b.xy / b.z; return uBase[s * 3 + f] + atan(q / (1.0 + q0 * (q0 + q))) * TILE[s]; }
  return atan(a.xy / a.z) * TILE[s];
}
float luck(ivec2 c, int s) { uint h = uint(c.x & 127) * 374761393u + uint(c.y & 127) * 668265263u + uint(s) * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return float(h & 65535u) / 65536.0; }
// Every patch of ground is cut from another part of the scarred square and turned another way, so nothing repeats.
vec4 scarred(vec2 q, int s, float l) {
  vec2 c = floor(q), f = q - c; ivec2 I = ivec2(c); bool low = f.x + f.y < 1.0;
  vec3 w = low ? vec3(1.0 - f.x - f.y, f.x, f.y) : vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x); vec4 sum = vec4(0.0); float all = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = pow(w[i], 7.0); if (k < 0.0004) continue;
    ivec2 at = low ? (i == 0 ? I : i == 1 ? I + ivec2(1, 0) : I + ivec2(0, 1)) : (i == 0 ? I + ivec2(1, 1) : i == 1 ? I + ivec2(1, 0) : I + ivec2(0, 1));
    float a = luck(at, s) * 6.2831853, C = cos(a), S = sin(a); vec2 d = q - vec2(at); vec4 m = textureLod(uScars, vec2(C * d.x - S * d.y, S * d.x + C * d.y) * (0.8 + 0.5 * luck(at, s + 9)) + vec2(luck(at, s + 3), luck(at, s + 6)), l);
    vec2 g = m.rg * 255.0 - 128.0; sum += k * vec4(C * g.x + S * g.y, C * g.y - S * g.x, m.ba); all += k;
  }
  return sum / all;
}
// A picture enlarged through smooth curves (cubic B-splines) rather than straight lines, so its own points never show.
vec3 curved(vec2 uv, float W) {
  vec2 S = vec2(W, W * 0.5), q = uv * S - 0.5, f = fract(q), i = q - f; vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (i - 0.5 + w1 / g0) / S, b = (i + 1.5 + w3 / g1) / S;
  return g0.y * (g0.x * textureLod(uMap, a, 0.0).rgb + g1.x * textureLod(uMap, vec2(b.x, a.y), 0.0).rgb) + g1.y * (g0.x * textureLod(uMap, vec2(a.x, b.y), 0.0).rgb + g1.x * textureLod(uMap, b, 0.0).rgb);
}
uniform float uDust;
vec4 ringAt(float r, float wide) { float u = (r - uRings.x) / (uRings.y - uRings.x); float pix = max(wide / (uRings.y - uRings.x), 1e-5), whole = clamp(0.5 + min(u, 1.0 - u) / pix, 0.0, 1.0); if (whole <= 0.0) return vec4(0.0);
  vec4 there = textureLod(uRing, vec2(clamp(u, 0.0, 1.0), 0.5), clamp(log2(pix * float(textureSize(uRing, 0).x)), 0.0, 8.0)); there.a *= whole; return there; }

void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0, off = (v - uCenter) * uSize * 0.5;
  if (uKind == 3) { float r = length(off) / uDpr; float g = exp(-r * r / 1.6) + 0.12 * exp(-r * r / 14.0); o = vec4(uTint * g * uShow, 0.0); return; }
  vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y);
  float c = dot(uN, rd), b = (1.0 + uAlt) * c, q = uAlt * (2.0 + uAlt), s = length(cross(uN, rd)) * (1.0 + uAlt);
  float hit2 = uAlt < 40.0 ? b * b - q : 1.0 - s * s, foot = sqrt(q) * uPixel;
  float cover = c < 0.0 ? clamp(0.5 + (1.0 - s) / max(foot, 1e-9), 0.0, 1.0) : 0.0, t = 1e9;
  vec3 col = vec3(0.0); float a = 0.0;
  if (uKind == 2) {
    // Only the glare in the eye, for a star too small to show its face. The face itself is drawn by star.js.
    float r = length(off) / uDpr, R = uDisc / uDpr, l = max(r - R * 0.7, 0.0), small = 1.0 - smoothstep(4.0, 26.0, R);
    vec3 glare = mix(uTint, vec3(1.0), 0.35) * (0.9 / (1.0 + pow(l / 1.9, 2.6))) + uTint * 0.05 * exp(-l / 11.0);
    o = vec4((glare * small + mix(uTint, vec3(1.0), 0.5) * cover * 1.6 * (1.0 - smoothstep(1.5, 3.0, R))) * uShow, 0.0); return;
  }
  vec3 near = uAlt < 40.0 ? (1.0 + uAlt) * uN - rd * b : (1.0 + uAlt) * (uN - rd * c), p, dn;
  float root = sqrt(max(hit2, 0.0));
  if (uAlt < 40.0) { t = q / (-b + root); dn = uAlt * uN + rd * t; p = normalize(uN + dn); } else { t = -b - root; p = normalize(near - rd * root); dn = vec3(9.0); }
  if (cover > 0.0) {
    vec3 pb = uFrame * p, nb = uFrame * uN, db = uFrame * dn;
    float mu = max(-dot(p, rd), 0.02), spread = max(t, uAlt) * uPixel / sqrt(mu), W = float(textureSize(uMap, 0).x);
    vec2 uv = vec2(atan(pb.y, pb.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(pb.z, -1.0, 1.0)) / PI);
    float lod = max(0.0, log2(spread * W / 6.2832));
    // Close to the clouds the map runs out: finer wisps, drawn out along the winds, carry on from it.
    vec3 alb = pow(textureLod(uMap, uv, lod).rgb, vec3(2.2)) * uTint, n = p;
    if (uKind == 1 && uDetail > 0.0) {
      // Down among the clouds the map runs out. Between its points it is drawn through smooth curves, then finer weather is
      // grown: grains smeared along the way the wind blows there, round every storm and down every belt, each size bending the next.
      float close_ = uDetail * smoothstep(1.6, 0.0, lod); vec3 east0 = normalize(cross(uPole, p) + 1e-6), north0 = cross(p, east0); float lat = max(sqrt(1.0 - pb.z * pb.z), 0.12);
      vec3 even = curved(uv, W); alb = mix(alb, pow(even, vec3(2.2)) * uTint, smoothstep(1.0, 0.0, lod));
      vec2 px = vec2(1.0 / W, 2.0 / W) * 2.5; vec3 lum = vec3(0.3, 0.55, 0.15);
      vec2 rise = vec2(dot(textureLod(uMap, uv + vec2(px.x, 0.0), 1.5).rgb - textureLod(uMap, uv - vec2(px.x, 0.0), 1.5).rgb, lum) / lat, dot(textureLod(uMap, uv + vec2(0.0, px.y), 1.5).rgb - textureLod(uMap, uv - vec2(0.0, px.y), 1.5).rgb, lum));
      vec2 along = vec2(rise.y, -rise.x); if (along.x < 0.0) along = -along; along = normalize(along + vec2(0.035, 0.0));        // where nothing stands out, the wind runs along the belts
      vec2 sunward = normalize(vec2(dot(uSun, east0), -dot(uSun, north0)) + 1e-5); float amount = 1.0, relief = 0.0, size = 1.0 / W * 1.6;
      for (int k = 0; k < 4; k++) {
        float seen = smoothstep(1.2, 3.5, size * 6.2832 * lat / spread); if (seen <= 0.0) break;
        vec2 at = vec2(uv.x, uv.y * 0.5) / size + float(k) * 17.3; vec2 step_ = along * vec2(1.0 / lat, 1.0) * 0.85, off = normalize(sunward - along * dot(sunward, along) * 0.8 + 1e-5) * vec2(1.0 / lat, 1.0) * 0.9; float a = 0.0, b_ = 0.0;
        for (int t = -5; t <= 5; t++) { float g = 1.0 - abs(float(t)) * 0.165; vec2 c = at + step_ * float(t); a += g * (textureLod(uScars, c / 128.0, 0.0).r - 0.5); b_ += g * (textureLod(uScars, (c + off) / 128.0, 0.0).r - 0.5); }
        // Calm here, torn there: the streaks come and go in drifts, strongest where the map itself is busy.
        float torn = smoothstep(0.32, 0.68, textureLod(uScars, at / 128.0 / 11.0 + 0.4, 0.0).g) * (0.35 + 0.65 * smoothstep(0.0, 0.1, length(rise))) + 0.12, part = seen * torn * (1.0 - 0.17 * float(k));
        amount += part * a * 0.11; relief += part * (a - b_) * 0.15;
        float w = a * 0.9, C = cos(w), S = sin(w); along = vec2(C * along.x - S * along.y, S * along.x + C * along.y); size *= 0.36;
      }
      // Bright clouds stand higher: the side toward the sun is lit, the far side falls into shade.
      vec2 reach_ = sunward * vec2(1.0 / lat, 1.0) * vec2(1.0, 2.0) / W * 1.6; relief += dot(even - curved(uv + reach_, W), lum) * 2.6;
      alb *= clamp(mix(1.0, amount + relief * (0.5 + 0.8 * (1.0 - clamp(dot(p, uSun), 0.0, 1.0))), close_), 0.45, 1.7);
    }
    vec3 east = normalize(cross(uPole, p) + 1e-6), north = cross(p, east);
    if (uSloped > 0.0) { vec2 g = (textureLod(uSlopes, uv, max(0.0, log2(spread * float(textureSize(uSlopes, 0).x) / 6.2832))).rg * 255.0 - 128.0) / 200.0; n -= (east * g.x + north * g.y) * uSloped; }
    float low = 1.0;
    if (uCraters > 0.0) {
      vec3 w = abs(pb); int f = w.x > w.y && w.x > w.z ? 0 : w.y > w.z ? 1 : 2;
      float first = max(w.x, max(w.y, w.z)), second = max(min(w.x, w.y), max(min(w.x, w.z), min(w.y, w.z)));
      int g = f == 0 ? (w.y > w.z ? 1 : 2) : f == 1 ? (w.x > w.z ? 0 : 2) : (w.x > w.y ? 0 : 1);
      float seam = 0.5 + 0.5 * smoothstep(0.0, 0.05, first - second); vec3 lean = vec3(0.0); float shade = 0.0;
      for (int e = 0; e < 2; e++) { float part = e == 0 ? seam : 1.0 - seam; int F = e == 0 ? f : g; if (part <= 0.0) continue;
        for (int k = 0; k < ${TILES.length}; k++) {
          float l = max(0.0, log2(spread * TILE[k] * float(textureSize(uScars, 0).x))); if (l > 9.0) continue; vec4 m = scarred(place(pb, nb, db, F, k), k, l);
          vec2 sl = m.rg / 100.0; lean += part * back(vec3(sl * sign(turn(pb, F).z), 0.0), F) * (k == 0 ? 0.75 : 1.0);
          shade += part * (m.b - 0.5) * (k == 0 ? 0.8 : 0.5); if (k == 0) low += part * (m.a - 1.0);
        } }
      lean /= sqrt(1.0 + dot(lean, lean) * 2.0); // loose rock slides before it stands steeper than about 35 degrees
      n -= (lean * uFrame) * uCraters; alb *= clamp(1.0 + shade * 1.3 * uCraters, 0.4, 2.0);
    }
    // Water throws back a soft streak of its star.
    float glint = 0.0; if (uCloud.x > 0.0) { float wetness = 1.0 - textureLod(uMap, uv, lod).a; if (wetness > 0.0) glint = wetness * (0.5 * pow(max(dot(reflect(rd, p), uSun), 0.0), 90.0) + 0.1 * pow(max(dot(reflect(rd, p), uSun), 0.0), 12.0)); }
    n = normalize(n);
    float up = dot(p, uSun), lam = max(dot(n, uSun), 0.0) * smoothstep(-uStarR - 0.004, uStarR + 0.02, up), sun = 1.0, m = max(dot(n, -rd), 0.03);
    for (int i = 0; i < 4; i++) if (uShade[i].w > 0.0) { vec3 k = uShade[i].xyz - p; float al = dot(k, uSun); if (al > 0.0) { float soft = uStarR * al + 1e-4; sun *= smoothstep(uShade[i].w - soft, uShade[i].w + soft, length(k - uSun * al)); } }
    if (uRings.y > 0.0) { float h = dot(uSun, uPole), k = -dot(p, uPole) / (abs(h) < 1e-4 ? 1e-4 : h); if (k > 0.0) sun *= 1.0 - 0.82 * ringAt(length(p + uSun * k), spread + uStarR * k * 2.0).a; }
    // Bare ground throws light back at the sun, so a full moon has no dark edge. Clouds do.
    float shine = uKind == 0 ? lam / max(lam + m, 1e-3) * 1.7 * pow(lam, 0.18) : pow(lam, 0.92) * (0.62 + 0.38 * m) * 0.98;
    if (uCloud.x > 0.0) {      // Earth's own clouds, seen from orbit, turned to another place; their shadows fall beside them
      vec2 cuv = vec2(uv.x * uCloud.z + uCloud.y, uCloud.w > 0.0 ? uv.y : 1.0 - uv.y), side = vec2(dot(uSun, east), -dot(uSun, north)) * vec2(uCloud.z, uCloud.w) * 0.0011 / max(up, 0.25); float cl = max(0.0, lod - 0.3);
      float thick = smoothstep(0.1, 0.85, textureLod(uClouds, cuv, cl).r) * uCloud.x, dark = smoothstep(0.1, 0.85, textureLod(uClouds, cuv + side, cl + 0.6).r) * uCloud.x;
      alb = mix(alb * (1.0 - 0.55 * dark), uMist, thick); shine = mix(shine, pow(max(up, 0.0), 0.8) * 1.05, thick); glint *= 1.0 - thick;
    }
    col = alb * (shine * sun * uLit + 0.0035) + vec3(1.0, 0.95, 0.85) * glint * sun;
    if (uLava > 0.0) { // A lava sea wears a dark skin of plates that drift, crack and glow along their seams.
      float pool = 1.0 - textureLod(uMap, uv, lod).a, S = float(textureSize(uClouds, 0).x), seam = 0.0;
      for (int k = 0; k < 2; k++) { float F = k == 0 ? 0.8 : 2.7, l = max(0.0, log2(spread * F * S)); vec3 w = pow(abs(pb), vec3(9.0)); w /= w.x + w.y + w.z; for (int f = 0; f < 3; f++) if (w[f] > 0.02) { vec3 c = textureLod(uClouds, turn(pb, f).xy * F + float(k * 3 + f) * 0.37, l).rgb; seam += w[f] * (k == 0 ? 0.6 : 0.3) * smoothstep(0.17, 0.0, c.r) * (0.4 + c.g); } }
      float hot = smoothstep(0.05, 0.6, pool) * (0.13 + seam) * (0.55 + 0.45 * uLava) + pool * pool * 0.1;
      col = mix(col, col * 0.35, smoothstep(0.3, 0.8, pool)) + mix(vec3(0.9, 0.07, 0.008), vec3(2.2, 0.75, 0.14), clamp(hot, 0.0, 1.0)) * hot * 1.3; }
    if (uGlow > 0.0) col += vec3(1.0, 0.24, 0.05) * uGlow * 0.32 * (0.35 + 1.6 * dot(alb, vec3(0.4)));
    if (uSky.w > 0.0) { float day = smoothstep(-0.16, 0.35, up), thick = 1.0 - exp(-0.075 / mu); col = mix(col, uSky.rgb * day * 0.6 * uLit, thick * min(1.0, uSky.w * 90.0) * smoothstep(-0.1, 0.4, up)); }
    col *= cover; a = cover;
  }
  if (uSky.w > 0.0 && cover < 1.0 && c < 0.0) {
    float h = max(s - 1.0, 0.0), day = smoothstep(-0.2, 0.4, dot(normalize(near), uSun)), g = exp(-h / uSky.w) * (uKind == 1 ? 0.16 : 0.6) + exp(-h / (uSky.w * 4.0)) * (uKind == 1 ? 0.01 : 0.06);
    col += (1.0 - cover) * uSky.rgb * g * day; a += (1.0 - cover) * g * 0.3 * day;
  }
  if (uRings.y > 0.0) {
    vec3 O = (1.0 + uAlt) * uN; float den = dot(rd, uPole), tr = -dot(O, uPole) / (abs(den) < 1e-6 ? 1e-6 : den); vec3 k = O + rd * tr;
    vec3 out_ = k / max(length(k), 1e-6); vec4 r = tr > 0.0 ? ringAt(length(k), tr * uPixel * length(out_ - uPole * dot(out_, rd) / (abs(den) < 1e-4 ? 1e-4 : den))) : vec4(0.0);
    if (tr > 0.0 && r.a > 0.0) {
      float al = dot(k, uSun), d2 = dot(k, k) - al * al, dark = al < 0.0 ? smoothstep(0.97, 1.03, sqrt(d2)) : 1.0;
      float same = dot(O, uPole) * dot(uSun, uPole) > 0.0 ? 1.0 : mix(0.32, 1.0, uDust), cloth = clamp(r.a * (0.7 + 0.3 * min(1.0, 0.35 / abs(den))), 0.0, 0.97);
      vec3 rc = pow(r.rgb, vec3(2.2)) * vec3(1.0, 0.94, 0.84) * dark * same * cloth * 1.15 * uLit;
      rc *= 1.0 + uDust * 5.0 * pow(max(dot(rd, uSun), 0.0), 5.0);      // fine dust shines brightest when its star is behind it
      if (cover < 0.5 || tr < t) { col = rc + col * (1.0 - cloth); a = cloth + a * (1.0 - cloth); } else { col += rc * (1.0 - a); a += cloth * (1.0 - a); }
    }
  }
  o = vec4(col, a) * uShow;
}`;
const PATH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; uniform vec3 uRight, uUp, uLook; uniform vec2 uTan; out float along;
void main() { float f = dot(aPos, uLook); along = float(gl_VertexID) / 160.0; gl_Position = vec4(dot(aPos, uRight) / uTan.x, dot(aPos, uUp) / uTan.y, 0.0, f); }`;
const PATH_FS = `#version 300 es
precision highp float;
in float along; uniform vec3 uTint; uniform float uShow; out vec4 o; void main() { o = vec4(uTint * uShow * (0.25 + 0.75 * along * along), 0.0); }`;

const picture = src => new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => no(new Error('map missing')); i.src = src; });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Worlds {
  static create(e) { return e.worlds ??= compileAll(e.gl, { pass: [VS, FS], path: [PATH_VS, PATH_FS] }).then(p => new Worlds(e, p)); }
  constructor(e, p) {
    Object.assign(this, { e }, p); this.maps = new Map(); this.marks = [];
    const gl = e.gl; this.white = e.picture(1, 1, new Uint8Array([255, 255, 255, 255])); this.level = e.picture(1, 1, new Uint8Array([128, 128, 128, 255]));
    this.line = gl.createBuffer(); this.lineVao = gl.createVertexArray();
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line); gl.bufferData(gl.ARRAY_BUFFER, 161 * 12, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  map(name, load) {
    if (!this.maps.has(name)) {
      const slot = { tex: null }; this.maps.set(name, slot);
      slot.wait = load().then(t => { slot.tex = t; }).catch(err => { console.warn('map', name, err); });
    }
    return this.maps.get(name);
  }
  file(name) {
    return this.map(name, async () => {
      const small = (window.Pace?.level ?? 0) || Math.min(innerWidth, innerHeight) < 700, img = await picture(name === 'moon' ? `assets/moon-lroc-${small ? 2 : 4}k.jpg` : name === 'rings' ? 'assets/worlds/rings.png' : `assets/worlds/${name}.jpg`);
      const gl = this.e.gl, t = this.e.picture(img.width, img.height, img), x = gl.getExtension('EXT_texture_filter_anisotropic');
      if (name === 'rings') gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return t;
    });
  }
  /** Fetch or grow what a world is covered with. */
  dress(b) {
    const need = [];
    if (b.map) need.push(b.mapSlot = this.file(b.map));
    if (b.slopes) need.push(b.slopeSlot = this.file(b.slopes));
    if (b.hoops) need.push(b.ringSlot = this.map(b.name + ' rings', async () => { const s = strip(b.hoops), gl = this.e.gl, t = this.e.picture(s.width, 1, s.bytes); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); return t; }));
    else if (b.rings) need.push(b.ringSlot = this.file('rings'));
    if (b.bands) need.push(b.mapSlot = this.map(b.name, async () => { const m = await make('weather', { bands: b.bands, ...b.air }, b.seed); return this.e.picture(2048, 1024, m.bytes); }));
    if (b.crust) { const made = make('crust', b.crust, b.seed); need.push(b.mapSlot = this.map(b.name, async () => this.e.picture(2048, 1024, (await made).bytes)), b.slopeSlot = this.map(b.name + ' slopes', async () => this.e.picture(2048, 1024, (await made).slopes))); }
    if (b.cloud) need.push(this.file('clouds'));
    if (b.craters) need.push(this.map('scars', async () => { const m = await make('scars', {}, 5); return this.e.picture(1024, 1024, m.bytes); }));
    return Promise.all(need.map(s => s.wait));
  }

  /** target: the world the camera is over, or null for the star. Its camera distances are in its own radii. */
  draw(cam, sys, target, { star = true } = {}) {
    const e = this.e, gl = e.gl, R = target ? target.km : sys.star.km, O = target ? target.p : [0, 0, 0], eye = O.map((v, i) => v + cam.n[i] * (cam.alt + 1) * R), show = cam.seen ?? 1;
    this.marks = [];
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const blocked = d => {       // hidden behind the disc being visited
      const l = Math.hypot(...d), c = dot(cam.n, d) / l * (cam.alt + 1), q = cam.alt * (2 + cam.alt); return c < 0 && c * c > q && l > R * Math.sqrt(q);
    };
    // A star larger on the sky than the planet before it still shows all round the edge.
    const covered = (d, l, size) => Math.acos(Math.max(-1, Math.min(1, -dot(cam.n, d) / l))) + Math.asin(Math.min(1, size / l)) < Math.asin(1 / (1 + cam.alt));
    if (show > 0.01 && sys.path) {
      const u = e.use(this.path, cam), lines = new Float32Array(161 * 3); gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line);
      for (const b of sys.bodies) {
        const w = sys.path(b); if (!w) continue;
        const away = Math.hypot(...b.p.map((v, i) => v - eye[i])), fade = show * Math.min(1, Math.max(0, away / b.km / 60 - 1)) * (target ? 0.22 : 0.42); if (fade < 0.01) continue;
        // The line ends exactly at the planet.
        const S = 1 / Math.max(1, Math.hypot(...eye));
        w.forEach((p, i) => { for (let k = 0; k < 3; k++) lines[i * 3 + k] = (p[k] - eye[k]) * S; });
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines); gl.uniform3fv(u.uTint, [0.32, 0.42, 0.6]); gl.uniform1f(u.uShow, fade);
        let from = 0; for (let i = 0; i <= 161; i++) if (i === 161 || blocked(w[i].map((v, k) => v - eye[k]))) { if (i - from > 1) gl.drawArrays(gl.LINE_STRIP, from, i - from); from = i + 1; }
      }
    }
    const list = sys.bodies.map(b => ({ b, d: b === target ? cam.n.map(v => -v * (cam.alt + 1) * R) : b.p.map((v, i) => v - eye[i]), R: b.km }));
    if (star) list.push({ b: null, d: eye.map(v => -v), R: sys.star.km });
    for (const x of list) x.l = Math.hypot(...x.d);
    list.sort((a, b) => b.l - a.l); gl.bindVertexArray(e.none);
    let main = 0; const corner = Math.atan(Math.hypot(...e.tan)) + 0.2;
    for (const x of list) {
      const { b, d, l } = x, own = b === target && !!target; if (!own && show < 0.01) continue;
      const n = own ? cam.n : d.map(v => -v / l), alt = own ? cam.alt : l / x.R - 1, f = dot(d, cam.look), px = e.focal / Math.sqrt(Math.max(1e-9, alt * (2 + alt)));
      if (alt <= 0 || !own && Math.acos(Math.max(-1, Math.min(1, f / l))) - Math.asin(Math.min(1, x.R / l)) > corner || !own && (b || target) && blocked(d) && covered(d, l, x.R)) continue;
      // Something huge can reach into view while its middle is behind us: its middle then lies far off that side.
      const F = own ? f : Math.max(f, l * 0.02), cx = F > 0 ? dot(d, cam.right) / F / e.tan[0] : 0, cy = F > 0 ? dot(d, cam.up) / F / e.tan[1] : 0, dim = own ? 1 : show;
      const point = b && px < 1.3 * e.dpr, reach = b ? point ? 9 * e.dpr : px * (b.rings ? b.rings[1] * 1.15 : 1) * (1 + (b.sky?.[3] ?? 0) * 9) * 1.12 + 4 : px * 1.1 + 130 * e.dpr;
      const wide = own && alt < 1.6 || px > Math.min(e.W, e.H) * 0.6;
      if (!wide && (Math.abs(cx) > 1 + reach / e.W * 2 || Math.abs(cy) > 1 + reach / e.H * 2)) continue;
      if (own) main = px;
      else if (f > 0 && Math.abs(cx) < 1 && Math.abs(cy) < 1 && show > 0.5 && !(target && blocked(d))) { const m = { name: b ? b.short ?? b.name : sys.star.name, body: b, x: (cx + 1) / 2, y: (1 - cy) / 2, r: px / e.dpr / e.scaleOut, of: b?.of }; this.marks.push(m); }
      if (b && !point && !b.dressed) { b.dressed = true; this.dress(b); }
      const u = e.use(this.pass, { ...cam, n, alt });
      gl.uniform2f(u.uCenter, cx, cy); gl.uniform2f(u.uHalf, ...(wide ? [3, 3] : [reach / e.W * 2, reach / e.H * 2]));
      if (wide) gl.uniform2f(u.uHalf, 1 + Math.abs(cx), 1 + Math.abs(cy));
      gl.uniform1f(u.uPixel, 1 / e.focal); gl.uniform1f(u.uShow, dim); gl.uniform1f(u.uDisc, px); gl.uniform1i(u.uKind, !b ? 2 : point ? 3 : b.kind === 'air' ? 1 : 0);
      bind(gl, this.pass, 'uHeat', 3, e.gas.temperature);
      if (!b) { const c = blackbody(sys.star.T); gl.uniform3fv(u.uTint, c.map((v, i) => v ** [1, 1.6, 2.2][i])); this.blank(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (px > 1.5 * e.dpr && this.star?.system === sys) {
          const far = px * 7 + 8, x0 = (cx + 1) / 2 * e.W, y0 = (cy + 1) / 2 * e.H, lo = [Math.max(0, x0 - far), Math.max(0, y0 - far)].map(Math.floor), hi = [Math.min(e.W, x0 + far), Math.min(e.H, y0 + far)].map(Math.ceil);
          if (hi[0] > lo[0] && hi[1] > lo[1]) this.star.face({ ...cam, n, alt }, { gain: this.squint(px, Math.min(e.W, e.H)), show: dim * Math.min(1, (px / e.dpr - 1.5) / 1.5), box: [...lo, hi[0] - lo[0], hi[1] - lo[1]] });
        }
        continue; }
      const home = Math.hypot(...b.p), sun = b.p.map(v => -v / home);
      if (point) { const lit = 0.35 + 0.65 * (dot(sun, n) * 0.5 + 0.5), c = b.bands ? b.bands[0] : b.map === 'mars' ? [1, 0.5, 0.28] : b.map === 'neptune' || b.map === 'uranus' ? [0.6, 0.85, 1] : [1, 0.94, 0.84]; gl.uniform3fv(u.uTint, c.map(v => (0.25 + 0.75 * v) * lit * 1.5)); this.blank(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); continue; }
      gl.uniform3fv(u.uSun, sun); gl.uniform1f(u.uStarR, sys.star.km / home); gl.uniform3fv(u.uTint, b.bands ? [1, 1, 1] : b.tint); gl.uniform3fv(u.uPole, b.pole); gl.uniformMatrix3fv(u.uFrame, true, b.frame);
      gl.uniform1f(u.uLit, b.crust ? 1.12 : 1); gl.uniform3fv(u.uMist, b.mist ?? [0.8, 0.8, 0.8]); gl.uniform4fv(u.uCloud, b.cloud && this.maps.get('clouds')?.tex ? b.cloud : [0, 0, 1, 1]); bind(gl, this.pass, 'uClouds', 5, b.lava ? e.gas.map.tex : this.maps.get('clouds')?.tex ?? e.black); gl.uniform4fv(u.uSky, b.sky ?? [0, 0, 0, 0]); gl.uniform2fv(u.uRings, b.ringSlot?.tex ? b.rings : [0, 0]); gl.uniform1f(u.uDust, b.dust ?? 0); gl.uniform1f(u.uLava, b.lava ?? 0); gl.uniform1f(u.uGlow, b.glow ?? 0);
      gl.uniform1f(u.uDetail, b.deep ? Math.min(1, Math.max(0, 1.6 - alt)) : 0);
      const scars = this.maps.get('scars')?.tex, slopes = b.slopeSlot?.tex;
      gl.uniform1f(u.uCraters, scars && alt < 60 ? b.craters ?? 0 : 0); gl.uniform1f(u.uSloped, slopes ? 1.25 : 0);
      bind(gl, this.pass, 'uMap', 0, b.mapSlot?.tex ?? this.white); bind(gl, this.pass, 'uSlopes', 1, slopes ?? this.level); bind(gl, this.pass, 'uScars', 2, b.deep ? e.rand : scars ?? this.level); bind(gl, this.pass, 'uRing', 4, b.ringSlot?.tex ?? e.black);
      // Whatever stands between this world and its star throws a shadow on it.
      const shade = []; for (const m of sys.bodies) if (m !== b && shade.length < 16) { const k = m.p.map((v, i) => (v - b.p[i]) / b.km), al = dot(k, sun); if (al > 0 && al * b.km < home && Math.hypot(...k.map((v, i) => v - sun[i] * al)) < 1.2 + m.km / b.km + al * sys.star.km / home) shade.push(...k, m.km / b.km); }
      while (shade.length < 16) shade.push(0); gl.uniform4fv(u.uShade, shade);
      const g = b.frame, nb = [0, 3, 6].map(i => g[i] * n[0] + g[i + 1] * n[1] + g[i + 2] * n[2]), base = [];
      for (const T of TILES) for (const [i, j, k] of [[1, 2, 0], [2, 0, 1], [0, 1, 2]]) base.push(wrap(Math.atan(nb[i] / nb[k]) * T / (Math.PI / 2)), wrap(Math.atan(nb[j] / nb[k]) * T / (Math.PI / 2)));
      gl.uniform2fv(u.uBase, base);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // Moons huddled against a far planet go unnamed until they stand apart.
    this.marks = this.marks.filter(m => !m.of || !this.marks.some(q => q.body?.name === m.of && Math.hypot((q.x - m.x) * e.W, (q.y - m.y) * e.H) < 26 * e.dpr));
    return main;
  }
  blank() { const gl = this.e.gl; bind(gl, this.pass, 'uClouds', 5, this.white); bind(gl, this.pass, 'uMap', 0, this.white); bind(gl, this.pass, 'uSlopes', 1, this.level); bind(gl, this.pass, 'uScars', 2, this.level); bind(gl, this.pass, 'uRing', 4, this.white); }
}

/** A world as the destination. */
export class World {
  static async create(e) { const all = await Worlds.create(e), { Star, squint } = await import('./star.js?v=9b8731bb02'); return Object.assign(new World(), { e, all, star: await Star.create(e), squint }); }
  async open({ system, body, star, at, facing }) {
    await this.all.dress(body); body.dressed = true; this.system = system; this.body = body;
    if (star) { this.star.open({ ...star, at, facing, system }); Object.assign(this.all, { star: this.star, squint: this.squint }); }
  }
  draw(cam) {
    this.e.boil(4);
    const disc = this.all.draw(cam, this.system, this.body);
    return { disc, bloom: 0.45, exposure: 1, marks: this.all.marks };
  }
}
