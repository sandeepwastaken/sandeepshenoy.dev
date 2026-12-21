import * as T from "three";
import { pixelsFor } from "./texture-field.js?v=48afd177b4";
export { seed } from "./texture-field.js?v=48afd177b4";

const patterns = new Map();
let worker;
function finish(kind, pattern) {
  const entry = patterns.get(kind);
  entry.pattern = pattern;
  for (const [channel, map] of entry.maps) {
    // Three allocates immutable GPU storage on the first draw. Release
    // the 1x1 placeholder before uploading a full-size texture.
    map.dispose();
    map.image = { width: pattern.size, height: pattern.size, data: pattern[channel] };
    map.needsUpdate = true;
  }
  entry.maps.length = 0;
  window.dispatchEvent(new Event("materialready"));
  if ([...patterns.values()].every((p) => p.pattern)) {
    worker?.terminate();
    worker = null;
  }
}
function prepare(kind) {
  if (patterns.has(kind)) return patterns.get(kind);
  const entry = { pattern: null, maps: [], textures: new Map() };
  patterns.set(kind, entry);
  try {
    if (!worker) {
      worker = new Worker(new URL("./texture-field.js?v=48afd177b4", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => finish(data.kind, data.pattern);
      worker.onerror = () => {
        for (const [key, item] of patterns) if (!item.pattern) finish(key, pixelsFor(key));
      };
    }
    worker.postMessage(kind);
  } catch {
    finish(kind, pixelsFor(kind));
  }
  return entry;
}
const textures = (kind, repeatX, repeatY) => {
  const entry = prepare(kind);
  return function texture(channel, placeholder) {
    const key = [channel, repeatX, repeatY].join(":");
    if (entry.textures.has(key)) return entry.textures.get(key);
    const size = entry.pattern?.size || 1;
    const map = new T.DataTexture(entry.pattern?.[channel] || new Uint8Array(placeholder), size, size);
    if (!entry.pattern) entry.maps.push([channel, map]);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.anisotropy = window.Pace?.level ? 2 : 8;
    map.needsUpdate = true;
    entry.textures.set(key, map);
    return map;
  };
};
export const waves = () => textures("water", 1, 1)("color", [128, 128, 128, 128]);
export function surface(kind, color, repeatX = 1, repeatY = 1) {
  const texture = textures(kind, repeatX, repeatY);
  const map = texture("color", [184, 184, 184, 255]);
  const relief =
    kind === "fabric"
      ? { bumpMap: map, bumpScale: 0.105 }
      : { normalMap: texture("normal", [128, 128, 255, 255]) };
  return new T.MeshStandardMaterial({
    color,
    map,
    ...relief,
    roughness: kind === "wood" ? 0.48 : kind === "stone" ? 0.94 : 0.86,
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
