// A star, close up. The camera is really in space: the sphere, its relief, the arcs of plasma
// and the stars behind all come from its position. Lengths are in stellar radii.
import { ACROSS } from './convection.js?v=0649119364';
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';
import { Worlds } from './worlds.js?v=366afecba1';
import { rng, cross, unit, wrap } from './engine.js?v=cd27b04083';
import { blackbody } from './physics.js?v=67a626209c';

const SPOTS = 22, LOOPS = 9;
// How finely each use of the maps repeats, as multiples of the convection tile.
const SCALES = [1, 1 / 15, 5.3, 27.1, 1 / 4.3];

const BODY = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uRight, uUp, uLook, uN;      // camera axes and the point straight below it
uniform float uAlt, uTile, uPixel, uCells, uTime, uDisc, uChroma, uRelief, uConvective, uNet, uSoft, uGain, uShow;
uniform vec2 uTan, uSize;
uniform vec2 uBase[${SCALES.length * 3}];
uniform vec3 uTint, uLimb;
uniform vec4 uSpot[${SPOTS}];
uniform int uSpots;
uniform sampler2D uMap, uHeat, uRand;
out vec4 o;
const float SC[${SCALES.length}] = float[](${SCALES.map(s => s.toFixed(6)).join(', ')});
const float PI = 3.14159265;

vec3 turn(vec3 p, int f) { return f == 0 ? p.yzx : f == 1 ? p.zxy : p; }      // chosen axis last
// Where p sits on one face of a cube wrapped round the star, in tiles. Near the camera it is
// measured from the point below, whose own place was worked out in double precision, so the
// pattern stays sharp however close the camera gets.
vec2 place(vec3 p, vec3 dn, int f, int s) {
  vec3 a = turn(p, f), b = turn(uN, f), d = turn(dn, f);
  float k = uTile * SC[s]; vec2 apart = vec2(43.381, 17.617) * float(f);      // or a corner would show one patch three times, turned
  if (dot(dn, dn) < 0.01 && abs(b.z) > 0.35) {
    vec2 q = (d.xy * b.z - b.xy * d.z) / (b.z * (b.z + d.z)), q0 = b.xy / b.z;
    return uBase[s * 3 + f] + atan(q / (1.0 + q0 * (q0 + q))) * k + apart;
  }
  return atan(a.xy / a.z) * k + apart;
}
float lodFor(float foot, int s, float size) { return log2(max(foot * uTile * SC[s] * size, 1e-6)); }

// The same tile must never be seen twice: patches of it are swapped for other parts of itself.
vec3 varied(vec2 q, float l1, float l2) {
  float pick = textureLod(uRand, q / 128.0, 0.0).a * 5.0, i = floor(pick), k = smoothstep(0.3, 0.7, pick - i);
  vec2 a = q + vec2(0.37, 0.71) * i, b = a + vec2(0.37, 0.71);
  vec3 o = vec3(0.0);
  if (k < 1.0) o += (1.0 - k) * vec3(textureLod(uMap, a, l1).rg, textureLod(uHeat, a, l2).r);
  if (k > 0.0) o += k * vec3(textureLod(uMap, b, l1).rg, textureLod(uHeat, b, l2).r);
  return o;
}
struct Gas { float edge, heat, warm; };
Gas gas(vec3 p, vec3 dn, int f, float foot) {
  vec3 c = varied(place(p, dn, f, 0), max(lodFor(foot, 0, float(textureSize(uMap, 0).x)), uSoft * 3.4), max(lodFor(foot, 0, float(textureSize(uHeat, 0).x)), uSoft * 4.2));
  return Gas(c.r, c.g, c.b);
}
float bump0(float foot) { return smoothstep(3.0, 9.0, 1.0 / (uCells * foot)); }
float rise(Gas g) { return smoothstep(0.0, 0.34 + uSoft * 0.2, g.edge) * (0.62 + 0.38 * g.heat) + (g.warm - 0.5) * 0.2; }

// Sunspots: x = darkness of the core, y = the streaked skirt around it, z = how much relief is left.
vec4 spots(vec3 p, vec3 dn, int f, float foot) {
  vec4 s = vec4(0.0, 0.0, 1.0, 0.0);      // w: the bright, frayed magnetic ground around a group
  for (int i = 0; i < uSpots; i++) {
    vec3 d = p - uSpot[i].xyz;
    float r = uSpot[i].w, l = length(d);
    s.w = max(s.w, smoothstep(r * 5.0, r * 1.2, l)); if (l > r * 1.7) continue;
    vec3 e = normalize(cross(uSpot[i].xyz, vec3(0.31, 0.9, 0.29))), n = cross(uSpot[i].xyz, e);
    vec2 q = vec2(dot(d, e), dot(d, n)) / r;
    float a = atan(q.y, q.x) / PI;
    vec2 rag = textureLod(uRand, q * 0.012 + float(i) * 0.17, 0.0).rg - 0.5;
    vec2 rag2 = textureLod(uRand, q * 0.035 + float(i) * 0.31, 0.0).rg - 0.5;
    float x = l / r * (1.0 + rag.x * 0.75 + rag2.x * 0.35);
    // Hot gas crawls along the field lines: streaks that point at the middle.
    float streak = textureLod(uHeat, vec2(a * 2.0 + rag.y * 0.12, x * 0.1 - uTime * 0.0015), max(0.0, log2(foot / r * 700.0))).r;
    float core = 1.0 - smoothstep(0.34, 0.5, x + (streak - 0.5) * 0.35);
    float skirt = 1.0 - smoothstep(0.7, 1.05, x + (streak - 0.5) * 0.7);
    s.x = max(s.x, core); s.y = max(s.y, skirt * clamp(1.25 - (streak - 0.35) * 1.3, 0.3, 1.0)); s.z = min(s.z, smoothstep(0.7, 1.15, x));
  }
  return s;
}

vec3 light(float i) {      // darker gas is cooler, and cooler gas is redder
  return pow(uTint, vec3(clamp(1.0 + (0.72 - i) * 1.9, 0.12, 2.6))) * i;
}

void main() {
  vec2 v = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec3 rd = normalize(uLook + uRight * v.x * uTan.x + uUp * v.y * uTan.y);
  float c = dot(uN, rd), b = (1.0 + uAlt) * c;
  float amp = uRelief, top = 1.0 + amp;
  float q = (uAlt - amp) * (1.0 + uAlt + top), disc = b * b - q;
  // From far off that is one huge number less another; the ray's miss distance says the same thing exactly.
  if (uAlt > 40.0) { vec3 x = cross(uN, rd) * (1.0 + uAlt); disc = top * top - dot(x, x); }
  vec3 col = vec3(0.0);
  bool hit = false;
  float cover = 0.0;
  if (c < 0.0 && disc > 0.0) {
    float t = q / (-b + sqrt(disc));
    // the smooth surface below, for where to stop
    float q1 = uAlt * (2.0 + uAlt), d1 = uAlt > 40.0 ? disc - (top * top - 1.0) : b * b - q1;
    float t1 = d1 > 0.0 ? q1 / (-b + sqrt(d1)) : t + sqrt(disc);
    vec3 dn = uAlt * uN + rd * t, p = uN + dn;
    vec3 w = abs(p);
    int f = w.x > w.y && w.x > w.z ? 0 : w.y > w.z ? 1 : 2;
    // Near an edge of the cube two faces share the gas, near a corner all three: each fades out before another takes over.
    float first = max(w.x, max(w.y, w.z)); vec3 share = smoothstep(vec3(first - 0.13 - 0.34 * uSoft), vec3(first), w); share /= share.x + share.y + share.z; float keep = 1.0 / sqrt(dot(share, share));
    float mu = max(-dot(normalize(p), rd), 0.02), foot = t * uPixel / sqrt(mu);
    vec4 sp = spots(p, dn, f, foot);
    hit = true;
    if (bump0(foot) <= 0.0) cover = clamp((1.0 - sqrt(max((1.0 + uAlt) * (1.0 + uAlt) - b * b, 0.0))) / (max(-b, 0.0) * uPixel), 0.0, 1.0); else cover = 1.0;
    Gas G;
    float bump = amp * bump0(foot) * sp.z;
    if (bump > 0.0) {
      // Walk down through the relief until the ray goes under it.
      float tk0 = t, last = 0.0, tk = t; hit = false;
      for (int i = 0; i < 44; i++) {
        vec3 l = uAlt * uN + rd * tk;
        float s = 2.0 * (uAlt + tk * c) + uAlt * uAlt + 2.0 * uAlt * tk * c + tk * tk;
        float alt = s / (1.0 + sqrt(1.0 + s));
        G = gas(uN + l, l, f, foot);
        float gap = alt - bump * rise(G);
        if (gap <= 0.0) { tk = mix(tk0, tk, last / max(last - gap, 1e-12)); hit = true; break; }
        if (alt > amp * 1.01 && tk > t + 1e-7) break;
        tk0 = tk; last = gap;
        tk += max(gap / (mu + 1.3), foot * 0.7);
      }
      if (!hit && d1 > 0.0) { hit = true; tk = t1; }
      dn = uAlt * uN + rd * tk; p = uN + dn;
    } else if (d1 > 0.0) { dn = uAlt * uN + rd * t1; p = uN + dn; }
    else hit = false;
    if (hit) {
      vec3 n = normalize(p), e1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), e2 = cross(n, e1), all = vec3(0.0), net = vec3(0.0), meso = vec3(0.0);
      float fine = 0.0, h = max(foot * 1.5, 0.035 / uCells); vec2 slope = vec2(0.0);
      for (int k = 0; k < 3; k++) {
        float part = share[k]; if (part < 0.002) continue;
        Gas H = gas(p, dn, k, foot); all += part * vec3(H.edge, H.heat, H.warm);
        if (bump > 0.0) { float h0 = rise(H); slope += part * vec2(rise(gas(p + e1 * h, dn + e1 * h, k, foot)) - h0, rise(gas(p + e2 * h, dn + e2 * h, k, foot)) - h0); }
        fine += part * ((textureLod(uHeat, place(p, dn, k, 2), lodFor(foot, 2, float(textureSize(uHeat, 0).x))).r - 0.5) * 0.5 + (textureLod(uHeat, place(p, dn, k, 3), lodFor(foot, 3, float(textureSize(uHeat, 0).x))).r - 0.5) * 0.3);
        net += part * varied(place(p, dn, k, 1), lodFor(foot, 1, float(textureSize(uMap, 0).x)), 0.0);
        meso += part * varied(place(p, dn, k, 4), lodFor(foot, 4, float(textureSize(uMap, 0).x)) + uSoft * 4.6, 0.0);
      }
      // Mixing dulls: what is lost in contrast is given back.
      G = Gas(all.x, 0.55 + (all.y - 0.55) * keep, 0.5 + (all.z - 0.5) * keep); fine *= keep; meso.g = 0.55 + (meso.g - 0.55) * keep; net.g = 0.55 + (net.g - 0.55) * keep;
      if (bump > 0.0) n = normalize(n - (e1 * slope.x + e2 * slope.y) * bump / h * 0.9);      // lean the surface by the slope of the gas
      float mn = clamp(-dot(n, rd), 0.0, 1.0);
      // Hot gas domes up, brightest a little inside its edge, and falls away softly into the lanes.
      float lane = 1.0 - exp(-pow(max(G.edge, 0.0) / (0.085 + uSoft * 0.2), 1.35)), rim = lane * exp(-pow((G.edge - 0.17) / 0.1, 2.0));
      float cell = mix(0.36 + 0.3 * uSoft, 0.82, lane) * (0.72 + 0.46 * G.heat) + 0.13 * rim * (0.4 + G.heat) + (G.warm - 0.5) * (0.62 - 0.2 * uSoft) + fine * (0.42 - 0.3 * uSoft);
      // Too far off to tell one cell from the next, their glow runs together.
      float seen = 1.0 / foot / uTile;
      cell = mix(0.74, cell, max(uSoft, smoothstep(18.0, 80.0, seen)));
      float i = mix(0.78, cell, uConvective);
      // Cells gather into larger ones, whose borders glow with magnetism, most toward the edge.
      i *= 1.0 + uNet * ((net.g - 0.55) * 0.07 + ((meso.g - 0.55) * 0.12 + (smoothstep(0.0, 0.12, meso.r) - 0.85) * 0.05) * smoothstep(5.0, 40.0, seen)
         + (1.0 - smoothstep(0.0, 0.1, net.r)) * (0.02 + 0.2 * pow(1.0 - mn, 2.0))
         + sp.w * smoothstep(0.35, 0.75, meso.g + 0.3 - net.r * 0.6) * (0.03 + 0.3 * pow(1.0 - mn, 1.5)));
      // The skin of a giant is only a handful of huge cells, blurred by its own deep air.
      i *= 1.0 + uSoft * ((meso.g - 0.55) * 0.85 + (smoothstep(0.0, 0.4, meso.r) - 0.6) * 0.4);
      i = mix(i, 0.42 + 0.14 * G.warm, sp.y);
      i = mix(i, 0.045 + 0.07 * G.warm, sp.x);
      // Toward the edge we see only the cooler, higher gas: dimmer and redder.
      vec3 down = pow(1.0 - uLimb * (1.0 - mn), vec3(1.85));
      col = light(max(i, 0.02)) * down * 1.75;
    }
  }
  // Everything above the surface: the thin red chromosphere and the streaming corona.
  float back = max(-b, 0.0);
  vec3 near = (1.0 + uAlt) * uN + rd * back;
  float r = length(near), s = max(r - 1.0, 0.0);
  if (!hit || cover < 1.0) {
    vec3 n = near / r, w = pow(abs(n), vec3(6.0)), sky = vec3(0.0);
    w /= w.x + w.y + w.z;
    float hairs = 0.0, streams = 0.0;
    for (int f = 0; f < 3; f++) if (w[f] > 0.01) {
      vec4 jag = textureLod(uMap, place(n, vec3(1.0), f, 4) * 2.0, max(0.0, lodFor(max(back, uAlt) * uPixel, 4, 1024.0)));
      hairs += w[f] * jag.g * smoothstep(0.02, 0.3, jag.r);
      vec2 wide = turn(n, f).xy;
      streams += w[f] * (textureLod(uRand, wide * 0.012 + 0.2 * float(f), 0.0).b * 0.6 + textureLod(uRand, wide * 0.034 + 0.4, 0.0).b * 0.4);
    }
    streams = smoothstep(0.25, 0.8, streams);
    float out1 = smoothstep(0.02, 0.4, uAlt);
    // Seen from far off, flames stand along the edge. Low down, only a thin glow is left on the horizon.
    float hair = mix(0.8 / uCells, uChroma * (0.45 + 0.6 * hairs), out1);
    sky += mix(uTint, vec3(1.0, 0.2, 0.16), 0.6 * out1) * exp(-s / hair) * mix(0.3, 0.34, out1);
    sky += mix(uTint, vec3(0.85, 0.9, 1.0), 0.35) * (0.07 * exp(-s / 0.04) + (0.003 + 0.022 * streams) * pow(r, -6.0) + 0.0025 * streams * pow(r, -2.5)) * smoothstep(3.0, 40.0, uDisc) * mix(0.45, 1.0, out1);
    col = hit ? mix(sky, col, cover) : sky;
  }
  o = vec4(col * uGain, hit ? cover : 0.0) * uShow;
}`;

// Arcs of plasma held up by magnetic fields. Over each pair of spots stands an arcade: a dozen or so bundles of thin
// tubes of hot gas. The tubes of a bundle rise together, fan apart toward the top and draw in again at the feet, each lit in its own way and for its own time. Gas that cools at the top rains down both legs.
const STRANDS = 260, JOINTS = 44;
const ARC_VS = `#version 300 es
precision highp float;
uniform vec4 uA[${LOOPS}], uB[${LOOPS}];      // feet, and (height, brightness)
uniform vec3 uRight, uUp, uLook, uN;
uniform float uAlt, uTime, uDpr, uScale;
uniform vec2 uTan, uSize;
out float across, glow, cool;
float h(float n) { n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
float drift(float x, float k) { float i = floor(x), t = x - i; t = t * t * (3.0 - 2.0 * t); return mix(h(i * 1.7 + k * 61.3), h((i + 1.0) * 1.7 + k * 61.3), t); }
float bundle(float id) { return floor(id / 20.0) * 17.0 + 900.0; }
vec3 on(float s, int i, float id, out float arch) {
  vec3 A = uA[i].xyz, B = uB[i].xyz, mid = normalize(A + B), apart = A - B, along = normalize(apart), side = normalize(cross(mid, along)); float w = length(apart);
  float g = bundle(id), th = 3.14159265 * s, c = cos(th); arch = sin(th);
  float fan = 0.3 + 0.7 * arch, r1 = clamp(h(g + 3.0) + (h(id + 3.0) - 0.5) * 0.2 * fan, 0.0, 1.1), r2 = h(g + 5.0) - 0.5 + (h(id + 5.0) - 0.5) * 0.13 * fan, r3 = h(g + 7.0) - 0.5 + (h(id + 7.0) - 0.5) * 0.25, r4 = h(g + 13.0) + (h(id + 13.0) - 0.5) * 0.3 * arch;
  // Low ones stand close over the line between the spots; tall ones reach round them. The whole row is sheared.
  float span = 0.42 + 0.85 * r1 * r1, own = h(float(i) + 0.5) - 0.5;
  float x = 0.5 * span * c + r3 * 0.07 + (drift(s * 2.0 + g, g) - 0.5) * 0.09 * arch;
  float y = r2 * (1.0 + 0.6 * arch) + own * 0.5 * c + own * 0.4 * arch * arch * span + (drift(s * 2.5 + g * 3.0, g + 9.0) - 0.5) * 0.12 * arch;
  float up = w * span * (0.36 + 0.17 * min(uA[i].w / w, 2.0)) * (0.88 + 0.24 * r4) * pow(arch, 0.8) * (1.0 + 0.03 * (drift(uTime * 0.25 + g, g) - 0.5));
  return normalize(mid + (along * x + side * y) * w) * (1.0 + up);
}
void main() {
  int i = gl_InstanceID / ${STRANDS}; float id = float(gl_InstanceID % ${STRANDS}) + float(i) * 371.0, s = float(gl_VertexID >> 1) / ${JOINTS - 1}.0, arch, arch2;
  vec3 p = on(s, i, id, arch), q = on(s + (s < 0.5 ? 0.01 : -0.01), i, id, arch2), eye = (1.0 + uAlt) * uN, d = p - eye, e = q - eye;
  across = float(gl_VertexID & 1) * 2.0 - 1.0; glow = 0.0; cool = 0.0; gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  float far = length(d), f = dot(d, uLook), g = dot(e, uLook); if (f <= 0.0 || g <= 0.0) return;
  vec3 rd = d / far; float c = dot(uN, rd) * (1.0 + uAlt), k = c * c - uAlt * (2.0 + uAlt);
  bool hidden = k > 0.0 && c < 0.0 && uAlt * (2.0 + uAlt) / (-c + sqrt(k)) < far * 0.9995;
  vec2 a = vec2(dot(d, uRight), dot(d, uUp)) / f / uTan, b = vec2(dot(e, uRight), dot(e, uUp)) / g / uTan, way = (b - a) * uSize * (s < 0.5 ? 1.0 : -1.0), n = normalize(vec2(-way.y, way.x) + 1e-6);
  float w = length(uA[i].xyz - uB[i].xyz), r = h(id + 11.0), veil = step(0.72, h(id + 19.0)), true_ = uScale * w * mix(0.0035 + 0.008 * h(id + 15.0) * h(id + 16.0), 0.045 * (0.35 + 0.65 * arch), veil) / f;
  // Where a tube runs straight at the eye its ribbon would fold over itself: it narrows and fades there instead.
  float lie = dot(normalize(q - p), rd), open_ = mix(1.0, smoothstep(0.35, 0.9, sqrt(max(0.0, 1.0 - lie * lie))), veil); true_ *= 0.12 + 0.88 * open_; float px = max(true_, 0.75 * uDpr);
  gl_Position = vec4(a + n * across * px * 2.0 / uSize * 2.0, 0.0, 1.0); if (hidden) return;
  // Most are faint and a few blaze. Each fills with gas, shines and drains again.
  float g_ = bundle(id), life = drift(uTime * 0.05 + g_ * 0.7, g_ + 20.0) * 0.75 + drift(uTime * 0.07 + id, id + 20.0) * 0.3, bright = mix(0.05 + 0.6 * r * r * r * r, 0.055 + 0.07 * r, veil) * (0.35 + 1.5 * h(g_ + 21.0) * h(g_ + 21.0)) * smoothstep(0.15, 0.75, life);
  float patchy = 0.35 + 1.0 * drift(s * 4.0 + g_ + r * 0.8 - uTime * 0.12 * (r - 0.5), id + 30.0), feet = 1.0 + 1.6 * pow(1.0 - arch, 3.0);
  // Rain gathers speed as it falls, away from the top on both sides.
  float fall = sqrt(abs(s - 0.5) * 2.0), drops = drift(fall * 9.0 - uTime * (0.5 + 0.4 * r) + id * 5.0, id + 40.0); cool = smoothstep(0.72, 0.95, drops) * step(0.7, h(id + 17.0)) * (1.0 - veil) * smoothstep(0.05, 0.3, fall);
  // Against the bright face the arcs are all but lost.
  glow = (bright * patchy * feet + cool * 0.22) * uB[i].w * (k > 0.0 ? 0.05 : 1.0) * min(1.0, true_ / px + 0.12) * open_ * smoothstep(0.0, 0.03, s) * smoothstep(1.0, 0.97, s);
}`;
const ARC_FS = `#version 300 es
precision highp float;
in float across, glow, cool; out vec4 o; uniform vec3 uTint;
void main() { float x = across * 2.0; o = vec4(mix(mix(uTint, vec3(1.0, 0.72, 0.5), 0.4), vec3(1.0, 0.3, 0.2), clamp(cool, 0.0, 0.8)) * glow * 0.62 * (exp(-x * x * 2.4) + 0.12 * exp(-x * x * 0.8)), 1.0); }`;

const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** How far the eye closes down for a star this many pixels in radius. */
export const squint = (disc, H) => 1 - 0.36 * ease(H * 0.02, H * 0.3, disc);

export class Star {
  static async create(engine) { return Object.assign(new Star(), { e: engine, worlds: await Worlds.create(engine) }, await compileAll(engine.gl, { body: [FULL_VS, BODY], arcs: [ARC_VS, ARC_FS] })); }
  /** facts from physics.js; at = its place in parsecs; facing = the side the camera arrives at. */
  open({ facts, at, seed, facing, system, body }) {
    this.system = system; this.mate = body ?? null; this.worlds.star = this;
    if (body) { this.worlds.star = this.like(system.star.facts, system.star.seed ?? 11, facing); this.worlds.star.system = system; }
    this.worlds.squint = squint; this.dress(facts, seed, facing, body ?? system); this.at = at;
  }
  /** Another star, drawn by the same means. */
  like(facts, seed, facing = [1, 0, 0]) { const s = Object.create(this); s.dress(facts, seed, facing, null); return s; }
  dress(facts, seed, facing, system) {
    const next = rng(seed * 2654435761 | 0);
    this.facts = facts;
    const c = blackbody(facts.T);
    // Seen through a filter dark enough to look at: truer tints than the white glare to the eye.
    this.tint = facts.T < 7000 ? [1, Math.pow(c[1], 3.5), Math.pow(c[2], 6.2)] : [Math.pow(c[0], 0.85), Math.pow(c[1], 0.85), 1];
    this.limb = facts.T < 7500 ? [0.6, 0.74, 0.86] : [0.6, 0.55, 0.46];
    if (facts.tone) { const m = Math.max(...facts.tone), p = facts.why === 'soot' ? 1.4 : 1.7; this.tint = facts.tone.map(v => Math.max(0.004, v / m) ** p); if (facts.why !== 'soot') this.limb = [0.56, 0.5, 0.54]; }
    // Spots need magnetism, and magnetism needs convection under the surface.
    const busy = facts.convective === 1 && facts.perRadius > 40 && !/^D/.test(facts.spect ?? ''), n = busy ? 2 * (3 + Math.floor(next() * 4)) : 0;
    // The same star wears the same spots, from whichever of its worlds it is seen.
    if (system?.skin) { [this.spots, this.loops] = system.skin; return; }
    this.spots = []; this.loops = []; if (system) system.skin = [this.spots, this.loops];
    for (let i = 0; i < n; i += 2) {
      // The first group faces the camera's way in, so there is something to find.
      let mid = [next() - 0.5, next() - 0.5, (next() - 0.5) * 0.7];
      if (i < 2) mid = facing.map((v, k) => v + (next() - 0.5) * (k === 2 ? 0.7 : 1));
      mid = unit(mid);
      const east = unit(cross([0.1, 0.05, 1], mid)), north = cross(mid, east);
      const size = 0.012 + 0.03 * next() ** 1.6, gap = size * (2 + 1.4 * next()), lean = (next() - 0.5) * 0.9;
      for (const s of [-1, 1]) {
        const p = unit(mid.map((v, k) => v + s * gap * 0.5 * (east[k] + north[k] * lean)));
        this.spots.push([...p, size * (s < 0 ? 1 : 0.55 + 0.3 * next())]);
      }
      const [a, b] = this.spots.slice(-2);
      // Small companions straggle between and around the main pair.
      for (let k = Math.floor(next() * 3); k-- && this.spots.length < SPOTS - 4;) this.spots.push([...unit(mid.map((v, q) => v + gap * ((next() - 0.5) * 1.3 * east[q] + (next() - 0.5) * 0.7 * north[q]))), size * (0.16 + 0.22 * next())]);
      for (let k = 0; k < 2 && this.loops.length < LOOPS; k++) this.loops.push({ a, b, h: gap * (0.55 + next() * (k ? 1.5 : 0.7)), glow: k ? 0.7 : 1 });
    }
  }
  /** The star itself, wherever it stands: filling the view, or in the sky of one of its planets. */
  face(cam, { gain = 1, show = 1, box } = {}) {
    const e = this.e, gl = e.gl, f = this.facts, alt = cam.alt, disc = alt > 1e-4 ? e.focal / Math.sqrt(alt * (2 + alt)) : 1e6, soft = Math.max(0, Math.min(1, (45 - f.perRadius) / 35));
    const u = e.use(this.body, cam), tile = f.perRadius / ACROSS;
    gl.uniform1f(u.uTile, tile); gl.uniform1f(u.uPixel, 1 / e.focal); gl.uniform1f(u.uCells, f.perRadius); gl.uniform1f(u.uSoft, soft);
    gl.uniform1f(u.uDisc, Math.min(disc, 1e6)); gl.uniform1f(u.uConvective, f.convective);
    gl.uniform1f(u.uChroma, f.R > 20 ? 0.02 : 0.0035); gl.uniform1f(u.uRelief, 0.055 / f.perRadius * f.convective * (1 - 0.85 * soft));
    gl.uniform1f(u.uNet, Math.max(0, Math.min(1, (f.perRadius - 40) / 160)));
    gl.uniform3fv(u.uLimb, this.limb); gl.uniform3fv(u.uTint, this.tint);
    const base = [];
    for (const s of SCALES) for (let a = 0; a < 3; a++) {
      const [x, y, z] = a === 0 ? [cam.n[1], cam.n[2], cam.n[0]] : a === 1 ? [cam.n[2], cam.n[0], cam.n[1]] : cam.n;
      base.push(wrap(Math.atan(x / z) * tile * s), wrap(Math.atan(y / z) * tile * s));
    }
    gl.uniform2fv(u.uBase, base);
    gl.uniform1i(u.uSpots, this.spots.length);
    if (this.spots.length) gl.uniform4fv(u.uSpot, this.spots.flat());
    bind(gl, this.body, 'uMap', 0, e.gas.map.tex); bind(gl, this.body, 'uHeat', 1, e.gas.temperature);
    bind(gl, this.body, 'uRand', 2, e.rand);
    gl.uniform1f(u.uGain, gain); gl.uniform1f(u.uShow, show);
    if (box) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...box); }
    e.full(); gl.disable(gl.SCISSOR_TEST);
  }
  draw(cam) {
    let marks = []; const e = this.e, gl = e.gl, f = this.facts, H = Math.min(e.W, e.H), alt = cam.alt;
    const disc = alt > 1e-4 ? e.focal / Math.sqrt(alt * (2 + alt)) : 1e6, cellPx = e.focal / Math.max(alt, 1e-6) / f.perRadius;
    if (disc > 4) e.boil(cellPx > 2 ? 2 : 6);
    const dim = 1 / (1 + disc / (H * 0.12));
    this.face(cam);
    if (this.loops.length && disc > 40 && alt > 0.0008) {
      e.add(); const a = e.use(this.arcs, cam);
      gl.bindVertexArray(e.none); gl.uniform3fv(a.uTint, this.tint);
      gl.uniform4fv(a.uA, this.loops.flatMap(l => [l.a[0], l.a[1], l.a[2], l.h]));
      gl.uniform4fv(a.uB, this.loops.flatMap(l => [l.b[0], l.b[1], l.b[2], l.glow]));
      gl.uniform1f(a.uScale, e.focal);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, JOINTS * 2, STRANDS * this.loops.length);
    }
    if (this.system) { const w = this.worlds; w.draw(cam, this.system, this.mate, { star: !!this.mate }); marks = w.marks; }
    return { disc, marks, dim: 0.4 + 0.6 * dim, spark: Math.max(0, 1 - disc / (H * 0.16)), tint: this.tint, bloom: 1.1, exposure: squint(disc, H), haze: Math.max(0, Math.min(1, (0.06 - alt) / 0.05)) * 0.55,
      limb: 0.3 * ease(12, 90, disc) * ease(0.02, 0.3, alt) };
  }
}
