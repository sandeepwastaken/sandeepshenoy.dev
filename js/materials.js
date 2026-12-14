import * as T from "three";

export function seed(value) {
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Periodic value noise keeps the stone and wood continuous across UV seams.
export function surface(kind, color, repeatX = 1, repeatY = 1) {
  const random = seed(771);
  const field = Float32Array.from({ length: 65536 }, () => random() - 0.5);
  const at = (x, y, n) => field[(x & (n - 1)) + 256 * (y & (n - 1))];
  function noise(x, y, n) {
    let i = Math.floor((x *= n)),
      j = Math.floor((y *= n));
    let a = x - i,
      b = y - j;
    a *= a * (3 - 2 * a);
    b *= b * (3 - 2 * b);
    return (
      (at(i, j, n) * (1 - a) + at(i + 1, j, n) * a) * (1 - b) +
      (at(i, j + 1, n) * (1 - a) + at(i + 1, j + 1, n) * a) * b
    );
  }
  const size = 512,
    pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const f =
        noise(u, v, 4) +
        0.45 * noise(u, v, 8) +
        0.23 * noise(u, v, 16) +
        0.12 * noise(u, v, 32) +
        0.06 * noise(u, v, 64);
      const grain = random() - 0.5;
      let l;
      if (kind === "stone") {
        // Pitted limestone, fine branching fractures and lichen stains.
        const grit = noise(u, v, 128) * 0.55 + noise(u, v, 256) * 0.45;
        const medium = noise(u, v, 32) + noise(u, v, 64) * 0.6 + grit * 0.55;
        const line = noise(u + f * 0.08, v + f * 0.13, 4) + 0.46 * noise(u, v, 8) + medium * 0.08;
        const crack = Math.exp(-Math.abs(line) * 158) * Math.max(0, 1.5 * medium + 0.5);
        const pores = Math.max(0, grit + 0.3 * medium - 0.18);
        const stain = noise(u + 0.32, v - 0.2, 8) + 0.65 * medium + grit * 0.34;
        const moss = T.MathUtils.smoothstep(stain, 0.36, 0.64);
        l = 184 + f * 98 + medium * 64 + grain * 69 - crack * 210 - pores * 320;
        const i = 4 * (x + size * y);
        l = Math.max(20, Math.min(255, l));
        pixels[i] = l * (1 - 0.71 * moss);
        pixels[i + 1] = l * (1 - 0.52 * moss);
        pixels[i + 2] = l * (1 - 0.78 * moss);
        pixels[i + 3] = 255;
        continue;
      } else if (kind === "wood") {
        l =
          174 +
          f * 81 +
          33 * Math.sin(220 * u + f * 19) +
          grain * 49 +
          27 * Math.sin(408 * u + f * 31) -
          random() ** 28 * 93;
      } else {
        const nap = noise(u, v, 64) * 0.61 + noise(u, v, 128) * 0.39;
        l = 189 + grain * 108 + 24 * Math.cos((x + y) * Math.PI) + f * 84 + nap * 78;
      }
      const i = 4 * (x + size * y);
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.min(255, Math.max(0, l));
      pixels[i + 3] = 255;
    }
  if (kind === "stone") fracture(pixels, size, random);
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return new T.MeshStandardMaterial({
    color,
    map,
    bumpMap: map,
    bumpScale: kind === "stone" ? 0.33 : kind === "fabric" ? 0.105 : 0.045,
    roughness: kind === "wood" ? 0.48 : 0.86,
  });
}

export function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d"),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of [
    [0, 1],
    [0.17, 0.54],
    [0.48, 0.14],
    [1, 0],
  ])
    g.addColorStop(p, `rgba(255,255,255,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

// Trace thin branching fissures in the albedo and bump channels together.
// Wrap sampling at the tile edges so a crack never stops at a UV seam.
function fracture(pixels, size, rand) {
  function line(x, y, angle, steps, width, depth) {
    const dir = angle;
    for (let j = 0; j < steps; j++) {
      const taper = (1 - j / steps) ** 0.56;
      angle += 0.52 * (rand() - 0.5) + 0.045 * (dir - angle);
      x += Math.cos(angle) + (rand() - 0.5) * 0.52;
      y += Math.sin(angle) + (rand() - 0.5) * 0.52;
      for (let b = -3; b <= 3; b++)
        for (let a = -3; a <= 3; a++) {
          const u = Math.round(x) + a,
            v = Math.round(y) + b;
          const d = Math.hypot(u - x, v - y);
          const r = width * taper;
          const shade =
            1 - 0.52 * Math.max(0, 1 - d / (r + 0.5)) + 0.055 * Math.max(0, 1 - Math.abs(d - r - 0.64));
          const k = 4 * (((u + size) % size) + size * ((v + size) % size));
          for (let c = 0; c < 3; c++) pixels[k + c] = Math.min(255, pixels[k + c] * shade);
        }
      if (depth && j > 8 && rand() < 0.038)
        line(
          x,
          y,
          angle + (rand() > 0.5 ? 0.87 : -0.87),
          Math.floor(steps * (0.12 + 0.27 * rand())),
          width * 0.59,
          depth - 1,
        );
    }
  }
  for (let i = 0; i < 12; i++)
    line(
      rand() * size,
      rand() * size,
      rand() * 6.28,
      40 + Math.floor(rand() * 120),
      0.88 + rand() * 1.84,
      2,
    );
}
