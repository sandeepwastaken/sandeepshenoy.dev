// Small helpers every engine leans on.
export const bytes = async (d) => (d instanceof Uint8Array ? d : typeof d === "string" ? new TextEncoder().encode(d) : new Uint8Array(await new Blob([d]).arrayBuffer()));
export const stem = (file) => (file.name || file).split("/").pop().replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} ._()-]/gu, "_") || "file";
export const ext = (file) => ((file.name || file).match(/\.([^./]+)$/)?.[1] || "").toLowerCase();
export const pad = (i, n = 4) => String(i).padStart(n, "0");
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const breathe = () => new Promise((r) => setTimeout(r));
export const rename = (file, end, tail = "") => stem(file) + tail + "." + end;

const scripts = new Map();
// Libraries that only know how to put themselves on window.
export function script(href, name) {
  if (!scripts.has(href))
    scripts.set(
      href,
      new Promise((done, fail) => {
        const tag = document.createElement("script");
        tag.src = href;
        tag.onload = () => done(window[name]);
        tag.onerror = () => {
          scripts.delete(href);
          tag.remove();
          fail(Error("A part of this tool could not be downloaded. Check the connection and try again."));
        };
        document.head.append(tag);
      }),
    );
  return scripts.get(href);
}
// Reports how much of a large part has arrived, then hands over its bytes.
export async function download(href, total, seen) {
  const reply = await fetch(href);
  if (!reply.ok) throw Error("A part of this tool could not be downloaded. Check the connection and try again.");
  const reader = reply.body.getReader(),
    parts = [];
  let got = 0;
  for (let r; !(r = await reader.read()).done; ) {
    parts.push(r.value);
    got += r.value.length;
    seen?.(Math.min(1, got / total));
  }
  let blob = new Blob(parts);
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  // Some servers unpack .gz files on the way out, others leave them packed.
  if (head[0] === 0x1f && head[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  return blob.arrayBuffer();
}

export function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
export const brush = (c) => {
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  return g;
};
export async function toBlob(c, type, quality) {
  const blob = await new Promise((r) => c.toBlob(r, "image/" + type, quality));
  if (!blob || blob.type !== "image/" + type) throw Error("This browser cannot save " + type.toUpperCase() + " at that size. Try PNG or a smaller picture.");
  return blob;
}
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function seconds(t) {
  if (typeof t === "number") return t;
  const parts = String(t || 0).trim().split(":").map(Number);
  return parts.some(Number.isNaN) ? 0 : parts.reduce((a, b) => a * 60 + b, 0);
}
export const clock = (s) => {
  const m = Math.floor(s / 60);
  return (m >= 60 ? Math.floor(m / 60) + ":" + pad(m % 60, 2) : m) + ":" + pad(Math.floor(s % 60), 2);
};
