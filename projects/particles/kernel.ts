// The neighbor force loop, in AssemblyScript with SIMD. Built with
//   npx asc kernel.ts --enable simd -O3 --noAssert --runtime stub --use abort= -o kernel.wasm
// and stored as text in kernel.js, so it needs no download of its own.
//
// Each cell gathers its nine-cell neighborhood once into a flat list, already
// shifted across the world's seam. Every particle in the cell then reads that
// list four entries at a time.
export function run(
  X: usize, Y: usize, S: usize, START: usize, cols: i32,
  VALUES: usize, DENSITY: usize, stride: i32, REACH: usize,
  world: f32, radius: f32, forceScale: f32, core: f32, contact: f32, response: f32,
  from: i32, to: i32, FX: usize, FY: usize, CROWD: usize, L: usize, room: usize
): void {
  const LX = L, LY = L + room, LS = L + room * 2, LV = L + room * 3, LD = L + room * 4, LK = L + room * 5;
  const contact2: f32 = contact * contact, competition2: f32 = contact2 * 9, far2: f32 = radius * radius;
  const vContact2 = f32x4.splat(contact2), vCompetition2 = f32x4.splat(competition2), one = f32x4.splat(1);
  const vCore = f32x4.splat(core), vInverse = f32x4.splat(1 / contact), soft = f32x4.splat(0.0001);
  for (let cell = from; cell < to; cell++) {
    const begin = load<i32>(START + (<usize>cell << 2)), end = load<i32>(START + (<usize>cell << 2), 4);
    if (begin == end) continue;
    let x0: f32 = 1e9, x1: f32 = -1e9, y0: f32 = 1e9, y1: f32 = -1e9;
    for (let i = begin; i < end; i++) {
      const x = load<f32>(X + (<usize>i << 2)), y = load<f32>(Y + (<usize>i << 2));
      x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y);
      store<i32>(CROWD + (<usize>i << 2), -1);
    }
    const cx = cell % cols, cy = cell / cols;
    let n: i32 = 0;
    for (let b = cy - 1; b <= cy + 1; b++) {
      const oy: f32 = b < 0 ? -world : b == cols ? world : 0;
      const base = ((b + cols) % cols) * cols;
      for (let a = cx - 1; a <= cx + 1; a++) {
        const ox: f32 = a < 0 ? -world : a == cols ? world : 0;
        const c = <usize>(base + (a + cols) % cols) << 2;
        const stop = load<i32>(START + c, 4);
        for (let j = load<i32>(START + c); j < stop; j++) {
          const x = load<f32>(X + (<usize>j << 2)) + ox, y = load<f32>(Y + (<usize>j << 2)) + oy;
          // Nothing in this cell can reach it, so nothing should test it.
          const dx = max<f32>(max<f32>(x0 - x, x - x1), 0), dy = max<f32>(max<f32>(y0 - y, y - y1), 0);
          if (dx * dx + dy * dy >= far2) continue;
          const k = <usize>n << 2;
          store<f32>(LX + k, x); store<f32>(LY + k, y);
          store<i32>(LS + k, load<i32>(S + (<usize>j << 2)));
          n++;
        }
      }
    }
    const whole = (n + 3) & ~3;
    for (let k = <usize>n << 2; k < <usize>whole << 2; k += 4) {
      store<f32>(LX + k, 1e9); store<f32>(LY + k, 1e9);
      store<f32>(LV + k, 0); store<f32>(LD + k, 0); store<i32>(LK + k, 0);
    }
    const stopAt = <usize>whole << 2;
    for (let first = begin; first < end; first++) {
      if (load<i32>(CROWD + (<usize>first << 2)) != -1) continue;
      const id = load<i32>(S + (<usize>first << 2));
      const row = <usize>(id * stride) << 2;
      for (let k: usize = 0; k < <usize>n << 2; k += 4) {
        const other = load<i32>(LS + k), at = row + (<usize>other << 2);
        store<f32>(LV + k, load<f32>(VALUES + at));
        store<f32>(LD + k, load<f32>(DENSITY + at));
        store<i32>(LK + k, other == id ? 65537 : 1);
      }
      const own = load<f32>(DENSITY + row + (<usize>id << 2));
      const reach: f32 = radius * load<f32>(REACH + (<usize>id << 2)), r2: f32 = reach * reach;
      const unit: f32 = 2.6 * forceScale / reach;
      const vr2 = f32x4.splat(r2), ir2 = f32x4.splat(1 / r2), vUnit = f32x4.splat(unit);
      for (let i = first; i < end; i++) {
        const at = <usize>i << 2;
        if (load<i32>(S + at) != id) continue;
        const px = f32x4.splat(load<f32>(X + at)), py = f32x4.splat(load<f32>(Y + at));
        let fx = f32x4.splat(0), fy = fx, gx = fx, gy = fx, signal = fx, crowd = i32x4.splat(0);
        for (let k: usize = 0; k < stopAt; k += 16) {
          const dx = f32x4.sub(v128.load(LX + k), px), dy = f32x4.sub(v128.load(LY + k), py);
          const d2 = f32x4.add(f32x4.mul(dx, dx), f32x4.mul(dy, dy));
          const inside = f32x4.lt(d2, vr2);
          if (!v128.any_true(inside)) continue;
          const q = v128.and(f32x4.sub(one, f32x4.mul(d2, ir2)), inside);
          let force = f32x4.mul(f32x4.mul(v128.load(LV + k), q), vUnit);
          const touching = f32x4.lt(d2, vContact2);
          if (v128.any_true(touching)) {
            const push = f32x4.mul(vCore, f32x4.sub(f32x4.div(one, f32x4.sqrt(f32x4.add(d2, soft))), vInverse));
            force = f32x4.sub(force, v128.and(push, touching));
          }
          crowd = i32x4.add(crowd, v128.and(v128.load(LK + k), f32x4.lt(d2, vCompetition2)));
          fx = f32x4.add(fx, f32x4.mul(force, dx));
          fy = f32x4.add(fy, f32x4.mul(force, dy));
          const w = f32x4.mul(v128.load(LD + k), q);
          signal = f32x4.add(signal, f32x4.mul(w, q));
          gx = f32x4.add(gx, f32x4.mul(w, dx));
          gy = f32x4.add(gy, f32x4.mul(w, dy));
        }
        // The particle met itself once, at no distance: take that back out.
        const felt: f32 = max<f32>(sum(signal) - own, 0);
        const pressure: f32 = min<f32>(2, felt * response) * unit;
        store<f32>(FX + at, sum(fx) - pressure * sum(gx));
        store<f32>(FY + at, sum(fy) - pressure * sum(gy));
        store<i32>(CROWD + at, i32x4.extract_lane(crowd, 0) + i32x4.extract_lane(crowd, 1) + i32x4.extract_lane(crowd, 2) + i32x4.extract_lane(crowd, 3) - 65537);
      }
    }
  }
}
@inline function sum(v: v128): f32 {
  return f32x4.extract_lane(v, 0) + f32x4.extract_lane(v, 1) + f32x4.extract_lane(v, 2) + f32x4.extract_lane(v, 3);
}
