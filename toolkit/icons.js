// Icons that act out what their shelf does. Each is a few strokes and a play
// function of time; one shared loop runs only while something is playing.
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const part = (t, a, b) => clamp((t - a) / (b - a));
const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const out = (x) => 1 - (1 - x) ** 3;
// Overshoots once and settles, like something with weight.
const settle = (x) => (x >= 1 ? 1 : 1 - Math.exp(-6.2 * x) * Math.cos(9.6 * x) * (1 - x));
const mix = (a, b, k) => a + (b - a) * k;
const f = (n) => Math.round(n * 100) / 100;
const line = (points) => "M" + points.map(([x, y]) => f(x) + " " + f(y)).join("L");
const place = (el, x = 0, y = 0, turn = 0, cx = 0, cy = 0, sx = 1, sy = sx) => el.setAttribute("transform", `translate(${f(x)} ${f(y)}) rotate(${f(turn)} ${cx} ${cy}) translate(${cx} ${cy}) scale(${f(sx)} ${f(sy)}) translate(${-cx} ${-cy})`);

// A straight run with a loop in the middle. Pull the loop's radius to nothing
// and it is a straight line again.
function loopRun(y, dir, r, n = 72) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      a = 2 * Math.PI * ease(part(t, 0.18, 0.82)),
      x = 4 + 24 * t + r * Math.sin(a),
      up = r * (1 - Math.cos(a));
    pts.push(dir > 0 ? [x, y - up] : [32 - x, y + up]);
  }
  return pts;
}
function arrow(el, head, y, dir, t) {
  // Out of sight on the right, back in from the left, round the loop, taut.
  const leave = ease(part(t, 0, 0.16)),
    fly = part(t, 0.16, 0.82),
    pull = settle(part(t, 0.74, 1.12)),
    r = t < 0.16 ? 0 : 5.2 * (1 - pull),
    pts = loopRun(y, dir, r),
    n = pts.length - 1;
  let a, b;
  if (t < 0.16) (a = leave * n), (b = n);
  else (b = ease(fly) * n), (a = Math.max(0, mix(b - n * 0.6, 0, out(part(t, 0.74, 0.98)))));
  const shown = pts.slice(Math.floor(a), Math.max(Math.floor(a) + 2, Math.ceil(b) + 1));
  el.setAttribute("d", line(shown));
  const tip = shown.at(-1),
    back = shown.at(-3) || shown[0],
    angle = Math.atan2(tip[1] - back[1], tip[0] - back[0]),
    size = t < 0.16 ? 5.4 * (1 - leave) : 5.4 * Math.min(1, fly * 6);
  const wing = (s) => [tip[0] - Math.cos(angle + s) * size, tip[1] - Math.sin(angle + s) * size];
  head.setAttribute("d", line([wing(0.76), tip, wing(-0.76)]));
}
const page = (x = 7, y = 4) => `M${x} ${y}h12l6 6v18H${x}z`;
// A line being written. Only the last stretch behind the tip still shows the
// hand, as two small peaks; they stay where they were drawn and sink flat as
// the tip moves on. "tip" runs past the end so the last ones settle too.
const TOOTH = 1.25,
  SETTLE = 5.2;
const wobble = (d) => (d <= 0 ? 0.5 : d < 1.2 ? 0.5 + d / 2.4 : 1 - ease(part(d, 1.2, SETTLE)));
function ink(x0, x1, y, tip) {
  const end = Math.min(x1, tip),
    n = Math.floor((end - x0) / TOOTH),
    high = (x) => {
      const k = (x - x0) / TOOTH,
        i = Math.floor(k),
        peak = (j) => (j === 0 ? 0 : j % 2 ? -1.35 : 1.05);
      return y + mix(peak(i), peak(i + 1), k - i) * wobble(tip - x);
    },
    pts = [[x0, y]];
  for (let i = 1; i <= n; i++) pts.push([x0 + i * TOOTH, high(x0 + i * TOOTH)]);
  pts.push([end, high(end)]);
  return pts;
}
const petal = (angle, open, length = 11) => {
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28,
      along = length * Math.sin(Math.PI * t),
      across = open * 3.7 * Math.sin(2 * Math.PI * t);
    pts.push([16 + along * Math.cos(angle) - across * Math.sin(angle), 16 + along * Math.sin(angle) + across * Math.cos(angle)]);
  }
  return line(pts);
};
const ridge = (points, shift, period) => {
  const pts = [];
  for (let k = -1; k < 3; k++) for (const [x, y] of points) pts.push([x + k * period - shift, y]);
  return line(pts) + "V40H-60Z";
};
const far = [[4, 23], [9, 16.5], [12.5, 20], [16, 17.6], [21, 23.5], [25, 20.4]],
  near = [[4, 27], [10, 20.5], [15, 25.2], [19.5, 21.2], [26, 27]];
const barRest = [5, 12, 20, 9, 16, 24, 11, 6];

export const icons = {
  convert: {
    time: 1.3,
    art: '<path data-a d="M4 11H28"/><path data-b d="M24 7l4 4-4 4"/><path data-c d="M28 21H4"/><path data-d d="M8 17l-4 4 4 4"/>',
    play(e, t) {
      arrow(e.a, e.b, 11, 1, t);
      arrow(e.c, e.d, 21, -1, Math.max(0, t - 0.14));
    },
  },
  // The top sheet, words and all, turns over its spine and slides in behind
  // the stack, while the next one is written.
  pdf: {
    time: 1.9,
    art: `<g data-under><path class="solid" d="${page()}"/><path d="M19 4v6h6"/></g><path data-l1/><path data-l2/><path data-l3/><g data-leaf><path data-sheet class="solid"/><path data-words/></g>`,
    play(e, t) {
      const k = part(t, 0, 0.78),
        a = Math.PI * ease(k),
        c = Math.cos(a),
        s = Math.sin(a),
        // Once it lies face down on the left it goes back under the pile.
        home = 18 * ease(part(t, 0.74, 1.2)),
        bend = (x, y) => {
          const u = (x - 7) / 18;
          return [7 + 18 * u * c + 6 * s * u * (1 - u) * 2 + home, y - 5 * s * u * (1.6 - 0.6 * u)];
        },
        run = (x0, y0, x1, y1) => Array.from({ length: 9 }, (_, i) => bend(mix(x0, x1, i / 8), mix(y0, y1, i / 8))),
        // Seen from behind its cut corner is on the wrong side, so the other
        // one is taken off as it goes under and nothing shows past the pile.
        cut = home / 3,
        edge = line([...run(7 + cut, 4, 19, 4), ...run(19, 4, 25, 10), bend(25, 28), ...run(25, 28, 7, 28), bend(7, 4 + cut)]) + "Z";
      e.sheet.setAttribute("d", edge);
      // Its back is blank.
      e.words.setAttribute("d", c > 0 ? line(run(19, 4, 19, 10)) + line(run(19, 10, 25, 10)) + line(run(11.5, 15, 20.5, 15)) + line(run(11.5, 19, 20.5, 19)) + line(run(11.5, 23, 17.5, 23)) : "");
      const over = c > 0,
        parent = e.leaf.parentNode;
      if (over && parent.lastElementChild !== e.leaf) parent.append(e.leaf);
      if (!over && parent.firstElementChild !== e.leaf) parent.prepend(e.leaf);
      [["l1", 11.5, 20.5, 15], ["l2", 11.5, 20.5, 19], ["l3", 11.5, 17.5, 23]].forEach(([id, x0, x1, y], i) => {
        const w = part(t, 0.42 + i * 0.28, 1.02 + i * 0.28);
        e[id].setAttribute("d", w ? line(ink(x0, x1, y, x0 + (x1 - x0 + SETTLE) * w)) : "");
      });
    },
  },
  // The sun goes down behind the ridge while the land slides by, and comes up
  // again on the other side.
  image: {
    time: 2,
    clip: '<rect x="3.5" y="6" width="25" height="20" rx="3"/>',
    art: `<g data-in><circle data-sun cx="21.5" cy="12" r="2.5"/><path data-far class="solid" d="${ridge(far, 0, 26)}"/><path data-near class="solid" d="${ridge(near, 0, 28)}"/></g><rect x="3.5" y="6" width="25" height="20" rx="3"/>`,
    play(e, t) {
      const down = part(t, 0, 0.8),
        up = part(t, 0.8, 1.9);
      if (down < 1) place(e.sun, 5 * down, 19 * down * down);
      else place(e.sun, mix(-22, 0, out(up)), mix(18, 0, settle(up)));
      const go = ease(part(t, 0.1, 1.85));
      e.far.setAttribute("d", ridge(far, 26 * go, 26));
      e.near.setAttribute("d", ridge(near, 56 * go, 28));
    },
  },
  // Film runs through the gate, and play flips over into pause and back.
  video: {
    time: 1.8,
    clip: '<rect x="3.5" y="6" width="25" height="20" rx="3"/>',
    art: '<g data-in><path data-film d="M-20.4 9h80M-20.4 23h80" stroke-dasharray="2.2 3" stroke-width="1.9"/></g><rect x="3.5" y="6" width="25" height="20" rx="3"/><g data-key><path data-l class="ink"/><path data-r class="ink"/></g>',
    play(e, t) {
      const run = ease(part(t, 0, 1.7)) * 52;
      e.film.setAttribute("transform", `translate(${f(run % 5.2)} 0)`);
      const m = settle(part(t, 0.12, 0.62)) - settle(part(t, 0.95, 1.6)),
        q = (a, b) => a.map(([x, y], i) => [mix(x, b[i][0], m), mix(y, b[i][1], m)]);
      e.l.setAttribute("d", line(q([[13.2, 12], [16.4, 13.95], [16.4, 18.05], [13.2, 20]], [[12.6, 12.2], [15, 12.2], [15, 19.8], [12.6, 19.8]])) + "Z");
      e.r.setAttribute("d", line(q([[16.35, 13.9], [19.9, 16], [19.9, 16], [16.35, 18.1]], [[17, 12.2], [19.4, 12.2], [19.4, 19.8], [17, 19.8]])) + "Z");
      const spin = 180 * settle(part(t, 0.1, 0.8)) + 180 * settle(part(t, 0.95, 1.7));
      place(e.key, 0, 0, spin, 16, 16);
    },
  },
  // Cards of a flipbook: the front one is dealt to the back, three times, and
  // the ball on them drops, lands and bounces.
  motion: {
    time: 2.1,
    art: [0, 1, 2].map((i) => `<g data-c${i}><rect class="solid" x="3.5" y="13" width="18" height="14" rx="2.4"/><circle data-b${i} class="ink" cx="12.5" cy="20" r="2.2" stroke="none"/></g>`).reverse().join(""),
    play(e, t) {
      const turn = t / 0.7,
        n = Math.min(3, Math.floor(turn)),
        k = n === 3 ? 0 : ease(clamp((turn - n) * 1.15)),
        cards = [e.c0, e.c1, e.c2],
        home = (s) => [s * 3.5, -s * 4.5];
      for (let i = 0; i < 3; i++) {
        const slot = (i - n + 6) % 3;
        let [x, y] = home(slot);
        let tilt = 0;
        if (slot === 0) {
          const [x2, y2] = home(2),
            arc = Math.sin(Math.PI * k);
          (x = mix(x, x2, k) + arc * 9), (y = mix(y, y2, k) - arc * 5), (tilt = arc * 17);
        } else {
          const [x2, y2] = home(slot - 1);
          (x = mix(x, x2, k)), (y = mix(y, y2, k));
        }
        place(cards[i], x, y, tilt, 12.5, 20);
      }
      // Whichever card belongs in front is drawn last.
      const front = k > 0.5 ? (n + 1) % 3 : n % 3,
        wanted = [cards[(front + 2) % 3], cards[(front + 1) % 3], cards[front]],
        parent = cards[0].parentNode;
      if (parent.lastElementChild !== wanted[2]) wanted.forEach((c) => parent.append(c));
      // Free fall with a third of the height lost at each bounce.
      let s = t % 10,
        height = 0,
        top = 7;
      s = Math.max(0, s - 0.1);
      for (let hop = 0.16; top > 0.4; ) {
        const span = hop * 2;
        if (s < span) {
          height = top * (1 - ((s - hop) / hop) ** 2);
          break;
        }
        s -= span;
        top *= 0.58;
        hop *= 0.76;
        if (hop < 0.05) break;
      }
      const flat = height < 0.8 && t > 0.1 && t < 1.7 ? 0.8 + height * 0.25 : 1;
      for (const b of [e.b0, e.b1, e.b2]) place(b, 0, 2.6 * Math.min(1, t * 9) * (1 - part(t, 1.75, 2.05)) - height * 0.95, 0, 12.5, 22, 2 - flat, flat);
    },
  },
  // Plucked at one end; the bars pass the wave along and it dies away.
  audio: {
    time: 2.2,
    art: barRest.map((h, i) => `<path data-b${i} d="M${3.75 + i * 3.5} ${16 - h / 2}v${h}"/>`).join(""),
    start(e) {
      e.h = new Float64Array(8);
      e.v = new Float64Array(8);
      e.at = 0;
      e.hits = [[0.02, 0, 21], [0.62, 7, -17], [1.02, 3, 13]];
    },
    play(e, t) {
      for (; e.at < t; e.at += 1 / 240) {
        for (const hit of e.hits) if (e.at >= hit[0] && !hit[3]) (hit[3] = true), (e.v[hit[1]] += hit[2]);
        const { h, v } = e;
        for (let i = 0; i < 8; i++) v[i] += ((h[i - 1] ?? h[i]) + (h[i + 1] ?? h[i]) - 2 * h[i]) * 2.6 - h[i] * 0.55 - v[i] * 0.017;
        for (let i = 0; i < 8; i++) h[i] += v[i] / 240;
      }
      const calm = 1 - part(t, 1.8, 2.2);
      barRest.forEach((r, i) => {
        const h = clamp(r * (1 + e.h[i] * 2.1 * calm), 1.5, 27);
        e["b" + i].setAttribute("d", `M${3.75 + i * 3.5} ${f(16 - h / 2)}v${f(h)}`);
      });
    },
  },
  // The pen lifts off, the old lines draw in, and it writes three new ones.
  docs: {
    time: 2.5,
    art: `<path d="${page(5)}"/><path d="M17 4v6h6"/><path data-l0/><path data-l1/><path data-l2/><g data-pen><path class="solid" d="M0 0l1.3-4.4 8-8.3a2.1 2.1 0 0 1 3 3L4.3-1.3z"/><path d="M7.7-11l3 2.9"/></g>`,
    play(e, t) {
      const rows = [[9, 19, 15], [9, 19, 19], [9, 14, 23]],
        rest = [17.2, 23.6];
      let from = rest,
        pen = rest,
        at = 0;
      rows.forEach(([x0, x1, y], i) => {
        // Reach the margin, then write at one steady pace.
        const start = at + (i ? 0.17 : 0.4),
          stop = start + (x1 - x0) * 0.043,
          clear = ease(part(t, 0.02 + i * 0.05, 0.3 + i * 0.05)),
          tip = x0 + (t - start) / 0.043,
          el = e["l" + i];
        if (t < start) el.setAttribute("d", clear < 1 ? line([[mix(x0, x1, clear), y], [x1, y]]) : "");
        else {
          const pts = ink(x0, x1, y, tip);
          el.setAttribute("d", line(pts));
          if (t < stop) pen = pts.at(-1);
        }
        if (t >= at && t < start) {
          const k = ease(part(t, at, start));
          pen = [mix(from[0], x0, k), mix(from[1], y, k) - (i ? 6 : 9) * k * (1 - k)];
        }
        from = [x1, y];
        at = stop;
      });
      if (t >= at) {
        const k = ease(part(t, at, at + 0.4));
        pen = [mix(from[0], rest[0], k), mix(from[1], rest[1], k) - 7 * k * (1 - k)];
      }
      // It leans with the way it is moving.
      const lean = t < 0.4 ? -13 * Math.sin(Math.PI * ease(t / 0.4)) : t < at ? 0 : 9 * Math.sin(Math.PI * ease(part(t, at, at + 0.4)));
      place(e.pen, pen[0], pen[1], lean);
    },
  },
  // The capital somersaults over; landing beside the small one sends it up.
  text: {
    time: 1.7,
    art: '<g data-a><path d="M3.5 25L10 7l6.5 18M5.8 18.6h8.4"/></g><g data-b><circle cx="23.2" cy="20.4" r="4.6"/><path d="M27.8 15.4V25"/></g>',
    play(e, t) {
      const hop = (s, a, b, high) => { const k = part(s, a, b); return [k, high * 4 * k * (1 - k)]; };
      const crouch = Math.sin(Math.PI * part(t, 0, 0.18)) * 0.24,
        [k, up] = hop(t, 0.18, 0.78, 13),
        land = t > 0.78 ? Math.exp(-(t - 0.78) * 9) * Math.cos((t - 0.78) * 26) * 0.2 : 0;
      const squash = 1 - crouch - land;
      place(e.a, 0, -up + (1 - squash) * 9, -360 * (k * k * (3 - 2 * k)), 10, 16, 2 - squash, squash);
      const [j, high] = hop(t, 0.8, 1.32, 9),
        bump = t > 1.32 ? Math.exp(-(t - 1.32) * 10) * Math.cos((t - 1.32) * 28) * 0.2 : 0,
        s = 1 - bump;
      place(e.b, 0, -high + bump * 5, 360 * (j * j * (3 - 2 * j)), 23.4, 20.2, 2 - s, s);
    },
  },
  // The braces juggle their three dots.
  data: {
    time: 2.2,
    art: '<path data-l d="M9.5 5c-3.2 0-3.7 1.4-3.7 4v2.6c0 2.6-.9 4-2.8 4.4 1.9.4 2.8 1.8 2.8 4.4V23c0 2.6.5 4 3.7 4"/><path data-r d="M22.5 5c3.2 0 3.7 1.4 3.7 4v2.6c0 2.6.9 4 2.8 4.4-1.9.4-2.8 1.8-2.8 4.4V23c0 2.6-.5 4-3.7 4"/><circle data-d0 class="ink" r="1.3" stroke="none"/><circle data-d1 class="ink" r="1.3" stroke="none"/><circle data-d2 class="ink" r="1.3" stroke="none"/>',
    play(e, t) {
      const on = ease(part(t, 0, 0.3)) * (1 - ease(part(t, 1.75, 2.15))),
        beat = 0.5;
      let squeezeL = 0,
        squeezeR = 0;
      for (let i = 0; i < 3; i++) {
        // A three-ball cascade: hands alternate, every throw crosses over.
        const s = (t + i * ((beat * 2) / 3) * 1.0) / beat,
          n = Math.floor(s),
          k = s - n,
          right = n % 2 === 1,
          air = part(k, 0, 0.78);
        let x, y;
        const x0 = right ? 19 : 13,
          x1 = right ? 11 : 21;
        if (k < 0.78) (x = mix(x0, x1, air)), (y = 20 - 62 * air * (1 - air));
        else {
          const c = part(k, 0.78, 1),
            xs = right ? 13 : 19;
          (x = mix(x1, xs, ease(c))), (y = 20 + 5 * c * (1 - c) * 4 * 0.4);
        }
        if (k < 0.14) right ? (squeezeR = 1 - k / 0.14) : (squeezeL = 1 - k / 0.14);
        e["d" + i].setAttribute("cx", f(mix(12 + i * 4, x, on)));
        e["d" + i].setAttribute("cy", f(mix(16, y, on)));
      }
      place(e.l, squeezeL * 1.5 * on, -squeezeL * 0.8 * on);
      place(e.r, -squeezeR * 1.5 * on, -squeezeR * 0.8 * on);
    },
  },
  // The lid springs, three papers loop the loop, and all of it shuts again.
  files: {
    time: 2.2,
    art: '<g data-p0 opacity="0"><path class="solid" d="M-2.6-3.4h3.6l1.6 1.6v5.2h-5.2z"/></g><g data-p1 opacity="0"><path class="solid" d="M-2.6-3.4h3.6l1.6 1.6v5.2h-5.2z"/></g><g data-p2 opacity="0"><path class="solid" d="M-2.6-3.4h3.6l1.6 1.6v5.2h-5.2z"/></g><path class="solid" d="M5.5 13.5h21V25a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2z"/><path d="M13 18.5h6"/><rect data-lid class="solid" x="3.5" y="7.5" width="25" height="6" rx="1.5"/>',
    play(e, t) {
      const open = settle(part(t, 0, 0.5)) - ease(part(t, 1.55, 1.78)),
        knock = t > 1.78 ? Math.exp(-(t - 1.78) * 11) * Math.abs(Math.cos((t - 1.78) * 17)) * 9 : 0;
      place(e.lid, -open * 2.6, -open * 2, -Math.max(0, open) * 52 - knock, 4, 13);
      for (let i = 0; i < 3; i++) {
        const k = part(t, 0.16 + i * 0.17, 1.2 + i * 0.17),
          a = 2 * Math.PI * ease(k) * (i === 1 ? -1 : 1),
          wide = [6.5, 5, 9][i],
          high = [10.5, 13, 8.5][i];
        const x = 17 + wide * Math.sin(a),
          y = 14.5 - high * (1 - Math.cos(a)) + 6 * (1 - ease(clamp(Math.min(k, 1 - k) * 7)));
        e["p" + i].setAttribute("opacity", k > 0 && k < 1 ? 1 : 0);
        e["p" + i].setAttribute("transform", `translate(${f(x)} ${f(y)}) rotate(${f((a * 180) / Math.PI)})`);
      }
    },
  },
  // Each arm of the plus opens into a petal, the flower turns, and it closes.
  make: {
    time: 2,
    art: [0, 1, 2, 3].map((i) => `<path data-p${i} d=""/>`).join("") + '<circle data-ring cx="16" cy="16" r="0" opacity="0"/>',
    play(e, t) {
      for (let i = 0; i < 4; i++) {
        const lag = i * 0.07,
          open = settle(part(t, 0.02 + lag, 0.75 + lag)) - settle(part(t, 1.05 + lag, 1.7 + lag * 0.6)),
          turn = settle(part(t, 0.15, 1.05)) * 0.5 + ease(part(t, 1, 1.75)) * 0.5;
        e["p" + i].setAttribute("d", petal((i * Math.PI) / 2 + turn * Math.PI, open, 11 + open * 1.8));
      }
      const k = part(t, 0.45, 1.25);
      e.ring.setAttribute("r", f(3 + 13 * out(k)));
      e.ring.setAttribute("opacity", k > 0 && k < 1 ? f(0.7 * (1 - k)) : 0);
    },
  },
};
let clips = 0;
const playing = new Set();
let running = false;
function loop(now) {
  for (const it of playing) {
    it.from ??= now;
    let t = (now - it.from) / 1000;
    if (t >= it.icon.time) {
      it.icon.play(it.parts, it.icon.time);
      // A breath, then again for as long as the pointer stays.
      if (it.hold && it.host.isConnected) {
        if (t > it.icon.time + 0.45) begin(it);
      } else playing.delete(it);
      continue;
    }
    it.icon.play(it.parts, t);
  }
  running = playing.size > 0;
  if (running) requestAnimationFrame(loop);
}
function begin(it) {
  it.from = null;
  it.icon.start?.(it.parts);
  playing.add(it);
  if (!running) (running = true), requestAnimationFrame(loop);
}
// Puts an icon in "host". It plays when "trigger" is pointed at or focused.
export function icon(host, name, trigger = host) {
  const kind = icons[name] || icons.files,
    id = "ic" + ++clips;
  host.innerHTML = `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="act">${kind.clip ? `<clipPath id="${id}">${kind.clip}</clipPath>` : ""}${kind.art}</svg>`;
  const parts = {};
  for (const el of host.querySelectorAll("*")) for (const a of el.attributes) if (a.name.startsWith("data-")) parts[a.name.slice(5)] = el;
  if (kind.clip) parts.in.setAttribute("clip-path", `url(#${id})`);
  const it = { icon: kind, parts, host, hold: false };
  kind.start?.(parts);
  kind.play(parts, kind.time);
  const play = () => !still.matches && !playing.has(it) && begin(it);
  trigger.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && ((it.hold = true), play()));
  trigger.addEventListener("pointerleave", () => (it.hold = false));
  trigger.addEventListener("focus", () => trigger.matches(":focus-visible") && play());
  return play;
}
