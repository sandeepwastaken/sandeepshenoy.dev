// Draws a tool's options from plain data and reports every change.
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter((k) => k != null));
  return el;
};
export { make };
let count = 0;
const spots = ["top left", "top", "top right", "left", "center", "right", "bottom left", "bottom", "bottom right"];
const shapes = { "": "Free", 1: "Square", "4/5": "4 : 5", "16/9": "16 : 9", "9/16": "9 : 16", "3/2": "3 : 2", "2/3": "2 : 3", own: "Same as now" };
export const ratioOf = (key, own) => (key === "own" ? own : key ? key.split("/").reduce((a, b) => a / b) : 0);
// stage: { sample(fn), redraw() } lets a control reach into the picture.
export function controls(tool, o, changed, stage = {}) {
  const list = [],
    root = make("div", { className: "options" });
  const set = (id, value) => {
    o[id] = value;
    for (const { opt, el } of list) if (opt.when) el.hidden = !opt.when(o);
    changed(id);
  };
  for (const opt of tool.options || []) {
    const id = "o" + ++count,
      el = make("div", { className: "opt opt-" + opt.kind }),
      label = opt.label && make(["seg", "place", "spots", "boxes", "colors", "draw", "span"].includes(opt.kind) ? "span" : "label", { className: "name", textContent: opt.label });
    if (label && label.htmlFor !== undefined) label.htmlFor = id;
    if (label && opt.kind !== "yes") el.append(label);
    const group = () => ((label.id = id), { role: "group", ariaLabelledByElements: [label] });
    if (opt.kind === "pick") {
      const s = make("select", { id });
      for (const [v, t] of Object.entries(opt.choices)) s.add(new Option(t, v));
      s.value = o[opt.id];
      s.onchange = () => set(opt.id, s.value);
      el.append(make("span", { className: "pick" }, s));
    } else if (opt.kind === "seg") {
      const box = make("div", { className: "seg", role: "radiogroup", ariaLabel: opt.label });
      for (const [v, t] of Object.entries(opt.choices).sort(([a], [b]) => (a === String(opt.value) ? -1 : b === String(opt.value) ? 1 : 0))) {
        const input = make("input", { type: "radio", name: id, value: v, checked: v === String(o[opt.id]) });
        input.onchange = () => set(opt.id, v);
        box.append(make("label", {}, input, make("span", { textContent: t })));
      }
      el.append(box);
    } else if (opt.kind === "num") {
      const n = make("input", { type: "number", id, min: opt.min, max: opt.max, step: opt.step || "any", value: o[opt.id], placeholder: opt.blank ? "Automatic" : "" });
      n.oninput = () => {
        if (n.value === "" && !opt.blank) return;
        if (n.value !== "" && (!Number.isFinite(+n.value) || +n.value < opt.min || +n.value > opt.max)) return el.classList.add("wrong");
        el.classList.remove("wrong");
        set(opt.id, n.value === "" ? "" : +n.value);
      };
      n.onchange = () => {
        if (n.value === "" && opt.blank) return;
        n.value = Math.min(opt.max, Math.max(opt.min, n.value === "" ? opt.value : +n.value));
        n.oninput();
      };
      el.append(n);
    } else if (opt.kind === "slide") {
      const r = make("input", { type: "range", id, min: opt.min, max: opt.max, step: opt.step, value: o[opt.id] }),
        read = make("output", { htmlFor: id });
      const show = () => {
        read.textContent = r.value.replace("-", "\u2212") + (opt.unit || "");
        r.style.setProperty("--at", ((r.value - opt.min) / (opt.max - opt.min)) * 100 + "%");
      };
      r.oninput = () => (show(), set(opt.id, +r.value));
      // Double-click puts a slider back.
      r.ondblclick = () => ((r.value = opt.value), r.oninput());
      show();
      label.append(read);
      el.append(r);
    } else if (opt.kind === "color") {
      const c = make("input", { type: "color", value: o[opt.id], ariaLabel: opt.label }),
        t = make("input", { type: "text", id, value: o[opt.id], maxLength: 7, spellcheck: false });
      const put = (v) => ((c.value = t.value = v), set(opt.id, v));
      c.oninput = () => put(c.value);
      t.oninput = () => /^#[0-9a-f]{6}$/i.test(t.value) && put(t.value.toLowerCase());
      t.onblur = () => (t.value = o[opt.id]);
      const row = make("div", { className: "swatches" }, c, t);
      if (opt.sample && stage.sample) {
        const b = make("button", { type: "button", className: "solid", textContent: "Pick from picture" });
        b.onclick = () => stage.sample(put);
        row.append(b);
      }
      el.append(row);
    } else if (opt.kind === "colors") {
      const row = make("div", { className: "chips", ...group() });
      const draw = () => {
        row.replaceChildren(
          ...o[opt.id].map((v, i) => {
            const c = make("input", { type: "color", value: v, ariaLabel: opt.label + " " + (i + 1) }),
              x = make("button", { type: "button", ariaLabel: "Remove color " + (i + 1), textContent: "×" });
            c.oninput = () => set(opt.id, o[opt.id].map((w, j) => (j === i ? c.value : w)));
            x.onclick = () => (set(opt.id, o[opt.id].filter((_, j) => j !== i)), draw());
            return make("span", {}, c, o[opt.id].length > (opt.empty ? 0 : 2) && x);
          }),
          make("button", { type: "button", className: "plus", ariaLabel: "Add a color", textContent: "+", onclick: () => (set(opt.id, [...o[opt.id], ["#ffffff", "#000000", "#d9765b", "#4a6fa5", "#e8c37a"][o[opt.id].length % 5]]), draw()) }),
        );
      };
      draw();
      el.append(row);
    } else if (opt.kind === "yes") {
      const c = make("input", { type: "checkbox", id, checked: o[opt.id] });
      c.onchange = () => set(opt.id, c.checked);
      label.textContent = opt.label;
      el.append(make("div", { className: "switch" }, label, c));
    } else if (opt.kind === "text" || opt.kind === "area") {
      const t = opt.kind === "area" ? make("textarea", { rows: opt.rows || 3 }) : make("input", { type: opt.secret ? "password" : opt.type || "text" });
      Object.assign(t, { id, value: o[opt.id] ?? "", spellcheck: false, autocomplete: opt.secret ? "new-password" : "off" });
      t.dataset.lenisPrevent = "";
      t.oninput = () => set(opt.id, t.value);
      el.append(t);
    } else if (opt.kind === "file") {
      const input = make("input", { type: "file", accept: opt.accept, hidden: true }),
        b = make("button", { type: "button", className: "solid wide", id, textContent: "Choose" }),
        x = make("button", { type: "button", className: "solid", textContent: "Remove", hidden: true });
      const show = () => ((b.textContent = o[opt.id]?.[0]?.name || "Choose"), (x.hidden = !o[opt.id]));
      b.onclick = () => input.click();
      input.onchange = () => input.files.length && (set(opt.id, [...input.files]), show());
      x.onclick = () => ((input.value = ""), set(opt.id, null), show());
      show();
      el.append(make("div", { className: "row" }, b, x, input));
    } else if (opt.kind === "place") {
      const grid = make("div", { className: "nine", role: "radiogroup", ariaLabel: opt.label });
      const all = opt.tile ? [...spots, "tile"] : spots;
      for (const v of all) {
        const input = make("input", { type: "radio", name: id, value: v, checked: v === o[opt.id], ariaLabel: v === "tile" ? "Repeat all over" : v });
        input.onchange = () => set(opt.id, v);
        grid.append(make("label", { className: v === "tile" ? "tile" : "" }, input, v === "tile" ? make("span", { textContent: "Repeat all over" }) : make("i")));
      }
      el.append(grid);
    } else if (opt.kind === "box") {
      const s = make("select", { id });
      for (const [v, t] of Object.entries(shapes)) s.add(new Option(t, v));
      s.value = "";
      s.onchange = () => stage.shape?.(s.value);
      const again = make("button", { type: "button", className: "solid", textContent: "Reset", onclick: () => ((s.value = ""), stage.shape?.("", true)) });
      el.append(make("div", { className: "row" }, make("span", { className: "pick" }, s), again));
    } else if (opt.kind === "boxes") {
      el.append(make("div", { className: "row" }, make("p", { className: "muted", textContent: "Drag over what should disappear." }), make("button", { type: "button", className: "solid", textContent: "Clear", onclick: () => (set(opt.id, []), stage.redraw?.()) })));
    } else if (opt.kind === "spots") {
      const row = make("div", { className: "row" });
      if (!opt.single) {
        const seg = make("div", { className: "seg", role: "radiogroup", ariaLabel: "A click will" });
        for (const [v, t] of [["1", "Keep"], ["", "Leave out"]]) {
          const input = make("input", { type: "radio", name: id, checked: !!v });
          input.onchange = () => (stage.keep = !!v);
          seg.append(make("label", {}, input, make("span", { textContent: t })));
        }
        row.append(seg);
      }
      stage.keep = true;
      row.append(make("button", { type: "button", className: "solid", textContent: "Clear", onclick: () => (set(opt.id, []), stage.redraw?.()) }));
      el.append(row);
    } else if (opt.kind === "draw") el.append(pad((c) => set(opt.id, c), opt.label));
    else if (opt.kind === "span") {
      if (!opt.single) continue;
      el.append(make("p", { className: "muted", textContent: "Drag the marker under the video." }));
    }
    if (opt.hint) el.append(make("p", { className: "muted", textContent: opt.hint }));
    if (opt.when) el.hidden = !opt.when(o);
    list.push({ opt, el });
    root.append(el);
  }
  return root;
}
// A signature pad. The line swells where the hand slows down, as ink does.
function pad(done, label) {
  const c = make("canvas", { className: "pad", width: 960, height: 360, tabIndex: 0, ariaLabel: label + " pad. Draw with a mouse, finger or pen." }),
    g = c.getContext("2d"),
    wipe = make("button", { type: "button", className: "solid", textContent: "Clear" });
  let last,
    wide = 5,
    box = null;
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = "#141a2e";
  const at = (e) => {
    const b = c.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * 960, y: ((e.clientY - b.top) / b.height) * 360, t: e.timeStamp };
  };
  c.onpointerdown = (e) => {
    e.preventDefault();
    c.setPointerCapture(e.pointerId);
    last = at(e);
    last.mx = last.x;
    last.my = last.y;
  };
  c.onpointermove = (e) => {
    if (!last) return;
    for (const raw of e.getCoalescedEvents?.() || [e]) {
      const p = at(raw),
        gone = Math.hypot(p.x - last.x, p.y - last.y);
      if (gone < 1.5) continue;
      const speed = gone / Math.max(1, p.t - last.t);
      wide += ((e.pointerType === "pen" && e.pressure ? 2 + e.pressure * 9 : Math.max(2.6, 8.5 - speed * 1.5)) - wide) * 0.28;
      p.mx = (p.x + last.x) / 2;
      p.my = (p.y + last.y) / 2;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(last.mx, last.my);
      g.quadraticCurveTo(last.x, last.y, p.mx, p.my);
      g.stroke();
      box ||= [960, 360, 0, 0];
      box = [Math.min(box[0], p.x), Math.min(box[1], p.y), Math.max(box[2], p.x), Math.max(box[3], p.y)];
      last = p;
    }
  };
  c.onpointerup = c.onpointercancel = () => {
    last = null;
    if (!box) return;
    const [x, y] = [Math.max(0, box[0] - 8), Math.max(0, box[1] - 8)],
      out = make("canvas", { width: Math.min(960, box[2] + 8) - x, height: Math.min(360, box[3] + 8) - y });
    out.getContext("2d").drawImage(c, -x, -y);
    done(out);
  };
  wipe.onclick = () => {
    g.clearRect(0, 0, 960, 360);
    box = null;
    done(null);
  };
  return make("div", { className: "signing" }, c, wipe);
}
