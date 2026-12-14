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
    elapsed = 0;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  let wake,
    drops,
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
    drops = new Float32Array(c).fill(-100);
    rank = new Float32Array(c * r);
    dissolve = new Float32Array(c * r);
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
          globe[k] = 0.71 * Math.exp(z2 * 8.2);
          continue;
        }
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
          limb: Math.exp(-z2 * 10),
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
      const ocean = 0.19 + 0.25 * light + (line ? 0.065 : 0);
      const continent = 0.46 + 0.35 * light + 0.064 * Math.sin(x * 0.13 + row * 0.00087);
      const shade = ocean + (continent - ocean) * solid;
      globe[k] = shade * (1 - limb) + limb * (0.71 + 0.12 * light) + wake[k] * 0.37;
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
        fishField[k] = 0.28 * wake[k] + 0.075 + Math.max(0, 0.9 - y) * (0.095 + 0.68 * beam + 0.17 * glint);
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
          wake[k] * 0.38 +
          fall *
            (0.15 + 0.46 * Math.exp(-r * 3.5) + light * (0.39 + 0.47 * dust) + pin * (0.16 + 0.17 * light)) +
          (rank[k] > 0.993 ? 0.38 + 0.2 * Math.sin(t * 2 + k) : 0);
      }
  }
  function rain(t, dt) {
    const streams = fields[4];
    for (let i = 1; i < cols - 1; i++) {
      const seed = rank[cols + i];
      const n = rows * (0.48 + 0.64 * seed);
      // Release an extra bright trail from every column the pointer crosses.
      if (drops[i] > 0) drops[i] += dt * (12 + 22 * seed);
      const head = t * (7 + 16 * seed) + n * rank[2 * cols + i];
      for (let j = 1; j < rows - 1; j++) {
        const k = j * cols + i;
        const d = (((head - j) % n) + n) % n;
        const tail = clamp(1 - d / (n * 0.52));
        if (wake[k] > 0.8) drops[i] = j;
        const behind = drops[i] - j;
        const extra = behind >= 0 && drops[i] > 0 ? 0.98 * clamp(1 - behind / 16) : 0;
        streams[k] = Math.max(
          extra,
          wake[k] * 0.87,
          d < 1 ? 0.98 : tail * (0.53 + 0.27 * rank[k]) * (0.65 + 0.35 * seed),
        );
      }
    }
  }

  // Gray-Scott reaction diffusion, evaluated at the resolution of the
  // text grid. No framebuffer readback or per-pixel GPU work is needed.
  function diffuse() {
    const warm = !chemistry;
    if (warm) {
      chemistry = Array.from({ length: 4 }, () => new Float32Array(cols * rows));
      chemistry[0].fill(1);
      chemistry[2].fill(1);
      for (let j = 3; j < rows - 3; j++)
        for (let i = 3; i < cols - 3; i++) {
          const k = j * cols + i;
          if (rank[k] > 0.996)
            for (let a = -2; a <= 2; a++)
              for (let b = -2; b <= 2; b++) {
                chemistry[1][k + a * cols + b] = 0.48 + 0.16 * rank[k];
                chemistry[0][k + a * cols + b] = 0.5;
              }
        }
    }
    let [a, b, c, d] = chemistry;
    // Paint fresh reagent into the actual simulation, with a depleted
    // ring around it so a stroke can split even a mature pattern.
    for (let k = 0; k < wake.length; k++)
      if (wake[k] > 0.37) {
        const core = wake[k] > 0.66;
        a[k] = core ? 0.43 : 1;
        b[k] = core ? 0.57 : 0;
      }
    // The dissolve gives the pattern time to develop over several frames.
    for (let iter = 0; iter < 5; iter++) {
      for (let j = 1; j < rows - 1; j++)
        for (let i = 1; i < cols - 1; i++) {
          const k = j * cols + i;
          const reaction = a[k] * b[k] * b[k];
          const lapA = a[k - 1] + a[k + 1] + a[k - cols] + a[k + cols] - 4 * a[k];
          const lapB = b[k - 1] + b[k + 1] + b[k - cols] + b[k + cols] - 4 * b[k];
          c[k] = a[k] + 0.21 * lapA - reaction + 0.036 * (1 - a[k]);
          d[k] = b[k] + 0.105 * lapB + reaction - 0.096 * b[k];
        }
      [a, c] = [c, a];
      [b, d] = [d, b];
    }
    chemistry = [a, b, c, d];
    for (let k = 0; k < a.length; k++) {
      const stripe = clamp((b[k] - 0.12) * 4.2);
      fields[5][k] = 0.09 + 0.76 * stripe * stripe * (3 - 2 * stripe);
    }
  }
  // Offset strands share an axis. Depth changes the apparent width and
  // luminance of each strand as it rolls past the other one.
  function helix(t) {
    const out = fields[6];
    const turns = Math.max(1.35, Math.min(3.1, (w / h) * 1.58));
    for (let i = 1; i < cols - 1; i++) {
      const u = ((i - 0.5) * cell) / w;
      const a = u * turns * 2 * Math.PI + t * 0.86;
      const pull = cursor.strength * Math.exp(-((u - cursor.x) ** 2) * 54);
      const axis =
        w < h * 0.8
          ? 0.192 + 0.026 * Math.sin(u * 6.7 + t * 0.46)
          : 0.345 + 0.073 * Math.sin(u * 6.7 + t * 0.46) - 0.105 * (u - 0.5);
      const center = ((axis + pull * (cursor.y - axis) * 0.64) * h) / line;
      const depth = Math.cos(a);
      const span = (Math.min(h * 0.157, w * 0.17) / line) * (1 + pull * 0.42);
      const offset = span * Math.sin(a);
      const phase = u * turns * 14 - t * 0.4;
      const rung = Math.max(0, 1 - Math.abs(phase - Math.round(phase)) * 3.4);
      for (let j = 1; j < rows - 1; j++) {
        const k = j * cols + i;
        const y = j - 0.5 - center;
        const front = (y - offset) / (1.14 + 0.33 * depth);
        const back = (y + offset) / (1.14 - 0.33 * depth);
        const pair = clamp(Math.abs(offset) - Math.abs(y) + 0.5);
        const bond = pair * (0.082 + rung * (0.53 + 0.17 * Math.cos((3 * y) / span)));
        out[k] =
          0.038 +
          bond +
          wake[k] * 0.51 +
          (0.74 + 0.22 * depth) / (1 + front * front) +
          (0.74 - 0.22 * depth) / (1 + back * back);
      }
    }
  }

  // Slowly folding contour lines. Each stroke pushes a travelling wave
  // through the height field, bending the isolines around the contact.
  const ripples = [];
  let lastRipple = -1;
  function contours(t) {
    const out = fields[7];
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
        out[k] = 0.145 + 0.064 * z + wake[k] * 0.48 + (nearest % 3 ? 0.52 : 0.79) * lineLight;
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
    const out = fields[8];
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
    for (let k = 0; k < out.length; k++) out[k] = 0.99 * (1 - 1 / (1 + out[k] * 2.42)) + 0.4 * wake[k];
  }
  const render = [null, earth, swim, galaxy, rain, diffuse, helix, contours, fireworks];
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
    held = 0;
  function update(dt, active, coding, trail) {
    if (!cols) return;
    elapsed += dt;
    interact(dt, trail);
    if (active || coding) {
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
    if (!(current && !next && (active || coding))) fade = Math.min(1, fade + dt / 1.65);
    if (fade === 1) current = next;
    render[current]?.(elapsed, dt);
    if (current !== next) render[next]?.(elapsed, dt);
    return !current || !next;
  }
  function value(k, gas) {
    const first = current ? fields[current][k] : gas;
    if (current === next) return first;
    const second = next ? fields[next][k] : gas;
    const delay = next % 2 ? dissolve[k] : 1 - dissolve[k];
    const f = clamp((fade - delay * 0.44) / 0.56);
    return first + (second - first) * f * f * (3 - 2 * f);
  }
  return { resize, update, value };
}
