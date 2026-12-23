import { CONFIG } from './config.js?v=88eb474ca9';
import { random } from './utils.js?v=ef06dd50d1';

/** What a tick's forces depend on, as plain arrays and numbers. */
export function forceInput(pool, grid, manager, settings) {
  const { count } = pool;
  if (!pool.forces || pool.forces.x.length < count) {
    pool.forces = {
      x: new Float32Array(pool.capacity),
      y: new Float32Array(pool.capacity),
      crowd: new Uint32Array(pool.capacity)
    };
  }
  return {
    input: {
      x: pool.x.subarray(0, count),
      y: pool.y.subarray(0, count),
      species: pool.species.subarray(0, count),
      start: grid.cellStart,
      values: manager.values,
      density: manager.density,
      reach: manager.reach.subarray(0, manager.stride)
    },
    rules: {
      count,
      cols: grid.cols,
      stride: manager.stride,
      world: CONFIG.worldSize,
      radius: settings.interactionRadius,
      forceScale: CONFIG.forceScale,
      core: CONFIG.coreRepulsion,
      contact: CONFIG.contactRadius,
      response: settings.densityResponse
    }
  };
}

// The grid is sorted once per tick. Read only the previous positions, then
// integrate all velocities together. There are no links or persistent groups.
// kernel.ts does the same sums four at a time; this is for browsers without it.
export function solveForces(pool, grid, manager, settings) {
  const { count, x, y, species } = pool;
  const { cols, cellStart } = grid;
  const { values, density, stride, reach } = manager;
  const world = CONFIG.worldSize;
  const contact = CONFIG.contactRadius;
  const contact2 = contact * contact;
  const competition2 = (contact * 3) ** 2;
  const out = pool.forces;
  for (let cell = 0; cell < cols * cols; cell++) {
    const cx = cell % cols, cy = (cell / cols) | 0;
    for (let i = cellStart[cell]; i < cellStart[cell + 1]; i++) {
      const id = species[i];
      const row = id * stride;
      const radius = settings.interactionRadius * reach[id];
      const r2 = radius * radius;
      const unit = 2.6 * CONFIG.forceScale / radius;
      let fx = 0, fy = 0, gx = 0, gy = 0, signal = 0, crowd = 0;
      for (let b = cy - 1; b <= cy + 1; b++) {
        const offsetY = (b < 0 ? -world : b === cols ? world : 0) - y[i];
        const base = ((b + cols) % cols) * cols;
        for (let a = cx - 1; a <= cx + 1; a++) {
          const offsetX = (a < 0 ? -world : a === cols ? world : 0) - x[i];
          const neighbor = base + (a + cols) % cols;
          for (let j = cellStart[neighbor]; j < cellStart[neighbor + 1]; j++) {
            const dx = x[j] + offsetX, dy = y[j] + offsetY;
            const d2 = dx * dx + dy * dy;
            if (d2 >= r2 || j === i) continue;
            if (d2 < competition2) crowd += species[j] === id ? 65537 : 1;
            const pair = row + species[j];
            // q² is a smooth estimate of local concentration. Its gradient
            // is proportional to q times displacement and vanishes at reach.
            const q = 1 - d2 / r2;
            let force = values[pair] * q * unit;
            if (d2 < contact2) {
              force -= CONFIG.coreRepulsion * (1 / Math.sqrt(d2 + 0.0001) - 1 / contact);
            }
            fx += force * dx;
            fy += force * dy;
            const weight = density[pair] * q;
            signal += weight * q;
            gx += weight * dx;
            gy += weight * dy;
          }
        }
      }
      // A particle can follow a sparse patch yet drift out of a dense one.
      // Different sensitivities let colors settle along different contours.
      const pressure = Math.min(2, signal * settings.densityResponse) * unit;
      out.x[i] = fx - pressure * gx;
      out.y[i] = fy - pressure * gy;
      out.crowd[i] = crowd;
    }
  }
}

export function integrate(pool, settings, climate, dt) {
  const count = pool.count;
  const worldSize = CONFIG.worldSize;
  const halfWorld = worldSize * 0.5;

  const px = pool.x;
  const py = pool.y;
  const pvx = pool.vx;
  const pvy = pool.vy;
  const pEnergy = pool.energy;
  const pAge = pool.age;
  const pSpecies = pool.species;
  const { x: forceX, y: forceY, crowd } = pool.forces;
  const maxForce = CONFIG.maxForce;
  const maxForceSquared = maxForce * maxForce;
  const maxVelocity = CONFIG.maxVelocity;
  const maxVelocitySquared = maxVelocity * maxVelocity;
  // Friction as a velocity half-life: identical behaviour at any frame rate.
  const damping = Math.pow(0.5, dt / CONFIG.frictionHalfLife);
  const noise = settings.noise;
  const maxEnergy = CONFIG.maxEnergy;
  const windX = climate.windX;
  const windY = climate.windY;

  // The cursor, as a force in the world. See the brush constants in config.js.
  const brush = climate.brush;
  const brushActive = brush.active && brush.strength !== 0;
  const brushX = brush.x;
  const brushY = brush.y;
  const brushRadius = brush.radius;
  const brushRadiusSquared = brushRadius * brushRadius;
  const brushStrength = brush.strength;
  const brushSwirl = brush.swirl;

  // Everyone's slice of the shared food stock this tick, and the per-species
  // multiplier that gives rare lineages their foothold.
  const foodShare = climate.foodShare;
  const speciesDemand = climate.speciesDemand;
  // Hotspots are sampled from a coarse cached field instead of being evaluated
  // per particle: they drift far too slowly to justify thousands of exp() calls
  // every tick, and at this resolution the difference is invisible.
  const richnessField = climate.richnessField;
  const richnessCols = climate.richnessCols;
  const richnessScale = richnessCols / CONFIG.worldSize;
  const lossScale = settings.energyLoss;
  const comfortable = CONFIG.comfortableNeighbors;
  const crowdingPenalty = CONFIG.crowdingPenalty;
  const motionCost = CONFIG.motionCost;
  const kinCompetition = CONFIG.kinCompetition;
  const nicheOverlap = settings.nicheOverlap;
  // The world's average mixedness on the previous tick, which is what this
  // tick's efficiencies are measured against. See the note below.
  const meanForeign = climate.meanForeignFraction;
  const baseDrain = settings.baseEnergyDrain;
  let consumed = 0;
  let foreignSum = 0;

  for (let i = 0; i < count; i++) {
    let fx = forceX[i], fy = forceY[i];
    const packed = crowd[i];
    const neighborCount = packed & 0xffff;
    const kinCount = packed >>> 16;

    const forceMagnitudeSquared = fx * fx + fy * fy;
    if (forceMagnitudeSquared > maxForceSquared) {
      const scale = maxForce / Math.sqrt(forceMagnitudeSquared);
      fx *= scale;
      fy *= scale;
    }

    fx += (random() * 2 - 1) * noise + windX;
    fy += (random() * 2 - 1) * noise + windY;

    if (brushActive) {
      let bx = brushX - px[i];
      let by = brushY - py[i];
      if (bx > halfWorld) bx -= worldSize; else if (bx < -halfWorld) bx += worldSize;
      if (by > halfWorld) by -= worldSize; else if (by < -halfWorld) by += worldSize;
      const brushDistanceSquared = bx * bx + by * by;
      if (brushDistanceSquared < brushRadiusSquared && brushDistanceSquared > 1e-6) {
        const brushDistance = Math.sqrt(brushDistanceSquared);
        // Falls off to nothing at the rim, so dragging the brush through a
        // structure shears it rather than shattering it against a hard edge.
        const shaped = brushStrength * (1 - brushDistance / brushRadius);
        const inverse = 1 / brushDistance;
        const towardX = bx * inverse;
        const towardY = by * inverse;
        if (brushSwirl) {
          fx -= towardY * shaped;
          fy += towardX * shaped;
          fx += towardX * shaped * 0.35;
          fy += towardY * shaped * 0.35;
        } else {
          fx += towardX * shaped;
          fy += towardY * shaped;
        }
      }
    }

    let vx = (pvx[i] + fx * dt) * damping;
    let vy = (pvy[i] + fy * dt) * damping;

    let speedSquared = vx * vx + vy * vy;
    if (speedSquared > maxVelocitySquared) {
      const scale = maxVelocity / Math.sqrt(speedSquared);
      vx *= scale;
      vy *= scale;
      speedSquared = maxVelocitySquared;
    }
    if (!Number.isFinite(vx)) vx = 0;
    if (!Number.isFinite(vy)) vy = 0;

    pvx[i] = vx;
    pvy[i] = vy;

    // Integrate, then wrap — the world has no edges.
    let nextX = px[i] + vx * dt;
    let nextY = py[i] + vy * dt;
    if (nextX < 0) nextX += worldSize; else if (nextX >= worldSize) nextX -= worldSize;
    if (nextY < 0) nextY += worldSize; else if (nextY >= worldSize) nextY -= worldSize;
    if (!Number.isFinite(nextX)) nextX = random() * worldSize;
    if (!Number.isFinite(nextY)) nextY = random() * worldSize;
    px[i] = nextX;
    py[i] = nextY;

    pAge[i] += dt;

    // --- Energy budget --------------------------------------------------
    const crowding = neighborCount > comfortable ? (neighborCount - comfortable) * crowdingPenalty : 0;

    // Compare the fraction of unlike neighbors with the last world mean
    // so a uniformly mixed world gets no blanket bonus.
    const foreignFraction = neighborCount > 0 ? (neighborCount - kinCount) / neighborCount : 0;
    foreignSum += foreignFraction;
    let efficiency = 1 + nicheOverlap * (foreignFraction - meanForeign);
    if (efficiency < 0) efficiency = 0;

    // Draw from the shared stock. Demand is per species (rarity bonus) and
    // per place (resource hotspots), but the share is global — that coupling
    // is what makes the whole population self-regulating.
    const fieldX = (nextX * richnessScale) | 0;
    const fieldY = (nextY * richnessScale) | 0;
    const grazed =
      speciesDemand[pSpecies[i]] * richnessField[fieldY * richnessCols + fieldX] * foodShare * efficiency;
    consumed += grazed;

    const drain = (baseDrain + kinCount * kinCompetition + crowding +
      Math.sqrt(speedSquared) * motionCost) * lossScale;
    let energy = pEnergy[i] + (grazed - drain) * dt;
    if (!Number.isFinite(energy)) energy = 0;
    else if (energy > maxEnergy) energy = maxEnergy;
    pEnergy[i] = energy;
  }

  // The baseline the next tick's efficiencies are scored against. It moves far
  // too slowly for the one-tick lag to be observable.
  climate.meanForeignFraction = count > 0 ? foreignSum / count : 0;
  return consumed * dt;
}
