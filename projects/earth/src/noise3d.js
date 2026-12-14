import * as THREE from 'three';

// Tileable 3D noise for cloud erosion, generated once (64³, RG8):
//   R  Perlin-Worley: billowy cauliflower cells (low-frequency shape erosion)
//   G  inverted Worley fbm at higher frequency (wispy edge detail)
// Tileable in all three axes, so it can be sampled with REPEAT at any scale.

const N = 64;

function makeWorley(cells, seed) {
  // one feature point per cell, wrapped
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pts = new Float32Array(cells * cells * cells * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  return (x, y, z) => {           // x,y,z in [0,1)
    const fx = x * cells, fy = y * cells, fz = z * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy, cz = iz + dz;
      const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells, wz = ((cz % cells) + cells) % cells;
      const k = ((wz * cells + wy) * cells + wx) * 3;
      const px = cx + pts[k] - fx, py = cy + pts[k + 1] - fy, pz = cz + pts[k + 2] - fz;
      const d = px * px + py * py + pz * pz;
      if (d < best) best = d;
    }
    return Math.min(1, Math.sqrt(best));
  };
}

function makeValue(cells, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const v = new Float32Array(cells * cells * cells);
  for (let i = 0; i < v.length; i++) v[i] = rnd();
  const at = (x, y, z) => v[((((z % cells) + cells) % cells) * cells + (((y % cells) + cells) % cells)) * cells + (((x % cells) + cells) % cells)];
  const sm = t => t * t * (3 - 2 * t);
  return (x, y, z) => {
    const fx = x * cells, fy = y * cells, fz = z * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    const tx = sm(fx - ix), ty = sm(fy - iy), tz = sm(fz - iz);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(at(ix, iy, iz), at(ix + 1, iy, iz), tx), l(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx), ty),
             l(l(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx), l(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx), ty), tz);
  };
}

export function createCloudNoise() {
  const w1 = makeWorley(4, 11), w2 = makeWorley(8, 23), w3 = makeWorley(16, 37);
  const w4 = makeWorley(16, 41), w5 = makeWorley(32, 53);
  const v1 = makeValue(4, 61), v2 = makeValue(8, 67), v3 = makeValue(16, 71);
  const data = new Uint8Array(N * N * N * 2);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
    const worley = 1 - (w1(u, v, w) * 0.625 + w2(u, v, w) * 0.25 + w3(u, v, w) * 0.125);
    const value = v1(u, v, w) * 0.57 + v2(u, v, w) * 0.29 + v3(u, v, w) * 0.14;
    // Perlin-Worley: value noise remapped by Worley so cells read as rounded billows
    // (Schneider 2015: remap(perlin, worley - 1, 1, 0, 1))
    const pw = Math.min(1, Math.max(0, (value - (worley - 1)) / (2 - worley)));
    const fine = 1 - (w4(u, v, w) * 0.6 + w5(u, v, w) * 0.4);
    const i = ((z * N + y) * N + x) * 2;
    data[i] = pw * 255;
    data[i + 1] = fine * 255;
  }
  const tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RGFormat;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}
