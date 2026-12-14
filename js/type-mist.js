// A small incompressible fluid grid drives only the glyphs. No density
// texture is composited over the page. Velocities are in cells per step.
(() => {
  const canvas = document.querySelector("#typeMist");
  if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let scenes,
    activeUntil = 0,
    trail = [];
  import("/js/type-scenes.js?v=df33ad4008").then((m) => {
    scenes = m.scenes();
    if (w) scenes.resize(w, h, cols, rows, cell, line);
  });
  const hero = canvas.parentElement;
  // Keep the canvas out of layout even if style.css is stale or missing:
  // an in-flow canvas grows the hero, ResizeObserver resizes the canvas to
  // match, and the hero doubles every pass until the page locks up.
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  const ctx = canvas.getContext("2d");
  const symbols = ".,:;·/(){}ioar+tfx0%8#@1";
  const chrome = document.querySelector("#chrome");
  const silhouette = new Image();
  silhouette.src = "/logo.svg?v=56308f7f33";
  const stencil = document.createElement("canvas");
  const ink = stencil.getContext("2d", { willReadFrequently: true });
  let code = 0,
    logoMask,
    clearSpace,
    intensity;
  function projectLogo() {
    if (!w) return;
    const box = chrome.getBoundingClientRect();
    const cx = w / 2,
      cy = box.top + box.height / 2 - hero.getBoundingClientRect().top;
    const size = chrome.clientWidth;
    stencil.width = cols;
    stencil.height = rows;
    if (silhouette.naturalWidth) {
      ink.drawImage(
        silhouette,
        1 + (cx - size * 0.42) / cell,
        1 + (cy - size * 0.42) / line,
        (size * 0.84) / cell,
        (size * 0.84) / line,
      );
    }
    logoMask = ink.getImageData(0, 0, cols, rows).data;
    clearSpace = field();
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const x = ((i - 0.5) * cell - cx) / size,
          y = ((j - 0.5) * line - cy) / size;
        const f = clamp((Math.hypot(x * 1.12, y) - 0.36) / 0.37, 0, 1);
        clearSpace[j * cols + i] = f * f * (3 - 2 * f);
      }
  }
  silhouette.onload = projectLogo;
  const levels = 24,
    step = 1000 / 30;
  const atlas = document.createElement("canvas");
  const pointer = { x: 0, y: 0, dx: 0, dy: 0 };
  let w, h, cols, rows, cell, line, u, v, dye, oldU, oldV, oldD, p, q, div, curl, atlasSize;
  let time = 0,
    visible = true,
    last = 0;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const field = () => new Float32Array(cols * rows);
  function glyphs(dpr) {
    const size = Math.ceil(line * 2.4 * dpr);
    if (atlasSize === size) return;
    atlasSize = size;
    atlas.width = atlasSize * symbols.length;
    atlas.height = atlasSize * levels * 4;
    const g = atlas.getContext("2d");
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "500 " + Math.round((line - 1) * dpr) + 'px "SFMono-Regular",Consolas,monospace';
    for (let j = 1; j < levels; j++) {
      const a = j / (levels - 1),
        light = a * a;
      const silver = Math.round(98 + 148 * light);
      // Bake the lens split in four radial directions so each cell still
      // needs one blit. Red bends inward, blue outward, like the chrome.
      const offset = dpr * (0.45 + 0.6 * a);
      const opacity = 0.024 + 0.39 * a;
      for (let q = 0; q < 4; q++) {
        const dx = q % 2 ? offset : -offset,
          dy = q < 2 ? -offset * 0.47 : offset * 0.47;
        for (let i = 0; i < symbols.length; i++) {
          const x = (i + 0.5) * atlasSize,
            y = (q * levels + j + 0.5) * atlasSize;
          g.globalCompositeOperation = "source-over";
          g.fillStyle = "rgb(" + silver + " " + silver + " " + silver + ")";
          g.globalAlpha = opacity * 0.82;
          g.shadowColor = "rgb(230 230 231 / 63%)";
          g.shadowBlur = dpr * (1 + 4 * a);
          g.fillText(symbols[i], x, y);
          g.shadowBlur = 0;
          g.shadowColor = "transparent";
          g.globalCompositeOperation = "lighter";
          g.globalAlpha = opacity * 0.29;
          g.fillStyle = "rgb(255 135 40)";
          g.fillText(symbols[i], x - dx, y - dy);
          g.fillStyle = "rgb(40 160 255)";
          g.fillText(symbols[i], x + dx, y + dy);
        }
      }
    }
  }
  function sample(f, x, y) {
    x = clamp(x, 0.51, cols - 1.51);
    y = clamp(y, 0.51, rows - 1.51);
    const a = x | 0,
      b = y | 0,
      k = a + b * cols;
    x -= a;
    y -= b;
    return (1 - y) * ((1 - x) * f[k] + x * f[k + 1]) + y * ((1 - x) * f[k + cols] + x * f[k + cols + 1]);
  }
  function splat(x, y, r, dx, dy, amount, spin) {
    for (let j = Math.max(1, Math.floor(y - r)); j <= Math.min(rows - 2, y + r); j++)
      for (let i = Math.max(1, Math.floor(x - r)); i <= Math.min(cols - 2, x + r); i++) {
        const a = (i - x) / r,
          b = (j - y) / r,
          f = Math.max(0, 1 - a * a - b * b) ** 2,
          k = j * cols + i;
        u[k] += f * (dx - b * spin);
        v[k] += f * (dy + a * spin);
        dye[k] = Math.min(1.45, dye[k] + amount * f);
      }
  }
  function advance() {
    time += 0.033;
    const t = time,
      scale = Math.min(rows, cols);
    for (let j = 0; j < 7; j++) {
      const phase = t * 0.31 + j * 2.41;
      const x = cols * (0.5 + 0.36 * Math.sin(phase + 0.33 * Math.sin(t * 0.5 + j)));
      const y = rows * (0.39 + 0.19 * Math.cos(phase * 1.31 + 0.8 * j));
      splat(
        x,
        y,
        scale * (0.056 + 0.018 * Math.cos(t + j)),
        0.075 * Math.cos(phase),
        -0.025,
        0.095,
        0.25 * Math.sin(phase * 2),
      );
    }
    // Broad circulating currents pull thin streamers off each source.
    for (let j = 0; j < 6; j++) {
      const phi = t * 0.19 + j * 2.3;
      splat(
        cols * (0.5 + 0.35 * Math.cos(phi)),
        rows * (0.38 + 0.19 * Math.sin(phi * 1.7)),
        scale * 0.195,
        0,
        0,
        0,
        (j % 2 ? 0.12 : -0.12) * Math.cos(0.39 * t + j),
      );
    }
    for (const hit of trail) {
      splat(hit.x, hit.y, Math.max(3.5, scale * 0.08), hit.dx * 0.68, hit.dy * 0.68, 0.56, 0.76);
    }
    trail.length = 0;
    if (Math.abs(pointer.dx) + Math.abs(pointer.dy) > 0.02) {
      splat(pointer.x, pointer.y, scale * 0.102, pointer.dx * 0.36, pointer.dy * 0.36, 0.18, 0.45);
      pointer.dx *= 0.67;
      pointer.dy *= 0.67;
    }
    [u, oldU] = [oldU, u];
    [v, oldV] = [oldV, v];
    [dye, oldD] = [oldD, dye];
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i,
          x = i - oldU[k],
          y = j - oldV[k];
        u[k] = sample(oldU, x, y) * 0.987;
        v[k] = sample(oldV, x, y) * 0.987 - 0.004 * oldD[k];
        dye[k] = sample(oldD, x, y) * 0.984;
      }
    // Code is a source in the fluid. The projection continually sheds
    // dye from its rim, leaving curls that persist after the handoff.
    if (code > 0.01) {
      for (let j = 1; j < rows - 1; j++)
        for (let i = 1; i < cols - 1; i++) {
          const k = i + j * cols;
          const amount = (code * logoMask[k * 4 + 3]) / 255;
          if (!amount) continue;
          dye[k] += amount * (1.08 - dye[k]) * 0.27;
          u[k] += amount * 0.066 * Math.sin(j * 0.29 + time * 1.8);
          v[k] -= amount * 0.023;
        }
    }
    // Recover small rolling eddies lost to bilinear advection.
    for (let j = 1; j < rows - 1; j++)
      for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++)
        curl[k] = 0.5 * (v[k + 1] - v[k - 1] - u[k + cols] + u[k - cols]);
    for (let j = 1; j < rows - 1; j++)
      for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++) {
        const gx = Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]);
        const gy = Math.abs(curl[k + cols]) - Math.abs(curl[k - cols]);
        const f = (0.21 * curl[k]) / (Math.sqrt(gx * gx + gy * gy) + 0.0001);
        u[k] += gy * f;
        v[k] -= gx * f;
      }
    // Project the velocity onto a divergence-free field.
    for (let j = 1; j < rows - 1; j++)
      for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++)
        div[k] = 0.5 * (u[k + 1] - u[k - 1] + v[k + cols] - v[k - cols]);
    for (let iter = 0; iter < 8; iter++) {
      for (let j = 1; j < rows - 1; j++)
        for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++)
          q[k] = 0.25 * (p[k - 1] + p[k + 1] + p[k - cols] + p[k + cols] - div[k]);
      [p, q] = [q, p];
    }
    for (let j = 1; j < rows - 1; j++)
      for (let k = j * cols + 1; k < (j + 1) * cols - 1; k++) {
        u[k] = clamp(u[k] - 0.5 * (p[k + 1] - p[k - 1]), -2, 2);
        v[k] = clamp(v[k] - 0.5 * (p[k + cols] - p[k - cols]), -2, 2);
      }
  }
  function resize() {
    w = hero.clientWidth;
    // Belt and braces: never simulate more than ~2 screens of grid.
    h = Math.min(hero.clientHeight, Math.max(innerHeight, 600) * 2);
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const end =
      hero.querySelector(".scroll-pill").getBoundingClientRect().top - hero.getBoundingClientRect().top;
    canvas.style.setProperty("--mist-end", end + "px");
    const headline = hero.querySelector(".headline").getBoundingClientRect();
    canvas.style.setProperty("--mist-title", headline.top - hero.getBoundingClientRect().top + "px");
    line = clamp(Math.round(w / 122), 10, 16);
    cell = Math.round(line * 0.74);
    cols = 2 + Math.ceil(w / cell);
    rows = 2 + Math.ceil(h / line);
    [u, v, dye, oldU, oldV, oldD, p, q, div, curl] = Array.from({ length: 10 }, field);
    intensity = field();
    glyphs(dpr);
    projectLogo();
    scenes?.resize(w, h, cols, rows, cell, line);
    // Start with developed eddies without blocking first paint on a warmup.
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const k = i + j * cols;
        u[k] = 0.53 * Math.sin(j * 0.21) + 0.38 * Math.cos(j * 0.45);
        v[k] = 0.48 * Math.cos(i * 0.19) + 0.28 * Math.sin(i * 0.42);
      }
    for (let i = 0; i < 28; i++) advance();
  }
  let lastMove = 0,
    pressed = false;
  function stir(e) {
    if (!w || e.target.closest("a,button")) return;
    if (e.type === "pointerdown") pressed = true;
    const rect = hero.getBoundingClientRect();
    const x = (e.clientX - rect.left) / cell,
      y = (e.clientY - rect.top) / line;
    const now = performance.now(),
      continuous = now - lastMove < 135;
    const dx = continuous ? x - pointer.x : 0,
      dy = continuous ? y - pointer.y : 0;
    if (e.type === "pointermove" && continuous && Math.hypot(dx, dy) < 0.12) return;
    lastMove = now;
    activeUntil = now + 1400;
    pointer.x = x;
    pointer.y = y;
    pointer.dx = clamp(dx, -3.3, 3.3);
    pointer.dy = clamp(dy, -3.3, 3.3);
    const samples = Math.min(20, Math.ceil(Math.hypot(dx, dy) / 2.4) || 1);
    for (let i = 0; i < samples; i++)
      trail.push({ ...pointer, x: x - (dx * i) / samples, y: y - (dy * i) / samples });
    if (trail.length > 40) trail = trail.slice(-40);
  }
  hero.addEventListener("pointermove", stir);
  hero.addEventListener("pointerdown", stir);
  for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, () => (pressed = false));
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || !w || now - last < step - 1) return;
    const dt = Math.min(0.085, (now - last) / 1000);
    last = now;
    const active = pressed || now < activeUntil;
    const coding = chrome.classList.contains("in-field");
    if (coding && code === 0) projectLogo();
    code = clamp(code + dt * (coding ? 2.4 : -2.9), 0, 1);
    chrome.style.opacity = code ? 1 - code * code * (3 - 2 * code) : "";
    const gasVisible = scenes?.update(dt, active, coding, trail) ?? true;
    if (gasVisible || code > 0) advance();
    else {
      trail.length = 0;
      pointer.dx = pointer.dy = 0;
    }
    ctx.clearRect(0, 0, w, h);
    const ratio = Math.min(devicePixelRatio, 2);
    const sz = atlasSize / ratio;
    const response = 1 - Math.exp(-dt * (active ? 28 : 17));
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        const edge = Math.min(1, Math.min(i - 1, cols - 2 - i) / (cols * 0.11));
        const gas = Math.min(1, 0.86 * dye[k] + 0.12 * Math.abs(curl[k]));
        const signal = scenes ? scenes.value(k, gas) : gas;
        intensity[k] += (signal - intensity[k]) * response;
        const fieldValue = intensity[k];
        const mask = logoMask[k * 4 + 3] / 255;
        const local = code * (1 - clearSpace[k]);
        const density = fieldValue * (clearSpace[k] + local * (0.48 + mask * 0.36));
        const imprint = mask * (0.77 + 0.11 * Math.sin(time * 3 + j * 0.33) + fieldValue * 0.24);
        const d = Math.min(1, edge * Math.max(density, local * (imprint + gas * 0.12), local * gas * 0.56));
        const level = Math.floor(d * (levels - 1));
        if (!level) continue;
        const quadrant = (i > cols * 0.5 ? 1 : 0) + (j > rows * 0.35 ? 2 : 0);
        const col =
          local * mask > 0.4 && k % 3
            ? symbols.indexOf((k + Math.floor(time * 4 + j * 0.6)) % 2 ? "0" : "1")
            : (Math.floor(d * 13) + ((k * 137 + i * j) % 9)) % symbols.length;
        ctx.drawImage(
          atlas,
          col * atlasSize,
          (quadrant * levels + level) * atlasSize,
          atlasSize,
          atlasSize,
          Math.round(((i - 0.5) * cell - sz / 2) * ratio) / ratio,
          Math.round(((j - 0.5) * line - sz / 2) * ratio) / ratio,
          sz,
          sz,
        );
      }
  }
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(hero);
  requestAnimationFrame(frame);
})();
