// A star, close up. The camera is really in space: the sphere, its relief, the arcs of plasma
// and the stars behind all come from its position. Lengths are in stellar radii.
import { ACROSS } from './convection.js?v=0649119364';
import { compileAll, bind, FULL_VS } from './gpu.js?v=4347bdabb9';
import { Worlds } from './worlds.js?v=1321c589a5';
import { rng, cross, unit, wrap } from './engine.js?v=f01916226a';
import { blackbody } from './physics.js?v=430b849635';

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
  float k = uTile * SC[s];
  if (dot(dn, dn) < 0.01 && abs(b.z) > 0.35) {
    vec2 q = (d.xy * b.z - b.xy * d.z) / (b.z * (b.z + d.z)), q0 = b.xy / b.z;
    return uBase[s * 3 + f] + atan(q / (1.0 + q0 * (q0 + q))) * k;
  }
  return atan(a.xy / a.z) * k;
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
    float first = max(w.x, max(w.y, w.z)), second = max(min(w.x, w.y), max(min(w.x, w.z), min(w.y, w.z)));
    int g = f == 0 ? (w.y > w.z ? 1 : 2) : f == 1 ? (w.x > w.z ? 0 : 2) : (w.x > w.y ? 0 : 1);
    float seam = 0.5 + 0.5 * smoothstep(0.0, 0.07, first - second);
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
      G = gas(p, dn, f, foot);
      if (seam < 1.0) { Gas H = gas(p, dn, g, foot); G = Gas(mix(H.edge, G.edge, seam), mix(H.heat, G.heat, seam), mix(H.warm, G.warm, seam)); }
      vec3 n = normalize(p);
      if (bump > 0.0) {
        // Lean the surface by the slope of the gas.
        vec3 e1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), e2 = cross(n, e1);
        float h = max(foot * 1.5, 0.035 / uCells), h0 = rise(G);
        float hx = rise(gas(p + e1 * h, dn + e1 * h, f, foot)) - h0, hy = rise(gas(p + e2 * h, dn + e2 * h, f, foot)) - h0;
        n = normalize(n - (e1 * hx + e2 * hy) * bump / h * 0.9);
      }
      float mn = clamp(-dot(n, rd), 0.0, 1.0);
      float fine = (textureLod(uHeat, place(p, dn, f, 2), lodFor(foot, 2, float(textureSize(uHeat, 0).x))).r - 0.5) * 0.5
                 + (textureLod(uHeat, place(p, dn, f, 3), lodFor(foot, 3, float(textureSize(uHeat, 0).x))).r - 0.5) * 0.3;
      // Hot gas domes up, brightest a little inside its edge, and falls away softly into the lanes.
      float lane = 1.0 - exp(-pow(max(G.edge, 0.0) / (0.085 + uSoft * 0.2), 1.35)), rim = lane * exp(-pow((G.edge - 0.17) / 0.1, 2.0));
      float cell = mix(0.36 + 0.3 * uSoft, 0.82, lane) * (0.72 + 0.46 * G.heat) + 0.13 * rim * (0.4 + G.heat) + (G.warm - 0.5) * (0.62 - 0.2 * uSoft) + fine * (0.42 - 0.3 * uSoft);
      // Too far off to tell one cell from the next, their glow runs together.
      float seen = 1.0 / foot / uTile;
      cell = mix(0.74, cell, max(uSoft, smoothstep(18.0, 80.0, seen)));
      float i = mix(0.78, cell, uConvective);
      // Cells gather into larger ones, whose borders glow with magnetism, most toward the edge.
      vec3 net = varied(place(p, dn, f, 1), lodFor(foot, 1, float(textureSize(uMap, 0).x)), 0.0);
      vec3 meso = varied(place(p, dn, f, 4), lodFor(foot, 4, float(textureSize(uMap, 0).x)) + uSoft * 4.6, 0.0);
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

// Arcs of plasma held up by magnetic fields: beads running along bundles of field lines, each
// line rooted in a pair of spots.
const ARC_VS = `#version 300 es
precision highp float;
uniform vec4 uA[${LOOPS}], uB[${LOOPS}];      // feet, and (height, age)
uniform vec3 uRight, uUp, uLook, uN;
uniform float uAlt, uTime, uDpr, uScale;
uniform vec2 uTan;
out float glow;
float h(float n) { n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
void main() {
  int strand = gl_VertexID / 160, i = gl_InstanceID;
  float id = float(strand) + float(i) * 71.0;
  float s = (float(gl_VertexID % 160) + fract(uTime * (0.35 + 0.5 * h(id)) + h(id + 9.0))) / 160.0;
  vec3 A = uA[i].xyz, B = uB[i].xyz, mid = normalize(A + B), across = A - B, side = normalize(cross(mid, across));
  float w = length(across), r1 = h(id + 3.0) - 0.5, r2 = h(id + 5.0) - 0.5, r3 = h(id + 7.0);
  // A dipole's field line, leaning and loosened a little differently in every strand.
  float up = uA[i].w * (0.45 + 0.75 * r3 * r3), arch = 4.0 * s * (1.0 - s);
  vec3 p = mix(A, B, s + arch * (0.5 - s) * 0.35 * (1.0 - r3)) + across * r1 * 0.24
    + side * w * (r2 * (0.12 + 0.5 * arch) + 0.25 * (h(float(i) + 0.5) - 0.5) * arch * arch);
  p = normalize(p) * (1.0 + up * pow(arch, 0.72));
  vec3 d = p - (1.0 + uAlt) * uN;
  float far = length(d), f = dot(d, uLook);
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; glow = 0.0;
  vec3 rd = d / far;
  float c = dot(uN, rd) * (1.0 + uAlt), q = c * c - uAlt * (2.0 + uAlt);
  if (f <= 0.0 || (q > 0.0 && c < 0.0 && uAlt * (2.0 + uAlt) / (-c + sqrt(q)) < far * 0.9995)) return;
  gl_Position = vec4(dot(d, uRight) / f / uTan.x, dot(d, uUp) / f / uTan.y, 0.0, 1.0);
  float px = uScale * w * 0.011 / f;
  gl_PointSize = clamp(px, 1.5 * uDpr, 26.0 * uDpr) * 2.0;
  // Against the bright face the arcs are all but lost.
  glow = (q > 0.0 ? 0.06 : 1.0) * uB[i].w * min(1.0, px / (1.5 * uDpr)) * (0.35 + 0.65 * (1.0 - arch * 0.6)) * (0.4 + 0.9 * h(id + 11.0));
}`;
const ARC_FS = `#version 300 es
precision highp float;
in float glow; out vec4 o; uniform vec3 uTint;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; o = vec4(mix(uTint, vec3(1.0, 0.34, 0.2), 0.55) * glow * 0.07 * exp(-dot(q, q) * 4.5), 1.0); }`;

const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** How far the eye closes down for a star this many pixels in radius. */
export const squint = (disc, H) => 1 - 0.36 * ease(H * 0.02, H * 0.3, disc);

export class Star {
  static async create(engine) { return Object.assign(new Star(), { e: engine, worlds: await Worlds.create(engine) }, await compileAll(engine.gl, { body: [FULL_VS, BODY], arcs: [ARC_VS, ARC_FS] })); }
  /** facts from physics.js; at = its place in parsecs; facing = the side the camera arrives at. */
  open({ facts, at, seed, facing, system }) {
    this.system = system;
    const next = rng(seed * 2654435761 | 0);
    this.facts = facts; this.at = at;
    const c = blackbody(facts.T);
    // Seen through a filter dark enough to look at: truer tints than the white glare to the eye.
    this.tint = facts.T < 7000 ? [1, Math.pow(c[1], 3.5), Math.pow(c[2], 6.2)] : [Math.pow(c[0], 0.85), Math.pow(c[1], 0.85), 1];
    this.limb = facts.T < 7500 ? [0.6, 0.74, 0.86] : [0.6, 0.55, 0.46];
    // Spots need magnetism, and magnetism needs convection under the surface.
    const busy = facts.convective === 1 && facts.perRadius > 40, n = busy ? 2 * (3 + Math.floor(next() * 4)) : 0;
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
      gl.drawArraysInstanced(gl.POINTS, 0, 160 * 60, this.loops.length);
    }
    if (this.system) { const w = this.worlds; w.draw(cam, this.system, null, { star: false }); marks = w.marks; }
    return { disc, marks, dim: 0.4 + 0.6 * dim, spark: Math.max(0, 1 - disc / (H * 0.16)), tint: this.tint, bloom: 1.1, exposure: squint(disc, H), haze: Math.max(0, Math.min(1, (0.06 - alt) / 0.05)) * 0.55,
      limb: 0.3 * ease(12, 90, disc) * ease(0.02, 0.3, alt) };
  }
}
