// GLSL for the Earth renderer. Everything is WebGL2 / GLSL ES 3.00 (three.js compiles
// ShaderMaterial as #version 300 es, so texture/textureGrad/textureLod are native).
//
// Units inside the shaders are kilometres. Light is expressed per unit solar illuminance
// at the top of the atmosphere (E_sun = 1, white), so every radiance below is physically
// proportioned against the Sun; exposure is applied only at the very end.

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// ─── Atmosphere model ───────────────────────────────────────────────────────
// Structure follows Hillaire 2020 ("A Scalable and Production Ready Sky and Atmosphere
// Rendering Technique") / Bruneton 2017, with coefficients re-derived per channel:
// those papers sample R,G,B at 680/550/440 nm, but 680 nm misses ozone's Chappuis peak
// (~600 nm), so long twilight paths lose green but not red and turn magenta. We sample
// at the sRGB primaries' dominant wavelengths (611, 549, 464 nm):
//   Rayleigh σs = 5.802e-3·(680/λ)⁴ → (8.90, 13.66, 26.8)e-3 /km, scale height 8 km
//   Ozone σa = σ_O3(λ)·N for 300 DU in a 10–40 km tent peaking at 25 km, with
//   σ_O3 ≈ (4.7, 3.5, 0.5)e-21 cm² (Serdyuchenko 2014) → (2.53, 1.88, 0.27)e-3 /km
// Their Mie default (σt 4.4e-3 /km → AOD ≈ 0.005) is far cleaner than the real planet
// (global mean AOD₅₅₀ ≈ 0.1–0.15, remote ocean ≈ 0.05–0.08, MODIS/AERONET). We use a
// clean-marine AOD ≈ 0.035 (σs 0.026, σt 0.029 /km, single-scattering albedo 0.9,
// scale height 1.2 km, g = 0.8): it whitens the low limb the way real haze does.
// Atmosphere top is at 110 km so the 95 km airglow layer sits inside it.
export const ATMOSPHERE = /* glsl */ `
#define PI 3.14159265358979
const float R_GROUND = 6371.0;
const float R_TOP = 6481.0;
const float R_CLOUD = 6377.0;          // ~6 km: mid-level cloud tops
const vec3 RAY_SCAT = vec3(8.90e-3, 13.66e-3, 26.8e-3);
const float RAY_H = 8.0;
const float MIE_SCAT = 0.0262;
const float MIE_EXT = 0.0291;
const float MIE_H = 1.2;
const float MIE_G = 0.8;
const vec3 OZONE_ABS = vec3(2.53e-3, 1.88e-3, 0.27e-3);
const float SUN_ANG_R = 0.004653;       // 0.2666° solar angular radius
const float GROUND_ALBEDO = 0.3;
const vec2 TRANS_SIZE = vec2(256.0, 64.0);
const float MS_SIZE = 32.0;
const float IRR_SIZE = 64.0;
const float H_TOP = sqrt(R_TOP * R_TOP - R_GROUND * R_GROUND);

// Ray/sphere with the closest-approach formulation (stable for grazing rays from far away).
// Miss returns t0 > t1.
vec2 raySphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  vec3 q = ro - b * rd;
  float h = r * r - dot(q, q);
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

vec3 atmoDensity(float h) {
  return vec3(exp(-h / RAY_H), exp(-h / MIE_H), max(0.0, 1.0 - abs(h - 25.0) / 15.0));
}
vec3 atmoExtinction(vec3 d) { return RAY_SCAT * d.x + MIE_EXT * d.y + OZONE_ABS * d.z; }

float phaseRayleigh(float c) { return 3.0 / (16.0 * PI) * (1.0 + c * c); }
float phaseMie(float c) {        // Cornette–Shanks
  const float g2 = MIE_G * MIE_G;
  float k = 3.0 / (8.0 * PI) * (1.0 - g2) / (2.0 + g2);
  return k * (1.0 + c * c) / pow(1.0 + g2 - 2.0 * MIE_G * c, 1.5);
}

float unitToUV(float x, float n) { return 0.5 / n + x * (1.0 - 1.0 / n); }
float uvToUnit(float u, float n) { return (u - 0.5 / n) / (1.0 - 1.0 / n); }

float distToTop(float r, float mu) {
  float disc = r * r * (mu * mu - 1.0) + R_TOP * R_TOP;
  return max(0.0, -r * mu + sqrt(max(disc, 0.0)));
}

// Bruneton's transmittance parameterisation: resolves the horizon where T changes fastest.
vec2 transmittanceUV(float r, float mu) {
  float rho = sqrt(max(0.0, r * r - R_GROUND * R_GROUND));
  float d = distToTop(r, mu);
  float dMin = R_TOP - r, dMax = rho + H_TOP;
  return vec2(unitToUV((d - dMin) / (dMax - dMin), TRANS_SIZE.x), unitToUV(rho / H_TOP, TRANS_SIZE.y));
}

#ifdef USE_LUTS
uniform sampler2D uTransLUT;
uniform sampler2D uMSLUT;

vec3 transmittance(float r, float mu) {
  return texture(uTransLUT, transmittanceUV(min(r, R_TOP), mu)).rgb;
}
// Transmittance toward the Sun, fading across the solar disc as it sets behind the planet.
vec3 sunTransmittance(float r, float muS) {
  float sinH = R_GROUND / r;
  float cosH = -sqrt(max(0.0, 1.0 - sinH * sinH));
  return transmittance(r, muS) * smoothstep(-sinH * SUN_ANG_R, sinH * SUN_ANG_R, muS - cosH);
}
vec3 multiScattering(float r, float muS) {
  vec2 uv = vec2(unitToUV(muS * 0.5 + 0.5, MS_SIZE),
                 unitToUV(clamp((r - R_GROUND) / (R_TOP - R_GROUND), 0.0, 1.0), MS_SIZE));
  return texture(uMSLUT, uv).rgb;
}
#endif
`;

// ─── LUT passes (run once at start-up) ──────────────────────────────────────
export const TRANSMITTANCE_FRAG = /* glsl */ `
${ATMOSPHERE}
void main() {
  vec2 uv = gl_FragCoord.xy / TRANS_SIZE;
  float xmu = uvToUnit(uv.x, TRANS_SIZE.x), xr = uvToUnit(uv.y, TRANS_SIZE.y);
  float rho = H_TOP * xr;
  float r = sqrt(rho * rho + R_GROUND * R_GROUND);
  float dMin = R_TOP - r, dMax = rho + H_TOP;
  float d = dMin + xmu * (dMax - dMin);
  float mu = d == 0.0 ? 1.0 : clamp((H_TOP * H_TOP - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);
  const int N = 80;
  float dt = d / float(N);
  vec3 tau = vec3(0.0);
  for (int i = 0; i < N; i++) {
    float t = (float(i) + 0.5) * dt;
    float ri = sqrt(r * r + t * t + 2.0 * r * mu * t);
    tau += atmoExtinction(atmoDensity(ri - R_GROUND)) * dt;
  }
  gl_FragColor = vec4(exp(-tau), 1.0);
}`;

// Hillaire's multiple-scattering LUT: second-order luminance with an infinite-series
// correction 1/(1 − f_ms), stored per (sun zenith cosine, altitude).
export const MULTISCAT_FRAG = /* glsl */ `
#define USE_LUTS
${ATMOSPHERE}
void main() {
  vec2 uv = gl_FragCoord.xy / MS_SIZE;
  float muS = uvToUnit(uv.x, MS_SIZE) * 2.0 - 1.0;
  float r = clamp(R_GROUND + uvToUnit(uv.y, MS_SIZE) * (R_TOP - R_GROUND), R_GROUND + 0.01, R_TOP - 0.01);
  vec3 pos = vec3(0.0, r, 0.0);
  vec3 sun = vec3(sqrt(max(0.0, 1.0 - muS * muS)), muS, 0.0);
  const int SQ = 8;
  const int STEPS = 24;
  vec3 L2 = vec3(0.0), Fms = vec3(0.0);
  for (int i = 0; i < SQ; i++) {
    for (int j = 0; j < SQ; j++) {
      float cosT = 1.0 - 2.0 * (float(i) + 0.5) / float(SQ);
      float sinT = sqrt(max(0.0, 1.0 - cosT * cosT));
      float phi = 2.0 * PI * (float(j) + 0.5) / float(SQ);
      vec3 dir = vec3(sinT * cos(phi), cosT, sinT * sin(phi));
      vec2 tTop = raySphere(pos, dir, R_TOP);
      vec2 tGnd = raySphere(pos, dir, R_GROUND);
      bool hitG = tGnd.x > 0.0 && tGnd.y >= tGnd.x;
      float tMax = hitG ? tGnd.x : tTop.y;
      float dt = tMax / float(STEPS);
      vec3 T = vec3(1.0), L = vec3(0.0), F = vec3(0.0);
      for (int k = 0; k < STEPS; k++) {
        vec3 p = pos + dir * ((float(k) + 0.5) * dt);
        float rp = length(p);
        vec3 dens = atmoDensity(rp - R_GROUND);
        vec3 scat = RAY_SCAT * dens.x + MIE_SCAT * dens.y;
        vec3 ext = atmoExtinction(dens);
        vec3 Ts = exp(-ext * dt);
        vec3 integ = (1.0 - Ts) / max(ext, vec3(1e-9));
        L += T * scat * sunTransmittance(rp, dot(p, sun) / rp) * (1.0 / (4.0 * PI)) * integ;
        F += T * scat * integ;
        T *= Ts;
      }
      if (hitG) {
        vec3 n = normalize(pos + dir * tMax);
        float mu0 = dot(n, sun);
        L += T * sunTransmittance(R_GROUND, mu0) * max(mu0, 0.0) * GROUND_ALBEDO / PI;
      }
      L2 += L;
      Fms += F;
    }
  }
  L2 /= float(SQ * SQ);
  Fms /= float(SQ * SQ);
  gl_FragColor = vec4(L2 / (1.0 - Fms), 1.0);
}`;

// Sky irradiance on a horizontal surface at sea level vs. sun zenith cosine.
export const IRRADIANCE_FRAG = /* glsl */ `
#define USE_LUTS
${ATMOSPHERE}
void main() {
  float muS = uvToUnit(gl_FragCoord.x / IRR_SIZE, IRR_SIZE) * 2.0 - 1.0;
  vec3 pos = vec3(0.0, R_GROUND + 0.05, 0.0);
  vec3 sun = vec3(sqrt(max(0.0, 1.0 - muS * muS)), muS, 0.0);
  const int SQ = 8;
  const int STEPS = 24;
  vec3 E = vec3(0.0);
  for (int i = 0; i < SQ; i++) {
    for (int j = 0; j < SQ; j++) {
      float cosT = (float(i) + 0.5) / float(SQ);          // uniform in solid angle
      float sinT = sqrt(max(0.0, 1.0 - cosT * cosT));
      float phi = 2.0 * PI * (float(j) + 0.5) / float(SQ);
      vec3 dir = vec3(sinT * cos(phi), cosT, sinT * sin(phi));
      float tMax = raySphere(pos, dir, R_TOP).y;
      float c = dot(dir, sun);
      float phR = phaseRayleigh(c), phM = phaseMie(c);
      vec3 T = vec3(1.0), L = vec3(0.0);
      float prev = 0.0;
      for (int k = 0; k < STEPS; k++) {
        float x1 = float(k + 1) / float(STEPS), xm = (float(k) + 0.5) / float(STEPS);
        float t1 = tMax * x1 * x1, tm = tMax * xm * xm;
        float dt = t1 - prev; prev = t1;
        vec3 p = pos + dir * tm;
        float rp = length(p);
        vec3 dens = atmoDensity(rp - R_GROUND);
        vec3 sR = RAY_SCAT * dens.x; float sM = MIE_SCAT * dens.y;
        vec3 ext = atmoExtinction(dens);
        float mu = dot(p, sun) / rp;
        vec3 S = sunTransmittance(rp, mu) * (sR * phR + sM * phM) + multiScattering(rp, mu) * (sR + sM);
        vec3 Ts = exp(-ext * dt);
        L += T * S * (1.0 - Ts) / max(ext, vec3(1e-9));
        T *= Ts;
      }
      E += L * cosT;
    }
  }
  gl_FragColor = vec4(E * 2.0 * PI / float(SQ * SQ), 1.0);
}`;

// ─── Planet pass: one full-screen ray trace of atmosphere, surface, clouds, Sun, Moon ──
// Output: rgb = radiance added in front of the background, a = transmittance of the
// background (stars), composited with blend(ONE, SRC_ALPHA).
export const PLANET_FRAG = /* glsl */ `
#define USE_LUTS
${ATMOSPHERE}
uniform vec3 uCamPos;
uniform mat3 uCamRot;       // camera-to-world rotation
uniform mat4 uInvProj;
uniform float uPixelAngle;
uniform vec3 uSunDir;
uniform float uSunRadiance;
uniform float uEarthRot;
uniform float uCloudRot;
uniform float uCloudsOn;
uniform vec3 uMoonPos;
uniform float uLightsGain;
uniform float uAirglow;
uniform sampler2D uExposure;      // last frame's metered exposure
uniform vec2 uNightGain;          // (reference day exposure, exponent) for faint emitters
uniform float uSteps;
uniform sampler2D uAlbedo;
uniform sampler2D uCloudTex;
uniform sampler2D uLights;
uniform sampler2D uNormalTex;
uniform sampler2D uMoonTex;
uniform sampler2D uIrrLUT;
uniform vec2 uAlbedoSize;
uniform vec2 uCloudSize;
// Streamed high-resolution detail (src/detail.js): 3 levels, each an 8×8-tile window held
// toroidally in one texture per layer. uDetWin[i] = (tile x0, tile y0, columns, active).
uniform highp sampler2DArray uDetA;           // sRGB albedo + water mask in alpha, layer = level
uniform highp sampler2DArray uDetL;           // city lights, layer = level
uniform vec4 uDetWin[3];
uniform float uDetOk[192];                    // per-slot tile readiness (fades 0 → 1)
const float DET_WINDOW = 8.0;
uniform sampler2D uCloudDet;                  // 1 km cloud tiles, 8×8 window
uniform vec4 uCloudDetWin;
uniform float uCloudDetOk[64];
varying vec2 vUv;

const float MOON_R = 1737.4;
const float MOON_ALBEDO = 0.35;       // texture mean is ~0.34 linear; lunar normal albedo ~0.12
const float CLOUD_TAU = 60.0;         // optical depth of the densest texels (deep convection)
const float CLOUD_GAMMA = 2.4;
const float CLOUD_FLOOR = 0.1;        // the source map carries a haze floor over clear sky
// Volumetric clouds: a slab whose local height comes from the cloud map's density (thin
// stratus sits low, deep convection towers), eroded by tileable 3D Perlin-Worley noise.
const float CLOUD_BOTTOM = 0.5;       // km: lowest cloud base
const float CLOUD_CEIL = 12.5;        // km: highest tops
const float CLOUD_SIGMA = 28.0;       // /km extinction of dense cloud (≈ 0.5 g/m³, 10 µm droplets)
uniform sampler3D uNoise3;
const float NORMAL_STRENGTH = 4.0;     // the source normal map is soft; relief shows at low sun

vec3 skyIrradiance(float muS) {
  return texture(uIrrLUT, vec2(unitToUV(muS * 0.5 + 0.5, IRR_SIZE), 0.5)).rgb;
}

float gAirglow;                   // set once per pixel in main()
// Moonlight: real illuminance (≈2.4e-6 E_sun at full, lunar phase law), given the same
// long-exposure gain as stars and airglow so moonlit cloud shows up on the night side.
vec3 gMoonL;
float gMoonE;
uniform float uMoonGain;
vec3 airglow(float h) {           // OI 557.7 nm layer, ~95 km, only seen edge-on at night
  float z = (h - 95.0) / 4.5;
  return gAirglow * vec3(0.45, 1.0, 0.25) * exp(-z * z);
}

// Ray-march in-scattering over [t0, t1]; warp > 0 packs samples toward t1, < 0 toward t0.
void integrateAtmosphere(vec3 ro, vec3 rd, float t0, float t1, int n, float warp,
                         float phR, float phM, inout vec3 L, inout vec3 T) {
  float len = t1 - t0;
  float wPrev = 0.0;
  for (int i = 0; i < n; i++) {
    float x1 = float(i + 1) / float(n), xm = (float(i) + 0.5) / float(n);
    float w1 = warp > 0.0 ? 1.0 - (1.0 - x1) * (1.0 - x1) : (warp < 0.0 ? x1 * x1 : x1);
    float wm = warp > 0.0 ? 1.0 - (1.0 - xm) * (1.0 - xm) : (warp < 0.0 ? xm * xm : xm);
    float dt = (w1 - wPrev) * len;
    wPrev = w1;
    vec3 p = ro + rd * (t0 + wm * len);
    float r = length(p);
    vec3 dens = atmoDensity(r - R_GROUND);
    vec3 sR = RAY_SCAT * dens.x;
    float sM = MIE_SCAT * dens.y;
    vec3 ext = sR + MIE_EXT * dens.y + OZONE_ABS * dens.z;
    float muS = dot(p, uSunDir) / r;
    vec3 S = sunTransmittance(r, muS) * (sR * phR + sM * phM) + multiScattering(r, muS) * (sR + sM)
           + airglow(r - R_GROUND);
    vec3 x = ext * dt;
    vec3 f = mix((1.0 - exp(-x)) / max(ext, vec3(1e-12)), dt * (1.0 - 0.5 * x), step(x, vec3(1e-3)));
    L += T * S * f;
    T *= exp(-x);
  }
}

// Longitude/latitude texture coordinates (flipY = false: v = 0 is the north pole).
vec2 geoUV(vec3 n, float rot) {
  float lon = atan(-n.z, n.x) - rot;
  float lat = asin(clamp(n.y, -1.0, 1.0));
  return vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI);
}
// Screen-space UV derivatives with the longitude seam unwrapped (no 1-px mip seam).
vec4 uvGrad(vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  return vec4(dx, dy);
}
float gradLod(vec4 g, vec2 size) {
  vec2 a = g.xy * size, b = g.zw * size;
  return 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-12));
}

// Weight of a detail window at geo-uv "uv", before tile readiness: fades in from the window
// edge, and out once its texels shrink well below a pixel (the base map's mips take over).
// w = (tile x0, tile y0, columns, active). t returns tile-space coordinates.
float detWindow(vec4 w, float W, vec2 uv, vec4 g, out vec2 t, out vec2 tuv, out vec4 tg, out float tlod) {
  t = uv * vec2(w.z, w.z * 0.5);
  tuv = t / W;                                        // REPEAT wrap = toroidal slot addressing
  tg = g * vec4(w.z, w.z * 0.5, w.z, w.z * 0.5) / W;
  tlod = gradLod(tg, vec2(W * 512.0));
  if (w.w < 0.5) return 0.0;
  float dx = mod(t.x - w.x, w.z), dy = t.y - w.y;
  if (dx >= W || dy < 0.0 || dy >= W) return 0.0;
  float edge = min(min(dx, W - dx), min(dy, W - dy));
  return smoothstep(0.15, 1.0, edge) * (1.0 - smoothstep(1.0, 2.0, tlod));
}
// Tile readiness, interpolated bilinearly between tile centres so loaded and not-yet-loaded
// tiles meet in a gradient across a whole tile rather than at a hard edge.
#define DET_READY(FN, OK, BASE, W) \
float FN(vec2 t, vec4 w) { \
  vec2 b = t - 0.5, f = fract(b), i0 = floor(b); \
  float r = 0.0; \
  for (int k = 0; k < 4; k++) { \
    vec2 o = vec2(float(k & 1), float(k >> 1)); \
    vec2 tt = i0 + o; \
    float dx = mod(tt.x - w.x, w.z), dy = tt.y - w.y; \
    float v = 0.0; \
    if (dx < W && dy >= 0.0 && dy < W) { \
      float cx = mod(tt.x, w.z); \
      v = OK[BASE + int(mod(cx, W)) + int(W) * int(mod(tt.y, W))]; \
    } \
    r += v * mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y); \
  } \
  return r; \
}
DET_READY(readySurf0, uDetOk, 0, 8.0)
DET_READY(readySurf1, uDetOk, 64, 8.0)
DET_READY(readySurf2, uDetOk, 128, 8.0)
DET_READY(readyCloud, uCloudDetOk, 0, 8.0)

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x),
                 mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x),
                 mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Octaves are rotated off the lattice axes; otherwise value noise reads as a grid of squares.
// LOD: foot is the pixel footprint in noise units. Each octave fades to its mean once its
// cells shrink toward a pixel, so detail never aliases into blocky or crawling patterns.
const mat3 OCT_ROT = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64) * 2.03;
float octW(float foot) { return 1.0 - smoothstep(0.25, 0.6, foot); }
float fbm(vec3 p, float foot) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    float w = octW(foot);
    if (w > 0.0) s += a * mix(0.5, vnoise(p), w); else s += a * 0.5;
    p = OCT_ROT * p + 17.1; a *= 0.5; foot *= 2.03;
  }
  return s / 0.9375;
}
float fbm2(vec3 p, float foot) {
  return mix(0.5, vnoise(p), octW(foot)) * 0.667 + mix(0.5, vnoise(OCT_ROT * p + 17.1), octW(foot * 2.03)) * 0.333;
}

// World direction → body-fixed frame of a layer rotated by rot (same convention as geoUV),
// so procedural detail is carried along with the texture instead of sliding under it.
vec3 bodyFrame(vec3 n, float rot) {
  float c = cos(rot), s = sin(rot);
  return vec3(n.x * c - n.z * s, n.y, n.z * c + n.x * s);
}

// Cloud optics. Texture density → optical depth; reflectance from the Eddington
// two-stream solution for a conservative slab with g ≈ 0.85 (scaled τ* = 0.15 τ),
// with more reflection for oblique sun as real cloud decks show near the terminator.
float cloudTau(float d) {
  return CLOUD_TAU * pow(clamp((d - CLOUD_FLOOR) / (1.0 - CLOUD_FLOOR), 0.0, 1.0), CLOUD_GAMMA);
}
float cloudReflectance(float tau, float mu0) {
  float t = 0.225 * tau / (0.5 + max(mu0, 0.0));
  return t / (1.3333 + t);
}

// ── Volumetric clouds ──
float gCloudLod, gCloudDetLod, gCloudReady, gCloudFoot;   // per-ray sampling state
float gRotC, gRotS;                                        // cloud-frame rotation

// Map density (0..1) at a world direction: base map, blended with the streamed 1 km tiles.
float cloudMap(vec3 n) {
  vec2 uv = geoUV(n, uEarthRot + uCloudRot);
  float d = textureLod(uCloudTex, uv, gCloudLod).r;
  if (gCloudReady > 0.0) {
    vec4 w = uCloudDetWin;
    vec2 t = uv * vec2(w.z, w.z * 0.5);
    float dx = mod(t.x - w.x, w.z), dy = t.y - w.y;
    if (dx < 8.0 && dy >= 0.0 && dy < 8.0) {
      float e = smoothstep(0.15, 1.0, min(min(dx, 8.0 - dx), min(dy, 8.0 - dy)));
      d = mix(d, textureLod(uCloudDet, t / 8.0, gCloudDetLod).r, gCloudReady * e);
    }
  }
  return clamp((d - CLOUD_FLOOR) / (1.0 - CLOUD_FLOOR), 0.0, 1.0);
}

// Vertical extent of the cloud column for a given coverage (km).
vec2 cloudSpan(float cov) {
  return vec2(CLOUD_BOTTOM + 0.6 * cov, 1.0 + (CLOUD_CEIL - 1.0) * pow(cov, 1.7));
}

// Density 0..1 at p (km, world). full: include fine erosion (skipped in light marches).
float cloudDensity(vec3 p, bool full, out float hn) {
  float r = length(p);
  vec3 n = p / r;
  hn = -1.0;
  float cov = cloudMap(n);
  if (cov < 0.02) return 0.0;
  vec2 span = cloudSpan(cov);
  float tauCol = CLOUD_TAU * pow(cov, CLOUD_GAMMA);
  if (!full) {
    // Light-march density: coverage and column only (no noise) — about 5× cheaper, and
    // plenty for the soft self-shadowing it feeds.
    hn = (r - R_GROUND - span.x) / (span.y - span.x);
    if (hn <= 0.0 || hn >= 1.0) return 0.0;
    float prof = smoothstep(0.0, 0.08, hn) * (1.0 - smoothstep(0.45, 1.0, hn));
    return prof * cov * 0.7 * clamp(tauCol * 0.75 / (0.45 * (span.y - span.x) * CLOUD_SIGMA), 0.02, 1.4);
  }
  vec3 pc = vec3(p.x * gRotC - p.z * gRotS, p.y, p.z * gRotC + p.x * gRotS);
  float lodN = log2(max(gCloudFoot / 0.14, 1.0));                // 64 texels per 9 km
  // One low-frequency fetch: r undulates the tops (decks are never one flat sheet),
  // g varies thickness cell to cell (thinner cells read greyer) and warps the erosion.
  vec2 lf = textureLod(uNoise3, pc / 30.0 + 0.7, max(lodN - 2.0, 0.0)).rg;
  span.y = span.x + (span.y - span.x) * (0.75 + 0.5 * lf.r);
  hn = (r - R_GROUND - span.x) / (span.y - span.x);
  if (hn <= 0.0 || hn >= 1.0) return 0.0;
  // flat-ish bases, rounded tops
  float prof = smoothstep(0.0, 0.08, hn) * (1.0 - smoothstep(0.45, 1.0, hn));
  float base = prof * cov;
  // Erosion in the cloud's own frame: cell size follows cloud type — small cells in
  // shallow cumulus, big billows in deep convection.
  float sc = mix(6.0, 14.0, smoothstep(0.25, 0.8, cov));
  float er = textureLod(uNoise3, (pc + (lf.grg - 0.5) * 6.0) / sc + 0.5 * cov, lodN + log2(9.0 / sc)).r;
  er = mix(er, 0.95, smoothstep(1.5, 4.5, lodN));                // unresolvable from afar: no erosion
  float k = 0.92 - 0.3 * cov;                                     // edges break up most
  float d = clamp((base - (1.0 - er) * k) / max(1.0 - (1.0 - er) * k, 0.05), 0.0, 1.0);
  if (d > 0.0 && lodN < 2.0) {                                    // wisps, only where resolvable
    float f = textureLod(uNoise3, pc / 2.3 + 0.37, lodN + 2.0).g;
    float wisp = mix(f, 1.0 - f, smoothstep(0.2, 0.7, hn));       // wispy bases, billowy tops
    d = clamp(d - (1.0 - wisp) * 0.25 * (1.0 - d) * (1.0 - smoothstep(1.0, 2.0, lodN)), 0.0, 1.0);
  }
  // Optical depth follows the map (thin edges translucent, deep cores opaque): scale the
  // extinction so the column's τ ≈ cloudTau of its map density.
  float cellVar = mix(0.25 + 1.1 * lf.g * lf.g, 0.75, smoothstep(3.0, 6.0, lodN));
  return d * clamp(tauCol * cellVar / (0.45 * (span.y - span.x) * CLOUD_SIGMA), 0.02, 1.4);
}

float phaseHG(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}

// March the cloud slab along the view ray. Returns in-scattered radiance; T = transmittance.
// tFirst: distance (from ro) to the first cloud met, for the atmosphere in front of it.
vec3 marchClouds(vec3 ro, vec3 rd, vec3 L, float tIn, float tOut, out float T, out float tFirst) {
  T = 1.0; tFirst = tOut;
  vec3 rad = vec3(0.0);
  float len = tOut - tIn;
  // Empty-space skip: a blurred coverage mip at entry, middle and exit is nonzero anywhere
  // near cloud, so a zero at all three means clear sky along the whole segment.
  {
    float l0 = gCloudLod;
    gCloudLod = l0 + 3.0;
    float any = cloudMap(normalize(ro + rd * tIn)) + cloudMap(normalize(ro + rd * (tIn + 0.5 * len)))
              + cloudMap(normalize(ro + rd * tOut));
    gCloudLod = l0;
    if (any < 0.01) return rad;
  }
  int N = int(clamp(len / 0.85, 8.0, 24.0));
  float dt = len / float(N);
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float cosV = dot(rd, L);
  // forward peak + back lobe; octaves of multiple scattering lose directionality
  float ph0 = mix(phaseHG(cosV, -0.15), phaseHG(cosV, 0.8), 0.75);
  float ph1 = mix(phaseHG(cosV, -0.1), phaseHG(cosV, 0.4), 0.75);
  float ph2 = 1.0 / (4.0 * PI);
  vec3 mid = ro + rd * (tIn + 0.5 * len);
  float rMid = length(mid);
  float muS = dot(mid, L) / rMid;
  vec3 sunL = sunTransmittance(rMid, muS);
  vec3 sky = skyIrradiance(muS) / PI;
  for (int i = 0; i < 24; i++) {
    if (i >= N || T < 0.02) break;
    vec3 p = ro + rd * (tIn + (float(i) + jitter) * dt);
    float hn;
    float dens = cloudDensity(p, true, hn);
    if (dens <= 0.0) continue;
    float sig = dens * CLOUD_SIGMA;
    // light march toward the Sun: optical depth through the cloud above/sunward
    // (skipped for wisps too thin to matter — they're treated as unshadowed)
    float tauL = 0.0;
    float ds = 0.35;
    vec3 q = p;
    for (int k = 0; k < 3; k++) {
      if (sig * dt < 0.02) break;
      q += L * ds;
      float h2;
      tauL += cloudDensity(q, false, h2) * CLOUD_SIGMA * ds;
      ds *= 2.6;
    }
    // multiple scattering (Wrenninge): successive octaves see a thinner, more isotropic cloud
    // (weights tuned so thick decks reach the ~0.8 albedo real cumulus tops show)
    float ms = exp(-tauL) * ph0 + 0.8 * exp(-tauL * 0.35) * ph1 + 0.6 * exp(-tauL * 0.12) * ph2;
    ms *= 1.5;
    vec3 S = sunL * ms + sky * (0.35 + 0.65 * hn);
    float x = sig * dt;
    float tr = exp(-x);
    if (T > 0.999) tFirst = tIn + (float(i) + jitter) * dt;
    rad += T * S * (1.0 - tr);               // ∫ σ S e^{-στ} with single-scattering albedo ≈ 1
    T *= tr;
  }
  return rad;
}

vec3 sunDisk(vec3 rd) {
  if (dot(rd, uSunDir) < 0.999) return vec3(0.0);
  float ang = length(cross(rd, uSunDir));
  float cover = clamp((SUN_ANG_R - ang) / uPixelAngle + 0.5, 0.0, 1.0);
  float mu = sqrt(max(0.0, 1.0 - (ang * ang) / (SUN_ANG_R * SUN_ANG_R)));
  // Limb darkening (u ≈ 0.6, slightly stronger in blue)
  vec3 limb = 1.0 - vec3(0.52, 0.6, 0.7) * (1.0 - mu);
  return uSunRadiance * limb * cover;
}

vec2 moonUV(vec3 q) {
  vec3 e = normalize(-uMoonPos);                    // tidally locked: near side faces Earth
  vec3 north = normalize(vec3(0.0, 1.0, 0.0) - e * e.y);
  vec3 east = cross(north, e);
  float lon = atan(dot(q, east), dot(q, e));
  float lat = asin(clamp(dot(q, north), -1.0, 1.0));
  return vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI);
}

vec3 shadeMoon(vec3 n, vec2 uv, vec4 g, vec3 rd) {
  vec3 a = textureGrad(uMoonTex, uv, g.xy, g.zw).rgb * MOON_ALBEDO;
  float mu0 = dot(n, uSunDir), mu = max(dot(n, -rd), 0.0);
  if (mu0 <= 0.0) return vec3(0.0);
  // Lommel–Seeliger (flat-looking full Moon) with the lunar phase law.
  float phaseDeg = degrees(acos(clamp(dot(uSunDir, -rd), -1.0, 1.0)));
  float phaseLaw = pow(10.0, -0.4 * (0.026 * phaseDeg + 4e-9 * pow(phaseDeg, 4.0)));
  return a / PI * 2.0 * mu0 / (mu0 + mu + 1e-4) * phaseLaw;
}

void main() {
  vec4 vd = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(uCamRot * (vd.xyz / vd.w));
  vec3 ro = uCamPos;
  vec3 L = uSunDir;
  // Like the stars, airglow only registers in long (night-side) exposures.
  float nightBoost = pow(max(textureLod(uExposure, vec2(0.5), 0.0).r / uNightGain.x, 1e-3), uNightGain.y);
  gAirglow = uAirglow * nightBoost;
  gMoonL = normalize(uMoonPos);
  {
    float alpha = degrees(acos(clamp(dot(uSunDir, -gMoonL), -1.0, 1.0)));     // lunar phase angle
    float dM = MOON_R / length(uMoonPos);
    gMoonE = 0.12 * dM * dM * pow(10.0, -0.4 * (0.026 * alpha + 4e-9 * pow(alpha, 4.0))) * uMoonGain * nightBoost;
  }

  // Geometry and texture gradients are evaluated in uniform control flow, so that
  // derivative-based filtering stays valid on silhouette pixels.
  vec3 closest = ro - rd * dot(ro, rd);
  vec2 tG = raySphere(ro, rd, R_GROUND);
  bool hitG = tG.x > 0.0 && tG.y >= tG.x;
  vec3 nG = normalize(hitG ? ro + rd * tG.x : closest);
  vec2 tC = raySphere(ro, rd, R_CLOUD);
  bool shellC = tC.x > 0.0 && tC.y >= tC.x;
  vec2 tTop = raySphere(ro, rd, R_GROUND + CLOUD_CEIL);
  bool hitC = uCloudsOn > 0.5 && tTop.y > 0.0 && tTop.y >= tTop.x;
  vec3 nC = normalize(shellC ? ro + rd * tC.x : closest);
  vec2 uvG = geoUV(nG, uEarthRot);
  vec2 uvC = geoUV(nC, uEarthRot + uCloudRot);
  vec4 gG = uvGrad(uvG);
  vec4 gC = uvGrad(uvC);
  vec3 mo = ro - uMoonPos;
  vec2 tM = raySphere(mo, rd, MOON_R);
  bool hitM = tM.x > 0.0 && tM.y >= tM.x;
  vec3 nM = normalize(hitM ? mo + rd * tM.x : mo - rd * dot(mo, rd));
  vec2 uvM = moonUV(nM);
  vec4 gM = uvGrad(uvM);

  // Anything beyond the planet: the solar disc and the Moon.
  vec3 far = vec3(0.0);
  float farT = 1.0;
  if (!hitG) {
    far = sunDisk(rd);
    if (hitM) { far += shadeMoon(nM, uvM, gM, rd); farT = 0.0; }
  }

  vec2 tA = raySphere(ro, rd, R_TOP);
  if (tA.y < tA.x || tA.y <= 0.0) {
    gl_FragColor = vec4(far, farT);
    return;
  }

  float cosV = dot(rd, L);
  float phR = phaseRayleigh(cosV), phM = phaseMie(cosV);
  float t0 = max(tA.x, 0.0);
  vec3 p0 = ro + rd * t0;                          // rebase at the atmosphere entry
  float tEnd = (hitG ? tG.x : tA.y) - t0;
  float tCl = tEnd;

  // ── Clouds (volumetric) ──
  vec3 cloudRad = vec3(0.0);
  float cloudT = 1.0;
  if (hitC) {
    // per-ray sampling state: map LOD and 1 km tile readiness from the mid-level shell
    gCloudLod = max(gradLod(gC, uCloudSize), 0.0);
    gCloudReady = 0.0; gCloudDetLod = 0.0;
    {
      vec2 t, tuv; vec4 tg; float tl;
      float wd = detWindow(uCloudDetWin, 8.0, uvC, gC, t, tuv, tg, tl);
      if (wd > 0.0) { gCloudReady = readyCloud(t, uCloudDetWin) * (1.0 - smoothstep(1.0, 2.0, tl)); gCloudDetLod = max(tl, 0.0); }
    }
    float rot = uEarthRot + uCloudRot;
    gRotC = cos(rot); gRotS = sin(rot);
    gCloudFoot = (shellC ? tC.x : length(ro)) * uPixelAngle;
    // slab segment: from entering the cloud ceiling to the cloud floor / ground / exit
    float tIn = max(tTop.x, 0.0);
    vec2 tBot = raySphere(ro, rd, R_GROUND + CLOUD_BOTTOM);
    float tOut = (tBot.x > 0.0 && tBot.y >= tBot.x) ? tBot.x : tTop.y;
    if (hitG) tOut = min(tOut, tG.x);
    float tFirst;
    cloudRad = marchClouds(ro, rd, L, tIn, tOut, cloudT, tFirst);
    tCl = clamp(tFirst - t0, 0.0, tEnd);
    // moonlight on the cloud deck (night side), as an albedo-like term
    vec3 nMid = normalize(ro + rd * tFirst);
    float muM = dot(nMid, gMoonL);
    if (muM > 0.0) cloudRad += (1.0 - cloudT) * 0.8 / PI * transmittance(R_CLOUD, muM) * muM * gMoonE;
    if (cloudT > 0.995) { hitC = false; tCl = tEnd; }
  }

  // ── Surface ──
  vec3 groundRad = vec3(0.0);
  if (hitG) {
    vec3 n = nG;
    vec3 pg = n * R_GROUND;
    vec3 pb = bodyFrame(n, uEarthRot) * R_GROUND;     // procedural detail rides with the surface
    float footG = tG.x * uPixelAngle / sqrt(max(dot(n, -rd), 0.05));
    float lodG = gradLod(gG, uAlbedoSize);
    // Light that reaches the eye through cloud is mostly diffusely scattered: blur what's under it.
    float veilW = hitC ? smoothstep(0.05, 0.7, cloudT) : 1.0;
    vec4 alb = textureGrad(uAlbedo, uvG, gG.xy, gG.zw);
    float li = textureGrad(uLights, uvG, gG.xy, gG.zw).r;
    // Blend in streamed detail, coarse to fine; each finer level overrides where it's loaded.
    float detLod = lodG;
    #define DETAIL_LEVEL(I, READY) { vec2 t, tuv; vec4 tg; float tl; \
      float wd = detWindow(uDetWin[I], DET_WINDOW, uvG, gG, t, tuv, tg, tl); \
      if (wd > 0.0) wd *= READY(t, uDetWin[I]); \
      if (wd > 0.0) { alb = mix(alb, textureGrad(uDetA, vec3(tuv, float(I)), tg.xy, tg.zw), wd); \
                      li = mix(li, textureGrad(uDetL, vec3(tuv, float(I)), tg.xy, tg.zw).r, wd); \
                      detLod = mix(detLod, tl, wd); } }
    DETAIL_LEVEL(0, readySurf0)
    DETAIL_LEVEL(1, readySurf1)
    DETAIL_LEVEL(2, readySurf2)
    vec3 albedo = alb.rgb;
    float water = alb.a;
    if (veilW < 0.98) albedo = mix(textureLod(uAlbedo, uvG, lodG + 4.0).rgb, albedo, veilW);
    // Sea ice is bright in every channel: keep it out of the water mask (no glint, no tint).
    water *= 1.0 - smoothstep(0.15, 0.45, min(albedo.r, min(albedo.g, albedo.b)));
    // Blue Marble's open ocean is ~3.5× darker than clear-water reflectance (~0.002, 0.006,
    // 0.025 linear): lift dark open water only, so shallow-bank turquoise stays as imaged.
    float deep = 1.0 - smoothstep(0.012, 0.05, max(albedo.g, albedo.b));
    albedo *= mix(vec3(1.0), vec3(3.3, 4.0, 3.6), water * deep);
    float detail = clamp(-detLod * 0.5, 0.0, 1.0);
    if (detail > 0.0) albedo *= 1.0 + (fbm(pb * 0.6, footG * 0.6) - 0.5) * 0.35 * detail * (1.0 - water);

    vec3 east = normalize(vec3(n.z, 0.0, -n.x) + vec3(0.0, 0.0, 1e-5));
    vec3 north = cross(n, east);
    vec3 nm = textureGrad(uNormalTex, uvG, gG.xy, gG.zw).xyz * 2.0 - 1.0;   // R = east, G = south
    vec3 ns = normalize(n + NORMAL_STRENGTH * (1.0 - water) * (nm.x * east - nm.y * north));

    float mu0 = dot(n, L);
    vec3 Tsun = sunTransmittance(R_GROUND, mu0);

    // Cloud shadow: follow the sun ray up to the cloud shell.
    float shTdir = 1.0, shR = 0.0;
    if (uCloudsOn > 0.5 && mu0 > -0.05) {
      float b = dot(pg, L);
      float tS = -b + sqrt(max(b * b + R_CLOUD * R_CLOUD - R_GROUND * R_GROUND, 0.0));
      vec3 ps = normalize(pg + L * tS);
      float ds = textureLod(uCloudTex, geoUV(ps, uEarthRot + uCloudRot), gradLod(gG, uCloudSize) + 1.0).r;
      float tauS = cloudTau(ds);
      shTdir = exp(-tauS / max(mu0, 0.08));
      shR = cloudReflectance(tauS, mu0);
    }
    vec3 Ebeam = Tsun * shTdir;                                          // direct sun, normal incidence
    vec3 Ehemi = Tsun * max(mu0, 0.0) * max(1.0 - shR - shTdir, 0.0)    // sun diffused through cloud
               + skyIrradiance(mu0) * (1.0 - 0.5 * shR);                  // blue sky

    vec3 land = albedo / PI * (Ebeam * max(dot(ns, L), 0.0) + Ehemi);

    // Ocean: dark water body + Fresnel sky reflection + GGX sun glint. Roughness from
    // Cox–Munk (σ² ≈ 0.003 + 0.00512·wind): ~0.2 for 5–10 m/s, varying with wind fields.
    vec3 V = -rd;
    float NoV = max(dot(n, V), 1e-3);
    float Fv = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
    // Wind fields (~200 km, ~30 km) plus ~5–15 km slicks that show up in close-range glint.
    float rough = 0.07 + 0.09 * vnoise(pb * 0.0045) + 0.04 * mix(0.5, vnoise(pb * 0.03), octW(footG * 0.03));
    // Wind-aligned slicks and wind rows: calm streaks a few km wide, tens of km long, that
    // give real glint its streaky texture. Stretched along a slowly turning wind field.
    {
      vec3 nb = pb / R_GROUND;
      vec3 eB = normalize(vec3(nb.z, 0.0, -nb.x) + vec3(0.0, 0.0, 1e-5));
      vec3 nB = cross(nb, eB);
      float wa = 6.2832 * vnoise(pb * 0.0015 + 3.0);
      vec3 across = cos(wa) * nB - sin(wa) * eB;
      vec3 pw = pb * 0.03 + across * dot(pb, across) * 0.5;      // ~17× finer across the wind
      float footW = footG * 0.33;
      float sl = mix(0.5, vnoise(pw), octW(footW)) * 0.65 + mix(0.5, vnoise(pw * 2.1 + 5.0), octW(footW * 2.1)) * 0.35;
      rough *= mix(1.0, 0.22, smoothstep(0.56, 0.66, sl));       // slicks: much smoother water
      rough *= mix(1.0, 1.5, smoothstep(0.42, 0.28, sl));        // rougher wind rows between
    }
    if (detail > 0.0) rough *= mix(1.0, 0.55 + 0.9 * fbm2(pb * vec3(0.07, 0.18, 0.07), footG * 0.18), detail);
    vec3 H = normalize(L + V);
    float NoL = max(mu0, 0.0), NoH = max(dot(n, H), 0.0), VoH = max(dot(V, H), 0.0);
    float a2 = rough * rough;
    float dd = NoH * NoH * (a2 - 1.0) + 1.0;
    float D = a2 / (PI * dd * dd);
    float Vis = 0.5 / (NoL * sqrt(NoV * NoV * (1.0 - a2) + a2) + NoV * sqrt(NoL * NoL * (1.0 - a2) + a2) + 1e-5);
    float F = 0.02 + 0.98 * pow(1.0 - VoH, 5.0);
    vec3 glint = Ebeam * (D * Vis * F * NoL) * veilW;
    vec3 sea = albedo / PI * (Ebeam * NoL + Ehemi) * (1.0 - Fv)
             + Fv * skyIrradiance(mu0) / PI * 1.5
             + glint;

    vec3 surf = mix(land, sea, water);

    // Moonlight on the ground, and a moon glint on the water.
    float muMg = dot(n, gMoonL);
    if (muMg > 0.0 && gMoonE > 1e-6) {
      vec3 Em = transmittance(R_GROUND, muMg) * gMoonE;
      vec3 Hm = normalize(gMoonL + V);
      float NoHm = max(dot(n, Hm), 0.0);
      float ddm = NoHm * NoHm * (a2 - 1.0) + 1.0;
      float specM = a2 / (PI * ddm * ddm) * 0.25 / max(NoV, 0.05) * (0.02 + 0.98 * pow(1.0 - max(dot(V, Hm), 0.0), 5.0));
      surf += albedo / PI * Em * max(dot(ns, gMoonL), 0.0) + water * Em * specM * veilW;
    }

    // City lights switch on after sunset; through cloud they bloom into soft glows.
    if (veilW < 0.98) li = mix(textureLod(uLights, uvG, lodG + 3.5).r, li, veilW);
    float on = smoothstep(0.02, -0.12, mu0);
    // Magnified, the ~5 km light texels break up into bright cores and road-lit clumps.
    if (detail > 0.0) {
      float sp = vnoise(pb * 0.9) * 0.5 + vnoise(pb * 2.6 + 3.0) * 0.5;
      li *= mix(1.0, 0.4 + 0.6 * sp * sp / 0.3, detail);
    }
    // Sodium orange in the suburbs, whiter LED/metal-halide cores downtown.
    vec3 lightCol = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.74, 0.42), smoothstep(0.5, 1.0, li));
    surf += uLightsGain * lightCol * pow(li, 2.2) * on;

    groundRad = surf;
  }

  // ── Atmosphere + composite ──
  vec3 SA = vec3(0.0), TA = vec3(1.0);
  float lenA = tCl;
  int nA = int(clamp(uSteps * (0.45 + lenA / 1400.0), 6.0, 32.0));
  if (hitG || hitC) {
    integrateAtmosphere(p0, rd, 0.0, tCl, nA, 1.0, phR, phM, SA, TA);
  } else {
    // Limb ray: samples packed toward the tangent point from both sides.
    float tMid = clamp(-dot(p0, rd), 0.0, tEnd);
    int nH = max(nA / 2 + 2, 6);
    integrateAtmosphere(p0, rd, 0.0, tMid, nH, 1.0, phR, phM, SA, TA);
    integrateAtmosphere(p0, rd, tMid, tEnd, nH, -1.0, phR, phM, SA, TA);
  }

  vec3 surfRad = hitG ? groundRad : far;
  vec3 col;
  float bgT;
  if (hitC) {
    vec3 SB = vec3(0.0), TB = vec3(1.0);
    int nB = int(clamp(uSteps * 0.4, 4.0, 12.0));
    integrateAtmosphere(p0, rd, tCl, tEnd, nB, hitG ? 1.0 : 0.0, phR, phM, SB, TB);
    col = SA + TA * (cloudRad + cloudT * (SB + TB * surfRad));
    bgT = hitG ? 0.0 : dot(TA * TB, vec3(1.0 / 3.0)) * cloudT * farT;
  } else {
    col = SA + TA * surfRad;
    bgT = hitG ? 0.0 : dot(TA, vec3(1.0 / 3.0)) * farT;
  }
  gl_FragColor = vec4(col, bgT);
}`;

// ─── Stars: point sources with a Gaussian optical PSF, flux-normalised ──────
export const STARS_VERT = /* glsl */ `
attribute vec3 tint;
attribute float flux;
uniform float uFluxScale;
uniform float uPointSize;
uniform sampler2D uExposure;
uniform float uExposureRef;
uniform float uExposurePow;
varying vec3 vCol;
void main() {
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 0.0);   // at infinity: no parallax
  clip.z = clip.w * 0.9999;
  gl_Position = clip;
  gl_PointSize = uPointSize;
  float e = textureLod(uExposure, vec2(0.5), 0.0).r;
  vCol = tint * flux * uFluxScale * pow(max(e / uExposureRef, 1e-3), uExposurePow);
}`;

export const STARS_FRAG = /* glsl */ `
uniform float uPointSize;
uniform float uSigma;
varying vec3 vCol;
void main() {
  vec2 d = (gl_PointCoord - 0.5) * uPointSize;
  float g = exp(-dot(d, d) / (2.0 * uSigma * uSigma)) / (6.2831853 * uSigma * uSigma);
  gl_FragColor = vec4(vCol * g, 1.0);
}`;

// ─── Post: bloom as an optical PSF (energy-conserving, no threshold) ────────
// Call of Duty: Advanced Warfare downsample (13 taps) / tent upsample chain.
export const DOWNSAMPLE_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 s(vec2 o) { return texture(uSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0.0)) * 0.125
    + (s(vec2(-2, 2)) + s(vec2(2, 2)) + s(vec2(-2, -2)) + s(vec2(2, -2))) * 0.03125
    + (s(vec2(0, 2)) + s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2))) * 0.0625
    + (s(vec2(-1, 1)) + s(vec2(1, 1)) + s(vec2(-1, -1)) + s(vec2(1, -1))) * 0.125;
  gl_FragColor = vec4(c, 1.0);
}`;

export const UPSAMPLE_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uWeight;
varying vec2 vUv;
vec3 s(vec2 o) { return texture(uSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0.0)) * 4.0
    + (s(vec2(0, 1)) + s(vec2(1, 0)) + s(vec2(0, -1)) + s(vec2(-1, 0))) * 2.0
    + (s(vec2(1, 1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(-1, -1)));
  gl_FragColor = vec4(c * (uWeight / 16.0), 1.0);
}`;

// Camera metering: highlight-weighted (power-3 mean) centre-weighted luminance of a
// small bloom mip, so black space doesn't drive the exposure; exponential adaptation.
// Samples clip just above bright cloud radiance so the solar disc counts as a highlight,
// not as something to expose for (matrix metering behaves the same way).
export const EXPOSURE_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2D uPrev;
uniform float uDt;
uniform float uReset;
uniform float uHold;
uniform float uKey;
uniform vec2 uRange;
uniform float uDayFloor;      // daylight scenes: shot at near-fixed manual exposure
void main() {
  float sumW = 0.0, sumP = 0.0;
  for (int y = 0; y < 12; y++) {
    for (int x = 0; x < 16; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / vec2(16.0, 12.0);
      float l = min(dot(texture(uSrc, uv).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.12);
      vec2 d = uv - 0.5;
      float w = exp(-dot(d, d) * 2.5);
      sumP += w * l * l * l;
      sumW += w;
    }
  }
  float m = max(pow(sumP / sumW, 1.0 / 3.0), uDayFloor);
  float target = clamp(uKey / max(m, 1e-7), uRange.x, uRange.y);
  float prev = texture(uPrev, vec2(0.5)).r;
  float lp = log2(max(prev, 1e-6)), lt = log2(target);
  float rate = lt < lp ? 2.5 : 0.9;
  float e = uReset > 0.5 ? target : uHold > 0.5 ? prev : exp2(mix(lp, lt, 1.0 - exp(-uDt * rate)));
  gl_FragColor = vec4(e, 0.0, 0.0, 1.0);
}`;

// Final: the camera. Everything a real lens + window + sensor adds to the image, in order:
//   window/lens  barrel distortion, field-curvature softness toward the corners, lateral CA,
//                faint double images from the Cupola's parallel panes
//   grime        a faint haze from the local scene light; under the Sun, a broad veiling
//                glow that out-of-focus smears only modulate softly, plus faint fine rays
//                from wipe scratches
//   aperture     7-blade diffraction starburst (14 spikes), wavelength-scaled → colour fringes
//   reflections  large, very soft ghosts along the Sun–centre axis, tinted by the coatings
//   sensor       cos⁴ + mechanical vignetting, dust shadows, ISO-dependent shot/read noise,
//                a few hot pixels in long exposures
//   output       AgX, picture profile, dither
// Flare terms are in scene radiance per unit solar illuminance (E_sun · fraction / solid angle),
// so they hold their brightness relative to the planet at any zoom.
export const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uHDR;
uniform sampler2D uBloom;
uniform sampler2D uExposure;
uniform sampler2D uDirt;          // r grime, g sensor dust, b large greasy patches, a scratch angle
uniform vec2 uDirtScale;          // screen → square dirt texture (cover fit)
uniform float uBloomStrength;
uniform float uBloomNorm;
uniform float uTime;
uniform vec2 uTanHalf;
uniform vec2 uLook;               // AgX look (power, saturation) — a camera picture profile
uniform vec2 uTexel;              // 1 / HDR size
uniform vec3 uSun;                // xy: Sun in screen uv (may be off-screen), z: visible illuminance
uniform vec4 uOptics;             // CA, distortion, edge softness, pane-ghost strength
uniform vec4 uGrime;              // haze, sun scatter, streaks, sensor dust
uniform vec3 uFlare;              // starburst, ghosts, iridescence
uniform float uGrimeSun;          // how strongly grime shows when the Sun lights it
uniform float uGrimeScene;        // … and when bright parts of the scene light it
uniform vec2 uNoise;              // (day-side reference exposure, read-noise floor)
varying vec2 vUv;

const float PI = 3.14159265359;
const vec3 LAMBDA = vec3(611.0, 549.0, 464.0) / 549.0;     // channel wavelengths, relative

// AgX (Sobotka), Filament/three.js fit.
vec3 agxContrast(vec3 x) {
  vec3 x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 agx(vec3 c) {
  const mat3 toRec2020 = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956);
  const mat3 fromRec2020 = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
  const mat3 inset = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995,
                          0.0951212405381588, 0.761241990602591, 0.0767994186031903,
                          0.0482516061458583, 0.101439036467562, 0.811302368396859);
  const mat3 outset = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826,
                           -0.11060664309660323, 1.157823702216272, -0.11060664309660294,
                           -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
  const float minEv = -12.47393, maxEv = 4.026069;
  c = inset * (toRec2020 * c);
  c = clamp((log2(max(c, 1e-10)) - minEv) / (maxEv - minEv), 0.0, 1.0);
  c = agxContrast(c);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = pow(max(c, 0.0), vec3(uLook.x));
  c = luma + uLook.y * (c - luma);
  c = outset * c;
  c = pow(max(c, 0.0), vec3(2.2));
  return clamp(fromRec2020 * c, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
// Grime density, slightly out of focus; off != 0 samples red/blue displaced (dispersion).
vec3 grimeRGB(vec2 uv, vec2 off) {
  return vec3(textureLod(uDirt, uv + off, 1.2).r, textureLod(uDirt, uv, 1.2).r, textureLod(uDirt, uv - off, 1.2).r);
}
// Forward-scattering lobe of grime (normalised 2-D Lorentzian, wavelength-scaled angle).
vec3 lobeG(vec3 thl) {
  const float WG = 0.14;
  return 1.0 / (2.0 * PI * WG * WG) * pow(1.0 + thl * thl / (WG * WG), vec3(-1.5)) / (LAMBDA * LAMBDA);
}
float gauss(vec2 seed) {           // ≈ N(0, 1)
  return (hash12(seed) + hash12(seed + 1.7) + hash12(seed + 3.1) + hash12(seed + 5.9) - 2.0) * 1.732;
}

// Gaussian noise interpolated between pixel centres: the ~2 px correlation demosaicing leaves.
float demosaicNoise(vec2 p, vec2 seed) {
  vec2 i = floor(p * 0.45), f = fract(p * 0.45);
  f = f * f * (3.0 - 2.0 * f);
  float a = gauss(i + seed), b = gauss(i + vec2(1, 0) + seed);
  float c = gauss(i + vec2(0, 1) + seed), d = gauss(i + vec2(1, 1) + seed);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) * 1.6;      // restore variance lost to blending
}


// Field curvature: the image softens toward the corners.
vec3 tap(vec2 uv, float r) {
  if (r < 0.35) return texture(uHDR, uv).rgb;
  vec2 o = uTexel * r;
  return (texture(uHDR, uv).rgb * 2.0 + texture(uHDR, uv + vec2(o.x, o.y)).rgb + texture(uHDR, uv + vec2(-o.x, o.y)).rgb
        + texture(uHDR, uv + vec2(o.x, -o.y)).rgb + texture(uHDR, uv - o).rgb) / 6.0;
}

void main() {
  vec2 aspect = vec2(uTanHalf.x / uTanHalf.y, 1.0);
  float angPerUnit = 2.0 * uTanHalf.y;                 // radians per screen-height unit
  float omega = angPerUnit * angPerUnit;               // sr per (screen-height unit)²

  // ── Lens geometry: mild barrel distortion, scaled so the corners stay in frame.
  vec2 q = vUv - 0.5;
  float r2 = dot(q * aspect, q * aspect) / dot(0.5 * aspect, 0.5 * aspect);   // 0 centre, 1 corner
  vec2 qd = q * (1.0 + uOptics.y * r2) / (1.0 + uOptics.y);
  vec2 uv = 0.5 + qd;
  float soft = uOptics.z * r2 * r2;

  // Lateral CA: red imaged larger than blue, growing with field angle.
  vec3 hdr = vec3(tap(0.5 + qd * (1.0 + uOptics.x * r2), soft).r,
                  tap(uv, soft).g,
                  tap(0.5 + qd * (1.0 - uOptics.x * r2), soft * 1.2).b);
  // The Cupola stacks four panes: each parallel pair adds a faint, slightly shifted copy.
  hdr += uOptics.w * (texture(uHDR, uv + vec2(0.0031, -0.0052)).rgb * vec3(0.85, 1.0, 1.1)
                    + 0.4 * texture(uHDR, uv + vec2(0.0068, -0.0109)).rgb * vec3(1.1, 0.95, 0.85));

  vec3 glare = texture(uBloom, uv).rgb * uBloomNorm;
  vec3 c = mix(hdr, glare, uBloomStrength);

  vec4 dirt = textureLod(uDirt, 0.5 + q * uDirtScale, 0.0);

  // Window grime, far out of focus. Grime this far from focus doesn't image as shapes: it
  // spreads every bright source into a broad veil over the whole frame (a wider, heavier
  // PSF tail). The smears only vary that veil gently (±20%) across the glass — they are
  // never seen as objects of their own.
  float smudge = smoothstep(0.02, 0.8, textureLod(uDirt, 0.5 + q * uDirtScale, 5.0).b);
  c += glare * uGrime.x * 0.12 * (0.8 + 0.4 * smudge);
  // Bright cloud, ice and the limb light the grime too: it shows faintly against them.
  vec2 gq = 0.5 + q * uDirtScale;
  c += glare * grimeRGB(gq, vec2(0.0)) * uGrimeScene;

  // ── Sun-driven flare (only when the Sun is up in or near the field) ──
  float E = uSun.z;
  if (E > 0.0) {
    vec2 s = (vUv - 0.5) * aspect;                     // screen-height units, centred
    vec2 sunS = (uSun.xy - 0.5) * aspect;
    vec2 d = s - sunS;
    float th = length(d) * angPerUnit;                 // angle from the Sun, radians

    // Window grime. Sunlight reaches the lens through one pupil-sized patch of glass, and
    // the grime in that patch scatters it: the patch sets the glare's strength and shape.
    // As the Sun moves in the frame the patch slides over the glass, so the glare morphs
    // with it. Scattering angles grow with wavelength — red spreads further than blue —
    // which gives a dirty window's warm outer fringe and faint coloured corona.
    vec2 patchUV = 0.5 + (uSun.xy - 0.5) * uDirtScale;
    float load = 0.4 + 1.2 * textureLod(uDirt, patchUV, 4.0).r;
    vec2 dir = d / max(length(d), 1e-6);
    // Irregular angular lobes (the smears' scattering pattern), smooth in angle and radius,
    // reseeded by where the patch sits on the glass.
    float lobes = vnoise2(dir * 2.2 + patchUV * 9.0) * 0.6 + vnoise2(dir * 5.0 + patchUV * 17.0 + 3.1) * 0.4;
    lobes = mix(lobes, vnoise2(dir * 3.0 + th * 25.0 + patchUV * 5.0), 0.35);
    vec3 thl = th / LAMBDA;
    const float W1 = 0.10, W2 = 0.022;
    vec3 lobe = (0.7 / (2.0 * PI * W1 * W1) * pow(1.0 + thl * thl / (W1 * W1), vec3(-1.5))
               + 0.3 / (2.0 * PI * W2 * W2) * pow(1.0 + thl * thl / (W2 * W2), vec3(-1.5))) / (LAMBDA * LAMBDA);
    c += E * uGrime.y * load * lobe * (0.6 + 0.8 * lobes) * vec3(0.9, 0.97, 1.08);

    // The grime itself, lit by the Sun: each smear, print, wipe mark and speck scatters the
    // sunlight falling on it forward into the lens, so it shows as a faint luminous shape —
    // brightest toward the Sun, gone a few tens of degrees away. Slightly defocused, and
    // sampled a little toward / away from the Sun per channel: scattering spreads red
    // further than blue, so edges pick up a dispersion fringe that follows the Sun.
    vec3 grimeLit = E * uGrime.y * lobeG(thl) * grimeRGB(gq, -dir * 0.005 * uDirtScale);
    c += grimeLit * uGrimeSun;

    // Corona: grime particles of similar size (~20 µm) diffract into faint coloured rings.
    // Broken up like real grime: particle sizes vary across the glass, so the ring radius
    // and strength wander with angle; in places it vanishes.
    float rj = vnoise2(dir * 4.0 + patchUV * 13.0 + 5.0);
    vec3 xr = th * (0.82 + 0.36 * rj) / (0.034 * LAMBDA);
    vec3 ring = exp(-pow((xr - 1.0) / 0.25, vec3(2.0))) + 0.35 * exp(-pow((xr - 1.85) / 0.22, vec3(2.0)));
    float ringAmt = smoothstep(0.3, 0.8, vnoise2(dir * 3.0 + patchUV * 7.0 + 11.0));
    c += E * uGrime.y * 0.05 * load * ringAmt * ring / 0.0032;

    // Diffraction streaks from wipe scratches: light is thrown perpendicular to the
    // scratch direction, through the Sun. Read the scratch angle near the Sun's image on
    // the glass; first-order spectra sit further out for longer wavelengths.
    vec4 sd = textureLod(uDirt, 0.5 + (uSun.xy - 0.5) * uDirtScale, 5.0);
    for (int k = 0; k < 2; k++) {
      float a = sd.a * PI + 1.5707963 + (k == 0 ? 0.0 : 1.05);
      float wk = k == 0 ? 1.0 : 0.45;
      vec2 sdir = vec2(cos(a), sin(a));
      float along = abs(dot(d, sdir)) * angPerUnit;
      float perp = abs(dot(d, vec2(-sdir.y, sdir.x))) * angPerUnit;
      const float SW = 0.0016, SL = 0.06, ORDER1 = 0.11;
      float sw = SW * (1.0 + along / 0.04);             // streaks fan out with distance
      float core = exp(-perp * perp / (sw * sw)) / (sw * SL) * pow(1.0 + along / SL, -1.3);
      vec3 spec = 1.0 + 2.2 * exp(-pow((along / (ORDER1 * LAMBDA) - 1.0) / 0.22, vec3(2.0)))
                      + 0.9 * exp(-pow((along / (2.0 * ORDER1 * LAMBDA) - 1.0) / 0.15, vec3(2.0)));
      c += E * uGrime.z * wk * (0.3 + sd.r) * core * spec;
    }

    // Aperture starburst: 7 blades → 14 spikes; each wavelength's pattern scales with λ.
    float phi = atan(d.y, d.x) + 0.21;
    vec3 thc = th / LAMBDA;
    float off = abs(mod(phi, PI / 7.0) - PI / 14.0);
    float SPW = 0.0011;
    vec3 perpS = thc * sin(PI / 14.0 - off);
    const float T0 = 0.0045;
    vec3 spike = exp(-perpS * perpS / (SPW * SPW)) * pow(T0 / (thc + T0), vec3(3.0)) / (T0 * SPW);
    c += E * uFlare.x * spike;

    // Ghosts: inter-reflections image the aperture along the Sun–centre axis.
    const int NG = 4;
    float gk[9] = float[9](-0.32, -0.55, -0.85, -1.15, -1.6, 0.42, 0.18, -2.1, -0.08);
    float gr[9] = float[9](0.12, 0.22, 0.08, 0.34, 0.16, 0.25, 0.06, 0.45, 0.05);
    vec3 gt[9] = vec3[9](vec3(0.55, 1.0, 0.6), vec3(1.0, 0.65, 0.35), vec3(0.6, 0.8, 1.0),
                         vec3(0.5, 0.95, 0.55), vec3(1.0, 0.7, 0.45), vec3(1.0, 0.6, 0.5),
                         vec3(0.7, 0.6, 1.0), vec3(0.55, 0.9, 0.8), vec3(1.0, 0.95, 0.7));
    for (int i = 0; i < NG; i++) {
      vec3 g;
      for (int ch = 0; ch < 3; ch++) {
        vec2 gc = sunS * (gk[i] * (1.0 + 0.025 * (float(ch) - 1.0)));   // dispersion along the axis
        // Defocused far from any image plane: a very soft disc, no polygon edge or rim.
        g[ch] = 1.0 - smoothstep(0.1, 1.0, length(s - gc) / gr[i]);
      }
      c += E * uFlare.y * gt[i] * g / (PI * gr[i] * gr[i] * omega);
    }
  }

  // Sensor dust: soft shadows, clearest over bright, even areas.
  c *= 1.0 - dirt.g * uGrime.w;

  // ── Exposure and sensor ──
  float ev = texture(uExposure, vec2(0.5)).r;
  c *= ev;
  vec2 tp = (vUv * 2.0 - 1.0) * uTanHalf;
  float cos2 = 1.0 / (1.0 + dot(tp, tp));
  c *= cos2 * cos2;                                   // natural cos⁴ falloff
  c *= 1.0 - 0.3 * smoothstep(0.6, 1.0, r2);          // mechanical vignetting

  // Photon shot noise (∝ √signal) and read noise, both scaled by ISO gain.
  vec2 seed = gl_FragCoord.xy + fract(uTime * 13.37) * 311.0;
  // Demosaicing correlates the noise over ~2 px, and the in-camera JPEG smooths chroma into
  // faint low-frequency blotches: luminance grain on top of slow colour mottle.
  vec2 fseed = vec2(fract(uTime * 13.37), fract(uTime * 7.31)) * 997.0;
  float nl = demosaicNoise(gl_FragCoord.xy, fseed);
  vec3 nc = vec3(demosaicNoise(gl_FragCoord.xy * 0.25, fseed + 23.0),
                 0.0,
                 demosaicNoise(gl_FragCoord.xy * 0.25, fseed + 47.0));
  // In-camera noise reduction keeps high-ISO frames soft and mostly grey: noise grows with
  // the square root of the gain, and chroma is reduced to a faint mottle.
  // ISO gain: the metered exposure relative to a day-side frame (computed here on the GPU —
  // reading the exposure back to the CPU would stall the pipeline).
  float iso = max(1.0, ev / uNoise.x);
  float g = sqrt(iso);
  vec3 sigma = sqrt(max(c, 0.0) * 0.00008 * g) + uNoise.y * g;
  c = max(c + sigma * (nl + 0.12 * vec3(nc.x, -0.5 * (nc.x + nc.z), nc.z)), 0.0);

  c = toSRGB(agx(c));
  // Hot pixels: fixed in position, only showing in long, high-gain exposures.
  float hp = hash12(floor(gl_FragCoord.xy) * 1.31);
  if (hp > 0.99996) c += vec3(hash12(gl_FragCoord.xy), 0.5, hash12(gl_FragCoord.yx)) * 0.25 * clamp(iso / 8.0 - 0.2, 0.0, 1.0);
  // A whisper of veiling glare: ISS frames keep space essentially black.
  c = c * 0.996 + vec3(0.002, 0.0025, 0.003);
  c += (hash12(seed + 71.3) + hash12(seed + 19.1) - 1.0) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;
