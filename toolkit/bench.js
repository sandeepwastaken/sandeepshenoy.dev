// The page desk: thumbnails that can be reordered, turned and left out. Also
// the color picker and the two writing tools. The page itself is toolkit.js.
import { read, paint, isImage, isPDF, convert, convertFiles } from "./convert.js?v=c99fec8c20";

const $ = (id) => document.getElementById(id);
const pdfs = ".pdf";
const images = ".webp,.png,.jpg,.jpeg,.gif,.bmp,.avif,.svg,.ico,.heic,.heif";
// What each tool takes in and can save. "family" marks the ones that work on
// whole files instead of pages.
const modes = {
  pdf: { accept: pdfs + "," + images, only: ["pdf", "split", "compact", "png", "jpg", "webp", "txt"] },
  split: { accept: pdfs, only: ["split", "pdf"] },
  compress: { accept: pdfs, only: ["compact"] },
  number: { accept: pdfs, only: ["pdf"] },
  mark: { accept: pdfs, only: ["pdf"] },
  render: { accept: pdfs, only: ["png", "jpg", "webp"] },
  pdftext: { accept: pdfs, only: ["txt"] },
  book: { accept: pdfs + "," + images, only: ["pdf", "compact"] },
  pdfword: { accept: pdfs, only: ["docx"], family: "document" },
  colors: { accept: images },
};
const formats = {
  pdf: "PDF",
  split: "Separate PDFs",
  compact: "Compressed PDF",
  png: "PNG",
  jpg: "JPEG",
  webp: "WebP",
  txt: "Plain text",
  docx: "Word (.docx)",
};
const ending = (file) => "." + (file.name.match(/\.([^.]+)$/)?.[1] || "").toLowerCase();
const accepts = (id, file) =>
  !modes[id]?.accept || modes[id].accept.split(",").includes(ending(file)) || (modes[id].accept.includes(pdfs) && isPDF(file));
const reading = () => import("./formats.js?v=70c1da6cc5");
const writing = {
  text: { hint: "Type, paste or drop a text file" },
  compare: { hint: "Paste the older version" },
};
const past = [];
let mode = "",
  items = [],
  history = [],
  sources = [],
  busy = false,
  timer,
  dragged,
  observer,
  version = 0;
const selected = () => items.filter((item) => item.checked);
const textMode = (id) => id in writing;
let status = () => {};
async function run(fn) {
  if (busy) return;
  busy = true;
  $("controls").disabled = true;
  try {
    await fn();
  } catch (e) {
    console.error(e);
    status(
      e.name === "PasswordException" || /encrypted/i.test(e.message)
        ? "This PDF is locked. Choose an unlocked copy."
        : e.message || "Could not process that file.",
      true,
    );
  } finally {
    busy = false;
    $("controls").disabled = false;
  }
}
function save({ name, data }) {
  const blob = new Blob([data]);
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  status("Prepared " + name + " · " + Math.max(1, Math.round(blob.size / 1024)) + " KB");
}
function open(id) {
  mode = id;
  $("picker").hidden = id !== "colors";
  $("writing").hidden = !textMode(id);
  $("documents").hidden = id === "colors" || textMode(id);
  $("summary").textContent = "";
  document.querySelectorAll("[data-for]").forEach((el) => (el.hidden = el.dataset.for !== id));
  $("peek").hidden = true;
  if (textMode(id)) {
    setUpWriting();
    count();
  }
}
function clear() {
  observer?.disconnect();
  version++;
  sources.forEach((s) => s.task?.destroy());
  items = [];
  sources = [];
  history = [];
  $("pages").replaceChildren();
  $("text").value = $("other").value = "";
  past.length = 0;
  $("peek").replaceChildren();
  $("format").replaceChildren();
  $("sample").width = 1;
  mode = "";
}
function choose(id) {
  if (busy) return;
  const input = $("files");
  input.accept = modes[id].accept;
  input.multiple = id !== "colors";
  input.value = "";
  input.onchange = () => receive([...input.files], id);
  input.click();
}
$("add").onclick = $("change").onclick = () => choose(mode);
async function receive(files, id) {
  if (!files.length) return;
  await run(async () => {
    if (textMode(id)) {
      if (files.length !== 1 || files[0].size > 2e7) throw Error("Drop one text file at a time, up to 20 MB.");
      const { readText } = await reading();
      const value = await readText(files[0]);
      if (value.includes("\0")) throw Error("That is not a text file.");
      const second = id === "compare" && mode === id && $("text").value;
      if (mode !== id) open(id);
      else keep();
      $(second ? "other" : "text").value = value;
      count();
      return;
    }
    const wrong = files.find((f) => !accepts(id, f));
    if (wrong) throw Error(wrong.name + " does not fit this tool. It takes " + modes[id].accept.replace(/,/g, ", ") + ".");
    if (id === "colors") {
      const src = await read(files[0]);
      await paint({ src, index: 0, turn: 0 }, $("sample"), 0);
      open(id);
      kept.length = 0;
      sample(0.5, 0.5);
      return;
    }
    status("Opening files…", false, true);
    const added = [];
    try {
      for (const file of files) added.push(...(modes[id].family ? await readFile(file, id) : [await read(file)]));
    } catch (e) {
      added.forEach((s) => s.task?.destroy());
      throw e;
    }
    if (mode) checkpoint();
    else open(id);
    sources.push(...added);
    for (const src of added)
      for (let index = 0; index < src.count; index++) items.push({ src, index, turn: 0, checked: true });
    status("");
    render();
  });
}

const some = (n, one) => n.toLocaleString() + " " + one + (n === 1 ? "" : "s");
// Whole-file tools read everything up front, so a bad file is refused now
// and not at the download.
async function readFile(file) {
  const f = await reading(),
    src = { file, count: 1, note: f.readable(file.size) },
    pdf = isPDF(file) && (await read(file));
  try {
    src.blocks = await f.readDocument(file, pdf?.pdf);
  } finally {
    pdf?.task?.destroy();
  }
  if (!src.blocks.length) throw Error("No text found in " + file.name + ". A scan needs Read text from a scan instead.");
  return [src];
}
let looking = 0;
async function peek() {
  const box = $("peek"),
    src = items[looking]?.src;
  box.replaceChildren();
  box.hidden = !src?.blocks;
  document.querySelectorAll("#pages .sheet").forEach((el, i) => el.classList.toggle("looking", !box.hidden && i === looking && items.length > 1));
  if (box.hidden) return;
  const f = await reading();
  // The writer escapes everything that came from the file.
  if (items[looking]?.src === src) box.innerHTML = f.toHTML(src.blocks.slice(0, 120));
}

function checkpoint() {
  history.push(items.map((p) => ({ ...p })));
  if (history.length > 20) history.shift();
}
function edit(fn) {
  checkpoint();
  fn();
  render();
}
function move(a, b) {
  if (a < 0 || b < 0 || b >= items.length || a === b) return;
  edit(() => items.splice(b, 0, items.splice(a, 1)[0]));
}
function render() {
  const zip = !!modes[mode].family;
  looking = Math.min(looking, Math.max(0, items.length - 1));
  $("undo").disabled = !history.length;
  $("hint").textContent = zip
    ? ""
    : "Drag to reorder. Click a page to leave it out.";
  $("ranger").hidden = zip;
  $("range").value = "";
  const list = $("pages");
  list.replaceChildren();
  list.classList.toggle("rows", zip);
  observer?.disconnect();
  const generation = ++version;
  // Queue visible thumbnails only. A reorder invalidates pending renders.
  let queue = Promise.resolve();
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          const canvas = entry.target;
          observer.unobserve(canvas);
          queue = queue
            .then(async () => {
              if (generation !== version) return;
              const item = items[+canvas.dataset.index];
              await paint(item, canvas, 240);
            })
            .catch(() => {
              if (canvas.isConnected) canvas.replaceWith("Preview unavailable");
            });
        }
    },
    { rootMargin: "300px" },
  );
  items.forEach((item, i) => {
    const card = document.createElement("article");
    card.className = "sheet";
    card.innerHTML =
      '<label><input type="checkbox"> ' +
      (i + 1) +
      "</label><small></small>";
    const check = card.querySelector("input");
    check.checked = item.checked;
    check.onchange = () => {
      item.checked = check.checked;
      update();
    };
    check.ariaLabel = "Include " + (zip ? "file " : "page ") + (i + 1);
    card.style.setProperty("--i", Math.min(i, 14));
    const name = card.querySelector("small");
    name.textContent = name.title =
      item.src.file.name + (item.src.pdf ? " · p. " + (item.index + 1) : "");
    if (zip) {
      const note = document.createElement("span");
      note.textContent = item.src.note;
      const b = document.createElement("button");
      b.textContent = "Remove";
      b.ariaLabel = b.textContent + " " + item.src.file.name;
      b.onclick = (e) => {
        e.stopPropagation();
        edit(() => items.splice(i, 1));
      };
      card.append(note, b);
      card.onclick = (e) => {
        if (e.target.closest("label") || looking === i) return;
        looking = i;
        peek();
      };
    } else {
      const preview = document.createElement("div");
      preview.className = "preview";
      const canvas = document.createElement("canvas");
      canvas.dataset.index = i;
      preview.append(canvas);
      card.insertBefore(preview, name);
      observer.observe(canvas);
      preview.onclick = () => check.click();
      preview.draggable = true;
      preview.ondragstart = (e) => {
        dragged = i;
        e.dataTransfer.setData("text/plain", String(i));
      };
      preview.ondragend = () => (dragged = undefined);
      card.ondragover = () => card.classList.toggle("over", dragged != null && dragged !== i);
      card.ondragleave = () => card.classList.remove("over");
      card.ondrop = (e) => {
        card.classList.remove("over");
        if (dragged != null && !busy) {
          move(dragged, i);
          dragged = undefined;
        }
      };
      const nav = document.createElement("nav");
      function button(text, label, action, disabled = false) {
        const b = document.createElement("button");
        b.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
          text +
          '"/></svg>';
        b.title = label;
        b.ariaLabel = label + " page " + (i + 1);
        b.disabled = disabled;
        b.onclick = action;
        nav.append(b);
      }
      button("M14 6l-6 6 6 6", "Move earlier", () => move(i, i - 1), i === 0);
      button("M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4", "Rotate", () => edit(() => (item.turn = (item.turn + 90) % 360)));
      button("M9 9h11v11H9z M15 5V4H4v11h1", "Duplicate", () => edit(() => items.splice(i + 1, 0, { ...item })));
      button("M10 6l6 6-6 6", "Move later", () => move(i, i + 1), i === items.length - 1);
      card.append(nav);
    }
    list.append(card);
  });
  if (zip) peek();
  update();
}
function update() {
  const list = selected(),
    n = list.length;
  const noun = modes[mode].noun || (modes[mode].family ? "file" : "page");
  $("summary").innerHTML = "<b></b> <span></span>";
  $("summary").firstChild.textContent = n;
  $("summary").lastChild.textContent =
    (n === items.length ? "" : "of " + items.length + " ") + noun + (items.length === 1 ? "" : "s");
  $("remove").disabled = $("save").disabled = !n;
  const pdf = list.some((p) => p.src.pdf),
    image = list.some((p) => !p.src.pdf);
  // Text can only come out of real PDF pages, and there is no use in saving
  // a file as what it already is.
  const same = modes[mode].family && list.length && list.every((p) => ending(p.src.file) === ending(list[0].src.file)) ? ending(list[0].src.file).slice(1) : "";
  const choices = modes[mode].only.filter((f) => (f !== same || modes[mode].only.length === 1) && !(f === "txt" && !modes[mode].family && image));
  const select = $("format");
  const current = select.value;
  select.replaceChildren(...choices.map((id) => new Option(formats[id], id)));
  select.value = choices.includes(current) ? current : choices[0];
  $("saveAs").hidden = choices.length < 2;
  options();
}
function options() {
  const f = $("format").value;
  $("group").hidden = f !== "split";
  $("resize").hidden = !["jpg", "webp", "png"].includes(f) || !selected().some((p) => !p.src.pdf);
  $("qualityLabel").hidden = !["jpg", "webp", "compact"].includes(f);
  const n = selected().length;
  $("exportHint").textContent =
    {
      number: "Counts the pages in the order shown.",
      mark: "Runs corner to corner, light enough to read through.",
      pdfword: "Keeps headings, lists and paragraphs. Pictures and page layout stay behind.",
    }[mode] ??
    {
      split: "Choose how many selected pages go in each PDF. Multiple PDFs download as a ZIP.",
      pdf: "One document, in the order shown. Interactive forms and signatures may not carry over.",
      compact: "Renders pages as JPEGs. Text becomes pixels and file size may vary.",
      txt: "Extracts selectable text. Scans require OCR.",
    }[f] ?? "Multiple images download as a ZIP. Animated inputs use the first frame.";
}
$("format").onchange = options;
const gauge = () => {
  $("percent").textContent = $("quality").value + "%";
  $("quality").style.setProperty("--at", $("quality").value + "%");
};
$("quality").oninput = gauge;
gauge();
function mark(fn) {
  items.forEach((p, i) => (p.checked = fn(i + 1)));
  render();
}
$("all").onclick = () => mark(() => true);
$("none").onclick = () => mark(() => false);
$("apply").onclick = () => {
  const ranges = $("range")
    .value.split(",")
    .map((token) =>
      token
        .trim()
        .split(/\s*-\s*/)
        .map(Number),
    );
  for (const r of ranges)
    if (
      r.length > 2 ||
      r.some((n) => !Number.isInteger(n) || n < 1 || n > items.length) ||
      r[1] < r[0]
    ) {
      status("Use page numbers from 1 to " + items.length + ", such as 1-3, 5.", true);
      return;
    }
  mark((i) => ranges.some(([a, b = a]) => i >= a && i <= b));
};
$("remove").onclick = () => edit(() => (items = items.filter((p) => !p.checked)));
$("undo").onclick = () => {
  items = history.pop();
  render();
};
$("save").onclick = () =>
  run(async () => {
    const format = $("format").value,
      list = selected();
    if (!list.length) throw Error("Select at least one item.");
    if (format === "split" && (!+$("chunk").value || !$("chunk").reportValidity()))
      throw Error("Enter a positive whole number of pages.");
    if (!$("resize").hidden && !$("width").reportValidity()) return;
    const progress = (m) => status(m, false, true);
    progress("Preparing download…");
    if (mode === "mark" && !$("words").value.trim()) throw Error("Type the words to set across the pages.");
    if (modes[mode].family) {
      save(await convertFiles(list, format, {}, progress));
    } else {
      save(
        await convert(
          list,
          {
            format,
            quality: $("quality").value / 100,
            width: $("resize").hidden ? 0 : +$("width").value,
            chunk: +$("chunk").value,
            stamp: (mode === "number" || mode === "mark") && {
              kind: mode,
              text: $("words").value.trim(),
              style: $("style").value,
              place: $("place").value.toLowerCase(),
            },
          },
          progress,
        ),
      );
    }
  });
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    status("Copied");
  } catch {
    status("Clipboard unavailable. Select the value and copy manually.", true);
  }
}
$("sample").getContext("2d", { willReadFrequently: true });
const point = { x: 0, y: 0 },
  kept = [];
function colorAt(x, y) {
  const c = $("sample");
  point.x = Math.min(c.width - 1, Math.max(0, Math.floor(x)));
  point.y = Math.min(c.height - 1, Math.max(0, Math.floor(y)));
  return [...c.getContext("2d").getImageData(point.x, point.y, 1, 1).data].slice(0, 3);
}
const toHex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
function toHsl([r, g, b]) {
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo,
    l = (hi + lo) / 510;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = d ? d / 255 / (1 - Math.abs(2 * l - 1)) : 0;
  return "hsl(" + Math.round(h * 60) + ", " + Math.round(s * 100) + "%, " + Math.round(l * 100) + "%)";
}
function display(rgb) {
  $("hex").textContent = toHex(rgb);
  $("rgb").textContent = "rgb(" + rgb.join(", ") + ")";
  $("hsl").textContent = toHsl(rgb);
  document.querySelector(".swatch").style.background = toHex(rgb);
}
// Fractions of the image. The first call for a new image only shows it.
function sample(x, y, keep = false) {
  const c = $("sample");
  const rgb = colorAt(x * c.width, y * c.height);
  display(rgb);
  if (keep && !kept.some((k) => k.join() === rgb.join())) kept.unshift(rgb);
  kept.length = Math.min(kept.length, 10);
  $("kept").replaceChildren(
    ...kept.map((k) => {
      const b = document.createElement("button");
      b.style.background = toHex(k);
      b.title = b.ariaLabel = toHex(k);
      b.onclick = () => display(k);
      return b;
    }),
  );
}
// Eleven pixels across, so a single one can be hit on purpose.
function magnify(e) {
  const c = $("sample"),
    lens = $("loupe"),
    box = c.getBoundingClientRect(),
    desk = c.parentElement.getBoundingClientRect();
  const x = ((e.clientX - box.left) / box.width) * c.width,
    y = ((e.clientY - box.top) / box.height) * c.height;
  colorAt(x, y);
  const g = lens.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.fillStyle = "#0a0a0b";
  g.fillRect(0, 0, 132, 132);
  g.drawImage(c, point.x - 5, point.y - 5, 11, 11, 0, 0, 132, 132);
  g.strokeStyle = "#000";
  g.strokeRect(59.5, 59.5, 13, 13);
  g.strokeStyle = "#fff";
  g.strokeRect(60.5, 60.5, 11, 11);
  lens.style.transform = `translate(${e.clientX - desk.left - 66}px,${e.clientY - desk.top - 66}px)`;
  lens.classList.add("on");
}
$("sample").onpointermove = magnify;
$("sample").onpointerleave = () => $("loupe").classList.remove("on");
$("sample").onclick = (e) => {
  const box = e.target.getBoundingClientRect();
  sample((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height, true);
};
$("sample").onkeydown = (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const c = e.target,
    by = e.shiftKey ? 10 : 1;
  if (!step && e.key !== "Enter") return;
  e.preventDefault();
  const [dx, dy] = step || [0, 0];
  sample((point.x + 0.5 + dx * by) / c.width, (point.y + 0.5 + dy * by) / c.height, !step);
};
for (const id of ["hex", "rgb", "hsl"]) $(id).onclick = () => copy($(id).textContent);
function count() {
  const value = $("text").value,
    words = value.match(/\S+/gu)?.length || 0;
  const minutes = Math.ceil(words / 220);
  const size = new Blob([value]).size;
  if (mode === "compare") return compare();
  const facts =
    mode !== "text"
      ? [
          [value ? value.split("\n").length : 0, "lines"],
          [Array.from(value).length, "characters"],
          [size < 1024 ? size : (size / 1024).toFixed(1), size < 1024 ? "bytes" : "KB"],
        ]
      : [
          [words, "words"],
          [Array.from(value).length, "characters"],
          [value.match(/[^.!?\s][^.!?]*(?:[.!?]+|$)/gu)?.length || 0, "sentences"],
          [value.split(/\n\s*\n/).filter((t) => t.trim()).length, "paragraphs"],
          [minutes, minutes === 1 ? "minute to read" : "minutes to read"],
        ];
  tally(facts);
}
function tally(facts) {
  $("count").replaceChildren(
    ...facts.map(([n, label]) => {
      const div = document.createElement("div"),
        dd = document.createElement("dd"),
        dt = document.createElement("dt");
      dd.textContent = n.toLocaleString();
      dt.textContent = label;
      div.append(dd, dt);
      return div;
    }),
  );
}
$("text").oninput = $("other").oninput = count;

function setUpWriting() {
  const { hint, actions = {}, mono } = writing[mode];
  $("text").placeholder = hint;
  $("writing").classList.toggle("mono", !!mono);
  $("other").hidden = $("diff").hidden = mode !== "compare";
  $("copy").hidden = $("saveText").hidden = mode === "compare";
  $("revert").hidden = !Object.keys(actions).length;
  $("actions").replaceChildren(
    ...Object.entries(actions).map(([label, fn]) => {
      const b = document.createElement("button");
      b.className = "solid";
      b.textContent = label;
      b.onclick = () => {
        try {
          const next = fn($("text").value);
          if (next !== $("text").value) keep();
          $("text").value = next;
          count();
        } catch (e) {
          status(e.message, true);
        }
      };
      return b;
    }),
  );
}
function keep() {
  past.push($("text").value);
  if (past.length > 50) past.shift();
  $("revert").disabled = false;
}
$("revert").onclick = () => {
  $("text").value = past.pop() ?? $("text").value;
  $("revert").disabled = !past.length;
  count();
};
// Longest common run of lines, after setting aside what matches at both ends.
function compare() {
  const a = $("text").value.split("\n"),
    b = $("other").value.split("\n");
  let top = 0,
    tail = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  while (tail < a.length - top && tail < b.length - top && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  const x = a.slice(top, a.length - tail),
    y = b.slice(top, b.length - tail),
    w = y.length + 1;
  const out = a.slice(0, top).map((t) => ["", t]);
  if (x.length * y.length < 6e6) {
    const best = new Uint32Array((x.length + 1) * w);
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        best[i * w + j] = x[i] === y[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
    let i = 0,
      j = 0;
    while (i < x.length || j < y.length)
      if (i < x.length && j < y.length && x[i] === y[j]) (out.push(["", x[i]]), i++, j++);
      else if (i < x.length && (j === y.length || best[(i + 1) * w + j] >= best[i * w + j + 1])) out.push(["-", x[i++]]);
      else out.push(["+", y[j++]]);
  } else out.push(...x.map((t) => ["-", t]), ...y.map((t) => ["+", t]));
  if (tail) out.push(...a.slice(-tail).map((t) => ["", t]));
  const has = $("text").value || $("other").value;
  const total = (k) => (has ? out.filter(([m]) => m === k).length : 0);
  tally([
    [total("+"), "added"],
    [total("-"), "removed"],
    [total(""), "unchanged"],
  ]);
  // Long unchanged stretches fold down to the lines around each change.
  const near = new Uint8Array(out.length);
  out.forEach(([m], i) => {
    if (m) for (let k = Math.max(0, i - 3); k <= Math.min(out.length - 1, i + 3); k++) near[k] = 1;
  });
  const rows = [];
  let hidden = 0;
  const gap = () => {
    if (hidden) rows.push(["gap", some(hidden, "unchanged line")]);
    hidden = 0;
  };
  out.forEach(([m, t], i) => {
    if (!near[i]) return hidden++;
    gap();
    rows.push([m, t]);
  });
  gap();
  $("diff").hidden = !has;
  $("diff").replaceChildren(
    ...rows.slice(0, 4000).map(([m, t]) => {
      const p = document.createElement("p");
      p.className = { "+": "added", "-": "removed", gap: "gap" }[m] || "";
      p.textContent = t || "\u00a0";
      return p;
    }),
  );
}
$("copy").onclick = () => copy($("text").value);
$("saveText").onclick = () =>
  save({ name: "notes.txt", data: $("text").value });

export const bench = {
  get busy() { return busy; },
  get mode() { return mode; },
  // The page passes its own message line in, so there is only one.
  start(say) { status = say; },
  open(id, files) {
    clear();
    if (textMode(id)) open(id);
    if (files.length) return receive(files, id);
  },
  add: (files) => receive(files, mode),
  close: clear,
};
