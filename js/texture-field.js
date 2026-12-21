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

// Slopes of a wind-blown surface, drawn from a wave spectrum rather than a
// picture of ripples: thousands of small waves of every length and heading,
// strongest downwind, added up with an inverse Fourier transform. Red and
// green hold long waves, blue and alpha short ones.
function water(random) {
  const size = 256,
    color = new Uint8Array(size * size * 4);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(6.2831853 * random());
  function line(re, im, at, step) {
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const a = at + i * step,
          b = at + j * step;
        [re[a], re[b]] = [re[b], re[a]];
        [im[a], im[b]] = [im[b], im[a]];
      }
    }
    for (let n = 2; n <= size; n *= 2) {
      for (let k = 0; k < n / 2; k++) {
        const c = Math.cos((6.2831853 * k) / n),
          s = Math.sin((6.2831853 * k) / n);
        for (let i = k; i < size; i += n) {
          const a = at + i * step,
            b = a + (n / 2) * step;
          const x = re[b] * c - im[b] * s,
            y = re[b] * s + im[b] * c;
          re[b] = re[a] - x;
          im[b] = im[a] - y;
          re[a] += x;
          im[a] += y;
        }
      }
    }
  }
  for (const [band, lo, hi] of [
    [0, 2, 22],
    [2, 5, 88],
  ]) {
    const sets = [0, 1].map(() => [new Float32Array(size * size), new Float32Array(size * size)]);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = x < size / 2 ? x : x - size,
          v = y < size / 2 ? y : y - size,
          k = Math.hypot(u, v);
        if (k < lo || k > hi) continue;
        const along = (u * 0.42 + v * 0.91) / k;
        const a = (k ** -2 * (0.2 + 0.8 * along * along) * (1 - k / hi)) ** 1;
        const p = normal() * a,
          q = normal() * a,
          i = y * size + x;
        for (const [n, w] of [u, v].entries()) {
          sets[n][0][i] = -q * w;
          sets[n][1][i] = p * w;
        }
      }
    for (const [n, [re, im]] of sets.entries()) {
      for (let y = 0; y < size; y++) line(re, im, y * size, 1);
      for (let x = 0; x < size; x++) line(re, im, x, size);
      let power = 0;
      for (const v of re) power += v * v;
      const gain = 38 / Math.sqrt(power / re.length);
      for (let i = 0; i < re.length; i++) color[i * 4 + band + n] = Math.max(0, Math.min(255, 128 + re[i] * gain));
    }
  }
  return { size, color };
}

export function pixelsFor(kind) {
  const random = seed(771);
  const size = 512,
    pixels = new Uint8Array(size * size * 4),
    relief = kind === "fabric" || kind === "water" ? null : new Float32Array(size * size);
  if (kind === "wood") {
    board(size, pixels, relief, random);
    return { size, color: pixels, normal: normalMap(relief, size) };
  }
  if (kind === "water") return water(random);
  if (kind === "fabric") {
    upholstery(size, pixels, random);
    return { size, color: pixels };
  }
  return limestone(random);
}

// Dressed limestone, 1024 pixels over 1.6 metres. Everything is laid down
// grain by grain: shell fragments, sand, pores that open along the bedding,
// the mason's chisel strokes, hairline cracks and crusts of lichen.
function limestone(random) {
  const size = 1024,
    mask = size - 1;
  const tone = new Float32Array(size * size).fill(176),
    iron = new Float32Array(size * size),
    relief = new Float32Array(size * size);
  function deposit(cx, cy, rx, ry, light, height, rust = 0, power = 1) {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      const row = 1 - ((y - cy) / ry) ** 2;
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        let f = row - ((x - cx) / rx) ** 2;
        if (f <= 0) continue;
        if (power !== 1) f = f ** power;
        const k = (y & mask) * size + (x & mask);
        tone[k] += f * light;
        relief[k] += f * height;
        if (rust) iron[k] += f * rust;
      }
    }
  }
  const spread = () => random() + random() + random() - 1.5;
  // Beds: long flat lenses of slightly different stone, some iron-stained.
  for (let n = 0; n < 210; n++) {
    const y = random() * size,
      long = 60 + random() ** 2 * 260;
    deposit(random() * size, y, long, 5 + random() * 34, spread() * 24, spread() * 0.35, random() < 0.4 ? random() * 0.5 : 0);
  }
  // Sand. Two sizes, pressed close enough that no pixel is left flat.
  for (let k = 0; k < tone.length; k++) {
    const g = random() - 0.5;
    tone[k] += g * 17;
    relief[k] += g * 0.2;
  }
  for (let n = 0; n < 92000; n++) {
    const r = 0.8 + random() ** 3 * 1.9;
    const up = random() < 0.56 ? 1 : -1;
    deposit(random() * size, random() * size, r * (1 + random() * 0.5), r, up * (5 + random() * 15), up * (0.1 + random() * 0.24));
  }
  // Pale shell fragments, thin and mostly lying flat.
  for (let n = 0; n < 1500; n++) {
    const x = random() * size,
      y = random() * size,
      long = 2 + random() ** 2 * 9,
      bend = spread() * 0.09;
    for (let i = -long; i <= long; i++)
      deposit(x + i, y + bend * i * i * 0.4, 1.3, 1.1, 26, 0.24);
  }
  // Pores gather in lines where softer beds have washed out. The lower lip
  // of each catches light, the roof stays dark.
  for (let n = 0; n < 330; n++) {
    let x = random() * size,
      y = random() * size;
    const run = 6 + random() ** 2 * 44;
    for (let i = 0; i < run; i++) {
      const r = 0.9 + random() ** 4 * 4.6;
      deposit(x, y, r * 1.4, r, -34 - random() * 44, -0.5 - r * 0.24, 0, 0.7);
      deposit(x, y + r * 1.15, r * 1.2, r * 0.45, 15, 0.14);
      x += (random() - 0.3) * 17;
      y += spread() * 3.4;
    }
  }
  // Droved finish: broken rows of parallel strokes left by a flat chisel.
  for (let patch = 0; patch < 46; patch++) {
    const x0 = random() * size,
      y0 = random() * size,
      lean = 0.42 + spread() * 0.13,
      strokes = 7 + random() * 16;
    for (let n = 0; n < strokes; n++) {
      const x = x0 + n * (7 + random() * 2.4),
        long = 20 + random() * 38,
        deep = 0.13 + random() * 0.2;
      for (let i = 0; i < long; i++) {
        if (random() < 0.13) continue;
        const f = Math.min(1, 4 * (i / long) * (1 - i / long));
        deposit(x + i * lean, y0 + i + spread() * 0.4, 1.5, 1.3, -9 * f, -deep * f);
      }
    }
  }
  // Lichen: flat crusts that spread from a point and leave a pale rim.
  for (let n = 0; n < 34; n++) {
    const x = random() * size,
      y = random() * size,
      r = 5 + random() ** 2 * 21,
      pale = random() < 0.7;
    const lobes = Array.from({ length: 11 }, () => 0.68 + random() * 0.42);
    for (let v = -Math.ceil(r * 1.2); v <= r * 1.2; v++)
      for (let u = -Math.ceil(r * 1.2); u <= r * 1.2; u++) {
        const a = ((Math.atan2(v, u) / 6.2831853 + 1) % 1) * 11,
          i = Math.floor(a),
          f = a - i;
        const edge = r * (lobes[i] + (lobes[(i + 1) % 11] - lobes[i]) * f);
        const d = Math.hypot(u, v) / edge;
        if (d > 1 || random() < 0.1 + 0.5 * d ** 6) continue;
        const k = ((Math.floor(y) + v) & mask) * size + ((Math.floor(x) + u) & mask);
        const crumb = random() - 0.5;
        tone[k] += (pale ? 20 : -26) * (0.45 + 0.75 * d ** 3) + crumb * 22;
        relief[k] += 0.2 + crumb * 0.4;
        iron[k] -= pale ? 0.09 : 0.05;
      }
  }
  const pixels = new Uint8Array(size * size * 4);
  for (let k = 0; k < tone.length; k++) {
    const l = Math.min(250, Math.max(20, tone[k])),
      r = Math.max(-0.2, Math.min(0.7, iron[k]));
    pixels[4 * k] = Math.min(255, l * (1 + 0.07 * r));
    pixels[4 * k + 1] = l * (1 - 0.06 * Math.max(0, r));
    pixels[4 * k + 2] = Math.max(0, l * (1 - 0.24 * r - 0.03));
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
            1 - (0.46 + 0.12 * Math.min(2, width)) * Math.max(0, 1 - d / (r + 0.5)) + 0.055 * Math.max(0, 1 - Math.abs(d - r - 0.64));
          const k = 4 * (((u + size) % size) + size * ((v + size) % size));
          relief[k / 4] += (shade - 1) * (1.4 + width * 0.8);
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
    line(rand() * size, rand() * size, rand() * 6.28, 9 + Math.floor(rand() * 56), 0.2 + rand() * 0.45, 1);
  for (let i = 0; i < 15; i++)
    line(rand() * size, rand() * size, rand() * 6.28, 60 + Math.floor(rand() * 220), 0.7 + rand() * 1.3, 2);
  // A few have opened far enough to hold shadow.
  for (let i = 0; i < 6; i++)
    line(rand() * size, rand() * size, 1.57 + (rand() - 0.5) * 1.6, 180 + Math.floor(rand() * 260), 1.9 + rand() * 0.9, 3);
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
