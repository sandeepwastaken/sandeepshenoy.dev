import * as T from "three";
import { pixelsFor } from "./texture-field.js?v=cd891bdfed";
export { seed } from "./texture-field.js?v=cd891bdfed";

const patterns = new Map();
let worker;
function finish(kind, pixels) {
  const entry = patterns.get(kind);
  entry.pixels = pixels;
  for (const map of entry.maps) {
    map.image = { width: 512, height: 512, data: pixels };
    map.needsUpdate = true;
  }
  entry.maps.length = 0;
  window.dispatchEvent(new Event("materialready"));
  if ([...patterns.values()].every((p) => p.pixels)) {
    worker?.terminate();
    worker = null;
  }
}
function prepare(kind) {
  if (patterns.has(kind)) return patterns.get(kind);
  const entry = { pixels: null, maps: [] };
  patterns.set(kind, entry);
  try {
    if (!worker) {
      worker = new Worker(new URL("./texture-field.js?v=cd891bdfed", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => finish(data.kind, data.pixels);
      worker.onerror = () => {
        for (const [key, item] of patterns) if (!item.pixels) finish(key, pixelsFor(key));
      };
    }
    worker.postMessage(kind);
  } catch {
    finish(kind, pixelsFor(kind));
  }
  return entry;
}
export function surface(kind, color, repeatX = 1, repeatY = 1) {
  const entry = prepare(kind);
  const size = entry.pixels ? 512 : 1;
  const map = new T.DataTexture(entry.pixels || new Uint8Array([184, 184, 184, 255]), size, size);
  if (!entry.pixels) entry.maps.push(map);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return new T.MeshStandardMaterial({
    color,
    map,
    bumpMap: map,
    bumpScale: kind === "stone" ? 0.33 : kind === "fabric" ? 0.105 : 0.045,
    roughness: kind === "wood" ? 0.48 : 0.86,
  });
}

export function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d"),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of [
    [0, 1],
    [0.17, 0.54],
    [0.48, 0.14],
    [1, 0],
  ])
    g.addColorStop(p, `rgba(255,255,255,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
