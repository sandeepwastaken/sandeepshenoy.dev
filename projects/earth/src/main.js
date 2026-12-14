import * as THREE from 'three';
import { OrbitalCamera } from './camera.js?v=27f955ee51';
import { gmst, sunEquatorial, moonEquatorial, equatorialToWorld } from './astro.js?v=d9dca2bd60';
import { createStars } from './stars.js?v=b54adf3c7e';
import { LENS_DIRT_FRAG } from './lensdirt.js?v=b43f97ca9b';
import { DetailStreamer, SURFACE_WINDOW, CLOUD_WINDOW } from './detail.js?v=01de0cd8ed';
import { createCloudNoise } from './noise3d.js?v=028e5e1109';
import * as GLSL from './shaders.js?v=2e472b4778';

// Scene unit = one Earth radius; the planet shader works in km.
const KM_PER_UNIT = 6371;
// Uniform-disc radiance for unit solar illuminance, normalised for limb darkening (u ≈ 0.6).
const SUN_RADIANCE = 1 / (Math.PI * 0.004653 * 0.004653 * 0.8);
// Real-world rates: clouds drift ~3% of Earth's surface speed (10–30 m/s winds).
const TIMELAPSE = 300;
const CLOUD_DRIFT = 0.03;
// City lights are ~10⁵× dimmer than daylight in reality; this keeps them a few stops
// under the day side so they appear with exposure, as in long ISS night exposures.
const LIGHTS_GAIN = 0.018;
// Moonlight gets the same long-exposure compression as the city lights: a full Moon lights
// clouds to roughly what an ISS night frame (ISO 12800+, ~1/4 s) shows.
const MOON_GAIN = 45;
const AIRGLOW = 0.6e-8;          // × (E/E_day)^1.8 → ~0.6e-6 per km at night-side exposure
// The metered exposure spans ~12× (day → night side) where a real camera spans ~10⁵×
// (1/1000 s f/8 → 1/10 s f/1.4 ISO 6400). Stars therefore get an extra (E/E_day)^1.8 on
// top of the shared exposure: day-side frames keep a black sky with only Sirius-class
// stars, night-side frames reach roughly magnitude 6.5–7 like a long ISS exposure.
const STAR_GAIN = 14;
const STAR_EXPOSURE_POW = 1.8;
const DAY_EXPOSURE = 7;
// Lens PSF: fraction of energy scattered out of the core, and the per-octave falloff of
// the halo (0.5 → intensity ∝ θ⁻³, typical of measured veiling-glare tails).
const BLOOM_STRENGTH = 0.025;
const BLOOM_FALLOFF = 0.5;
// The camera's imperfections (see COMPOSITE_FRAG). Optics: lateral CA, barrel distortion,
// corner softness (px), Cupola pane double-image strength.
const OPTICS = [0.0015, 0.01, 0.6, 0.0];
// Grime: veil (fraction of local glare), Sun scatter (fraction of E_sun into the veiling lobe),
// scratch streaks, sensor-dust shadow depth.
const GRIME = [0.8, 0.0012, 3e-7, 0.04];
// Flare: starburst, per-ghost reflected fraction (~two coated surfaces), film iridescence.
// Matched to ISS frames shot into the Sun: a broad veiling glow, faint fine rays, and a few
// huge, very soft ghosts — no crisp aperture shapes, no visible smudge texture.
// Visible grime: lit by the Sun (× the veiling-lobe energy) and by the scene's own glare.
const GRIME_SUN = 6.0;
const GRIME_SCENE = 0.7;
const FLARE = [2e-7, 4e-5, 0.0];

const loadingEl = document.getElementById('loading');
const progressFill = document.getElementById('progress-fill');
const fpsEl = document.getElementById('fps');
const timeEl = document.getElementById('clock');

// ── Renderer & device tier ───────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({
  antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance',
});
if (!renderer.capabilities.isWebGL2) {
  loadingEl.querySelector('h1').textContent = 'WebGL 2 is required';
  throw new Error('WebGL2 unavailable');
}
renderer.autoClear = false;
renderer.setClearColor(0x000000, 1);
document.body.prepend(renderer.domElement);

const gl = renderer.getContext();
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const gpuName = (() => {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
})();
const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const weakGPU = /SwiftShader|llvmpipe|Mali|Adreno|PowerVR|Intel\(R\) (HD|UHD)/i.test(gpuName);
const highTier = renderer.capabilities.maxTextureSize >= 8192 && !mobile && !weakGPU
  && (navigator.deviceMemory ?? 8) >= 4;
const MAX_DPR = Math.min(window.devicePixelRatio || 1, 2);
// Start below full resolution on high-DPI screens (the volumetric clouds are per-pixel
// raymarched); adaptResolution then settles where frames hold ~60 fps.
let renderScale = highTier ? (MAX_DPR > 1.5 ? 0.7 : 1) : 0.6;

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.001, 100);
const rig = new OrbitalCamera(camera, renderer.domElement);

// ── Passes ───────────────────────────────────────────────────────────────────
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const fsCam = new THREE.Camera();

class Pass {
  constructor(fragmentShader, uniforms = {}, opts = {}) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: GLSL.FULLSCREEN_VERT, fragmentShader, uniforms,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...opts,
    });
    this.uniforms = this.material.uniforms;
    const mesh = new THREE.Mesh(fsGeo, this.material);
    mesh.frustumCulled = false;
    this.scene = new THREE.Scene().add(mesh);
  }
  render(target, clear = true) {
    renderer.setRenderTarget(target);
    if (clear) renderer.clear();
    renderer.render(this.scene, fsCam);
  }
}

const rtOpts = {
  type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
  minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
  wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
};
const makeRT = (w, h) => new THREE.WebGLRenderTarget(w, h, rtOpts);

// Atmosphere look-up tables, computed once on the GPU.
const transRT = makeRT(256, 64), msRT = makeRT(32, 32), irrRT = makeRT(64, 1);
new Pass(GLSL.TRANSMITTANCE_FRAG).render(transRT);
new Pass(GLSL.MULTISCAT_FRAG, { uTransLUT: { value: transRT.texture } }).render(msRT);
new Pass(GLSL.IRRADIANCE_FRAG, {
  uTransLUT: { value: transRT.texture }, uMSLUT: { value: msRT.texture },
}).render(irrRT);

function solidTexture(bytes, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array(bytes), 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

const planet = new Pass(GLSL.PLANET_FRAG, {
  uTransLUT: { value: transRT.texture }, uMSLUT: { value: msRT.texture }, uIrrLUT: { value: irrRT.texture },
  uCamPos: { value: new THREE.Vector3() }, uCamRot: { value: new THREE.Matrix3() },
  uInvProj: { value: new THREE.Matrix4() }, uPixelAngle: { value: 1e-3 },
  uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uSunRadiance: { value: SUN_RADIANCE },
  uEarthRot: { value: 0 }, uCloudRot: { value: 0 }, uCloudsOn: { value: 1 },
  uMoonPos: { value: new THREE.Vector3(0, 0, 384400) },
  uLightsGain: { value: LIGHTS_GAIN }, uMoonGain: { value: MOON_GAIN }, uAirglow: { value: AIRGLOW }, uSteps: { value: highTier ? 16 : 11 },
  uExposure: { value: null }, uNightGain: { value: new THREE.Vector2(DAY_EXPOSURE, STAR_EXPOSURE_POW) },
  uAlbedo: { value: solidTexture([60, 60, 60, 0], true) }, uCloudTex: { value: solidTexture([0, 0, 0, 255]) },
  uLights: { value: solidTexture([0, 0, 0, 255]) }, uNormalTex: { value: solidTexture([128, 128, 255, 255]) },
  uMoonTex: { value: solidTexture([150, 150, 150, 255], true) },
  uAlbedoSize: { value: new THREE.Vector2(1, 1) }, uCloudSize: { value: new THREE.Vector2(1, 1) },
  uDetA: { value: null }, uDetL: { value: null },
  uDetWin: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uDetOk: { value: new Float32Array(3 * SURFACE_WINDOW * SURFACE_WINDOW) },
  uCloudDet: { value: null }, uCloudDetWin: { value: new THREE.Vector4() },
  uNoise3: { value: createCloudNoise() },
  uCloudDetOk: { value: new Float32Array(CLOUD_WINDOW * CLOUD_WINDOW) },
}, {
  // rgb: radiance in front of the background; a: background transmittance.
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
});
const pu = planet.uniforms;

const stars = new THREE.Points(createStars(), new THREE.ShaderMaterial({
  vertexShader: GLSL.STARS_VERT, fragmentShader: GLSL.STARS_FRAG,
  uniforms: {
    uFluxScale: { value: 1 }, uPointSize: { value: 5 }, uSigma: { value: 0.8 },
    uExposure: { value: null }, uExposureRef: { value: DAY_EXPOSURE }, uExposurePow: { value: STAR_EXPOSURE_POW },
  },
  blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
}));
stars.frustumCulled = false;
const starScene = new THREE.Scene().add(stars);

const down = new Pass(GLSL.DOWNSAMPLE_FRAG, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
const up = new Pass(GLSL.UPSAMPLE_FRAG, {
  uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: BLOOM_FALLOFF },
}, { blending: THREE.AdditiveBlending });
const expRT = [makeRT(1, 1), makeRT(1, 1)];
const exposure = new Pass(GLSL.EXPOSURE_FRAG, {
  uSrc: { value: null }, uPrev: { value: null }, uDt: { value: 0 }, uReset: { value: 1 }, uHold: { value: 0 },
  uKey: { value: 0.45 }, uRange: { value: new THREE.Vector2(1.5, 90) }, uDayFloor: { value: 0 },
});
// Window/lens grime: generated once on the GPU, then mipmapped.
const dirtRT = new THREE.WebGLRenderTarget(highTier ? 2048 : 1024, highTier ? 2048 : 1024, {
  type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
  minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true,
});
new Pass(LENS_DIRT_FRAG).render(dirtRT);

const composite = new Pass(GLSL.COMPOSITE_FRAG, {
  uHDR: { value: null }, uBloom: { value: null }, uExposure: { value: null }, uDirt: { value: dirtRT.texture },
  uBloomStrength: { value: BLOOM_STRENGTH }, uBloomNorm: { value: 1 }, uTime: { value: 0 },
  uTanHalf: { value: new THREE.Vector2() }, uLook: { value: new THREE.Vector2(1.25, 1.35) },
  uDirtScale: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2() },
  uSun: { value: new THREE.Vector3() }, uNoise: { value: new THREE.Vector2(DAY_EXPOSURE, 0.0004) },
  uOptics: { value: new THREE.Vector4(...OPTICS) }, uGrime: { value: new THREE.Vector4(...GRIME) },
  uFlare: { value: new THREE.Vector3(...FLARE) },
  uGrimeSun: { value: GRIME_SUN }, uGrimeScene: { value: GRIME_SCENE },
});

let hdrRT = null;
let bloomMips = [];
function buildTargets() {
  const w = Math.max(2, Math.round(innerWidth * MAX_DPR * renderScale));
  const h = Math.max(2, Math.round(innerHeight * MAX_DPR * renderScale));
  hdrRT?.dispose();
  bloomMips.forEach(rt => rt.dispose());
  hdrRT = makeRT(w, h);
  bloomMips = [];
  let mw = w, mh = h;
  while (bloomMips.length < 8) {
    mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
    if (Math.min(mw, mh) < 4) break;
    bloomMips.push(makeRT(mw, mh));
  }
}

function resize() {
  renderer.setPixelRatio(MAX_DPR);
  renderer.setSize(innerWidth, innerHeight);
  buildTargets();
}
resize();
let resizePending = false;   // applied once per frame, so dragging a window edge doesn't thrash targets
addEventListener('resize', () => { resizePending = true; });

// ── Textures ─────────────────────────────────────────────────────────────────
const bitmapLoader = new THREE.ImageBitmapLoader();
bitmapLoader.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

function loadTexture(url, { srgb = false, red = false, aniso = 1 } = {}) {
  return new Promise((resolve, reject) => {
    bitmapLoader.load(url, bitmap => {
      const t = new THREE.Texture(bitmap);
      t.flipY = false;
      t.premultiplyAlpha = false;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (red) t.format = THREE.RedFormat;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = Math.min(aniso, maxAniso);
      t.needsUpdate = true;
      resolve(t);
    }, undefined, reject);
  });
}

const TEXTURE_SETS = {
  low: { albedo: 'textures/albedo_4k.webp', clouds: 'textures/clouds_4k.jpg', lights: 'textures/lights_4k.jpg', normal: 'textures/normal_2k.jpg' },
  high: { albedo: 'textures/albedo_8k.webp', clouds: 'textures/clouds_8k.jpg', lights: 'textures/lights_8k.jpg', normal: 'textures/normal_4k.jpg' },
};

function installTexture(uniform, tex) {
  const old = pu[uniform].value;
  pu[uniform].value = tex;
  renderer.initTexture(tex);
  if (old && old.image) old.dispose();
  if (uniform === 'uAlbedo') pu.uAlbedoSize.value.set(tex.image.width, tex.image.height);
  if (uniform === 'uCloudTex') pu.uCloudSize.value.set(tex.image.width, tex.image.height);
  perf.cooldown = 1.5;
}

function loadSet(set, onEach) {
  const jobs = [
    ['uAlbedo', set.albedo, { srgb: true, aniso: 8 }],
    ['uCloudTex', set.clouds, { red: true, aniso: 8 }],
    ['uLights', set.lights, { red: true, aniso: 4 }],
    ['uNormalTex', set.normal, { aniso: 4 }],
  ];
  return Promise.all(jobs.map(([uniform, url, opts]) =>
    loadTexture(url, opts).then(tex => { installTexture(uniform, tex); onEach?.(); })));
}

// ── Simulation state ─────────────────────────────────────────────────────────
const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3();
let simMs = Date.now();
let offsetHours = 0;
let timeScale = TIMELAPSE;
const cloudEpoch = simMs;

{
  const s = sunEquatorial(simMs);
  // Open on a three-quarter-lit disc: sub-camera point ~55° east of the sub-solar point,
  // so the evening terminator crosses the right of frame and the night side shows its lights.
  rig.setView(s.ra + 0.95, 0.36, 4.1);
}

// ── UI ───────────────────────────────────────────────────────────────────────
const hint = document.getElementById('controls');
rig.onInteract = () => hint.classList.add('hide');
document.getElementById('timeOffset').addEventListener('input', e => { offsetHours = parseFloat(e.target.value); });
document.getElementById('autoRotate').addEventListener('change', e => { timeScale = e.target.checked ? TIMELAPSE : 1; });
document.getElementById('showClouds').addEventListener('change', e => { pu.uCloudsOn.value = e.target.checked ? 1 : 0; });
const fmtTime = ms => {
  const d = new Date(ms);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getUTCDate()} ${d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })} ${d.getUTCFullYear()} · ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
};

// ── Adaptive resolution ──────────────────────────────────────────────────────
const perf = { acc: 0, frames: 0, timer: 0, cooldown: 3, holdUp: 0 };
function adaptResolution(dt) {
  if (perf.cooldown > 0) { perf.cooldown -= dt; perf.acc = perf.frames = perf.timer = 0; return; }
  perf.acc += dt; perf.frames++; perf.timer += dt; perf.holdUp = Math.max(0, perf.holdUp - dt);
  if (perf.timer < 1.2) return;
  const avg = perf.acc / perf.frames;
  perf.acc = perf.frames = perf.timer = 0;
  let next = renderScale;
  if (avg > 1 / 52 && renderScale > 0.4) { next = Math.max(0.4, renderScale * 0.85); perf.holdUp = 12; }
  else if (avg < 1 / 75 && renderScale < 1 && perf.holdUp <= 0) next = Math.min(1, renderScale * 1.1);
  if (next !== renderScale) { renderScale = next; buildTargets(); perf.cooldown = 1; }
}

// ── Frame ────────────────────────────────────────────────────────────────────
const clock = new THREE.Clock();
let expIndex = 0, resetExposure = true, fpsFrames = 0, fpsTime = 0;
let debugView = null;    // [fullW, fullH, x, y, w, h] — inspect a sub-rectangle at full resolution
let forcedDt = 0;

function frame() {
  if (resizePending) { resizePending = false; resize(); }
  const dt = forcedDt || Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  simMs += dt * 1000 * timeScale;
  const ms = simMs + offsetHours * 3600e3;

  fpsFrames++; fpsTime += dt;
  if (fpsTime >= 0.5) { fpsEl.textContent = `${Math.round(fpsFrames / fpsTime)} fps`; fpsFrames = fpsTime = 0; timeEl.textContent = fmtTime(ms); }
  adaptResolution(dt);

  const aspect = innerWidth / innerHeight;
  rig.update(dt, aspect);

  // Sun & Moon from ephemerides; Earth orientation from sidereal time.
  const sun = sunEquatorial(ms);
  equatorialToWorld(sun.ra, sun.dec, sunDir);
  const moon = moonEquatorial(ms);
  equatorialToWorld(moon.ra, moon.dec, moonDir);

  if (debugView) camera.setViewOffset(...debugView); else camera.clearViewOffset();
  const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom / (debugView ? debugView[1] / debugView[5] : 1);
  pu.uCamPos.value.copy(camera.position).multiplyScalar(KM_PER_UNIT);
  pu.uCamRot.value.setFromMatrix4(camera.matrixWorld);
  pu.uInvProj.value.copy(camera.projectionMatrixInverse);
  pu.uPixelAngle.value = 2 * tanY / hdrRT.height;
  pu.uSunDir.value.copy(sunDir);
  pu.uEarthRot.value = gmst(ms);
  pu.uCloudRot.value = ((ms - cloudEpoch) / 86400e3) * Math.PI * 2 * CLOUD_DRIFT;
  if (detail) {
    detail.update(dt, detailFocus(tanY), detailFootprint, pu.uCloudRot.value);
    detail.fill(pu);
  }
  pu.uMoonPos.value.copy(moonDir).multiplyScalar(moon.dist * KM_PER_UNIT);

  const pixelSolidAngle = (2 * tanY / hdrRT.height) ** 2;
  stars.material.uniforms.uFluxScale.value = STAR_GAIN / pixelSolidAngle;
  stars.material.uniforms.uExposure.value = expRT[expIndex].texture;     // last frame's metering
  pu.uExposure.value = expRT[expIndex].texture;

  // 1. stars, 2. planet/atmosphere/Sun/Moon composited over them
  renderer.setRenderTarget(hdrRT);
  renderer.clear();
  renderer.render(starScene, camera);
  planet.render(hdrRT, false);

  // 3. lens PSF: downsample chain, then tent upsample accumulating back up
  let src = hdrRT;
  for (const mip of bloomMips) {
    down.uniforms.uSrc.value = src.texture;
    down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
    down.render(mip);
    src = mip;
  }

  // 4. metering + adaptation on a ~1/32 mip before it accumulates (1×1, stays on the GPU)
  const prev = expRT[expIndex], next = expRT[1 - expIndex];
  exposure.uniforms.uSrc.value = bloomMips[Math.min(4, bloomMips.length - 1)].texture;
  exposure.uniforms.uPrev.value = prev.texture;
  exposure.uniforms.uDt.value = dt;
  exposure.uniforms.uReset.value = resetExposure ? 1 : 0;
  exposure.uniforms.uHold.value = debugView ? 1 : 0;
  exposure.uniforms.uDayFloor.value = dayMeterFloor();
  exposure.render(next);
  expIndex = 1 - expIndex;
  resetExposure = false;

  for (let i = bloomMips.length - 2; i >= 0; i--) {
    const from = bloomMips[i + 1];
    up.uniforms.uSrc.value = from.texture;
    up.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
    up.render(bloomMips[i], false);
  }

  // 5. tone map to screen
  const cu = composite.uniforms;
  cu.uHDR.value = hdrRT.texture;
  cu.uBloom.value = bloomMips[0].texture;
  cu.uBloomNorm.value = (1 - BLOOM_FALLOFF) / (1 - BLOOM_FALLOFF ** bloomMips.length);   // Σ falloff^i = 1
  cu.uExposure.value = next.texture;
  cu.uTime.value = t;
  cu.uTanHalf.value.set(tanY * aspect, tanY);
  if (aspect >= 1) cu.uDirtScale.value.set(1, 1 / aspect); else cu.uDirtScale.value.set(aspect, 1);
  cu.uTexel.value.set(1 / hdrRT.width, 1 / hdrRT.height);
  updateSunFlare(cu.uSun.value, tanY, aspect);
  composite.render(null);
}

// Sun in screen space for the flare: projected position, and the illuminance reaching the
// lens — cut by the planet (with a soft atmospheric edge) and by the lens hood off-axis.
const _v = new THREE.Vector3(), _toE = new THREE.Vector3();
function updateSunFlare(out, tanY, aspect) {
  if (debugView) { out.set(0, 0, 0); return; }
  _v.copy(sunDir).transformDirection(camera.matrixWorldInverse);
  const offAxis = Math.acos(THREE.MathUtils.clamp(-_v.z, -1, 1));
  if (_v.z >= -0.05) { out.set(0, 0, 0); return; }
  const x = (_v.x / -_v.z) / (tanY * aspect), y = (_v.y / -_v.z) / tanY;
  const dist = camera.position.length();
  _toE.copy(camera.position).negate().normalize();
  const sep = Math.acos(THREE.MathUtils.clamp(sunDir.dot(_toE), -1, 1));
  const earthAng = Math.asin(Math.min(1, 1 / dist));
  const airAng = Math.asin(Math.min(1, 6400 / 6371 / dist));
  const sr = 0.004653;
  const occ = THREE.MathUtils.smoothstep(sep, earthAng - sr, earthAng + sr);
  const air = THREE.MathUtils.lerp(0.25, 1, THREE.MathUtils.smoothstep(sep, earthAng, airAng + sr));
  const hood = 1 - THREE.MathUtils.smoothstep(offAxis, 0.55, 1.0);
  out.set(0.5 + 0.5 * x, 0.5 + 0.5 * y, occ * air * hood);
}

// Astronauts shoot the daylit Earth at roughly fixed manual settings, so a frame that is
// mostly dark ocean stays dark instead of being metered up. Where the view centre is sunlit,
// floor the metered level at what bright cloud would give at that Sun elevation.
const _ray = new THREE.Vector3(), _hit = new THREE.Vector3();
function dayMeterFloor() {
  camera.getWorldDirection(_ray);
  const o = camera.position, b = o.dot(_ray), c = o.lengthSq() - 1, disc = b * b - c;
  if (disc < 0) return 0;
  _hit.copy(o).addScaledVector(_ray, -b - Math.sqrt(disc)).normalize();
  const mu0 = _hit.dot(sunDir);
  return 0.06 * Math.sqrt(Math.max(mu0, 0)) * THREE.MathUtils.smoothstep(mu0, 0.0, 0.15);
}

// High-resolution surface detail, streamed around where the camera is looking (desktop only:
// three 4096² surface windows and a 4096² cloud window, ~340 MB of GPU memory). Until tiles arrive the base maps show.
const detail = mobile ? null : new DetailStreamer(renderer);
if (detail) detail.fill(pu);
// Ground point a third of the way up the frame (the near field, where texels are largest on
// screen), in geographic lon/lat, plus the ground size of one screen pixel there.
const _fp = new THREE.Vector3();
let detailFootprint = 1e9;
function detailFocus(tanY) {
  _fp.set(0, -0.35, 0.5).unproject(camera).sub(camera.position).normalize();
  const o = camera.position, b = o.dot(_fp), disc = b * b - (o.lengthSq() - 1);
  if (disc < 0) { detailFootprint = 1e9; return null; }
  const t = -b - Math.sqrt(disc);
  _hit.copy(o).addScaledVector(_fp, t);
  const n = _hit.clone().normalize();
  const cosI = Math.max(-n.dot(_fp), 0.15);
  detailFootprint = t * KM_PER_UNIT * (2 * tanY / innerHeight / MAX_DPR) / Math.sqrt(cosI);
  return { lon: Math.atan2(-n.z, n.x) - pu.uEarthRot.value, lat: Math.asin(n.y) };
}


// ── Boot ─────────────────────────────────────────────────────────────────────
let loaded = 0;
const initial = TEXTURE_SETS.low;
const total = Object.keys(initial).length;
loadSet(initial, () => { progressFill.style.transform = `scaleX(${++loaded / total})`; })
  .then(() => {
    renderer.setAnimationLoop(frame);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      loadingEl.classList.add('done');
      document.getElementById('panel').classList.add('show');
      setTimeout(() => loadingEl.remove(), 1500);
    }));
    loadTexture('textures/moon_2k.jpg', { srgb: true, aniso: 4 }).then(t => installTexture('uMoonTex', t));
    if (highTier) return loadSet(TEXTURE_SETS.high);
  })
  .catch(err => {
    console.error(err);
    loadingEl.querySelector('h1').textContent = 'Failed to load textures';
  });

// Inspection handle (console): drive frames while hidden, freeze time, crop-zoom the frame.
window.__earth = {
  renderer, camera, rig, get renderScale() { return renderScale; }, get hdr() { return hdrRT; },
  setTime: ms => { simMs = ms; }, setTimeScale: s => { timeScale = s; },
  sun: () => composite.uniforms.uSun.value.toArray(), lens: composite.uniforms, meter: exposure.uniforms, dirt: dirtRT, planet: pu, streamer: detail,
  // geo(lonDeg, latDeg, altKm, headingDeg): stand over a geographic point, looking along a
  // compass heading — for recreating a specific reference photo.
  geo: (lonDeg, latDeg, altKm = 420, headingDeg = 0) => {
    const d = Math.PI / 180;
    rig.setView(lonDeg * d + gmst(simMs + offsetHours * 3600e3), latDeg * d, altKm / KM_PER_UNIT, headingDeg * d);
  },
  // aim(theta, bearing, alt): stand theta radians from the sub-solar point (along `bearing`
  // from it) and look toward the Sun — reproduces sunglint / into-the-light ISS frames.
  aim: (theta, bearing = 0, alt = 0.066) => {
    const latS = Math.asin(sunDir.y), lonS = Math.atan2(-sunDir.z, sunDir.x);
    const lat = Math.asin(Math.sin(latS) * Math.cos(theta) + Math.cos(latS) * Math.sin(theta) * Math.cos(bearing));
    const lon = lonS + Math.atan2(Math.sin(bearing) * Math.sin(theta) * Math.cos(latS),
                                  Math.cos(theta) - Math.sin(latS) * Math.sin(lat));
    // initial bearing from the camera back to the sub-solar point
    const dLon = lonS - lon;
    const heading = Math.atan2(Math.sin(dLon) * Math.cos(latS),
                               Math.cos(lat) * Math.sin(latS) - Math.sin(lat) * Math.cos(latS) * Math.cos(dLon));
    rig.setView(lon, lat, alt, heading);
    return [lon, lat, heading];
  },
  step: (n = 1, dt = 1 / 60) => { forcedDt = dt; for (let i = 0; i < n; i++) frame(); forcedDt = 0; },
  // crop(x, y, w, h) in CSS px: magnify that part of the frame (exposure held); crop() resets.
  crop: (x, y, w, h) => { debugView = x === undefined ? null : [innerWidth, innerHeight, x, y, w, h]; },
  exposure: () => {
    const b = new Uint16Array(4);
    renderer.readRenderTargetPixels(expRT[expIndex], 0, 0, 1, 1, b);
    return THREE.DataUtils.fromHalfFloat(b[0]);
  },
};
