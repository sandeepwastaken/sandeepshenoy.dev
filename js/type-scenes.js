// The same cells sample every scene. The land bitset is an 8x8
// majority vote over the Earth project's 4096x2048 water-mask alpha.
export function scenes() {
  let land;
  fetch(new URL("./land.bin?v=ce9afbcb9d", import.meta.url))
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
    fields,
    chemistry,
    globe,
    fishField,
    points,
    rank,
    dissolve,
    spread,
    elapsed = 0;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  let wake,
    longitude = 0,
    spin = 0;
  const cursor = { x: 0, y: 0, strength: 0 };
  // A short-lived brush records swept positions between renders, so
  // quick swipes still affect cells between pointer events.
  function interact(dt, trail) {
    const decay = Math.exp(-3.5 * dt);
    cursor.strength *= decay;
    for (let k = 0; k < wake.length; k++) wake[k] *= decay;
    if (!trail.length) return;
    const radius = Math.max(5, Math.min(cols, rows) * 0.135);
    for (const { x, y } of trail) {
      for (let j = Math.max(1, Math.floor(y - radius)); j < Math.min(rows - 1, y + radius); j++)
        for (let i = Math.max(1, Math.floor(x - radius)); i < Math.min(cols - 1, x + radius); i++) {
          const k = j * cols + i;
          const influence = clamp(1 - ((i - x) ** 2 + (((j - y) * line) / cell) ** 2) / (radius * radius));
          wake[k] = Math.max(wake[k], influence * influence);
        }
    }
    const hit = trail[trail.length - 1];
    cursor.x = (hit.x * cell) / w;
    cursor.y = (hit.y * line) / h;
    cursor.strength = 1;
    if (current === 1 || next === 1) {
      const impulse = trail.reduce((sum, p) => sum + p.dx, 0);
      spin = Math.max(-185, Math.min(185, spin - (380 * impulse) / cols));
    }
  }
  function resize(width, height, c, r, cw, ch) {
    cols = c;
    rows = r;
    cell = cw;
    line = ch;
    w = width;
    h = height;
    fields = [null, ...Array.from({ length: render.length - 1 }, () => new Float32Array(c * r))];
    [, globe, fishField] = fields;
    chemistry = null;
    wake = new Float32Array(c * r);
    rank = new Float32Array(c * r);
    dissolve = new Float32Array(c * r);
    spread = null;
    points = [];
    // Orthographic sphere. Cache its inverse projection and lighting, then
    // rotate the longitude samples, keeping the terminator and rim fixed.
    const radius = Math.min(w * 0.478, h * 0.69);
    const centerY = h * 0.12 + radius;
    for (let j = 1; j < r - 1; j++)
      for (let i = 1; i < c - 1; i++) {
        const k = j * c + i;
        rank[k] = ((Math.imul(k, 1597334677) ^ Math.imul(j, 3812015801)) >>> 0) / 4294967296;
        // A soft sweep across the grid with a little per-glyph dither.
        dissolve[k] = (0.5 * i) / c + (0.16 * j) / r + 0.34 * rank[k];
        const x = ((i - 0.5) * cw - w * 0.5) / radius;
        const y = (centerY - (j - 0.5) * ch) / radius;
        const z2 = 1 - x * x - y * y;
        if (z2 < 0) {
          // Leave the sky dark. Only the lit side carries a thin haze, and
          // it is gone within a few cells of the edge.
          const side = clamp(0.5 + 0.42 * y - 0.3 * x);
          globe[k] = 0.2 * side * Math.exp(z2 * 21);
          continue;
        }
        const z = Math.sqrt(z2),
          tilt = 0.34;
        const north = y * Math.cos(tilt) + z * Math.sin(tilt);
        const lon = Math.atan2(x, z * Math.cos(tilt) - y * Math.sin(tilt));
        const lat = Math.asin(north);
        const row = Math.min(255, Math.floor(256 * (0.5 - lat / Math.PI)));
        const light = clamp(0.62 * z + 0.55 * y - 0.42 * x - 0.04);
        // The limb is one cell wide wherever it crosses the grid.
        const depth = ((1 - Math.sqrt(1 - z2)) * radius) / Math.hypot(cw * x, ch * y);
        points.push({
          k,
          row: row * 64,
          lon: 512 * (0.5 + lon / (2 * Math.PI)),
          light,
          limb: clamp(1.25 - depth) * (0.5 + 0.5 * light),
          grid: Math.abs(Math.sin(12 * lat)) < 0.086,
        });
      }
  }
  function earth(t, dt) {
    longitude += spin * dt;
    spin *= Math.exp(-2.7 * dt);
    const angle = t * 13.8 - 134 + longitude;
    for (const { k, row, lon, light, limb, grid } of points) {
      const x = Math.floor(lon + angle) & 511;
      // Blend neighbouring land samples at coastlines as the globe rolls.
      const x2 = (x + 1) & 511,
        f = lon + angle - Math.floor(lon + angle);
      const solid =
        (1 - f) * ((land[row + (x >> 3)] >> (x & 7)) & 1) + f * ((land[row + (x2 >> 3)] >> (x2 & 7)) & 1);
      const line = grid || x % 32 === 0;
      // Seas stay near the bottom of the ramp and land near the top, so the
      // coastlines hold even where the sun has set.
      const ocean = 0.07 + 0.1 * light + (line ? 0.055 + 0.05 * light : 0);
      const continent = 0.42 + 0.56 * light;
      const shade = ocean + (continent - ocean) * solid;
      globe[k] = Math.max(shade, limb * 0.92);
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
    // Refract drifting bands of sunlight from a point above the water.
    for (let j = 1; j < rows - 1; j++) {
      const y = j / rows;
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        const ray = (i / cols - 0.28) / (y + 0.49);
        const wave = wake[k] * 1.8 + ray * 17 + Math.sin(7 * ray + t * 0.57) * 0.83 + Math.sin(t * 0.54);
        const beam = (0.5 + 0.5 * Math.sin(wave)) ** 4 * (0.56 + 0.44 * Math.cos(wave * 2.24 + t));
        const glint = (0.5 + 0.5 * Math.cos(wave * 3.41 + t * 0.58)) ** 9;
        fishField[k] = 0.075 + Math.max(0, 0.9 - y) * (0.095 + 0.68 * beam + 0.17 * glint);
      }
    }
    for (let b = 0; b < 31; b++) {
      const rise = (t * (0.049 + 0.009 * (b % 6)) + b * 0.618) % 1;
      const bx = cols * (0.09 + ((b * 37) % 81) * 0.01 + 0.012 * Math.sin(t * 1.6 + b));
      const by = rows * (0.85 - rise);
      const r = 0.55 + (b % 5) * 0.37;
      for (let j = Math.max(1, Math.floor(by - 3)); j < Math.min(rows - 1, by + 3); j++)
        for (let i = Math.max(1, Math.floor(bx - 3)); i < Math.min(cols - 1, bx + 3); i++) {
          const d = Math.hypot(i - bx, ((j - by) * line) / cell);
          const light = 0.68 - (0.12 * (j - by)) / r;
          const k = j * cols + i;
          fishField[k] = Math.max(fishField[k], light * Math.exp(-2.3 * (d - r) ** 2));
        }
    }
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
      const home = 0.37 + 0.125 * Math.sin(a.x * 4 + t * 0.62 + a.direction * 1.6) + 0.042 * Math.cos(a.beat);
      const away = a.y - cursor.y;
      const alarm = cursor.strength * clamp(1 - ((((a.x - cursor.x) * w) / h) ** 2 + away ** 2) / 0.086);
      const steering =
        alarm * (away > 0 ? 0.91 : -0.91) +
        0.12 * (home - a.y) +
        0.023 * repel +
        0.047 * Math.cos(a.beat * 0.87 + t * 0.84) +
        (near ? (0.27 * align + 0.14 * center) / near : 0);
      const maxSpeed = 0.062 + 0.16 * alarm;
      a.vy = Math.max(-maxSpeed, Math.min(maxSpeed, a.vy + dt * (steering - 1.5 * a.vy)));
      a.speed = 0.15 * alarm + 0.045 + 0.035 * a.depth + 0.014 * Math.cos(t * 0.5 + a.beat);
      a.x += dt * a.direction * a.speed;
      a.y += dt * a.vy;
      if (a.y < 0.09 || a.y > 0.68) {
        a.y = Math.max(0.09, Math.min(0.68, a.y));
        a.vy *= -0.6;
      }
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
          const k = j * cols + i;
          const scales = 0.06 * Math.cos(39 * x + 12 * y + beat * 0.3);
          let value = flank
            ? 0.72 + 0.19 * Math.cos(14 * y) - 0.47 * y + scales + 0.18 * fishField[k]
            : 0.59 + 0.08 * Math.cos(y * 40);
          value *= 0.53 + 0.47 * a.depth;
          if ((x - 0.327) ** 2 + (y + 0.039) ** 2 < 0.00098) value = 0.02;
          fishField[k] = value;
        }
    }
  }
  // Flatten a rotating spiral disk in perspective. The smaller stars
  // travel slightly faster on the inside of the spiral arms.
  function galaxy(t) {
    const stars = fields[3];
    const radius = Math.min(w * 0.515, h * 0.83);
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        const x = ((i - 0.5) * cell - w * 0.5) / radius;
        const y = ((j - 0.5) * line - h * 0.36) / radius;
        const u = x * 0.973 - y * 0.23,
          v = (y * 0.973 + x * 0.23) * 1.53;
        const r = Math.hypot(u, v);
        const a = Math.atan2(v, u) + t * 0.32 + wake[k] * 1.18;
        const arm = 3 * a - 11.9 * Math.log(0.2 + r) + 0.36 * Math.sin(5 * a + 12 * r);
        const dust = 0.53 + 0.22 * Math.sin(17 * a - 32 * r) + 0.19 * Math.sin(31 * a + 55 * r);
        const light = (0.5 + 0.5 * Math.cos(arm)) ** 3;
        const pin = (0.5 + 0.5 * Math.cos(71 * a + 340 * r + t / (r + 0.21))) ** 12;
        const fall = clamp((1.08 - r) * 3.15);
        stars[k] =
          fall *
            (0.15 + 0.46 * Math.exp(-r * 3.5) + light * (0.39 + 0.47 * dust) + pin * (0.16 + 0.17 * light)) +
          (rank[k] > 0.993 ? 0.38 + 0.2 * Math.sin(t * 2 + k) : 0);
      }
  }
  // The pointer is a stone in the downpour. Streams follow the flow around
  // a cylinder: they part above it, slide down its sides and close again
  // below, and beads gather where they land on top.
  const stone = { x: 0, y: 0, size: 0 };
  function rain(t, dt) {
    const streams = fields[4];
    const ease = 1 - Math.exp(-9 * dt);
    if (stone.size < 0.02) {
      stone.x = cursor.x;
      stone.y = cursor.y;
    }
    stone.x += (cursor.x - stone.x) * ease;
    stone.y += (cursor.y - stone.y) * ease;
    stone.size += ((cursor.strength > 0.09 ? 1 : 0) - stone.size) * (1 - Math.exp(-5 * dt));
    const radius = stone.size * Math.min(74, Math.min(w, h) * 0.13);
    const r2 = radius * radius;
    for (let j = 1; j < rows - 1; j++) {
      const y = (j - 0.5) * line - stone.y * h;
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        const x = (i - 0.5) * cell - stone.x * w;
        const d2 = x * x + y * y;
        // Keep a dry pocket, darkest in the middle.
        if (d2 < r2) {
          streams[k] = 0.04 * (d2 / r2);
          continue;
        }
        // The column this cell's water fell from, before it was pushed aside.
        const from = r2 > 1 && d2 < r2 * 30 ? x * (1 - r2 / d2) : x;
        const column = Math.min(cols - 2, Math.max(1, Math.round((from + stone.x * w) / cell + 0.5)));
        const seed = rank[cols + column];
        const n = rows * (0.48 + 0.64 * seed);
        const head = t * (7 + 16 * seed) + n * rank[2 * cols + column];
        const d = (((head - j) % n) + n) % n;
        const tail = clamp(1 - d / (n * 0.52));
        let light = d < 1 ? 0.98 : tail * (0.53 + 0.27 * rank[k]) * (0.65 + 0.35 * seed);
        // Water crowds against the upper edge and breaks up into drops.
        const skin = (Math.sqrt(d2) - radius) / cell;
        if (r2 > 1 && skin < 1.5 && y < radius * 0.35) {
          const drop = rank[(k * 31 + Math.floor(t * 9 + 11 * rank[k]) * 53) % rank.length];
          light = Math.max(light, stone.size * (0.34 + 0.58 * drop) * clamp(1.5 - skin));
        }
        streams[k] = light;
      }
    }
  }

  // Smaller chemical features than the glyph grid. A 2x3 sample footprint
  // makes the solver cells close to square despite the tall type.
  function diffuse() {
    const nx = cols * 2, ny = rows * 3;
    if (!chemistry) {
      chemistry = Array.from({ length: 4 }, () => new Float32Array(nx * ny));
      chemistry[0].fill(1);
      chemistry[2].fill(1);
      // Jitter one seed per patch so even narrow screens have many fronts.
      for (let y = 4; y < ny - 4; y += 18)
        for (let x = 4; x < nx - 4; x += 18) {
          const cx = x + Math.floor(Math.random() * 14);
          const cy = y + Math.floor(Math.random() * 14);
          if (cx >= nx - 4 || cy >= ny - 4) continue;
          const radius = 5 + 8 * Math.random();
          for (let j = -3; j <= 3; j++)
            for (let i = -3; i <= 3; i++) {
              if (i * i + j * j > radius) continue;
              const k = (cy + j) * nx + cx + i;
              chemistry[0][k] = 0.46;
              chemistry[1][k] = 0.58;
            }
        }
    }
    let [a, b, c, d] = chemistry;
    for (let k = 0; k < wake.length; k++) {
      if (wake[k] <= 0.37) continue;
      const core = wake[k] > 0.66;
      const start = Math.floor(k / cols) * 3 * nx + (k % cols) * 2;
      for (let j = start; j <= start + nx * 2; j += nx) {
        a[j] = a[j + 1] = core ? 0.43 : 1;
        b[j] = b[j + 1] = core ? 0.57 : 0;
      }
    }
    // The dissolve gives the pattern time to develop over several frames.
    for (let iter = 0; iter < 4; iter++) {
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const k = j * nx + i;
          const reaction = a[k] * b[k] * b[k];
          const lapA = a[k - 1] + a[k + 1] + a[k - nx] + a[k + nx] - 4 * a[k];
          const lapB = b[k - 1] + b[k + 1] + b[k - nx] + b[k + nx] - 4 * b[k];
          c[k] = a[k] + 0.21 * lapA - reaction + 0.036 * (1 - a[k]);
          d[k] = b[k] + 0.105 * lapB + reaction - 0.096 * b[k];
        }
      [a, c] = [c, a];
      [b, d] = [d, b];
    }
    chemistry = [a, b, c, d];
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const p = j * 3 * nx + i * 2;
        const avg = (b[p] + b[p+1] + b[p+nx] + b[p+nx+1] + b[p+2*nx] + b[p+2*nx+1]) / 6;
        const stripe = clamp((avg - 0.1) * 4.5);
        fields[5][j * cols + i] = 0.08 + 0.76 * stripe * stripe * (3 - 2 * stripe);
      }
  }
  // Slowly folding contour lines. Each stroke pushes a travelling wave
  // through the height field, bending the isolines around the contact.
  const ripples = [];
  let lastRipple = -1;
  function contours(t) {
    const out = fields[6];
    if (cursor.strength === 1 && t - lastRipple > 0.22) {
      lastRipple = t;
      ripples.push({ x: cursor.x, y: cursor.y, born: t });
    }
    while (ripples.length && t - ripples[0].born > 1.45) ripples.shift();
    for (let j = 1; j < rows - 1; j++) {
      const y = ((j - 0.5) * line) / h;
      const bend = 1.26 * Math.sin(y * 5.2 + t * 0.39);
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        const x = ((i - 0.5) * cell - w * 0.5) / h;
        const a = x * 5.6 + bend + t * 0.18;
        const b = y * 7.3 + Math.sin(x * 4.3 - t * 0.37);
        let z =
          0.89 * Math.cos(a) +
          0.56 * Math.sin(b) +
          0.23 * Math.cos(1.4 * a - b + t * 0.55) +
          0.11 * Math.sin(a * 2.4 + 1.6 * b);
        for (const wave of ripples) {
          const age = t - wave.born;
          const d = Math.sqrt((x + ((0.5 - wave.x) * w) / h) ** 2 + (y - wave.y) ** 2) - age * 0.31;
          if (Math.abs(d) < 0.12) z += (0.36 - age * 0.24) * Math.cos(39 * d) * (1 - Math.abs(d) / 0.12);
        }
        const n = z * 1.84 - t * 0.23;
        const nearest = Math.round(n);
        const lineLight = clamp(1 - Math.abs(n - nearest) * 4.9);
        out[k] = 0.145 + 0.064 * z + (nearest % 3 ? 0.52 : 0.79) * lineLight;
      }
    }
  }

  // Ballistic shells, sampled along each trajectory rather than storing
  // previous frames. Pointer strokes launch additional, smaller bursts.
  let lastBurst = -1;
  const bursts = [];
  const sparks = Array.from({ length: 64 }, (_, i) => {
    const a = i * 2.399963;
    const speed = 0.68 + 0.32 * Math.sqrt((i + 0.5) / 64);
    return { x: Math.cos(a) * speed, y: Math.sin(a) * speed, life: 1.42 + ((i * 0.618) % 1) * 0.83 };
  });
  function fireworks(t) {
    const out = fields[7];
    out.fill(0.055);
    if (cursor.strength === 1 && t - lastBurst > 0.19) {
      lastBurst = t;
      bursts.push({ x: cursor.x, y: cursor.y, born: t });
    }
    while (bursts.length && t - bursts[0].born > 2.3) bursts.shift();
    function glow(x, y, strength) {
      const ix = Math.floor(x),
        iy = Math.floor(y);
      if (ix < 1 || ix >= cols - 2 || iy < 1 || iy >= rows - 2) return;
      const k = iy * cols + ix;
      const a = x - ix,
        b = y - iy;
      out[k] += (1 - a) * (1 - b) * strength;
      out[k + 1] += a * (1 - b) * strength;
      out[k + cols] += (1 - a) * b * strength;
      out[k + cols + 1] += a * b * strength;
    }
    function burst(x, y, age, scale) {
      const cx = (x * w) / cell,
        cy = (y * h) / line;
      const span = Math.min(w * 0.42, h * 0.285) * scale;
      if (age < 0) {
        for (let n = 0; n < 14; n++) {
          const f = n / 14 - age;
          glow(cx + Math.sin(f * 7) * 1.9, cy + (f * f * h) / line, 1.5 - n / 10);
        }
        return;
      }
      for (let n = 0; n < 9; n++) {
        const elapsed = age - n * 0.064;
        if (elapsed < 0) break;
        const travel = (1 - Math.exp(-elapsed * 1.64)) * span;
        const fall = 0.107 * elapsed * elapsed * span;
        const light = n === 0 ? 2.1 : 0.96 * (1 - n / 9);
        for (let i = 0; i < sparks.length; i += scale < 1 ? 2 : 1) {
          const p = sparks[i];
          if (age >= p.life) continue;
          glow(
            cx + (p.x * travel) / cell,
            cy + (p.y * travel + fall) / line,
            light * clamp((p.life - age) * 1.18),
          );
        }
      }
    }
    for (let n = 0; n < 4; n++) {
      const clock = t + n * 0.87;
      const cycle = Math.floor(clock / 3.48);
      const phone = w < h * 0.8;
      const x =
        (phone ? 0.29 + (n % 2) * 0.42 : 0.2 + (n % 2) * 0.57) + 0.082 * Math.sin(cycle * 4 + n * 2.17);
      const y = (phone ? 0.195 : 0.31) + (phone ? 0.045 : 0.118) * Math.cos(n * 2.43 + cycle);
      burst(x, y, (clock % 3.48) - 0.8, 1);
    }
    for (const b of bursts) burst(b.x, b.y, t - b.born, 0.66);
    for (let k = 0; k < out.length; k++) out[k] = 0.99 * (1 - 1 / (1 + out[k] * 2.42));
  }
  const render = [null, earth, swim, galaxy, rain, diffuse, contours, fireworks];
  let remaining = [],
    lastScene = 0,
    touched = false;
  function choose() {
    // Shuffle each full set of non-gas scenes. Gas gets an idle turn
    // between sets, never as the immediate response to interacting.
    if (!remaining.length) {
      remaining = render.map((_, i) => i).slice(land ? 1 : 2);
      if (current && !touched) return 0;
    }
    const choices = remaining.filter((id) => id !== lastScene);
    const pick = choices[Math.floor(Math.random() * choices.length)];
    remaining.splice(remaining.indexOf(pick), 1);
    lastScene = pick;
    return pick;
  }
  let current = 0,
    next = 0,
    fade = 1,
    held = 0,
    clicked = false,
    queued = null;
  // A click moves on to another scene, gas included. The dither opens from
  // the click. One made during a switch waits for that switch to land.
  function skip(x, y) {
    if (!cols) return;
    if (fade < 1) {
      queued = { x, y };
      return;
    }
    if (!remaining.length && current) next = 0;
    else {
      touched = true;
      next = choose();
    }
    const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
    spread ||= new Float32Array(cols * rows);
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        const d = Math.hypot((i - 0.5) * cell - x, (j - 0.5) * line - y) / far;
        spread[k] = 0.68 * d + 0.32 * rank[k];
      }
    clicked = true;
    held = 0;
    fade = 0;
  }
  function update(dt, active, coding, trail) {
    if (!cols) return;
    elapsed += dt;
    interact(dt, trail);
    if (clicked) held = 0;
    else if (active || coding) {
      held = 0;
      touched = true;
      // If input lands during a dissolve into gas, ease back to the
      // scene being manipulated rather than finishing the switch.
      if (current && next === 0 && fade < 1) {
        fade = Math.max(0, fade - dt / 0.32);
        if (!fade) {
          next = current;
          fade = 1;
        }
      }
    } else if (fade >= 1) {
      held += dt;
      if (held >= 5.4) {
        next = choose();
        touched = false;
        held = 0;
        fade = 0;
      }
    }
    if (clicked || !(current && !next && (active || coding)))
      fade = Math.min(1, fade + dt / (clicked ? (queued ? 0.45 : 0.95) : 1.65));
    if (fade === 1) {
      current = next;
      clicked = false;
      if (queued) {
        const { x, y } = queued;
        queued = null;
        skip(x, y);
      }
    }
    render[current]?.(elapsed, dt);
    if (current !== next) render[next]?.(elapsed, dt);
    return !current || !next;
  }
  function value(k, gas) {
    const first = current ? fields[current][k] : gas;
    if (current === next) return first;
    const second = next ? fields[next][k] : gas;
    if (clicked) {
      // Each glyph flips on its own, close to all at once.
      const f = clamp((fade - spread[k] * 0.8) / 0.2);
      return first + (second - first) * f;
    }
    const delay = next % 2 ? dissolve[k] : 1 - dissolve[k];
    const f = clamp((fade - delay * 0.44) / 0.56);
    return first + (second - first) * f * f * (3 - 2 * f);
  }
  return { resize, update, value, skip, scene: () => next };
}
