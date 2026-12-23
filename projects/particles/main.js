import { CONFIG } from "./config.js?v=88eb474ca9";
import { Simulation } from "./simulation.js?v=1985f81c1d";
import { Team } from "./team.js?v=15169b43ff";
import { UI } from "./ui.js?v=1544c28d8c";
import { wrap } from "./utils.js?v=ef06dd50d1";

/** Ring colour per brush, matching the tool buttons in the panel. */
const BRUSH_COLORS = {
  attract: "rgb(120,180,255)",
  repel: "rgb(255,120,120)",
  stir: "rgb(190,150,255)",
  feed: "rgb(140,220,150)",
  seed: "rgb(255,205,120)",
  erase: "rgb(255,255,255)",
};

const DOT = 3.25;

const VERTEX = `#version 300 es
layout(location=0) in float x;
layout(location=1) in float y;
layout(location=2) in float vx;
layout(location=3) in float vy;
layout(location=4) in uint species;
uniform vec2 origin, view;
uniform float scale, tile, back, radius;
uniform int across;
uniform highp sampler2D colors;
out vec4 color;
void main() {
  vec2 repeat = vec2(gl_InstanceID % across, gl_InstanceID / across) * tile;
  // The tick ahead is already known, so draw between the last two places.
  vec2 at = (vec2(x, y) - vec2(vx, vy) * back) * scale + origin + repeat;
  color = texelFetch(colors, ivec2(int(species) % 256, int(species) / 256), 0);
  gl_Position = vec4(at / view * 2. - 1., 0., 1.);
  gl_Position.y = -gl_Position.y;
  gl_PointSize = radius * 2. + 1.5;
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform float radius;
in vec4 color;
out vec4 result;
void main() {
  float d = length(gl_PointCoord - .5) * (radius * 2. + 1.5);
  float a = clamp(radius - d + .5, 0., 1.) * color.a;
  if (a <= 0.) discard;
  result = vec4(color.rgb * a, a);
}`;
const RING_VERTEX = `#version 300 es
uniform vec2 center, view;
uniform float radius;
out vec2 p;
void main() {
  p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (radius + 3.);
  gl_Position = vec4((center + p) / view * 2. - 1., 0., 1.);
  gl_Position.y = -gl_Position.y;
}`;
const RING_FRAGMENT = `#version 300 es
precision highp float;
uniform float radius, width, dot;
uniform vec4 color;
in vec2 p;
out vec4 result;
void main() {
  float d = length(p),
    a = max(clamp(width * .5 + .5 - abs(d - radius), 0., 1.), clamp(dot - d + .5, 0., 1.) * .8) * color.a;
  result = vec4(color.rgb * a, a);
}`;

/**
 * WebGL renderer.
 *
 * Deliberately plain: opaque background cleared every frame (no trails, no
 * motion blur), one flat colour per species, no additive blending, no glow, no
 * background gradients. Every particle is a solid dot.
 *
 * The pool's own arrays are the vertex buffers, sent once per tick. Frames in
 * between only move a uniform, which is what lets a fast screen show smooth
 * motion from a world that ticks sixty times a second.
 *
 * The world is a torus, so the view is tiled: the same world is drawn once per
 * visible repetition, which makes panning feel like an endless map.
 */
class Renderer {
  constructor(canvas, simulation) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!this.gl) throw new Error("WebGL 2 is not available");
    this.simulation = simulation;
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.camera = { x: CONFIG.worldSize / 2, y: CONFIG.worldSize / 2, zoom: 1 };
    this.isDragging = false;
    this.lastPointer = { x: 0, y: 0 };
    // When set, every other species is drawn faint so one lineage can be
    // followed through a crowded world. Held as the species object rather than
    // its id, because ids are reassigned when extinct lineages are retired.
    this.highlightSpecies = null;
    // Two species picked out while their square in the matrix is hovered.
    this.highlightPair = null;
    // Cursor position in world space, kept current whenever the pointer is over
    // the canvas so the brush ring can be drawn even before a drag starts.
    this.pointerWorld = { x: 0, y: 0, inside: false };
    this.sent = -1;
    this.setUp();
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.setUp());
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.bindCamera();
    this.resize();
  }

  /**
   * Panning is always available on the middle button or with shift held, no
   * matter which tool is selected. Otherwise the left button drives the brush,
   * which is the whole point of having tools: reaching for a modifier every
   * time you want to push a colony out of the way defeats it.
   */
  isPanGesture(event) {
    return this.simulation.brush.mode === "pan" || event.button === 1 || event.shiftKey;
  }

  bindCamera() {
    const canvas = this.canvas;
    const brush = this.simulation.brush;

    canvas.addEventListener("pointerdown", (event) => {
      this.updatePointerWorld(event);
      canvas.setPointerCapture(event.pointerId);

      if (this.isPanGesture(event)) {
        this.isDragging = true;
        this.lastPointer.x = event.clientX;
        this.lastPointer.y = event.clientY;
        canvas.classList.add("is-dragging");
        return;
      }

      // Seed is a stamp, not a stroke: one colony per click, or a drag would
      // bury the region in thousands of particles within a second.
      if (brush.mode === "seed") {
        this.simulation.seedAt(
          this.pointerWorld.x,
          this.pointerWorld.y,
          this.highlightSpecies ? this.highlightSpecies.id : null
        );
        return;
      }

      brush.active = true;
      brush.x = this.pointerWorld.x;
      brush.y = this.pointerWorld.y;
    });

    canvas.addEventListener("pointermove", (event) => {
      this.updatePointerWorld(event);
      if (brush.active) {
        brush.x = this.pointerWorld.x;
        brush.y = this.pointerWorld.y;
      }
      if (!this.isDragging) return;
      const world = CONFIG.worldSize;
      this.camera.x = wrap(this.camera.x - (event.clientX - this.lastPointer.x) / this.camera.zoom, world);
      this.camera.y = wrap(this.camera.y - (event.clientY - this.lastPointer.y) / this.camera.zoom, world);
      this.lastPointer.x = event.clientX;
      this.lastPointer.y = event.clientY;
    });

    canvas.addEventListener("pointerleave", () => {
      this.pointerWorld.inside = false;
    });

    const endDrag = (event) => {
      brush.active = false;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if (!this.isDragging) return;
      this.isDragging = false;
      canvas.classList.remove("is-dragging");
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        // Zoom about the cursor: keep the world point under it fixed.
        const before = this.screenToWorld(event.clientX, event.clientY);
        const scale = Math.exp(-event.deltaY * 0.001);
        this.camera.zoom = Math.max(0.12, Math.min(6, this.camera.zoom * scale));
        const after = this.screenToWorld(event.clientX, event.clientY);
        const world = CONFIG.worldSize;
        this.camera.x = wrap(this.camera.x + before.x - after.x, world);
        this.camera.y = wrap(this.camera.y + before.y - after.y, world);
      },
      { passive: false }
    );
  }

  setUp() {
    const gl = this.gl;
    const program = (vertex, fragment) => {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(p, shader);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      const at = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(p, i);
        at[name] = gl.getUniformLocation(p, name);
      }
      return { p, at };
    };
    this.dots = program(VERTEX, FRAGMENT);
    this.ring = program(RING_VERTEX, RING_FRAGMENT);
    this.vao = gl.createVertexArray();
    this.empty = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffers = [0, 1, 2, 3, 4].map((slot) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(slot);
      if (slot === 4) gl.vertexAttribIPointer(slot, 1, gl.UNSIGNED_INT, 0, 0);
      else gl.vertexAttribPointer(slot, 1, gl.FLOAT, false, 0, 0);
      return buffer;
    });
    this.colors = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.colors);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(7 / 255, 9 / 255, 12 / 255, 1);
    this.sent = -1;
    this.palette = null;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.Pace?.level ? 1.25 : 2, window.devicePixelRatio || 1);
    this.width = Math.max(1, Math.floor(rect.width * this.dpr));
    this.height = Math.max(1, Math.floor(rect.height * this.dpr));
    if (this.canvas.width !== this.width || this.canvas.height !== this.height) {
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      if (this.dots) this.draw();
    }
  }

  resetCamera() {
    this.camera.x = CONFIG.worldSize / 2;
    this.camera.y = CONFIG.worldSize / 2;
    // The whole of a small world, or enough of a large one to see its colors.
    this.camera.zoom = Math.max(0.5, Math.min(1.2, Math.min(this.width, this.height) / this.dpr / CONFIG.worldSize * 1.45));
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - rect.width / 2) / this.camera.zoom + this.camera.x,
      y: (clientY - rect.top - rect.height / 2) / this.camera.zoom + this.camera.y
    };
  }

  /** Cursor in world space, wrapped onto the torus like everything else. */
  updatePointerWorld(event) {
    const point = this.screenToWorld(event.clientX, event.clientY);
    const world = CONFIG.worldSize;
    this.pointerWorld.x = wrap(point.x, world);
    this.pointerWorld.y = wrap(point.y, world);
    this.pointerWorld.inside = true;
  }

  draw() {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    gl.viewport(0, 0, this.width, this.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.drawParticles();
    this.drawBrush();
  }

  /** One texel per species, resent only when a color or the selection moves. */
  sendColors() {
    const gl = this.gl;
    const species = this.simulation.speciesManager.species;
    const highlight = this.highlightSpecies;
    const pair = this.highlightPair;
    const rows = Math.ceil(species.length / 256) || 1;
    if (this.palette?.length !== rows * 1024) this.palette = new Uint8Array(rows * 1024);
    let changed = this.paletteRows !== rows;
    for (let s = 0; s < species.length; s++) {
      const shown = pair ? species[s] === pair[0] || species[s] === pair[1] : !highlight || species[s] === highlight;
      const [r, g, b] = (species[s].rgbFor === species[s].color ? species[s].rgb : null) || this.parse(species[s]);
      const values = [r, g, b, shown ? 255 : 30];
      for (let k = 0; k < 4; k++) if (this.palette[s * 4 + k] !== values[k]) (this.palette[s * 4 + k] = values[k]), (changed = true);
    }
    if (!changed) return;
    this.paletteRows = rows;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.palette);
  }

  parse(species) {
    species.rgbFor = species.color;
    return (species.rgb = species.color.match(/\d+/g).map(Number));
  }

  /**
   * The brush's reach, as a ring on the world. Drawn from the same wrapped
   * world coordinate the physics uses, so the ring lands exactly where the
   * force does even when the cursor is sitting across the torus seam.
   */
  drawBrush() {
    const gl = this.gl;
    const brush = this.simulation.brush;
    if (brush.mode === "pan" || !this.pointerWorld.inside) return;

    const scale = this.camera.zoom * this.dpr;
    const tileSize = CONFIG.worldSize * scale;
    const radius = brush.radius * scale;
    if (radius < 2) return;

    let screenX = (this.pointerWorld.x - this.camera.x) * scale + this.width / 2;
    let screenY = (this.pointerWorld.y - this.camera.y) * scale + this.height / 2;
    // Pick the tile nearest the viewport centre, so the ring follows the cursor
    // across the seam instead of jumping to the far side of the map.
    screenX -= Math.round((screenX - this.width / 2) / tileSize) * tileSize;
    screenY -= Math.round((screenY - this.height / 2) / tileSize) * tileSize;

    const { p, at } = this.ring;
    const [r, g, b] = (BRUSH_COLORS[brush.mode] || "rgb(255,255,255)").match(/\d+/g);
    gl.useProgram(p);
    gl.bindVertexArray(this.empty);
    gl.uniform2f(at.center, screenX, screenY);
    gl.uniform2f(at.view, this.width, this.height);
    gl.uniform1f(at.radius, radius);
    gl.uniform1f(at.width, Math.max(1, this.dpr));
    // A dot at the centre, so a large ring still reads as "this is a cursor".
    gl.uniform1f(at.dot, Math.max(1.5, 2 * this.dpr));
    gl.uniform4f(at.color, r / 255, g / 255, b / 255, brush.active ? 0.95 : 0.45);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  drawParticles() {
    const gl = this.gl;
    const simulation = this.simulation;
    const pool = simulation.pool;
    const count = pool.count;
    if (count === 0) return;

    const scale = this.camera.zoom * this.dpr;
    const tileSize = CONFIG.worldSize * scale;
    const radius = Math.max(1, DOT * scale);
    const margin = radius + 2;
    // Screen position of world (0, 0) for the primary tile.
    const originX = (0 - this.camera.x) * scale + this.width / 2;
    const originY = (0 - this.camera.y) * scale + this.height / 2;
    // How many copies of the world are needed to cover the viewport.
    const firstTileX = Math.floor((-margin - originX) / tileSize);
    const firstTileY = Math.floor((-margin - originY) / tileSize);
    const tilesX = Math.floor((this.width + margin - originX) / tileSize) - firstTileX + 1;
    const tilesY = Math.floor((this.height + margin - originY) / tileSize) - firstTileY + 1;

    const { p, at } = this.dots;
    gl.useProgram(p);
    gl.bindVertexArray(this.vao);
    const now = simulation.frame + "/" + pool.revision;
    if (this.sent !== now) {
      this.sent = now;
      const { x, y, vx, vy, species } = pool;
      [x, y, vx, vy, species].forEach((list, slot) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[slot]);
        gl.bufferData(gl.ARRAY_BUFFER, list, gl.STREAM_DRAW, 0, count);
      });
    }
    this.sendColors();
    // A dot is dropped whole once its middle leaves the viewport, so the
    // viewport reaches past every edge by the size of one.
    const m = Math.ceil(margin);
    gl.viewport(-m, -m, this.width + 2 * m, this.height + 2 * m);
    gl.uniform2f(at.origin, originX + firstTileX * tileSize + m, originY + firstTileY * tileSize + m);
    gl.uniform2f(at.view, this.width + 2 * m, this.height + 2 * m);
    gl.uniform1f(at.scale, scale);
    gl.uniform1f(at.tile, tileSize);
    gl.uniform1f(at.radius, radius);
    gl.uniform1f(at.back, (1 - simulation.blend) * CONFIG.maxTimestep);
    gl.uniform1i(at.across, tilesX);
    gl.drawArraysInstanced(gl.POINTS, 0, count, tilesX * tilesY);
    gl.viewport(0, 0, this.width, this.height);
  }
}

const canvas = document.getElementById("worldCanvas");
// Start with as large a world as this machine is likely to carry.
const phone = matchMedia("(pointer: coarse)").matches;
CONFIG.worldSize = [phone ? 3200 : 4800, 3200, 1600][window.Pace?.level ?? 0];
const simulation = new Simulation();
{
  // Leave a core for the page and one for the graphics driver.
  const cores = navigator.hardwareConcurrency || 4;
  try {
    simulation.team = new Team(Math.max(1, Math.min(6, cores - 2)), () => simulation.arrived());
  } catch {
    // Without workers the same loop runs here.
  }
}
const renderer = new Renderer(canvas, simulation);
const ui = new UI(simulation, renderer);
renderer.resetCamera();

let lastTime = performance.now();
let smoothedFps = 60;
let uiAccumulator = 0;

// Exposed for inspection from the console: window.particleLife.timings shows
// where a frame goes, which is the only honest way to tune the simulation.
const timings = { stepMs: 0, drawMs: 0 };
window.particleLife = { simulation, renderer, ui, timings };

function animate(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  smoothedFps = smoothedFps * 0.95 + (1 / Math.max(0.001, dt)) * 0.05;

  const stepStart = performance.now();
  simulation.step(dt);
  const drawStart = performance.now();
  renderer.draw();
  const drawEnd = performance.now();
  timings.stepMs = timings.stepMs * 0.9 + (drawStart - stepStart) * 0.1;
  timings.drawMs = timings.drawMs * 0.9 + (drawEnd - drawStart) * 0.1;

  // The DOM panels are far more expensive than the canvas; refresh them at
  // roughly 5 Hz instead of every frame.
  uiAccumulator += dt;
  if (uiAccumulator > 0.2) {
    ui.update(smoothedFps);
    uiAccumulator = 0;
  }

  requestAnimationFrame(animate);
}

window.Pace?.changed?.(() => renderer.resize());
requestAnimationFrame(animate);
