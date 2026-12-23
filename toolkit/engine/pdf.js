// PDF jobs on whole files. Page-by-page arranging lives in convert.js.
import { bytes, canvas, brush, toBlob, rename, stem, rgb, clamp, script } from "./kit.js?v=cb589a988e";
import { decode, scaled, copy, readText } from "./pixels.js?v=95cadbf5b6";

const own = (path) => new URL(path, import.meta.url).href;
const L = () => PDFLib;
const load = async (file) => {
  try {
    return await L().PDFDocument.load(await bytes(file));
  } catch (e) {
    throw Error(/encrypt/i.test(e.message) ? file.name + " is locked. Use Unlock PDF first." : file.name + " could not be opened as a PDF.");
  }
};
// "1-3, 5, last" against a page count, as zero-based indexes.
export function pick(text, n) {
  const out = [];
  for (const part of String(text || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) {
    if (part === "odd" || part === "even") {
      for (let i = part === "odd" ? 0 : 1; i < n; i += 2) out.push(i);
      continue;
    }
    const [a, b = a] = part.split(/\s*-\s*/).map((s) => (s === "last" || s === "" ? n : +s));
    if (![a, b].every((v) => Number.isInteger(v) && v >= 1 && v <= n)) throw Error("Pages run from 1 to " + n + ". Write them like 1-3, 5, last.");
    for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) out.push(i - 1);
  }
  if (!out.length) throw Error("Write which pages, such as 1-3, 5, last.");
  return out;
}
const done = async (doc, file, tail) => ({ name: rename(file, "pdf", tail), data: await doc.save() });

/* ---------- qpdf ---------- */
let maker;
async function qpdf(files, args, want = "out.pdf") {
  maker ||= import("../vendor/qpdf/qpdf.js?v=943739f17e").then((m) => m?.default || window.Module, () => null).then((f) => f || import("./kit.js?v=cb589a988e").then(({ script }) => script(own("../vendor/qpdf/qpdf.js"), "Module")));
  const log = [],
    make = await maker,
    loud = console.error;
  // It binds the console as it starts, so that is the moment to listen in.
  console.error = (...t) => log.push(t.join(" "));
  let started;
  try {
    started = make({ locateFile: () => own("../vendor/qpdf/qpdf.wasm"), noInitialRun: true, print: (t) => log.push(t) });
  } finally {
    console.error = loud;
  }
  const lib = await started;
  for (const [name, data] of Object.entries(files)) lib.FS.writeFile(name, await bytes(data));
  let code = 0;
  try {
    code = lib.callMain(args) || 0;
  } catch (e) {
    code = e.status ?? 2;
  }
  const text = log.join("\n");
  if (/invalid password/i.test(text)) throw Error("That password does not open this file.");
  // 3 means it finished with warnings.
  if (code && code !== 3) throw Error(text.split("\n").at(-1)?.replace(/^.*?:\s*/, "") || "This PDF could not be processed.");
  return want ? lib.FS.readFile(want) : text;
}
export async function protect(file, o) {
  if (!o.password) throw Error("Type a password first.");
  const may = o.limit ? ["--print=" + (o.print ? "full" : "none"), "--modify=none", "--extract=" + (o.copying ? "y" : "n")] : [];
  return { name: rename(file, "pdf", "-locked"), data: await qpdf({ "in.pdf": file }, ["--encrypt", o.password, o.owner || o.password + crypto.randomUUID().slice(0, 8), "256", ...may, "--", "in.pdf", "out.pdf"]) };
}
export const unlock = async (file, o) => ({ name: rename(file, "pdf", "-unlocked"), data: await qpdf({ "in.pdf": file }, ["--password=" + (o.password || ""), "--decrypt", "in.pdf", "out.pdf"]) });
export const mend = async (file) => ({ name: rename(file, "pdf", "-repaired"), data: await qpdf({ "in.pdf": file }, ["--object-streams=generate", "in.pdf", "out.pdf"]) });
export const web = async (file) => ({ name: rename(file, "pdf", "-web"), data: await qpdf({ "in.pdf": file }, ["--linearize", "--object-streams=generate", "--compress-streams=y", "--recompress-flate", "--compression-level=9", "in.pdf", "out.pdf"]) });

/* ---------- smaller, with the text left alone ---------- */
export async function squeeze(file, o, ctx) {
  const { PDFName, PDFRawStream, PDFNumber } = L(),
    doc = await load(file),
    list = doc.context.enumerateIndirectObjects().filter(([, x]) => x instanceof PDFRawStream && x.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"));
  for (const [i, [ref, image]] of list.entries()) {
    if (ctx.stopped) return;
    ctx.progress(i / list.length, "Picture " + (i + 1) + " of " + list.length);
    if (String(image.dict.get(PDFName.of("Filter"))) !== "/DCTDecode") continue;
    try {
      const picture = await createImageBitmap(new Blob([image.contents], { type: "image/jpeg" })),
        k = Math.min(1, o.side / Math.max(picture.width, picture.height)),
        c = scaled(picture, picture.width * k, picture.height * k),
        data = await bytes(await toBlob(c, "jpeg", o.quality / 100));
      if (data.length > image.contents.length * 0.92) continue;
      const dict = image.dict.clone(doc.context);
      // Print colors come back as screen colors, so say so.
      dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
      dict.delete(PDFName.of("Decode"));
      dict.set(PDFName.of("Width"), PDFNumber.of(c.width));
      dict.set(PDFName.of("Height"), PDFNumber.of(c.height));
      dict.set(PDFName.of("Length"), PDFNumber.of(data.length));
      doc.context.assign(ref, PDFRawStream.of(dict, data));
    } catch {}
  }
  const data = await qpdf({ "in.pdf": await doc.save() }, ["--object-streams=generate", "--recompress-flate", "--compression-level=9", "in.pdf", "out.pdf"]);
  return data.length < file.size ? { name: rename(file, "pdf", "-small"), data } : { name: file.name, data: file, note: "Already as small as it gets" };
}
/* ---------- pages ---------- */
async function kept(file, indexes, tail) {
  const from = await load(file),
    doc = await L().PDFDocument.create();
  (await doc.copyPages(from, indexes)).forEach((p) => doc.addPage(p));
  return done(doc, file, tail);
}
const count = async (file) => (await load(file)).getPageCount();
export const extract = async (file, o) => kept(file, pick(o.pages, await count(file)), "-pages");
export async function drop(file, o) {
  const n = await count(file),
    gone = new Set(pick(o.pages, n));
  if (gone.size >= n) throw Error("That would remove every page.");
  return kept(file, [...Array(n).keys()].filter((i) => !gone.has(i)), "-trimmed");
}
export const reverse = async (file) => kept(file, [...Array(await count(file)).keys()].reverse(), "-reversed");
export async function rotate(file, o) {
  const doc = await load(file),
    on = o.pages ? pick(o.pages, doc.getPageCount()) : doc.getPageIndices();
  for (const i of on) {
    const p = doc.getPage(i);
    p.setRotation(L().degrees((p.getRotation().angle + +o.angle) % 360));
  }
  return done(doc, file, "-rotated");
}
export async function interleave(files, o) {
  if (files.length !== 2) throw Error("Add two PDFs: the fronts first, then the backs.");
  const [a, b] = [await load(files[0]), await load(files[1])],
    doc = await L().PDFDocument.create();
  const x = await doc.copyPages(a, a.getPageIndices()),
    y = await doc.copyPages(b, o.back ? b.getPageIndices().reverse() : b.getPageIndices());
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i]) doc.addPage(x[i]);
    if (y[i]) doc.addPage(y[i]);
  }
  return [await done(doc, files[0], "-interleaved")];
}
export async function halve(file, o) {
  // Two book pages scanned as one become two.
  const from = await load(file),
    doc = await L().PDFDocument.create();
  for (const i of from.getPageIndices())
    for (const side of o.order === "right" ? [1, 0] : [0, 1]) {
      const [p] = await doc.copyPages(from, [i]),
        { x, y, width, height } = p.getCropBox(),
        turned = p.getRotation().angle % 180;
      if (turned) p.setCropBox(x, y + ((1 - side) * height) / 2, width, height / 2);
      else p.setCropBox(x + (side * width) / 2, y, width / 2, height);
      p.setMediaBox(...Object.values(p.getCropBox()));
      doc.addPage(p);
    }
  return done(doc, file, "-halved");
}
export async function blanks(file, o) {
  const doc = await load(file),
    n = doc.getPageCount(),
    at = o.where === "every" ? [...Array(n - 1).keys()].map((i) => i + 1) : o.where === "start" ? [0] : o.where === "end" ? [n] : o.where === "even" ? (n % 2 ? [n] : []) : pick(o.pages, n).map((i) => i + 1);
  at.sort((a, b) => b - a).forEach((i) => {
    const { width, height } = doc.getPage(clamp(i - 1, 0, n - 1)).getSize();
    doc.insertPage(i, [width, height]);
  });
  return done(doc, file, "-blanks");
}
const papers = { A3: [841.89, 1190.55], A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792], Legal: [612, 1008], Tabloid: [792, 1224] };
// Pages become drawings, so any mix of sizes and turns can be laid out.
async function placed(doc, from, i) {
  const page = from.getPage(i),
    { x, y, width, height } = page.getCropBox(),
    angle = ((page.getRotation().angle % 360) + 360) % 360,
    item = await doc.embedPage(page, { left: x, bottom: y, right: x + width, top: y + height });
  const [w, h] = angle % 180 ? [height, width] : [width, height];
  return {
    w, h,
    draw(on, px, py, k) {
      const [dx, dy] = { 0: [0, 0], 90: [0, h * k], 180: [w * k, h * k], 270: [w * k, 0] }[angle];
      on.drawPage(item, { x: px + dx, y: py + dy, xScale: k, yScale: k, rotate: L().degrees(-angle) });
    },
  };
}
export async function paper(file, o) {
  const from = await load(file),
    doc = await L().PDFDocument.create();
  for (const i of from.getPageIndices()) {
    const p = await placed(doc, from, i);
    let [W, H] = papers[o.paper];
    if (o.way === "wide" || (o.way === "auto" && p.w > p.h)) [W, H] = [H, W];
    const m = +o.margin,
      k = Math.min((W - m * 2) / p.w, (H - m * 2) / p.h);
    p.draw(doc.addPage([W, H]), (W - p.w * k) / 2, (H - p.h * k) / 2, k);
  }
  return done(doc, file, "-" + o.paper.toLowerCase());
}
export async function nup(file, o) {
  const from = await load(file),
    doc = await L().PDFDocument.create(),
    n = +o.per,
    list = [];
  for (const i of from.getPageIndices()) list.push(await placed(doc, from, i));
  let [W, H] = papers[o.paper];
  const [cols, rows] = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3], 16: [4, 4] }[n];
  if ((cols > rows) !== (list[0].w > list[0].h)) [W, H] = [H, W];
  const m = 18,
    gap = +o.gap,
    w = (W - m * 2 - gap * (cols - 1)) / cols,
    h = (H - m * 2 - gap * (rows - 1)) / rows;
  for (let i = 0; i < list.length; i += n) {
    const page = doc.addPage([W, H]);
    list.slice(i, i + n).forEach((p, j) => {
      const k = Math.min(w / p.w, h / p.h),
        x = m + (j % cols) * (w + gap) + (w - p.w * k) / 2,
        y = H - m - h - Math.floor(j / cols) * (h + gap) + (h - p.h * k) / 2;
      p.draw(page, x, y, k);
      if (o.lines) page.drawRectangle({ x, y, width: p.w * k, height: p.h * k, borderWidth: 0.5, borderColor: L().rgb(0.6, 0.6, 0.6) });
    });
  }
  return done(doc, file, "-" + n + "up");
}
export async function booklet(file, o) {
  const from = await load(file),
    doc = await L().PDFDocument.create(),
    n = Math.ceil(from.getPageCount() / 4) * 4,
    list = [];
  for (const i of from.getPageIndices()) list.push(await placed(doc, from, i));
  const [H, W] = papers[o.paper];
  const put = (page, i, side) => {
    const p = list[i];
    if (!p) return;
    const k = Math.min(W / 2 / p.w, H / p.h);
    p.draw(page, (side * W) / 2 + (W / 2 - p.w * k) / 2, (H - p.h * k) / 2, k);
  };
  for (let s = 0; s < n / 4; s++) {
    const front = doc.addPage([W, H]);
    put(front, n - 1 - s * 2, 0);
    put(front, s * 2, 1);
    const back = doc.addPage([W, H]);
    put(back, s * 2 + 1, 0);
    put(back, n - 2 - s * 2, 1);
  }
  return done(doc, file, "-booklet");
}
export async function crop(file, o) {
  const doc = await load(file),
    mm = 72 / 25.4;
  for (const p of doc.getPages()) {
    const { x, y, width, height } = p.getCropBox(),
      [l, r, t, b] = [o.left, o.right, o.top, o.bottom].map((v) => v * mm);
    if (l + r >= width || t + b >= height) throw Error("Those margins are wider than the page.");
    p.setCropBox(x + l, y + b, width - l - r, height - t - b);
  }
  return done(doc, file, "-cropped");
}
export async function headers(file, o) {
  const { scribe } = await import("../formats.js?v=70c1da6cc5"),
    doc = await load(file),
    word = await scribe(doc),
    n = doc.getPageCount(),
    size = +o.size,
    today = new Date().toLocaleDateString();
  for (const [i, page] of doc.getPages().entries()) {
    if (!i && o.skip) continue;
    const { x, y, width, height } = page.getCropBox();
    for (const [key, side, top] of [["tl", 0, 1], ["tc", 1, 1], ["tr", 2, 1], ["bl", 0, 0], ["bc", 1, 0], ["br", 2, 0]]) {
      const text = (o[key] || "").replace(/\{page\}/g, i + 1).replace(/\{pages\}/g, n).replace(/\{date\}/g, today).replace(/\{name\}/g, stem(file));
      if (!text) continue;
      const item = await word(text, {}, size),
        m = 34;
      item.draw(page, { x: x + [m, (width - item.width) / 2, width - m - item.width][side], y: y + (top ? height - m : m - size * 0.4), rotate: L().degrees(0), color: L().rgb(0.2, 0.2, 0.22), opacity: 1 });
    }
  }
  return done(doc, file, "-headed");
}
export async function sign(file, o) {
  const art = o.drawn || (o.logo?.[0] && copy(await decode(o.logo[0])));
  if (!art) throw Error("Draw a signature or choose a picture of one.");
  const doc = await load(file),
    image = await doc.embedPng(await bytes(art instanceof Blob ? art : await toBlob(art, "png"))),
    on = o.on === "all" ? doc.getPageIndices() : o.on === "first" ? [0] : o.on === "last" ? [doc.getPageCount() - 1] : pick(o.pages, doc.getPageCount());
  for (const i of on) {
    const page = doc.getPage(i),
      { x, y, width, height } = page.getCropBox(),
      w = (width * o.scale) / 100,
      h = (w * image.height) / image.width;
    page.drawImage(image, { x: x + ((width - w) * o.x) / 100, y: y + ((height - h) * (100 - o.y)) / 100, width: w, height: h, opacity: (o.opacity ?? 100) / 100 });
  }
  return done(doc, file, "-signed");
}
export async function flatten(file) {
  const doc = await load(file);
  try {
    doc.getForm().flatten();
  } catch {
    throw Error("The form in " + file.name + " could not be flattened.");
  }
  return done(doc, file, "-flat");
}
export async function notes(file, o) {
  const doc = await load(file),
    { PDFName } = L();
  if (o.clear) {
    doc.context.trailerInfo.Info = undefined;
    doc.catalog.delete(PDFName.of("Metadata"));
    return { name: rename(file, "pdf", "-clean"), data: await doc.save({ updateFieldAppearances: false }) };
  }
  if (o.title) doc.setTitle(o.title);
  if (o.author) doc.setAuthor(o.author);
  if (o.subject) doc.setSubject(o.subject);
  if (o.keywords) doc.setKeywords(o.keywords.split(",").map((s) => s.trim()));
  return done(doc, file, "-named");
}
export async function plain(file) {
  const doc = await load(file),
    { PDFName } = L();
  doc.getPages().forEach((p) => p.node.delete(PDFName.of("Annots")));
  return done(doc, file, "-plain");
}
/* ---------- seeing pages ---------- */
async function pages(file, ctx, side, each) {
  const { read, paint } = await import("../convert.js?v=c99fec8c20"),
    src = await read(file);
  try {
    for (let index = 0; index < src.count; index++) {
      if (ctx.stopped) throw Object.assign(Error("Stopped"), { stopped: true });
      ctx.progress(index / src.count, "Page " + (index + 1) + " of " + src.count);
      const c = document.createElement("canvas"),
        size = await paint({ src, index, turn: 0 }, c, side);
      await each(c, size, index, src);
    }
  } finally {
    src.task?.destroy();
  }
}
export async function recolor(file, o, ctx) {
  const { gray, invert, threshold } = await import("./pixels.js?v=95cadbf5b6"),
    doc = await L().PDFDocument.create();
  await pages(file, ctx, o.side, async (c, size) => {
    const out = o.look === "gray" ? gray(c, {}) : o.look === "dark" ? invert(c, { keep: true }) : threshold(c, { level: o.level });
    const image = o.look === "ink" ? await doc.embedPng(await bytes(await toBlob(out, "png"))) : await doc.embedJpg(await bytes(await toBlob(out, "jpeg", 0.86)));
    doc.addPage([size.width, size.height]).drawImage(image, { x: 0, y: 0, width: size.width, height: size.height });
  });
  return done(doc, file, "-" + o.look);
}
export async function long(file, o, ctx) {
  const list = [];
  await pages(file, ctx, 4000, async (c) => list.push(scaled(c, o.width, (o.width * c.height) / c.width)));
  const h = list.reduce((n, c) => n + c.height + +o.gap, -o.gap);
  if (h > 32000) throw Error("That would be " + h + " pixels tall. Use a smaller width.");
  const out = canvas(o.width, h),
    g = brush(out);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, out.width, h);
  let y = 0;
  list.forEach((c) => (g.drawImage(c, 0, y), (y += c.height + +o.gap)));
  return { name: rename(file, "png", "-long"), data: await toBlob(out, "png") };
}
export async function readScan(file, o, ctx) {
  const out = [];
  await pages(file, ctx, 2000, async (c, _, i) => {
    const at = ctx.progress;
    out.push((o.marks ? "--- Page " + (i + 1) + " ---\n" : "") + (await readText(c, { ...ctx, progress: (p) => at(p, "Reading page " + (i + 1)) })).trim());
  });
  if (!out.join("").trim()) throw Error("No readable text found in " + file.name + ".");
  return { name: rename(file, "txt"), data: out.join("\n\n") };
}
export async function pictures(file, o, ctx) {
  const pdfjs = await import("../vendor/pdf.min.js?v=e9bc8bc32b"),
    { read } = await import("../convert.js?v=c99fec8c20"),
    src = await read(file),
    out = [],
    seen = new Set();
  try {
    for (let n = 1; n <= src.count; n++) {
      ctx.progress(n / src.count, "Page " + n + " of " + src.count);
      const page = await src.pdf.getPage(n),
        ops = await page.getOperatorList();
      for (let i = 0; i < ops.fnArray.length; i++) {
        if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
        const id = ops.argsArray[i][0];
        if (seen.has(id)) continue;
        seen.add(id);
        const store = id.startsWith("g_") ? page.commonObjs : page.objs,
          image = await new Promise((r) => store.get(id, r));
        if (!image || image.width < o.least || image.height < o.least) continue;
        const c = canvas(image.width, image.height),
          g = brush(c);
        if (image.bitmap) g.drawImage(image.bitmap, 0, 0);
        else {
          const data = g.createImageData(c.width, c.height),
            from = image.data,
            step = from.length / (c.width * c.height);
          if (step !== 4 && step !== 3 && step !== 1) continue;
          for (let p = 0; p < c.width * c.height; p++) {
            for (let k = 0; k < 3; k++) data.data[p * 4 + k] = from[p * step + (step > 1 ? k : 0)];
            data.data[p * 4 + 3] = step === 4 ? from[p * 4 + 3] : 255;
          }
          g.putImageData(data, 0, 0);
        }
        out.push({ name: rename(file, "png", "-" + (out.length + 1)), data: await toBlob(c, "png") });
      }
    }
  } finally {
    src.task?.destroy();
  }
  if (!out.length) throw Error("No pictures found inside " + file.name + ".");
  return out;
}
export async function about(file) {
  const doc = await load(file),
    first = doc.getPage(0).getSize(),
    mm = (v) => Math.round((v / 72) * 25.4),
    form = (() => { try { return doc.getForm().getFields().length; } catch { return 0; } })();
  const rows = { File: file.name, Size: (file.size / 1024).toFixed(0) + " KB", Pages: doc.getPageCount(), "First page": mm(first.width) + " × " + mm(first.height) + " mm", Title: doc.getTitle(), Author: doc.getAuthor(), Subject: doc.getSubject(), Keywords: doc.getKeywords(), "Made with": doc.getCreator(), "Saved by": doc.getProducer(), Created: doc.getCreationDate()?.toLocaleString(), Changed: doc.getModificationDate()?.toLocaleString(), "Form fields": form || "" };
  return { name: rename(file, "txt", "-details"), data: Object.entries(rows).filter(([, v]) => v).map(([k, v]) => k + ": " + v).join("\n") };
}
export async function chunks(file, o) {
  const from = await load(file),
    n = from.getPageCount(),
    sets = [];
  if (o.by === "odd") sets.push([...Array(n).keys()].filter((i) => !(i % 2)), [...Array(n).keys()].filter((i) => i % 2));
  else if (o.by === "parts") for (let i = 0; i < o.parts; i++) sets.push([...Array(n).keys()].slice(Math.round((i * n) / o.parts), Math.round(((i + 1) * n) / o.parts)));
  else if (o.by === "after") {
    let last = 0;
    for (const i of [...pick(o.pages, n).sort((a, b) => a - b), n - 1]) if (i >= last) sets.push([...Array(n).keys()].slice(last, i + 1)), (last = i + 1);
  } else {
    // Fill each file until the next page would tip it over the limit.
    const limit = o.megabytes * 1048576;
    let now = [];
    for (let i = 0; i < n; i++) {
      const doc = await L().PDFDocument.create();
      (await doc.copyPages(from, [...now, i])).forEach((p) => doc.addPage(p));
      if ((await doc.save()).length > limit && now.length) sets.push(now), (now = [i]);
      else now.push(i);
    }
    sets.push(now);
  }
  const out = [];
  for (const [i, set] of sets.filter((s) => s.length).entries()) out.push(await kept(file, set, "-" + (i + 1)));
  return out;
}
