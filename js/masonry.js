import * as T from "three";
import { seed } from "./materials.js?v=742c692553";

// One indexed mesh per pier. Rings describe the section of a worn stone
// along a straight shaft or along the changing normal of an elliptical arch.
export function masonry(index, bay) {
  const random = seed(5317 + index * 4981);
  const weather = seed(21735 + index * 3329);
  const positions = [],
    colors = [],
    uv = [],
    triangles = [];
  const tau = Math.PI * 2;
  const bow = (random() - 0.5) * 0.094;
  const lean = (random() - 0.5) * 0.17;
  const broad = 0.34 + random() * 0.084;
  const roundRect = (x) => Math.sign(x) * Math.abs(x) ** 0.74;
  const base = (y) => broad + 0.24 * Math.exp(-y * 3.9) + 0.135 * Math.max(0, y - 2.43) ** 1.6;
  const axis = (y) => (y / 4.53) * (lean + bow * (4.53 - y));
  function profile(t, a) {
    const y = t * 4.53,
      r = base(y);
    return new T.Vector3(axis(y) + r * roundRect(Math.cos(a)), y, r * roundRect(Math.sin(a)));
  }

  function block(point, length, width, top = false) {
    const N = 44,
      M = Math.max(10, Math.ceil(length * 24));
    const offset = positions.length / 3;
    const shift = random(),
      start = random(),
      taper = (random() - 0.5) * 0.075;
    const brightness = 0.76 + 0.29 * random();
    const dents = Array.from({ length: 9 }, () => ({
      a: random() * tau,
      t: random(),
      radius: 0.07 + 0.25 * random(),
      depth: 0.04 + random() * 0.18,
    }));
    // Chips break off the exposed corners of a course. Two planar cuts
    // meet at an off-centre point and taper back into the face.
    const spalls = Array.from({ length: 7 }, () => ({
      x: weather(),
      upper: weather() > 0.42,
      width: 0.012 + weather() * 0.067,
      length: 0.048 + weather() * 0.177,
      depth: 0.055 + weather() * 0.19,
      skew: weather() - 0.5,
    }));
    const runoff = Array.from({ length: 3 }, () => ({
      x: weather(),
      length: 0.19 + weather() * 0.91,
      width: 0.023 + weather() * 0.096,
      drift: (weather() - 0.5) * 0.08,
    }));
    const wrap = (d) => d - Math.round(d);
    for (let j = 0; j <= M; j++) {
      const t = j / M;
      for (let i = 0; i <= N; i++) {
        const a = (tau * i) / N;
        const end = Math.min(t, 1 - t);
        const bevel = Math.max(0, 1 - (end * length) / 0.084) ** 2;
        // Corners lose more material than the faces. Localized cavities
        // continue around the texture seam by measuring chord distance.
        let wear = 0;
        for (const d of dents) {
          const dist = (2 - 2 * Math.cos(a - d.a) + ((t - d.t) * length * 2.7) ** 2) / (d.radius * d.radius);
          if (dist < 1) wear += d.depth * (1 - dist);
        }
        for (const chip of spalls) {
          const down = ((chip.upper ? 1 - t : t) * length) / chip.length;
          if (down > 1) continue;
          const across = wrap(i / N - chip.x) / chip.width - chip.skew * down;
          const cut = 1 - down - Math.abs(across) * (across < 0 ? 1.4 : 0.82);
          if (cut > 0) wear += chip.depth * cut;
        }
        wear = Math.min(wear, 0.34);
        const radial = 1 + taper * (t - 0.5) - wear - bevel * 0.093;
        const v = point(t, a, radial);
        positions.push(v.x, v.y, v.z);
        uv.push(shift + (width * i) / N, start + t * length * 0.87);
        let wet = 0;
        for (const streak of runoff) {
          const down = (1 - t) / streak.length;
          if (down >= 1) continue;
          const across = wrap(i / N - streak.x - down * streak.drift) / (streak.width * (1 - 0.7 * down));
          wet += Math.max(0, 1 - across * across) * (1 - down) ** 1.4;
        }
        const damp = Math.min(1, 0.67 * wet + 0.85 * Math.exp(-v.y * 1.8) + (top ? 0.11 : 0));
        const occlusion = brightness * (1 - 0.44 * bevel) * (1 - 1.8 * wear) * 0.93;
        colors.push(
          occlusion * (1 - 0.68 * damp),
          occlusion * (1 - 0.48 * damp),
          occlusion * (1 - 0.74 * damp),
        );
        const k = offset + j * (N + 1) + i;
        if (i && j) triangles.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1);
      }
    }
    // Close the exposed ends so gaps reveal dark stone rather than sky.
    for (const [row, t] of [
      [0, 0],
      [M, 1],
    ]) {
      const p = point(t, 0, 0),
        center = positions.length / 3;
      positions.push(p.x, p.y, p.z);
      colors.push(0.17, 0.15, 0.12);
      uv.push(0, 0);
      for (let i = 0; i < N; i++) {
        const k = offset + row * (N + 1) + i;
        triangles.push(center, k, k + 1);
      }
    }
  }
  // Uneven bedding planes and slightly offset courses replace the turned shaft.
  const cuts = [
    -0.05,
    0.41 + random() * 0.16,
    1.1 + random() * 0.22,
    1.71 + random() * 0.3,
    2.58 + random() * 0.11,
    3.09,
    3.56,
    4.01,
    4.55 + random() * 0.18,
  ];
  // Adjacent blocks meet on the same tilted bedding plane.
  const slopes = cuts.map(() => [(weather() - 0.5) * 0.14, (weather() - 0.5) * 0.11]);
  for (let n = 1; n < cuts.length; n++) {
    const lo = cuts[n - 1],
      hi = cuts[n],
      bias = (random() - 0.5) * 0.055;
    block(
      (t, a, r) => {
        const y = T.MathUtils.lerp(lo - 0.009, hi + 0.009, t);
        const thick = (base(y) + bias) * r;
        const x = thick * roundRect(Math.cos(a)),
          z = thick * roundRect(Math.sin(a));
        const slopeX = T.MathUtils.lerp(slopes[n - 1][0], slopes[n][0], t);
        const slopeZ = T.MathUtils.lerp(slopes[n - 1][1], slopes[n][1], t);
        return new T.Vector3(axis(y) + x, y + x * slopeX + z * slopeZ, z);
      },
      hi - lo,
      2.05,
    );
  }
  for (const side of [-1, 1]) {
    const segments = 7;
    let lo = 0;
    for (let j = 1; j <= segments; j++) {
      const hi = ((j + (j === segments ? 0 : (random() - 0.5) * 0.54)) * Math.PI) / (2 * segments);
      const setback = (weather() - 0.5) * 0.044;
      const depth = 0.33 + 0.065 * random(),
        height = 0.23 + random() * 0.08;
      block(
        (t, a, r) => {
          const angle = T.MathUtils.lerp(lo - 0.004, hi + 0.004, t);
          const bulge = r * roundRect(Math.cos(a)) * height;
          return new T.Vector3(
            side * (bay / 2 - (bay / 2 - 0.22 + bulge) * Math.cos(angle)),
            2.73 + (1.78 + bulge) * Math.sin(angle),
            r * depth * roundRect(Math.sin(a)) + setback,
          );
        },
        (hi - lo) * 2.4,
        1.66,
        true,
      );
      lo = hi;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return { geometry, profile };
}
