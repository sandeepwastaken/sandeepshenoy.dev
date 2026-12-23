// A small incompressible fluid grid drives only the glyphs. No density
// texture is composited over the page. Velocities are in cells per step.
(() => {
  let canvas = document.querySelector("#typeMist");
  if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let scenes,
    activeUntil = 0,
    trail = [];
  import("/js/type-scenes.js?v=6a940167dd").then((m) => {
    scenes = m.scenes();
    if (w) scenes.resize(w, h, cols, rows, cell, line);
  });
  const hero = canvas.parentElement;
  // Keep the canvas out of layout even if style.css is stale or missing:
  // an in-flow canvas grows the hero, ResizeObserver resizes the canvas to
  // match, and the hero doubles every pass until the page locks up.
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  // Thousands of characters change every frame. Stamped one at a time onto a
  // large 2D canvas they can hold the browser's graphics process at 100%, so
  // the GPU gets the whole page of them as one draw.
  let ctx, press;
  function openPress() {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      failIfMajorPerformanceCaveat: true,
    });
    if (!gl) return null;
    if (window.Pace?.slowContext(gl)) return null;
    const program = gl.createProgram();
    for (const [type, source] of [
      [
        gl.VERTEX_SHADER,
        `#version 300 es
        layout(location=0) in vec4 stamp; // canvas x, y, sheet x, y
        layout(location=1) in float side;
        uniform vec2 page;
        out vec2 at;
        void main() {
          vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1)*side;
          at=stamp.zw+corner;
          vec2 p=(stamp.xy+corner)/page*2.-1.;
          gl_Position=vec4(p.x,-p.y,0.,1.);
        }`,
      ],
      [
        gl.FRAGMENT_SHADER,
        `#version 300 es
        precision highp float;
        uniform sampler2D sheet;
        in vec2 at;
        out vec4 ink;
        void main() { ink=texelFetch(sheet,ivec2(at),0); }`,
      ],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const page = gl.getUniformLocation(program, "page");
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [i, size, from] of [
      [0, 4, 0],
      [1, 1, 16],
    ]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 20, from);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let stamps = new Float32Array(0),
      n = 0;
    return {
      load: () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas),
      resize(count) {
        stamps = new Float32Array(count * 5);
        gl.bufferData(gl.ARRAY_BUFFER, stamps.byteLength, gl.DYNAMIC_DRAW);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(page, canvas.width, canvas.height);
      },
      stamp(sx, sy, side, x, y) {
        stamps[n++] = x;
        stamps[n++] = y;
        stamps[n++] = sx;
        stamps[n++] = sy;
        stamps[n++] = side;
      },
      print() {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, stamps, 0, n);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n / 5);
        n = 0;
      },
    };
  }
  // A canvas that has held a WebGL context can never return a 2D one.
  function stampByHand() {
    press = null;
    ctx = canvas.getContext("2d");
    if (ctx) return;
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
    ctx = canvas.getContext("2d");
  }
  press = openPress();
  if (press)
    canvas.addEventListener("webglcontextlost", () => {
      stampByHand();
      if (w) resize();
    });
  else stampByHand();
  const symbols = ".,:;·/(){}ioar+tfx0%8#@1";
  const chrome = document.querySelector("#chrome");
  const silhouette = new Image();
  let code = 0, logoMask, clearSpace, intensity, coverage;
  // Rasterize the artwork once. The fluid grid stays fixed while the plane
  // carrying the silhouette floats, rotates and tilts in perspective.
  const resolution = 192;
  silhouette.onload = () => {
    const stencil = document.createElement("canvas");
    stencil.width = stencil.height = resolution;
    const ink = stencil.getContext("2d");
    ink.drawImage(silhouette, 0, 0, resolution, resolution);
    coverage = ink.getImageData(0, 0, resolution, resolution).data;
  };
  silhouette.src = "/logo.svg?v=56308f7f33";
  function projectLogo(projectInk) {
    const box = chrome.getBoundingClientRect();
    const stage = canvas.getBoundingClientRect();
    const cx = box.left + box.width / 2 - stage.left;
    const cy = box.top + box.height / 2 - stage.top;
    const size = chrome.clientWidth;
    // The bounding box already includes the float translation. Apply only
    // the host rotation around that center, then the canvas's own tilt.
    const transform = getComputedStyle(chrome).transform;
    const pose = new DOMMatrix(transform === "none" ? undefined : transform);
    pose.m41 = pose.m42 = 0;
    const tilt = chrome.style.getPropertyValue("--tilt");
    if (tilt) pose.multiplySelf(new DOMMatrix(tilt));
    const scale = resolution / (size * 0.84);
    const inv = pose.inverse();
    // Intersect each screen ray with local z=0. Remove its unknown depth
    // algebraically, so the inner loop needs no DOMPoint allocations.
    const ax = inv.m11 - inv.m13 * inv.m31 / inv.m33;
    const bx = inv.m21 - inv.m23 * inv.m31 / inv.m33;
    const ay = inv.m12 - inv.m13 * inv.m32 / inv.m33;
    const by = inv.m22 - inv.m23 * inv.m32 / inv.m33;
    const aw = inv.m14 - inv.m13 * inv.m34 / inv.m33;
    const bw = inv.m24 - inv.m23 * inv.m34 / inv.m33;
    logoMask.fill(0);
    clearSpace.fill(1);
    for (let j = Math.max(1, Math.floor((cy - size) / line)); j < rows - 1 && j <= (cy + size) / line + 1; j++) {
      for (let i = Math.max(1, Math.floor((cx - size) / cell)); i < cols - 1 && i <= (cx + size) / cell + 1; i++) {
        const k = j * cols + i;
        const x = (i - 0.5) * cell - cx, y = (j - 0.5) * line - cy;
        const f = clamp((Math.sqrt(x * x * 1.2544 + y * y) / size - 0.36) / 0.37, 0, 1);
        clearSpace[k] = f * f * (3 - 2 * f);
        if (!projectInk || !coverage || f === 1) continue;
        let alpha = 0;
        for (let v = -1; v <= 1; v++) {
          for (let u = -1; u <= 1; u++) {
            const sx = x + u * cell / 3, sy = y + v * line / 3;
            const t = scale / (1 + aw * sx + bw * sy);
            const px = Math.floor(resolution / 2 + (ax * sx + bx * sy) * t);
            const py = Math.floor(resolution / 2 + (ay * sx + by * sy) * t);
            if (px >= 0 && py >= 0 && px < resolution && py < resolution)
              alpha += coverage[4 * (py * resolution + px) + 3];
          }
        }
        logoMask[k] = alpha / (255 * 9);
      }
    }
  }
  const levels = 24;
  let pace = window.Pace?.level || 0,
    step = pace > 1 ? 1000 / 20 : 1000 / 30;
  const density = () => Math.min(devicePixelRatio, [2, 1.25, 1][pace]);
  const atlas = document.createElement("canvas");
  const pointer = { x: 0, y: 0, dx: 0, dy: 0 };
  let w, h, cols, rows, cell, line, u, v, dye, oldU, oldV, oldD, p, q, div, curl, atlasSize, trim;
  let time = 0,
    visible = true,
    last = 0;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const field = () => new Float32Array(cols * rows);
  function glyphs(dpr) {
    // Cells only overlap to make room for the glow. Without it each blit
    // covers a fifth of the area.
    const size = Math.ceil(line * (pace ? 1.15 : 2.4) * dpr);
    if (atlasSize === size) return;
    atlasSize = size;
    // Two by two, which keeps it inside the texture limit of older GPUs.
    atlas.width = atlasSize * symbols.length * 2;
    atlas.height = atlasSize * levels * 2;
    // Dim letters glow less, and most of the field is dim. Cutting each blit
    // to the glow it has spares about half of the pixels.
    trim = Array.from({ length: levels }, (_, j) =>
      Math.max(0, Math.floor((size - (line * 1.15 + (pace ? 0 : 3 * (1 + (4 * j) / (levels - 1)))) * dpr) / 2)),
    );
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
      const opacity = 0.024 + 0.47 * a;
      for (let q = 0; q < 4; q++) {
        const dx = q % 2 ? offset : -offset,
          dy = q < 2 ? -offset * 0.47 : offset * 0.47;
        for (let i = 0; i < symbols.length; i++) {
          const x = ((q & 1) * symbols.length + i + 0.5) * atlasSize,
            y = ((q >> 1) * levels + j + 0.5) * atlasSize;
          g.globalCompositeOperation = "source-over";
          g.fillStyle = "rgb(" + silver + " " + silver + " " + silver + ")";
          g.globalAlpha = opacity * 0.82;
          g.shadowColor = "rgb(230 230 231 / 63%)";
          g.shadowBlur = pace ? 0 : dpr * (1 + 4 * a);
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
    press?.load();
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
          const amount = code * logoMask[k];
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
    const dpr = density();
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const headline = hero.querySelector(".headline").getBoundingClientRect();
    canvas.style.setProperty("--mist-title", headline.top - hero.getBoundingClientRect().top + "px");
    line = clamp(Math.round((w / 122) * [1, 1.12, 1.35][pace]), 10, 20);
    cell = Math.round(line * 0.74);
    cols = 2 + Math.ceil(w / cell);
    rows = 2 + Math.ceil(h / line);
    [u, v, dye, oldU, oldV, oldD, p, q, div, curl] = Array.from({ length: 10 }, field);
    intensity = field();
    glyphs(dpr);
    press?.resize(cols * rows);
    logoMask = field();
    clearSpace = field();
    projectLogo(code > 0);
    scenes?.resize(w, h, cols, rows, cell, line);
    // Start with developed eddies without blocking first paint on a warmup.
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const k = i + j * cols;
        u[k] = 0.53 * Math.sin(j * 0.21) + 0.38 * Math.cos(j * 0.45);
        v[k] = 0.48 * Math.cos(i * 0.19) + 0.28 * Math.sin(i * 0.42);
      }
    for (let i = 0; i < [28, 12, 5][pace]; i++) advance();
  }
  let lastMove = 0;
  function stir(e) {
    if (!w || e.target.closest("a,button")) return;
    const rect = hero.getBoundingClientRect();
    const x = (e.clientX - rect.left) / cell,
      y = (e.clientY - rect.top) / line;
    const now = performance.now(),
      continuous = now - lastMove < 135;
    const dx = continuous ? x - pointer.x : 0,
      dy = continuous ? y - pointer.y : 0;
    if (continuous && Math.hypot(dx, dy) < 0.12) return;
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
  // A click, not a press, so a finger that starts a scroll never switches.
  hero.addEventListener("click", (e) => {
    if (e.target.closest("a,button") || String(getSelection())) return;
    const rect = hero.getBoundingClientRect();
    scenes?.skip(e.clientX - rect.left, e.clientY - rect.top);
  });
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || !w || now - last < step - 1) return;
    const dt = Math.min(0.085, (now - last) / 1000);
    last = now;
    const active = now < activeUntil;
    const coding = !!coverage && chrome.classList.contains("in-field");
    if (coding || code > 0) projectLogo(true);
    code = clamp(code + dt * (coding ? 2.4 : -2.9), 0, 1);
    chrome.style.opacity = code ? 1 - code * code * (3 - 2 * code) : "";
    const gasVisible = scenes?.update(dt, active, coding, trail) ?? true;
    if (gasVisible || code > 0) advance();
    else {
      trail.length = 0;
      pointer.dx = pointer.dy = 0;
    }
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    const ratio = density();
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
        const mask = logoMask[k];
        const local = code * (1 - clearSpace[k]);
        const density = fieldValue * (clearSpace[k] + local * (0.22 + mask * 0.62));
        const imprint = mask * (0.91 + 0.065 * Math.sin(time * 3 + j * 0.33) + fieldValue * 0.14);
        const d = Math.min(1, edge * Math.max(density, code * imprint, local * gas * 0.33));
        const level = Math.floor(d * (levels - 1));
        if (!level) continue;
        const quadrant = (i > cols * 0.5 ? 1 : 0) + (j > rows * 0.35 ? 2 : 0);
        const col =
          local * mask > 0.4 && k % 3
            ? symbols.indexOf((k + Math.floor(time * 4 + j * 0.6)) % 2 ? "0" : "1")
            : (Math.floor(d * 13) + ((k * 137 + i * j) % 9)) % symbols.length;
        const cut = trim[level],
          side = atlasSize - cut * 2;
        const sx = ((quadrant & 1) * symbols.length + col) * atlasSize + cut,
          sy = ((quadrant >> 1) * levels + level) * atlasSize + cut;
        const x = Math.round(((i - 0.5) * cell - sz / 2) * ratio) + cut,
          y = Math.round(((j - 0.5) * line - sz / 2) * ratio) + cut;
        if (press) press.stamp(sx, sy, side, x, y);
        else ctx.drawImage(atlas, sx, sy, side, side, x, y, side, side);
      }
    press?.print();
  }
  window.Pace?.changed((level) => {
    pace = level;
    if (level > 1) step = 1000 / 20;
    resize();
  });
  new ResizeObserver(() => {
    // A phone's address bar changes the height by a few rows as it hides.
    // Rebuilding the field for that would restart the scene mid-scroll.
    if (w === hero.clientWidth && Math.abs(h - hero.clientHeight) < 2) return;
    resize();
  }).observe(hero);
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(hero);
  requestAnimationFrame(frame);
})();
