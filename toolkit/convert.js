// Browser-only file I/O. Keep page edits as references so previews and exports
// can be regenerated independently without recompressing original PDFs.
const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
export const stem = (file) =>
  file.name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} ._-]/gu, "_") || "file";
const pad = (i) => String(i + 1).padStart(3, "0");
export const isPDF = (f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";
export const isImage = (f) => /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(f.name);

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
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  bitmap.close();
  return { file, width, height, count: 1 };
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
  const scale = limit ? Math.min(limit / w, 1) : 1;
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const image = await createImageBitmap(src.file);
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

export async function makePDF(items, flat, quality, progress) {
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
  return doc.save();
}

export async function archive(entries) {
  const { zipSync } = await import("./vendor/fflate.js?v=a3a0a0275d");
  const files = Object.create(null);
  for (const [i, { name, data }] of entries.entries()) {
    const clean = name.replace(/[\\/]/g, "_").replace(/^\.+/, "_");
    let key = clean;
    while (Object.hasOwn(files, key) || key === "__proto__") key = pad(i) + "-" + key;
    files[key] = data instanceof Blob ? await bytes(data) : data;
  }
  return zipSync(files, { level: 0 });
}

export async function convert(items, { format, quality, width, chunk }, progress) {
  const first = stem(items[0].src.file);
  const entries = [];
  if (format === "pdf" || format === "compact") {
    const data = await makePDF(items, format === "compact", quality, progress);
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
      await paint(item, canvas, item.src.pdf ? 2400 : width, format === "jpg");
      const data =
        format === "gif"
          ? await gif(item, canvas, progress)
          : await bitmapBytes(canvas, format, quality);
      const suffix = items.length > 1 ? "-" + pad(i) : "-converted";
      entries.push({ name: stem(item.src.file) + suffix + "." + format, data });
    }
  }
  return entries.length === 1
    ? entries[0]
    : { name: first + "-export.zip", data: await archive(entries) };
}
