import { read, paint, isImage, isPDF, archive, convert } from "./convert.js?v=06e6054385";

const $ = (id) => document.getElementById(id);
const tools = window.SITE.tools;
const icons = [
  "M10 2.5h8a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2ZM4 7v12.5a2 2 0 0 0 2 2h10M11.5 8h5m-5 4h3",
  "M8 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M8 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M8 8l13 11 M8 16L21 5",
  "M6 4h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V7q0-3 3-3Z M3 16l5-5 5 5 3-3 5 5 M17 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0",
  "M3 8h17l-4-4M21 16H4l4 4",
  "M4 3h10l6 6v12H4z M14 3v6h6 M8 15h8 M12 11v8",
  "M15 4a3 3 0 0 1 5 5l-3 3-5-5z M11 6l7 7 M12 8l-9 9v4h4l9-9",
  "M3 6h18 M3 12h13 M3 18h7 M16 18l2 2 4-5",
  "M9 3H7v6l-3 3 3 3v6h2 M15 3h2v6l3 3-3 3v6h-2",
  "M3 4h18v5H3z M5 9v12h14V9 M10 13h4",
];
const formats = {
  pdf: "Single PDF",
  split: "Separate PDFs",
  compact: "Compressed PDF",
  png: "PNG",
  jpg: "JPEG",
  webp: "WebP",
  gif: "GIF",
  txt: "Plain text",
  zip: "ZIP archive",
};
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
const textMode = (id) => id === "text" || id === "json";
function status(message, error = false, persist = false) {
  clearTimeout(timer);
  $("status").hidden = !message;
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
  if (!persist) timer = setTimeout(() => ($("status").hidden = true), error ? 6500 : 3200);
}
async function run(fn) {
  if (busy) return;
  busy = true;
  $("controls").disabled = true;
  try {
    await fn();
  } catch (e) {
    console.error(e);
    status(
      /encrypt|password/i.test(e.message)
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
  $("library").hidden = !!id;
  $("workspace").hidden = !id;
  $("picker").hidden = id !== "colors";
  $("writing").hidden = !textMode(id);
  $("documents").hidden = id === "colors" || textMode(id);
  $("title").textContent = tools.find((t) => t.id === id)?.title || "";
  $("summary").textContent = "";
  $("pretty").hidden = $("min").hidden = id !== "json";
  if (window.Site?.lenis) {
    window.Site.lenis.resize();
    window.Site.lenis.scrollTo(0, { duration: 0.55 });
  } else window.scrollTo(0, 0);
  if (textMode(id)) {
    $("text").focus({ preventScroll: true });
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
  $("text").value = "";
  $("format").replaceChildren();
  $("sample").width = 1;
  status("");
  open("");
}
$("back").onclick = () => {
  if (!busy) clear();
};
function choose(id) {
  if (busy) return;
  const input = $("files");
  const images = ".webp,.png,.jpg,.jpeg,.gif,.bmp,.avif";
  input.accept =
    id === "zip"
      ? ""
      : id === "colors" || id === "image"
        ? images
        : !id
          ? ".pdf,.txt,.json,.md,.csv," + images
          : id === "render" || id === "split"
            ? ".pdf"
            : ".pdf," + images;
  input.multiple = id !== "colors";
  input.value = "";
  input.onchange = () => receive([...input.files], id);
  input.click();
}
tools.forEach(({ title, desc, id }, i) => {
  const b = document.createElement("button");
  b.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    icons[i] +
    '"/></svg><strong>' +
    title +
    "</strong><small>" +
    desc +
    "</small>";
  b.onclick = () => (textMode(id) ? open(id) : choose(id));
  $("tools").append(b);
});
$("drop").onclick = () => choose("");
$("add").onclick = $("change").onclick = () => choose(mode);
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (e.dataTransfer.types.includes("Files")) document.body.classList.add("dragging");
});
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("dragging");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("dragging");
  if (e.dataTransfer.files.length) receive([...e.dataTransfer.files], mode);
});
async function receive(files, id) {
  if (!files.length) return;
  await run(async () => {
    if (!id)
      id = files.every(isImage)
        ? "image"
        : files.some(isPDF)
          ? "pdf"
          : files.length === 1 && /\.json$/i.test(files[0].name)
            ? "json"
            : files.length === 1 && /\.(txt|md|csv)$/i.test(files[0].name)
              ? "text"
              : "zip";
    if (textMode(id)) {
      if (files.length !== 1 || !/\.(txt|md|csv|json)$/i.test(files[0].name))
        throw Error("Drop one text file at a time.");
      $("text").value = await files[0].text();
      open(id);
      return;
    }
    if (id === "colors") {
      if (!isImage(files[0])) throw Error("Choose an image to sample.");
      const src = await read(files[0]);
      await paint({ src, index: 0, turn: 0 }, $("sample"), 0);
      open(id);
      sample(0.5, 0.5);
      return;
    }
    status("Opening files…", false, true);
    const added = [];
    try {
      for (const file of files) {
        if (["split", "render"].includes(id) && !isPDF(file)) throw Error("Choose a PDF for this tool.");
        added.push(id === "zip" ? { file, count: 1 } : await read(file));
      }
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
  const zip = mode === "zip";
  $("undo").disabled = !history.length;
  $("hint").textContent = zip
    ? "Select files to include in the archive."
    : "Drag to reorder or use the arrows. Only checked pages are exported, in the order shown.";
  $("range").hidden = $("apply").hidden = zip;
  $("range").value = "";
  const list = $("pages");
  list.replaceChildren();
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
      (zip ? "File " : "Page ") +
      (i + 1) +
      "</label><small></small>";
    const check = card.querySelector("input");
    check.checked = item.checked;
    check.onchange = () => {
      item.checked = check.checked;
      update();
    };
    const name = card.querySelector("small");
    name.textContent = name.title =
      item.src.file.name + (item.src.pdf ? " · p. " + (item.index + 1) : "");
    if (!zip) {
      const preview = document.createElement("div");
      preview.className = "preview";
      const canvas = document.createElement("canvas");
      canvas.dataset.index = i;
      preview.append(canvas);
      card.insertBefore(preview, name);
      observer.observe(canvas);
      preview.draggable = true;
      preview.ondragstart = (e) => {
        dragged = i;
        e.dataTransfer.setData("text/plain", String(i));
      };
      preview.ondragend = () => (dragged = undefined);
      card.ondrop = (e) => {
        if (dragged != null && !busy) {
          move(dragged, i);
          dragged = undefined;
        }
      };
      const nav = document.createElement("nav");
      function button(text, label, action, disabled = false) {
        const b = document.createElement("button");
        b.textContent = text;
        b.title = label;
        b.ariaLabel = label + " page " + (i + 1);
        b.disabled = disabled;
        b.onclick = action;
        nav.append(b);
      }
      button("←", "Move earlier", () => move(i, i - 1), i === 0);
      button("↻", "Rotate", () => edit(() => (item.turn = (item.turn + 90) % 360)));
      button("⧉", "Duplicate", () => edit(() => items.splice(i + 1, 0, { ...item })));
      button("→", "Move later", () => move(i, i + 1), i === items.length - 1);
      card.append(nav);
    }
    list.append(card);
  });
  update();
}
function update() {
  const list = selected(),
    n = list.length;
  $("summary").textContent = n + " of " + items.length + " selected";
  $("remove").disabled = $("save").disabled = !n;
  const pdf = list.some((p) => p.src.pdf),
    image = list.some((p) => !p.src.pdf);
  const choices =
    mode === "zip"
      ? ["zip"]
      : [
          "pdf",
          "split",
          "compact",
          "png",
          "jpg",
          "webp",
          ...(!pdf ? ["gif"] : []),
          ...(!image ? ["txt"] : []),
        ];
  const select = $("format");
  const current = select.value;
  select.replaceChildren(...choices.map((id) => new Option(formats[id], id)));
  const preferred = { split: "split", render: "png", image: "webp" }[mode] || choices[0];
  select.value = choices.includes(current) ? current : preferred;
  options();
}
function options() {
  const f = $("format").value;
  $("group").hidden = f !== "split";
  $("resize").hidden = !["jpg", "webp", "png", "gif"].includes(f) || !selected().some((p) => !p.src.pdf);
  $("qualityLabel").hidden = !["jpg", "webp", "compact"].includes(f);
  $("exportHint").textContent =
    {
      split: "Choose how many selected pages go in each PDF. Multiple PDFs download as a ZIP.",
      pdf: "One document, in the order shown. Interactive forms and signatures may not carry over.",
      compact: "Renders pages as JPEGs. Text becomes pixels and file size may vary.",
      txt: "Extracts selectable text. Scans require OCR.",
      zip: "Packs selected files without recompressing their contents.",
      gif: "Animated WebP and GIF inputs keep their frames in browsers with ImageDecoder. Multiple files download as a ZIP.",
    }[f] || "Multiple images download as a ZIP. Animated inputs use the first frame.";
}
$("format").onchange = options;
$("quality").oninput = () => ($("percent").textContent = $("quality").value + "%");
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
    if (format === "zip") {
      save({
        name: "files.zip",
        data: await archive(list.map(({ src }) => ({ name: src.file.name, data: src.file }))),
      });
    } else {
      save(
        await convert(
          list,
          {
            format,
            quality: $("quality").value / 100,
            width: $("resize").hidden ? 0 : +$("width").value,
            chunk: +$("chunk").value,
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
function sample(x, y) {
  const c = $("sample");
  const rgb = [
    ...c
      .getContext("2d")
      .getImageData(
        Math.min(c.width - 1, Math.floor(c.width * x)),
        Math.min(c.height - 1, Math.floor(c.height * y)),
        1,
        1,
      ).data,
  ].slice(0, 3);
  $("rgb").textContent = "rgb(" + rgb.join(", ") + ")";
  $("hex").textContent =
    "#" +
    rgb
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  document.querySelector(".swatch").style.background = $("hex").textContent;
}
$("sample").onclick = (e) => sample(e.offsetX / e.target.clientWidth, e.offsetY / e.target.clientHeight);
for (const id of ["hex", "rgb"]) $(id).onclick = () => copy($(id).textContent);
function count() {
  const value = $("text").value,
    words = value.match(/\S+/gu)?.length || 0;
  $("count").textContent =
    words +
    " words · " +
    Array.from(value).length +
    " characters · " +
    Math.ceil(words / 220) +
    " min read";
}
$("text").oninput = count;
$("copy").onclick = () => copy($("text").value);
$("saveText").onclick = () =>
  save({ name: mode === "json" ? "data.json" : "notes.txt", data: $("text").value });
for (const id of ["pretty", "min"])
  $(id).onclick = () => {
    try {
      $("text").value = JSON.stringify(JSON.parse($("text").value), null, id === "pretty" ? 2 : 0);
      count();
      status("Valid JSON");
    } catch (e) {
      status(e.message, true);
    }
  };
