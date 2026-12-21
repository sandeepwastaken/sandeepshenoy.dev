import * as T from "three";
import { seed } from "./materials.js?v=95d6bec91e";

// A round pier carrying half an arch on each side, built the way a mason
// would: a spreading foot, courses of curved blocks, a capital, wedge-shaped
// voussoirs, and rubble filling the spandrel between neighbouring arches.
// Every block is its own pillowed solid, chipped and weathered on its own,
// set around a mortar core.
export const spring = 2.84;
const reach = 2.6,
  rise = 1.44,
  ring = 0.36;
// Underside of the arch at a distance from the middle of a bay.
export const soffit = (x) => spring + rise * Math.sqrt(Math.max(0, 1 - (x / reach) ** 2));
export const front = { ring: 0.3, wall: 0.25, pier: 0.37 };
const plan = [
  [-0.03, 0.17],
  [0.17, 0.33],
];
const cap = [
  [2.4, 2.62],
  [2.62, spring],
];
// Radius of the pier: a foot that spreads, a shaft with a slight belly,
// and a throat that opens out under the arches.
const half = (y) =>
  y < 0.17
    ? 0.545
    : y < 0.33
      ? 0.485
      : 0.372 + 0.045 * Math.exp(-(y - 0.33) * 2.2) + 0.018 * Math.sin((Math.min(2.4, y) - 0.33) * 1.5) + 0.15 * Math.max(0, (y - 2.36) / 0.48) ** 1.5;
// Between a circle and a square, so it sits under the arches either side.
// Looked up, since every point on the pier asks.
const plump = Float32Array.from({ length: 2049 }, (_, i) => {
  const a = (i / 2048) * Math.PI * 2;
  return (Math.abs(Math.cos(a)) ** 2.5 + Math.abs(Math.sin(a)) ** 2.5) ** -0.4;
});
const round = (a) => {
  const t = (((a / (Math.PI * 2)) % 1) + 1) % 1 * 2048,
    i = Math.floor(t);
  return plump[i] + (plump[Math.min(2048, i + 1)] - plump[i]) * (t - i);
};

// The outside of the pier at a height and a compass angle.
export function face(y, a) {
  const r = half(y) * round(a);
  return new T.Vector3(r * Math.cos(a), y, r * Math.sin(a));
}
// A point on the front of the arch ring, measured up from the springing.
export function onRing(side, angle, across, z = front.ring) {
  return new T.Vector3(
    side * (3 - (reach + across) * Math.cos(angle)),
    spring + (rise + across) * Math.sin(angle),
    z,
  );
}

export function masonry(index, bay, detail = 0) {
  const random = seed(5317 + index * 4981);
  const positions = [],
    normals = [],
    colors = [],
    uv = [],
    triangles = [];
  const spacing = [0.042, 0.08, 0.15][detail];
  const around = (v) => (random() - 0.5) * 2 * v;

  // size: half extents in metres. place: local metres to the pier.
  function block(size, place, { worn = 1, tint = 1, bevel = 0.045, pillow = 0.012, crumble = false, hide = [] } = {}) {
    const [a, b, c] = size;
    const r = Math.min(bevel * (0.75 + random() * 0.6), a * 0.55, b * 0.55, c * 0.55);
    // Broken corners and arrises are planes, so a chip leaves a flat facet
    // with its own sharp edge instead of a soft dimple.
    const cuts = [];
    const chips = Math.round((2.4 + random() * 4.6) * worn);
    for (let n = 0; n < chips; n++) {
      const s = [random() < 0.5 ? -1 : 1, random() < 0.5 ? -1 : 1, random() < 0.86 ? 1 : -1];
      const lean = [0.35 + random(), 0.35 + random(), 0.35 + random()];
      // One weak axis turns a corner break into a long spall.
      if (random() < 0.6) lean[Math.floor(random() * 3)] *= 0.16;
      const l = Math.hypot(...lean);
      const nrm = lean.map((v, i) => (v / l) * s[i]);
      const corner = a * Math.abs(nrm[0]) + b * Math.abs(nrm[1]) + c * Math.abs(nrm[2]);
      cuts.push({ nrm, d: corner - r * 0.42 - (0.004 + random() ** 2.6 * 0.058) });
    }
    // Some blocks have split. The break runs across the face, and one side
    // has settled a few millimetres back from the other.
    const split = worn && random() < 0.2 ? { x: around(a * 0.6), lean: around(0.9), d: 0.005 + random() * 0.007, bend: around(0.03) } : null;
    // Weather takes a few millimetres off the middle of a bed unevenly.
    const hollows = Array.from({ length: crumble ? Math.min(60, Math.ceil(a * b * 70) + 6) : 5 }, () => ({
      x: around(a),
      y: around(b),
      r: crumble ? 0.05 + random() * 0.1 : 0.05 + random() * 0.2,
      // Pointing washes out in some places and stands proud in others.
      d: crumble ? (random() - 0.4) * 0.034 : (random() - 0.35) * 0.019 * worn,
    }));
    const warm = (random() - 0.5) * 0.085;
    const tone = tint * (0.83 + random() * 0.27);
    const shift = [random(), random()];
    const turn = random() < 0.5 ? 1 : -1;
    const scale = 0.62;
    const p = [0, 0, 0],
      q = [0, 0, 0];
    function solid(x, y, z, out) {
      p[0] = x;
      p[1] = y;
      p[2] = z;
      let l = 0;
      for (let i = 0; i < 3; i++) {
        const inner = Math.max(r - size[i], Math.min(size[i] - r, p[i]));
        q[i] = p[i] - inner;
        p[i] = inner;
        l += q[i] * q[i];
      }
      l = Math.sqrt(l) || 1;
      for (let i = 0; i < 3; i++) p[i] += (q[i] / l) * r;
      p[2] -= Math.sign(z) * pillow * ((x / a) ** 4 + (y / b) ** 4) * Math.min(1, Math.abs(z / c));
      if (split) {
        const off = x - split.x - y * split.lean - split.bend * Math.sin(y * 31);
        if (off > 0) p[2] -= Math.sign(z) * split.d * Math.min(1, off / 0.012);
      }
      for (const h of hollows) {
        const f = 1 - ((x - h.x) ** 2 + (y - h.y) ** 2) / (h.r * h.r);
        if (f > 0) p[2] -= Math.sign(z) * h.d * f * f;
      }
      for (const { nrm, d } of cuts) {
        const over = p[0] * nrm[0] + p[1] * nrm[1] + p[2] * nrm[2] - d;
        if (over > 0) for (let i = 0; i < 3; i++) p[i] -= nrm[i] * over;
      }
      return place(p[0], p[1], p[2], out);
    }
    const lines = (h, fine) => {
      const inner = h - r;
      const n = Math.max(1, Math.round((2 * inner) / (fine ? spacing : 0.4)));
      const near = fine && !detail ? [0.16, 0.36, 0.64] : [0.45];
      const out = [-h, ...near.map((f) => -h + r * f)];
      for (let i = 0; i <= n; i++) out.push(-inner + (2 * inner * i) / n);
      out.push(...near.reverse().map((f) => h - r * f), h);
      return out;
    };
    const v = new T.Vector3(),
      du = new T.Vector3(),
      dv = new T.Vector3();
    for (const [axis, sign] of [
      [2, 1],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [2, -1],
    ]) {
      if (hide.includes(axis * 2 + (sign > 0 ? 1 : 0))) continue;
      const i1 = (axis + 1) % 3,
        i2 = (axis + 2) % 3;
      const seen = axis === 2 ? sign > 0 : true;
      const us = lines(size[i1], seen),
        vs = lines(size[i2], seen);
      const base = positions.length / 3;
      const at = [0, 0, 0];
      at[axis] = sign * size[axis];
      const point = (s, t, out) => {
        at[i1] = s;
        at[i2] = t;
        return solid(at[0], at[1], at[2], out);
      };
      for (let j = 0; j < vs.length; j++)
        for (let i = 0; i < us.length; i++) {
          const s = us[i],
            t = vs[j];
          point(s, t, v);
          const e = 0.003,
            es = s > 0 ? -e : e,
            et = t > 0 ? -e : e;
          point(s + es, t, du).sub(v).multiplyScalar(Math.sign(es));
          point(s, t + et, dv).sub(v).multiplyScalar(Math.sign(et));
          du.cross(dv).normalize().multiplyScalar(sign);
          if (mirrored) du.negate();
          positions.push(v.x, v.y, v.z);
          normals.push(du.x, du.y, du.z);
          // Texture in metres, so grain is the same size on every stone.
          const flat = axis === 0 ? [t, at[1]] : axis === 1 ? [at[0], at[2]] : [at[0], at[1]];
          if (axis === 0) flat[0] = at[2];
          uv.push(shift[0] + flat[0] * scale * turn, shift[1] + flat[1] * scale);
          // Dirt settles where water dries: the arris, and low on the wall.
          const edge = Math.min(size[i1] - Math.abs(s), size[i2] - Math.abs(t));
          // The rounded arris is rubbed pale and clean in patches. Past it the
          // side of the block drops into the joint and out of the light.
          const rub = 0.24 * Math.exp(-(((edge - r * 0.42) / (r * 0.3)) ** 2)) * Math.max(0, random() * 1.5 - 0.2);
          const joint = crumble ? 0.9 + random() * 0.2 : 1 + rub - 0.5 * Math.exp(-edge / (r * 0.13));
          const damp = 0.42 * Math.exp(-Math.max(0, v.y) * 2.6);
          const ledge = axis === 1 && sign > 0 ? 0.2 : 0;
          const l = tone * joint * (1 - damp * 0.72);
          colors.push(l * (1 + warm - damp * 0.2 - ledge), l * (1 - ledge * 0.35), l * (1 - warm * 1.3 - damp * 0.26 - ledge * 0.55));
        }
      const w = us.length;
      const flip = sign < 0 !== mirrored;
      for (let j = 1; j < vs.length; j++)
        for (let i = 1; i < w; i++) {
          const k = base + j * w + i;
          if (flip) triangles.push(k - w - 1, k, k - w, k - w - 1, k - 1, k);
          else triangles.push(k - w - 1, k - w, k, k - w - 1, k, k - 1);
        }
    }
  }
  let mirrored = false;
  const mortar = { worn: 0, tint: 0.66, bevel: 0.004, pillow: 0, crumble: true };
  const straight = (cx, cy, cz, tilt = 0) => (x, y, z, out) =>
    out.set(cx + x - y * tilt, cy + y + x * tilt, cz + z);

  // Pier. Each course is a ring of two or three curved stones, turned from
  // the one below so the vertical joints never line up.
  const tau = Math.PI * 2;
  function course(lo, hi, count, options) {
    const h = (hi - lo) / 2 - 0.004,
      cy = (lo + hi) / 2,
      deep = 0.11;
    const start = random() * tau,
      tip = around(0.006),
      off = [around(0.007), around(0.007)];
    const joints = Array.from({ length: count + 1 }, (_, i) => start + (tau * (i + (i % count ? around(0.13) : 0))) / count);
    for (let i = 1; i < joints.length; i++) {
      const mid = (joints[i] + joints[i - 1]) / 2,
        r0 = half(cy);
      const w = ((joints[i] - joints[i - 1]) / 2) * r0 - 0.004;
      const proud = around(0.007);
      block(
        [w, h, deep],
        (x, y, z, out) => {
          const a = mid - x / r0,
            r = (half(cy + y) + proud + z - deep) * round(a);
          return out.set(r * Math.cos(a) + off[0], cy + y + x * tip, r * Math.sin(a) + off[1]);
        },
        { hide: [4], ...options },
      );
    }
  }
  for (const [lo, hi] of plan) course(lo, hi, 3, { worn: 1.5, bevel: 0.06 });
  const beds = [plan[1][1]];
  const rows = 7;
  for (let i = 1; i < rows; i++) beds.push(0.33 + ((cap[0][0] - 0.33) * (i + around(0.2))) / rows);
  beds.push(cap[0][0]);
  for (let i = 1; i < beds.length; i++) course(beds[i - 1], beds[i], 2 + ((i + index + 9) % 2), { worn: 1.2, bevel: 0.055 });
  for (const [lo, hi] of cap) course(lo, hi, 3, { worn: 1, bevel: 0.055 });
  for (let i = 0; i < 9; i++)
    block(
      [Math.PI, spring / 18, 0.05],
      (x, y, z, out) => {
        const h = Math.max(0, (spring * (i + 0.5)) / 9 + y);
        const r = (half(h) - 0.082 + z) * round(x);
        return out.set(-r * Math.cos(x), h, r * Math.sin(x));
      },
      { ...mortar, hide: [4] },
    );
  block([0.36, 0.012, 0.36], straight(0, spring - 0.02, 0), mortar);

  // Arches. A keystone closes the right-hand arch of every pier.
  for (const side of [-1, 1]) {
    mirrored = side < 0;
    const count = 10,
      key = 0.062;
    const limit = Math.PI / 2 - key;
    const cutsAt = Array.from({ length: count + 1 }, (_, i) =>
      i === 0 || i === count ? (i / count) * limit : ((i + around(0.13)) / count) * limit,
    );
    const wedge = (lo, hi, extra, proud, options) => {
      const mid = (lo + hi) / 2;
      const length = Math.hypot(reach * Math.sin(mid), rise * Math.cos(mid)) * (hi - lo);
      const thick = (ring + extra) / 2;
      block(
        [length / 2 - 0.006, thick, front.ring + proud],
        (x, y, z, out) => {
          const angle = mid + (x / length) * (hi - lo);
          const across = thick + y - (extra ? extra * 0.35 : 0);
          return out.set(
            side * (3 - (reach + across) * Math.cos(angle)),
            spring + (rise + across) * Math.sin(angle),
            z,
          );
        },
        options,
      );
    };
    for (let i = 0; i < count; i++) wedge(cutsAt[i], cutsAt[i + 1], around(0.014), around(0.016), { worn: 1.1, bevel: 0.075, pillow: 0.018 });
    if (side > 0) wedge(limit, Math.PI / 2 + key, 0.075, 0.035, { worn: 0.9, bevel: 0.07, pillow: 0.018 });
    // Mortar shows through the joints as a set-back band.
    for (let i = 0; i < 6; i++) {
      const lo = (i / 6) * (Math.PI / 2),
        hi = ((i + 1) / 6) * (Math.PI / 2);
      block(
        [0.5, ring / 2 - 0.05, front.ring - 0.058],
        (x, y, z, out) => {
          const angle = T.MathUtils.lerp(lo, hi, x + 0.5),
            across = ring / 2 + y;
          return out.set(side * (3 - (reach + across) * Math.cos(angle)), spring + (rise + across) * Math.sin(angle), z);
        },
        mortar,
      );
    }
  }
  mirrored = false;

  // Spandrel. Each course stops where it meets the back of the arches.
  const back = (y) => {
    const f = (y - spring) / (rise + ring);
    return 3 - (reach + ring) * Math.sqrt(Math.max(0, 1 - f * f)) + 0.012;
  };
  let lo = spring + 0.02;
  while (lo < 4.55) {
    const hi = lo + 0.25 + random() * 0.11;
    const top = Math.min(hi, spring + rise + ring - 0.03);
    const wide = back(top);
    const pieces = Math.max(1, Math.round((2 * wide) / 0.62));
    const joints = Array.from({ length: pieces + 1 }, (_, i) =>
      i === 0 || i === pieces ? (2 * i) / pieces - 1 : (2 * (i + around(0.18))) / pieces - 1,
    );
    for (let i = 1; i < joints.length; i++) {
      const l = joints[i - 1],
        r = joints[i],
        y0 = lo;
      const w = ((r - l) * wide) / 2,
        h = (top - lo) / 2;
      block(
        [Math.max(0.02, w - 0.006), h - 0.006, front.wall + around(0.02)],
        (x, y, z, out) => {
          const v = y0 + h + y;
          return out.set(((l + r) / 2 + (x / w) * ((r - l) / 2)) * back(v), v, z);
        },
        { worn: 1, tint: 0.95, bevel: 0.055, pillow: 0.02 },
      );
    }
    const y0 = lo;
    block(
      [0.5, (top - lo) / 2, front.wall - 0.05],
      (x, y, z, out) => out.set(2 * x * back(y0 + (top - y0) / 2 + y), y0 + (top - y0) / 2 + y, z),
      mortar,
    );
    if (top < hi) break;
    lo = hi;
  }

  // Coping: slabs that overhang the wall and shed the rain, bay to bay.
  const crown = spring + rise + ring;
  let at = -bay / 2;
  while (at < bay / 2 - 0.01) {
    let to = at + 0.7 + random() * 0.5;
    if (bay / 2 - to < 0.45) to = bay / 2;
    block([(to - at) / 2 - 0.005, 0.075, front.ring + 0.075], straight((at + to) / 2, crown + 0.062, around(0.006), around(0.004)), {
      worn: 1.5,
      bevel: 0.055,
    });
    at = to;
  }
  block([bay / 2, 0.05, front.wall], straight(0, crown - 0.045, 0), mortar);

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  return geometry;
}

// Broken pieces for the ground, cut by the same kind of planes.
export function shard(value) {
  const random = seed(value);
  const geometry = new T.BoxGeometry(2, 1.3, 1.6, 5, 4, 4);
  const p = geometry.attributes.position,
    v = new T.Vector3();
  const cuts = Array.from({ length: 15 }, () => {
    const n = new T.Vector3(random() - 0.5, random() - 0.4, random() - 0.5).normalize();
    return { n, d: 0.52 + random() * 0.3 };
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const { n, d } of cuts) {
      const over = v.dot(n) - d;
      if (over > 0) v.addScaledVector(n, -over);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
