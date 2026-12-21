// Browser-only file I/O. Keep page edits as references so previews and exports
// can be regenerated independently without recompressing original PDFs.
const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
export const stem = (file) =>
  file.name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} ._-]/gu, "_") || "file";
const pad = (i) => String(i + 1).padStart(3, "0");
export const isPDF = (f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";
export const isImage = (f) => /\.(jpe?g|png|gif|webp|bmp|avif|svg|ico|heic|heif)$/i.test(f.name);

export async function read(file) {
  if (isPDF(file)) {
    const pdfjs = await import("./vendor/pdf.min.js?v=e9bc8bc32b");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.js?v=b536e065c6", import.meta.url).href;
    const data = await bytes(file);
    const original = await PDFLib.PDFDocument.load(data);
    const asset = (folder) => new URL("./vendor/" + folder + "/", import.meta.url).href;
    const task = pdfjs.getDocument({
      data: data.slice(),
      isEvalSupported: false,
      wasmUrl: asset("wasm"),
      cMapUrl: asset("cmaps"),
      standardFontDataUrl: asset("standard_fonts"),
    });
    const pdf = await task.promise.catch(async (error) => {
      await task.destroy();
      throw error;
    });
    return { file, pdf, task, original, count: pdf.numPages };
  }
  if (!isImage(file)) throw Error("Choose PDFs or supported image files.");
  const vector = /\.svg$/i.test(file.name);
  const bitmap = await picture({ file, vector });
  const { width, height } = bitmap;
  bitmap.close();
  return { file, vector, width, height, count: 1 };
}

// Drawings have no pixels of their own, so they are drawn at the size asked.
async function picture({ file, vector }, width) {
  if (!vector)
    return createImageBitmap(file).catch(() => {
      throw Error(
        /\.hei[cf]$/i.test(file.name)
          ? "HEIC photos open in Safari only. In other browsers, save the photo as JPEG first."
          : file.name + " could not be read as an image.",
      );
    });
  const svg = new DOMParser().parseFromString(await file.text(), "image/svg+xml").documentElement;
  if (svg.localName !== "svg") throw Error(file.name + " is not a valid SVG.");
  const box = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const length = (name) => (/^[\d.]+(px)?$/.test(svg.getAttribute(name) || "") ? parseFloat(svg.getAttribute(name)) : 0);
  let w = length("width"),
    h = length("height");
  const ratio = box.length === 4 && box[2] > 0 && box[3] > 0 ? box[3] / box[2] : w && h ? h / w : 1;
  w ||= h ? h / ratio : box[2] || 512;
  h ||= w * ratio;
  if (box.length !== 4) svg.setAttribute("viewBox", "0 0 " + w + " " + h);
  const scale = width ? width / w : 1;
  svg.setAttribute("width", w * scale);
  svg.setAttribute("height", h * scale);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
    return await createImageBitmap(c);
  } catch {
    throw Error(file.name + " could not be drawn.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function paint(item, canvas, limit, white = false) {
  const { src, index, turn } = item;
  const ctx = canvas.getContext("2d");
  if (src.pdf) {
    const page = await src.pdf.getPage(index + 1);
    const rotation = (page.rotate + turn) % 360;
    const natural = page.getViewport({ scale: 1, rotation });
    const scale = Math.min(2, (limit || 2400) / Math.max(natural.width, natural.height));
    const viewport = page.getViewport({ scale, rotation });
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await page.render({ canvasContext: ctx, viewport }).promise;
    return natural;
  }
  const swap = turn % 180 !== 0,
    w = swap ? src.height : src.width,
    h = swap ? src.width : src.height;
  const scale = limit ? (src.vector ? limit / w : Math.min(limit / w, 1)) : 1;
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const image = await picture(src, swap ? canvas.height : canvas.width);
  try {
    draw(ctx, image, turn, white);
  } finally {
    image.close();
  }
  return { width: w * 0.75, height: h * 0.75 };
}

function draw(ctx, img, turn, white) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  if (white) {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.translate(w / 2, h / 2);
  ctx.rotate((turn * Math.PI) / 180);
  const [a, b] = turn % 180 ? [h, w] : [w, h];
  ctx.drawImage(img, -a / 2, -b / 2, a, b);
  ctx.restore();
}

async function bitmapBytes(canvas, ext, quality) {
  const mime = "image/" + (ext === "jpg" ? "jpeg" : ext);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
  if (!blob || blob.type !== mime)
    throw Error(
      "This browser cannot encode " + ext.toUpperCase() + ". Try a different format or a smaller image.",
    );
  return bytes(blob);
}

async function gif(item, canvas, progress) {
  const { GIFEncoder, quantize, applyPalette } = await import("./vendor/gifenc.esm.js?v=2fbbf4693d");
  const { width, height } = canvas,
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  const encoder = GIFEncoder();
  const file = item.src.file;
  let decoder;
  try {
    if (/\.(webp|gif|avif|png)$/i.test(file.name)) {
      const type = file.type || "image/" + file.name.split(".").pop().toLowerCase();
      const data = await bytes(file);
      if (window.ImageDecoder && (await ImageDecoder.isTypeSupported(type))) {
        decoder = new ImageDecoder({ data, type, preferAnimation: true });
        await decoder.tracks.ready;
      } else {
        const signature = String.fromCharCode(...data.subarray(0, 64));
        if (signature.includes("ANIM") || signature.includes("acTL") || type === "image/gif")
          throw Error("Animated GIF export needs a browser with ImageDecoder, such as Chrome.");
      }
    }
    const total = decoder ? decoder.tracks.selectedTrack.frameCount : 1;
    for (let i = 0; i < total; i++) {
      let delay = 100;
      if (decoder) {
        const { image } = await decoder.decode({ frameIndex: i });
        try {
          draw(ctx, image, item.turn, false);
          delay = Math.round((image.duration || 100000) / 1000);
        } finally {
          image.close();
        }
      }
      const rgba = ctx.getImageData(0, 0, width, height).data;
      const format = "rgba4444";
      const palette = quantize(rgba, 256, { format, oneBitAlpha: true });
      const transparentIndex = palette.findIndex((c) => c[3] === 0);
      encoder.writeFrame(applyPalette(rgba, palette, format), width, height, {
        palette,
        delay,
        dispose: 2,
        transparentIndex: Math.max(0, transparentIndex),
        transparent: transparentIndex >= 0,
      });
      if (total > 1) {
        progress("Encoding GIF frame " + (i + 1) + " of " + total + "…");
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    encoder.finish();
    return encoder.bytes();
  } finally {
    decoder?.close();
  }
}

export async function makePDF(items, flat, quality, progress, stamp) {
  const doc = await PDFLib.PDFDocument.create();
  // Copy a source's selected pages together to share resources such as fonts.
  const copies = new Map();
  if (!flat)
    for (const src of new Set(items.map((p) => p.src))) {
      if (!src.pdf) continue;
      const group = items.filter((p) => p.src === src);
      const pages = await doc.copyPages(
        src.original,
        group.map((p) => p.index),
      );
      group.forEach((item, i) => copies.set(item, pages[i]));
    }
  for (const [i, item] of items.entries()) {
    progress("Preparing page " + (i + 1) + " of " + items.length + "…");
    if (copies.has(item)) {
      const page = copies.get(item);
      page.setRotation(PDFLib.degrees((page.getRotation().angle + item.turn) % 360));
      doc.addPage(page);
    } else {
      const canvas = document.createElement("canvas");
      const size = await paint(item, canvas, flat ? 1600 : 0, flat);
      const image = flat
        ? await doc.embedJpg(await bitmapBytes(canvas, "jpg", quality))
        : await doc.embedPng(await bitmapBytes(canvas, "png"));
      doc.addPage([size.width, size.height]).drawImage(image, size);
    }
  }
  if (stamp) await mark(doc, stamp);
  return doc.save();
}

// Page numbers and watermarks. Positions are given for the page as it is
// seen, then turned back into the page's own unrotated space.
async function mark(doc, { kind, text, style, place }) {
  const { scribe } = await import("./formats.js?v=70c1da6cc5");
  const word = await scribe(doc);
  const pages = doc.getPages();
  for (const [i, page] of pages.entries()) {
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const { x, y, width, height } = page.getCropBox();
    const [w, h] = angle % 180 ? [height, width] : [width, height];
    const at = (u, v) =>
      ({ 0: [x + u, y + v], 90: [x + width - v, y + u], 180: [x + width - u, y + height - v], 270: [x + v, y + height - u] })[angle];
    const draw = (item, u, v, tilt, color, opacity) => {
      const [px, py] = at(u, v);
      item.draw(page, { x: px, y: py, rotate: PDFLib.degrees(angle + tilt), color, opacity });
    };
    if (kind === "number") {
      const size = Math.max(8, Math.min(w, h) / 58);
      const item = await word(style.replace("n", i + 1).replace("N", pages.length), {}, size);
      const edge = Math.min(w, h) * 0.055;
      const u = place.includes("left") ? edge : place.includes("right") ? w - edge - item.width : (w - item.width) / 2;
      const v = place.includes("top") ? h - edge - size * 0.7 : edge;
      // Unseen on white paper, and keeps the number legible on dark pages.
      const [px, py] = at(u - size * 0.5, v - size * 0.45);
      page.drawRectangle({ x: px, y: py, width: item.width + size, height: size * 1.6, rotate: PDFLib.degrees(angle), color: PDFLib.rgb(1, 1, 1), opacity: 0.85 });
      draw(item, u, v, 0, PDFLib.rgb(0.15, 0.15, 0.16), 1);
    } else {
      const slope = Math.atan2(h, w),
        reach = Math.hypot(w, h) * 0.68;
      const size = Math.min(Math.min(w, h) * 0.2, (100 * reach) / (await word(text, { b: true }, 100)).width);
      const item = await word(text, { b: true }, size);
      const c = Math.cos(slope),
        s = Math.sin(slope),
        rise = size * 0.35;
      draw(item, w / 2 - (c * item.width) / 2 + s * rise, h / 2 - (s * item.width) / 2 - c * rise, (slope * 180) / Math.PI, PDFLib.rgb(0.5, 0.5, 0.52), 0.32);
    }
  }
}

// One moving picture from many stills, all fitted to the first one's shape.
async function animation(items, { width, delay }, progress) {
  const { GIFEncoder, quantize, applyPalette } = await import("./vendor/gifenc.esm.js?v=2fbbf4693d");
  const encoder = GIFEncoder(),
    still = document.createElement("canvas"),
    frame = document.createElement("canvas"),
    ctx = frame.getContext("2d", { willReadFrequently: true });
  for (const [i, item] of items.entries()) {
    progress("Adding frame " + (i + 1) + " of " + items.length + "…");
    await paint(item, still, width || 640);
    if (!i) {
      frame.width = still.width;
      frame.height = still.height;
    }
    const k = Math.min(frame.width / still.width, frame.height / still.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, frame.width, frame.height);
    ctx.drawImage(still, (frame.width - still.width * k) / 2, (frame.height - still.height * k) / 2, still.width * k, still.height * k);
    const { data } = ctx.getImageData(0, 0, frame.width, frame.height);
    const palette = quantize(data, 256);
    encoder.writeFrame(applyPalette(data, palette), frame.width, frame.height, { palette, delay });
    await new Promise((r) => setTimeout(r, 0));
  }
  encoder.finish();
  return encoder.bytes();
}
function bmp(canvas) {
  const { width: w, height: h } = canvas,
    row = Math.ceil((w * 3) / 4) * 4,
    from = canvas.getContext("2d").getImageData(0, 0, w, h).data,
    out = new Uint8Array(54 + row * h),
    v = new DataView(out.buffer);
  v.setUint16(0, 0x424d);
  v.setUint32(2, out.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = (y * w + x) * 4,
        b = 54 + (h - 1 - y) * row + x * 3;
      out[b] = from[a + 2];
      out[b + 1] = from[a + 1];
      out[b + 2] = from[a];
    }
  return out;
}
// The sizes a browser tab, a bookmark and a desktop shortcut ask for.
async function ico(item) {
  const sizes = [16, 32, 48, 256],
    images = [];
  const whole = document.createElement("canvas");
  await paint(item, whole, item.src.vector ? 512 : 0);
  for (const size of sizes) {
    const c = document.createElement("canvas"),
      g = c.getContext("2d");
    c.width = c.height = size;
    g.imageSmoothingQuality = "high";
    const k = size / Math.max(whole.width, whole.height);
    g.drawImage(whole, (size - whole.width * k) / 2, (size - whole.height * k) / 2, whole.width * k, whole.height * k);
    images.push(await bitmapBytes(c, "png"));
  }
  const head = 6 + sizes.length * 16,
    out = new Uint8Array(head + images.reduce((n, d) => n + d.length, 0)),
    v = new DataView(out.buffer);
  v.setUint16(2, 1, true);
  v.setUint16(4, sizes.length, true);
  let at = head;
  images.forEach((data, i) => {
    const e = 6 + i * 16;
    out[e] = out[e + 1] = sizes[i] % 256;
    v.setUint16(e + 4, 1, true);
    v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, data.length, true);
    v.setUint32(e + 12, at, true);
    out.set(data, at);
    at += data.length;
  });
  return out;
}

export async function archive(entries, folders = false) {
  const { zipSync } = await import("./vendor/fflate.js?v=a3a0a0275d");
  const files = Object.create(null);
  for (const [i, { name, data }] of entries.entries()) {
    // Folders are kept when repacking an archive, but never a way out of it.
    const clean = folders
      ? name.split(/[\\/]/).filter((p) => p && p !== "." && p !== "..").join("/") || "file"
      : name.replace(/[\\/]/g, "_").replace(/^\.+/, "_");
    let key = clean;
    while (Object.hasOwn(files, key) || key === "__proto__") key = pad(i) + "-" + key;
    files[key] = data instanceof Blob ? await bytes(data) : data;
  }
  return zipSync(files, { level: 0 });
}

export async function convert(items, options, progress) {
  const { format, quality, width, chunk, stamp } = options;
  const first = stem(items[0].src.file);
  const entries = [];
  if (format === "anim") return { name: first + "-animated.gif", data: await animation(items, options, progress) };
  if (format === "pdf" || format === "compact") {
    const data = await makePDF(items, format === "compact", quality, progress, stamp);
    return { name: first + "-edited.pdf", data };
  }
  if (format === "split") {
    for (let i = 0; i < items.length; i += chunk) {
      const data = await makePDF(items.slice(i, i + chunk), false, quality, progress);
      entries.push({ name: first + "-" + pad(i) + ".pdf", data });
    }
  } else if (format === "txt") {
    const text = [];
    for (const { src, index } of items) {
      const page = await src.pdf.getPage(index + 1);
      const content = await page.getTextContent();
      text.push(content.items.map((s) => (s.str || "") + (s.hasEOL ? "\n" : "")).join(""));
    }
    if (!text.join("").trim()) throw Error("No selectable text found. Scans need OCR.");
    return { name: first + ".txt", data: text.join("\n\n") };
  } else {
    for (const [i, item] of items.entries()) {
      progress("Converting " + (i + 1) + " of " + items.length + "…");
      const canvas = document.createElement("canvas");
      if (format === "gif") canvas.getContext("2d", { willReadFrequently: true });
      await paint(item, canvas, item.src.pdf ? 2400 : width, format === "jpg" || format === "bmp");
      const data =
        format === "gif"
          ? await gif(item, canvas, progress)
          : format === "bmp"
            ? bmp(canvas)
            : format === "ico"
              ? await ico(item)
          : await bitmapBytes(canvas, format, quality);
      const suffix = items.length > 1 ? "-" + pad(i) : "-converted";
      entries.push({ name: stem(item.src.file) + suffix + "." + format, data });
    }
  }
  return entries.length === 1
    ? entries[0]
    : { name: first + "-export.zip", data: await archive(entries) };
}

// Word, tables, subtitles, sound and archives: one file in, one or more out.
export async function convertFiles(items, format, options, progress) {
  const f = await import("./formats.js?v=70c1da6cc5");
  const entries = [];
  for (const [i, { src }] of items.entries()) {
    progress("Converting " + (i + 1) + " of " + items.length + "…");
    await new Promise((r) => setTimeout(r, 0));
    const name = stem(src.file);
    if (format === "files") entries.push({ name: src.file.name.split("/").pop(), path: src.file.name, data: src.file });
    else if (src.blocks) entries.push({ name: name + "." + format, data: await f.writeDocument(src.blocks, format, name) });
    else if (src.sheets)
      for (const { suffix, data } of await f.writeTables(src.sheets, format, name)) entries.push({ name: name + suffix + "." + format, data });
    else if (src.cues) entries.push({ name: name + "." + format, data: f.writeSubtitles(src.cues, format, options.shift) });
    else entries.push({ name: name + ".wav", data: await f.toWave(src.file, options) });
  }
  if (entries.length === 1) return entries[0];
  const encode = (d) => (typeof d === "string" ? new TextEncoder().encode(d) : d);
  return {
    name: stem(items[0].src.archive || items[0].src.file) + (format === "files" ? "-files.zip" : "-converted.zip"),
    data: await archive(entries.map((e) => ({ name: e.path || e.name, data: encode(e.data) })), !!entries[0].path),
  };
}
