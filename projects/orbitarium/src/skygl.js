// WebGL2 sky renderer: atmosphere + Milky Way + ground (one full-screen pass), catalog stars
// (points), and Solar System bodies (ray-traced spheres in screen-space quads).
// Every pass uses the same stereographic projection as View / Aladin Lite.

import { BAND } from './engine.js?v=6b659f4db9';

const PROJ = /* glsl */`
uniform vec3 uR, uU, uF;      // camera basis in HOR
uniform float uScale;         // css px per projection unit
uniform vec2 uSize;           // css px
uniform mat3 uM;              // EQJ -> HOR
vec3 unproj(vec2 px) {
  vec2 P = vec2(px.x - uSize.x * 0.5, uSize.y * 0.5 - px.y) / uScale;
  float p2 = dot(P, P);
  float z = (4.0 - p2) / (4.0 + p2);
  float s = (1.0 + z) * 0.5;
  return normalize(P.x * s * uR + P.y * s * uU + z * uF);
}
vec3 proj(vec3 h) {               // -> css px xy, depth
  float x = dot(h, uR), y = dot(h, uU), z = dot(h, uF);
  float k = 2.0 / (1.0 + max(z, -0.9999));
  return vec3(uSize.x * 0.5 + uScale * k * x, uSize.y * 0.5 - uScale * k * y, z);
}
vec4 clipOf(vec2 px) { return vec4(px.x / uSize.x * 2.0 - 1.0, 1.0 - px.y / uSize.y * 2.0, 0.0, 1.0); }
float airmass(float sinAlt) { return 1.0 / (max(sinAlt, 0.0) + 0.025 * exp(-11.0 * max(sinAlt, 0.0))); }
`;

const BG_VS = `#version 300 es
in vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const BG_FS = `#version 300 es
precision highp float;
${PROJ}
uniform float uDpr;
uniform vec3 uSun;          // HOR unit vector
uniform vec3 uMoon;         // HOR unit vector
uniform float uMoonLight;   // 0..1, phase-weighted
uniform float uAtmo;        // atmosphere on/off
uniform float uGround;      // ground on/off
uniform float uLP;          // light pollution 0..1
uniform float uAir;         // how much air is still overhead
uniform float uDim;         // a narrow view spreads the sky's own glow thin
uniform float uMW;          // Milky Way visibility 0..1
uniform float uSunVis;      // uncovered fraction of the Sun (eclipses), perceptual
uniform sampler2D uMWTex;
out vec4 o;

${BAND}float hash(float n) { return fract(sin(n) * 43758.5453); }
float noise1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float ridge(float az) {   // illustrative distant tree/hill line, a few tenths of a degree
  float h = 0.0, a = 1.0, fr = 9.0;
  for (int i = 0; i < 4; i++) { h += a * noise1(az * fr); a *= 0.5; fr *= 2.3; }
  return radians(0.25 + 0.9 * h * h);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 d = unproj(px);
  float alt = asin(clamp(d.z, -1.0, 1.0));
  float az = atan(-d.y, d.x);
  float sunAlt = asin(uSun.z);
  float cosSun = dot(d, uSun);

  // --- night sky base: airglow + light pollution, both grow towards the horizon
  float hz = exp(-max(alt, 0.0) / radians(14.0));
  vec3 night = mix(vec3(0.004, 0.008, 0.018), vec3(0.016, 0.026, 0.05), hz);
  vec3 atmo = vec3(0.0);
  float day = smoothstep(radians(-18.0), radians(6.0), sunAlt) * uSunVis;
  if (uAtmo > 0.5) {
    atmo += uLP * (vec3(0.13, 0.085, 0.055) * pow(hz, 1.6) + vec3(0.012, 0.014, 0.02));
    // Moonlight scatters into a pale blue veil
    float ml = uMoonLight * smoothstep(-0.05, 0.25, uMoon.z);
    atmo += ml * (vec3(0.02, 0.03, 0.05) + vec3(0.03, 0.04, 0.06) * exp(-acos(clamp(dot(d, uMoon), -1.0, 1.0)) / 0.35));
    // Daylight (Rayleigh-like gradient) and the Mie aureole around the Sun
    vec3 zen = vec3(0.10, 0.25, 0.62), hor = vec3(0.58, 0.70, 0.86);
    vec3 dayc = mix(zen, hor, pow(1.0 - max(d.z, 0.0), 3.0));
    float aure = exp(-acos(clamp(cosSun, -1.0, 1.0)) / 0.09) * 1.4 + exp(-acos(clamp(cosSun, -1.0, 1.0)) / 0.6) * 0.35;
    atmo += day * day * (dayc + vec3(1.0, 0.92, 0.8) * aure * 0.6);
    // Twilight: warm band on the solar side, deepening blue opposite
    float tw = smoothstep(radians(-18.0), radians(-2.0), sunAlt) * (1.0 - smoothstep(radians(-2.0), radians(10.0), sunAlt)) * uSunVis;
    // eclipse: a twilight-coloured glow on every horizon when the shadow is overhead
    float ecl = (1.0 - uSunVis) * step(0.0, sunAlt);
    atmo += ecl * (vec3(0.5, 0.32, 0.2) * 0.12 * exp(-max(alt, 0.0) / radians(10.0)) + vec3(0.012, 0.022, 0.05));
    float side = exp(-acos(clamp(dot(normalize(vec2(d.x, d.y) + 1e-5), normalize(vec2(uSun.x, uSun.y) + 1e-5)), -1.0, 1.0)) / 0.9);
    atmo += tw * (vec3(0.95, 0.42, 0.16) * side * exp(-max(alt, 0.0) / radians(7.0)) * 0.9
                + vec3(0.06, 0.09, 0.2) * exp(-max(alt, 0.0) / radians(30.0)));
  }

  atmo *= uAir;

  // --- Milky Way from the outline catalog, dimmed by sky brightness and extinction
  vec3 e = d * uM;  // HOR -> EQJ (transpose)
  float u = atan(e.y, e.x) / 6.2831853; u = fract(u);
  float v = acos(clamp(e.z, -1.0, 1.0)) / 3.14159265;
  vec3 mw = band(texture(uMWTex, vec2(0.5 - u, v)).rgb);
  float ext = uAtmo > 0.5 ? exp(-0.28 * (airmass(d.z) - 1.0)) : 1.0;
  vec3 mwc = pow(mw, vec3(0.62)) * vec3(0.92, 0.95, 1.06) * 0.62 * uMW * ext;

  vec3 sky = night * uDim + mwc;
  vec3 col = sky + atmo * uDim;

  // --- ground
  if (uGround > 0.0) {
    float edge = ridge(az) ;
    if (alt < edge) {
      float lit = 0.015 + 0.25 * day * day + 0.03 * uLP;
      vec3 g = vec3(0.0052, 0.0056, 0.0064) * (1.0 + 3.0 * uMoonLight * smoothstep(0.0, 0.3, uMoon.z));
      g += vec3(0.075, 0.07, 0.055) * (lit - 0.012);
      g *= 0.75 + 0.25 * smoothstep(-0.5, 0.0, alt);
      col = mix(col, g, uGround);
    } else {
      // faint glow just above the skyline
      col += uGround * uAir * ((atmo * 0.3 + vec3(0.017, 0.021, 0.029)) * exp(-(alt - edge) / radians(2.2)) + vec3(0.006, 0.0085, 0.013) * exp(-(alt - edge) / radians(11.0))) * uAtmo;
    }
  }
  o = vec4(col, 1.0);
}`;

// A star is a point. What gives it a size is the telescope: a soft disc, a halo, and, as the view
// narrows, four glints from the vanes that hold the small mirror, each color a little different in length.
const STAR_VS = `#version 300 es
precision highp float;
${PROJ}
in vec3 aPos; in float aMag; in vec3 aCol;
uniform float uLim, uTwinkle, uTime, uGround, uAtmo, uAlpha, uDpr, uSizeK, uSpike;
uniform vec4 uGone;         // the star being visited, and how much of its glint is left
out vec3 vCol; out float vA, vCore, vHalf, vSoft, vLen; out vec3 vFlick;
float h(float n) { return fract(sin(n) * 43758.5453); }
float flick(float t, float id) { return mix(h(floor(t) + id * 1.7), h(floor(t) + 1.0 + id * 1.7), smoothstep(0.0, 1.0, fract(t))) - 0.5; }
void main() {
  vec3 hd = uM * aPos;
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 0.0;
  if ((uGround > 0.5 && hd.z < -0.003) || uAlpha <= 0.0) return;
  float X = aMag;
  if (uAtmo > 0.5) X += 0.25 * (min(airmass(hd.z), 38.0) - 1.0);
  float mine = distance(aPos, uGone.xyz) < 3e-6 ? uGone.w : 1.0;
  if (mine <= 0.002) return;
  float rel = pow(10.0, -0.4 * (X - uLim));      // 1 at the limit
  if (rel < 0.6) return;
  vec3 p = proj(hd);
  if (p.z < 0.0 || p.x < -180.0 || p.y < -180.0 || p.x > uSize.x + 180.0 || p.y > uSize.y + 180.0) return;
  // Air bends each color by its own amount, at random: that is twinkling.
  float id = h(aPos.x * 91.7 + aPos.y * 37.3 + aPos.z * 11.1) * 900.0, t = uTime * 7.0 + id;
  float am = uAtmo > 0.5 ? min(airmass(hd.z), 12.0) : 1.0, k = uTwinkle * 0.55 * pow(am, 0.6);
  vFlick = 1.0 + k * vec3(flick(t, id), flick(t + 0.6, id + 3.0), flick(t + 1.2, id + 7.0));
  float b = rel * (1.0 + k * flick(t, id));
  gl_Position = clipOf(p.xy);
  float sz = clamp(1.7 + 1.7 * pow(b, 0.32), 2.0, 15.0) * uSizeK;
  vSoft = sz * 1.3;
  vLen = b > 14.0 ? uSpike * clamp(7.0 * pow(b - 13.0, 0.25), 0.0, 84.0) : 0.0;
  vHalf = max(vSoft, vLen * 2.1);
  gl_PointSize = vHalf * 2.0 * uDpr;
  vA = clamp(0.42 + 0.34 * log(b) / 2.3, 0.32, 1.0) * uAlpha;
  vCore = clamp(b / 40.0, 0.0, 1.0);
  vA *= mine;
  vCol = aCol;
}`;

export const STAR_FS = `#version 300 es
precision highp float;
in vec3 vCol, vFlick; in float vA, vCore, vHalf, vSoft, vLen;
out vec4 o;
void main() {
  vec2 q = (gl_PointCoord * 2.0 - 1.0) * vHalf;
  float r2 = dot(q, q) / (vSoft * vSoft);
  float core = exp(-r2 * 14.0), halo = exp(-r2 * 4.0) * (0.16 + 0.42 * vCore);
  vec3 c = (mix(vCol, vec3(1.0), core * 0.55) * core + vCol * halo) * vA;
  if (vLen > 1.5) {
    vec2 k = vec2(abs(q.x * 0.7986 - q.y * 0.6018), abs(q.y * 0.7986 + q.x * 0.6018));
    float a = min(k.x, k.y), l = max(k.x, k.y);
    float width = 0.55 + vLen * 0.006;
    vec3 along = exp(-l / (vec3(0.5, 0.44, 0.38) * vLen * vFlick)) * smoothstep(1.0, 0.55, l / vHalf);
    // Where the glint fades it breaks into short beads, one per ripple of the light.
    along *= 0.86 + 0.14 * cos(l * vec3(0.83, 0.94, 1.08) + 1.0);
    c += mix(vCol, vec3(1.0), 0.35) * along * exp(-a * a / (width * width)) * 0.85 * vA;
    c += vCol * vA * 0.10 / (1.0 + dot(q, q) / (vSoft * vSoft * 0.6)) * smoothstep(1.0, 0.3, length(q) / vHalf);
  }
  float a = max(c.r, max(c.g, c.b));
  if (a < 0.002) discard;
  o = vec4(c, min(a, 1.0));
}`;

// Small, distant galaxies: real places, sizes and tilts, with a plain profile.
const SMUDGE_VS = `#version 300 es
precision highp float;
${PROJ}
in vec3 aPos; in float aMag; in vec3 aCol;     // aMag: radius in radians. aCol: axis ratio, angle, spiral?
uniform float uGround, uDpr, uAlpha; uniform vec4 uGone;
out vec3 vShape; out float vHalf, vA; out vec2 vNorth;
void main() {
  vec3 hd = uM * aPos;
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 0.0;
  if (uGround > 0.5 && hd.z < 0.0 || dot(aPos, uGone.xyz) > uGone.w) return;
  vec3 p = proj(hd); if (p.z < 0.0) return;
  float half_ = aMag * uScale;
  vHalf = min(max(half_ * 1.25, 1.6), 240.0); gl_PointSize = vHalf * 2.0 * uDpr; gl_Position = clipOf(p.xy);
  vec2 n = proj(uM * normalize(aPos + vec3(0.0, 0.0, 1e-3))).xy - p.xy;
  vNorth = normalize(n + vec2(0.0, -1e-9)); vShape = aCol;
  vA = uAlpha * smoothstep(0.7, 2.5, half_);
}`;
const SMUDGE_FS = `#version 300 es
precision highp float;
in vec3 vShape; in float vHalf, vA; in vec2 vNorth; out vec4 o;
void main() {
  vec2 q = (gl_PointCoord * 2.0 - 1.0) * 1.25;
  vec2 east = vec2(vNorth.y, -vNorth.x), m = vNorth * cos(vShape.y) + east * sin(vShape.y);
  float along = dot(q, m), across = dot(q, vec2(-m.y, m.x)) / max(vShape.x, 0.16), r = length(vec2(along, across));
  float disc = exp(-r * 3.4) * smoothstep(1.25, 0.75, r), heart = exp(-r * r * 60.0);
  // Arms: a wound pattern that only shows once there are pixels enough.
  float a = atan(across, along), arms = vShape.z * smoothstep(8.0, 22.0, vHalf) * smoothstep(0.08, 0.3, r);
  disc *= 1.0 + arms * 0.65 * cos(2.0 * a - 5.5 * log(r + 0.05) + fract(vShape.y * 7.3) * 6.28);
  vec3 c = (mix(vec3(1.0, 0.84, 0.64), vec3(0.78, 0.86, 1.0), vShape.z * smoothstep(0.05, 0.6, r)) * disc * 0.62 + vec3(1.0, 0.86, 0.68) * heart * 0.5) * vA;
  o = vec4(c, max(c.r, max(c.g, c.b)));
}`;

const PLATE_VS = `#version 300 es
precision highp float;
${PROJ}
in vec2 aCorner; uniform vec3 uAt, uRight, uUp; uniform float uSpread; out vec2 v;
void main() { v = aCorner; vec3 p = proj(uM * normalize(uAt + (uRight * aCorner.x + uUp * aCorner.y) * uSpread)); gl_Position = clipOf(p.xy); }`;
const PLATE_FS = `#version 300 es
precision highp float;
in vec2 v; uniform sampler2D uPlate; uniform float uShow; out vec4 o;
void main() {
  vec3 c = texture(uPlate, vec2(v.x, -v.y) * 0.5 + 0.5).rgb;
  c = max(c - 0.012, 0.0) * smoothstep(1.0, 0.8, max(abs(v.x), abs(v.y))) * uShow;
  o = vec4(c, max(c.r, max(c.g, c.b)));
}`;

const BODY_VS = `#version 300 es
precision highp float;
${PROJ}
in vec2 aCorner;
uniform vec2 uCenterPx; uniform float uHalf;
void main() { gl_Position = clipOf(uCenterPx + aCorner * uHalf); }`;

const BODY_FS = `#version 300 es
precision highp float;
${PROJ}
uniform float uDpr;
uniform vec3 uC;           // EQJ direction to body centre
uniform float uRho;        // sin(angular radius)
uniform mat3 uBody;        // EQJ -> body frame (row-major supplied, see JS)
uniform vec3 uSunDir;      // EQJ direction from body to the Sun
uniform int uKind;         // 0 sun, 1 moon (textured), 2 rocky, 3 gas giant, 4 saturn
uniform vec3 uAlbedo;
uniform sampler2D uTex;
uniform float uGlow;       // point-glow strength for unresolved disks
uniform float uGlowPx;     // glow radius css px
uniform vec2 uCenterPx;
uniform vec3 uPole;        // EQJ ring/spin pole
uniform float uGround;
uniform float uFade;
out vec4 o;

float cover = 0.0;  // anti-aliased limb coverage
float sphere(vec3 e, out vec3 n) {
  float b = dot(e, uC);
  vec3 x = cross(e, uC);                  // |e × c|² = sin²θ without cancellation near θ = 0
  float disc = uRho * uRho - dot(x, x);
  cover = clamp(0.5 + disc / max(fwidth(disc), 1e-12), 0.0, 1.0);
  if (cover <= 0.0) return -1.0;
  float t = b - sqrt(max(disc, 0.0));
  n = normalize((t * e - uC) / uRho);
  return t;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 dh = unproj(px);
  if (uGround > 0.5 && dh.z < 0.0) discard;
  vec3 e = dh * uM;
  vec3 col = vec3(0.0); float a = 0.0;

  vec3 n; float t = sphere(e, n);
  if (t > 0.0) {
    vec3 nb = uBody * n;
    float lon = atan(nb.y, nb.x), lat = asin(clamp(nb.z, -1.0, 1.0));
    float mu = max(dot(n, -e), 0.0);
    if (uKind == 0) {
      col = vec3(1.0, 0.97, 0.9) * (0.42 + 0.58 * pow(mu, 0.45)) * 1.6;
    } else {
      float lam = max(dot(n, uSunDir), 0.0);
      vec3 alb = uAlbedo;
      if (uKind == 1) alb = texture(uTex, vec2(fract(lon / 6.2831853 + 0.5), 0.5 - lat / 3.14159265)).rgb * 1.25;
      if (uKind >= 3) {  // schematic latitude banding, labelled in the UI as illustrative
        float band = 0.5 + 0.5 * sin(lat * (uKind == 4 ? 14.0 : 18.0) + sin(lat * 5.0) * 1.2);
        alb *= 0.82 + 0.22 * band;
      }
      // Lommel–Seeliger for the Moon (flat full Moon), Lambert-ish for planets, plus faint earthshine
      float shade = uKind == 1 ? (lam / max(lam + mu, 1e-3)) * 2.0 * pow(lam, 0.15) : pow(lam, 0.9) * (0.75 + 0.25 * mu);
      col = alb * shade + (uKind == 1 ? alb * 0.012 : vec3(0.0));
    }
    a = cover;
  }
  if (uKind == 4) {  // Saturn's rings in the equatorial plane
    float den = dot(e, uPole);
    if (abs(den) > 1e-6) {
      float tr = dot(uC, uPole) / den;
      vec3 q = tr * e - uC;
      float rr = length(q) / uRho;
      if (rr > 1.24 && rr < 2.27 && (t < 0.0 || tr < t)) {
        float dens = rr < 1.53 ? 0.25 : rr < 1.95 ? 0.95 : rr < 2.03 ? 0.08 : 0.7;
        // shadow of the planet on the rings
        vec3 pw = q; float bs = dot(pw, uSunDir); float d2 = dot(pw, pw) - bs * bs;
        float sh = (bs < 0.0 && d2 < uRho * uRho) ? 0.15 : 1.0;
        vec3 rc = vec3(0.86, 0.78, 0.62) * dens * sh * (0.55 + 0.45 * abs(dot(uPole, uSunDir)));
        col = mix(col, rc, dens * 0.9); a = max(a, dens * 0.9);
      }
    }
  }
  // unresolved glow (also gives tiny disks a believable point-source look)
  float r = length(px - uCenterPx);
  float g = uGlow * exp(-pow(r / max(uGlowPx, 0.5), 2.0) * 2.2);
  vec3 gc = uKind == 0 ? vec3(1.0, 0.95, 0.86) : uAlbedo * 1.2;
  col = col * a + gc * g;
  a = clamp(a + g, 0.0, 1.0);
  o = vec4(col * uFade, a * uFade);
}`;

function compile(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link failed');
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

/** B−V → linear RGB (Ballesteros 2012 temperature, blackbody fit), gently desaturated. */
export function bvToRgb(bv) {
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)), t = T / 100;
  let r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  let g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  let b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = v => Math.min(Math.max(v, 0), 255) / 255;
  r = c(r); g = c(g); b = c(b);
  const y = 0.3 * r + 0.55 * g + 0.15 * b, s = 0.62;
  return [(y + (r - y) * s) / y * 0.92, (y + (g - y) * s) / y * 0.92, (y + (b - y) * s) / y * 0.92].map(v => Math.min(1.2, v));
}

export class SkyGL {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl; this.canvas = canvas;
    this.bg = compile(gl, BG_VS, BG_FS);
    this.star = compile(gl, STAR_VS, STAR_FS);
    this.body = compile(gl, BODY_VS, BODY_FS);
    this.smudge = compile(gl, SMUDGE_VS, SMUDGE_FS); this.plate = compile(gl, PLATE_VS, PLATE_FS);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.corner = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    this.vaoBg = gl.createVertexArray();
    gl.bindVertexArray(this.vaoBg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const lb = gl.getAttribLocation(this.bg.p, 'aPos');
    gl.enableVertexAttribArray(lb); gl.vertexAttribPointer(lb, 2, gl.FLOAT, false, 0, 0);
    this.vaoBody = gl.createVertexArray();
    gl.bindVertexArray(this.vaoBody);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    const lc = gl.getAttribLocation(this.body.p, 'aCorner');
    gl.enableVertexAttribArray(lc); gl.vertexAttribPointer(lc, 2, gl.FLOAT, false, 0, 0);
    this.vaoPlate = gl.createVertexArray();
    gl.bindVertexArray(this.vaoPlate);
    const lp = gl.getAttribLocation(this.plate.p, 'aCorner');
    gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.moonTex = this.tex1x1([140, 140, 140]);
    this.mwTex = this.tex1x1([0, 0, 0]);
  }

  tex1x1(rgb) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...rgb, 255]));
    return t;
  }
  texFrom(src, repeat) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }

  setStars(cat) {
    this.drop(this.stars);
    this.stars = this.place(cat.starPos, cat.starMag, cat.starBV, false);
  }
  /** Points for the GPU: stars (extra = B−V) or galaxies (extra = axis ratio, angle, spiral?). */
  place(pos, mag, extra, galaxies) {
    const gl = this.gl, n = mag.length, prog = galaxies ? this.smudge : this.star, set = { n, galaxies, vao: gl.createVertexArray(), buffers: [], born: performance.now() };
    let col = extra;
    if (!galaxies) { col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set(bvToRgb(extra[i]), i * 3); }
    gl.bindVertexArray(set.vao);
    for (const [name, data, size] of [['aPos', pos, 3], ['aMag', mag, 1], ['aCol', col, 3]]) {
      const b = gl.createBuffer(); set.buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const l = gl.getAttribLocation(prog.p, name);
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    return set;
  }
  drop(set) { if (!set) return; set.buffers.forEach(b => this.gl.deleteBuffer(b)); this.gl.deleteVertexArray(set.vao); }
  setMilkyWay(img) { this.mwTex = this.texFrom(img, true); }
  setMoonTexture(img) { this.moonTex = this.texFrom(img, true); }

  resize(W, H, dpr) {
    this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
    this.W = W; this.H = H; this.dpr = dpr;
  }

  common(prog, view, sky) {
    const gl = this.gl, u = prog.u;
    gl.uniform3fv(u.uR, view.r); gl.uniform3fv(u.uU, view.u); gl.uniform3fv(u.uF, view.f);
    gl.uniform1f(u.uScale, view.scale); gl.uniform2f(u.uSize, view.W, view.H);
    gl.uniformMatrix3fv(u.uM, false, sky.Mgl);
    if (u.uDpr) gl.uniform1f(u.uDpr, this.dpr);
  }

  render(view, sky, p) {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);

    // background
    gl.disable(gl.BLEND);
    gl.useProgram(this.bg.p);
    this.common(this.bg, view, sky);
    const u = this.bg.u;
    gl.uniform3fv(u.uSun, p.sunHor); gl.uniform3fv(u.uMoon, p.moonHor);
    gl.uniform1f(u.uMoonLight, p.moonLight); gl.uniform1f(u.uAtmo, p.atmo ? 1 : 0);
    gl.uniform1f(u.uGround, p.land ?? (p.ground ? 1 : 0)); gl.uniform1f(u.uAir, p.air ?? 1); gl.uniform1f(u.uLP, p.lp);
    gl.uniform1f(u.uMW, p.mw); gl.uniform1f(u.uDim, p.dim); gl.uniform1f(u.uSunVis, p.sunVis ?? 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.mwTex); gl.uniform1i(u.uMWTex, 0);
    gl.bindVertexArray(this.vaoBg);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    // Light adds up: galaxies and nebulae first, then every star.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    if (p.plates?.length && p.deep > 0.01) {
      gl.useProgram(this.plate.p); this.common(this.plate, view, sky); gl.bindVertexArray(this.vaoPlate); gl.activeTexture(gl.TEXTURE0);
      const u = this.plate.u; gl.uniform1i(u.uPlate, 0);
      for (const s of p.plates) {
        gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.uniform3fv(u.uAt, s.v); gl.uniform3fv(u.uRight, s.right); gl.uniform3fv(u.uUp, s.up);
        gl.uniform1f(u.uSpread, s.radius * s.half); gl.uniform1f(u.uShow, (s.fade ?? 1) * p.deep * Math.min(1, (s.px - 5) / 14) * Math.min(1, (performance.now() - s.born) / 700));
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }
    const squares = p.squares ?? [], age = t => Math.min(1, (performance.now() - t.born) / 600);
    if (squares.some(t => t.galaxies) && p.deep > 0.01) {
      gl.useProgram(this.smudge.p); this.common(this.smudge, view, sky); gl.uniform1f(this.smudge.u.uGround, p.ground ? 1 : 0); gl.uniform4fv(this.smudge.u.uGone, p.goneArea ?? [0, 0, 0, 2]);
      for (const t of squares) if (t.galaxies) { gl.uniform1f(this.smudge.u.uAlpha, p.deep * p.faint * age(t)); gl.bindVertexArray(t.set.vao); gl.drawArrays(gl.POINTS, 0, t.set.n); }
    }
    if (this.stars) {
      gl.useProgram(this.star.p);
      this.common(this.star, view, sky);
      const s = this.star.u;
      gl.uniform1f(s.uLim, p.limMag); gl.uniform1f(s.uTwinkle, p.twinkle); gl.uniform1f(s.uSpike, p.spike);
      gl.uniform1f(s.uTime, p.time); gl.uniform1f(s.uGround, p.ground ? 1 : 0); gl.uniform1f(s.uAtmo, p.atmo ? 1 : 0);
      gl.uniform1f(s.uSizeK, p.starSize); gl.uniform4fv(s.uGone, p.gone ?? [0, 0, 0, 1]);
      for (const t of squares) if (!t.galaxies) { gl.uniform1f(s.uAlpha, age(t)); gl.bindVertexArray(t.set.vao); gl.drawArrays(gl.POINTS, 0, t.set.n); }
      gl.uniform1f(s.uAlpha, 1); gl.bindVertexArray(this.stars.vao);
      gl.drawArrays(gl.POINTS, 0, this.stars.n);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // bodies, far to near
    gl.useProgram(this.body.p);
    this.common(this.body, view, sky);
    gl.bindVertexArray(this.vaoBody);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.moonTex);
    const b = this.body.u;
    gl.uniform1i(b.uTex, 1);
    gl.uniform1f(b.uGround, p.ground ? 1 : 0);
    for (const d of p.bodies) {
      gl.uniform3fv(b.uC, d.c); gl.uniform1f(b.uRho, d.rho);
      gl.uniformMatrix3fv(b.uBody, true, d.frame); // row-major input
      gl.uniform3fv(b.uSunDir, d.sunDir); gl.uniform1i(b.uKind, d.kind);
      gl.uniform3fv(b.uAlbedo, d.albedo); gl.uniform1f(b.uGlow, d.glow); gl.uniform1f(b.uGlowPx, d.glowPx);
      gl.uniform2f(b.uCenterPx, d.px, d.py); gl.uniform1f(this.body.u.uHalf, d.half);
      gl.uniform3fv(b.uPole, d.pole); gl.uniform1f(b.uFade, d.fade);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindVertexArray(null);
  }
}
