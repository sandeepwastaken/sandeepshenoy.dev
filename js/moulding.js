import * as T from "three";

// Sweep a milled cross-section around a rectangle. Each rail starts a
// new grain direction at the mitre. The recesses retain a darker finish.
export function moulding(width, height, variation) {
  // Inset from the outside, depth, finish brightness.
  const profile = [
    [0, -0.08, 0.67],
    [0, 0.108, 0.78],
    [0.005, 0.119, 1.08],
    [0.011, 0.124, 1.23],
    [0.016, 0.123, 1.04],
    [0.02, 0.114, 0.64],
    [0.022, 0.113, 0.55],
    [0.026, 0.119, 1.14],
    [0.047, 0.115, 1],
    [0.061, 0.106, 0.89],
    [0.068, 0.097, 0.72],
    [0.072, 0.097, 0.62],
    [0.076, 0.105, 1.04],
    [0.081, 0.106, 1.22],
    [0.086, 0.101, 0.94],
    [0.086, 0.079, 0.5],
  ];
  const positions = [],
    uv = [],
    colors = [],
    indices = [];
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  for (let rail = 0; rail < 4; rail++) {
    const length = rail % 2 ? height : width;
    for (let j = 0; j < profile.length; j++) {
      const [inset, z, value] = profile[j];
      const k = positions.length / 3;
      for (let end = 0; end < 2; end++) {
        const [sx, sy] = corners[(rail + end) % 4];
        positions.push(sx * (width / 2 - inset), sy * (height / 2 - inset), z);
        uv.push(
          variation * 0.13 + rail * 0.237 + inset * 1.74 + z * 0.52,
          (end ? length - inset : inset) * 0.47 + rail * 0.36,
        );
        colors.push(value, value, value);
      }
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
