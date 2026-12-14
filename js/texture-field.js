export function seed(value) {
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Cut a board across irregular growth bands. Fibres bend around pin knots
// and occasionally split at the narrow, darker latewood edge.
function board(size, color, height, rand) {
  const bands = new Float32Array(size),
    grain = new Float32Array(size);
  const edges = [0];
  while (edges.at(-1) < size - 22) edges.push(edges.at(-1) + 5 + Math.floor(rand() * 14));
  edges.push(size);
  for (let i = 1; i < edges.length; i++) {
    const light = 151 + rand() * 66;
    for (let x = edges[i - 1]; x < edges[i]; x++) {
      const f = (x - edges[i - 1]) / (edges[i] - edges[i - 1]);
      bands[x] = light + 27 * f - 72 * f ** 6;
      grain[x] = rand() < 0.17 ? -32 : 0;
    }
  }
  const knots = [
    [0.26, 0.73, 0.086],
    [0.83, 0.25, 0.041],
    [0.47, 0.38, 0.023],
  ];
  for (let y = 0; y < size; y++) {
    const v = y / size,
      bow = 16 * v * (1 - v) * (2 * v - 1);
    for (let x = 0; x < size; x++) {
      let u = x + bow,
        scar = 0;
      for (const [cx, cy, r] of knots) {
        const dx = (x / size - cx) / r,
          dy = (v - cy) / r;
        const d = dx * dx + dy * dy * 0.42;
        if (d > 5) continue;
        u -= dx * r * size * (1 - d / 5) ** 3;
        if (d < 0.23) scar = 76 * (1 - d / 0.23);
      }
      const col = Math.floor(u) & (size - 1);
      const fibre = grain[col] * (1 - ((y + col * 7) % 41) / 41);
      const l = bands[col] + fibre - scar;
      const k = x + y * size;
      height[k] = 0.0017 * (l - 160) + fibre * 0.002;
      color[k * 4] = l + 9;
      color[k * 4 + 1] = l;
      color[k * 4 + 2] = l - 9;
      color[k * 4 + 3] = 255;
    }
  }
}

// An over-under weave, with loose threads and short snags. Stroke pairs
// have a recessed side and a raised side so the nap has direction.
function upholstery(size, color, rand) {
  const warp = [149, 185, 217, 176];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const thread = ((x >> 2) + (y >> 2)) % 2 ? x : y;
      color[k] = color[k + 1] = color[k + 2] = warp[thread % 4];
      color[k + 3] = 255;
    }
  for (let n = 0; n < 1350; n++) {
    const x = rand() * size,
      y = rand() * size;
    const len = 3 + rand() ** 4 * 32;
    const lean = (rand() - 0.5) * 0.48;
    for (let i = 0; i < len; i++) {
      const lift = (i / len) * (1 - i / len);
      const at = Math.floor(x + i * lean + 4 * lift);
      const row = (Math.floor(y + i) % size) * size;
      for (let c = 0; c < 3; c++) {
        color[4 * (row + (at % size)) + c] = 175 + 260 * lift;
        color[4 * (row + ((at + 1) % size)) + c] = 175 - 230 * lift;
      }
    }
  }
}

export function pixelsFor(kind) {
  const random = seed(771);
  const size = 512,
    pixels = new Uint8Array(size * size * 4),
    relief = kind === "fabric" ? null : new Float32Array(size * size);
  if (kind === "wood") {
    board(size, pixels, relief, random);
    return { size, color: pixels, normal: normalMap(relief, size) };
  }
  if (kind === "fabric") {
    upholstery(size, pixels, random);
    return { size, color: pixels };
  }
  // Layers of lime sediment include streaks of calcite, eroded pockets
  // and colonies of lichen. Deposits wrap across each tile boundary.
  const minerals = new Float32Array(size * size).fill(182);
  const algae = new Float32Array(size * size);
  function deposit(cx, cy, rx, ry, tone, depth, growth = 0) {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      const row = 1 - ((y - cy) / ry) ** 2;
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const f = row - ((x - cx) / rx) ** 2;
        if (f <= 0) continue;
        const k = (y & (size - 1)) * size + (x & (size - 1));
        minerals[k] += f * tone;
        relief[k] += f * depth;
        if (growth) algae[k] = Math.max(algae[k], Math.min(1, f * growth));
      }
    }
  }
  for (let bed = 0; bed < 31; bed++) {
    let y = random() * size,
      x = random() * size,
      drift = (random() - 0.5) * 0.27;
    const tone = (random() - 0.5) * 37;
    for (let i = 0; i < 24; i++) {
      const thickness = 8 + random() * 29;
      deposit(x, y, 22 + random() * 28, thickness, tone, 0.17);
      for (let n = 0; n < 29; n++) {
        const radius = 0.75 + random() ** 3 * 8;
        const hard = random() > 0.38;
        deposit(
          x + random() * 32 - 16,
          y + (random() - 0.5) * thickness * 2,
          radius * 1.5,
          radius,
          hard ? 21 : -30,
          hard ? 0.11 : -0.17,
        );
      }
      x += 13;
      drift = drift * 0.83 + (random() - 0.5) * 0.25;
      y += drift * 14;
    }
  }
  // Porous bands shed aggregates in groups. The next flake breaks off
  // close to an exposed cavity, leaving an undercut edge.
  for (let n = 0; n < 620; n++) {
    let x = random() * size,
      y = random() * size;
    for (let p = 0; p < 23; p++) {
      const r = 0.65 + random() ** 5 * 2.6;
      deposit(x, y, r * 1.18, r, -19 - random() * 42, -0.23 - random() * 0.36);
      x += (random() - 0.5) * 11;
      y += (random() - 0.5) * 7;
    }
  }
  for (let colony = 0; colony < 23; colony++) {
    let x = random() * size,
      y = random() * size;
    for (let i = 0; i < 81; i++) {
      deposit(x, y, 1 + random() * 4, 1 + random() * 3, -14, 0.18, 0.65 + random() * 0.68);
      x += (random() - 0.5) * 8;
      y += (random() - 0.5) * 7;
    }
  }
  for (let k = 0; k < minerals.length; k++) {
    const l = Math.min(255, Math.max(24, minerals[k]));
    const moss = algae[k];
    pixels[4 * k] = l * (1 - 0.71 * moss);
    pixels[4 * k + 1] = l * (1 - 0.45 * moss);
    pixels[4 * k + 2] = l * (1 - 0.79 * moss);
    pixels[4 * k + 3] = 255;
  }
  fracture(pixels, relief, size, random);
  return { size, color: pixels, normal: normalMap(relief, size) };
}

// Central differences with wrapped neighbours give tangent-space normals
// that stay continuous when a texture repeats around a column or rail.
function normalMap(height, size) {
  const pixels = new Uint8Array(size * size * 4);
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = height[y * size + ((x - 1) & mask)] - height[y * size + ((x + 1) & mask)];
      const dy = height[((y - 1) & mask) * size + x] - height[((y + 1) & mask) * size + x];
      const s = 127 / Math.sqrt(1 + dx * dx + dy * dy);
      const i = 4 * (x + y * size);
      pixels[i] = Math.round(128 + dx * s);
      pixels[i + 1] = Math.round(128 + dy * s);
      pixels[i + 2] = Math.round(128 + s);
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}

// Trace thin branching fissures in the colour and height channels together.
// Wrap sampling at the tile edges so a crack never stops at a UV seam.
function fracture(pixels, relief, size, rand) {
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
          relief[k / 4] += (shade - 1) * 1.45;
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
  // Short hairline clusters between the deeper branching breaks.
  for (let i = 0; i < 48; i++)
    line(rand() * size, rand() * size, rand() * 6.28, 9 + Math.floor(rand() * 56), 0.32 + rand() * 0.6, 1);
  for (let i = 0; i < 12; i++)
    line(rand() * size, rand() * size, rand() * 6.28, 40 + Math.floor(rand() * 120), 0.88 + rand() * 1.84, 2);
}

// This module is also the worker entry point. Transfer the pixel store
// once per pattern, independent of colour, repeat count and material.
if (typeof document === "undefined" && typeof self !== "undefined") {
  self.onmessage = ({ data: kind }) => {
    const pattern = pixelsFor(kind);
    const buffers = [pattern.color.buffer];
    if (pattern.normal) buffers.push(pattern.normal.buffer);
    self.postMessage({ kind, pattern }, buffers);
  };
}
