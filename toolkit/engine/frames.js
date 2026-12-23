// Stills into motion and back. Frames are drawn on a canvas first, so the live
// preview and the saved file go through exactly the same steps.
import { ff } from "./ff.js?v=98543b82ef";
import { bytes, canvas, brush, ext, stem, toBlob, rgb, breathe } from "./kit.js?v=cb589a988e";
import { gifGraph, videoArgs, stills, paletteFile, probe } from "./media.js?v=3ba5e80763";
import { decode } from "./pixels.js?v=95cadbf5b6";

export const moving = (file) => /^(gif|webp|apng|mp4|m4v|mov|webm|mkv|avi)$/.test(ext(file));
// Opens a GIF, WebP, APNG or video as separate frames.
export async function explode(file, ctx, { fps = 0, most = 1500 } = {}) {
  const e = ext(file),
    type = { gif: "image/gif", webp: "image/webp", png: "image/png", apng: "image/png", avif: "image/avif" }[e];
  if (type && window.ImageDecoder && (await ImageDecoder.isTypeSupported(type))) {
    const decoder = new ImageDecoder({ data: await bytes(file), type, preferAnimation: true });
    try {
      await decoder.tracks.ready;
      await decoder.completed;
      const n = decoder.tracks.selectedTrack.frameCount;
      if (n > most) throw Error("That has " + n + " frames. This tool holds up to " + most + ".");
      const list = [];
      let c;
      for (let i = 0; i < n; i++) {
        const { image } = await decoder.decode({ frameIndex: i });
        c ||= canvas(image.displayWidth, image.displayHeight);
        const g = brush(c);
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(image, 0, 0);
        list.push({ wait: (image.duration || 100000) / 1e6, blob: await toBlob(c, "png") });
        image.close();
        ctx.progress(i / n, "Opening frames");
      }
      // The shortest wait is one beat; longer frames hold for several.
      const beat = Math.max(0.01, Math.min(...list.map((f) => f.wait)));
      return {
        fps: Math.round(100 / beat) / 100,
        frames: list.map((f, i) => ({ file: new File([f.blob], stem(file) + "-" + String(i + 1).padStart(3, "0") + ".png", { type: "image/png" }), hold: Math.max(1, Math.round(f.wait / beat)) })),
      };
    } finally {
      decoder.close();
    }
  }
  if (e === "webp") throw Error("This browser cannot open animated WebP frame by frame. Chrome, Edge and current Firefox can.");
  const info = await probe(file, ctx),
    rate = fps || Math.min(info.fps || 12, 30);
  if (info.length * rate > most) throw Error("That is " + Math.round(info.length * rate) + " frames. Trim it or lower the frame rate first; this tool holds up to " + most + ".");
  const name = "input." + e;
  const out = await ff({ [name]: file }, ["-i", name, "-vf", `fps=${rate}`, "f%05d.png"], ["f%05d"], ctx, { length: info.length, label: "Opening frames" });
  return { fps: rate, frames: out.map((f, i) => ({ file: new File([f.data], stem(file) + "-" + String(i + 1).padStart(3, "0") + ".png", { type: "image/png" }), hold: 1 })) };
}
// Clears one color, with a soft edge so outlines do not turn jagged.
export function keyOut(g, hex, reach, soft) {
  const { width, height } = g.canvas,
    image = g.getImageData(0, 0, width, height),
    d = image.data,
    [r, q, b] = rgb(hex);
  const near = (reach / 100) * 442,
    band = Math.max(1, (soft / 100) * 442);
  for (let i = 0; i < d.length; i += 4) {
    const far = Math.hypot(d[i] - r, d[i + 1] - q, d[i + 2] - b);
    if (far >= near + band) continue;
    const a = Math.max(0, (far - near) / band);
    if (a > 0) {
      // Take the backdrop's share back out of the half-covered pixels.
      d[i] = Math.max(0, Math.min(255, (d[i] - r * (1 - a)) / a));
      d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] - q * (1 - a)) / a));
      d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] - b * (1 - a)) / a));
    }
    d[i + 3] *= a;
  }
  g.putImageData(image, 0, 0);
}
export function frameSize(first, o, limit = 0) {
  let w = +o.width || first.width,
    h = +o.height || (o.width ? (first.height * o.width) / first.width : first.height);
  if (!o.width && o.height) w = (first.width * o.height) / first.height;
  const k = limit ? Math.min(1, limit / Math.max(w, h)) : 1;
  return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))];
}
const clear = (o) => o.back === "clear" && !["mp4", "jpg"].includes(o.out);
export function compose(g, image, o) {
  const { width: w, height: h } = g.canvas;
  const [a, b] = [w / image.width, h / image.height],
    kx = o.fit === "stretch" ? a : o.fit === "fill" ? Math.max(a, b) : Math.min(a, b),
    ky = o.fit === "stretch" ? b : kx;
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = !o.pixels;
  g.drawImage(image, (w - image.width * kx) / 2, (h - image.height * ky) / 2, image.width * kx, image.height * ky);
  if (o.key) keyOut(g, o.keyColor, o.reach, o.soft);
  if (!clear(o)) {
    g.globalCompositeOperation = "destination-over";
    g.fillStyle = o.back === "clear" ? "#ffffff" : o.color || "#ffffff";
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  }
}
export function order(list, o) {
  let out = [...list];
  if (o.order === "reverse") out.reverse();
  if (o.order === "boomerang") out = [...out, ...out.slice(1, -1).reverse()];
  return out;
}
// items: [{ file, hold }]
export async function make(items, o, ctx) {
  if (!items.length) throw Error("Add some frames first.");
  const first = await decode(items[0].file),
    [w, h] = frameSize(first, o);
  if (w * h * items.length > 9e8) throw Error("That is " + items.length + " frames at " + w + " × " + h + ". Set a smaller width so it fits in memory.");
  const c = canvas(w, h),
    g = brush(c),
    drawn = [];
  const steps = Math.max(0, Math.round(o.blend || 0));
  let before;
  for (const [i, item] of items.entries()) {
    if (ctx.stopped) throw Object.assign(Error("Stopped"), { stopped: true });
    ctx.progress((i / items.length) * 0.4, "Drawing frame " + (i + 1) + " of " + items.length);
    const image = i ? await decode(item.file) : first;
    compose(g, image, o);
    image.close?.();
    const whole = canvas(w, h);
    brush(whole).drawImage(c, 0, 0);
    if (steps && before)
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        g.clearRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = 1 - t;
        g.drawImage(before, 0, 0);
        g.globalAlpha = t;
        g.drawImage(whole, 0, 0);
        g.globalAlpha = 1;
        drawn.push({ blob: await toBlob(c, "png"), hold: 1 });
      }
    before = whole;
    drawn.push({ blob: await toBlob(whole, "png"), hold: item.hold || 1 });
    if (i % 8 === 0) await breathe();
  }
  const name = (o.name || stem(items[0].file).replace(/[-_ ]?\d+$/, "") || "frames") + (o.tail || "");
  if (o.out === "png") return drawn.map((f, i) => ({ name: name + "-" + String(i + 1).padStart(4, "0") + ".png", data: f.blob }));
  if (o.out === "sheet") return spriteSheet(drawn, w, h, o, name);
  const list = order(drawn.map((f) => ({ file: Object.assign(f.blob, {}), hold: f.hold })), o);
  const fps = +o.fps * (steps + 1);
  const src = await stills(list.map((f) => ({ ...f, file: new File([f.file], "x.png") })), fps, "f");
  const alpha = clear(o),
    quality = { ...o, alpha };
  const again = { gif: 1, webp: 1, apng: 1 }[o.out] ? 0 : Math.max(0, (+o.repeat || 1) - 1);
  const total = src.frames * (again + 1),
    chain = `fps=${fps}` + (again ? `,loop=${again}:${src.frames}:0` : "") + ",format=rgba";
  const inside = { progress: (p, l) => ctx.progress(0.4 + p * 0.6, l), onstop: ctx.onstop, get stopped() { return ctx.stopped; } };
  const save = o.out === "apng" ? "out.png" : "out." + o.out;
  let args;
  const files = { ...src.files };
  if (o.out === "gif") {
    const own = o.palette?.length;
    if (own) files["palette.png"] = await paletteFile(o.palette);
    args = [...src.args, ...(own ? ["-i", "palette.png"] : []), "-filter_complex", gifGraph(chain, quality, own), "-loop", o.loop === "once" ? -1 : o.loop > 1 ? o.loop - 1 : 0];
  } else if (o.out === "webp") args = [...src.args, "-vf", chain, "-c:v", "libwebp_anim", "-loop", o.loop === "once" ? 1 : +o.loop || 0, ...(o.lossless ? ["-lossless", 1] : ["-q:v", o.quality ?? 85])];
  else if (o.out === "apng") args = [...src.args, "-vf", chain, "-f", "apng", "-plays", o.loop === "once" ? 1 : +o.loop || 0];
  else args = [...src.args, "-vf", chain + ",scale=trunc(iw/2)*2:trunc(ih/2)*2", "-r", fps, ...videoArgs(o.out, { ...quality, careful: true }, { fps, width: w, height: h })];
  const [data] = await ff(files, [...args, "-frames:v", total, save], save, inside, { frames: total, label: "Encoding" });
  return [{ name: name + (o.out === "apng" ? ".png" : "." + o.out), data: data.data }];
}
async function spriteSheet(list, w, h, o, name) {
  const across = Math.min(list.length, +o.across || Math.ceil(Math.sqrt(list.length))),
    down = Math.ceil(list.length / across),
    gap = +o.gap || 0;
  const W = across * (w + gap) - gap,
    H = down * (h + gap) - gap;
  if (W > 16384 || H > 16384) throw Error("The sheet would be " + W + " × " + H + ". Use a smaller frame width.");
  const c = canvas(W, H),
    g = brush(c),
    map = [];
  for (const [i, f] of list.entries()) {
    const x = (i % across) * (w + gap),
      y = Math.floor(i / across) * (h + gap);
    g.drawImage(await createImageBitmap(f.blob), x, y);
    map.push({ frame: i, x, y, width: w, height: h, duration: Math.round((1000 * f.hold) / o.fps) });
  }
  return [
    { name: name + "-sheet.png", data: await toBlob(c, "png") },
    { name: name + "-sheet.json", data: JSON.stringify({ image: name + "-sheet.png", size: { width: W, height: H }, columns: across, rows: down, frames: map }, null, 2) },
  ];
}
export async function cutSheet(file, o, ctx) {
  const image = await decode(file),
    w = Math.floor((image.width - o.gap * (o.across - 1)) / o.across),
    h = Math.floor((image.height - o.gap * (o.down - 1)) / o.down);
  if (w < 1 || h < 1) throw Error("The picture is too small to cut that many ways.");
  const frames = [];
  const c = canvas(w, h),
    g = brush(c);
  for (let i = 0; i < Math.min(o.across * o.down, o.count || 1e9); i++) {
    g.clearRect(0, 0, w, h);
    g.drawImage(image, (i % o.across) * (w + o.gap), Math.floor(i / o.across) * (h + o.gap), w, h, 0, 0, w, h);
    frames.push({ file: new File([await toBlob(c, "png")], stem(file) + "-" + String(i + 1).padStart(3, "0") + ".png"), hold: 1 });
  }
  if (o.out === "png") return frames.map((f) => ({ name: f.file.name, data: f.file }));
  return make(frames, { ...o, name: stem(file), back: "clear" }, ctx);
}
