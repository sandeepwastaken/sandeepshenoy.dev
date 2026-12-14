import * as THREE from 'three';

// High-resolution detail streamed around where the camera is looking.
//
// The base maps are global 8k textures (~5 km/px). From low orbit a screen pixel covers
// ~0.5–1 km of ground, so near the camera finer imagery is blended in. Every source uses the
// GIBS EPSG:4326 tiling: 512 px tiles from (-180°, 90°), level L tiles spanning 288/2^L degrees
// (level 5 ≈ 2 km/px, 6 ≈ 1 km/px, 7 ≈ 0.5 km/px).
//
// Each level keeps a window×window tile window around the focus point, held in one texture
// per layer and addressed toroidally (tile column mod window): when the window slides, only
// newly exposed tiles are fetched and uploaded. Mipmaps are rebuilt in throttled batches.
//
// Surface (same sources as tools/build-base-gibs.sh, so detail matches the base maps):
//   albedo (sRGB RGBA8): BlueMarble_NextGeneration rgb + OSM_Land_Water_Map water in alpha
//   lights (R8):         VIIRS_Black_Marble, warm/bright pixels only
// Clouds (tools/build-clouds.sh): Blue Marble 2002 cloud layer at 1 km, shipped as tiles.

const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best';
const TILE = 512;
const MAX_IN_FLIGHT = 12;
const UPLOAD_BUDGET = 1.6e6;    // bytes uploaded per frame (a tile layer with its mip chain at a time)
const TILE_MIPS = 10;           // 512 → 1 px; coarser shared levels are never sampled
const FADE_TIME = 0.6;          // s for a ready tile to blend in over the coarser imagery
// Prediction: the windows lead the view by LOOKAHEAD seconds of its current ground-track
// motion (and of its zoom rate), tiles load in order of distance to that predicted path, and
// idle connections prefetch PREFETCH_RING tiles beyond the window into a decoded-tile cache.
const LOOKAHEAD = 2.5;
const PREFETCH_RING = 3;
const CACHE_TILES = { surface: 48, clouds: 128 };   // ~130 MB of decoded mip chains

export const SURFACE_LEVELS = [5, 6, 7];
export const SURFACE_WINDOW = 8;
export const CLOUD_LEVEL = 6;
export const CLOUD_WINDOW = 8;

// Tiles are fetched, decoded and mip-mapped in workers (src/tileworker.js); the render
// thread only uploads finished tiles, a couple per frame.
class WorkerPool {
  constructor(n) {
    this.workers = Array.from({ length: n }, () => new Worker(new URL('./tileworker.js?v=db454e4ff3', import.meta.url), { type: 'module' }));
    this.pending = new Map();
    this.next = 0; this.seq = 0;
    for (const w of this.workers) w.onmessage = ({ data }) => {
      const p = this.pending.get(data.id);
      this.pending.delete(data.id);
      if (data.error) p.reject(new Error(data.error)); else p.resolve(data.layers);
    };
  }
  run(job) {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.pending.set(id, { resolve, reject });
      this.workers[this.next++ % this.workers.length].postMessage({ ...job, id });
    });
  }
}
const pool = new WorkerPool(2);
const surfaceTile = (L, r, c) => pool.run({ kind: 'surface', L, r, c });
const cloudTile = (L, r, c) => pool.run({ kind: 'clouds', url: new URL(`../tiles/clouds/${L}/${r}/${c}.jpg`, import.meta.url).href });

// GPU storage allocated directly (immutable, all mip levels), wrapped in a three.js texture
// that three binds but never uploads to (version 0), so no CPU-side zero buffer is needed.
function rawTexture(renderer, target, size, layers, internalFormat) {
  const gl = renderer.getContext();
  const tex = new THREE.Texture();
  if (target === gl.TEXTURE_2D_ARRAY) tex.isDataArrayTexture = true;
  const handle = gl.createTexture();
  renderer.state.bindTexture(target, handle);
  const levels = TILE_MIPS;
  if (target === gl.TEXTURE_2D_ARRAY) gl.texStorage3D(target, levels, internalFormat, size, size, layers);
  else gl.texStorage2D(target, levels, internalFormat, size, size);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAX_LEVEL, TILE_MIPS - 1);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(target, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  const props = renderer.properties.get(tex);
  props.__webglTexture = handle;
  props.__webglInit = true;
  tex.userData.target = target;
  return tex;
}

// Decoded tiles kept in memory (LRU), so a window sliding back, or onto tiles that were
// prefetched ahead of the view, uploads instantly with no network or decode.
class TileCache {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(key) {
    const v = this.map.get(key);
    if (v) { this.map.delete(key); this.map.set(key, v); }
    return v;
  }
  set(key, v) {
    this.map.set(key, v);
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }
  has(key) { return this.map.has(key); }
}

class Level {
  // layers: { name: { tex, layer, format } }   load(L, r, c) → { name: Uint8Array }
  constructor(renderer, L, window, layers, load) {
    this.L = L;
    this.window = window;
    this.load = load;
    this.cols = 40 * 2 ** (L - 5);
    this.rows = this.cols / 2;
    this.kmPerTexel = 40075 / (this.cols * TILE);
    this.tex = layers;
    this.x0 = 0; this.y0 = 0;
    this.active = false;
    this.slotTile = new Array(window * window).fill(-1);    // tile id held by each slot
    // Per-slot visibility: a tile fades in only once it's uploaded *and* its mipmaps rebuilt,
    // so nothing pops and no stale mip level shows through.
    this.ok = new Float32Array(window * window);             // shown (animated, to the shader)
    this.target = new Float32Array(window * window);         // 1 once ready
    this.pending = new Set();                                // decoded, waiting for upload
    this.inFlight = new Set();
    this.lonOffset = 0;                                      // layer rotation (clouds drift)
    this.cache = null;
  }
  tileId(r, c) { return r * this.cols + c; }
  slotOf(r, c) { return (c % this.window) + this.window * (r % this.window); }
  tileAt(lon, lat) {
    const span = 2 * Math.PI / this.cols;
    const u = (((lon - this.lonOffset + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return [u / span, (Math.PI / 2 - lat) / span];
  }
  recenter(cx, cy) {
    const W = this.window;
    this.x0 = ((cx - (W >> 1)) % this.cols + this.cols) % this.cols;
    this.y0 = Math.max(0, Math.min(this.rows - W, cy - (W >> 1)));
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const c = (this.x0 + i) % this.cols, r = this.y0 + j;
      const s = this.slotOf(r, c), id = this.tileId(r, c);
      if (this.slotTile[s] !== id) { this.slotTile[s] = id; this.ok[s] = 0; this.target[s] = 0; this.pending.delete(s); }
    }
  }
  inWindow(r, c) {
    const dx = ((c - this.x0) % this.cols + this.cols) % this.cols;
    return dx < this.window && r >= this.y0 && r < this.y0 + this.window;
  }
}

export class DetailStreamer {
  constructor(renderer) {
    this.renderer = renderer;
    this.gl = renderer.getContext();
    const gl = this.gl, size = SURFACE_WINDOW * TILE, n = SURFACE_LEVELS.length;
    // One texture array per layer, a layer per level (keeps the shader within 16 samplers).
    this.albedoArray = rawTexture(renderer, gl.TEXTURE_2D_ARRAY, size, n, gl.SRGB8_ALPHA8);
    this.lightsArray = rawTexture(renderer, gl.TEXTURE_2D_ARRAY, size, n, gl.R8);
    this.surface = SURFACE_LEVELS.map((L, i) => new Level(renderer, L, SURFACE_WINDOW, {
      albedo: { tex: this.albedoArray, layer: i, format: gl.RGBA },
      lights: { tex: this.lightsArray, layer: i, format: gl.RED },
    }, surfaceTile));
    this.cloudTex = rawTexture(renderer, gl.TEXTURE_2D, CLOUD_WINDOW * TILE, 1, gl.R8);
    this.clouds = new Level(renderer, CLOUD_LEVEL, CLOUD_WINDOW, {
      clouds: { tex: this.cloudTex, layer: 0, format: gl.RED },
    }, cloudTile);
    this.levels = [...this.surface, this.clouds];
    for (const lv of this.surface) lv.cache = new TileCache(CACHE_TILES.surface);
    this.clouds.cache = new TileCache(CACHE_TILES.clouds);
    this.ready = [];                                    // decoded tiles awaiting upload
    this.vel = { lon: 0, lat: 0, zoom: 0 };
    this.prev = null;
    this.pred = { lon: 0, lat: 0 };
    this.predFootprint = 1e9;
    this.inFlight = 0;
    this.time = 0;
    this.failures = new Map();
  }

  // focus: geographic lon/lat (radians) of the ground the view cares most about;
  // footprintKm: ground size of one screen pixel there; cloudRot: cloud drift (radians).
  update(dt, focus, footprintKm, cloudRot) {
    this.time += dt;
    this.clouds.lonOffset = cloudRot;
    this.#track(dt, focus, footprintKm);
    const pred = this.pred;
    for (const lv of this.levels) {
      // Switch a level on early when zooming in toward it.
      const need = Math.min(footprintKm, this.predFootprint);
      lv.active = !!focus && need < lv.kmPerTexel * 4;
      if (!lv.active) continue;
      const [fx, fy] = lv.tileAt(focus.lon, focus.lat);
      const [px, py] = lv.tileAt(pred.lon, pred.lat);
      const lim = lv.window / 2 - 1.5;                  // keep the current view inside the window
      let dx = px - fx; dx -= lv.cols * Math.round(dx / lv.cols);
      const cx = Math.floor(fx + Math.max(-lim, Math.min(lim, dx)));
      const cy = Math.min(lv.rows - 1, Math.max(0, Math.floor(fy + Math.max(-lim, Math.min(lim, py - fy)))));
      let ddx = ((cx - lv.x0 - (lv.window >> 1)) % lv.cols + lv.cols) % lv.cols;
      ddx = Math.min(ddx, lv.cols - ddx);
      if (lv.slotTile[0] === -1 || ddx > 1 || Math.abs(cy - lv.y0 - (lv.window >> 1)) > 1) lv.recenter(cx, cy);
    }
    if (focus) this.#request(focus, pred);
    // Upload finished tiles a layer at a time within a per-frame byte budget, nearest first.
    for (let budget = UPLOAD_BUDGET; budget > 0 && this.ready.length;) {
      const job = this.ready[0];
      const { lv, r, c } = job;
      const s = lv.slotOf(r, c);
      if (!lv.inWindow(r, c) || lv.slotTile[s] !== lv.tileId(r, c)) { lv.pending.delete(s); this.ready.shift(); continue; }
      const [name, chain] = job.layers[job.next++];
      this.#upload(lv.tex[name], (s % lv.window) * TILE, Math.floor(s / lv.window) * TILE, chain);
      budget -= chain.reduce((n, a) => n + a.length, 0);
      if (job.next === job.layers.length) { lv.pending.delete(s); lv.target[s] = 1; this.ready.shift(); }
    }
    const fade = Math.min(1, dt / FADE_TIME);
    for (const lv of this.levels) {
      for (let s = 0; s < lv.ok.length; s++) {
        const d = lv.target[s] - lv.ok[s];
        lv.ok[s] += Math.sign(d) * Math.min(Math.abs(d), fade);
      }
    }
  }

  // Smoothed ground-track velocity and zoom rate of the focus → predicted focus/footprint.
  #track(dt, focus, footprintKm) {
    this.pred = focus ?? { lon: 0, lat: 0 };
    this.predFootprint = footprintKm;
    if (!focus) { this.prev = null; return; }
    if (this.prev && dt > 0) {
      let dl = focus.lon - this.prev.lon; dl -= 2 * Math.PI * Math.round(dl / (2 * Math.PI));
      const dp = focus.lat - this.prev.lat;
      const jump = Math.hypot(dl * Math.cos(focus.lat), dp) > 0.15;     // teleport: no velocity
      const a = 1 - Math.exp(-dt * 3);
      const vl = jump ? 0 : dl / dt, vp = jump ? 0 : dp / dt;
      const vz = jump ? 0 : Math.log(footprintKm / this.prev.fp) / dt;
      this.vel.lon += (vl - this.vel.lon) * a;
      this.vel.lat += (vp - this.vel.lat) * a;
      this.vel.zoom += ((isFinite(vz) ? vz : 0) - this.vel.zoom) * a;
    }
    this.prev = { lon: focus.lon, lat: focus.lat, fp: footprintKm };
    const k = LOOKAHEAD;
    this.pred = {
      lon: focus.lon + Math.max(-0.4, Math.min(0.4, this.vel.lon * k)),
      lat: Math.max(-1.5, Math.min(1.5, focus.lat + Math.max(-0.4, Math.min(0.4, this.vel.lat * k)))),
    };
    this.predFootprint = footprintKm * Math.exp(Math.max(-3, Math.min(3, this.vel.zoom * k)));
  }

  // Candidate tiles from every active level, ranked by distance (in tiles) to the predicted
  // path from the current focus; coarse levels slightly first. Window tiles load to the GPU;
  // a ring beyond the window, ahead of the motion, is prefetched into the cache.
  #request(focus, pred) {
    const jobs = [];
    this.levels.forEach((lv, li) => {
      if (!lv.active || (this.failures.get(lv) ?? 0) > 20) return;
      const [fx, fy] = lv.tileAt(focus.lon, focus.lat);
      let [px, py] = lv.tileAt(pred.lon, pred.lat);
      px = fx + (px - fx) - lv.cols * Math.round((px - fx) / lv.cols);
      const bias = lv === this.clouds ? 0.6 : li * 0.8;
      const W = lv.window, R = PREFETCH_RING;
      for (let j = -R; j < W + R; j++) for (let i = -R; i < W + R; i++) {
        const r = lv.y0 + j;
        if (r < 0 || r >= lv.rows) continue;
        const c = ((lv.x0 + i) % lv.cols + lv.cols) % lv.cols;
        const id = lv.tileId(r, c);
        if (lv.inFlight.has(id)) continue;
        const inside = i >= 0 && i < W && j >= 0 && j < W;
        if (inside) {
          const s = lv.slotOf(r, c);
          if (lv.target[s] || lv.pending.has(s)) continue;
        } else if (lv.cache.has(id)) continue;
        // distance from tile centre to the focus→prediction segment (unwrapped x)
        let tx = c + 0.5 - fx; tx -= lv.cols * Math.round(tx / lv.cols);
        const ty = r + 0.5 - fy, sx = px - fx, sy = py - fy;
        const t = Math.max(0, Math.min(1, (tx * sx + ty * sy) / Math.max(sx * sx + sy * sy, 1e-6)));
        const d = Math.hypot(tx - sx * t, ty - sy * t);
        if (!inside && d > R + 1) continue;                 // only prefetch along the way
        jobs.push([d + bias + (inside ? 0 : 2.5), lv, r, c, inside]);
      }
    });
    jobs.sort((a, b) => a[0] - b[0]);
    for (const [, lv, r, c, inside] of jobs) {
      if (this.inFlight >= MAX_IN_FLIGHT) return;
      this.#fetch(lv, r, c, !inside);
    }
  }

  async #fetch(lv, r, c, prefetchOnly = false) {
    const id = lv.tileId(r, c);
    lv.inFlight.add(id); this.inFlight++;
    try {
      let data = lv.cache.get(id);
      if (!data) { data = await lv.load(lv.L, r, c); lv.cache.set(id, data); }
      this.failures.set(lv, 0);
      if (prefetchOnly || !lv.inWindow(r, c)) return;   // cached for when the window gets here
      const s = lv.slotOf(r, c);
      if (lv.slotTile[s] !== id || lv.target[s]) return;
      lv.pending.add(s);
      this.ready.push({ lv, r, c, layers: Object.entries(data), next: 0 });
    } catch (err) {
      const n = (this.failures.get(lv) ?? 0) + 1;
      this.failures.set(lv, n);
      if (n === 1) console.warn('detail tile failed', err);
    } finally {
      lv.inFlight.delete(id); this.inFlight--;
    }
  }

  #bind(tex) {
    this.renderer.state.bindTexture(tex.userData.target, this.renderer.properties.get(tex).__webglTexture);
  }
  #upload({ tex, layer, format }, x, y, chain) {
    const gl = this.gl;
    this.#bind(tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const arr = tex.userData.target === gl.TEXTURE_2D_ARRAY;
    chain.forEach((data, m) => {                      // the tile's own mip chain
      const sz = TILE >> m;
      if (arr) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, m, x >> m, y >> m, layer, sz, sz, 1, format, gl.UNSIGNED_BYTE, data);
      else gl.texSubImage2D(gl.TEXTURE_2D, m, x >> m, y >> m, sz, sz, format, gl.UNSIGNED_BYTE, data);
    });
  }

  // Uniform payload for the planet shader.
  fill(u) {
    u.uDetA.value = this.albedoArray;
    u.uDetL.value = this.lightsArray;
    this.surface.forEach((lv, i) => {
      u.uDetWin.value[i].set(lv.x0, lv.y0, lv.cols, lv.active ? 1 : 0);
      u.uDetOk.value.set(lv.ok, i * SURFACE_WINDOW * SURFACE_WINDOW);
    });
    const cl = this.clouds;
    u.uCloudDet.value = this.cloudTex;
    u.uCloudDetWin.value.set(cl.x0, cl.y0, cl.cols, cl.active ? 1 : 0);
    u.uCloudDetOk.value.set(cl.ok);
  }
}
