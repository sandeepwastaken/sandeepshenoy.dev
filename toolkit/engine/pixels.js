// Opening, changing and saving pictures. Painters take a canvas, the options
// and the scale of the canvas against the original, so previews match exports.
import { bytes, canvas, brush, toBlob, ext, stem, rename, rgb, clamp, script, breathe } from "./kit.js?v=cb589a988e";

const own = (path) => new URL(path, import.meta.url).href;
export const pictures = ["png", "jpg", "webp", "avif", "gif", "bmp", "ico", "tiff", "tga", "qoi", "ppm", "pcx", "jp2", "pdf", "svg"];
const quiet = { progress() {}, get stopped() { return false; } };

async function vector(file, width) {
  const svg = new DOMParser().parseFromString(await file.text(), "image/svg+xml").documentElement;
  if (svg.localName !== "svg") throw Error(file.name + " is not a valid SVG.");
  const box = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const length = (name) => (/^[\d.]+(px)?$/.test(svg.getAttribute(name) || "") ? parseFloat(svg.getAttribute(name)) : 0);
  let w = length("width"),
    h = length("height");
  const ratio = box.length === 4 && box[2] > 0 && box[3] > 0 ? box[3] / box[2] : w && h ? h / w : 1;
  w ||= h ? h / ratio : box[2] || 512;
  h ||= w * ratio;
  if (box.length !== 4) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const k = width ? width / w : Math.max(1, 1024 / Math.max(w, h));
  svg.setAttribute("width", w * k);
  svg.setAttribute("height", h * k);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const c = canvas(w * k, h * k);
    brush(c).drawImage(image, 0, 0, c.width, c.height);
    return c;
  } catch {
    throw Error(file.name + " could not be drawn.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
let heif;
async function apple(file) {
  heif ||= Promise.all([script(own("../vendor/heif/libheif.js"), "libheif"), fetch(own("../vendor/heif/libheif.wasm")).then((r) => r.arrayBuffer())]).then(([make, wasmBinary]) => new Promise((done) => {
    const lib = make({ wasmBinary, onRuntimeInitialized: () => setTimeout(() => done(lib)) });
    if (lib.HeifDecoder) done(lib);
  }));
  const lib = await heif;
  const [image] = new lib.HeifDecoder().decode(await bytes(file));
  if (!image) throw Error(file.name + " could not be opened as a HEIC photo.");
  const c = canvas(image.get_width(), image.get_height()),
    g = brush(c),
    data = g.createImageData(c.width, c.height);
  await new Promise((ok, no) => image.display(data, (r) => (r ? ok() : no(Error(file.name + " could not be opened as a HEIC photo.")))));
  g.putImageData(data, 0, 0);
  return c;
}
async function tiff(file) {
  const UTIF = await script(own("../vendor/small/utif.js"), "UTIF"),
    data = (await bytes(file)).buffer,
    pages = UTIF.decode(data);
  const page = pages.reduce((a, b) => ((b.t256?.[0] || 0) > (a.t256?.[0] || 0) ? b : a));
  UTIF.decodeImage(data, page);
  const c = canvas(page.width, page.height);
  brush(c).putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(page)), page.width, page.height), 0, 0);
  return c;
}
// Camera raw files carry a full-size JPEG for the screen on the back.
async function raw(file) {
  const d = await bytes(file);
  let best;
  for (let i = 0; i < d.length - 3; i++)
    if (d[i] === 0xff && d[i + 1] === 0xd8 && d[i + 2] === 0xff) {
      let j = i + 2;
      while (j < d.length - 1 && !(d[j] === 0xff && d[j + 1] === 0xd9)) j++;
      if (!best || j - i > best[1] - best[0]) best = [i, j + 2];
    }
  if (!best) throw Error(file.name + " has no preview picture inside.");
  return createImageBitmap(new Blob([d.subarray(...best)], { type: "image/jpeg" }));
}
export const cameras = ["cr2", "nef", "arw", "dng", "orf", "rw2", "raf", "pef", "srw", "cr3"];
// Any picture in, one canvas out.
export async function decode(file, { width, ctx = quiet } = {}) {
  const e = ext(file);
  if (e === "svg" || file.type === "image/svg+xml") return vector(file, width);
  if (cameras.includes(e)) return raw(file);
  if (e === "tif" || e === "tiff") return tiff(file);
  try {
    return await createImageBitmap(file);
  } catch {}
  if (e === "heic" || e === "heif") return apple(file);
  try {
    const { ff, named } = await import("./ff.js?v=98543b82ef");
    const [out] = await ff({ [named(file)]: file }, ["-i", named(file), "-frames:v", 1, "-pix_fmt", "rgba", "p.png"], "p.png", ctx);
    return await createImageBitmap(new Blob([out.data], { type: "image/png" }));
  } catch (error) {
    if (error.stopped) throw error;
    throw Error(file.name + " could not be opened as a picture.");
  }
}
export function copy(image, k = 1) {
  const c = canvas(image.width * k, image.height * k);
  brush(c).drawImage(image, 0, 0, c.width, c.height);
  return c;
}
// Halving in steps keeps fine detail from turning to sparkle.
export function scaled(image, w, h, smooth = true) {
  let from = image;
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (smooth)
    while (from.width > w * 2 && from.height > h * 2) from = copy(from, 0.5);
  const c = canvas(w, h),
    g = brush(c);
  g.imageSmoothingEnabled = smooth;
  g.drawImage(from, 0, 0, c.width, c.height);
  return c;
}

/* ---------- saving ---------- */
function bmp(c) {
  const { width: w, height: h } = c,
    row = Math.ceil((w * 3) / 4) * 4,
    from = brush(c).getImageData(0, 0, w, h).data,
    out = new Uint8Array(54 + row * h),
    v = new DataView(out.buffer);
  v.setUint16(0, 0x424d);
  [[2, out.length], [10, 54], [14, 40], [18, w], [22, h]].forEach(([at, n]) => v.setUint32(at, n, true));
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = (y * w + x) * 4,
        b = 54 + (h - 1 - y) * row + x * 3;
      [out[b], out[b + 1], out[b + 2]] = [from[a + 2], from[a + 1], from[a]];
    }
  return out;
}
const square = (c, size, back) => {
  const s = canvas(size, size),
    g = brush(s),
    k = size / Math.max(c.width, c.height);
  if (back) {
    g.fillStyle = back;
    g.fillRect(0, 0, size, size);
  }
  g.drawImage(scaled(c, c.width * k, c.height * k), (size - c.width * k) / 2, (size - c.height * k) / 2);
  return s;
};
export async function icon(c, sizes = [16, 32, 48, 256]) {
  const images = [];
  for (const s of sizes) images.push(await bytes(await toBlob(square(c, s), "png")));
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
let avif;
async function toAvif(c, quality) {
  avif ||= import("../vendor/avif/avif_enc.js?v=001c33d5b3").then((m) => m.default({ noInitialRun: true, locateFile: () => own("../vendor/avif/avif_enc.wasm") }));
  const lib = await avif,
    { data, width, height } = brush(c).getImageData(0, 0, c.width, c.height);
  const out = lib.encode(new Uint8Array(data.buffer), width, height, { quality, qualityAlpha: -1, denoiseLevel: 0, tileColsLog2: 0, tileRowsLog2: 0, speed: width * height > 4e6 ? 9 : 7, subsample: 1, chromaDeltaQ: false, sharpness: 0, tune: 0, enableSharpYUV: false, bitDepth: 8, lossless: false });
  if (!out) throw Error("AVIF could not hold this picture.");
  return new Uint8Array(out);
}
// A PNG with a palette instead of full color. Usually a third of the size.
export async function smallPng(c, colors = 256, dither = true) {
  const { quantize } = await import("../vendor/gifenc.esm.js?v=2fbbf4693d"),
    { zlibSync } = await import("../vendor/fflate.js?v=a3a0a0275d");
  const { width: w, height: h } = c,
    data = brush(c).getImageData(0, 0, w, h).data;
  const table = quantize(data, colors, { format: "rgba4444", oneBitAlpha: false });
  const index = nearest(data, w, h, table, dither);
  const lines = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y++) lines.set(index.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);
  const chunk = (name, body) => {
    const out = new Uint8Array(12 + body.length),
      v = new DataView(out.buffer);
    v.setUint32(0, body.length);
    for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i);
    out.set(body, 8);
    v.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
    return out;
  };
  const head = new Uint8Array(13),
    v = new DataView(head.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  head[8] = 8;
  head[9] = 3;
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("PLTE", Uint8Array.from(table.flatMap((t) => t.slice(0, 3)))), chunk("tRNS", Uint8Array.from(table.map((t) => t[3] ?? 255))), chunk("IDAT", zlibSync(lines, { level: 9 })), chunk("IEND", new Uint8Array())], { type: "image/png" });
}
let crcs;
export function crc32(d) {
  crcs ||= Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  let c = -1;
  for (let i = 0; i < d.length; i++) c = crcs[(c ^ d[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
// Matches each pixel to a color list, passing the error on to its neighbours.
export function nearest(data, w, h, table, dither) {
  const index = new Uint8Array(w * h),
    memo = new Map(),
    flat = table.map((t) => [t[0], t[1], t[2], t[3] ?? 255]);
  const err = [new Float32Array((w + 2) * 3), new Float32Array((w + 2) * 3)];
  for (let y = 0; y < h; y++) {
    const now = err[y & 1],
      next = err[1 - (y & 1)].fill(0);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        e = (x + 1) * 3,
        a = data[i + 3];
      const r = clamp(data[i] + now[e], 0, 255),
        g = clamp(data[i + 1] + now[e + 1], 0, 255),
        b = clamp(data[i + 2] + now[e + 2], 0, 255);
      const key = ((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | (a >> 2);
      let k = memo.get(key);
      if (k === undefined) {
        let best = Infinity;
        for (let j = 0; j < flat.length; j++) {
          const t = flat[j],
            far = (t[0] - r) ** 2 * 0.9 + (t[1] - g) ** 2 * 1.4 + (t[2] - b) ** 2 * 0.7 + (t[3] - a) ** 2 * 1.6;
          if (far < best) (best = far), (k = j);
        }
        memo.set(key, k);
      }
      index[y * w + x] = k;
      if (!dither || a < 8) continue;
      const t = flat[k],
        off = [r - t[0], g - t[1], b - t[2]];
      for (let c = 0; c < 3; c++) {
        const v = off[c] * 0.85;
        now[e + 3 + c] += (v * 7) / 16;
        next[e - 3 + c] += (v * 3) / 16;
        next[e + c] += (v * 5) / 16;
        next[e + 3 + c] += v / 16;
      }
    }
  }
  return index;
}
const flatten = (c, color = "#ffffff") => {
  const out = canvas(c.width, c.height),
    g = brush(out);
  g.fillStyle = color;
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(c, 0, 0);
  return out;
};
export async function encode(c, type, o = {}, ctx = quiet) {
  const q = (o.quality ?? 85) / 100;
  if (type === "jpeg") type = "jpg";
  if (type === "png") return o.colors && o.colors < 257 ? smallPng(c, o.colors) : toBlob(c, "png");
  if (type === "jpg") return toBlob(flatten(c, o.matte), "jpeg", q);
  if (type === "webp") return toBlob(c, "webp", o.lossless ? 1 : q);
  if (type === "avif") return toAvif(c, Math.round(q * 85));
  if (type === "bmp") return bmp(flatten(c, o.matte));
  if (type === "ico") return icon(c);
  if (type === "tiff") {
    const UTIF = await script(own("../vendor/small/utif.js"), "UTIF");
    return new Uint8Array(UTIF.encodeImage(brush(c).getImageData(0, 0, c.width, c.height).data.buffer, c.width, c.height));
  }
  if (type === "pdf") {
    const doc = await PDFLib.PDFDocument.create(),
      image = await doc.embedPng(await bytes(await toBlob(c, "png")));
    doc.addPage([c.width * 0.75, c.height * 0.75]).drawImage(image, { x: 0, y: 0, width: c.width * 0.75, height: c.height * 0.75 });
    return doc.save();
  }
  if (type === "svg") return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${c.width} ${c.height}" width="${c.width}" height="${c.height}"><image width="${c.width}" height="${c.height}" href="${await dataUrl(await toBlob(c, "png"))}"/></svg>`;
  const { ff } = await import("./ff.js?v=98543b82ef");
  const png = await bytes(await toBlob(/^(ppm|pcx|xbm)$/.test(type) ? flatten(c) : c, "png"));
  const extra = { gif: ["-filter_complex", "split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=sierra2_4a"], jp2: ["-c:v", "jpeg2000", "-format", "jp2"], tga: ["-c:v", "targa"] }[type] || [];
  const [out] = await ff({ "p.png": png }, ["-i", "p.png", ...extra, "-frames:v", 1, "o." + type], "o." + type, ctx);
  return out.data;
}
export const dataUrl = (blob) => new Promise((ok) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.readAsDataURL(blob);
});

/* ---------- reshaping ---------- */
export function crop(c, o) {
  const b = o.box || { x: 0, y: 0, w: 1, h: 1 };
  const x = Math.round(b.x * c.width),
    y = Math.round(b.y * c.height),
    out = canvas(Math.max(1, Math.round(b.w * c.width)), Math.max(1, Math.round(b.h * c.height)));
  brush(out).drawImage(c, -x, -y);
  return out;
}
export function resize(c, o, k = 1) {
  let w, h;
  if (o.by === "percent") [w, h] = [(c.width * o.percent) / 100, (c.height * o.percent) / 100];
  else if (o.by === "long") {
    const s = (o.side * k) / Math.max(c.width, c.height);
    [w, h] = [c.width * s, c.height * s];
  } else {
    w = +o.width * k || (o.height ? (c.width * o.height * k) / c.height : c.width);
    h = +o.height * k || (c.height * w) / c.width;
    if (o.width && o.height && o.fit !== "stretch") {
      const W = Math.round(w),
        H = Math.round(h),
        s = Math[o.fit === "fill" ? "max" : "min"](W / c.width, H / c.height);
      if (o.fit === "inside") [w, h] = [c.width * s, c.height * s];
      else {
        const out = canvas(W, H),
          g = brush(out),
          part = scaled(c, c.width * s, c.height * s, !o.pixels);
        if (o.fit === "pad" && o.color !== "clear") {
          g.fillStyle = o.color || "#ffffff";
          g.fillRect(0, 0, W, H);
        }
        g.drawImage(part, (W - part.width) / 2, (H - part.height) / 2);
        return out;
      }
    }
  }
  if (o.never && (w > c.width || h > c.height)) return c;
  if (w * h > 1.2e8) throw Error("That would be " + Math.round(w) + " × " + Math.round(h) + ". Choose a smaller size.");
  return scaled(c, w, h, !o.pixels);
}
export function turn(c, o) {
  const a = (((+o.angle || 0) + (+o.fine || 0)) * Math.PI) / 180,
    cos = Math.abs(Math.cos(a)),
    sin = Math.abs(Math.sin(a));
  let w = c.width * cos + c.height * sin,
    h = c.width * sin + c.height * cos;
  if (o.fine && o.trim !== false) {
    // The largest upright rectangle that fits inside the turned picture.
    const long = Math.max(c.width, c.height),
      short = Math.min(c.width, c.height),
      f = (Math.abs(+o.fine) * Math.PI) / 180,
      s = Math.sin(f),
      q = Math.cos(f);
    let [a1, b1] = short <= 2 * s * q * long ? [short / 2 / s, short / 2 / q] : [(long * q - short * s) / (q * q - s * s), (short * q - long * s) / (q * q - s * s)];
    const wide = c.width >= c.height !== (+o.angle || 0) % 180 > 0;
    [w, h] = wide ? [a1, b1] : [b1, a1];
  }
  const out = canvas(w, h),
    g = brush(out);
  if (o.color && o.color !== "clear") {
    g.fillStyle = o.color;
    g.fillRect(0, 0, w, h);
  }
  g.translate(out.width / 2, out.height / 2);
  g.rotate(a);
  g.scale(o.flip === "h" || o.flip === "both" ? -1 : 1, o.flip === "v" || o.flip === "both" ? -1 : 1);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return out;
}
export function round(c, o) {
  const side = o.circle ? Math.min(c.width, c.height) : 0,
    out = side ? canvas(side, side) : canvas(c.width, c.height),
    g = brush(out);
  g.beginPath();
  g.roundRect(0, 0, out.width, out.height, side ? side / 2 : (Math.min(c.width, c.height) * o.radius) / 100);
  g.clip();
  g.drawImage(c, (out.width - c.width) / 2, (out.height - c.height) / 2);
  return out;
}
export function border(c, o, k = 1) {
  const s = (Math.min(c.width, c.height) * o.size) / 100,
    foot = o.polaroid ? s * 3 : s;
  const inner = o.radius ? round(c, { radius: o.radius }) : c;
  const out = canvas(c.width + s * 2, c.height + s + foot),
    g = brush(out);
  if (o.back !== "clear") {
    g.fillStyle = o.color;
    g.fillRect(0, 0, out.width, out.height);
  }
  if (o.shadow) {
    g.shadowColor = `rgb(0 0 0 / ${o.shadow}%)`;
    g.shadowBlur = s * 0.7;
    g.shadowOffsetY = s * 0.22;
  }
  g.drawImage(inner, s, s);
  return out;
}

/* ---------- color and light ---------- */
const each = (fn) => (c, o, k) => {
  const out = copy(c),
    g = brush(out),
    image = g.getImageData(0, 0, out.width, out.height);
  fn(image.data, o, out.width, out.height, k);
  g.putImageData(image, 0, 0);
  return out;
};
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const adjust = each((d, o) => {
  const v = (n) => (+o[n] || 0) / 100;
  const table = new Float32Array(256);
  const gain = 2 ** (v("exposure") * 2),
    contrast = v("contrast") >= 0 ? 1 + v("contrast") * 1.6 : 1 + v("contrast") * 0.85;
  for (let i = 0; i < 256; i++) {
    let x = (i / 255) * gain;
    x += v("shadows") * 0.45 * x * Math.max(0, 1 - x) ** 3 * 3 + v("lights") * 0.4 * Math.max(0, 1 - x) * x * x * x * 3;
    x = (x - 0.5) * contrast + 0.5 + v("brightness") * 0.4;
    if (v("fade") > 0) x = x * (1 - v("fade") * 0.35) + v("fade") * 0.16;
    if (o.gamma && +o.gamma !== 1) x = Math.max(0, x) ** (1 / o.gamma);
    table[i] = x * 255;
  }
  const sat = 1 + v("saturation"),
    vib = v("vibrance"),
    warm = v("warmth") * 38,
    tint = v("tint") * 30,
    a = ((+o.hue || 0) * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  for (let i = 0; i < d.length; i += 4) {
    let r = table[d[i]] + warm,
      g = table[d[i + 1]] - tint,
      b = table[d[i + 2]] - warm;
    const l = luma(r, g, b);
    let s = sat;
    if (vib) s += vib * (1 - (Math.max(r, g, b) - Math.min(r, g, b)) / 255);
    r = l + (r - l) * s;
    g = l + (g - l) * s;
    b = l + (b - l) * s;
    if (a) [r, g, b] = [
      (0.213 + cos * 0.787 - sin * 0.213) * r + (0.715 - cos * 0.715 - sin * 0.715) * g + (0.072 - cos * 0.072 + sin * 0.928) * b,
      (0.213 - cos * 0.213 + sin * 0.143) * r + (0.715 + cos * 0.285 + sin * 0.14) * g + (0.072 - cos * 0.072 - sin * 0.283) * b,
      (0.213 - cos * 0.213 - sin * 0.787) * r + (0.715 - cos * 0.715 + sin * 0.715) * g + (0.072 + cos * 0.928 + sin * 0.072) * b,
    ];
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
});
export const gray = each((d, o) => {
  const mix = (o.amount ?? 100) / 100,
    [r, g, b] = { eye: [0.2126, 0.7152, 0.0722], red: [0.8, 0.15, 0.05], green: [0.1, 0.8, 0.1], blue: [0.05, 0.15, 0.8], even: [1 / 3, 1 / 3, 1 / 3] }[o.look || "eye"];
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i] * r + d[i + 1] * g + d[i + 2] * b;
    for (let c = 0; c < 3; c++) d[i + c] += (l - d[i + c]) * mix;
  }
});
export const invert = each((d, o) => {
  for (let i = 0; i < d.length; i += 4) {
    if (o.keep) {
      // Light turns dark while colors keep their hue.
      const shift = 255 - Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
      for (let c = 0; c < 3; c++) d[i + c] += shift;
    } else for (let c = 0; c < 3; c++) d[i + c] = 255 - d[i + c];
  }
});
export const duotone = each((d, o) => {
  const stops = (o.colors?.length ? o.colors : ["#1b1035", "#f7b267"]).map(rgb);
  for (let i = 0; i < d.length; i += 4) {
    const at = (luma(d[i], d[i + 1], d[i + 2]) / 255) * (stops.length - 1),
      n = Math.min(stops.length - 2, Math.floor(at)),
      t = at - n;
    if (stops.length < 2) for (let c = 0; c < 3; c++) d[i + c] = (stops[0][c] * luma(d[i], d[i + 1], d[i + 2])) / 255;
    else for (let c = 0; c < 3; c++) d[i + c] = stops[n][c] + (stops[n + 1][c] - stops[n][c]) * t;
  }
});
export const threshold = each((d, o) => {
  const [on, off] = [rgb(o.light || "#ffffff"), rgb(o.dark || "#000000")];
  for (let i = 0; i < d.length; i += 4) {
    const t = luma(d[i], d[i + 1], d[i + 2]) > o.level * 2.55 ? on : off;
    for (let c = 0; c < 3; c++) d[i + c] = t[c];
  }
});
export const posterize = each((d, o) => {
  const n = o.steps - 1;
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = (Math.round((d[i + c] / 255) * n) / n) * 255;
});
// Leaves one color alone and fades the rest to gray.
export const splash = each((d, o) => {
  const [r, g, b] = rgb(o.color),
    hue = (r, g, b) => (Math.atan2(1.732 * (g - b), 2 * r - g - b) * 180) / Math.PI,
    want = hue(r, g, b);
  for (let i = 0; i < d.length; i += 4) {
    const l = luma(d[i], d[i + 1], d[i + 2]),
      far = Math.abs(((hue(d[i], d[i + 1], d[i + 2]) - want + 540) % 360) - 180),
      chroma = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
    const keep = clamp((o.reach - far) / 12 + 0.5, 0, 1) * clamp(chroma / 28, 0, 1);
    for (let c = 0; c < 3; c++) d[i + c] = l + (d[i + c] - l) * keep;
  }
});
export const swap = each((d, o) => {
  const a = rgb(o.from),
    b = rgb(o.to),
    near = o.reach * 4.42,
    soft = Math.max(2, near * 0.45);
  for (let i = 0; i < d.length; i += 4) {
    const t = clamp((near + soft - Math.hypot(d[i] - a[0], d[i + 1] - a[1], d[i + 2] - a[2])) / soft, 0, 1);
    for (let c = 0; c < 3; c++) d[i + c] += (o.shade ? b[c] - a[c] : b[c] - d[i + c]) * t;
  }
});
export const grain = each((d, o, w, h, k) => {
  // Film grain sits in the midtones and is laid down in clumps, not pixels.
  const size = Math.max(1, Math.round((o.size || 1) * (k || 1))),
    cols = Math.ceil(w / size),
    seed = new Float32Array(cols * Math.ceil(h / size)).map(() => (Math.random() + Math.random() + Math.random()) / 1.5 - 1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        l = luma(d[i], d[i + 1], d[i + 2]) / 255,
        n = seed[Math.floor(y / size) * cols + Math.floor(x / size)] * o.amount * 1.5 * (0.35 + 2.6 * l * (1 - l));
      for (let c = 0; c < 3; c++) d[i + c] += o.color ? n * (0.6 + 0.8 * Math.random()) : n;
    }
});
export const vignette = each((d, o, w, h) => {
  const [r, g, b] = rgb(o.color || "#000000"),
    start = 1 - o.reach / 100;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const far = Math.hypot((x / w) * 2 - 1, (y / h) * 2 - 1) / 1.414,
        t = clamp((far - start) / (1.001 - start), 0, 1),
        a = ((t * t * (3 - 2 * t)) * o.amount) / 100,
        i = (y * w + x) * 4;
      d[i] += (r - d[i]) * a;
      d[i + 1] += (g - d[i + 1]) * a;
      d[i + 2] += (b - d[i + 2]) * a;
    }
});
export const levels = each((d) => {
  // Stretch each channel to the full range, ignoring the odd stray pixel.
  for (let c = 0; c < 3; c++) {
    const count = new Uint32Array(256);
    for (let i = c; i < d.length; i += 4) count[d[i]]++;
    const cut = d.length / 4 / 250;
    let lo = 0,
      hi = 255;
    for (let n = 0; lo < 255 && (n += count[lo]) < cut; ) lo++;
    for (let n = 0; hi > 0 && (n += count[hi]) < cut; ) hi--;
    if (hi - lo < 8) continue;
    for (let i = c; i < d.length; i += 4) d[i] = ((d[i] - lo) * 255) / (hi - lo);
  }
});
export const shift = each((d, o, w, h, k) => {
  const from = d.slice(),
    by = Math.round((w * o.amount) / 1000),
    a = (o.angle * Math.PI) / 180,
    dx = Math.round(Math.cos(a) * by),
    dy = Math.round(Math.sin(a) * by);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      d[i] = from[(clamp(y - dy, 0, h - 1) * w + clamp(x - dx, 0, w - 1)) * 4];
      d[i + 2] = from[(clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1)) * 4 + 2];
    }
});
/* ---------- blur, sharpen, texture ---------- */
// Three box passes are close enough to a true Gaussian, at any radius.
export function soften(c, radius) {
  if (radius < 0.5) return copy(c);
  const small = radius > 12 ? 12 / radius : 1,
    from = small < 1 ? scaled(c, c.width * small, c.height * small) : copy(c),
    g = brush(from),
    { width: w, height: h } = from,
    image = g.getImageData(0, 0, w, h),
    r = Math.max(1, Math.round(radius * small * 0.6));
  let a = new Float32Array(image.data.length),
    b = new Float32Array(a.length);
  for (let i = 0; i < a.length; i += 4) {
    const t = image.data[i + 3] / 255;
    a[i] = image.data[i] * t;
    a[i + 1] = image.data[i + 1] * t;
    a[i + 2] = image.data[i + 2] * t;
    a[i + 3] = image.data[i + 3];
  }
  const pass = (from, to, n, m, step, jump) => {
    const inv = 1 / (2 * r + 1);
    for (let j = 0; j < m; j++)
      for (let ch = 0; ch < 4; ch++) {
        const base = j * jump + ch;
        let sum = 0;
        for (let q = -r; q <= r; q++) sum += from[base + clamp(q, 0, n - 1) * step];
        for (let i = 0; i < n; i++) {
          to[base + i * step] = sum * inv;
          sum += from[base + Math.min(n - 1, i + r + 1) * step] - from[base + Math.max(0, i - r) * step];
        }
      }
  };
  for (let n = 0; n < 3; n++) {
    pass(a, b, w, h, 4, w * 4);
    pass(b, a, h, w, w * 4, 4);
  }
  for (let i = 0; i < a.length; i += 4) {
    const t = a[i + 3] / 255 || 1;
    image.data[i] = a[i] / t;
    image.data[i + 1] = a[i + 1] / t;
    image.data[i + 2] = a[i + 2] / t;
    image.data[i + 3] = a[i + 3];
  }
  g.putImageData(image, 0, 0);
  return small < 1 ? scaled(from, c.width, c.height) : from;
}
export const blur = (c, o, k = 1) => soften(c, ((c.width / k) * k * o.amount) / 1000);
export function sharpen(c, o, k = 1) {
  const soft = brush(soften(c, Math.max(0.8, o.radius * k))).getImageData(0, 0, c.width, c.height).data;
  return each((d) => {
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] += ((d[i] - soft[i]) * o.amount) / 50;
  })(c);
}
// Keep the middle sharp and let the rest fall out of focus, like a miniature.
export function tilt(c, o) {
  const out = copy(c),
    g = brush(out),
    soft = soften(c, (c.width * o.amount) / 1200),
    mask = canvas(c.width, c.height),
    m = brush(mask),
    fade = o.shape === "round" ? m.createRadialGradient(c.width / 2, (c.height * o.at) / 100, 0, c.width / 2, (c.height * o.at) / 100, c.width * 0.75) : m.createLinearGradient(0, 0, 0, c.height);
  const at = o.shape === "round" ? 0 : o.at / 100,
    r = o.band / 200;
  if (o.shape !== "round") {
    fade.addColorStop(clamp(at - r - 0.18, 0, 1), "#000");
    fade.addColorStop(clamp(at - r, 0, 1), "#0000");
  }
  fade.addColorStop(clamp(at + r, 0, 1), "#0000");
  fade.addColorStop(clamp(at + r + 0.18, 0, 1), "#000");
  m.fillStyle = fade;
  m.fillRect(0, 0, c.width, c.height);
  m.globalCompositeOperation = "source-in";
  m.drawImage(soft, 0, 0);
  g.drawImage(mask, 0, 0);
  return out;
}
export function glow(c, o) {
  const out = copy(c),
    g = brush(out);
  g.globalCompositeOperation = "screen";
  g.globalAlpha = o.amount / 100;
  g.drawImage(soften(adjust(c, { contrast: 40, brightness: -15 }), (c.width * o.spread) / 900), 0, 0);
  return out;
}
export function pixelate(c, o, k = 1) {
  const n = Math.max(1, (o.size * k * (c.width / k)) / 1000);
  return scaled(scaled(c, c.width / n, c.height / n), c.width, c.height, false);
}
export function hide(c, o, k) {
  const out = copy(c),
    g = brush(out);
  for (const b of o.boxes || []) {
    const part = crop(c, { box: b }),
      x = Math.round(b.x * c.width),
      y = Math.round(b.y * c.height);
    if (o.how === "solid") {
      g.fillStyle = o.color;
      g.fillRect(x, y, part.width, part.height);
    } else {
      // Coarse enough that nothing underneath can be worked back out.
      const n = Math.max(6, Math.max(part.width, part.height) / 9),
        small = scaled(part, Math.max(2, part.width / n), Math.max(2, part.height / n));
      g.drawImage(scaled(small, part.width, part.height, o.how === "blur"), x, y);
    }
  }
  return out;
}
export function halftone(c, o, k = 1) {
  const step = Math.max(3, (c.width * o.size) / 1000),
    out = canvas(c.width, c.height),
    g = brush(out),
    small = scaled(c, c.width, c.height),
    d = brush(small).getImageData(0, 0, c.width, c.height).data,
    a = (o.angle * Math.PI) / 180;
  g.fillStyle = o.paper;
  g.fillRect(0, 0, c.width, c.height);
  const reach = Math.hypot(c.width, c.height) / 2;
  g.fillStyle = o.ink;
  for (let v = -reach; v < reach; v += step)
    for (let u = -reach; u < reach; u += step) {
      const x = c.width / 2 + u * Math.cos(a) - v * Math.sin(a),
        y = c.height / 2 + u * Math.sin(a) + v * Math.cos(a);
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue;
      const i = (Math.floor(y) * c.width + Math.floor(x)) * 4,
        dark = 1 - luma(d[i], d[i + 1], d[i + 2]) / 255;
      if (dark < 0.03) continue;
      if (o.color) g.fillStyle = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`;
      g.beginPath();
      g.arc(x, y, step * 0.72 * Math.sqrt(dark), 0, 7);
      g.fill();
    }
  return out;
}
export function dither(c, o, k = 1) {
  const s = Math.max(1, Math.round(o.dot * k)),
    small = scaled(c, c.width / s, c.height / s),
    g = brush(small),
    { width: w, height: h } = small,
    image = g.getImageData(0, 0, w, h),
    d = image.data,
    table = (o.colors?.length > 1 ? o.colors : ["#000000", "#ffffff"]).map(rgb);
  if (o.how === "grid") {
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let i = 0; i < w * h; i++) {
      const t = ((bayer[(Math.floor(i / w) % 4) * 4 + ((i % w) % 4)] + 0.5) / 16 - 0.5) * (300 / table.length);
      for (let c = 0; c < 3; c++) d[i * 4 + c] += t;
    }
  }
  const index = nearest(d, w, h, table, o.how !== "grid");
  index.forEach((n, i) => d.set(table[n], i * 4));
  g.putImageData(image, 0, 0);
  return scaled(small, c.width, c.height, false);
}
export function emboss(c, o) {
  const from = brush(copy(c)).getImageData(0, 0, c.width, c.height).data;
  return each((d, _, w, h) => {
    const at = (x, y) => {
      const i = (clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)) * 4;
      return luma(from[i], from[i + 1], from[i + 2]);
    };
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let v;
        if (o.kind === "edges" || o.kind === "sketch") {
          const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1),
            gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
          v = (Math.hypot(gx, gy) * o.amount) / 60;
          if (o.kind === "sketch") v = 255 - v;
        } else v = 128 + ((at(x - 1, y - 1) - at(x + 1, y + 1)) * o.amount) / 25;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
  })(c);
}
/* ---------- cutting out ---------- */
export function cutout(c, o, k = 1) {
  const out = copy(c),
    g = brush(out),
    { width: w, height: h } = out,
    image = g.getImageData(0, 0, w, h),
    d = image.data;
  const pick = o.auto !== false ? [0, w - 1, (h - 1) * w, h * w - 1].map((i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]) : [rgb(o.color)];
  const near = o.reach * 4.42,
    far = (i) => Math.min(...pick.map((p) => Math.hypot(d[i * 4] - p[0], d[i * 4 + 1] - p[1], d[i * 4 + 2] - p[2])));
  const mask = new Float32Array(w * h).fill(1);
  if (o.inside) for (let i = 0; i < w * h; i++) mask[i] = far(i) < near ? 0 : 1;
  else {
    // Only what the edge of the picture can reach is background.
    const queue = [],
      visit = (i) => {
        if (mask[i] === 1 && (d[i * 4 + 3] < 9 || far(i) < near)) {
          mask[i] = 0;
          queue.push(i);
        }
      };
    for (let x = 0; x < w; x++) visit(x), visit((h - 1) * w + x);
    for (let y = 0; y < h; y++) visit(y * w), visit(y * w + w - 1);
    while (queue.length) {
      const i = queue.pop(),
        x = i % w;
      if (x) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < w * (h - 1)) visit(i + w);
    }
  }
  const r = Math.round(o.soft * k);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let a = mask[i];
      if (a && r) {
        let sum = 0,
          n = 0;
        for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) (sum += mask[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)]), n++;
        a = clamp((sum / n) * 2 - 1, 0, 1);
      }
      d[i * 4 + 3] *= a;
    }
  g.putImageData(image, 0, 0);
  if (o.back !== "color") return o.snug ? snug(out) : out;
  return flatten(out, o.fill);
}
export function snug(c, o = {}) {
  const { width: w, height: h } = c,
    d = brush(copy(c)).getImageData(0, 0, w, h).data,
    first = [d[0], d[1], d[2], d[3]];
  const blank = (i) => d[i + 3] < 9 || (first[3] > 8 && Math.abs(d[i] - first[0]) + Math.abs(d[i + 1] - first[1]) + Math.abs(d[i + 2] - first[2]) < (o.reach ?? 6) * 7.6);
  let [l, t, r, b] = [w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (!blank((y * w + x) * 4)) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        if (y > b) b = y;
      }
  if (r < 0) return c;
  const p = Math.round((Math.max(r - l, b - t) * (o.margin || 0)) / 100),
    out = canvas(r - l + 1 + p * 2, b - t + 1 + p * 2),
    g = brush(out);
  if (first[3] > 8) {
    g.fillStyle = `rgb(${first.slice(0, 3)})`;
    g.fillRect(0, 0, out.width, out.height);
  }
  g.drawImage(c, l, t, r - l + 1, b - t + 1, p, p, r - l + 1, b - t + 1);
  return out;
}
export const fill = (c, o) => flatten(c, o.color);

/* ---------- words and marks ---------- */
const faces = { serif: '"Instrument Serif", Georgia, serif', sans: "Inter, Helvetica, Arial, sans-serif", heavy: 'Impact, "Arial Narrow Bold", "Haettenschweiler", sans-serif', mono: 'ui-monospace, "SFMono-Regular", Consolas, monospace' };
function wrap(g, text, width) {
  return text.split("\n").flatMap((line) => {
    const out = [""];
    for (const word of line.split(" ")) {
      const next = (out.at(-1) + " " + word).trim();
      if (out.at(-1) && g.measureText(next).width > width) out.push(word);
      else out[out.length - 1] = next;
    }
    return out;
  });
}
const spot = (place, w, h, bw, bh, gap) => [place.includes("left") ? gap : place.includes("right") ? w - bw - gap : (w - bw) / 2, place.includes("top") ? gap : place.includes("bottom") ? h - bh - gap : (h - bh) / 2];
export async function layer(w, h, o) {
  const c = canvas(w, h),
    g = brush(c);
  let mark;
  const gap = (Math.min(w, h) * (o.margin ?? 4)) / 100;
  if (o.logo?.[0]) {
    const image = await decode(o.logo[0]),
      k = (w * o.scale) / 100 / image.width;
    mark = scaled(image, image.width * k, image.height * k);
  } else {
    const text = (o.text || "").trim();
    if (!text) return c;
    const size = (w * o.scale) / 100,
      probe = brush(canvas(1, 1)),
      font = `${o.font === "sans" ? 600 : 400} ${size}px ${faces[o.font] || faces.sans}`;
    await document.fonts?.load(font).catch(() => {});
    probe.font = font;
    const rows = wrap(probe, text, w * 0.92),
      wide = Math.max(...rows.map((r) => probe.measureText(r).width)) + size * 0.4;
    mark = canvas(wide, rows.length * size * 1.14 + size * 0.3);
    const m = brush(mark);
    m.font = font;
    m.textBaseline = "top";
    m.textAlign = "center";
    m.lineJoin = "round";
    rows.forEach((r, i) => {
      const y = size * 0.12 + i * size * 1.14;
      if (o.outline) {
        m.strokeStyle = o.edge || "#000000";
        m.lineWidth = (size * o.outline) / 50;
        m.strokeText(r, wide / 2, y);
      }
      m.fillStyle = o.color || "#ffffff";
      m.fillText(r, wide / 2, y);
    });
  }
  g.globalAlpha = (o.opacity ?? 100) / 100;
  const turnBy = ((o.angle || 0) * Math.PI) / 180;
  if (o.place === "tile") {
    const reach = Math.hypot(w, h);
    g.translate(w / 2, h / 2);
    g.rotate(turnBy);
    for (let y = -reach; y < reach; y += mark.height * 2.4)
      for (let x = -reach + (Math.round(y / mark.height / 2.4) % 2 ? mark.width * 0.7 : 0); x < reach; x += mark.width * 1.4) g.drawImage(mark, x, y);
  } else {
    const [x, y] = spot(o.place || "center", w, h, mark.width, mark.height, gap);
    g.translate(x + mark.width / 2, y + mark.height / 2);
    g.rotate(turnBy);
    g.drawImage(mark, -mark.width / 2, -mark.height / 2);
  }
  return c;
}
export async function stamp(c, o) {
  const out = copy(c);
  brush(out).drawImage(await layer(c.width, c.height, o), 0, 0);
  return out;
}
export async function meme(c, o) {
  const out = copy(c),
    g = brush(out);
  for (const [text, place] of [[o.top, "top"], [o.bottom, "bottom"]]) if (text?.trim()) g.drawImage(await layer(c.width, c.height, { text: o.caps ? text.toUpperCase() : text, place, scale: o.scale, font: "heavy", outline: 7, color: "#ffffff", edge: "#000000", margin: 2 }), 0, 0);
  return out;
}

/* ---------- one job over many files ---------- */
export const outType = (file, o) => {
  if (o.out && o.out !== "same") return o.out;
  const e = ext(file);
  return { jpeg: "jpg", tif: "tiff" }[e] || (["png", "jpg", "webp", "avif", "gif", "bmp", "tiff"].includes(e) ? e : "png");
};
export async function edit(file, o, ctx, tool) {
  let c = await decode(file, { ctx });
  if (tool.paint) c = await tool.paint(copy(c), o, 1);
  else c = copy(c);
  let type = outType(file, o);
  if (tool.clear && ["jpg", "bmp"].includes(type)) type = "png";
  return { name: rename(file, type, tool.tail ?? "-" + tool.id.replace(/^image-/, "")), data: await encode(c, type, o, ctx) };
}
export async function convert(file, o, ctx) {
  let c = copy(await decode(file, { width: ext(file) === "svg" ? +o.width || 0 : 0, ctx }));
  if (o.width && c.width > o.width) c = scaled(c, o.width, (c.height * o.width) / c.width);
  if (o.out === "ico") return { name: rename(file, "ico"), data: await icon(c) };
  return { name: rename(file, o.out), data: await encode(c, o.out, o, ctx) };
}
export async function compress(file, o, ctx) {
  let c = copy(await decode(file, { ctx }));
  const type = outType(file, o);
  if (o.width && c.width > o.width) c = scaled(c, o.width, (c.height * o.width) / c.width);
  if (o.by === "size") {
    const want = o.kb * 1024,
      codec = ["jpg", "webp"].includes(type) ? type : "webp";
    let best,
      k = 1;
    for (let round = 0; round < 6 && !best; round++) {
      const now = k < 1 ? scaled(c, c.width * k, c.height * k) : c;
      let lo = 12,
        hi = 95;
      while (lo <= hi) {
        const q = (lo + hi) >> 1,
          blob = await encode(now, codec, { quality: q });
        if (blob.size <= want) (best = blob), (lo = q + 1);
        else hi = q - 1;
        ctx.progress((round + (hi - lo) / 90) / 6);
      }
      k *= 0.72;
    }
    if (!best) throw Error(file.name + " cannot get down to " + o.kb + " KB.");
    return { name: rename(file, codec, "-small"), data: best };
  }
  const data = await encode(c, type, type === "png" ? { colors: Math.max(8, Math.round((o.quality / 100) * 256)) } : o, ctx);
  // Never hand back something heavier than what came in.
  if (!o.width && type === ext(file).replace("jpeg", "jpg") && (data.size ?? data.length) >= file.size) return { name: file.name, data: file };
  return { name: rename(file, type, "-small"), data };
}
export async function collage(files, o, ctx) {
  if (files.length < 2) throw Error("Add at least two pictures.");
  const list = [];
  for (const f of files) list.push(await decode(f, { ctx }));
  const gap = +o.gap,
    max = 8000;
  const g0 = (c) => {
    const g = brush(c);
    if (o.back !== "clear") {
      g.fillStyle = o.color;
      g.fillRect(0, 0, c.width, c.height);
    }
    return g;
  };
  let c;
  const put = (g, image, x, y, w, h) => {
    const k = Math.max(w / image.width, h / image.height),
      cell = canvas(w, h);
    brush(cell).drawImage(scaled(image, image.width * k, image.height * k), (w - image.width * k) / 2, (h - image.height * k) / 2);
    g.drawImage(o.radius ? round(cell, { radius: o.radius }) : cell, x, y);
  };
  if (o.layout === "row" || o.layout === "column") {
    const row = o.layout === "row",
      side = Math.min(...list.map((i) => (row ? i.height : i.width)), 4000),
      runs = list.map((i) => (row ? (i.width * side) / i.height : (i.height * side) / i.width));
    let k = 1;
    const total = runs.reduce((a, b) => a + b, 0) + gap * (list.length + 1);
    if (total > 16000) k = 16000 / total;
    c = row ? canvas(total * k, side * k + gap * 2) : canvas(side * k + gap * 2, total * k);
    const g = g0(c);
    let at = gap;
    list.forEach((image, i) => {
      put(g, image, row ? at : gap, row ? gap : at, row ? runs[i] * k : side * k, row ? side * k : runs[i] * k);
      at += runs[i] * k + gap;
    });
  } else if (o.layout === "masonry") {
    const cols = +o.across,
      w = Math.min(900, (max - gap) / cols - gap),
      tall = Array(cols).fill(gap),
      spots = list.map((image) => {
        const n = tall.indexOf(Math.min(...tall)),
          h = (image.height * w) / image.width,
          at = [gap + n * (w + gap), tall[n], w, h];
        tall[n] += h + gap;
        return at;
      });
    c = canvas(cols * (w + gap) + gap, Math.max(...tall));
    const g = g0(c);
    list.forEach((image, i) => put(g, image, ...spots[i]));
  } else {
    const cols = Math.min(+o.across, list.length),
      rows = Math.ceil(list.length / cols),
      w = Math.min(1000, (max - gap) / cols - gap),
      [a, b] = o.shape.split(":").map(Number),
      h = (w * b) / a;
    c = canvas(cols * (w + gap) + gap, rows * (h + gap) + gap);
    const g = g0(c);
    list.forEach((image, i) => put(g, image, gap + (i % cols) * (w + gap), gap + Math.floor(i / cols) * (h + gap), w, h));
  }
  return [{ name: "collage." + o.out, data: await encode(c, o.out, o, ctx) }];
}
export async function tiles(file, o, ctx) {
  const image = await decode(file, { ctx }),
    w = image.width / o.across,
    h = image.height / o.down,
    out = [];
  for (let y = 0; y < o.down; y++)
    for (let x = 0; x < o.across; x++) {
      const c = canvas(w, h);
      brush(c).drawImage(image, -Math.round(x * w), -Math.round(y * h));
      out.push({ name: rename(file, outType(file, o), "-" + (y * o.across + x + 1)), data: await encode(c, outType(file, o), o, ctx) });
    }
  return out;
}
export async function differ(files, o, ctx) {
  if (files.length !== 2) throw Error("Add exactly two pictures to compare.");
  const [a, b] = [copy(await decode(files[0])), await decode(files[1])];
  const fit = scaled(b, a.width, a.height),
    d = brush(fit).getImageData(0, 0, a.width, a.height).data;
  let changed = 0;
  const out = each((e) => {
    for (let i = 0; i < e.length; i += 4) {
      const far = Math.max(Math.abs(e[i] - d[i]), Math.abs(e[i + 1] - d[i + 1]), Math.abs(e[i + 2] - d[i + 2]), Math.abs(e[i + 3] - d[i + 3]));
      if (far > o.reach * 2.55) {
        changed++;
        [e[i], e[i + 1], e[i + 2], e[i + 3]] = [...rgb(o.color), 255];
      } else for (let c = 0; c < 3; c++) e[i + c] = 60 + e[i + c] * 0.2;
    }
  })(a);
  const part = ((100 * changed) / (a.width * a.height)).toFixed(2);
  return [{ name: "difference.png", data: await toBlob(out, "png"), note: part + "% of pixels differ" }];
}
export async function palette(file, o, ctx) {
  const { quantize } = await import("../vendor/gifenc.esm.js?v=2fbbf4693d");
  const image = await decode(file, { ctx }),
    small = scaled(image, 200, (200 * image.height) / image.width),
    d = brush(small).getImageData(0, 0, small.width, small.height).data;
  const table = quantize(d, o.count).map((t) => t.slice(0, 3));
  const hits = new Uint32Array(table.length);
  nearest(d, small.width, small.height, table, false).forEach((i) => hits[i]++);
  const list = table.map((t, i) => ({ hex: "#" + t.map((v) => v.toString(16).padStart(2, "0")).join(""), share: hits[i] / (d.length / 4), light: luma(...t) })).sort((a, b) => (o.sort === "light" ? a.light - b.light : b.share - a.share));
  const c = canvas(1600, 500),
    g = brush(c);
  let x = 0;
  list.forEach((p) => {
    const w = o.sort === "share" ? Math.max(60, p.share * 1600) : 1600 / list.length;
    g.fillStyle = p.hex;
    g.fillRect(x, 0, w + 1, 500);
    x += w;
  });
  const text = list.map((p) => p.hex.toUpperCase() + "  " + (p.share * 100).toFixed(1) + "%").join("\n");
  const css = ":root {\n" + list.map((p, i) => `  --color-${i + 1}: ${p.hex};`).join("\n") + "\n}";
  return [{ name: rename(file, "txt", "-palette"), data: text }, { name: rename(file, "png", "-palette"), data: await toBlob(c, "png") }, { name: rename(file, "css", "-palette"), data: css }];
}
export async function ascii(file, o, ctx) {
  const image = await decode(file, { ctx }),
    cols = +o.across,
    rows = Math.round((cols * image.height) / image.width / 2.05),
    small = scaled(image, cols, rows),
    d = brush(flatten(small, o.flip ? "#ffffff" : "#000000")).getImageData(0, 0, cols, rows).data;
  const ramp = { classic: " .:-=+*#%@", blocks: " ░▒▓█", fine: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$", home: " .,:;·/(){}ioar+tfx0%8#@" }[o.ramp];
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let line = "";
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4,
        l = luma(d[i], d[i + 1], d[i + 2]) / 255;
      line += ramp[Math.round((o.flip ? 1 - l : l) * (ramp.length - 1))];
    }
    lines.push(line.trimEnd());
  }
  const size = 16,
    c = canvas(cols * size * 0.6, rows * size * 1.23),
    g = brush(c);
  g.fillStyle = o.flip ? "#ffffff" : "#050505";
  g.fillRect(0, 0, c.width, c.height);
  g.font = size + "px ui-monospace, Consolas, monospace";
  g.textBaseline = "top";
  g.fillStyle = o.flip ? "#111111" : "#e6e6ea";
  lines.forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      if (o.color) {
        const i = (y * cols + x) * 4;
        g.fillStyle = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`;
      }
      g.fillText(line[x], x * size * 0.6, y * size * 1.23);
    }
  });
  return [{ name: rename(file, "png", "-ascii"), data: await toBlob(c, "png") }, { name: rename(file, "txt", "-ascii"), data: lines.join("\n") }];
}
export async function trace(file, o, ctx) {
  const tracer = await script(own("../vendor/small/imagetracer.js"), "ImageTracer");
  const image = await decode(file, { ctx }),
    k = Math.min(1, 1400 / Math.max(image.width, image.height)),
    c = scaled(image, image.width * k, image.height * k);
  ctx.progress(0.2, "Tracing shapes");
  await breathe();
  const svg = tracer.imagedataToSVG(brush(c).getImageData(0, 0, c.width, c.height), { numberofcolors: o.colors, ltres: o.smooth, qtres: o.smooth, pathomit: o.specks, colorsampling: 2, colorquantcycles: 4, blurradius: o.smooth > 1.5 ? 2 : 0, blurdelta: 24, roundcoords: 1, strokewidth: 0.6, viewbox: true, desc: false });
  return { name: rename(file, "svg", "-traced"), data: svg };
}
export async function iconPack(file, o, ctx) {
  const c = copy(await decode(file, { width: 1024, ctx })),
    back = o.back === "color" ? o.color : "",
    out = [];
  const add = async (name, size, fill = back) => out.push({ name, data: await toBlob(square(c, size, fill), "png") });
  if (o.kind === "site") {
    out.push({ name: "favicon.ico", data: await icon(c, [16, 32, 48]) });
    await add("favicon-16x16.png", 16);
    await add("favicon-32x32.png", 32);
    await add("apple-touch-icon.png", 180, back || "#ffffff");
    await add("icon-192.png", 192);
    await add("icon-512.png", 512);
    out.push({ name: "site.webmanifest", data: JSON.stringify({ name: o.name || "My site", icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })), display: "standalone" }, null, 2) });
    out.push({ name: "add-to-head.html", data: '<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" href="/favicon-32x32.png" sizes="32x32" type="image/png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">\n' });
  } else if (o.kind === "ios") for (const s of [20, 29, 40, 58, 60, 76, 80, 87, 120, 152, 167, 180, 1024]) await add(`AppIcon-${s}.png`, s, back || "#ffffff");
  else if (o.kind === "android") for (const [d, s] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192, play: 512 })) await add(`ic_launcher-${d}.png`, s);
  else for (const s of [16, 32, 48, 128]) await add(`icon${s}.png`, s);
  return out;
}
/* ---------- what a photo knows about itself ---------- */
export async function strip(file, o, ctx) {
  const d = await bytes(file),
    e = ext(file);
  // Cutting the notes out leaves the picture data untouched.
  if (d[0] === 0xff && d[1] === 0xd8) {
    const keep = [d.subarray(0, 2)];
    let i = 2,
      angle = 1;
    while (i < d.length && d[i] === 0xff && d[i + 1] !== 0xda) {
      const n = (d[i + 2] << 8) | d[i + 3],
        kind = d[i + 1];
      if (kind === 0xe1) angle = readExif(d.subarray(i + 4, i + 2 + n)).turn || angle;
      if (!((kind >= 0xe1 && kind <= 0xef && kind !== 0xee && kind !== 0xe2) || kind === 0xfe)) keep.push(d.subarray(i, i + 2 + n));
      i += 2 + n;
    }
    // Without its note a sideways photo would stay sideways, so turn it for real.
    if (angle === 1) return { name: rename(file, "jpg", "-clean"), data: new Blob([...keep, d.subarray(i)], { type: "image/jpeg" }) };
  } else if (e === "png") {
    const keep = [d.subarray(0, 8)],
      v = new DataView(d.buffer, d.byteOffset);
    for (let i = 8; i < d.length; ) {
      const n = v.getUint32(i) + 12,
        kind = String.fromCharCode(...d.subarray(i + 4, i + 8));
      if (!/^(tEXt|zTXt|iTXt|eXIf|tIME)$/.test(kind)) keep.push(d.subarray(i, i + n));
      i += n;
    }
    return { name: rename(file, "png", "-clean"), data: new Blob(keep, { type: "image/png" }) };
  }
  const type = outType(file, {});
  return { name: rename(file, type, "-clean"), data: await encode(copy(await decode(file, { ctx })), type, { quality: 95 }, ctx) };
}
function readExif(d) {
  if (String.fromCharCode(...d.subarray(0, 4)) !== "Exif") return {};
  const v = new DataView(d.buffer, d.byteOffset + 6, d.length - 6),
    le = v.getUint16(0) === 0x4949,
    out = {};
  const names = { 0x10f: "Camera maker", 0x110: "Camera", 0x131: "Software", 0x132: "Changed", 0x13b: "Artist", 0x8298: "Copyright", 0x829a: "Shutter", 0x829d: "Aperture", 0x8827: "ISO", 0x9003: "Taken", 0x920a: "Focal length", 0xa405: "Focal length (35 mm)", 0xa434: "Lens", 0x9204: "Exposure change", 0xa002: "Width", 0xa003: "Height", 0x9209: "Flash" };
  const value = (at) => {
    const type = v.getUint16(at + 2, le),
      n = v.getUint32(at + 4, le),
      size = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][type] || 1,
      p = size * n > 4 ? v.getUint32(at + 8, le) : at + 8;
    if (type === 2) return new TextDecoder().decode(new Uint8Array(v.buffer, v.byteOffset + p, n)).replace(/\0.*$/s, "").trim();
    const one = (i) => (type === 3 ? v.getUint16(p + i * 2, le) : type === 4 ? v.getUint32(p + i * 4, le) : type === 5 ? v.getUint32(p + i * 8, le) / (v.getUint32(p + i * 8 + 4, le) || 1) : type === 10 ? v.getInt32(p + i * 8, le) / (v.getInt32(p + i * 8 + 4, le) || 1) : v.getUint8(p + i));
    return n > 1 && n < 9 ? Array.from({ length: n }, (_, i) => one(i)) : one(0);
  };
  const walk = (at, gps) => {
    const n = v.getUint16(at, le),
      place = {};
    for (let i = 0; i < n; i++) {
      const e = at + 2 + i * 12,
        tag = v.getUint16(e, le);
      if (gps) place[tag] = value(e);
      else if (tag === 0x112) out.turn = value(e);
      else if (tag === 0x8769) walk(v.getUint32(e + 8, le));
      else if (tag === 0x8825) {
        const p = walk(v.getUint32(e + 8, le), true),
          deg = (a) => (a ? a[0] + a[1] / 60 + a[2] / 3600 : 0);
        if (p[2] && p[4]) out.Location = (deg(p[2]) * (p[1] === "S" ? -1 : 1)).toFixed(6) + ", " + (deg(p[4]) * (p[3] === "W" ? -1 : 1)).toFixed(6);
      } else if (names[tag]) out[names[tag]] = value(e);
    }
    return place;
  };
  try {
    walk(v.getUint32(4, le));
  } catch {}
  if (out.Shutter) out.Shutter = out.Shutter < 1 ? "1/" + Math.round(1 / out.Shutter) + " s" : out.Shutter + " s";
  if (out.Aperture) out.Aperture = "f/" + out.Aperture.toFixed(1);
  if (out["Focal length"]) out["Focal length"] = out["Focal length"].toFixed(0) + " mm";
  return out;
}
export async function about(file, o, ctx) {
  const d = await bytes(file),
    image = await decode(file, { ctx });
  let notes = {};
  for (let i = 0; i < Math.min(d.length, 3e5) - 6; i++)
    if (d[i] === 0x45 && d[i + 1] === 0x78 && d[i + 2] === 0x69 && d[i + 3] === 0x66 && !d[i + 4]) {
      notes = readExif(d.subarray(i));
      break;
    }
  const { turn: angle, ...rest } = notes;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a),
    g = gcd(image.width, image.height);
  const rows = { File: file.name, Size: (file.size / 1024).toFixed(1) + " KB", Pixels: `${image.width} × ${image.height} (${((image.width * image.height) / 1e6).toFixed(1)} MP)`, Shape: `${image.width / g}:${image.height / g}`, ...rest };
  return { name: rename(file, "txt", "-details"), data: Object.entries(rows).map(([k, v]) => k + ": " + v).join("\n") + (Object.keys(rest).length ? "" : "\n\nNo camera data in this file.") };
}
export async function encodeText(file, o) {
  const url = await dataUrl(file.type ? file : new Blob([file], { type: "image/" + ext(file).replace("jpg", "jpeg").replace("svg", "svg+xml") }));
  return { name: rename(file, "txt", "-base64"), data: { url, raw: url.split(",")[1], css: `background-image: url("${url}");`, html: `<img alt="" src="${url}">` }[o.as] };
}
export async function shapes(file, o) {
  // Drops editor leftovers and shortens numbers. Shapes stay as they were.
  const doc = new DOMParser().parseFromString(await file.text(), "image/svg+xml"),
    svg = doc.documentElement;
  if (svg.localName !== "svg") throw Error(file.name + " is not a valid SVG.");
  const walk = doc.createTreeWalker(svg, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_ELEMENT),
    gone = [];
  while (walk.nextNode()) {
    const n = walk.currentNode;
    if (n.nodeType === 8 || /^(metadata|sodipodi:|inkscape:)/.test(n.nodeName) || (n.localName === "title" && !o.titles)) gone.push(n);
    else
      for (const a of [...n.attributes]) {
        if (/^(inkscape|sodipodi|sketch|xmlns:(inkscape|sodipodi|sketch|dc|cc|rdf|svg)|data-name|xml:space)/.test(a.name)) n.removeAttribute(a.name);
        else if (/^(d|points|transform|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|viewBox|stroke-width|offset)$/.test(a.name)) n.setAttribute(a.name, a.value.replace(/-?\d*\.\d+(?:e-?\d+)?/gi, (v) => String(+(+v).toFixed(o.digits)).replace(/^(-?)0\./, "$1.")).replace(/\s+/g, " "));
      }
  }
  gone.forEach((n) => n.remove());
  const text = new XMLSerializer().serializeToString(svg).replace(/>\s+</g, "><").trim();
  return { name: rename(file, "svg", "-small"), data: text };
}
/* ---------- reading text and codes ---------- */
let reader;
export async function readText(image, ctx) {
  const T = await script(own("../vendor/ocr/tesseract.min.js"), "Tesseract");
  reader ||= T.createWorker("eng", 1, { workerPath: own("../vendor/ocr/worker.min.js"), corePath: own("../vendor/ocr").replace(/\?.*$/, ""), langPath: own("../vendor/ocr").replace(/\?.*$/, ""), workerBlobURL: false, logger: (m) => readText.seen?.(m) }).catch((e) => {
    reader = null;
    throw e;
  });
  readText.seen = (m) => m.progress && ctx.progress(m.progress, m.status === "recognizing text" ? "Reading" : "Getting the reader, once");
  const worker = await reader;
  // Small print reads better enlarged.
  const k = clamp(1800 / Math.max(image.width, image.height), 1, 3);
  return (await worker.recognize(flatten(k > 1 ? scaled(image, image.width * k, image.height * k) : copy(image)))).data.text;
}
export async function ocr(file, o, ctx) {
  const text = await readText(await decode(file, { ctx }), ctx);
  if (!text.trim()) throw Error("No readable text found in " + file.name + ".");
  return { name: rename(file, "txt"), data: text };
}
export async function scan(file, o, ctx) {
  const image = await decode(file, { ctx }),
    find = await script(own("../vendor/small/jsqr.js"), "jsQR");
  for (const side of [Math.min(1400, Math.max(image.width, image.height)), 700, 400]) {
    const k = side / Math.max(image.width, image.height),
      c = scaled(image, image.width * k, image.height * k),
      g = brush(flatten(c)),
      hit = find(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    if (hit?.data) return { name: rename(file, "txt"), data: hit.data };
  }
  throw Error("No QR code found in " + file.name + ".");
}
