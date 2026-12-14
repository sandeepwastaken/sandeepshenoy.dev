// The same cells sample all three scenes. The land bitset is an 8x8
// majority vote over the Earth project's 4096x2048 water-mask alpha.
export function scenes() {
  let land;
  fetch(new URL("./land.bin", import.meta.url))
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => {
      if (b?.byteLength === 16384) land = new Uint8Array(b);
    })
    .catch(() => {});
  let cols,
    rows,
    cell,
    line,
    w,
    h,
    globe,
    fishField,
    points,
    rank,
    elapsed = 0;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  function resize(width, height, c, r, cw, ch) {
    cols = c;
    rows = r;
    cell = cw;
    line = ch;
    w = width;
    h = height;
    globe = new Float32Array(c * r);
    fishField = new Float32Array(c * r);
    rank = new Float32Array(c * r);
    points = [];
    // Orthographic sphere. Cache its inverse projection and lighting, then
    // rotate the longitude samples, keeping the terminator and rim fixed.
    const radius = Math.min(w * 0.478, h * 0.69);
    const centerY = h * 0.12 + radius;
    for (let j = 1; j < r - 1; j++)
      for (let i = 1; i < c - 1; i++) {
        const k = j * c + i;
        rank[k] = ((Math.imul(k, 1597334677) ^ Math.imul(j, 3812015801)) >>> 0) / 4294967296;
        const x = ((i - 0.5) * cw - w * 0.5) / radius;
        const y = (centerY - (j - 0.5) * ch) / radius;
        const z2 = 1 - x * x - y * y;
        if (z2 < 0) continue;
        const z = Math.sqrt(z2),
          tilt = 0.34;
        const north = y * Math.cos(tilt) + z * Math.sin(tilt);
        const lon = Math.atan2(x, z * Math.cos(tilt) - y * Math.sin(tilt));
        const lat = Math.asin(north);
        const row = Math.min(255, Math.floor(256 * (0.5 - lat / Math.PI)));
        const light = clamp(0.55 * z + 0.59 * y - 0.31 * x + 0.08);
        points.push({
          k,
          row: row * 64,
          lon: 512 * (0.5 + lon / (2 * Math.PI)),
          light,
          limb: Math.exp(-z2 * 23),
          grid: Math.abs(Math.sin(12 * lat)) < 0.086,
        });
      }
  }
  function earth(t) {
    const angle = t * 13.8 - 134;
    for (const { k, row, lon, light, limb, grid } of points) {
      const x = Math.floor(lon + angle) & 511;
      const solid = (land[row + (x >> 3)] >> (x & 7)) & 1;
      const line = grid || x % 32 === 0;
      globe[k] = 0.08 + 0.11 * light + 0.44 * limb + (solid ? 0.265 + 0.406 * light : line ? 0.09 : 0);
    }
  }

  // Each school follows a slowly curving course. Swimmers steer toward the
  // local school centre, align with neighbours and separate at short range.
  const shoal = Array.from({ length: 11 }, (_, i) => ({
    direction: i < 6 ? 1 : -1,
    x: ((i * 57) % 111) / 111,
    y: 0.18 + ((i * 17) % 48) / 100,
    depth: 0.54 + (0.46 * ((i * 43) % 59)) / 59,
    vy: 0,
    speed: 0.05,
    beat: i * 4.71,
  }));
  function swim(t, dt) {
    fishField.fill(0);
    // Keep enough glyphs across each silhouette for fins and tails on phones.
    const s = Math.min(Math.max(w, 88 * cell), w * 1.65, h * 1.6);
    for (const a of shoal) {
      let align = 0,
        repel = 0,
        near = 0,
        center = 0;
      for (const b of shoal) {
        if (b === a || b.direction !== a.direction) continue;
        const dx = ((a.x - b.x) * w) / h,
          dy = a.y - b.y,
          d2 = dx * dx + dy * dy;
        if (d2 > 0.14) continue;
        near++;
        center -= dy;
        align += b.vy;
        if (d2 < 0.032) repel += dy / (d2 + 0.003);
      }
      const home =
        0.37 + 0.125 * Math.sin(a.x * 4 + t * 0.62 + a.direction * 1.6) + 0.042 * Math.cos(a.beat);
      const steering =
        0.12 * (home - a.y) +
        0.023 * repel +
        0.047 * Math.cos(a.beat * 0.87 + t * 0.84) +
        (near ? (0.27 * align + 0.14 * center) / near : 0);
      a.vy = Math.max(-0.062, Math.min(0.062, a.vy + dt * (steering - 1.5 * a.vy)));
      a.speed = 0.045 + 0.035 * a.depth + 0.014 * Math.cos(t * 0.5 + a.beat);
      a.x += dt * a.direction * a.speed;
      a.y += dt * a.vy;
      if (a.x > 1.19) a.x = -0.19;
      if (a.x < -0.19) a.x = 1.19;
      const L = (0.094 + 0.092 * a.depth) * s;
      const angle = Math.atan2(a.vy * h, a.speed * w) * 0.62;
      const co = Math.cos(angle),
        si = Math.sin(angle),
        beat = t * 5 + a.beat;
      const cx = a.x * w,
        cy = a.y * h;
      const x0 = Math.max(1, Math.floor((cx - L * 0.72) / cell));
      const y0 = Math.max(1, Math.floor((cy - L * 0.58) / line));
      for (let j = y0; j < rows - 1 && j * line < cy + L * 0.65; j++)
        for (let i = x0; i < cols - 1 && i * cell < cx + L * 0.76; i++) {
          const dx = (((i - 0.5) * cell - cx) / L) * a.direction,
            dy = ((j - 0.5) * line - cy) / L;
          const x = dx * co + dy * si;
          if (x < -0.59 || x > 0.49) continue;
          const y = -dx * si + dy * co - 0.083 * Math.sin(beat + x * 5) * (0.5 - x) ** 2;
          // Tapered flank, a flicking forked tail, fins and a dark eye.
          const side = (x - 0.072) / 0.412;
          const radius = 0.166 * Math.sqrt(Math.max(0, 1 - side * side)) * (1 + 0.34 * side);
          const flank = Math.abs(y) < radius;
          const tail = x < -0.25 && Math.abs(y) < (-x - 0.24) * 0.72 && x > -0.416 - Math.abs(y) * 0.82;
          const fin = Math.abs(x + 0.043) < 0.14 && Math.abs(y) < 0.265 - 0.91 * Math.abs(x + 0.061);
          if (!(flank || tail || fin)) continue;
          let value = flank ? 0.7 + 0.23 * Math.cos(13 * y) + 0.08 * Math.cos(x * 37) : 0.62;
          if ((x - 0.327) ** 2 + (y + 0.039) ** 2 < 0.00098) value = 0.02;
          const k = j * cols + i;
          fishField[k] = Math.max(fishField[k], value * a.depth);
        }
    }
  }
  let current = 0,
    next = 0,
    fade = 1,
    held = 0;
  function update(dt, active) {
    if (!cols) return;
    elapsed += dt;
    // Interrupt an idle dissolve immediately on input. Only resume the
    // rotation after the wake has been left alone for a full interval.
    if (active) {
      held = 0;
      if (next !== 0) {
        if (fade > 0.5) current = next;
        next = 0;
        fade = 0;
      }
    } else if (fade >= 1) {
      held += dt;
      if (held >= 5.4) {
        next = (current + 1) % 3;
        if (next === 1 && !land) next = 2;
        held = 0;
        fade = 0;
      }
    }
    fade = Math.min(1, fade + dt / (active ? 0.27 : 1.45));
    if (fade === 1) current = next;
    if (current === 1 || next === 1) earth(elapsed);
    if (current === 2 || next === 2) swim(elapsed, dt);
  }
  function value(k, gas) {
    const first = current === 0 ? gas : current === 1 ? globe[k] : fishField[k];
    if (current === next) return first;
    const second = next === 0 ? gas : next === 1 ? globe[k] : fishField[k];
    const f = clamp((fade - rank[k] * 0.74) / 0.26);
    return first + (second - first) * f * f * (3 - 2 * f);
  }
  return { resize, update, value };
}
