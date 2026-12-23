// Convection cells, simulated. Hot gas wells up, spreads, cools and sinks at the edges. Each
// cell here is a body that grows, shoves its neighbors, and at the end of its life either bursts
// into two or is squeezed out. The GPU turns the crowd into a map (distance to the cooling lane,
// heat, outflow) and then carries a second map of temperature along that outflow, which draws
// out the fine streaks. Both wrap round, so they can tile a sphere.
import { compileAll, target, bind, FULL_VS } from './gpu.js?v=4347bdabb9';

export const ACROSS = 12;             // cells across one tile
const GRID = 14, SLOTS = 3, WANT = ACROSS * ACROSS;

const CELLS = `#version 300 es
precision highp float;
uniform sampler2D uSeeds, uRand;
uniform float uSize;
out vec4 o;
const float G = ${GRID}.0, SPACE = 1.0 / ${ACROSS}.0;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  // Real lanes are ragged, never ruled.
  uv += ((texture(uRand, uv).rg - 0.5) * 0.5 + (texture(uRand, uv * 3.0 + 0.3).rg - 0.5) * 0.2) * SPACE;
  ivec2 home = ivec2(floor(uv * G));
  float best = 1e9; vec4 own = vec4(0); vec2 from = vec2(0);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) for (int k = 0; k < ${SLOTS}; k++) {
    ivec2 c = home + ivec2(x, y), w = ((c % ${GRID}) + ${GRID}) % ${GRID};
    vec4 s = texelFetch(uSeeds, ivec2(w.x * ${SLOTS} + k, w.y), 0);
    if (s.z <= 0.0) continue;
    vec2 d = uv - (vec2(c) / G + s.xy);
    float p = dot(d, d) - s.z * s.z;
    if (p < best) { best = p; own = s; from = d; }
  }
  // Distance to the nearest lane; soft minimum, so corners are round.
  float sum = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) for (int k = 0; k < ${SLOTS}; k++) {
    ivec2 c = home + ivec2(x, y), w = ((c % ${GRID}) + ${GRID}) % ${GRID};
    vec4 s = texelFetch(uSeeds, ivec2(w.x * ${SLOTS} + k, w.y), 0);
    if (s.z <= 0.0) continue;
    vec2 d = uv - (vec2(c) / G + s.xy);
    float apart = length(d - from);
    if (apart < 1e-5) continue;
    float edge = (dot(d, d) - s.z * s.z - best) / (2.0 * apart);
    sum += exp(-edge / SPACE * 22.0);
  }
  o = vec4(clamp(-log(max(sum, 1e-9)) / 22.0, 0.0, 0.6), own.w, from / SPACE);
}`;

const HEAT = `#version 300 es
precision highp float;
uniform sampler2D uCells, uPast, uRand;
uniform float uSize, uDt;
uniform vec2 uDrift;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec4 c = texture(uCells, uv);
  float t = texture(uPast, uv - c.ba * (0.35 + 0.65 * smoothstep(0.0, 0.2, c.r)) * uDt * 0.028).r;
  float well = smoothstep(0.1, 0.42, c.r);
  float fresh = (texture(uRand, uv * 5.0 + uDrift * 6.0).r + texture(uRand, uv * 14.0 - uDrift.yx * 6.0).g) * 0.5;
  t += ((fresh - 0.5) * 2.6 + 0.5 - t) * well * min(1.0, uDt * 1.7);
  t += (0.5 - t) * min(1.0, uDt * 0.22);
  o = vec4(clamp(t, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

export class Convection {
  static async create(gl, rand, size) { return new Convection(gl, rand, size, await compileAll(gl, { cells: [FULL_VS, CELLS], heat: [FULL_VS, HEAT] })); }
  constructor(gl, rand, size, programs) {
    this.gl = gl; this.rand = rand; this.time = 0;
    Object.assign(this, programs);
    this.map = target(gl, size, size, { mips: true, repeat: true });
    this.warm = [0, 1].map(() => target(gl, size * 2, size * 2, { mips: true, repeat: true }));
    this.seeds = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.seeds);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, GRID * SLOTS, GRID);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    this.data = new Float32Array(GRID * SLOTS * GRID * 4);
    this.list = [];
    for (let i = 0; i < WANT; i++) {
      const c = this.born(Math.random(), Math.random());
      c.age = Math.random() * c.life; c.r = c.full * Math.min(1, c.age);
      this.list.push(c);
    }
    for (let i = 0; i < 160; i++) this.move(0.05);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.warm[0].fb); gl.clearColor(0.5, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  born(x, y) {
    return { x, y, vx: 0, vy: 0, r: 0.004, full: (0.42 + 0.9 * Math.random() ** 1.7) / ACROSS, age: 0, life: 7 + 11 * Math.random(), heat: 0.35 + 0.65 * Math.random() };
  }
  move(dt) {
    const L = this.list, n = L.length;
    for (const a of L) {
      a.age += dt;
      const end = a.life - a.age;
      const goal = end < 1.6 && !a.bursts ? 0 : a.full;
      a.r += (goal - a.r) * Math.min(1, dt * (goal ? 0.9 : 1.6));
    }
    const row = Array.from({ length: ACROSS * ACROSS }, () => []);
    const at = v => Math.floor(v * ACROSS) % ACROSS;
    for (let i = 0; i < n; i++) row[at(L[i].y) * ACROSS + at(L[i].x)].push(i);
    for (let i = 0; i < n; i++) {
      const a = L[i], cx = at(a.x), cy = at(a.y);
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
        for (const j of row[((cy + y + ACROSS) % ACROSS) * ACROSS + (cx + x + ACROSS) % ACROSS]) {
          if (j <= i) continue;
          const b = L[j];
          let dx = b.x - a.x, dy = b.y - a.y;
          dx -= Math.round(dx); dy -= Math.round(dy);
          const d = Math.hypot(dx, dy) || 1e-5, room = (a.r + b.r) * 0.98;
          if (d >= room) continue;
          const push = (room - d) / d * dt * 5;
          a.vx -= dx * push; a.vy -= dy * push; b.vx += dx * push; b.vy += dy * push;
        }
      }
    }
    const drag = Math.exp(-dt * 5);
    for (const a of L) {
      a.vx *= drag; a.vy *= drag;
      a.x = (a.x + a.vx * dt * 6 + 1) % 1; a.y = (a.y + a.vy * dt * 6 + 1) % 1;
    }
    for (let i = L.length; i--;) {
      const a = L[i];
      if (a.age < a.life) { if (a.life - a.age < 1.7 && a.bursts === undefined) a.bursts = L.length < WANT * (0.92 + 0.16 * Math.random()) && a.r > 0.5 / ACROSS; continue; }
      L.splice(i, 1);
      if (!a.bursts) continue;
      const t = Math.random() * 7, k = a.r * 0.4;
      for (const s of [-1, 1]) {
        const c = this.born((a.x + Math.cos(t) * k * s + 1) % 1, (a.y + Math.sin(t) * k * s + 1) % 1);
        c.r = a.r * 0.62; L.push(c);
      }
    }
    // Room left over fills from below.
    if (L.length < WANT * 0.9) L.push(this.born(Math.random(), Math.random()));
  }
  draw(dt) {
    const gl = this.gl, D = this.data;
    D.fill(0);
    for (const a of this.list) {
      const gx = Math.floor(a.x * GRID) % GRID, gy = Math.floor(a.y * GRID) % GRID;
      for (let k = 0; k < SLOTS; k++) {
        const o = (gy * GRID * SLOTS + gx * SLOTS + k) * 4;
        if (D[o + 2] > 0) continue;
        D[o] = a.x - gx / GRID; D[o + 1] = a.y - gy / GRID; D[o + 2] = Math.max(1e-4, a.r * 0.72);
        D[o + 3] = a.heat * Math.min(1, 0.35 + a.age * 0.5) * (1 - 0.35 * Math.max(0, a.age / a.life - 0.55) / 0.45);
        break;
      }
    }
    this.time += dt;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.seeds);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID * SLOTS, GRID, gl.RGBA, gl.FLOAT, D);
    const run = (prog, to, bindings) => {
      gl.useProgram(prog.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, to.w, to.h);
      bindings(); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, to.tex); gl.generateMipmap(gl.TEXTURE_2D);
    };
    run(this.cells, this.map, () => {
      bind(gl, this.cells, 'uRand', 1, this.rand); bind(gl, this.cells, 'uSeeds', 0, this.seeds);
      gl.uniform1f(this.cells.u.uSize, this.map.w);
    });
    const [past, now] = this.warm;
    run(this.heat, now, () => {
      bind(gl, this.heat, 'uRand', 2, this.rand); bind(gl, this.heat, 'uPast', 1, past.tex); bind(gl, this.heat, 'uCells', 0, this.map.tex);
      gl.uniform1f(this.heat.u.uSize, now.w); gl.uniform1f(this.heat.u.uDt, dt);
      gl.uniform2f(this.heat.u.uDrift, this.time * 0.0031, this.time * 0.0047);
    });
    this.warm.reverse();
  }
  step(dt) { this.move(dt); this.draw(dt); }
  get temperature() { return this.warm[0].tex; }
}
