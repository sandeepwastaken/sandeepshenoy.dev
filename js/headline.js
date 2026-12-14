// Three short studies of the chrome mark. The stage keeps animating underneath
// each dissolve, so it never jumps back to a stale frame after a transition.
(() => {
  const stage = document.querySelector("#chromeCanvas");
  const hero = document.querySelector(".hero");
  const words = [...hero.querySelectorAll("[data-fx]")];
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.createElement("canvas");
  layer.className = "hero-field";
  layer.ariaHidden = "true";
  hero.prepend(layer);
  const g = layer.getContext("2d");
  const rand = Math.random;
  const smooth = (t) => ((t = Math.min(1, Math.max(0, t))), t * t * (3 - 2 * t));
  let W,
    H,
    visible = true,
    study,
    started,
    active,
    previous = 0,
    px = 0.5,
    py = 0.5;
  function resize() {
    W = hero.clientWidth;
    H = hero.clientHeight;
    const d = Math.min(devicePixelRatio, 1.5);
    layer.width = W * d;
    layer.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    finish();
  }
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(hero);
  hero.onpointermove = (e) => {
    px = e.clientX / W;
    py = (e.clientY - hero.getBoundingClientRect().top) / H;
  };

  // Slowly phase-shifted lines give the field depth even between studies.
  function field(t, alpha) {
    g.lineWidth = 0.8;
    for (let i = 0; i < 58; i++) {
      const k = i / 57;
      g.strokeStyle = i % 4 ? "#8faac8" : "#ccbbec";
      g.globalAlpha = alpha * (0.034 + 0.088 * Math.sin(k * Math.PI) ** 3);
      g.beginPath();
      for (let x = -10; x < W + 10; x += 8) {
        const u = x / W,
          phase = u * 6 + t * 0.23;
        const wave =
          0.13 * Math.sin(phase + 1.9 * k) + 0.066 * Math.sin(phase * 1.8 - 2.4 * k - t * 0.48);
        const dy = 0.07 * Math.cos((u - px) * 5) * (py - 0.5);
        g.lineTo(x, H * (0.16 + k * 0.38 + wave + dy));
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // Sample the actual mark once per interaction, in CSS pixel coordinates.
  function sample(n) {
    const c = document.createElement("canvas");
    c.width = c.height = n;
    const ctx = c.getContext("2d");
    ctx.drawImage(stage, 0, 0, n, n);
    const rgba = ctx.getImageData(0, 0, n, n).data;
    const r = stage.getBoundingClientRect(),
      parent = hero.getBoundingClientRect();
    const size = r.width / n,
      cells = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = 4 * (j * n + i);
        if (rgba[k + 3] < 92) continue;
        const value = 0.24 * rgba[k] + 0.6 * rgba[k + 1] + 0.16 * rgba[k + 2];
        cells.push({
          x: r.left - parent.left + (i + 0.5) * size,
          y: r.top - parent.top + (j + 0.5) * size,
          col: i,
          row: j,
          tone: value,
          r: rand(),
          phase: rand() * Math.PI * 2,
        });
      }
    return { cells, size };
  }

  // A perspective projection of eight vertices. The exposed faces change
  // when the cube turns, with brightness from their rotated normals.
  const vertices = Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
  const faces = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
  ];
  function cube(x, y, z, half, rx, ry, tone) {
    const cx = Math.cos(rx),
      sx = Math.sin(rx),
      cy = Math.cos(ry),
      sy = Math.sin(ry);
    const v = vertices.map(([a, b, c]) => {
      const d = c * cy - a * sy,
        zz = b * sx + d * cx,
        f = (half * 760) / (760 - z - half * zz);
      return [x + (a * cy + c * sy) * f, y + (b * cx - d * sx) * f];
    });
    const normal = [-sy * cx, sx, cy * cx];
    for (let j = 0; j < 3; j++) {
      const face = faces[[2, 4, 0][j] + (normal[j] > 0 ? 1 : 0)];
      const lum = Math.min(
        255,
        15 + tone * (0.24 + 0.86 * Math.abs(normal[j])) + (j === 1 ? 89 : j === 2 ? 31 : 0),
      );
      g.fillStyle = `rgb(${lum * 0.89},${lum * 0.95},${lum * 1.04})`;
      g.beginPath();
      for (const k of face) g.lineTo(...v[k]);
      g.closePath();
      g.fill();
      g.strokeStyle = "#dbebff55";
      g.lineWidth = 0.45;
      g.stroke();
    }
  }
  function blocks() {
    const { cells, size } = sample(23);
    return (t, a) => {
      const spread = Math.sin(Math.PI * smooth(t / 1.32)) ** 2;
      for (const p of cells) {
        const wave = smooth((t - 0.011 * (p.col + p.row)) / 0.93);
        p.turn = wave * 2 * Math.PI + 0.45 * a;
        p.z = (p.r - 0.42) * 270 * spread + (p.col - 11) * 2 * a;
      }
      cells.sort((a, b) => a.z - b.z);
      g.globalAlpha = a;
      for (const p of cells) {
        const radius = spread * (0.25 + p.r) * size * 2.7;
        const x = p.x + Math.cos(p.phase + t * 0.8) * radius + (p.col - 11) * size * spread * 0.37;
        const y = p.y + Math.sin(p.phase + t * 0.8) * radius + (p.row - 11) * size * spread * 0.34;
        cube(x, y, p.z, size * 0.38, -0.42 * a + spread * p.phase, p.turn, p.tone * 0.87 + 48);
      }
    };
  }
  function rain() {
    const { cells, size } = sample(39);
    const letters = "01<>/{}#+*=アカサナミリ";
    const glyph = (i, j, t) =>
      letters[(i * 23 + j * 13 + Math.floor(t * 8 + i * 0.4 + j * 0.23)) % letters.length];
    return (t, a) => {
      g.textAlign = "center";
      g.font = "12px monospace";
      for (let i = 0; i < W / 16; i++) {
        const y = (t * (103 + 57 * Math.sin(i * 245)) + i * 127) % (H + 290);
        for (let j = 0; j < 19; j++) {
          g.fillStyle = j ? "#89d6c8" : "#dff";
          g.globalAlpha = a * (1 - j / 19) * 0.23;
          g.fillText(glyph(i, j, t), i * 16, y - j * 15);
        }
      }
      g.font = "bold " + Math.ceil(size * 1.14) + "px monospace";
      for (const p of cells) {
        const d = (p.row + 500 - Math.floor(t * 25 + p.col * 9)) % 17;
        g.globalAlpha = a * (0.42 + (0.58 * p.tone) / 255);
        g.fillStyle = d === 0 ? "white" : d < 5 ? "#a6ffee" : "#6dc4bc";
        g.fillText(glyph(p.col, p.row, t), p.x, p.y + size * 0.38);
      }
    };
  }

  function ink() {
    const { cells, size } = sample(128);
    // A second mask gives the swirling samples a readable destination.
    const mask = document.createElement("canvas");
    mask.width = 180;
    mask.height = 130;
    const type = mask.getContext("2d");
    type.font = 'italic 120px "Instrument Serif", Georgia, serif';
    type.textAlign = "center";
    type.fillText("Art.", 90, 106, 170);
    const alpha = type.getImageData(0, 0, 180, 130).data;
    const targets = [];
    const center = stage.getBoundingClientRect(),
      box = hero.getBoundingClientRect();
    const scale = Math.min(center.width * 1.18, W * 0.82) / 180;
    for (let j = 0; j < 130; j++)
      for (let i = 0; i < 180; i++)
        if (alpha[(j * 180 + i) * 4 + 3] > 100)
          targets.push([
            W * 0.5 + (i - 90) * scale,
            center.top - box.top + center.height * 0.5 + (j - 65) * scale,
          ]);
    cells.sort((a, b) => a.x - b.x);
    cells.forEach((p, i) => (p.target = targets[Math.floor((i * targets.length) / cells.length)]));
    // Advect small ink samples around a chain of counter-rotating vortices.
    // Reverse the integration time on the return to reform the silhouette.
    for (const p of cells) {
      p.path = [p.x, p.y];
      let x = p.x,
        y = p.y;
      for (let j = 1; j <= 30; j++) {
        const u = (x / size) * 0.094,
          v = (y / size) * 0.103;
        x += size * (0.88 * Math.sin(v + j * 0.058) + 0.53 * Math.cos(u + v) + 0.1 * p.r);
        y += size * (0.72 * Math.cos(u - j * 0.054) - 0.53 * Math.cos(u + v) - 0.45);
        p.path.push(x, y);
      }
    }
    return (t, a) => {
      const life = smooth(Math.min(t, 2.75 - t) / 1.23);
      const k = 29.96 * Math.sin(life * Math.PI);
      const letter = smooth((life - 0.46) / 0.54);
      const i = Math.floor(k) * 2,
        f = k % 1;
      g.globalCompositeOperation = "lighter";
      for (const p of cells) {
        const v = p.path;
        g.fillStyle = p.r < 0.4 ? "#829fff" : p.r < 0.72 ? "#dab2fb" : "#a3e0f4";
        g.globalAlpha = a * (0.08 + (0.43 * p.tone) / 255 + 0.18 * letter);
        const x = v[i] * (1 - f) + v[i + 2] * f,
          y = v[i + 1] * (1 - f) + v[i + 3] * f;
        const width = size * (1.42 - letter * 0.51);
        g.fillRect(x + (p.target[0] - x) * letter, y + (p.target[1] - y) * letter, width, width);
      }
      g.globalCompositeOperation = "source-over";
    };
  }
  function finish() {
    if (active) active.classList.remove("playing");
    stage.style.opacity = "";
    stage.parentElement.classList.remove("face-forward");
    active = study = null;
  }
  for (const word of words) {
    const play = () => {
      if (!stage.width || !W) return;
      finish();
      study = { draw: ink, binary: rain, blocks }[word.dataset.fx]();
      active = word;
      started = performance.now();
      word.classList.add("playing");
      stage.parentElement.classList.add("face-forward");
    };
    word.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") play();
    });
    word.addEventListener("click", play);
    word.addEventListener("focus", () => {
      if (word.matches(":focus-visible")) play();
    });
  }
  function animate(now) {
    requestAnimationFrame(animate);
    if (!visible || !W || now - previous < (study ? 15 : 40)) return;
    previous = now;
    g.clearRect(0, 0, W, H);
    const t = (now - started) / 1000;
    if (study && t >= 2.75) finish();
    const a = study ? smooth(t / 0.4) * smooth((2.75 - t) / 0.46) : 0;
    field(now / 1000, 1 - a * 0.68);
    if (study) {
      stage.style.opacity = 1 - 0.94 * a;
      study(t, a);
      g.globalAlpha = 1;
    }
  }
  requestAnimationFrame(animate);
})();
