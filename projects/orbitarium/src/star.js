// A star, close up. The camera is really in space: the sphere, its relief, the arcs of plasma
// and the stars behind all come from its position. Lengths are in stellar radii.
import { tune } from './tune.js?v=8fc950e9bc';
import { ACROSS } from './convection.js?v=0649119364';
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';
import { Worlds } from './worlds.js?v=c55f20010d';
import { rng, cross, unit, wrap } from './engine.js?v=6b659f4db9';
import { blackbody } from './physics.js?v=6eb61a9070';

const SPOTS = 22, LOOPS = 9;
// How finely each use of the maps repeats, as multiples of the convection tile.
const SCALES = [1, 1 / 15, 5.3, 27.1, 1 / 4.3];
// The gas is laid on from twelve sides, the faces of a dodecahedron: six axes, each with two directions across it (across, up, out).
const FACES = [[0, 1], [0, -1], [1, 0], [-1, 0], [2, 1], [2, -1]].map(([k, e]) => {
  const g = 1.618033988749895, l = Math.hypot(1, g), z = (k === 0 ? [0, e, g] : k === 2 ? [e, g, 0] : k === 1 ? [g, 0, 1] : [g, 0, -1]).map(v => v / l);
  const x = unit(cross(Math.abs(z[1]) < 0.7 ? [0, 1, 0] : [1, 0, 0], z)); return [x, cross(z, x), z]; });

const BODY = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uRight, uUp, uLook, uN;      // camera axes and the point straight below it
uniform float uAlt, uTile, uPixel, uCells, uTime, uDisc, uChroma, uRelief, uConvective, uNet, uSoft, uGain, uShow, uJets;
uniform vec2 uTan, uSize;
uniform vec2 uBase[${SCALES.length * 6}];
uniform vec3 uTint, uLimb;
uniform vec4 uSpot[${SPOTS}];
uniform int uSpots;
uniform sampler2D uMap, uHeat, uRand;
out vec4 o;
const float SC[${SCALES.length}] = float[](${SCALES.map(s => s.toFixed(6)).join(', ')});
const float PI = 3.14159265;

const mat3 FACE[6] = mat3[](${FACES.map(m => `mat3(${[0, 1, 2].flatMap(i => m.map(v => v[i].toFixed(9))).join(', ')})`).join(', ')});
vec3 turn(vec3 p, int f) { return f == 0 ? p.yzx : f == 1 ? p.zxy : p; }      // chosen axis last
// Where p sits on one of the twelve faces, in tiles, drawn so that areas stay true and cells hardly stretch. Near the camera it is
// measured from the point below, whose own place was worked out in double precision, so the
// pattern stays sharp however close the camera gets.
vec2 place(vec3 p, vec3 dn, int f, int s) {
  vec3 a = FACE[f] * p, b = FACE[f] * uN, d = FACE[f] * dn;
  float k = uTile * SC[s]; vec2 apart = vec2(43.381, 17.617) * float(f);      // or a corner would show one patch three times, turned
  if (dot(dn, dn) < 0.01 && abs(b.z) > 0.35) {
    float g = sign(b.z), az = 1.0 + g * a.z, bz = 1.0 + g * b.z, sa = sqrt(2.0 / az), sb = sqrt(2.0 / bz);
    return uBase[s * 6 + f] + (d.xy * sa - b.xy * (2.0 * g * d.z / (az * bz * (sa + sb)))) * g * k + apart;
  }
  return a.xy * sign(a.z) * sqrt(2.0 / (1.0 + abs(a.z))) * k + apart;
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

// On a giant the relief is large enough to stand out along the edge, so where two sides meet they share it.
float swell(vec3 p, vec3 dn, int f) { vec3 c = varied(place(p, dn, f, 0), log2(uTile * float(textureSize(uMap, 0).x) * 0.09), log2(uTile * float(textureSize(uHeat, 0).x) * 0.09)); return clamp(0.5 + (c.g - 0.55) * 1.3 + (c.b - 0.5) * 1.1, 0.0, 1.0); }
float lift(vec3 p, vec3 dn, int f, int f2, float w2, float foot) { if (uSoft > 0.2) return w2 > 0.01 ? mix(swell(p, dn, f), swell(p, dn, f2), w2) : swell(p, dn, f); float h = rise(gas(p, dn, f, foot)); return w2 > 0.01 ? mix(h, rise(gas(p, dn, f2, foot)), w2) : h; }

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
    vec2 rag = vec2(textureLod(uHeat, q * 0.021 + float(i) * 0.17, 2.0).r, textureLod(uHeat, q * 0.021 + float(i) * 0.17 + 0.43, 2.0).r) - 0.5;
    float rag2 = textureLod(uHeat, q * 0.075 + float(i) * 0.31, 1.0).r - 0.5;
    float x = l / r * (1.0 + rag.x * 0.8 + rag2 * 0.5);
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
    // The gas is laid on from three sides. Where two meet, fading one into the other would blur the cells into a visible
    // band, so each cell belongs to one side only, along a border that wanders and is no wider than a cell or two.
    vec2 wander = vec2(0.0); { vec3 g3 = pow(w, vec3(4.0)), u = normalize(p); g3 /= g3.x + g3.y + g3.z; for (int k = 0; k < 3; k++) if (g3[k] > 0.01) { vec2 g = turn(u, k).yx * 0.031 + float(k) * 0.29; wander += g3[k] * (textureLod(uRand, g, 0.0).rg - 0.5 + (textureLod(uRand, g * 7.0, 0.0).gr - 0.5) * 0.3); } }
    float lie[6], share[6], shareM[6], shareN[6], first = -1.0, wide_ = t * uPixel * 2.0; int f = 0; vec3 whole = vec3(0.0), square_ = vec3(0.0);
    for (int k = 0; k < 6; k++) { lie[k] = abs((FACE[k] * p).z) + (1.0 - uSoft) * dot(wander, vec2(cos(float(k) * 2.4), sin(float(k) * 2.4))) * 0.1; if (lie[k] > first) { first = lie[k]; f = k; } }
    vec3 band = max(vec3(mix(1.3 / uCells, 0.24, uSoft), mix(min(5.0 / uCells, 0.1), 0.24, uSoft), 0.1 + 0.14 * uSoft), wide_);
    for (int k = 0; k < 6; k++) { vec3 v = smoothstep(vec3(first) - band, vec3(first), vec3(lie[k])); share[k] = v.x; shareM[k] = v.y; shareN[k] = v.z; whole += v; square_ += v * v; }
    vec3 keep = whole / sqrt(square_);
    int f2 = f; float next_ = 0.0; if (uSoft > 0.2) for (int k = 0; k < 6; k++) if (k != f && share[k] > next_) { next_ = share[k]; f2 = k; } float w2 = next_ / (share[f] + next_);
    float mu = max(-dot(normalize(p), rd), 0.02), foot = t * uPixel / sqrt(mu);
    vec4 sp = spots(p, dn, f, foot);
    hit = true;
    if (bump0(foot) <= 0.0) cover = clamp((1.0 - sqrt(max((1.0 + uAlt) * (1.0 + uAlt) - b * b, 0.0))) / (max(-b, 0.0) * uPixel), 0.0, 1.0); else cover = 1.0;
    Gas G;
    float bump = amp * bump0(foot) * sp.z;
    if (bump > 0.0) {
      // Walk down through the relief until the ray goes under it.
      float tk0 = t, last = 0.0, tk = t, least = 1e9, at = t; hit = false;
      for (int i = 0; i < 44; i++) {
        vec3 l = uAlt * uN + rd * tk;
        float s = 2.0 * (uAlt + tk * c) + uAlt * uAlt + 2.0 * uAlt * tk * c + tk * tk;
        float alt = s / (1.0 + sqrt(1.0 + s));
        float gap = alt - bump * lift(uN + l, l, f, f2, w2, foot); if (gap < least) { least = gap; at = tk; }
        if (gap <= 0.0) { tk = mix(tk0, tk, last / max(last - gap, 1e-12)); hit = true; break; }
        if (alt > amp * 1.01 && tk > t + 1e-7) break;
        tk0 = tk; last = gap;
        tk += max(gap / (mu + 1.3), foot * 0.7);
      }
      if (!hit && d1 > 0.0) { hit = true; tk = t1; }
      float thin = t * uPixel + 0.022 * uSoft; if (!hit && least < thin) { hit = true; tk = at; cover = 1.0 - max(least, 0.0) / thin; cover *= cover; }      // the very edge covers only part of a pixel
      dn = uAlt * uN + rd * tk; p = uN + dn;
    } else if (d1 > 0.0) { dn = uAlt * uN + rd * t1; p = uN + dn; }
    else hit = false;
    if (hit) {
      vec3 n = normalize(p), e1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), e2 = cross(n, e1), all = vec3(0.0), net = vec3(0.0), meso = vec3(0.0);
      float fine = 0.0, h = max(foot * 1.5, 0.035 / uCells); vec2 slope = vec2(0.0);
      for (int k = 0; k < 6; k++) {
        float part = share[k] / whole.x;
        if (shareN[k] > 0.002) net += shareN[k] / whole.z * varied(place(p, dn, k, 1), lodFor(foot, 1, float(textureSize(uMap, 0).x)), 0.0);
        if (shareM[k] > 0.002) meso += shareM[k] / whole.y * varied(place(p, dn, k, 4), lodFor(foot, 4, float(textureSize(uMap, 0).x)) + uSoft * 4.6, 0.0);
        if (part < 0.002) continue;
        Gas H = gas(p, dn, k, foot); all += part * vec3(H.edge, H.heat, H.warm);
        if (bump > 0.0) { float h0 = rise(H); slope += part * vec2(rise(gas(p + e1 * h, dn + e1 * h, k, foot)) - h0, rise(gas(p + e2 * h, dn + e2 * h, k, foot)) - h0); }
        fine += part * ((textureLod(uHeat, place(p, dn, k, 2), lodFor(foot, 2, float(textureSize(uHeat, 0).x))).r - 0.5) * 0.5 + (textureLod(uHeat, place(p, dn, k, 3), lodFor(foot, 3, float(textureSize(uHeat, 0).x))).r - 0.5) * 0.3);
      }
      // Mixing dulls: what is lost in contrast is given back.
      G = Gas(all.x, 0.55 + (all.y - 0.55) * keep.x, 0.5 + (all.z - 0.5) * keep.x); fine *= keep.x; meso.g = 0.55 + (meso.g - 0.55) * keep.y; net.g = 0.55 + (net.g - 0.55) * keep.z;
      if (bump > 0.0) n = normalize(n - (e1 * slope.x + e2 * slope.y) * bump / h * (0.9 - 0.62 * uSoft));      // lean the surface by the slope of the gas
      float mn = clamp(-dot(n, rd), 0.0, 1.0);
      // Hot gas domes up, brightest a little inside its edge, and falls away softly into the lanes.
      float lane = 1.0 - exp(-pow(max(G.edge, 0.0) / (0.085 + uSoft * 0.2), 1.35)), rim = lane * exp(-pow((G.edge - 0.17) / 0.1, 2.0));
      float cell = mix(0.36 + 0.3 * uSoft, 0.82, lane) * (0.72 + 0.46 * G.heat) + 0.13 * rim * (0.4 + G.heat) + (G.warm - 0.5) * (0.62 - 0.2 * uSoft) + fine * (0.42 - 0.3 * uSoft);
      // Too far off to tell one cell from the next, their glow runs together.
      float seen = 1.0 / foot / uTile;
      cell = mix(0.74, cell, max(uSoft, smoothstep(18.0, 80.0, seen)));
      cell = 0.74 + (cell - 0.74) * (1.0 + (1.5 - 1.2 * uSoft) * (1.0 - mn) * (1.0 - mn));      // toward the edge we see the cells from the side, bright wall behind dark lane
      float i = mix(0.78, cell, uConvective);
      // Cells gather into larger ones, whose borders glow with magnetism, most toward the edge.
      i *= 1.0 + uNet * ((net.g - 0.55) * (0.07 - 0.055 * uJets) + ((meso.g - 0.55) * (0.12 + 0.16 * uJets * (1.0 - smoothstep(60.0, 240.0, seen))) + (smoothstep(0.0, 0.12, meso.r) - 0.85) * 0.05) * smoothstep(5.0, 40.0, seen)
         + (1.0 - smoothstep(0.0, 0.1, net.r)) * (0.03 + 0.42 * pow(1.0 - mn, 1.6)) * (0.12 + 0.88 * uJets)
         + sp.w * smoothstep(0.35, 0.75, meso.g + 0.3 - net.r * 0.6) * (0.03 + 0.3 * pow(1.0 - mn, 1.5)));
      // The skin of a giant is only a handful of huge cells, blurred by its own deep air.
      i *= 1.0 + uSoft * ((meso.g - 0.55) * 0.85 + (smoothstep(0.0, 0.4, meso.r) - 0.6) * 0.4);
      i = mix(i, 0.42 + 0.14 * G.warm, sp.y);
      i = mix(i, 0.045 + 0.07 * G.warm, sp.x);
      // Toward the edge we see only the cooler, higher gas: dimmer and redder.
      vec3 down = pow(1.0 - uLimb * (1.0 - mn), vec3(1.3));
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
      vec4 jag = textureLod(uMap, atan(turn(n, f).xy / turn(n, f).z) * uTile * SC[4] * 2.0, max(0.0, lodFor(max(back, uAlt) * uPixel, 4, 1024.0)));
      hairs += w[f] * jag.g * smoothstep(0.02, 0.3, jag.r);
      vec2 wide = turn(n, f).xy;
      streams += w[f] * (textureLod(uRand, wide * 0.012 + 0.2 * float(f), 0.0).b * 0.6 + textureLod(uRand, wide * 0.034 + 0.4, 0.0).b * 0.4);
    }
    streams = smoothstep(0.25, 0.8, streams);
    float out1 = smoothstep(0.02, 0.4, uAlt);
    // Seen from far off, flames stand along the edge. Low down, only a thin glow is left on the horizon.
    float hair = mix(0.8 / uCells, uChroma * (0.45 + 0.6 * hairs), out1);
    sky += mix(uTint, vec3(1.0, 0.2, 0.16), 0.6 * out1) * exp(-s / hair) * mix(0.3, mix(0.34, 0.13, uJets), out1);
    sky += mix(uTint, vec3(0.85, 0.9, 1.0), 0.35) * (0.07 * exp(-s / 0.04) * (0.4 + 1.2 * streams) + (0.003 + 0.022 * streams) * pow(r, -6.0) + 0.0025 * streams * pow(r, -2.5)) * smoothstep(3.0, 40.0, uDisc) * mix(0.45, 1.0, out1);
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

// Threads of gas standing over the edge. Two kinds: spicules, jets that shoot up in tufts from between the great cells and fall back, and
// prominences, curtains of cooler gas hung high on the magnetic field. Against black they glow; against the bright face they are dark.
const JETS = 52000, HANGING = 5200, BITS = 5;
const JET_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aBase; layout(location=1) in vec4 aMid; layout(location=2) in vec4 aTip;      // where it stands, its bend and tip; with phase, width, brightness (below 0: a spicule)
uniform vec3 uRight, uUp, uLook, uN; uniform float uAlt, uTime, uDpr, uScale, uReach; uniform vec2 uTan, uSize;
out float across, along, glow, veil; out float kind;
float size, grown;
vec3 on(float s) { s *= grown; return aBase.xyz + (aMid.xyz * 2.0 * s * (1.0 - s) + aTip.xyz * s * s) * size; }
void main() {
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); across = float(gl_VertexID & 1) * 2.0 - 1.0; float s = float(gl_VertexID >> 1) / ${BITS - 1}.0; along = s; glow = veil = 0.0;
  bool jet = aTip.w < 0.0; kind = jet ? 0.0 : 1.0; size = jet ? uReach : 1.0; grown = 1.0; float life = 1.0;
  float up = dot(uN, aBase.xyz) * (1.0 + uAlt) - 1.0, off = length(uN * (1.0 + uAlt) - aBase.xyz), mu = up / off;
  if (jet) { if (mu > 0.5 || mu < -0.4) return; float t = fract(uTime * (0.03 + 0.03 * fract(aBase.w * 7.31)) + aBase.w); grown = 4.0 * t * (1.0 - t); life = smoothstep(0.0, 0.25, grown) * (1.0 - 0.6 * t); }
  else life = 0.75 + 0.25 * sin(uTime * (0.11 + 0.1 * fract(aBase.w * 5.7)) + aBase.w * 40.0);
  vec3 p = on(s), q = on(s + (s < 0.5 ? 0.05 : -0.05)), eye = (1.0 + uAlt) * uN, d = p - eye, e = q - eye;
  float far = length(d), f = dot(d, uLook), g = dot(e, uLook); if (f <= 0.0 || g <= 0.0) return;
  vec3 rd = d / far; float c = dot(uN, rd) * (1.0 + uAlt), k = c * c - uAlt * (2.0 + uAlt); bool face = k > 0.0 && c < 0.0;
  bool hidden = face && uAlt * (2.0 + uAlt) / (-c + sqrt(k)) < far * 0.9999;
  vec2 a = vec2(dot(d, uRight), dot(d, uUp)) / f / uTan, b = vec2(dot(e, uRight), dot(e, uUp)) / g / uTan, way = (b - a) * uSize * (s < 0.5 ? 1.0 : -1.0), n = normalize(vec2(-way.y, way.x) + 1e-6);
  float real = uScale * aMid.w * size * (jet ? 1.0 - 0.75 * s : 0.6 + 0.8 * s * (1.0 - s)) / f, px = max(real, 0.6 * uDpr);
  gl_Position = vec4(a + n * across * px * 2.0 / uSize * 2.0, 0.0, 1.0); if (hidden) return;
  float bright = abs(aTip.w) * life * min(1.0, real / px + 0.08) * smoothstep(0.02, 0.15, uAlt);
  if (jet) bright *= pow(1.0 - s, 0.7) * smoothstep(0.5, 0.25, mu); else bright *= smoothstep(0.0, 0.15, s) * smoothstep(1.0, 0.8, s);
  // Leaving the bright face behind, a thread turns from shadow to light.
  if (face) { veil = bright * (jet ? 0.55 : 0.8); glow = bright * 0.12; } else glow = bright;
}`;
const JET_FS = `#version 300 es
precision highp float;
in float across, along, glow, veil, kind; out vec4 o; uniform vec3 uTint, uFlame;
void main() { float x = across * 2.0, w = exp(-x * x * 1.8); o = vec4(mix(mix(uFlame, uTint, 0.5 * (1.0 - along) * (1.0 - kind)), uFlame, kind) * glow * w, min(0.85, veil * w)); }`;
/** The threads of one star, made a few at a time so that no frame waits for them. What hangs comes first, then the jets. */
function* threads(next, facing) {
  const out = new Float32Array((JETS + HANGING) * 12); let n = HANGING;
  const any = () => { const z = next() * 2 - 1, a = next() * 6.283185, q = Math.sqrt(1 - z * z); return [q * Math.cos(a), q * Math.sin(a), z]; };
  const put = (b, phase, m, w, t, l) => { out.set([...b, phase, ...m, w, ...t, l], n++ * 12); };
  const mix3 = (a, b, k) => a.map((v, i) => v + b[i] * k);
  while (n < JETS + HANGING) { yield;      // a tuft: jets fanned out from one knot of magnetism, much alike, each on its own clock
    const c = any(), wide = 0.006 + 0.03 * next(), tall = 0.32 + 0.6 * next() ** 2.2, count = 5 + Math.floor(next() * 16), comb = mix3([0, 0, 0], any(), 0.35 * next()), lit = 0.5 + 0.8 * next();
    for (let k = 0; k < count && n < JETS + HANGING; k++) {
      const o = any(), up = dot3(o, c), side = o.map((v, i) => v - c[i] * up), b = unit(mix3(c, side, wide)), h = tall * (0.5 + 0.7 * next()) * (next() < 0.03 ? 1.7 : 1), lean = mix3(mix3(b, side, 0.6), comb, 1), tip = lean.map(v => v * h), bend = any();
      put(b, next(), mix3(tip.map(v => v * 0.5), bend, 0.07 * h), 0.03 + 0.045 * next(), tip, -lit * (0.25 + 0.5 * next()));
    }
  }
  n = 0; const groups = 9; for (let g = 0; g < groups; g++) {
    // The first few stand where the camera, on its way in, sees them in profile.
    let c = any(); if (g < 4) { const u = unit(cross(facing, any())), lean = (next() - 0.5) * 0.24; c = unit(mix3(u, facing, lean)); }
    let way = unit(g < 4 ? mix3(cross(facing, c), any(), 0.35) : cross(c, any())); way = unit(cross(cross(c, way), c)); let p = c; const long = 5 + Math.floor(next() * 14), H = 0.03 + 0.08 * next() ** 1.7, spine = [];
    for (let i = 0; i <= long; i++) { spine.push({ p, way, h: H * (0.35 + 0.65 * next()) * (i === 0 || i === long ? 0.25 : 1) }); const turn = unit(mix3(way, cross(p, way), (next() - 0.5) * 0.7)); p = unit(mix3(p, turn, 0.016)); way = unit(cross(cross(p, turn), p)); }
    const feet = Array.from({ length: 2 + Math.floor(next() * 4) }, () => next() * long), end = Math.floor(HANGING * (g + 1) / groups), sway = (next() - 0.5) * 0.8;
    while (n < end) { if (n % 64 === 0) yield;
      const x = next() * long, i = Math.min(long - 1, Math.floor(x)), t = x - i, A = spine[i], B = spine[i + 1], base = unit(A.p.map((v, k) => v + (B.p[k] - v) * t)), h = (A.h + (B.h - A.h) * t), cross_ = cross(base, A.way);
      const foot = Math.min(...feet.map(v => Math.abs(v - x))), low = foot < 0.5 ? next() * 0.25 : 0.3 + 0.3 * next(), top = low + (1 - low) * (0.35 + 0.65 * Math.sqrt(next())), thick = (next() + next() - 1) * 0.12 * H;
      const from = mix3(base.map(v => v * (1 + h * low)), cross_, thick), pull = foot < 1.6 ? 0.012 * (feet.find(v => Math.abs(v - x) === foot) - x) * (1 - low) : 0;
      if (next() < 0.3) {      // strung along the curtain, sagging between two crests
        const go = 0.014 * (0.5 + next()), dir = mix3([0, 0, 0], A.way, next() < 0.5 ? go : -go); put(mix3(base.map(v => v * (1 + h * top)), cross_, thick), next(), mix3(dir.map(v => v * 0.5), base, -h * (0.1 + 0.3 * next())), 0.0003 + 0.0008 * next() ** 2, mix3(dir, base, h * (next() - 0.5) * 0.3), 0.1 + 0.35 * next() ** 2);
      } else { const rise_ = h * (top - low), tip = mix3(mix3(base.map(v => v * rise_), A.way, -pull + sway * rise_ * (0.6 + 0.4 * next())), cross_, thick); put(from, next(), mix3(tip.map(v => v * 0.5), A.way, rise_ * (next() - 0.5) * 0.45 - pull * 0.4), 0.0003 + 0.0009 * next() ** 2, tip, 0.1 + 0.4 * next() ** 2); }
    }
  }
  return out;
}
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** How far the eye closes down for a star this many pixels in radius. */
export const squint = (disc, H) => 1 - 0.1 * ease(H * 0.02, H * 0.3, disc);

export class Star {
  static async create(engine) { return Object.assign(new Star(), { e: engine, worlds: await Worlds.create(engine) }, await compileAll(engine.gl, { body: [FULL_VS, BODY], arcs: [ARC_VS, ARC_FS], jets: [JET_VS, JET_FS] })); }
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
    this.facts = facts; this.hair = this.making = null;
    const c = blackbody(facts.T);
    // Seen through a filter dark enough to look at: truer tints than the white glare to the eye.
    this.tint = facts.T < 7000 ? [1, Math.pow(c[1], 3.5), Math.pow(c[2], 6.2)] : [Math.pow(c[0], 0.85), Math.pow(c[1], 0.85), 1];
    this.limb = facts.T < 7500 ? [0.62, 0.79, 0.93] : [0.6, 0.55, 0.46];
    if (facts.tone) { const m = Math.max(...facts.tone), p = facts.why === 'soot' ? 1.4 : 1.7; this.tint = facts.tone.map(v => Math.max(0.004, v / m) ** p); if (facts.why !== 'soot') this.limb = [0.56, 0.5, 0.54]; }
    this.bright = 1 + 0.75 * ease(4300, 5600, facts.T) * (1 - 0.45 * ease(6500, 9000, facts.T));      // a yellow star is white to look at; only its rim is gold
    // How high its jets reach: gas climbs further where it is hotter and the pull is weaker.
    this.reach = facts.convective === 1 && facts.perRadius > 40 && !/^D/.test(facts.spect ?? '') ? Math.max(0.008, Math.min(0.04, 0.014 * Math.sqrt(facts.T / 5772 * facts.R / (facts.M || 1)))) : 0;
    this.flame = this.tint.map((v, i) => v * 0.45 + [1, 0.3, 0.17][i] * 0.55); this.facing = facing; this.seed = seed;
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
    gl.uniform1f(u.uChroma, f.R > 20 ? 0.02 : 0.0035); gl.uniform1f(u.uRelief, 0.055 / f.perRadius * f.convective * (1 - 0.85 * soft) + 0.06 * soft * f.convective); gl.uniform1f(u.uJets, this.reach ? 1 : 0);
    gl.uniform1f(u.uNet, Math.max(0, Math.min(1, (f.perRadius - 40) / 160)));
    gl.uniform3fv(u.uLimb, this.limb); gl.uniform3fv(u.uTint, this.tint);
    const base = [];
    for (const s of SCALES) for (const m of FACES) {
      const [x, y, z] = m.map(v => v[0] * cam.n[0] + v[1] * cam.n[1] + v[2] * cam.n[2]), k = Math.sign(z) * Math.sqrt(2 / (1 + Math.abs(z))) * tile * s;
      base.push(wrap(x * k), wrap(y * k));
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
    if (this.reach && !this.hair && disc > 8) {
      this.making ??= threads(rng(this.seed * 40503 + 7 | 0), unit(this.facing)); const end = performance.now() + 2.5; let step; do step = this.making.next(); while (!step.done && performance.now() < end);
      if (step.done) { this.making = null;
        const vao = gl.createVertexArray(), buffer = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, step.value, gl.STATIC_DRAW);
        for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
        if (e.combed) { gl.deleteBuffer(e.combed.buffer); gl.deleteVertexArray(e.combed.vao); e.combed.of.hair = null; } this.hair = e.combed = { vao, buffer, of: this };
      }
    }
    if (this.hair && disc > 60 && alt > 0.02) {
      const j = e.use(this.jets, cam); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.bindVertexArray(this.hair.vao);
      gl.uniform1f(j.uScale, e.focal); gl.uniform1f(j.uReach, this.reach); gl.uniform3fv(j.uTint, this.tint); gl.uniform3fv(j.uFlame, this.flame);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, BITS * 2, HANGING + Math.round(Math.min(JETS, disc * 70) * tune.hairs)); gl.bindVertexArray(null); e.add();
    }
    if (this.system) { const w = this.worlds; w.draw(cam, this.system, this.mate, { star: !!this.mate }); marks = w.marks; }
    return { disc, marks, dim: 0.4 + 0.6 * dim, spark: Math.max(0, 1 - disc / (H * 0.16)), tint: this.tint, bloom: 1.1, exposure: squint(disc, H) * this.bright, haze: Math.max(0, Math.min(1, (0.06 - alt) / 0.05)) * 0.55,
      limb: 0.3 * ease(12, 90, disc) * ease(0.02, 0.3, alt) };
  }
}
