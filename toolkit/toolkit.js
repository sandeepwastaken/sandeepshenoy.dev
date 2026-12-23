import { shelves, tools, byId, pairs, ending, fits } from "./catalog/index.js?v=45b2af1d54";
import { glyphs } from "./glyphs.js?v=7900b043f8";
import { icon } from "./icons.js?v=8790eaf614";
import { studio, invitation, weigh } from "./studio.js?v=997707732d";
import { make } from "./controls.js?v=9f832eb6c2";

const $ = (id) => document.getElementById(id);
let timer,
  here = null,
  held = [];
function say(message, error = false, stay = false) {
  clearTimeout(timer);
  const s = $("status");
  s.hidden = !message;
  s.textContent = message;
  s.classList.toggle("error", error);
  if (message && !stay) timer = setTimeout(() => (s.hidden = true), error ? 6500 : 2800);
}
const room = studio($("studio"), {
  say,
  reuse(files) {
    held = files;
    visit("");
  },
});
let desk;
const bench = async () => {
  if (!desk) {
    desk = (await import("./bench.js?v=f2954d96f5")).bench;
    desk.start(say);
  }
  return desk;
};

/* ---------- the shelves ---------- */
const about = new Map();
const names = { pdf: "adobe document pages", image: "photo picture", video: "movie clip film", motion: "animation gif frames sticker", audio: "sound music song", docs: "word excel office", files: "archive" };
for (const t of tools) {
  const words = [t.title, t.desc, t.shelf.title, names[t.shelf.id] || "", t.id.replace(/-/g, " ")];
  for (const o of t.options || []) if (o.choices) words.push(o.label, ...Object.values(o.choices));
  about.set(t.id, { title: t.title.toLowerCase(), all: (words.join(" ") + " " + (t.accept || "").replace(/[.,]/g, " ")).toLowerCase() });
}
function row(t, title = t.title, desc = t.desc, preset, slug) {
  const li = make("li"),
    b = make("button");
  b.append(make("strong", { textContent: title }), make("small", { textContent: desc }));
  b.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 34 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="fly" pathLength="1" d="M2 16c6 0 11-1 14-6 2-3.5-2-6.5-4.5-4S11 14 17 14h14"/><path class="tip" d="M26 9l5 5-5 5"/></svg>');
  b.onclick = () => visit(slug || t.id, { preset, files: held });
  li.append(b);
  return li;
}
const folds = shelves.map((shelf, i) => {
  const section = make("section"),
    head = make("button"),
    pic = make("span", { className: "icon" }),
    fold = make("div", { className: "fold", id: "shelf" + i }),
    inner = make("div");
  head.setAttribute("aria-controls", fold.id);
  head.append(pic, make("strong", { textContent: shelf.title }), make("small", { textContent: shelf.desc }), make("em", { textContent: shelf.groups.reduce((n, g) => n + g.tools.length, 0) }), make("i", { ariaHidden: "true" }));
  const play = icon(pic, shelf.id, head);
  let filled = false;
  // Closed shelves cost nothing until they are opened.
  const fill = () => {
    if (filled) return;
    filled = true;
    for (const g of shelf.groups) inner.append(make("h3", { textContent: g.title }), make("ul", {}, ...g.tools.map((t) => row(t))));
  };
  fold.append(inner);
  section.append(make("h2", {}, head), fold);
  $("tools").append(section);
  const show = (on) => {
    if (on) fill();
    section.classList.toggle("open", on);
    head.setAttribute("aria-expanded", on);
    fold.inert = !on;
  };
  head.onclick = () => {
    const on = !section.classList.contains("open");
    const top = head.getBoundingClientRect().top;
    folds.forEach((f) => f.show(f.show === show && on));
    if (on) play();
    keep("shelf", on ? shelf.id : "");
    // The shelf that closed above takes its height with it; follow the click.
    if (on) follow(head, top);
  };
  return { shelf, show };
});
function follow(el, top) {
  const lenis = window.Site?.lenis,
    until = performance.now() + 460;
  const step = () => {
    const gap = el.getBoundingClientRect().top - Math.max(90, top);
    if (Math.abs(gap) > 1) lenis ? lenis.scrollTo(scrollY + gap, { immediate: true, force: true }) : scrollBy(0, gap);
    if (performance.now() < until) requestAnimationFrame(step);
    else lenis?.resize();
  };
  requestAnimationFrame(step);
}
const keep = (k, v) => {
  try {
    sessionStorage.setItem(k, v);
  } catch {}
};
const kept = (k) => {
  try {
    return sessionStorage.getItem(k);
  } catch {
    return null;
  }
};
const settle = () => folds.forEach((f) => f.show(f.shelf.id === kept("shelf")));
$("total").textContent = tools.length;

/* ---------- finding ---------- */
// What people most often want done with each kind of file, first to last.
const wants = {
  pdf: "pdf pdf-squeeze split pdf-sign pdfword render pdf-protect pdf-ocr",
  picture: "image-convert image-compress image-nobg image-resize image-crop book frames-gif image-watermark",
  gif: "gif-editor gif-optimize gif-rate gif-to-mp4 gif-resize gif-speed gif-to-webm gif-text",
  movie: "video-convert video-compress video-trim video-gif video-autocaption video-extract video-resize video-crop",
  sound: "audio-convert audio-trim audio-transcribe audio-normalize audio-join audio-pitch audio-denoise audio-compress",
  doc: "doc-convert doc-join doc-media",
  table: "doc-sheet doc-workbook text-csv-json text-csv-table",
  captions: "doc-subs video-captions",
  zip: "unpack identify checksum",
  text: "text text-clean text-replace compare doc-convert",
};
const sorts = [["pdf", "pdf"], ["gif", "gif apng"], ["picture", "png jpg jpeg webp avif bmp svg ico heic heif tif tiff psd tga cr2 nef arw dng orf rw2"], ["movie", "mp4 m4v mov webm mkv avi wmv flv mpg mpeg ogv ts 3gp vob"], ["sound", "mp3 wav m4a aac ogg oga opus flac aif aiff wma ac3 amr caf m4r"], ["doc", "docx odt rtf epub pptx md html htm"], ["table", "xlsx xlsm ods csv tsv json"], ["captions", "srt vtt ass"], ["zip", "zip rar 7z tar gz tgz bz2 xz"], ["text", "txt log xml yaml yml css js sql"]];
const sortOf = (f) => sorts.find(([, l]) => l.split(" ").includes(ending(f)))?.[0];
const suits = (t) => !t.none && held.every((f) => fits(t, f)) && (!t.least || held.length >= t.least) && (!t.one || held.length === 1) && (t.view !== "text" || held.length === 1) && !(t.id === "text-identify");
function score(t, words) {
  const a = about.get(t.id);
  let sum = 0;
  for (const w of words) {
    if (a.title.startsWith(w)) sum += 9;
    else if (a.title.includes(" " + w)) sum += 6;
    else if (a.title.includes(w)) sum += 4;
    else if (new RegExp("\\b" + w.replace(/[^\p{L}\p{N}]/gu, "\\$&"), "u").test(a.all)) sum += 2;
    else if (w.length > 2 && a.all.includes(w)) sum += 1;
    else return 0;
  }
  return sum;
}
const nice = { jpg: "JPEG", webp: "WebP", tiff: "TIFF", epub: "EPUB", docx: "Word", xlsx: "Excel", pptx: "PowerPoint", md: "Markdown", html: "HTML", txt: "Text", webm: "WebM", opus: "Opus" };
const type = (e) => nice[e] || e.toUpperCase();
const alias = { jpeg: "jpg", word: "docx", excel: "xlsx", powerpoint: "pptx", markdown: "md", text: "txt", tif: "tiff", heif: "heic" };
const offer = (p) => row(byId.get(p.id), type(p.from) + " to " + type(p.to), byId.get(p.id).title, p.preset, p.from + "-to-" + p.to);
function find() {
  const words = $("find").value.toLowerCase().split(/[\s,>]+/).filter((w) => w && !["to", "into", "a", "an", "the", "from", "my"].includes(w)),
    asked = words.length > 0,
    list = $("found");
  list.hidden = !asked && !held.length;
  $("tools").hidden = !list.hidden;
  $("nothing").hidden = true;
  if (list.hidden) return;
  const pool = held.length ? tools.filter(suits) : tools,
    out = [];
  if (asked) {
    const [a, b] = words.map((w) => alias[w] || w),
      exact = !held.length && pairs.get(a + " " + b);
    if (exact) out.push(offer(exact));
    else if (!held.length && words.length === 1) for (const p of [...pairs.values()].filter((p) => p.from === a).slice(0, 6)) out.push(offer(p));
    const ranked = pool.map((t) => [score(t, words), t]).filter(([n]) => n).sort((x, y) => y[0] - x[0]);
    list.replaceChildren(make("ul", {}, ...out, ...ranked.slice(0, 40).map(([, t]) => row(t, t.title, t.desc))));
    $("nothing").hidden = !!(out.length + ranked.length);
    return;
  }
  // Files are waiting: the likely tools first, then every other that fits.
  const kinds = new Set(held.map(sortOf)),
    first = kinds.size === 1 ? (wants[[...kinds][0]] || "").split(" ").map((id) => byId.get(id)).filter((t) => t && suits(t)) : [],
    any = pool.filter((t) => t.accept === "*");
  const top = first.length ? first : pool.slice(0, 8);
  list.replaceChildren(make("h3", { textContent: "Most likely" }), make("ul", {}, ...top.map((t) => row(t))));
  for (const s of shelves) {
    const rest = s.groups.flatMap((g) => g.tools).filter((t) => suits(t) && !top.includes(t) && !any.includes(t));
    if (rest.length) list.append(make("h3", { textContent: s.title }), make("ul", {}, ...rest.map((t) => row(t))));
  }
  const rest = any.filter((t) => !top.includes(t));
  if (rest.length) list.append(make("h3", { textContent: "Any file" }), make("ul", {}, ...rest.map((t) => row(t))));
}
let soon;
$("find").oninput = () => (clearTimeout(soon), (soon = setTimeout(find, 40)));
$("find").onkeydown = (e) => {
  if (e.key === "Enter") $("found").querySelector("button")?.click();
  if (e.key === "Escape") ($("find").value = ""), find();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !here && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) e.preventDefault(), $("find").focus();
});

/* ---------- turn this into that ---------- */
{
  const from = $("from"),
    to = $("to"),
    starts = new Map();
  for (const p of pairs.values()) starts.set(p.from, [...(starts.get(p.from) || []), p.to]);
  const family = [["Pictures", "heic jpg png webp avif svg gif tiff bmp psd ico cr2 nef arw dng tga qoi ppm pcx jp2 apng"], ["Video", "mp4 mov webm mkv avi wmv flv mpg m4v ts 3gp ogv vob"], ["Sound", "mp3 wav m4a flac ogg opus aac aiff wma ac3 amr caf au m4r"], ["Documents", "pdf docx odt epub pptx rtf md html txt"], ["Tables", "xlsx csv json ods tsv"], ["Captions", "srt vtt"], ["Fonts", "ttf otf woff woff2"]];
  const fill = (select, list, value) => {
    const groups = family.map(([label, l]) => [label, l.split(" ").filter((e) => list.includes(e))]).filter(([, l]) => l.length);
    select.replaceChildren(...groups.map(([label, l]) => { const g = make("optgroup", { label }); l.forEach((e) => g.append(new Option(type(e), e))); return g; }));
    if (list.includes(value)) select.value = value;
  };
  // The word is plain text; the real menu lies over it, unseen.
  const fit = (s) => (s.parentNode.firstChild.textContent = s.selectedOptions[0].text);
  const ends = () => (fill(to, starts.get(from.value), to.value || "jpg"), fit(from), fit(to));
  fill(from, [...starts.keys()], "heic");
  ends();
  to.value = "jpg";
  fit(to);
  from.onchange = ends;
  to.onchange = () => fit(to);
  $("turn").onclick = () => visit(from.value + "-to-" + to.value);
  icon($("swap"), "convert", $("turn"));
}

/* ---------- files arriving ---------- */
const mist = glyphs($("mist"), { words: ["PDF", "HEIC", "MP4", "GIF", "DOCX", "MP3", "WEBM", "PNG", "ZIP"], at: 0.5, tall: 0.62 });
const shots = new WeakMap();
const paper = /^(txt|md|csv|tsv|json|xml|ya?ml|html?|css|js|sql|srt|vtt|log|svg)$/;
// A look at the file itself: the picture, a frame, the first page or the first lines.
async function shoot(f) {
  const e = ending(f),
    sort = e === "svg" ? "picture" : sortOf(f);
  if (sort === "pdf") {
    const { read, paint } = await import("./convert.js?v=c99fec8c20"),
      src = await read(f),
      c = make("canvas");
    await paint({ src, index: 0, turn: 0 }, c, 460);
    src.task?.destroy();
    return c;
  }
  if (sort === "movie") return peek(f).catch(() => still(f));
  if (sort === "picture" || sort === "gif") {
    const native = await createImageBitmap(f).catch(() => null);
    return small(native || (await (await import("./engine/pixels.js?v=95cadbf5b6")).decode(f)));
  }
  if (paper.test(e)) return make("pre", { textContent: (await f.slice(0, 1400).text()).split("\n").slice(0, 18).join("\n") });
  return null;
}
const still = async (f) => small(await createImageBitmap(new Blob([(await (await import("./engine/media.js?v=3ba5e80763")).still(f, { type: "jpg" }, { progress() {}, onstop() {} })).data])));
// The browser shows most videos itself, far sooner than the engine would load.
async function peek(f) {
  const v = make("video", { muted: true, playsInline: true, preload: "auto", src: URL.createObjectURL(f) });
  try {
    const when = (name) => new Promise((ok, no) => ((v["on" + name] = ok), (v.onerror = no), setTimeout(no, 4000)));
    await when("loadeddata");
    if (!v.videoWidth) throw Error("No picture");
    const there = when("seeked");
    v.currentTime = Math.min(1, (v.duration || 0) * 0.2);
    await there;
    return small(await createImageBitmap(v));
  } finally {
    URL.revokeObjectURL(v.src);
    v.removeAttribute("src");
  }
}
function small(image) {
  const k = Math.min(1, 620 / Math.max(image.width, image.height)),
    c = make("canvas", { width: Math.max(1, Math.round(image.width * k)), height: Math.max(1, Math.round(image.height * k)) }),
    g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(image, 0, 0, c.width, c.height);
  image.close?.();
  return c;
}
const print = (f) => {
  if (!shots.has(f)) shots.set(f, shoot(f).catch(() => null));
  return shots.get(f);
};
// A long name loses its middle, never its ending.
function named(f) {
  const cut = Math.max(0, f.name.length - 9);
  return make("span", { title: f.name }, make("i", { textContent: f.name.slice(0, cut) }), make("i", { textContent: f.name.slice(cut).replace(/^ +/, cut ? "" : "$&") }));
}
let laid = 0;
async function tray() {
  const n = held.length,
    mine = ++laid,
    list = $("held"),
    prints = $("prints");
  $("drop").classList.toggle("full", !!n);
  $("dropTitle").hidden = $("dropNote").hidden = !!n;
  $("choose").textContent = n ? "Add more" : "Choose files";
  $("forget").hidden = list.hidden = !n;
  list.replaceChildren(
    ...held.slice(0, 200).map((f) =>
      make("li", {}, named(f), make("small", { textContent: weigh(f.size) }), make("button", { className: "x", textContent: "×", ariaLabel: "Remove " + f.name, onclick: () => ((held = held.filter((x) => x !== f)), tray()) })),
    ),
    ...(n > 200 ? [make("li", {}, make("small", { textContent: "and " + (n - 200) + " more" }))] : []),
  );
  mist.cycle(n ? [...new Set(held.map((f) => (ending(f) || "file").toUpperCase().slice(0, 5)))].slice(0, 6) : ["PDF", "HEIC", "MP4", "GIF", "DOCX", "MP3", "WEBM", "PNG", "ZIP"]);
  find();
  // The glyphs hold the place until the files themselves are ready to show.
  if (!n) prints.hidden = true;
  const seen = [];
  const lay = () => {
    if (mine !== laid) return;
    const all = seen.filter(Boolean);
    prints.hidden = !all.length;
    $("mist").classList.toggle("away", !!all.length);
    prints.dataset.count = all.length;
    prints.replaceChildren(...all);
  };
  // Each one is laid down as soon as it is ready.
  held.slice(0, 3).forEach((f, i) => print(f).then((el) => ((seen[i] = el), lay())));
  if (!n) lay();
}
function hold(files) {
  held = [...held, ...files];
  $("find").value = "";
  tray();
  // On a phone the list sits under the card, so bring the card itself to the top.
  if (innerWidth < 940) {
    const y = $("drop").getBoundingClientRect().top + scrollY - 78;
    window.Site?.lenis ? window.Site.lenis.scrollTo(y) : scrollTo({ top: y, behavior: "smooth" });
  }
}
$("choose").onclick = () => {
  const input = make("input", { type: "file", multiple: true });
  input.onchange = () => input.files.length && hold([...input.files]);
  input.click();
};
$("forget").onclick = () => ((held = []), tray());
// Folders are walked, so a whole tree of files can be dropped at once.
async function gather(transfer) {
  const entries = [...transfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return [...transfer.files];
  const out = [];
  const walk = async (entry, path) => {
    if (out.length >= 5000 || entry.name.startsWith(".")) return;
    if (entry.isFile) {
      const f = await new Promise((ok, no) => entry.file(ok, no));
      if (path) Object.defineProperty(f, "webkitRelativePath", { value: path + f.name });
      return out.push(f);
    }
    const reader = entry.createReader();
    for (let some; (some = await new Promise((ok, no) => reader.readEntries(ok, no))).length; ) for (const e of some) await walk(e, path + entry.name + "/");
  };
  for (const e of entries) await walk(e, "");
  return out;
}
let over = 0;
const dragging = (on) => {
  document.body.classList.toggle("dragging", on);
  mist.drag(on);
  room.drop?.drag(on);
};
const carries = (e) => e.dataTransfer?.types.includes("Files");
document.addEventListener("dragenter", (e) => carries(e) && ++over === 1 && dragging(true));
document.addEventListener("dragleave", (e) => carries(e) && --over <= 0 && ((over = 0), dragging(false)));
document.addEventListener("dragover", (e) => carries(e) && e.preventDefault());
document.addEventListener("drop", async (e) => {
  if (!carries(e)) return;
  e.preventDefault();
  over = 0;
  dragging(false);
  receive(await gather(e.dataTransfer));
});
document.addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) e.preventDefault(), receive(files);
});
async function receive(files) {
  if (!files.length) return;
  if (!here) return hold(files);
  if (!here.legacy) return room.busy ? say("Wait for this to finish, or stop it first.", true) : here.none ? say("This tool makes its own files. Go back to use yours.", true) : room.add(files);
  const b = await bench();
  if (b.busy) return;
  if (b.mode) return b.add(files);
  enter(files);
}

/* ---------- moving between the library and a tool ---------- */
let asking;
async function enter(files) {
  const b = await bench(),
    tool = here;
  asking?.stop();
  asking = null;
  await b.open(tool.id, files);
  if (here !== tool) return;
  $("ask").hidden = !!b.mode;
  $("controls").hidden = !b.mode;
  if (!b.mode)
    asking = invitation($("ask"), tool, () => {
      const input = make("input", { type: "file", multiple: tool.id !== "colors", accept: tool.accept });
      input.onchange = () => enter([...input.files]);
      input.click();
    });
}
function read(slug) {
  if (byId.has(slug)) return { tool: byId.get(slug) };
  const [, a, b] = slug.match(/^([a-z0-9]+)-to-([a-z0-9]+)$/) || [],
    p = pairs.get(a + " " + b);
  return p ? { tool: byId.get(p.id), preset: p.preset, title: type(a) + " to " + type(b) } : {};
}
let scrolled = 0;
function show(slug, { preset, files = [] } = {}) {
  const found = read(slug),
    tool = found.tool;
  if (!here && tool) scrolled = scrollY;
  if (here?.legacy) desk?.close();
  else if (here) room.close();
  asking?.stop();
  asking = null;
  here = tool || null;
  say("");
  $("library").hidden = !!tool;
  $("workspace").hidden = !tool;
  document.title = (tool ? (found.title || tool.title) + " - " : "") + "Toolkit - Sandeep Shenoy";
  const lenis = window.Site?.lenis,
    jump = (y) => (lenis ? (lenis.resize(), lenis.scrollTo(y, { immediate: true, force: true })) : scrollTo(0, y));
  if (!tool) {
    tray();
    return jump(held.length ? 0 : scrolled);
  }
  jump(0);
  held = [];
  $("title").textContent = found.title || tool.title;
  $("blurb").textContent = found.title ? tool.title + ". " + tool.desc : tool.desc;
  icon($("emblem"), /convert|sheet$|-to-|gif-from/.test(tool.id) ? "convert" : tool.shelf.id, $("emblem").parentElement)();
  $("studio").hidden = !!tool.legacy;
  $("bench").hidden = !tool.legacy;
  if (!tool.legacy) return room.open(tool, { preset: { ...found.preset, ...preset }, list: files });
  $("controls").hidden = true;
  $("ask").hidden = true;
  enter(files);
}
function visit(slug, more) {
  history.pushState({ kit: true }, "", slug ? "#" + slug : location.pathname + location.search);
  show(slug, more);
}
$("back").onclick = () => {
  if (desk?.busy) return;
  // A tool opened from this page goes back in history, so Forward still works.
  if (history.state?.kit && !held.length) history.back();
  else visit("");
};
addEventListener("popstate", () => show(location.hash.slice(1)));
settle();
show(location.hash.slice(1));
