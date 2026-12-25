// A world cut open: what lies under what, how thick, and whether it is solid or melted. Drawn small, for the panel.
import { rng } from './engine.js?v=86b263817c';

const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
/** Smooth lumps that join up all the way round. */
function lumps(next, n) { const v = Float32Array.from({ length: n }, () => next() * 2 - 1); return t => { t = (t % 1 + 1) % 1 * n; const i = Math.floor(t), f = t - i, w = f * f * (3 - 2 * f); return v[i % n] * (1 - w) + v[(i + 1) % n] * w; }; }
/** layers: from the middle out, [name, how far out it reaches, color, state]. */
export function cutaway(canvas, layers, seed = 7) {
  const N = canvas.width, g = canvas.getContext('2d'), img = g.createImageData(N, N), out = img.data, next = rng(seed * 97 + 5), R = N * 0.485, C = N / 2;
  const G = 64, grid = Float32Array.from({ length: G * G }, next), noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, r) => grid[(r & 63) * G + (p & 63)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  // Thin shells are drawn thick enough to be seen; the words beside them give the true size.
  const L = layers.map(l => ({ to: l[1], color: rgb(l[2]), loose: /liquid|fluid|gas|blurred|mush|boiling/.test(l[3]), soft: /blurred|gas|metal/.test(l[3]), a: lumps(next, 9), b: lumps(next, 23) })); let least = 1; for (let i = L.length - 1; i > 0; i--) { least = Math.min(L[i].to, least) - 0.035; L[i - 1].to = Math.min(L[i - 1].to, least); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x + 0.5 - C) / R, dy = (y + 0.5 - C) / R, r = Math.hypot(dx, dy), o = (y * N + x) * 4; if (r > 1.01) continue; const t = Math.atan2(dy, dx) / 6.28318531 + 0.5; let k = L.length - 1, edge = 9, at = 0;
    for (let i = 0; i < L.length; i++) { const to = i === L.length - 1 ? 1 : L[i].to + (L[i].a(t) * 0.007 + L[i].b(t) * 0.004) * (L[i].soft ? 2.2 : 1); if (r < to) { k = i; edge = to - r; break; } at = to; }
    const l = L[k], flow = l.loose ? noise(r * 26 + 3 * noise(dx * 5 + 9, dy * 5 + 9), t * 40) : noise(dx * 21 + 40, dy * 21 + 40), fine = noise(dx * 61 + 7, dy * 61 + 3), tone = 0.8 + 0.24 * flow + 0.16 * fine, melt = l.soft && k < L.length - 1 ? Math.max(0, 1 - edge / 0.07) * 0.5 : 0, c = l.color.map((v, i) => v * (1 - melt) + (L[k + 1]?.color[i] ?? v) * melt);
    // Lit from the upper left; hotter toward the middle; a thin dark seam where two layers meet.
    const lit = 0.9 - 0.13 * dx - 0.15 * dy - 0.12 * r, seam = l.soft ? 1 : 1 - 0.28 * Math.max(0, 1 - edge * R / 1.8), a = Math.min(1, Math.max(0, (1 - r) * R)); for (let i = 0; i < 3; i++) out[o + i] = Math.min(255, c[i] * tone * lit * seam); out[o + 3] = 255 * a;
  }
  g.putImageData(img, 0, 0);
}
