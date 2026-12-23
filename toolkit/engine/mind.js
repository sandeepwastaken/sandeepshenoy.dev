// The tools that need to see or hear: cutting people out, picking things by a
// click, measuring depth, writing down speech and reading text aloud.
import { bytes, canvas, brush, rename, rgb, clamp } from "./kit.js?v=cb589a988e";
import { decode, copy, scaled, soften, encode, outType, snug } from "./pixels.js?v=95cadbf5b6";

let worker,
  count = 0;
const waiting = new Map();
const halt = () => Object.assign(Error("Stopped."), { stopped: true });
function hire() {
  if (worker) return worker;
  worker = new Worker(new URL("./mind-worker.js?v=bdd34cca48", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    const job = waiting.get(data.id);
    if (!job) return;
    if (data.fetching != null) return job.fetching?.(data.fetching, data.size);
    if (data.thinking) return job.thinking?.();
    waiting.delete(data.id);
    data.error ? job.no(Error(explain(data.error))) : job.ok(data.out);
  };
  worker.onerror = () => quit(Error("This browser could not start the model. A current Chrome, Edge, Firefox or Safari can."));
  return worker;
}
function quit(error) {
  worker?.terminate();
  worker = null;
  for (const job of waiting.values()) job.no(error);
  waiting.clear();
}
function explain(text) {
  console.warn(text);
  if (/fetch|network|offline|load failed/i.test(text)) return "The model could not be downloaded. Check the connection and try again.";
  if (/memory|alloc|bad_alloc/i.test(text)) return "That needs more memory than the browser allows. Try a smaller file.";
  return "The model could not work on that file.";
}
const mb = (n) => Math.round(n / 1e6) + " MB";
function ask(job, input, ctx, label, move = []) {
  if (ctx.stopped) throw halt();
  ctx.onstop?.(() => quit(halt()));
  return new Promise((ok, no) => {
    const id = ++count;
    waiting.set(id, { ok, no, fetching: (part, size) => ctx.progress(part * 0.5, "Downloading the model once, " + mb(size)), thinking: () => ctx.progress(0.5, label) });
    hire().postMessage({ id, job, input }, move);
  });
}
const raw = (c) => {
  const { data, width, height } = brush(c).getImageData(0, 0, c.width, c.height);
  return { data: data.buffer, width, height };
};
// The networks look at about a thousand pixels, so sending more is only slower.
const fitted = (c, most) => {
  const k = Math.min(1, most / Math.max(c.width, c.height));
  return k < 1 ? scaled(c, Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k))) : copy(c);
};
function sheet({ mask, width, height }, w, h) {
  const c = canvas(width, height),
    g = brush(c),
    image = g.createImageData(width, height);
  for (let i = 0; i < mask.length; i++) {
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = 255;
    image.data[i * 4 + 3] = mask[i];
  }
  g.putImageData(image, 0, 0);
  return width === w && height === h ? c : scaled(c, w, h);
}
// Hair and soft edges still hold some of the old background. Their color is
// taken from the solid part of the subject next to them instead.
function lift(c, mask, o) {
  const { width: w, height: h } = c,
    g = brush(c),
    image = g.getImageData(0, 0, w, h),
    d = image.data,
    m = brush(mask).getImageData(0, 0, w, h).data,
    tight = (o.edge || 0) / 100;
  const solid = canvas(w, h),
    s = brush(solid).createImageData(w, h);
  for (let i = 0; i < d.length; i += 4) {
    let a = m[i + 3] / 255;
    if (tight) a = clamp((a - Math.max(0, tight) * 0.6) / (1 - Math.abs(tight) * 0.6), 0, 1);
    if (o.flip) a = 1 - a;
    m[i + 3] = a * d[i + 3];
    if (a > 0.96) (s.data[i] = d[i]), (s.data[i + 1] = d[i + 1]), (s.data[i + 2] = d[i + 2]), (s.data[i + 3] = 255);
  }
  brush(solid).putImageData(s, 0, 0);
  const near = brush(soften(solid, Math.max(3, Math.max(w, h) / 160))).getImageData(0, 0, w, h).data;
  for (let i = 0; i < d.length; i += 4) {
    const a = m[i + 3] / 255;
    if (a > 0 && a < 0.96 && near[i + 3] > 3) {
      const k = (1 - a) * Math.min(1, near[i + 3] / 40);
      for (let j = 0; j < 3; j++) d[i + j] += (near[i + j] - d[i + j]) * k;
    }
    d[i + 3] = m[i + 3];
  }
  g.putImageData(image, 0, 0);
  return c;
}
async function behind(cut, original, o, ctx) {
  if (o.back === "clear") return o.snug ? snug(cut, { reach: 0, margin: 0 }) : cut;
  const { width: w, height: h } = cut,
    out = canvas(w, h),
    g = brush(out);
  if (o.back === "blur") g.drawImage(soften(original, (Math.max(w, h) * o.haze) / 1000), 0, 0);
  else if (o.back === "picture" && o.scene) {
    const p = await decode([].concat(o.scene)[0], { ctx }),
      k = Math.max(w / p.width, h / p.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(p, (w - p.width * k) / 2, (h - p.height * k) / 2, p.width * k, p.height * k);
  } else {
    g.fillStyle = o.fill || "#ffffff";
    g.fillRect(0, 0, w, h);
  }
  g.drawImage(cut, 0, 0);
  return out;
}
async function save(file, c, o, ctx, tail, clear) {
  let type = outType(file, o);
  if (clear && !["png", "webp", "avif", "tiff", "gif"].includes(type)) type = "png";
  return { name: rename(file, type, tail), data: await encode(c, type, o, ctx) };
}
export async function nobg(file, o, ctx) {
  const c = copy(await decode(file, { ctx })),
    image = raw(fitted(c, 1600)),
    found = await ask("matte", { image }, ctx, "Finding the edges", [image.data]);
  ctx.progress(0.85, "Cutting it out");
  const before = o.back === "blur" ? copy(c) : null;
  return save(file, await behind(lift(c, sheet(found, c.width, c.height), o), before, o, ctx), o, ctx, "-cutout", o.back === "clear");
}
/* ---------- pick by clicking ---------- */
let current;
const keys = new WeakMap();
// spots: [{ x, y, keep }], each from 0 to 1.
export async function select(file, spots, ctx) {
  if (!keys.has(file)) keys.set(file, ++count);
  const key = keys.get(file);
  if (current?.key !== key) {
    const c = copy(await decode(file, { ctx }));
    current = { key, c, small: fitted(c, 1280) };
  }
  const { c, small } = current,
    image = raw(small);
  const found = await ask("select", { key, image, points: spots.map((s) => [s.x * small.width, s.y * small.height]), labels: spots.map((s) => (s.keep === false ? 0 : 1)) }, ctx, "Looking at the picture", [image.data]);
  return { c, mask: sheet(found, c.width, c.height) };
}
export async function pickOut(file, o, ctx) {
  if (!o.spots?.some((s) => s.keep !== false)) throw Error("Click the thing you want first.");
  const { c, mask } = await select(file, o.spots, ctx),
    whole = o.back === "blur" ? copy(c) : null;
  ctx.progress(0.85, "Cutting it out");
  return save(file, await behind(lift(copy(c), mask, { ...o, flip: o.take === "rest" }), whole, o, ctx), o, ctx, "-picked", o.back === "clear");
}
/* ---------- depth ---------- */
async function measure(file, ctx) {
  const c = copy(await decode(file, { ctx })),
    image = raw(fitted(c, 1036)),
    found = await ask("depth", { image }, ctx, "Judging the distances", [image.data]);
  return { c, found };
}
export async function depthMap(file, o, ctx) {
  const { c, found } = await measure(file, ctx),
    out = canvas(c.width, c.height),
    g = brush(out);
  g.fillStyle = "#000";
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(sheet(found, c.width, c.height), 0, 0);
  const image = g.getImageData(0, 0, out.width, out.height),
    d = image.data,
    ramp = o.look === "heat" && [[13, 8, 35], [92, 20, 110], [203, 62, 73], [249, 157, 44], [252, 252, 191]];
  if (o.near === "dark" || ramp)
    for (let i = 0; i < d.length; i += 4) {
      const v = o.near === "dark" ? 255 - d[i] : d[i];
      if (!ramp) d[i] = d[i + 1] = d[i + 2] = v;
      else {
        const t = (v / 255) * 4,
          n = Math.min(3, t | 0);
        for (let j = 0; j < 3; j++) d[i + j] = ramp[n][j] + (ramp[n + 1][j] - ramp[n][j]) * (t - n);
      }
    }
  g.putImageData(image, 0, 0);
  return { name: rename(file, "png", "-depth"), data: await encode(out, "png") };
}
// A lens gathers light over a disc whose size grows with the distance from the
// plane in focus. Each pixel collects from its neighbors, and a neighbor only
// counts if its own disc reaches this far, so a sharp subject does not smear.
const lens = `#version 300 es
precision highp float;
uniform sampler2D photo, depth;
uniform vec2 size;
uniform float focus, reach, sharp, shine;
out vec4 color;
float disc(vec2 uv) {
  float away = abs(texture(depth, uv).a - focus);
  return max(0., away - sharp) / (1. - sharp) * reach;
}
vec3 light(vec2 uv) { return pow(texture(photo, uv).rgb, vec3(2.2)); }
void main() {
  vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  float mine = disc(uv), here = texture(depth, uv).a;
  vec3 sum = light(uv);
  float total = 1.;
  for (int i = 1; i < 150; i++) {
    float r = sqrt(float(i) / 150.) * reach, t = float(i) * 2.39996323;
    vec2 p = uv + vec2(cos(t), sin(t)) * r / size;
    float theirs = disc(p);
    // Something behind may not spread over something in front of it.
    if (texture(depth, p).a < here - .02) theirs = min(theirs, mine);
    float w = smoothstep(r - 1., r + 1., theirs);
    vec3 c = light(p);
    w *= 1. + shine * pow(max(c.r, max(c.g, c.b)), 6.);
    sum += c * w;
    total += w;
  }
  color = vec4(pow(sum / total, vec3(1. / 2.2)), 1.);
}`;
export async function lensBlur(file, o, ctx) {
  const { c, found } = await measure(file, ctx),
    face = document.createElement("canvas"),
    gl = face.getContext("webgl2", { preserveDrawingBuffer: true });
  if (!gl) throw Error("This tool needs WebGL, which this browser has switched off.");
  const most = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192),
    photo = fitted(c, most),
    { width: w, height: h } = photo;
  face.width = w;
  face.height = h;
  gl.viewport(0, 0, w, h);
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}"], [gl.FRAGMENT_SHADER, lens]]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error("The lens could not be built on this graphics card.");
  gl.useProgram(program);
  const near = sheet(found, found.width, found.height);
  [photo, near].forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  });
  // The point in focus, or whatever is nearest.
  let focus = 1;
  if (o.spots?.length) {
    const s = o.spots[o.spots.length - 1];
    focus = found.mask[Math.min(found.height - 1, (s.y * found.height) | 0) * found.width + Math.min(found.width - 1, (s.x * found.width) | 0)] / 255;
  } else {
    const count = new Uint32Array(256);
    for (const v of found.mask) count[v]++;
    let left = found.mask.length * 0.06,
      v = 255;
    while (v > 0 && (left -= count[v]) > 0) v--;
    focus = v / 255;
  }
  const u = (name) => gl.getUniformLocation(program, name);
  gl.uniform1i(u("photo"), 0);
  gl.uniform1i(u("depth"), 1);
  gl.uniform2f(u("size"), w, h);
  gl.uniform1f(u("focus"), focus);
  gl.uniform1f(u("reach"), (Math.max(w, h) * o.amount) / 1000);
  gl.uniform1f(u("sharp"), o.sharp / 100);
  gl.uniform1f(u("shine"), o.shine / 12);
  // In strips, so a slow graphics card never holds the page up.
  gl.enable(gl.SCISSOR_TEST);
  const step = Math.max(32, Math.round(4e5 / w));
  for (let y = 0; y < h; y += step) {
    if (ctx.stopped) throw halt();
    gl.scissor(0, y, w, step);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
    ctx.progress(0.6 + (0.35 * y) / h, "Blurring through the lens");
    await new Promise((r) => setTimeout(r));
  }
  const out = canvas(w, h);
  brush(out).drawImage(face, 0, 0);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return save(file, out, o, ctx, "-lens");
}
/* ---------- speech ---------- */
const RATE = 16000;
async function listen(file, ctx) {
  const { ff, named } = await import("./ff.js?v=98543b82ef"),
    name = named(file);
  const [out] = await ff({ [name]: file }, ["-i", name, "-vn", "-ac", 1, "-ar", RATE, "-f", "f32le", "a.raw"], "a.raw", { ...ctx, stopped: false, progress: (p) => ctx.progress(p * 0.05, "Opening the sound") });
  return new Float32Array(out.data.buffer.slice(out.data.byteOffset, out.data.byteOffset + (out.data.byteLength & ~3)));
}
// Whisper hears half a minute at a time. The cuts fall in the quietest moment
// near the end of each stretch, never through a word.
function stretches(sound) {
  const hop = RATE / 50,
    level = new Float32Array(Math.ceil(sound.length / hop));
  for (let i = 0; i < level.length; i++) {
    let sum = 0;
    const end = Math.min(sound.length, (i + 1) * hop);
    for (let j = i * hop; j < end; j++) sum += sound[j] * sound[j];
    level[i] = Math.sqrt(sum / hop);
  }
  const loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.95)] || 0,
    out = [];
  for (let a = 0; a < level.length; ) {
    let b = Math.min(level.length, a + 28 * 50);
    if (b < level.length) {
      let best = Infinity,
        at = b;
      for (let i = a + 16 * 50; i < b; i++) {
        let sum = 0;
        for (let j = -6; j <= 6; j++) sum += level[i + j] || 0;
        if (sum < best) (best = sum), (at = i);
      }
      b = at;
    }
    let peak = 0;
    for (let i = a; i < b; i++) peak = Math.max(peak, level[i]);
    // Handed plain silence, the network makes words up.
    if (peak > Math.max(0.0015, loud * 0.04)) out.push([a * hop, Math.min(sound.length, b * hop)]);
    a = b;
  }
  return out;
}
export async function hear(file, o, ctx) {
  const sound = await listen(file, ctx),
    parts = stretches(sound),
    words = [];
  if (!parts.length) throw Error(file.name + " sounds silent.");
  for (let i = 0; i < parts.length; i++) {
    const [a, b] = parts[i],
      piece = sound.slice(a, b),
      share = { get stopped() { return ctx.stopped; }, onstop: ctx.onstop, progress: (p, label) => ctx.progress(0.05 + (0.95 * (i + p)) / parts.length, label) };
    const r = await ask("hear", { sound: piece, size: o.model || "base", language: o.language || null, translate: o.translate, words: true }, share, parts.length > 1 ? `Listening, part ${i + 1} of ${parts.length}` : "Listening", [piece.buffer]);
    for (const w of r.parts) {
      const text = w.text.trim();
      if (!text || /^[[(♪*]/.test(text)) continue;
      const from = a / RATE + (w.timestamp[0] ?? 0);
      words.push({ text: w.text, from, to: Math.min(b / RATE, Math.max(from + 0.05, a / RATE + (w.timestamp[1] ?? (w.timestamp[0] ?? 0) + 0.4))) });
    }
  }
  if (!words.length) throw Error("No speech was found in " + file.name + ".");
  return words;
}
// Lines a person can read in time: short, and broken where speech breaks.
function lines(words, most = 42) {
  const out = [];
  let line;
  for (const w of words) {
    const gap = line ? w.from - line.to : 0,
      full = line && (line.text + w.text).trim().length > most;
    if (!line || full || gap > 0.7 || w.from - line.from > 5 || (/[.!?。！？]$/.test(line.text) && line.text.length > 12)) out.push((line = { text: "", from: w.from, to: w.to, words: [] }));
    line.text += w.text;
    line.to = w.to;
    line.words.push(w);
  }
  // Leave each on screen a beat longer when there is room.
  out.forEach((l, i) => {
    l.text = l.text.trim();
    l.to = Math.min(Math.max(l.to + 0.25, l.from + 0.9), out[i + 1]?.from ?? Infinity);
  });
  return out;
}
const mark = (s, dot = ",") => {
  const ms = Math.round(s * 1000);
  return [ms / 36e5, (ms / 6e4) % 60, (ms / 1000) % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":") + dot + String(ms % 1000).padStart(3, "0");
};
const srt = (list) => list.map((l, i) => `${i + 1}\n${mark(l.from)} --> ${mark(l.to)}\n${l.text}\n`).join("\n");
const vtt = (list) => "WEBVTT\n\n" + list.map((l) => `${mark(l.from, ".")} --> ${mark(l.to, ".")}\n${l.text}\n`).join("\n");
function prose(words, times) {
  let out = "",
    last = 0,
    size = 0;
  words.forEach((w, i) => {
    const done = i && /[.!?。！？]$/.test(words[i - 1].text);
    if (!i || (w.from - last > 1.4 && done) || (done && size > 480)) (out += (i ? "\n\n" : "") + (times ? `[${mark(w.from).slice(0, 8)}] ` : "") + w.text.trim()), (size = 0);
    else out += w.text;
    size += w.text.length;
    last = w.to;
  });
  return out;
}
export async function transcribe(file, o, ctx) {
  const words = await hear(file, o, ctx),
    made = { txt: () => prose(words, o.times), srt: () => srt(lines(words)), vtt: () => vtt(lines(words)), json: () => JSON.stringify(words.map((w) => ({ text: w.text.trim(), from: +w.from.toFixed(2), to: +w.to.toFixed(2) })), null, 2) }[o.out]();
  return { name: rename(file, o.out), data: made, note: words.length + " words" };
}
const ass = (s) => mark(s, ".").slice(1, -1),
  tint = (hex) => "&H00" + rgb(hex).reverse().map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();
export async function autoCaptions(file, o, ctx) {
  const words = await hear(file, o, { get stopped() { return ctx.stopped; }, onstop: ctx.onstop, progress: (p, label) => ctx.progress(p * 0.7, label) }),
    list = lines(words, o.style === "words" ? 22 : 42),
    { captions } = await import("./media.js?v=3ba5e80763"),
    { probe } = await import("./ff.js?v=98543b82ef");
  const rest = { get stopped() { return ctx.stopped; }, onstop: ctx.onstop, progress: (p, label) => ctx.progress(0.7 + p * 0.3, label) };
  const text = srt(list);
  if (o.style !== "words" || !o.burn) return [...(await captions([file, new File([text], "captions.srt")], o, rest)), { name: rename(file, "srt"), data: text }];
  // The whole line stays up while the word being said lights up.
  const info = await probe(file, rest),
    tall = 384,
    wide = Math.round((tall * info.width) / info.height),
    clean = (s) => s.replace(/[{}\\]/g, "").replace(/\n/g, " ");
  const events = list.flatMap((l) => l.words.map((w, i) => {
    const to = l.words[i + 1]?.from ?? l.to,
      body = l.words.map((x, j) => (j === i ? `{\\c${tint(o.lit)}&}${clean(x.text)}{\\c${tint(o.color)}&}` : clean(x.text))).join("").trim();
    return `Dialogue: 0,${ass(i ? w.from : l.from)},${ass(Math.max(to, w.from + 0.02))},D,,0,0,0,,${body}`;
  }));
  const script = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${wide}\nPlayResY: ${tall}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: D,Liberation Sans,${o.size * 1.3},${tint(o.color)},${tint(o.color)},&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,${o.outline},0,2,16,16,${o.lift},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${events.join("\n")}\n`;
  return [...(await captions([file, new File([script], "captions.ass")], { ...o, styled: true }, rest)), { name: rename(file, "srt"), data: text }];
}
export async function speak(_, o, ctx) {
  const text = (o.text || "").replace(/\s+/g, " ").trim();
  if (!text) throw Error("Type something to say.");
  // One sentence at a time, with long ones split at a comma.
  const pieces = (text.match(/[^.!?;:]+[.!?;:]*["')\]]*|.+$/g) || [text]).flatMap((s) => (s.length < 260 ? [s] : s.match(/.{1,240}(?:[,\s]|$)/g))).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s)),
    sounds = [];
  if (!pieces.length) throw Error("There are no words to say in that.");
  let rate = 24000;
  for (let i = 0; i < pieces.length; i++) {
    const r = await ask("say", { text: pieces[i], voice: o.voice, speed: o.speed / 100 }, { get stopped() { return ctx.stopped; }, onstop: ctx.onstop, progress: (p, label) => ctx.progress((0.95 * (i + p)) / pieces.length, label) }, pieces.length > 1 ? `Speaking, sentence ${i + 1} of ${pieces.length}` : "Speaking");
    rate = r.rate;
    sounds.push(r.sound);
  }
  const all = new Float32Array(sounds.reduce((n, s) => n + s.length, 0));
  let at = 0;
  for (const s of sounds) all.set(s, at), (at += s.length);
  const { ff } = await import("./ff.js?v=98543b82ef"),
    { soundArgs } = await import("./media.js?v=3ba5e80763"),
    [out] = await ff({ "s.raw": await bytes(new Blob([all])) }, ["-f", "f32le", "-ar", rate, "-ac", 1, "-i", "s.raw", ...soundArgs(o.out, { kbps: 128, channels: 1 }), "speech." + o.out], "speech." + o.out, ctx, { length: all.length / rate });
  return [{ name: "speech." + o.out, data: out.data }];
}
