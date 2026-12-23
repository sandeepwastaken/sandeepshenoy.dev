// The chrome mark without a GPU. It shades the same normal field as the
// WebGL version, but bakes everything that holds still and only moves the
// light: one lookup per pixel per frame. Craft sorts and fills real cube
// faces, so all three headline words work the same way.
const N = 360;
const bar = (y, c, w) => Math.exp(-(((y - c) / w) ** 2));
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const size = N;

// The thickness, as slices of the solid from its back face up to the ridge and
// on to the front. Each one is lit by the facet it cuts through.
const RISE = 0.046,
  SLOPE = 0.036;
function slices(field) {
  const reach = Math.ceil(SLOPE * N) + 2,
    inset = new Float32Array(N * N).fill(reach),
    ox = new Float32Array(N * N),
    oy = new Float32Array(N * N);
  const solid = (x, y) => x >= 0 && y >= 0 && x < N && y < N && field[4 * (y * N + x) + 3] > 127;
  const rim = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) if (!solid(x, y) && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) rim.push([x, y]);
  for (const [a, b] of rim)
    for (let y = Math.max(0, b - reach); y <= Math.min(N - 1, b + reach); y++)
      for (let x = Math.max(0, a - reach); x <= Math.min(N - 1, a + reach); x++) {
        const d = Math.hypot(x - a, y - b),
          k = y * N + x;
        if (d < inset[k]) [inset[k], ox[k], oy[k]] = [d, a - x, b - y];
      }
  const count = 22;
  return Array.from({ length: count }, (_, i) => {
    const z = -0.5 + (i / (count - 1)) * 1.5,
      start = Math.abs(z) * SLOPE * N;
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const g = c.getContext("2d"),
      image = g.createImageData(N, N);
    for (let k = 0; k < N * N; k++) {
      const alpha = field[4 * k + 3];
      if (!alpha) continue;
      const d = Math.hypot(ox[k], oy[k]) || 1,
        nx = ox[k] / d,
        ny = -oy[k] / d;
      const sky = Math.max(0, -0.34 * nx + 0.86 * ny + 0.14) ** 2.6,
        side = Math.max(0, 0.86 * nx + 0.1 * ny + 0.13) ** 5,
        under = Math.max(0, -0.46 * nx - 0.74 * ny + 0.11) ** 6;
      const tone = 255 * Math.min(1, (0.03 + 0.34 * sky + 0.2 * side + 0.1 * under) * (0.6 + 0.4 * Math.max(0, z))) ** 0.8;
      image.data[4 * k] = image.data[4 * k + 1] = image.data[4 * k + 2] = tone;
      image.data[4 * k + 3] = 255 * Math.min(1, Math.max(0, (inset[k] - start) / 1.6));
    }
    g.putImageData(image, 0, 0);
    return { z: z * RISE, c };
  });
}
export function painter(canvas, field, scratch) {
  const stack = slices(field);
  const top = document.createElement("canvas");
  top.width = top.height = N;
  const face = top.getContext("2d");
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d");
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = N;
  const plate = sheet.getContext("2d");
  const image = plate.createImageData(N, N);
  const pixels = image.data;
  const at = [],
    still = [],
    gain = [],
    axis = [],
    perp = [],
    cover = [];
  const slot = new Int32Array(N * N).fill(-1);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = y * N + x,
        alpha = field[4 * k + 3];
      if (alpha < 2) continue;
      const u = (x + 0.5) / N,
        v = 1 - (y + 0.5) / N;
      const nx = (field[4 * k] / 255) * 2 - 1,
        ny = (field[4 * k + 1] / 255) * 2 - 1;
      const nz = Math.sqrt(Math.max(0.006, 1 - nx * nx - ny * ny));
      const rho = Math.min(1, Math.hypot(nx, ny));
      const rough = scratch ? step(0.17, 0.6, (scratch[4 * k] / 255) * 1.9) : 0.35;
      const rim = step(0.74, 0.97, rho),
        hot = step(0.91, 0.996, rho),
        soft = step(0.45, 0.86, rho);
      const face = 0.01 + 0.026 * (ny * 0.5 + 0.5) ** 2.35 * nz + 0.012 * step(-0.25, 0.75, u) * (1 - step(0.25, 1.05, v));
      const cards =
        bar(u * 0.68 + v * 0.58 + nx * 0.16, 0.72, 0.16) * 0.03 +
        bar(u * 0.28 - v * 0.82 + ny * 0.17, -0.32, 0.2) * 0.02 +
        bar(u * 0.92 + v * 0.1 + nx * 0.1, 0.4, 0.11) * 0.014;
      const env =
        bar(ny, 0.7, 0.034) * 0.16 + bar(ny, -0.58, 0.042) * 0.07 + bar(nx, 0.86, 0.05) * 0.08 + bar(nx, -0.82, 0.048) * 0.05;
      slot[k] = at.length;
      at.push(k);
      cover.push(alpha);
      still.push(face + cards * (0.48 + 0.57 * rough) + env * rim * (0.7 + 0.3 * rough) + hot * 0.045 + soft * 0.018 + rho ** 16 * 0.05);
      gain.push((0.72 + 1.25 * hot) * (0.55 + 0.63 * rough) * (0.72 + 0.85 * (1 - nz)));
      axis.push((u * 0.72 + v * 0.55 + nx * 0.32 - ny * 0.2) * 1.35 + 4);
      perp.push(Math.round((u * 0.55 - v * 0.72 + 0.72) * 200));
    }
  // Red bends inward and blue outward, as in the lens pass.
  const lens = [1, -1].map((s) =>
    Int32Array.from(at, (k) => {
      const x = k % N,
        y = Math.floor(k / N);
      const x2 = Math.round(x + (x - N / 2) * 0.007 * s),
        y2 = Math.round(y + (y - N / 2) * 0.007 * s);
      return slot[Math.min(N - 1, Math.max(0, y2)) * N + Math.min(N - 1, Math.max(0, x2))];
    }),
  );
  const band = Float32Array.from({ length: 1024 }, (_, i) => {
    const d = i / 1024 - 0.5,
      far = ((i / 1024 + 0.5) % 1) - 0.5;
    return bar(d, 0, 0.034) + 0.2 * bar(far, 0, 0.1) + 0.035 * bar(d, 0, 0.095) + 0.01 * bar(d, 0, 0.3);
  });
  const light = new Uint8ClampedArray(at.length),
    offset = new Float32Array(256),
    warm = new Float32Array(256);
  const count = at.length;
  function shade(t, tx, ty) {
    for (let i = 0; i < 256; i++) {
      const p = i / 200 - 0.72;
      offset[i] =
        0.022 * (Math.sin(p * 7.3 + t * 0.35) * 0.5 + Math.sin(p * 13.1 - t * 0.22) * 0.3 + Math.sin(p * 23.7 + t * 0.51) * 0.2) -
        t * 0.08 + tx * 0.069 - ty * 0.043;
      warm[i] = 0.85 + 0.3 * Math.sin(p * 9.7 + t * 0.3);
    }
    for (let i = 0; i < count; i++) {
      const p = perp[i],
        phase = axis[i] + offset[p];
      light[i] = 255 * (still[i] + band[((phase - Math.floor(phase)) * 1024) | 0] * gain[i] * warm[p]) ** 0.92;
    }
    const [red, blue] = lens;
    for (let i = 0; i < count; i++) {
      const o = at[i] * 4;
      pixels[o] = red[i] < 0 ? 0 : light[red[i]];
      pixels[o + 1] = light[i];
      pixels[o + 2] = blue[i] < 0 ? 0 : light[blue[i]];
      pixels[o + 3] = cover[i];
    }
    plate.putImageData(image, 0, 0);
  }

  // Same lattice as the WebGL cubes: .06 of the mark per cell.
  const cubes = [];
  const chance = (x, y) => {
    const v = Math.sin(x * 71.3 + y * 163.7) * 2819.31;
    return v - Math.floor(v);
  };
  for (let j = -7; j < 7; j++)
    for (let i = -7; i < 7; i++) {
      const x = (i + 0.5) * 0.06,
        y = (j + 0.5) * 0.06;
      let hit = false;
      for (let b = -4; b <= 4 && !hit; b++)
        for (let a = -4; a <= 4; a++) {
          const k = Math.round((0.5 - y + b * 0.0073) * N) * N + Math.round((0.5 + x + a * 0.0073) * N);
          if (field[4 * k + 3] > 16) {
            hit = true;
            break;
          }
        }
      if (hit) cubes.push({ x, y, seed: chance(x, y), a: chance(x + 3.72, y + 3.72) - 0.5, b: chance(x - 2.56, y - 2.56) - 0.5 });
    }
  const sides = [
    [0, 0, 1],
    [0, 0, -1],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ];
  function scatter(t, phase) {
    const faces = [];
    const zoom = 2 / (1 + 0.62 * phase);
    for (const c of cubes) {
      const delay = 0.16 * (0.5 - c.y) + 0.125 * c.seed;
      const split = step(delay, delay + 0.71, phase);
      const f = t * (0.71 + c.seed * 0.38) + c.seed * 41;
      const dx = Math.sin(f),
        dy = Math.cos(f * 1.3),
        dz = Math.sin(f * 0.84);
      const yaw = split * ((c.seed - 0.5) * 3.6 + 0.37 * dx),
        pitch = split * (c.a * 2.7 + 0.36 * dy);
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const turn = (x, y, z) => [cy * x + sy * z, sp * sy * x + cp * y - sp * cy * z, -cp * sy * x + sp * y + cp * cy * z];
      const half = 0.03 * (1 - 0.19 * split),
        deep = half * step(0, 0.27, split);
      const ox = c.x + split * (c.x * 0.34 + (c.seed - 0.5) * 0.14 + dx * 0.024),
        oy = c.y + split * (c.y * 0.19 + c.a * 0.11 + dy * 0.024 + 0.065 - 0.022 * split),
        oz = split * (c.b * 0.41 + dz * 0.024);
      for (const n of sides) {
        const m = turn(...n);
        if (split < 0.02 && !(n[2] > 0)) continue;
        const u = n[2] ? [n[2], 0, 0] : [0, 0, n[0] ? -n[0] : 1],
          v = n[1] ? [1, 0, 0] : [0, 1, 0];
        const centre = turn(n[0] * half, n[1] * half, n[2] * deep);
        const z = oz + centre[2];
        // Facing away from the eye, which sits 1/.54 in front.
        if (m[0] * (ox + centre[0]) + m[1] * (oy + centre[1]) + m[2] * (z - 1.85) > 0) continue;
        const corners = [
          [-1, 1],
          [1, 1],
          [1, -1],
          [-1, -1],
        ].map(([a, b]) => {
          const p = turn(
            n[0] * half + (u[0] * a + v[0] * b) * half,
            n[1] * half + (u[1] * a + v[1] * b) * half,
            n[2] * deep + (u[2] * a + v[2] * b) * deep,
          );
          const w = 1 - 0.54 * (oz + p[2]);
          return [N / 2 + (((ox + p[0]) * zoom) / w) * (N / 2), N / 2 - (((oy + p[1]) * zoom) / w) * (N / 2)];
        });
        const card = (c.x + 0.5) * 1.45 + (c.y + 0.5) * 0.68 + m[0] * 0.39 + m[1] * 0.26 - t * 0.04;
        const q = card - Math.floor(card);
        const spec = bar(q, 0.54, 0.105) + 0.5 * bar(q, 0.36, 0.022);
        faces.push({ z, corners, c, split, front: n[2] > 0, metal: 0.047 + 0.16 * Math.abs(m[1]) + 0.045 * m[0] + 0.42 * spec, spec });
      }
    }
    faces.sort((a, b) => a.z - b.z);
    ctx.lineJoin = "round";
    for (const { corners, c, split, front, metal, spec } of faces) {
      ctx.beginPath();
      corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      if (split > 0.015 || !front) {
        const tone = Math.min(255, Math.round(255 * metal ** 0.92));
        ctx.globalAlpha = front ? step(0.015, 0.3, split) : step(0, 0.16, split);
        ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(236,238,242,${0.2 + 0.45 * Math.min(1, spec)})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      if (front) {
        // The front carries its own piece of the mark.
        const [a, b, , d] = corners,
          s = 0.06 * N;
        ctx.save();
        ctx.globalAlpha = 1 - 0.56 * step(0, 0.68, split);
        ctx.transform((b[0] - a[0]) / s, (b[1] - a[1]) / s, (d[0] - a[0]) / s, (d[1] - a[1]) / s, a[0], a[1]);
        const seam = split > 0 ? 0 : 0.6;
        ctx.drawImage(sheet, (c.x + 0.47) * N, (0.47 - c.y) * N, s, s, -seam, -seam, s + 2 * seam, s + 2 * seam);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
  return (t, tx, ty, phase, lean = [0, 0]) => {
    shade(t, tx, ty);
    ctx.clearRect(0, 0, N, N);
    if (phase < 0.2) {
      // The page tilts this canvas, so depth is a slide against that tilt.
      const sx = Math.tan(lean[0]) * N,
        sy = -Math.tan(lean[1]) * N,
        slant = Math.min(1, Math.hypot(sx, sy) / (0.2 * N)),
        fit = 1 / (1 + 0.62 * phase);
      ctx.save();
      ctx.translate(N / 2, N / 2);
      ctx.scale(fit, fit);
      ctx.translate(-N / 2, -N / 2);
      ctx.globalAlpha = 1 - phase / 0.2;
      if (slant < 0.03) ctx.drawImage(sheet, 0, 0);
      else
        stack.forEach(({ z, c }, i) => {
          if (z < 0) return ctx.drawImage(c, z * sx, z * sy);
          // Each slice carries its own ring of the flat mark up the side.
          face.globalAlpha = 1;
          face.globalCompositeOperation = "copy";
          face.drawImage(sheet, 0, 0);
          if (i < stack.length - 1) {
            face.globalCompositeOperation = "lighter";
            face.globalAlpha = slant * 0.5;
            face.drawImage(c, 0, 0);
            face.globalAlpha = 1;
          }
          if (z > 0) {
            face.globalCompositeOperation = "destination-in";
            face.drawImage(c, 0, 0);
          }
          ctx.drawImage(top, z * sx, z * sy);
        });
      // Bloom: the bright rim alone survives being multiplied by itself.
      const lift = slant < 0.03 ? sheet : top;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha *= 0.16;
      for (const r of [3, 6]) ctx.drawImage(lift, RISE * sx - r, RISE * sy - r, N + 2 * r, N + 2 * r);
      ctx.restore();
    }
    if (phase > 0) scatter(t, phase);
  };
}
