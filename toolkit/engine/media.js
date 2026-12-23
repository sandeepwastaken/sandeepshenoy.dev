// Everything FFmpeg does here comes down to one filter chain for the picture,
// one for the sound, and a container to put them in.
import { soften } from "./pixels.js?v=95cadbf5b6";
import { ff, probe, named } from "./ff.js?v=98543b82ef";
import { bytes, canvas, brush, ext, stem, rename, seconds, toBlob, rgb } from "./kit.js?v=cb589a988e";
export { probe };

const EVEN = "scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=bicubic,setsar=1";
// Vorbis refuses a set bitrate at some sample rates, so ask for its matching quality.
const vorbis = (kb) => (kb <= 128 ? kb / 32 : kb <= 256 ? 4 + (kb - 128) / 32 : 8 + (Math.min(kb, 500) - 256) / 122).toFixed(1);
export const sounds = ["mp3", "wav", "flac", "ogg", "opus", "m4a", "aac", "aiff", "ac3", "wma", "m4r", "caf", "au", "mka"];
export const movies = ["mp4", "webm", "mov", "mkv", "avi", "wmv", "flv", "mpg", "ogv", "m4v", "ts", "3gp"];
const loops = (o) => (o.loop === "once" ? -1 : o.loop > 1 ? o.loop - 1 : 0);

export function soundArgs(end, o = {}) {
  const rate = (o.kbps || 192) + "k",
    hz = +o.hz ? ["-ar", o.hz] : [],
    ch = +o.channels ? ["-ac", o.channels] : [];
  const depth = o.depth || "16";
  return [
    ...({
      mp3: ["-c:a", "libmp3lame", "-b:a", rate, "-id3v2_version", "3"],
      wav: ["-c:a", { 16: "pcm_s16le", 24: "pcm_s24le", 32: "pcm_f32le" }[depth]],
      flac: ["-c:a", "flac", "-compression_level", "8"],
      ogg: ["-c:a", "libvorbis", "-q:a", vorbis(o.kbps || 192)],
      opus: [...(+o.channels === 1 ? ["-c:a", "libopus"] : ["-strict", "-2", "-c:a", "opus"]), "-b:a", rate, "-ar", "48000"],
      m4a: ["-c:a", "aac", "-b:a", rate, "-movflags", "+faststart"],
      m4r: ["-c:a", "aac", "-b:a", rate, "-f", "ipod"],
      aac: ["-c:a", "aac", "-b:a", rate, "-f", "adts"],
      aiff: ["-c:a", "pcm_s16be", "-write_id3v2", "1"],
      ac3: ["-c:a", "ac3", "-b:a", rate],
      wma: ["-c:a", "wmav2", "-b:a", Math.min(320, o.kbps || 192) + "k"],
      caf: ["-c:a", "pcm_s16le"],
      au: ["-c:a", "pcm_s16be"],
      mka: ["-c:a", "aac", "-b:a", rate],
    }[end] || []),
    ...(end === "opus" ? [] : hz),
    ...ch,
  ];
}
// 100 looks untouched, 70 is hard to tell apart, 30 is visibly soft.
const crf = (q) => Math.round(41 - (q ?? 72) * 0.245);
function videoArgs(end, o, info) {
  const fps = info.fps || 30,
    area = (info.outWidth || info.width || 1280) * (info.outHeight || info.height || 720);
  const rate = Math.max(120, Math.round(((area * Math.min(fps, 60)) / 1000) * 0.115 * ((o.quality ?? 72) / 72) ** 2.4)) + "k";
  const sound = (codec, kb = 160) => ["-c:a", codec, "-b:a", (o.kbps || kb) + "k"];
  const h264 = ["-c:v", "libx264", "-preset", o.careful ? "medium" : "veryfast", "-crf", crf(o.quality), "-pix_fmt", "yuv420p"];
  return {
    mp4: [...h264, ...sound("aac"), "-movflags", "+faststart"],
    m4v: [...h264, ...sound("aac"), "-f", "mp4"],
    mov: o.alpha ? ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", ...sound("aac")] : [...h264, ...sound("aac")],
    mkv: [...h264, ...sound("aac")],
    ts: [...h264, ...sound("aac")],
    // Two passes are not worth the wait here; VP8 is the codec that keeps alpha.
    webm: ["-c:v", "libvpx", "-b:v", rate, "-crf", Math.round(34 - (o.quality ?? 72) * 0.28), "-deadline", "good", "-cpu-used", o.careful ? 2 : 5, "-auto-alt-ref", 0, "-pix_fmt", o.alpha ? "yuva420p" : "yuv420p", "-c:a", "libvorbis", "-q:a", vorbis(o.kbps || 160)],
    avi: ["-c:v", "mpeg4", "-q:v", Math.round(16 - (o.quality ?? 72) * 0.14), ...sound("libmp3lame")],
    wmv: ["-c:v", "wmv2", "-b:v", rate, ...sound("wmav2")],
    flv: ["-c:v", "flv", "-b:v", rate, ...sound("libmp3lame"), "-ar", 44100],
    mpg: ["-c:v", "mpeg2video", "-b:v", rate, "-maxrate", "9M", "-bufsize", "4M", ...sound("mp2", 192), "-ar", 48000, "-r", [24, 25, 30, 50, 60].reduce((a, b) => (Math.abs(b - fps) < Math.abs(a - fps) ? b : a))],
    ogv: ["-c:v", "libtheora", "-q:v", Math.round((o.quality ?? 72) / 11), "-c:a", "libvorbis", "-q:a", vorbis(o.kbps || 160)],
    "3gp": ["-c:v", "mpeg4", "-b:v", rate, ...sound("aac", 96), "-ar", 32000],
  }[end];
}
// GIF holds 256 colors at most. The palette is measured from the picture, or
// handed in as an exact list.
const dithers = { none: "none", soft: "sierra2_4a", detailed: "floyd_steinberg", pattern: "bayer:bayer_scale=2", coarse: "bayer:bayer_scale=0" };
function gifGraph(chain, o, own) {
  const use = "paletteuse=dither=" + (dithers[o.dither] || dithers.soft) + ":alpha_threshold=" + (o.edge ?? 128) + (o.scenes ? ":new=1" : "") + (o.alpha ? "" : ":diff_mode=rectangle");
  if (own) return `[0:v]${chain}[v];[v][1:v]${use}`;
  return `[0:v]${chain},split[a][b];[a]palettegen=max_colors=${Math.max(4, Math.min(256, o.colors || 256))}:reserve_transparent=1:stats_mode=${o.scenes ? "single" : "diff"}[p];[b][p]${use}`;
}
export async function paletteFile(colors) {
  const c = canvas(16, 16),
    g = brush(c);
  for (let i = 0; i < 255; i++) {
    g.fillStyle = colors[Math.min(i, colors.length - 1)];
    g.fillRect(i % 16, Math.floor(i / 16), 1, 1);
  }
  return bytes(await toBlob(c, "png"));
}
const isWebp = (file) => /^(webp|avif)$/.test(ext(file));
// FFmpeg cannot open animated WebP, so the browser unpacks those first.
async function source(file, ctx, tag = "input") {
  if (!isWebp(file)) {
    const name = named(file, tag);
    return { files: { [name]: file }, args: ["-i", name], info: { ...(await probe(file, ctx)) } };
  }
  const { explode } = await import("./frames.js?v=6126e2c342");
  const { frames, fps } = await explode(file, ctx);
  return stills(frames, fps, tag);
}
export async function stills(frames, fps, tag = "s") {
  const files = {};
  let list = "ffconcat version 1.0\n",
    total = 0,
    size;
  for (const [i, { file, hold = 1 }] of frames.entries()) {
    const name = tag + String(i).padStart(5, "0") + "." + (ext(file) || "png");
    files[name] = await bytes(file);
    size ||= await createImageBitmap(file);
    total += hold;
    list += `file '${name}'\nduration ${(hold / fps).toFixed(6)}\n`;
  }
  list += `file '${tag}${String(frames.length - 1).padStart(5, "0")}.${ext(frames.at(-1).file) || "png"}'\n`;
  files[tag + ".txt"] = await bytes(list);
  return {
    files,
    args: ["-f", "concat", "-safe", 0, "-i", tag + ".txt"],
    info: { length: total / fps, width: size.width, height: size.height, fps, video: true, audio: false, alpha: true, text: "" },
    chain: `fps=${fps}`,
    frames: total,
  };
}
// Which container a result goes in when the tool leaves it alone.
export function same(file, o) {
  if (o.out && o.out !== "same") return o.out;
  const e = ext(file);
  if (e === "gif") return "gif";
  if (e === "webp") return "webp";
  if (e === "png" || e === "apng") return "apng";
  if (movies.includes(e) || sounds.includes(e)) return e;
  return { m4v: "mp4", mpeg: "mpg", oga: "ogg", weba: "opus", aif: "aiff", mp2: "mp3", amr: "mp3" }[e] || (/^(m4b|alac)$/.test(e) ? "m4a" : "mp4");
}
const imagey = (end) => ["gif", "webp", "apng"].includes(end);

export async function render(file, o, ctx, { vf = "", af = "", pre = [], post = [], tail = "", end = same(file, o), length, extra = {}, extraArgs = [], graph, sound = true } = {}) {
  const src = await source(file, ctx);
  const { info } = src;
  const name = rename(file, end === "apng" ? "png" : end, tail);
  const out = "out." + (end === "apng" ? "png" : end);
  const seen = length ?? info.length;
  const options = { length: seen, label: ctx.label };
  const files = { ...src.files, ...extra };
  if (sounds.includes(end)) {
    if (!info.audio) throw Error(file.name + " has no sound in it.");
    const cover = /^(mp3|m4a|flac)$/.test(end) && info.video && /attached pic/.test(info.text) && !af;
    const [data] = await ff(files, [...pre, ...src.args, "-map", "0:a:0", ...(cover ? ["-map", "0:v:0", "-c:v", "copy", "-disposition:v", "attached_pic"] : ["-vn"]), ...(af ? ["-af", af] : []), ...soundArgs(end, o), ...post, out], out, ctx, options);
    return { name, data: data.data };
  }
  if (!info.video) throw Error(file.name + " has no picture in it.");
  const chain = [src.chain, vf].filter(Boolean).join(",") || "null";
  let args;
  if (end === "gif") {
    const own = o.palette?.length;
    if (own) files["palette.png"] = await paletteFile(o.palette);
    args = [...pre, ...src.args, ...(own ? ["-i", "palette.png"] : []), ...extraArgs, "-filter_complex", graph ? graph(chain) : gifGraph(chain, o, own), "-loop", loops(o), ...post, out];
  } else if (end === "webp") args = [...pre, ...src.args, "-vf", chain + ",format=rgba", "-c:v", "libwebp_anim", "-loop", Math.max(0, loops(o)), "-q:v", o.quality ?? 80, "-compression_level", 4, "-an", ...post, out];
  else if (end === "apng") args = [...pre, ...src.args, "-vf", chain + ",format=rgba", "-f", "apng", "-plays", o.loop === "once" ? 1 : +o.loop || 0, ...post, out];
  else {
    const keepsAlpha = o.alpha && /^(webm|mov)$/.test(end);
    args = [
      ...pre, ...src.args, ...extraArgs,
      ...(graph ? ["-filter_complex", graph(chain + "," + EVEN) + "[v]", "-map", "[v]"] : ["-vf", chain + "," + EVEN, "-map", "0:v:0"]),
      ...(sound && info.audio && !o.mute ? ["-map", "0:a:0", ...(af ? ["-af", af] : [])] : ["-an"]),
      ...videoArgs(end, { ...o, alpha: keepsAlpha }, info), ...post, out,
    ];
  }
  const [data] = await ff(files, args, out, ctx, options);
  return { name, data: data.data };
}
// Catalog entries carry their own filters.
export async function filter(file, o, ctx, tool) {
  const info = isWebp(file) ? { ...(await source(file, ctx)).info } : await probe(file, ctx);
  const call = (f) => (typeof f === "function" ? f(o, info) : f);
  const size = call(tool.size);
  const { from = 0, to } = o.span || {};
  const cut = o.span && (from > 0.01 || (to && to < info.length - 0.01));
  const length = cut ? (to || info.length) - from : info.length;
  return render(file, { ...o, ...(size && {}) }, ctx, {
    vf: call(tool.vf) || "",
    af: call(tool.af) || "",
    pre: [...(cut ? ["-ss", from.toFixed(3), "-t", length.toFixed(3)] : []), ...(call(tool.pre) || [])],
    post: call(tool.post) || [],
    end: call(tool.end) || same(file, o),
    tail: tool.tail ?? "-" + tool.id.replace(/^(video|audio|gif|sound)-/, ""),
    length: (call(tool.length) ?? 1) * length,
    sound: tool.sound !== false,
  });
}

/* ---------- jobs that need more than one filter chain ---------- */
export async function trim(file, o, ctx) {
  const info = await probe(file, ctx),
    end = same(file, o),
    { from = 0, to = 0 } = o.span || {};
  if (o.exact || imagey(end) || end !== ext(file)) return filter(file, o, ctx, { id: "trimmed" });
  const name = named(file),
    out = "out." + end;
  const [data] = await ff({ [name]: file }, ["-ss", from, "-i", name, "-t", (to || info.length) - from, "-c", "copy", "-avoid_negative_ts", "make_zero", out], out, ctx);
  return { name: rename(file, end, "-trimmed"), data: data.data };
}
export async function target(file, o, ctx) {
  const info = await probe(file, ctx);
  // Leave a little for the container and for overshoot.
  const kb = (o.megabytes * 8192 * 0.93) / Math.max(0.5, info.length),
    sound = info.audio ? Math.min(128, Math.max(32, kb * 0.12)) : 0,
    picture = Math.floor(kb - sound);
  if (picture < 40) throw Error("At " + Math.round(info.length) + " seconds, " + o.megabytes + " MB is too small to hold a picture. Try a larger size or trim it first.");
  // Fewer pixels look better than starved ones.
  const area = (picture * 1000) / Math.min(info.fps || 30, 30) / 0.055,
    k = Math.min(1, Math.sqrt(area / (info.width * info.height)));
  const src = named(file),
    base = ["-i", src, "-vf", `scale=trunc(iw*${k.toFixed(4)}/2)*2:-2:flags=lanczos${info.fps > 31 && k < 0.8 ? ",fps=30" : ""}`, "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-b:v", picture + "k"];
  const [data] = await ff(
    { [src]: file },
    [
      [...base, "-pass", 1, "-an", "-f", "null", "-"],
      [...base, "-pass", 2, "-maxrate", Math.round(picture * 1.6) + "k", "-bufsize", picture * 2 + "k", ...(info.audio ? ["-c:a", "aac", "-b:a", Math.round(sound) + "k"] : ["-an"]), "-movflags", "+faststart", "out.mp4"],
    ],
    "out.mp4",
    ctx,
    { length: info.length },
  );
  return { name: rename(file, "mp4", "-small"), data: data.data };
}
const fitted = (w, h, how, color) =>
  how === "fill"
    ? `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`
    : how === "stretch"
      ? `scale=${w}:${h},setsar=1`
      : `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=${(color || "#000000").replace("#", "0x")},setsar=1`;
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
export async function join(files, o, ctx) {
  if (files.length < 2) throw Error("Add at least two files to join.");
  const infos = [];
  for (const f of files) infos.push(await probe(f, ctx));
  const inputs = Object.fromEntries(files.map((f, i) => [named(f, "n" + i), f]));
  const args = files.flatMap((f, i) => ["-i", named(f, "n" + i)]);
  const pictures = infos.every((i) => i.video && !/attached pic/.test(i.text)) && !sounds.includes(o.out);
  const fade = +o.fade || 0;
  if (infos.some((i) => i.length < fade * 2 + 0.05)) throw Error("One of these is too short for a " + fade + " second crossfade.");
  let graph = "",
    total = infos.reduce((n, i) => n + i.length, 0) - fade * (files.length - 1);
  if (!pictures) {
    if (infos.some((i) => !i.audio)) throw Error("Every file needs sound to be joined as audio.");
    const end = sounds.includes(o.out) ? o.out : same(files[0], o);
    files.forEach((_, i) => (graph += `[${i}:a:0]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}];`));
    if (fade) {
      let last = "a0";
      for (let i = 1; i < files.length; i++) graph += `[${last}][a${i}]acrossfade=d=${fade}[${(last = "x" + i)}];`;
      graph = graph.slice(0, -1).replace(/\[x\d+\]$/, "[a]");
    } else graph += files.map((_, i) => `[a${i}]`).join("") + `concat=n=${files.length}:v=0:a=1[a]`;
    const [data] = await ff(inputs, [...args, "-filter_complex", graph, "-map", "[a]", ...soundArgs(end, o), "out." + end], "out." + end, ctx, { length: total });
    return [{ name: "joined." + end, data: data.data }];
  }
  const w = even(infos[0].width),
    h = even(infos[0].height),
    fps = Math.min(60, infos[0].fps || 30),
    end = same(files[0], o);
  const sound = infos.some((i) => i.audio) && !imagey(end);
  infos.forEach((info, i) => {
    graph += `[${i}:v:0]${fitted(w, h, o.fit)},fps=${fps},format=yuv420p,settb=AVTB[v${i}];`;
    if (sound) graph += info.audio ? `[${i}:a:0]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:${info.length}[a${i}];` : `anullsrc=r=44100:cl=stereo,atrim=0:${info.length}[a${i}];`;
  });
  if (fade) {
    let last = "v0",
      at = 0;
    for (let i = 1; i < files.length; i++) {
      at += infos[i - 1].length - fade;
      graph += `[${last}][v${i}]xfade=transition=${o.transition || "fade"}:duration=${fade}:offset=${at.toFixed(3)}[${(last = "y" + i)}];`;
    }
    graph += `[${last}]null[v];`;
    if (sound) {
      let prior = "a0";
      for (let i = 1; i < files.length; i++) graph += `[${prior}][a${i}]acrossfade=d=${fade}[${(prior = "z" + i)}];`;
      graph += `[${prior}]anull[a];`;
    }
  } else graph += files.map((_, i) => `[v${i}]` + (sound ? `[a${i}]` : "")).join("") + `concat=n=${files.length}:v=1:a=${sound ? 1 : 0}[v]${sound ? "[a]" : ""};`;
  graph = graph.slice(0, -1);
  if (end === "gif") graph += ";[v]split[p1][p2];[p1]palettegen=stats_mode=diff[p];[p2][p]paletteuse=dither=sierra2_4a[g]";
  const [data] = await ff(
    inputs,
    [...args, "-filter_complex", graph, "-map", end === "gif" ? "[g]" : "[v]", ...(sound ? ["-map", "[a]"] : []), ...(end === "gif" ? ["-loop", 0] : videoArgs(end, o, { fps, width: w, height: h })), "out." + end],
    "out." + end,
    ctx,
    { length: total },
  );
  return [{ name: "joined." + end, data: data.data }];
}
// Two or more clips on screen at once.
export async function stack(files, o, ctx) {
  if (files.length < 2) throw Error("Add at least two videos.");
  const infos = [];
  for (const f of files) infos.push(await probe(f, ctx));
  const n = files.length,
    across = o.layout === "row" ? n : o.layout === "column" ? 1 : Math.ceil(Math.sqrt(n)),
    down = Math.ceil(n / across);
  const w = even(Math.min(infos[0].width, 1920 / across)),
    h = even((w * infos[0].height) / infos[0].width);
  const length = Math[o.until === "shortest" ? "min" : "max"](...infos.map((i) => i.length));
  let graph = infos.map((_, i) => `[${i}:v:0]${fitted(w, h, "contain")},fps=30,tpad=stop_mode=clone:stop_duration=${length}[v${i}]`).join(";");
  graph += ";" + infos.map((_, i) => `[v${i}]`).join("") + `xstack=inputs=${n}:layout=${infos.map((_, i) => (i % across) * w + "_" + Math.floor(i / across) * h).join("|")}:fill=black[v]`;
  const heard = infos.map((i, k) => (i.audio ? k : -1)).filter((k) => k >= 0);
  if (heard.length) graph += ";" + heard.map((k) => `[${k}:a:0]`).join("") + `amix=inputs=${heard.length}:duration=longest[a]`;
  const [data] = await ff(
    Object.fromEntries(files.map((f, i) => [named(f, "n" + i), f])),
    [...files.flatMap((f, i) => ["-i", named(f, "n" + i)]), "-filter_complex", graph, "-map", "[v]", ...(heard.length ? ["-map", "[a]"] : []), "-t", length, ...videoArgs("mp4", o, { fps: 30, width: w * across, height: h * down }), "out.mp4"],
    "out.mp4", ctx, { length });
  return [{ name: "side-by-side.mp4", data: data.data }];
}
export async function addSound(files, o, ctx) {
  const infos = [];
  for (const f of files) infos.push(await probe(f, ctx));
  const v = infos.findIndex((i) => i.video && !/attached pic/.test(i.text)),
    a = infos.findIndex((i, k) => k !== v && i.audio);
  if (v < 0 || a < 0) throw Error("Add one video and one sound file.");
  const info = infos[v],
    gain = o.volume / 100,
    end = /^(webm|mkv|mov)$/.test(ext(files[v])) ? ext(files[v]) : "mp4";
  const mix = o.keep && info.audio;
  const track = `[1:a:0]${o.repeat ? "aloop=loop=-1:size=2e9," : ""}volume=${gain},atrim=0:${info.length},afade=t=out:st=${Math.max(0, info.length - 1.2)}:d=1.2[s]`;
  const [data] = await ff(
    { [named(files[v], "v")]: files[v], [named(files[a], "a")]: files[a] },
    ["-i", named(files[v], "v"), "-i", named(files[a], "a"), "-filter_complex", track + (mix ? ";[0:a:0][s]amix=inputs=2:duration=first:normalize=0[a]" : ";[s]anull[a]"), "-map", "0:v:0", "-map", "[a]", "-c:v", "copy", ...(end === "webm" ? ["-c:a", "libopus", "-ar", 48000] : ["-c:a", "aac", "-b:a", "192k"]), "-t", info.length, "out." + end],
    "out." + end, ctx, { length: info.length });
  return [{ name: rename(files[v], end, "-with-sound"), data: data.data }];
}
export async function mix(files, o, ctx) {
  if (files.length < 2) throw Error("Add at least two sounds to mix.");
  let length = 0;
  for (const f of files) length = Math.max(length, (await probe(f, ctx)).length);
  const [data] = await ff(
    Object.fromEntries(files.map((f, i) => [named(f, "n" + i), f])),
    [...files.flatMap((f, i) => ["-i", named(f, "n" + i)]), "-filter_complex", files.map((_, i) => `[${i}:a:0]`).join("") + `amix=inputs=${files.length}:duration=${o.until}:normalize=${o.even ? 1 : 0},alimiter=limit=.97[a]`, "-map", "[a]", ...soundArgs(o.out, o), "out." + o.out],
    "out." + o.out, ctx, { length });
  return [{ name: "mix." + o.out, data: data.data }];
}
export async function toFrames(file, o, ctx) {
  const src = await source(file, ctx),
    { info } = src;
  const { from = 0, to = info.length } = o.span || {};
  const every = o.pick === "all" ? "" : o.pick === "count" ? `fps=${(o.count / Math.max(0.05, to - from)).toFixed(5)}` : `fps=${o.fps}`;
  const vf = [src.chain, every, o.width ? `scale=${o.width}:-1:flags=lanczos` : "", o.type === "jpg" ? "format=yuvj420p" : ""].filter(Boolean).join(",") || "null";
  const out = await ff(src.files, [...(o.span ? ["-ss", from, "-t", to - from] : []), ...src.args, "-vf", vf, ...(o.pick === "all" ? ["-fps_mode", "passthrough"] : []), ...(o.type === "jpg" ? ["-q:v", 3] : []), "f%05d." + o.type], ["f%05d"], ctx, { length: to - from });
  return out.map((f, i) => ({ name: stem(file) + "-" + String(i + 1).padStart(4, "0") + "." + o.type, data: f.data }));
}
export async function still(file, o, ctx) {
  const name = named(file),
    out = "s." + o.type;
  const [data] = await ff({ [name]: file }, ["-ss", o.at?.from ?? 0, "-i", name, "-frames:v", 1, ...(o.type === "jpg" ? ["-q:v", 2] : []), out], out, ctx);
  return { name: rename(file, o.type, "-still"), data: data.data };
}
export async function sheet(file, o, ctx) {
  const info = await probe(file, ctx),
    n = o.across * o.down;
  const [data] = await ff(
    { [named(file)]: file },
    ["-i", named(file), "-vf", `fps=${(n / Math.max(0.1, info.length)).toFixed(5)}:round=up,scale=${o.width}:-2:flags=lanczos,tile=${o.across}x${o.down}:padding=${o.gap}:margin=${o.gap}:color=${o.color.replace("#", "0x")}`, "-frames:v", 1, "sheet.png"],
    "sheet.png", ctx, { length: info.length });
  // The engine's own JPEG writer can fail on large sheets. The browser's does not.
  const picture = await createImageBitmap(new Blob([data.data], { type: "image/png" })),
    c = canvas(picture.width, picture.height);
  brush(c).drawImage(picture, 0, 0);
  return { name: rename(file, "jpg", "-sheet"), data: await toBlob(c, "jpeg", 0.92) };
}
export async function split(file, o, ctx) {
  const info = await probe(file, ctx),
    end = same(file, {});
  const each = o.by === "parts" ? info.length / o.parts : o.every;
  if (each >= info.length) throw Error("It is only " + info.length.toFixed(1) + " seconds long.");
  const copy = sounds.includes(end) && end !== "m4a";
  const list = await ff(
    { [named(file)]: file },
    ["-i", named(file), "-map", "0:v:0?", "-map", "0:a:0?", ...(copy ? ["-c", "copy"] : sounds.includes(end) ? soundArgs(end) : [...videoArgs(end, {}, info), "-force_key_frames", `expr:gte(t,n_forced*${each})`]), "-f", "segment", "-segment_time", each, "-reset_timestamps", 1, "part%03d." + end],
    ["part%03d"], ctx, { length: info.length });
  return list.map((f, i) => ({ name: rename(file, end, "-" + (i + 1)), data: f.data }));
}
// Words and logos are drawn by the browser, so any font and any script works.
export async function overlay(file, o, ctx) {
  const info = await probe(file, ctx),
    { layer } = await import("./pixels.js?v=95cadbf5b6");
  const picture = await layer(info.width, info.height, o);
  return render(file, o, ctx, {
    extra: { "layer.png": await bytes(await toBlob(picture, "png")) },
    extraArgs: ["-i", "layer.png"],
    tail: "-marked",
    graph: (chain) => (same(file, o) === "gif" ? `[0:v][1:v]overlay=0:0,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a` : `[0:v][1:v]overlay=0:0,${chain}`),
  });
}
export async function captions(files, o, ctx) {
  const text = files.find((f) => /^(srt|vtt|ass|ssa)$/.test(ext(f))),
    video = files.find((f) => f !== text);
  if (!text || !video) throw Error("Add one video and one SRT, VTT or ASS file.");
  const info = await probe(video, ctx),
    v = named(video, "v"),
    s = named(text, "s");
  if (!o.burn) {
    const [data] = await ff({ [v]: video, [s]: text }, ["-i", v, "-i", s, "-map", "0:v", "-map", "0:a?", "-map", "1:0", "-c", "copy", "-c:s", "mov_text", "-metadata:s:s:0", "language=eng", "out.mp4"], "out.mp4", ctx);
    return [{ name: rename(video, "mp4", "-captions"), data: data.data }];
  }
  const font = await bytes(await (await fetch(new URL("../vendor/standard_fonts/LiberationSans-Bold.ttf?v=39a96b7556", import.meta.url).href)).blob());
  const style = `FontName=Liberation Sans,Bold=1,FontSize=${o.size},PrimaryColour=&H00${rgb(o.color).reverse().map((n) => n.toString(16).padStart(2, "0")).join("")},Outline=${o.outline},Shadow=0,MarginV=${o.lift}`;
  const [data] = await ff({ [v]: video, "s.txt": await bytes(text), "LiberationSans-Bold.ttf": font }, ["-i", v, "-vf", `subtitles=/s.txt:fontsdir=/${o.styled ? "" : `:force_style='${style}'`},${EVEN}`, ...videoArgs("mp4", o, info), "out.mp4"], "out.mp4", ctx, { length: info.length });
  return [{ name: rename(video, "mp4", "-captions"), data: data.data }];
}
export async function pullCaptions(file, o, ctx) {
  const info = await probe(file, ctx);
  if (!info.subs) throw Error(file.name + " has no caption track. Captions burned into the picture cannot be pulled out.");
  const [data] = await ff({ [named(file)]: file }, ["-i", named(file), "-map", "0:s:0", "out." + o.type], "out." + o.type, ctx);
  return { name: rename(file, o.type), data: data.data };
}
// Tall, wide or square, with the leftover space filled by a soft copy.
export async function reframe(file, o, ctx) {
  const [a, b] = o.shape.split(":").map(Number),
    side = +o.size,
    w = even(a >= b ? (side * a) / b : side),
    h = even(a >= b ? side : (side * b) / a);
  if (o.fill !== "blur") return render(file, o, ctx, { vf: fitted(w, h, o.fill === "crop" ? "fill" : "contain", o.color), tail: "-" + o.shape.replace(":", "x"), end: "mp4" });
  return render(file, o, ctx, {
    end: "mp4",
    tail: "-" + o.shape.replace(":", "x"),
    graph: () => `[0:v]split[a][b];[a]scale=${even(w / 8)}:${even(h / 8)}:force_original_aspect_ratio=increase,crop=${even(w / 8)}:${even(h / 8)},gblur=sigma=5,scale=${w}:${h},eq=brightness=-0.12[bg];[b]scale=${w}:${h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1`,
  });
}
export async function inset(files, o, ctx) {
  if (files.length < 2) throw Error("Add two videos: the big one first, then the small one.");
  const a = await probe(files[0], ctx),
    b = await probe(files[1], ctx);
  const w = even((a.width * o.scale) / 100),
    gap = Math.round(a.width * 0.025);
  const x = o.place.includes("left") ? gap : `W-w-${gap}`,
    y = o.place.includes("top") ? gap : `H-h-${gap}`;
  const [data] = await ff(
    { [named(files[0], "a")]: files[0], [named(files[1], "b")]: files[1] },
    ["-i", named(files[0], "a"), "-i", named(files[1], "b"), "-filter_complex", `[1:v]scale=${w}:-2[s];[0:v][s]overlay=${x}:${y}:eof_action=pass,${EVEN}[v]`, "-map", "[v]", "-map", (o.hear === "small" && b.audio ? 1 : 0) + ":a:0?", ...videoArgs("mp4", o, a), "-t", a.length, "out.mp4"],
    "out.mp4", ctx, { length: a.length });
  return [{ name: rename(files[0], "mp4", "-inset"), data: data.data }];
}
// A picture for the whole length of a song, or a moving wave over it.
export async function soundVideo(files, o, ctx) {
  const { decode } = await import("./pixels.js?v=95cadbf5b6");
  let sound, picture;
  for (const f of files) /^(png|jpe?g|webp|avif|gif|bmp|svg|heic)$/.test(ext(f)) ? (picture = f) : (sound = f);
  if (!sound) throw Error("Add a sound file.");
  const info = await probe(sound, ctx);
  const [w, h] = o.shape.split("x").map(Number),
    c = canvas(w, h),
    g = brush(c);
  g.fillStyle = o.back;
  g.fillRect(0, 0, w, h);
  if (picture) {
    const image = await decode(picture),
      k = Math[o.wave === "none" ? "max" : "max"](w / image.width, h / image.height);
    g.drawImage(image, (w - image.width * k) / 2, (h - image.height * k) / 2, image.width * k, image.height * k);
  }
  const tint = o.color.replace("#", "0x"),
    band = even(h * 0.34);
  const wave = { line: `showwaves=s=${w}x${band}:mode=cline:rate=25:colors=${tint}:scale=sqrt`, dots: `showwaves=s=${w}x${band}:mode=point:rate=25:colors=${tint}`, bars: `showfreqs=s=${w}x${band}:mode=bar:ascale=sqrt:fscale=log:win_size=1024:colors=${tint}:rate=25` }[o.wave];
  const [data] = await ff(
    { "back.png": await bytes(await toBlob(c, "png")), [named(sound, "s")]: sound },
    ["-loop", 1, "-framerate", wave ? 25 : 5, "-i", "back.png", "-i", named(sound, "s"), "-filter_complex", wave ? `[1:a:0]${wave},format=rgba,colorkey=0x000000:0.1:0.2[w];[0:v][w]overlay=0:${Math.round((h - band) / 2)}:shortest=1,format=yuv420p[v]` : "[0:v]format=yuv420p[v]", "-map", "[v]", "-map", "1:a:0", "-c:v", "libx264", "-preset", "veryfast", ...(wave ? [] : ["-tune", "stillimage"]), "-crf", 24, "-c:a", "aac", "-b:a", "192k", "-t", info.length, "-movflags", "+faststart", "out.mp4"],
    "out.mp4", ctx, { length: info.length });
  return [{ name: rename(sound, "mp4"), data: data.data }];
}
export async function waveform(file, o, ctx) {
  const info = await probe(file, ctx);
  const tint = o.color.replace("#", "0x");
  const graph = o.kind === "spectrum" ? `showspectrumpic=s=${o.width}x${o.height}:legend=0:color=${o.scheme}:scale=log` : `aformat=channel_layouts=${o.kind === "stereo" ? "stereo" : "mono"},showwavespic=s=${o.width}x${o.height}:colors=${tint}:split_channels=${o.kind === "stereo" ? 1 : 0}:scale=sqrt`;
  const [data] = await ff({ [named(file)]: file }, ["-i", named(file), "-filter_complex", graph, "-frames:v", 1, "w.png"], "w.png", ctx, { length: info.length });
  if (o.kind === "spectrum" || o.clear) return { name: rename(file, "png", "-" + o.kind), data: data.data };
  const image = await createImageBitmap(new Blob([data.data])),
    c = canvas(image.width, image.height),
    g = brush(c);
  g.fillStyle = o.back;
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(image, 0, 0);
  return { name: rename(file, "png", "-waveform"), data: await toBlob(c, "png") };
}
export async function tags(file, o, ctx) {
  const end = same(file, {}),
    name = named(file),
    out = "out." + end;
  const set = Object.entries(o.tags || {}).filter(([, v]) => v !== "" && v != null).flatMap(([k, v]) => ["-metadata", k + "=" + v]);
  const files = { [name]: file };
  const art = o.cover?.[0];
  if (art) {
    const { decode } = await import("./pixels.js?v=95cadbf5b6");
    const image = await decode(art),
      k = Math.min(1, 1000 / Math.max(image.width, image.height)),
      c = canvas(image.width * k, image.height * k);
    brush(c).drawImage(image, 0, 0, c.width, c.height);
    files["cover.jpg"] = await bytes(await toBlob(c, "jpeg", 0.9));
  }
  if (!set.length && !art && !o.clear) throw Error("Fill in at least one field.");
  const [data] = await ff(files, ["-i", name, ...(art ? ["-i", "cover.jpg"] : []), "-map", "0:a", ...(art ? ["-map", "1:v", "-disposition:v:0", "attached_pic"] : ["-map", "0:v?"]), ...(o.clear ? ["-map_metadata", -1] : []), "-c", "copy", ...(end === "mp3" ? ["-id3v2_version", 3] : []), ...set, out], out, ctx);
  return { name: rename(file, end), data: data.data };
}
export async function cover(file, o, ctx) {
  const info = await probe(file, ctx);
  if (!info.video) throw Error(file.name + " has no cover art.");
  const [data] = await ff({ [named(file)]: file }, ["-i", named(file), "-an", "-frames:v", 1, "-q:v", 1, "cover.jpg"], "cover.jpg", ctx);
  return { name: rename(file, "jpg", "-cover"), data: data.data };
}
export async function strip(file, o, ctx) {
  const end = same(file, {}),
    out = "out." + end;
  const [data] = await ff({ [named(file)]: file }, ["-i", named(file), "-map", "0:v?", "-map", "0:a?", "-map_metadata", -1, "-map_chapters", -1, "-fflags", "+bitexact", "-c", "copy", out], out, ctx);
  return { name: rename(file, end, "-clean"), data: data.data };
}
export async function remux(file, o, ctx) {
  const out = "out." + o.out;
  const [data] = await ff({ [named(file)]: file }, ["-err_detect", "ignore_err", "-fflags", "+genpts+discardcorrupt", "-i", named(file), "-map", "0:v:0?", "-map", "0:a?", "-c", "copy", ...(o.out === "mp4" ? ["-movflags", "+faststart"] : []), out], out, ctx);
  return { name: rename(file, o.out, "-repacked"), data: data.data };
}
export async function details(file, o, ctx) {
  const info = await probe(file, ctx);
  return { name: rename(file, "txt", "-details"), data: [file.name, "Size: " + (file.size / 1048576).toFixed(2) + " MB", "", info.text].join("\n") };
}
export async function tone(_, o, ctx) {
  const src = { tone: `sine=f=${o.pitch}:d=${o.length}:r=44100`, silence: `anullsrc=r=44100:cl=stereo`, white: `anoisesrc=d=${o.length}:c=white:a=.4`, pink: `anoisesrc=d=${o.length}:c=pink:a=.6`, brown: `anoisesrc=d=${o.length}:c=brown:a=.9` }[o.kind];
  const [data] = await ff({}, ["-f", "lavfi", "-i", src, "-t", o.length, ...(o.kind === "tone" ? ["-af", `volume=${o.level / 100},afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, o.length - 0.02)}:d=0.02`] : o.kind === "silence" ? [] : ["-af", `volume=${o.level / 60}`]), ...soundArgs(o.out, o), "tone." + o.out], "tone." + o.out, ctx, { length: o.length });
  return [{ name: o.kind + "." + o.out, data: data.data }];
}
// Slow motion, smoothed by estimating where everything was between frames.
export const tempo = (s) => {
  const out = [];
  while (s < 0.5) (out.push("atempo=0.5"), (s /= 0.5));
  while (s > 2) (out.push("atempo=2"), (s /= 2));
  return [...out, "atempo=" + s.toFixed(5)].join(",");
};
export async function album(files, o, ctx) {
  // Photos to video: each one held, then dissolved into the next.
  const { decode } = await import("./pixels.js?v=95cadbf5b6");
  const [w, h] = o.shape.split("x").map(Number),
    fps = 30,
    inputs = {},
    args = [];
  if (files.length < 1) throw Error("Add some photos.");
  const music = files.find((f) => /^(mp3|m4a|wav|ogg|opus|flac|aac)$/.test(ext(f))),
    photos = files.filter((f) => f !== music);
  const fade = photos.length > 1 ? Math.min(o.fade, o.hold * 0.9) : 0;
  for (const [i, f] of photos.entries()) {
    ctx.progress((i / photos.length) * 0.2, "Placing photo " + (i + 1));
    const image = await decode(f),
      c = canvas(w, h),
      g = brush(c);
    const place = (k) => g.drawImage(image, (w - image.width * k) / 2, (h - image.height * k) / 2, image.width * k, image.height * k);
    const [least, most] = [Math.min(w / image.width, h / image.height), Math.max(w / image.width, h / image.height)];
    g.fillStyle = o.color;
    g.fillRect(0, 0, w, h);
    if (o.fill === "crop") place(most);
    else {
      if (o.fill === "blur") {
        place(most * 1.1);
        g.drawImage(soften(c, w / 45), 0, 0);
        g.fillStyle = "#00000061";
        g.fillRect(0, 0, w, h);
      }
      place(least);
    }
    inputs[`p${i}.jpg`] = await bytes(await toBlob(c, "jpeg", 0.94));
    args.push("-loop", 1, "-framerate", fps, "-t", o.hold + fade, "-i", `p${i}.jpg`);
  }
  let graph = photos.map((_, i) => `[${i}:v]${o.drift ? `zoompan=z='1+${i % 2 ? "0.07*(1-on/" + (o.hold + fade) * fps + ")" : "0.07*on/" + (o.hold + fade) * fps}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${w}x${h}:fps=${fps},` : ""}format=yuv420p,setsar=1,settb=AVTB[v${i}]`).join(";");
  let last = "v0";
  if (fade) for (let i = 1; i < photos.length; i++) graph += `;[${last}][v${i}]xfade=transition=${o.transition}:duration=${fade}:offset=${(o.hold * i).toFixed(3)}[${(last = "x" + i)}]`;
  else if (photos.length > 1) (graph += ";" + photos.map((_, i) => `[v${i}]`).join("") + `concat=n=${photos.length}[all]`), (last = "all");
  const length = o.hold * photos.length + fade;
  if (music) (inputs[named(music, "m")] = music), args.push("-stream_loop", -1, "-i", named(music, "m"));
  const [data] = await ff(inputs, [...args, "-filter_complex", graph, "-map", `[${last}]`, ...(music ? ["-map", photos.length + ":a:0", "-af", `afade=t=out:st=${Math.max(0, length - 2)}:d=2`] : []), "-t", length, ...videoArgs("mp4", o, { fps, width: w, height: h }), "out.mp4"], "out.mp4", ctx, { length });
  return [{ name: "slideshow.mp4", data: data.data }];
}
export { gifGraph, videoArgs, seconds };
