import { read, paint, isImage, isPDF, archive, convert, convertFiles } from "./convert.js?v=c99fec8c20";

const $ = (id) => document.getElementById(id);
const shelves = window.SITE.tools;
const tools = shelves.flatMap((shelf) => shelf.tools);
const icons = [
  "M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z M13 3v6h6 M9 13.5h6m-6 3.5h4",
  "M4 8.5h15M15 4.5l4 4-4 4M20 15.5H5M9 11.5l-4 4 4 4",
  "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M3.5 17l5-5.5 4.5 5 3-3 4.5 4.5 M16.8 8.8a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0",
  "M4 6h16M4 11h16M4 16h9M17 14.5v6M14 17.5h6",
  "M4 4h16v5H4z M5.5 9v11h13V9 M10 13h4",
];
const pdfs = ".pdf";
const images = ".webp,.png,.jpg,.jpeg,.gif,.bmp,.avif,.svg,.ico,.heic,.heif";
const documents = ".docx,.pdf,.md,.markdown,.html,.htm,.txt";
const tables = ".xlsx,.xlsm,.csv,.tsv,.json";
const sounds = ".mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.wav,.aif,.aiff,.mp4,.m4v,.mov,.webm,.weba";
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
  image: { accept: images, only: ["webp", "png", "jpg", "gif", "bmp", "ico"], noun: "image" },
  shrink: { accept: images, only: ["jpg", "webp", "png"], noun: "image" },
  anim: { accept: images, only: ["anim"], noun: "picture" },
  icon: { accept: images, only: ["ico"], noun: "image" },
  pdfword: { accept: pdfs, only: ["docx"], family: "document" },
  doc: { accept: documents, only: ["pdf", "docx", "html", "md", "txt"], family: "document" },
  sheet: { accept: tables, only: ["xlsx", "csv", "json", "tsv", "html", "md", "pdf"], family: "table" },
  sound: { accept: sounds, only: ["wav"], family: "sound" },
  subs: { accept: ".srt,.vtt", only: ["vtt", "srt", "txt"], family: "captions" },
  zip: { accept: "", only: ["zip"], family: "file" },
  unzip: { accept: ".zip", only: ["files"], family: "archive" },
  colors: { accept: images },
};
const formats = {
  pdf: "PDF",
  split: "Separate PDFs",
  compact: "Compressed PDF",
  png: "PNG",
  jpg: "JPEG",
  webp: "WebP",
  gif: "GIF",
  bmp: "BMP",
  ico: "ICO",
  anim: "Animated GIF",
  txt: "Plain text",
  docx: "Word (.docx)",
  html: "Web page (.html)",
  md: "Markdown",
  xlsx: "Excel (.xlsx)",
  csv: "CSV",
  tsv: "TSV",
  json: "JSON",
  wav: "WAV",
  vtt: "WebVTT",
  srt: "SRT",
  zip: "ZIP archive",
  files: "Files",
};
const ending = (file) => "." + (file.name.match(/\.([^.]+)$/)?.[1] || "").toLowerCase();
const accepts = (id, file) =>
  !modes[id]?.accept || modes[id].accept.split(",").includes(ending(file)) || (modes[id].accept.includes(pdfs) && isPDF(file));
const reading = () => import("./formats.js?v=70c1da6cc5");
const title = (t) => t.toLowerCase().replace(/(^|[\s([{"“‘/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
// Numbers come back out as they were typed, however long.
const exact = (t) => JSON.parse(t, (k, v, at) => (typeof v === "number" && at?.source && JSON.rawJSON ? JSON.rawJSON(at.source) : v));
const writing = {
  text: { hint: "Type, paste or drop a text file" },
  json: {
    hint: "Paste JSON or drop a file",
    mono: true,
    actions: { Format: (t) => JSON.stringify(exact(t), null, 2), Minify: (t) => JSON.stringify(exact(t)) },
  },
  clean: {
    hint: "Type, paste or drop a text file",
    actions: {
      UPPERCASE: (t) => t.toUpperCase(),
      lowercase: (t) => t.toLowerCase(),
      "Title Case": title,
      "Sentence case": (t) => t.toLowerCase().replace(/(^|[.!?]\s+|\n)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\bi\b/g, "I"),
      "Trim spaces": (t) => lines((l) => l.map((s) => s.replace(/[ \t\u00a0]+/g, " ").trim()))(t),
      "Drop empty lines": (t) => lines((l) => l.filter((s) => s.trim()))(t),
      "Sort lines": (t) => lines((l) => l.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))(t),
      "Drop duplicates": (t) => lines((l) => [...new Set(l)])(t),
    },
  },
  compare: { hint: "Paste the older version" },
  encode: {
    hint: "Paste text to encode or decode",
    mono: true,
    actions: {
      "To Base64": (t) => encoded(t),
      "From Base64": (t) => decoded(t),
      "URL encode": (t) => encodeURIComponent(t),
      "URL decode": (t) => unescaped(t),
    },
  },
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
  $("library").hidden = !!id;
  $("workspace").hidden = !id;
  $("picker").hidden = id !== "colors";
  $("writing").hidden = !textMode(id);
  $("documents").hidden = id === "colors" || textMode(id);
  const tool = tools.find((t) => t.id === id);
  $("title").textContent = tool?.title || "";
  $("blurb").textContent = tool?.desc || "";
  document.title = (tool ? tool.title + " - " : "") + "Toolkit - Sandeep Shenoy";
  $("summary").textContent = "";
  document.querySelectorAll("[data-for]").forEach((el) => (el.hidden = el.dataset.for !== id));
  $("peek").hidden = true;
  if (window.Site?.lenis) {
    window.Site.lenis.resize();
    window.Site.lenis.scrollTo(0, { duration: 0.55 });
  } else window.scrollTo(0, 0);
  if (textMode(id)) {
    setUpWriting();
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
  $("text").value = $("other").value = "";
  past.length = 0;
  $("peek").replaceChildren();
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
  // With no tool chosen yet anything goes, and the files decide.
  input.accept = id ? modes[id].accept : "";
  input.multiple = id !== "colors";
  input.value = "";
  input.onchange = () => receive([...input.files], id);
  input.click();
}
// One category is open at a time, so the whole index stays in view.
const folds = shelves.map((shelf, i) => {
  const section = document.createElement("section");
  section.innerHTML =
    '<h2><button aria-controls="shelf' + i + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    (icons[i] || icons[0]) +
    '"/></svg><strong></strong><small></small><i aria-hidden="true"></i></button></h2><div class="fold" id="shelf' + i + '"><ul></ul></div>';
  const head = section.querySelector("button"),
    fold = section.querySelector(".fold");
  section.querySelector("strong").textContent = shelf.title;
  section.querySelector("small").textContent = shelf.desc;
  const links = shelf.tools.map(({ title, desc, id }) => {
    const li = document.createElement("li"),
      b = document.createElement("button");
    b.innerHTML =
      '<strong></strong><small></small><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    b.querySelector("strong").textContent = title;
    b.querySelector("small").textContent = desc;
    b.dataset.tool = id;
    b.onclick = () => (textMode(id) ? open(id) : choose(id));
    li.append(b);
    section.querySelector("ul").append(li);
    const about = [shelf.title, title, desc, modes[id]?.accept, ...(modes[id]?.only || []).map((f) => f + " " + formats[f])];
    return { li, about: about.join(" ").toLowerCase() };
  });
  $("tools").append(section);
  const show = (on) => {
    section.classList.toggle("open", on);
    head.ariaExpanded = String(on);
    fold.inert = !on;
  };
  head.onclick = () => {
    const on = !section.classList.contains("open");
    folds.forEach((f) => f.show(f.show === show && on));
    remember(on ? i : -1);
  };
  return { section, links, show };
});
function remember(i) {
  try {
    sessionStorage.setItem("shelf", i);
  } catch {}
}
function settle() {
  let i = "0";
  try {
    i = sessionStorage.getItem("shelf") ?? "0";
  } catch {}
  folds.forEach((f, n) => f.show(n === +i));
}
settle();
$("find").oninput = () => {
  const words = $("find").value.toLowerCase().split(/\s+/).filter(Boolean);
  let any = false;
  for (const f of folds) {
    let hits = 0;
    for (const { li, about } of f.links) {
      li.hidden = !words.every((w) => about.includes(w));
      hits += !li.hidden;
    }
    f.section.hidden = !hits;
    any ||= !!hits;
    if (words.length) f.show(!!hits);
  }
  $("nothing").hidden = any;
  if (!words.length) settle();
};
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
    if (!id) id = suited(files);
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

// The tool a pile of dropped files most likely wants.
function suited(files) {
  const every = (list) => files.every((f) => list.split(",").includes(ending(f)));
  if (files.every(isPDF)) return "pdf";
  if (files.every(isImage)) return "image";
  if (files.length === 1 && every(".json")) return "json";
  if (files.length === 1 && every(".txt")) return "text";
  if (every(".zip")) return "unzip";
  if (every(".srt,.vtt")) return "subs";
  if (every(tables)) return "sheet";
  if (every(documents)) return "doc";
  if (every(sounds)) return "sound";
  if (files.every((f) => isPDF(f) || isImage(f))) return "pdf";
  return "zip";
}
const some = (n, one) => n.toLocaleString() + " " + one + (n === 1 ? "" : "s");
// Whole-file tools read everything up front, so a bad file is refused now
// and not at the download.
async function readFile(file, id) {
  const f = await reading();
  const { family } = modes[id];
  const src = { file, count: 1, note: f.readable(file.size) };
  if (family === "archive")
    return (await f.unpack(file)).map((inner) => ({ file: inner, archive: file, count: 1, note: f.readable(inner.size) }));
  if (family === "document") {
    const pdf = isPDF(file) && (await read(file));
    try {
      src.blocks = await f.readDocument(file, pdf?.pdf);
    } finally {
      pdf?.task?.destroy();
    }
    if (!src.blocks.length) throw Error("No text found in " + file.name + ".");
  } else if (family === "table") {
    src.sheets = await f.readTables(file);
    const rows = src.sheets.reduce((n, s) => n + s.rows.length, 0);
    src.note = (src.sheets.length > 1 ? some(src.sheets.length, "sheet") + ", " : "") + some(rows, "row");
  } else if (family === "captions") {
    src.cues = await f.readSubtitles(file);
    src.note = some(src.cues.length, "caption");
  }
  return [src];
}
let looking = 0,
  playing = "";
async function peek() {
  const box = $("peek"),
    src = items[looking]?.src;
  if (playing) URL.revokeObjectURL(playing);
  playing = "";
  box.replaceChildren();
  box.hidden = !src || !(src.blocks || src.sheets || src.cues || mode === "sound");
  document.querySelectorAll("#pages .sheet").forEach((el, i) => el.classList.toggle("looking", !box.hidden && i === looking && items.length > 1));
  if (box.hidden) return;
  box.className = src.sheets ? "grid" : "";
  if (mode === "sound") {
    const player = document.createElement("audio");
    player.controls = true;
    player.src = playing = URL.createObjectURL(src.file);
    box.append(player);
    return;
  }
  const f = await reading();
  if (items[looking]?.src !== src) return;
  // Both writers escape everything that came from the file.
  if (src.blocks) box.innerHTML = f.toHTML(src.blocks.slice(0, 120));
  else if (src.sheets) box.innerHTML = f.tablePreview(src.sheets[0].rows.slice(0, 40).map((r) => r.slice(0, 16)));
  else
    for (const cue of src.cues.slice(0, 60)) {
      const line = document.createElement("p"),
        time = document.createElement("small");
      time.textContent = Math.floor(cue.from / 60) + ":" + String(Math.floor(cue.from % 60)).padStart(2, "0");
      line.append(time, " " + cue.text.replace(/<[^>]+>/g, ""));
      box.append(line);
    }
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
      const out = mode === "unzip";
      b.textContent = out ? "Save" : "Remove";
      b.ariaLabel = b.textContent + " " + item.src.file.name;
      b.onclick = (e) => {
        e.stopPropagation();
        if (out) save({ name: item.src.file.name.split("/").pop(), data: item.src.file });
        else edit(() => items.splice(i, 1));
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
  const choices = modes[mode].only.filter((f) => (f !== same || modes[mode].only.length === 1 || mode === "subs") && !(f === "txt" && !modes[mode].family && image) && !(f === "gif" && pdf));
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
  $("resize").hidden = !["jpg", "webp", "png", "gif", "bmp", "anim"].includes(f) || !selected().some((p) => !p.src.pdf);
  $("qualityLabel").hidden = !["jpg", "webp", "compact"].includes(f);
  $("width").placeholder = f === "anim" ? "640" : "Original";
  const n = selected().length;
  $("exportHint").textContent =
    {
      number: "Counts the pages in the order shown.",
      mark: "Runs corner to corner, light enough to read through.",
      pdfword: "Keeps headings, lists and paragraphs. Pictures and page layout stay behind.",
      anim: "Plays in the order shown and loops. The first picture sets the shape.",
      icon: "Holds 16, 32, 48 and 256 pixel versions.",
      unzip: n > 1 ? "Several files download together as a ZIP." : "",
      sound: "Uncompressed, 16-bit at 44.1 kHz.",
      subs: "Use a negative shift to show captions sooner.",
      doc: "Carries over text, headings, lists, links and tables. Pictures are left out.",
      sheet: "Values only, without formulas or styling. Extra sheets become extra files where the format holds one.",
    }[mode] ??
    {
      split: "Choose how many selected pages go in each PDF. Multiple PDFs download as a ZIP.",
      pdf: "One document, in the order shown. Interactive forms and signatures may not carry over.",
      compact: "Renders pages as JPEGs. Text becomes pixels and file size may vary.",
      txt: "Extracts selectable text. Scans require OCR.",
      zip: "Packs selected files without recompressing their contents.",
      gif: "Animated WebP and GIF inputs keep their frames in browsers with ImageDecoder. Multiple files download as a ZIP.",
      ico: "Holds 16, 32, 48 and 256 pixel versions.",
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
    if (modes[mode].family && format !== "zip") {
      save(await convertFiles(list, format, { shift: +$("shift").value || 0, mono: !!$("channels").value }, progress));
    } else if (format === "zip") {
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
            delay: Math.min(60, Math.max(0.02, +$("delay").value || 0.5)) * 1000,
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

const lines = (fn) => (t) => fn(t.split("\n")).join("\n");
const encoded = (t) => {
  let s = "";
  for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b);
  return btoa(s);
};
const decoded = (t) => {
  try {
    const raw = atob(t.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
  } catch {
    throw Error("That is not Base64 text.");
  }
};
const unescaped = (t) => {
  try {
    return decodeURIComponent(t.replace(/\+/g, " "));
  } catch {
    throw Error("That is not URL-encoded text.");
  }
};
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
          if (mode === "json") status("Valid JSON");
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
  save({ name: { json: "data.json", encode: "encoded.txt" }[mode] || "notes.txt", data: $("text").value });
