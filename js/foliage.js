import * as T from "three";
import { seed } from "./materials.js?v=95d6bec91e";

// Four plants on one sheet, base at the bottom of each quarter: grown ivy,
// young ivy, a plain oval leaf, and a fern frond. Colour, cut-out shape and
// relief are painted together, so every vein that shows is also a groove.
const size = 512;
export const kinds = { ivy: 0, young: 1, oval: 2, fern: 3 };

// Right half of each outline: control and end points, from the stalk up.
const outlines = [
  [[0.06, 0.05, 0.2, 0.03], [0.36, 0.02, 0.4, 0.13], [0.34, 0.24, 0.3, 0.3], [0.36, 0.36, 0.485, 0.47], [0.34, 0.51, 0.24, 0.57], [0.17, 0.7, 0, 0.985]],
  [[0.05, 0.05, 0.17, 0.05], [0.31, 0.07, 0.35, 0.22], [0.38, 0.32, 0.43, 0.38], [0.31, 0.47, 0.23, 0.62], [0.14, 0.8, 0, 0.98]],
  [[0.1, 0.04, 0.2, 0.14], [0.36, 0.32, 0.31, 0.52], [0.24, 0.76, 0, 0.985]],
];
const veins = [
  [[0, 0.95], [0.45, 0.46], [0.36, 0.13], [0.17, 0.06]],
  [[0, 0.94], [0.4, 0.38], [0.29, 0.13]],
  [[0, 0.95]],
];

function sheet() {
  const make = () => {
    const c = document.createElement("canvas");
    c.width = c.height = size * 2;
    return c.getContext("2d", { willReadFrequently: true });
  };
  const paint = make(),
    shape = make(),
    relief = make();
  const rand = seed(4187);
  shape.fillStyle = "#000";
  shape.fillRect(0, 0, size * 2, size * 2);
  relief.fillStyle = "#808080";
  relief.fillRect(0, 0, size * 2, size * 2);
  for (let kind = 0; kind < 4; kind++) {
    const ox = (kind % 2) * size,
      oy = (kind >> 1) * size;
    const X = (x) => ox + (0.5 + x) * size,
      Y = (y) => oy + (0.01 + y * 0.98) * size;
    for (const g of [paint, shape, relief]) {
      g.save();
      g.beginPath();
      g.rect(ox, oy, size, size);
      g.clip();
    }
    paint.fillStyle = ["#40602b", "#587a30", "#4a6a2c", "#4d7429"][kind];
    paint.fillRect(ox, oy, size, size);
    // Pigment gathers in patches a few cells wide.
    for (let i = 0; i < 2600; i++) {
      const x = ox + rand() * size,
        y = oy + rand() * size,
        r = 2 + rand() ** 3 * 34;
      paint.fillStyle = ["#1f3d160f", "#7f9a3c0e", "#2c4d1c12", "#a3ad520a"][Math.floor(rand() * 4)];
      paint.beginPath();
      paint.ellipse(x, y, r, r * (0.4 + rand() * 0.6), rand() * 3, 0, 6.3);
      paint.fill();
    }
    if (kind === 3) frond(X, Y);
    else blade(kind, X, Y);
    for (const g of [paint, shape, relief]) g.restore();
  }

  function stroke(g, colour, width, points) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
    g.stroke();
  }
  // A vein is a pale line with a shaded side, sitting in a soft valley.
  function vein(points, width) {
    stroke(relief, "#00000022", width * 5, points);
    stroke(relief, "#00000030", width * 2.6, points);
    stroke(relief, "#ffffff50", width * 0.9, points);
    stroke(paint, "#16290e38", width * 3, points.map(([x, y]) => [x + width * 0.6, y]));
    stroke(paint, width > 1.6 ? "#c9d294c8" : "#aebf7894", width, points);
  }
  function grow(x, y, angle, length, width, depth) {
    const points = [[x, y]],
      n = Math.max(4, Math.round(length / 9));
    let turn = 0;
    for (let i = 1; i <= n; i++) {
      turn = turn * 0.7 + (rand() - 0.5) * 0.09;
      angle += turn * 0.5;
      x += (Math.cos(angle) * length) / n;
      y += (Math.sin(angle) * length) / n;
      points.push([x, y]);
      if (depth && i > 1 && i < n) {
        const side = i % 2 ? 1 : -1;
        grow(x, y, angle + side * (0.62 + rand() * 0.3), length * (depth > 1 ? 0.46 : 0.3) * (1.1 - i / n), width * 0.5, depth - 1);
      }
    }
    vein(points, width);
  }
  function blade(kind, X, Y) {
    shape.fillStyle = "#fff";
    shape.beginPath();
    shape.moveTo(X(0), Y(0.09));
    const wobble = [1, -1].map(() => outlines[kind].map(() => [(rand() - 0.5) * 0.035, (rand() - 0.5) * 0.035]));
    for (const [s, side] of [1, -1].entries()) {
      shape.moveTo(X(0), Y(0.09));
      for (const [i, [a, b, c, d]] of outlines[kind].entries()) {
        const [wx, wy] = c ? wobble[s][i] : [0, 0];
        shape.quadraticCurveTo(X(side * (a + wx * 0.5)), Y(b + wy * 0.5), X(side * Math.max(0, c + wx)), Y(Math.min(0.99, d + wy)));
      }
      shape.closePath();
    }
    shape.fill();
    shape.fillRect(X(-0.008), Y(0), size * 0.016, size * 0.12);
    // The finest veins close into small cells, slightly blistered.
    for (let i = 0; i < 2300; i++) {
      const x = X(rand() - 0.5),
        y = Y(rand()),
        r = 4 + rand() * 9;
      relief.fillStyle = "#ffffff16";
      relief.beginPath();
      relief.arc(x, y, r, 0, 6.3);
      relief.fill();
      stroke(paint, "#8ba0541c", 0.8, Array.from({ length: 6 }, (_, k) => [x + Math.cos(k * 1.26) * r, y + Math.sin(k * 1.26) * r]));
    }
    const root = [X(0), Y(0.09)];
    for (const [x, y] of veins[kind])
      for (const side of x ? [1, -1] : [1]) {
        const dx = X(side * x) - root[0],
          dy = Y(y) - root[1];
        grow(...root, Math.atan2(dy, dx), Math.hypot(dx, dy) * 0.96, x ? 3 : 4.2, 2);
      }
    // Age: scorched spots with a pale ring, and holes something has eaten.
    for (let i = 0; i < 11; i++) {
      const x = X((rand() - 0.5) * 0.7),
        y = Y(0.1 + rand() * 0.7),
        r = 1.5 + rand() ** 3 * 13;
      for (const [c, f] of [["#b9ab5a50", 1.7], ["#5b3d1d90", 1.15], ["#3a2512a0", 0.6]]) {
        paint.fillStyle = c;
        paint.beginPath();
        paint.ellipse(x, y, r * f, r * f * (0.6 + rand() * 0.5), rand() * 3, 0, 6.3);
        paint.fill();
      }
      if (i < 2 && kind !== 1) {
        shape.fillStyle = "#000";
        shape.beginPath();
        shape.ellipse(x, y, r * 0.8, r * 0.5, rand() * 3, 0, 6.3);
        shape.fill();
      }
    }
  }
  function frond(X, Y) {
    for (let i = 0; i < 27; i++) {
      const t = 0.06 + (i / 27) * 0.91;
      const long = 0.47 * Math.min(1, 0.45 + t * 2.4) * (1 - t) ** 0.62 + 0.012;
      for (const side of [1, -1]) {
        const y0 = t + (side > 0 ? 0.013 : 0),
          lift = 0.1 + 0.12 * t,
          n = 13,
          up = [],
          down = [],
          reach = long * (0.92 + rand() * 0.14);
        for (let k = 0; k <= n; k++) {
          const u = k / n,
            half = 0.0165 * (1 - u) ** 0.55 * (k % 2 ? 1.12 : 0.74) + 0.001,
            x = side * u * reach,
            y = y0 + lift * u * reach + 0.09 * u * u * reach;
          up.push([X(x), Y(y + half)]);
          down.unshift([X(x), Y(y - half)]);
        }
        shape.fillStyle = "#fff";
        shape.beginPath();
        for (const p of [...up, ...down]) shape.lineTo(...p);
        shape.fill();
        const mid = up.map(([x, y], k) => [x, (y + down[n - k][1]) / 2]);
        stroke(paint, "#a9bd6a80", 1.6, mid);
        stroke(relief, "#00000040", 5, mid);
      }
    }
    stroke(shape, "#fff", 6, [[X(0), Y(0)], [X(0), Y(0.97)]]);
    stroke(paint, "#74602f", 6, [[X(0), Y(0)], [X(0), Y(0.6)]]);
    stroke(paint, "#93994d", 3, [[X(0), Y(0.4)], [X(0), Y(0.97)]]);
  }
  const wide = size * 2,
    colour = paint.getImageData(0, 0, wide, wide).data,
    cut = shape.getImageData(0, 0, wide, wide).data,
    high = relief.getImageData(0, 0, wide, wide).data;
  const pixels = new Uint8Array(colour.buffer),
    normal = new Uint8Array(pixels.length);
  for (let y = 0; y < wide; y++)
    for (let x = 0; x < wide; x++) {
      const k = (y * wide + x) * 4;
      pixels[k + 3] = cut[k];
      const dx = (high[k - 4 * (x > 0)] - high[k + 4 * (x < wide - 1)]) * 0.035,
        dy = (high[k - 4 * wide * (y > 0)] - high[k + 4 * wide * (y < wide - 1)]) * 0.035,
        s = 127 / Math.hypot(1, dx, dy);
      normal[k] = 128 + dx * s;
      normal[k + 1] = 128 + dy * s;
      normal[k + 2] = 128 + s;
      normal[k + 3] = 255;
    }
  const texture = (data, space) => {
    const map = new T.DataTexture(data, wide, wide);
    map.colorSpace = space;
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  };
  return [texture(pixels, T.SRGBColorSpace), texture(normal, T.NoColorSpace)];
}

// Leaves are thin enough to glow when the sun is behind them, and waxy
// enough to catch the sky on their faces.
export function leaves(pace) {
  const [map, normalMap] = sheet();
  const material = new T.MeshStandardMaterial({
    map,
    normalMap,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.5,
    alphaTest: 0.42,
    alphaToCoverage: true,
  });
  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    side: T.DoubleSide,
    map,
    alphaTest: 0.5,
  });
  const glow = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 toward=directionalLights[0].direction;
        float through=max(0.,dot(-normal,toward))*.8+.2*max(0.,dot(-geometryViewDir,toward));
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          through*=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
        #endif
        // Green passes, red mostly, blue hardly at all.
        vec3 sap=pow(diffuseColor.rgb,vec3(.72))*vec3(.92,1.,.28);
        reflectedLight.directDiffuse+=directionalLights[0].color*sap*through*.23;
      }
      #endif`,
    );
  };
  return { material, depth, glow };
}
