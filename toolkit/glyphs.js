// The home page's typed fluid, small enough to live inside a card. A word is a
// source in the fluid: it sheds dye from its edge, and its letters fill from
// left to right when there is progress to show.
const symbols = ".,:;·/(){}ioar+tfx0%8#@1",
  levels = 20;
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sheets = new Map();
// Every letter at every brightness, with the home page's split of color.
function sheet(size, dpr) {
  const key = size + "/" + dpr;
  if (sheets.has(key)) return sheets.get(key);
  const side = Math.ceil(size * 1.3 * dpr),
    c = document.createElement("canvas");
  c.width = side * symbols.length;
  c.height = side * levels;
  const g = c.getContext("2d");
  g.font = `500 ${Math.round(size * dpr)}px "SFMono-Regular",Consolas,monospace`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let j = 1; j < levels; j++) {
    const a = j / (levels - 1),
      v = Math.round(96 + 156 * a * a),
      shift = dpr * (0.3 + 0.55 * a);
    for (let i = 0; i < symbols.length; i++) {
      const x = (i + 0.5) * side,
        y = (j + 0.5) * side;
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 0.05 + 0.9 * a;
      g.fillStyle = `rgb(${v} ${v} ${v})`;
      g.fillText(symbols[i], x, y);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha *= 0.34;
      g.fillStyle = "rgb(255 135 40)";
      g.fillText(symbols[i], x - shift, y);
      g.fillStyle = "rgb(40 160 255)";
      g.fillText(symbols[i], x + shift, y);
    }
  }
  const out = { c, side };
  sheets.set(key, out);
  return out;
}
const stencil = document.createElement("canvas");
export function glyphs(canvas, { words = [], every = 2600, size = 9, at = 0.5, tall = 0.62, gas = 1 } = {}) {
  const ctx = canvas.getContext("2d");
  let pace = window.Pace?.level || 0,
    w, h, dpr, cw, ch, cols, rows, art;
  let u, v, d, u0, v0, d0, p, q, div, mask, next, from, turn, shown, grain;
  let word = "",
    part = null,
    filled = 0,
    index = 0,
    changed = 0,
    swap = 1,
    alive = true,
    seen = true,
    last = 0,
    heat = 0,
    edge = [];
  const cursor = { x: 0, y: 0, dx: 0, dy: 0, on: false };
  // Slow eddies that wander by small random pushes, each a little different.
  const eddies = Array.from({ length: 5 }, (_, i) => ({ x: Math.random(), y: Math.random(), a: 0, b: 0, spin: (i % 2 ? 1 : -1) * (0.05 + Math.random() * 0.09), r: 0.16 + Math.random() * 0.16 }));
  function letters(text) {
    const out = new Float32Array(cols * rows);
    if (!text) return out;
    const k = 4;
    stencil.width = cols * k;
    stencil.height = rows * k;
    const g = stencil.getContext("2d", { willReadFrequently: true }),
      sx = (cols * k) / w,
      sy = (rows * k) / h;
    let font = h * tall;
    const face = (n) => `600 ${n}px Inter,system-ui,sans-serif`;
    g.font = face(font);
    font = Math.min(font, (font * w * 0.86) / g.measureText(text).width);
    g.scale(sx, sy);
    g.font = face(font);
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillText(text, w / 2, h * at + font * 0.36);
    const data = g.getImageData(0, 0, cols * k, rows * k).data;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        let sum = 0;
        for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) sum += data[((j * k + y) * cols * k + i * k + x) * 4 + 3];
        out[j * cols + i] = sum / (255 * k * k);
      }
    g.setTransform(1, 0, 0, 1, 0, 0);
    return out;
  }
  function measure() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return (w = 0);
    dpr = Math.min(devicePixelRatio, [2, 1.25, 1][pace]);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // Big stages get bigger letters, so the number of them stays bounded.
    const s = Math.max(size, Math.sqrt((w * h) / [5200, 3600, 2200][pace]) * 1.1);
    cw = s * 0.66;
    ch = s;
    cols = Math.ceil(w / cw);
    rows = Math.ceil(h / ch);
    art = sheet(Math.round(s * 10) / 10, dpr);
    [u, v, d, u0, v0, d0, p, q, div, turn, shown] = Array.from({ length: 11 }, () => new Float32Array(cols * rows));
    grain = Float32Array.from({ length: cols * rows }, Math.random);
    mask = letters(word);
    from = mask;
    next = mask;
    swap = 1;
    edge = Array.from({ length: rows }, () => 0);
    if (still.matches) draw(1);
  }
  const bilinear = (f, x, y) => {
    x = clamp(x, 0, cols - 1.01);
    y = clamp(y, 0, rows - 1.01);
    const a = x | 0,
      b = y | 0,
      k = a + b * cols;
    x -= a;
    y -= b;
    return (1 - y) * ((1 - x) * f[k] + x * f[k + 1]) + y * ((1 - x) * f[k + cols] + x * f[k + cols + 1]);
  };
  function push(x, y, r, dx, dy, spin, dye) {
    for (let j = Math.max(1, Math.floor(y - r)); j <= Math.min(rows - 2, y + r); j++)
      for (let i = Math.max(1, Math.floor(x - r)); i <= Math.min(cols - 2, x + r); i++) {
        const a = (i - x) / r,
          b = (j - y) / r,
          f = Math.max(0, 1 - a * a - b * b) ** 2,
          k = j * cols + i;
        u[k] += f * (dx - b * spin);
        v[k] += f * (dy + a * spin);
        d[k] = Math.min(1.3, d[k] + f * dye);
      }
  }
  function advance(dt) {
    const f = dt * 30;
    for (const e of eddies) {
      e.a = (e.a + (Math.random() - 0.5) * 0.0032) * 0.982;
      e.b = (e.b + (Math.random() - 0.5) * 0.0032) * 0.982;
      e.x += e.a * f;
      e.y += e.b * f;
      if (e.x < 0.05 || e.x > 0.95) (e.a = -e.a), (e.x = clamp(e.x, 0.05, 0.95));
      if (e.y < 0.1 || e.y > 0.9) (e.b = -e.b), (e.y = clamp(e.y, 0.1, 0.9));
      push(e.x * cols, e.y * rows, e.r * cols, e.a * 9, e.b * 9, e.spin * (1 + heat), 0.021 * gas);
    }
    if (cursor.on || heat > 0.02) push(cursor.x, cursor.y, 3 + cols * 0.05 + heat * 3, cursor.dx * 0.5, cursor.dy * 0.5, 0.16 + 0.5 * heat, 0.09 + 0.22 * heat);
    cursor.dx *= 0.7;
    cursor.dy *= 0.7;
    heat += ((cursor.drag ? 1 : 0) - heat) * 0.08;
    [u, u0] = [u0, u];
    [v, v0] = [v0, v];
    [d, d0] = [d0, d];
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i,
          x = i - u0[k] * f,
          y = j - v0[k] * f;
        u[k] = bilinear(u0, x, y) * 0.985;
        v[k] = bilinear(v0, x, y) * 0.985 - 0.005 * d0[k];
        d[k] = bilinear(d0, x, y) * 0.945;
        const m = mask[k];
        // The rim of each letter feeds the fluid, never its middle.
        if (m > 0.05) d[k] += m * (1 - m) * 0.32 + m * 0.012;
      }
    for (let j = 1; j < rows - 1; j++) for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++) turn[k] = 0.5 * (v[k + 1] - v[k - 1] - u[k + cols] + u[k - cols]);
    for (let j = 1; j < rows - 1; j++)
      for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++) {
        const gx = Math.abs(turn[k + 1]) - Math.abs(turn[k - 1]),
          gy = Math.abs(turn[k + cols]) - Math.abs(turn[k - cols]),
          s = (0.2 * turn[k]) / (Math.hypot(gx, gy) + 1e-4);
        u[k] += gy * s;
        v[k] -= gx * s;
        div[k] = 0.5 * (u[k + 1] - u[k - 1] + v[k + cols] - v[k - cols]);
      }
    for (let n = 0; n < 6; n++) {
      for (let j = 1; j < rows - 1; j++) for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++) q[k] = 0.25 * (p[k - 1] + p[k + 1] + p[k - cols] + p[k + cols] - div[k]);
      [p, q] = [q, p];
    }
    for (let j = 1; j < rows - 1; j++)
      for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++) {
        u[k] = clamp(u[k] - 0.5 * (p[k + 1] - p[k - 1]), -1.8, 1.8);
        v[k] = clamp(v[k] - 0.5 * (p[k + cols] - p[k - cols]), -1.8, 1.8);
      }
  }
  function draw(ease) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const line = part === null ? 1e9 : filled * cols;
    for (let j = 0; j < rows; j++) {
      const ahead = line + (edge[j] || 0);
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i,
          rim = Math.min(1, Math.min(i + 1, cols - i) / (cols * 0.09), Math.min(j + 1, rows - j) / (rows * 0.12));
        const thin = Math.min(1, d[k]),
          fluid = Math.min(0.62, thin * thin * 1.15 + Math.abs(turn[k]) * 0.07) * rim,
          m = mask[k],
          lit = part === null ? 1 : clamp((ahead - i) / 2.4, 0, 1);
        // Letters push the loose glyphs behind them down so they stay legible.
        const target = Math.max(fluid * (1 - 0.75 * m), m * (0.2 + 0.72 * lit) + fluid * 0.1 * m);
        shown[k] += (target - shown[k]) * ease;
        const level = Math.min(levels - 1, (shown[k] * levels) | 0);
        if (!level) continue;
        const s = m > 0.4 ? (grain[k] * 7 + (shown[k] * 9 | 0)) % 7 | 0 : -1,
          glyph = s >= 0 ? 17 + s : ((shown[k] * 15) | 0) + ((grain[k] * 8) | 0);
        ctx.drawImage(art.c, (glyph % symbols.length) * art.side, level * art.side, art.side, art.side, Math.round((i + 0.5) * cw * dpr - art.side / 2), Math.round((j + 0.5) * ch * dpr - art.side / 2), art.side, art.side);
      }
    }
  }
  function frame(now) {
    if (!alive) return;
    requestAnimationFrame(frame);
    if (!seen || !w || now - last < [30, 32, 48][pace]) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (words.length > 1 && part === null && now - changed > every) {
      changed = now;
      say(words[(index = (index + 1) % words.length)]);
    }
    if (swap < 1) {
      swap = Math.min(1, swap + dt * 1.7);
      // Each cell crosses over in its own moment, so words dissolve.
      for (let k = 0; k < mask.length; k++) {
        const t = clamp((swap * 1.5 - grain[k] * 0.5) / 1, 0, 1);
        mask[k] = from[k] + (next[k] - from[k]) * t * t * (3 - 2 * t);
      }
    }
    if (part !== null) {
      filled += (part - filled) * (1 - Math.exp(-dt * 6));
      for (let j = 0; j < rows; j++) edge[j] = clamp(edge[j] * 0.93 + (Math.random() - 0.5) * 1.5, -4, 4);
    }
    advance(dt);
    draw(1 - Math.exp(-dt * 16));
  }
  function say(text) {
    if (text === word) return;
    word = text;
    if (!w) return;
    from = Float32Array.from(mask);
    mask = Float32Array.from(mask);
    next = letters(text);
    swap = 0;
    if (still.matches) (mask = next), (swap = 1), draw(1);
  }
  const move = (e) => {
    const box = canvas.getBoundingClientRect(),
      x = (e.clientX - box.left) / cw,
      y = (e.clientY - box.top) / ch;
    if (cursor.on) (cursor.dx = clamp(x - cursor.x, -3, 3)), (cursor.dy = clamp(y - cursor.y, -3, 3));
    cursor.x = x;
    cursor.y = y;
    cursor.on = true;
  };
  const host = canvas.parentElement,
    leave = () => (cursor.on = false);
  host.addEventListener("pointermove", move);
  host.addEventListener("dragover", move);
  host.addEventListener("pointerleave", leave);
  const sized = new ResizeObserver(() => (canvas.clientWidth !== w || canvas.clientHeight !== h) && measure());
  sized.observe(canvas);
  const looked = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
  looked.observe(canvas);
  window.Pace?.changed?.((level) => alive && ((pace = level), measure()));
  word = words[0] || "";
  changed = performance.now();
  measure();
  document.fonts?.ready.then(() => alive && w && ((next = letters(word)), (mask = Float32Array.from(next)), (swap = 1), still.matches && draw(1)));
  if (!still.matches) requestAnimationFrame(frame);
  return {
    say,
    cycle(list) {
      words = list;
      index = 0;
      changed = performance.now();
      say(list[0] || "");
    },
    progress(x) {
      if (part === null) filled = 0;
      part = x === null ? null : clamp(x, 0, 1);
      if (still.matches && w) (filled = part ?? 1), draw(1);
    },
    drag: (on) => (cursor.drag = on),
    stop() {
      alive = false;
      sized.disconnect();
      looked.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("dragover", move);
      host.removeEventListener("pointerleave", leave);
    },
  };
}
