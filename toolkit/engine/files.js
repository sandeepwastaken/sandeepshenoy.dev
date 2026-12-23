// Archives, checksums, locks and other jobs on plain bytes.
import { bytes, ext, stem, rename, script } from "./kit.js?v=cb589a988e";
import { crc32 } from "./pixels.js?v=95cadbf5b6";

const own = (path) => new URL(path, import.meta.url).href;
const zlib = () => import("../vendor/fflate.js?v=a3a0a0275d");
const clean = (name) => name.split(/[\\/]/).filter((p) => p && p !== "." && p !== "..").join("/") || "file";
export const size = (n) => (n < 1024 ? n + " bytes" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(2) + " MB");

// ZIP, RAR, 7Z, TAR and their compressed cousins all open the same way.
export async function unpack(file, o, ctx) {
  const e = ext(file);
  if (["gz", "tgz", "zst"].includes(e) && !/\.t(ar\.)?gz$/i.test(file.name)) {
    const { gunzipSync } = await zlib();
    try {
      return [{ name: file.name.replace(/\.gz$/i, "") || "file", data: gunzipSync(await bytes(file)) }];
    } catch {}
  }
  const { Archive } = await import("../vendor/unpack/libarchive.js?v=72deb6b8bf");
  Archive.init({ getWorker: () => new Worker(own("../vendor/unpack/worker-bundle.js"), { type: "module" }) });
  let box;
  try {
    box = await Archive.open(file);
    if (await box.hasEncryptedData()) {
      if (!o.password) throw Error(file.name + " is locked. Type its password and run again.");
      await box.usePassword(o.password);
    }
    const out = [];
    const walk = (node, path) => {
      for (const [name, v] of Object.entries(node)) v instanceof File || v instanceof Blob ? out.push({ name: clean(path + name), data: v }) : walk(v, path + name + "/");
    };
    walk(await box.extractFiles(({ path }) => ctx.progress(0.5, path)), "");
    if (!out.length) throw Error(file.name + " is empty.");
    return out;
  } catch (error) {
    throw error?.message ? error : Error(file.name + " could not be opened as an archive.");
  } finally {
    box?.close?.();
  }
}
export function tarball(entries) {
  const parts = [],
    put = (head, at, text) => { for (let i = 0; i < text.length; i++) head[at + i] = text.charCodeAt(i); };
  for (const { name, data } of entries) {
    const head = new Uint8Array(512),
      path = unescape(encodeURIComponent(clean(name)));
    put(head, 0, path.slice(-100));
    if (path.length > 100) put(head, 345, path.slice(0, -100).slice(-155).replace(/\/$/, ""));
    put(head, 100, "0000644\0" + "0000000\0" + "0000000\0" + data.length.toString(8).padStart(11, "0") + "\0" + Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0" + "        0");
    put(head, 257, "ustar\x0000");
    put(head, 148, head.reduce((a, b) => a + b, 0).toString(8).padStart(6, "0") + "\0 ");
    parts.push(head, data, new Uint8Array((512 - (data.length % 512)) % 512));
  }
  return new Blob([...parts, new Uint8Array(1024)]);
}
export async function pack(files, o) {
  const list = [];
  for (const f of files) list.push({ name: f.webkitRelativePath || f.name, data: await bytes(f) });
  const name = (o.name || (files.length === 1 ? stem(files[0]) : "files")).replace(/[\\/]/g, "_");
  if (o.out === "zip") {
    const { zipSync } = await zlib(),
      map = Object.create(null);
    list.forEach(({ name, data }, i) => (map[map[clean(name)] ? i + "-" + clean(name) : clean(name)] = data));
    return [{ name: name + ".zip", data: zipSync(map, { level: +o.level }) }];
  }
  const tar = tarball(list);
  if (o.out === "tar") return [{ name: name + ".tar", data: tar }];
  const { gzipSync } = await zlib();
  return [{ name: name + ".tar.gz", data: gzipSync(await bytes(tar), { level: +o.level || 6 }) }];
}
export async function gzip(file) {
  const { gzipSync } = await zlib();
  return { name: file.name + ".gz", data: gzipSync(await bytes(file), { level: 9 }) };
}
/* ---------- checksums ---------- */
export function md5(d) {
  const s = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21],
    K = Uint32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32)),
    n = ((d.length + 8) >> 6) + 1,
    m = new Uint8Array(n * 64),
    v = new DataView(m.buffer);
  m.set(d);
  m[d.length] = 128;
  v.setUint32(n * 64 - 8, (d.length * 8) >>> 0, true);
  v.setUint32(n * 64 - 4, Math.floor(d.length / 2 ** 29), true);
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let at = 0; at < m.length; at += 64) {
    let [a, b, c, e] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) (f = (b & c) | (~b & e)), (g = i);
      else if (i < 32) (f = (e & b) | (~e & c)), (g = (5 * i + 1) % 16);
      else if (i < 48) (f = b ^ c ^ e), (g = (3 * i + 5) % 16);
      else (f = c ^ (b | ~e)), (g = (7 * i) % 16);
      f = (f + a + K[i] + v.getUint32(at + g * 4, true)) | 0;
      a = e;
      e = c;
      c = b;
      const r = s[(i >> 4) * 4 + (i % 4)];
      b = (b + ((f << r) | (f >>> (32 - r)))) | 0;
    }
    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + e) | 0;
  }
  const out = new DataView(new ArrayBuffer(16));
  [a0, b0, c0, d0].forEach((x, i) => out.setUint32(i * 4, x, true));
  return new Uint8Array(out.buffer);
}
export const hex = (d) => [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
export async function digest(kind, d) {
  if (kind === "MD5") return hex(md5(d));
  if (kind === "CRC-32") return crc32(d).toString(16).padStart(8, "0");
  return hex(await crypto.subtle.digest(kind, d));
}
export async function checksums(files, o, ctx) {
  const kinds = o.kind === "all" ? ["MD5", "SHA-1", "SHA-256", "SHA-512", "CRC-32"] : [o.kind],
    lines = [];
  for (const [i, f] of files.entries()) {
    ctx.progress(i / files.length, f.name);
    const d = await bytes(f);
    if (kinds.length > 1) lines.push(f.name);
    for (const k of kinds) lines.push(kinds.length > 1 ? "  " + k.padEnd(8) + (await digest(k, d)) : (await digest(k, d)) + "  " + f.name);
  }
  const want = (o.expect || "").trim().toLowerCase();
  const text = lines.join("\n");
  return [{ name: "checksums.txt", data: text, note: want ? (text.includes(want) ? "Matches the checksum you pasted" : "Does not match the checksum you pasted") : "" }];
}
/* ---------- locks ---------- */
const magic = new TextEncoder().encode("SSLOCK1\n");
async function key(password, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function lock(file, o) {
  if (!o.password) throw Error("Type a password first. It cannot be recovered later.");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    name = new TextEncoder().encode(file.name),
    data = await bytes(file),
    inner = new Uint8Array(2 + name.length + data.length);
  new DataView(inner.buffer).setUint16(0, name.length);
  inner.set(name, 2);
  inner.set(data, 2 + name.length);
  return { name: file.name + ".locked", data: new Blob([magic, salt, iv, await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(o.password, salt), inner)]) };
}
export async function open(file, o) {
  const d = await bytes(file);
  if (!magic.every((b, i) => d[i] === b)) throw Error(file.name + " was not locked with this toolkit.");
  let inner;
  try {
    inner = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d.slice(24, 36) }, await key(o.password || "", d.slice(8, 24)), d.slice(36)));
  } catch {
    throw Error("That password does not open " + file.name + ".");
  }
  const n = new DataView(inner.buffer).getUint16(0);
  return { name: new TextDecoder().decode(inner.subarray(2, 2 + n)).replace(/[\\/]/g, "_"), data: inner.slice(2 + n) };
}
/* ---------- names, pieces, contents ---------- */
export async function renameAll(files, o) {
  const seen = new Map();
  let list = [...files];
  if (o.sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (o.sort === "date") list.sort((a, b) => a.lastModified - b.lastModified);
  return list.map((f, i) => {
    const e = ext(f),
      day = new Date(f.lastModified),
      date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    let base = f.name.replace(/\.[^.]+$/, "");
    if (o.find) base = base.split(o.find).join(o.swap || "");
    base = (o.pattern || "{name}").replace(/\{name\}/g, base).replace(/\{n(?::(\d+))?\}/g, (_, w) => String(i + +o.start).padStart(+w || 1, "0")).replace(/\{date\}/g, date).replace(/[\\/:*?"<>|]/g, "_");
    if (o.letters === "lower") base = base.toLowerCase();
    if (o.letters === "upper") base = base.toUpperCase();
    if (o.letters === "dashes") base = base.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    let name = base + (e ? "." + (o.letters === "lower" || o.letters === "dashes" ? e.toLowerCase() : e) : "");
    const n = seen.get(name) || 0;
    seen.set(name, n + 1);
    if (n) name = base + "-" + (n + 1) + (e ? "." + e : "");
    return { name, data: f };
  });
}
export async function slice(file, o) {
  const each = o.by === "parts" ? Math.ceil(file.size / o.parts) : Math.round(o.megabytes * 1048576),
    n = Math.ceil(file.size / each);
  if (n < 2) throw Error("It already fits in one piece.");
  if (n > 999) throw Error("That would make " + n + " pieces. Use a larger size.");
  return Array.from({ length: n }, (_, i) => ({ name: file.name + "." + String(i + 1).padStart(3, "0"), data: file.slice(i * each, (i + 1) * each) }));
}
export async function glue(files) {
  if (files.length < 2) throw Error("Add every piece at once.");
  const list = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return [{ name: list[0].name.replace(/\.\d{2,4}$/, "") || "joined", data: new Blob(list) }];
}
export async function twins(files, o, ctx) {
  const groups = new Map();
  for (const [i, f] of files.entries()) {
    ctx.progress(i / files.length, f.name);
    const k = f.size + ":" + (await digest("SHA-256", await bytes(f)));
    groups.set(k, [...(groups.get(k) || []), f]);
  }
  const same = [...groups.values()].filter((g) => g.length > 1),
    spare = same.reduce((n, g) => n + g[0].size * (g.length - 1), 0);
  const text = same.length ? same.map((g) => size(g[0].size) + "\n" + g.map((f) => "  " + (f.webkitRelativePath || f.name)).join("\n")).join("\n\n") : "Every file is different.";
  const out = [{ name: "duplicates.txt", data: text, note: same.length ? same.length + " sets of twins, " + size(spare) + " to spare" : "No duplicates" }];
  if (o.keep && same.length) out.push(...[...groups.values()].map((g) => ({ name: g[0].name, data: g[0] })));
  return out;
}
const marks = [["89504e47", "PNG picture"], ["ffd8ff", "JPEG picture"], ["47494638", "GIF picture"], ["25504446", "PDF document"], ["504b0304", "ZIP archive (also Word, Excel, EPUB, APK)"], ["52617221", "RAR archive"], ["377abcaf", "7-Zip archive"], ["1f8b", "Gzip file"], ["425a68", "Bzip2 file"], ["fd377a58", "XZ file"], ["4f676753", "Ogg audio or video"], ["664c6143", "FLAC audio"], ["494433", "MP3 audio"], ["fff", "MP3 or AAC audio"], ["1a45dfa3", "WebM or Matroska video"], ["7f454c46", "Linux program"], ["4d5a", "Windows program"], ["cffaedfe", "Mac program"], ["cafebabe", "Mac or Java program"], ["00010000", "TrueType font"], ["4f54544f", "OpenType font"], ["774f4646", "WOFF font"], ["774f4632", "WOFF2 font"], ["38425053", "Photoshop document"], ["49492a00", "TIFF picture"], ["4d4d002a", "TIFF picture"], ["424d", "BMP picture"], ["0061736d", "WebAssembly module"], ["53514c69746520", "SQLite database"], ["d0cf11e0", "Older Microsoft Office document"], ["7b5c727466", "Rich text document"], ["3c3f786d6c", "XML document"]];
export async function identify(files) {
  const rows = [];
  for (const f of files) {
    const d = await bytes(f.slice(0, 64)),
      h = hex(d);
    let kind = marks.find(([m]) => h.startsWith(m))?.[1];
    if (h.startsWith("52494646")) kind = { 57454250: "WebP picture", 57415645: "WAV audio", 41564920: "AVI video" }[h.slice(16, 24)] || "RIFF file";
    if (h.slice(8, 16) === "66747970") kind = { heic: "HEIC photo", mif1: "HEIF photo", avif: "AVIF picture", "qt  ": "QuickTime video", "M4A ": "M4A audio" }[String.fromCharCode(...d.subarray(8, 12))] || "MP4 video";
    if (!kind) kind = d.every((b) => b > 8 && b !== 127) ? "Plain text" : "Unknown binary data";
    rows.push(f.name + "\n  " + kind + "\n  " + size(f.size) + "\n  Changed " + new Date(f.lastModified).toLocaleString() + "\n  First bytes: " + h.slice(0, 32).replace(/../g, "$& "));
  }
  return [{ name: "file-types.txt", data: rows.join("\n\n") }];
}
export async function dump(file, o) {
  const d = await bytes(file.slice(0, o.most * 1024)),
    lines = [];
  for (let i = 0; i < d.length; i += 16) {
    const row = d.subarray(i, i + 16);
    lines.push(i.toString(16).padStart(8, "0") + "  " + [...row].map((b) => b.toString(16).padStart(2, "0")).join(" ").padEnd(47) + "  " + [...row].map((b) => (b > 31 && b < 127 ? String.fromCharCode(b) : ".")).join(""));
  }
  if (file.size > d.length) lines.push("… " + size(file.size - d.length) + " more");
  return { name: file.name + ".hex.txt", data: lines.join("\n") };
}
export async function toBase64(file, o) {
  const url = await new Promise((r) => {
    const reader = new FileReader();
    reader.onload = () => r(reader.result);
    reader.readAsDataURL(file);
  });
  return { name: file.name + ".base64.txt", data: o.url ? url : url.split(",")[1] };
}
export async function fromBase64(file, o) {
  const text = (await file.text()).trim(),
    kind = text.match(/^data:([\w/+.-]+)/)?.[1];
  let raw;
  try {
    raw = atob(text.replace(/^data:[^,]*,/, "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    throw Error(file.name + " is not Base64 text.");
  }
  const d = Uint8Array.from(raw, (c) => c.charCodeAt(0)),
    h = hex(d.subarray(0, 4));
  const end = o.ext || { "image/svg+xml": "svg" }[kind] || kind?.split("/")[1]?.replace("jpeg", "jpg") || { 89504e47: "png", ffd8ffe0: "jpg", 25504446: "pdf", "504b0304": "zip", 47494638: "gif" }[h] || "bin";
  return { name: stem(file).replace(/\.base64$|-base64$/, "") + "." + end, data: d };
}
/* ---------- fonts ---------- */
const boot = {};
let packing = Promise.resolve();
async function woff2(name) {
  // Both libraries keep themselves in one global, so they start in turn, and
  // the name is handed back only once each is running.
  boot[name] ||= packing = packing.catch(() => {}).then(async () => {
    const before = window.Module,
      mine = (window.Module = {});
    try {
      await script(own("../vendor/fonts/" + name + "_binding.js"), "Module");
      for (let i = 0; !(mine.calledRun && mine[name]); i++) {
        if (i > 400) throw Error("The font packer did not start.");
        await new Promise((r) => setTimeout(r, 25));
      }
    } finally {
      window.Module = before;
    }
    // They look the global up again while they work.
    return (d) => {
      const before = window.Module;
      window.Module = mine;
      try {
        return mine[name](d);
      } finally {
        window.Module = before;
      }
    };
  });
  return boot[name];
}
const pad4 = (n) => (n + 3) & ~3;
export async function font(file, o) {
  const { zlibSync, unzlibSync } = await zlib();
  let d = await bytes(file);
  const h = hex(d.subarray(0, 4));
  if (h === "774f4632") {
    const lib = await woff2("decompress");
    d = lib(d);
    if (!d) throw Error(file.name + " could not be read as WOFF2.");
    d = new Uint8Array(d);
  } else if (h === "774f4646") {
    const v = new DataView(d.buffer, d.byteOffset),
      n = v.getUint16(12),
      list = Array.from({ length: n }, (_, i) => [0, 4, 8, 12, 16].map((k) => v.getUint32(44 + i * 20 + k)));
    const out = new Uint8Array(12 + n * 16 + list.reduce((s, t) => s + pad4(t[3]), 0)),
      w = new DataView(out.buffer),
      p = 2 ** Math.floor(Math.log2(n));
    w.setUint32(0, v.getUint32(4));
    [n, p * 16, Math.log2(p), n * 16 - p * 16].forEach((x, i) => w.setUint16(4 + i * 2, x));
    let at = 12 + n * 16;
    list.forEach(([tag, off, packed, full, sum], i) => {
      const raw = d.subarray(off, off + packed);
      out.set(packed < full ? unzlibSync(raw) : raw, at);
      [tag, sum, at, full].forEach((x, k) => w.setUint32(12 + i * 16 + k * 4, x));
      at += pad4(full);
    });
    d = out;
  } else if (!["00010000", "4f54544f", "74727565"].includes(h)) throw Error(file.name + " is not a TTF, OTF, WOFF or WOFF2 font.");
  if (o.out === "ttf") return { name: rename(file, hex(d.subarray(0, 4)) === "4f54544f" ? "otf" : "ttf"), data: d };
  if (o.out === "woff2") {
    const out = (await woff2("compress"))(d);
    if (!out) throw Error(file.name + " could not be packed.");
    return { name: rename(file, "woff2"), data: new Uint8Array(out) };
  }
  const v = new DataView(d.buffer, d.byteOffset),
    n = v.getUint16(4),
    parts = [],
    head = new Uint8Array(44 + n * 20),
    w = new DataView(head.buffer);
  let at = head.length,
    full = 12 + n * 16;
  for (let i = 0; i < n; i++) {
    const [tag, sum, off, len] = [0, 4, 8, 12].map((k) => v.getUint32(12 + i * 16 + k)),
      raw = d.subarray(off, off + len),
      z = zlibSync(raw, { level: 9 }),
      body = z.length < len ? z : raw,
      block = new Uint8Array(pad4(body.length));
    block.set(body);
    parts.push(block);
    [tag, at, body.length, len, sum].forEach((x, k) => w.setUint32(44 + i * 20 + k * 4, x));
    at += block.length;
    full += pad4(len);
  }
  w.setUint32(0, 0x774f4646);
  w.setUint32(4, v.getUint32(0));
  w.setUint32(8, at);
  w.setUint16(12, n);
  w.setUint32(16, full);
  w.setUint16(20, 1);
  return { name: rename(file, "woff"), data: new Blob([head, ...parts]) };
}
