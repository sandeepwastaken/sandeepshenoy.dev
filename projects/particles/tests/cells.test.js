import assert from "node:assert/strict";
import test from "node:test";
import { CONFIG } from "../config.js?v=88eb474ca9";
import { Simulation } from "../simulation.js?v=1985f81c1d";

// Measure the actual particle coordinates, independent of the renderer.
// The world wraps, so a rim crossing a screen edge can still be complete.
const offset = d => d - CONFIG.worldSize * Math.round(d / CONFIG.worldSize);
const distance = (a, b) => Math.hypot(offset(a.x - b.x), offset(a.y - b.y));

function cells(pool) {
  const cores = [];
  const outer = [];
  for (let i = 0; i < pool.count; i++) {
    const point = { x: pool.x[i], y: pool.y[i] };
    (pool.species[i] < 2 ? cores : outer).push(point);
  }

  const found = [];
  while (cores.length) {
    const first = cores.pop();
    const group = [first];
    for (const point of group) {
      for (let j = cores.length - 1; j >= 0; j--) {
        if (distance(point, cores[j]) < 16) group.push(cores.splice(j, 1)[0]);
      }
    }
    if (group.length < 4) continue;
    const center = { ...first };
    for (const p of group) {
      center.x += offset(p.x - first.x) / group.length;
      center.y += offset(p.y - first.y) / group.length;
    }
    if (group.some(p => distance(center, p) > 26)) continue;
    const near = [];
    for (const p of outer) {
      const r = distance(center, p);
      if (r > 96) continue;
      const theta = Math.atan2(offset(p.y - center.y), offset(p.x - center.x));
      near.push({ r, sector: Math.floor((theta / (2 * Math.PI) + 1) * 12) % 12 });
    }
    // Require a clear interior, at least 24 particles in a narrow annulus,
    // and coverage in all twelve directions. Open arcs and solid blobs fail.
    for (let radius = 40; radius <= 88; radius += 4) {
      let mask = 0, rim = 0, inside = 0;
      for (const { r, sector } of near) {
        if (r < radius - 12) inside++;
        if (Math.abs(r - radius) <= 9) {
          mask |= 1 << sector;
          rim++;
        }
      }
      if (mask === 0xfff && rim >= 24 && inside <= 2) {
        found.push(center);
        break;
      }
    }
  }
  return found;
}

function run(seed, response) {
  const sim = new Simulation();
  sim.reset(seed);
  sim.settings.densityResponse = response;
  assert.equal(cells(sim.pool).length, 0);
  const counts = [];
  let survivors;
  for (let second = 1; second <= 10; second++) {
    for (let step = 0; step < 60; step++) sim.step(1 / 60);
    if (second < 6) continue;
    const now = cells(sim.pool);
    counts.push(now.length);
    survivors = survivors
      ? now.filter(p => survivors.some(previous => distance(p, previous) < 24))
      : now;
  }
  return { counts, persistent: survivors.length };
}

// One world is chaotic, so its count is partly luck. Judge several together.
test("cells emerge from a uniform scatter and last", t => {
  const seeds = [101, 219, 9173, 44, 587, 1066, 2718, 31415];
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  const active = seeds.map(seed => run(seed, 1));
  const control = seeds.map(seed => run(seed, 0));
  t.diagnostic(JSON.stringify({ active, control }));
  assert.ok(mean(active.map(r => Math.min(...r.counts))) >= 11);
  assert.ok(mean(active.map(r => r.persistent)) >= 6);
  assert.ok(mean(active.map(r => r.persistent)) > mean(control.map(r => r.persistent)) + 5);
});

test("the vector loop agrees with the plain one", async () => {
  const { solveForces } = await import("../physics.js?v=429484e31e");
  const sim = new Simulation();
  sim.reset(12);
  for (let i = 0; i < 300; i++) sim.step(1 / 60);
  sim.prepare();
  const n = sim.pool.count, { x, y, crowd } = sim.pool.forces;
  const fast = { x: x.slice(0, n), y: y.slice(0, n), crowd: crowd.slice(0, n) };
  solveForces(sim.pool, sim.grid, sim.speciesManager, sim.settings);
  for (let i = 0; i < n; i++) {
    assert.equal(fast.crowd[i], crowd[i]);
    assert.ok(Math.hypot(fast.x[i] - x[i], fast.y[i] - y[i]) < 0.05 + 0.001 * Math.hypot(x[i], y[i]));
  }
});

test("fixed ticks and a save round trip preserve the trajectory", () => {
  const sim = new Simulation();
  sim.reset(44);
  sim.step(1 / 120);
  const saved = JSON.parse(JSON.stringify(sim.serialize()));
  for (let i = 0; i < 59; i++) sim.step(1 / 120);
  const expected = sim.serialize().particles;
  sim.restore(saved);
  sim.step(1 / 120);
  for (let i = 0; i < 29; i++) sim.step(1 / 60);
  assert.deepEqual(sim.serialize().particles, expected);
});

test("cells keep their own nuclei for a minute and a half", () => {
  const sim = new Simulation();
  sim.reset(101);
  for (let step = 0; step < 90 * 60; step++) sim.step(1 / 60);
  const count = cells(sim.pool).length;
  assert.ok(count >= 15, "only " + count + " complete cells at 90s");
});
