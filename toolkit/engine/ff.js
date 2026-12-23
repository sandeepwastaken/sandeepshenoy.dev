// FFmpeg on demand. The first job downloads it once; after that a small pool
// of workers shares the compiled module, so a batch uses several cores.
import { download } from "./kit.js?v=cb589a988e";

let module, loading;
const idle = [],
  waiting = [],
  running = new Set();
let made = 0;
const limit = () => (window.Pace?.level ? 1 : Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))));

async function compiled(ctx) {
  if (module) return module;
  loading ||= (async () => {
    const data = await download(new URL("../vendor/ffmpeg/ffmpeg-core-0.12.10.wasm.gz", import.meta.url).href, 10184930, (part) => listeners.forEach((fn) => fn(part)));
    listeners.forEach((fn) => fn(1));
    return (module = await WebAssembly.compile(data));
  })().catch((e) => {
    loading = null;
    throw e;
  });
  const listen = (part) => ctx.progress(part * 0.98, "Getting the media engine, once");
  listeners.add(listen);
  try {
    return await loading;
  } finally {
    listeners.delete(listen);
  }
}
const listeners = new Set();
async function hire(ctx) {
  await compiled(ctx);
  while (true) {
    if (idle.length) return idle.pop();
    if (made < limit()) break;
    await new Promise((r) => waiting.push(r));
    if (ctx.stopped) throw stop();
  }
  made++;
  const worker = new Worker(new URL("./ff-worker.js?v=69e35eb460", import.meta.url));
  const ready = new Promise((ok, no) => {
    worker.onmessage = (e) => (e.data.ready ? ok() : no(Error(e.data.log?.at(-1) || "The media engine did not start.")));
    worker.onerror = () => no(Error("The media engine did not start in this browser."));
  });
  worker.postMessage({ script: new URL("../vendor/ffmpeg/ffmpeg-core.js?v=2dea7f283f", import.meta.url).href, module });
  try {
    await ready;
  } catch (e) {
    made--;
    worker.terminate();
    throw e;
  }
  return worker;
}
const stop = () => Object.assign(Error("Stopped"), { stopped: true });
function release(worker, broken) {
  running.delete(worker);
  if (broken) {
    worker.terminate();
    made--;
  } else idle.push(worker);
  waiting.shift()?.();
}
// files: { name: Blob | Uint8Array }. Returns the wanted outputs as bytes.
// Give the length in seconds, or in frames, to get honest progress.
export async function ff(files, args, want, ctx, { length = 0, frames = 0, probe = false, label = "Working" } = {}) {
  const worker = await hire(ctx);
  if (ctx.stopped) {
    release(worker);
    throw stop();
  }
  running.add(worker);
  const list = Object.entries(files).map(([name, data]) => (data instanceof Uint8Array ? { name, bytes: data } : { name, blob: data }));
  // Mounted files live in their own folder; swap the names in the arguments.
  const where = Object.fromEntries(list.map((f, i) => [f.name, f.blob ? "/in" + i + "/" + f.name : "/" + f.name]));
  const swap = (a) => String(where[a] ?? a);
  const runs = (Array.isArray(args[0]) ? args : [args]).map((run) => run.map(swap));
  let halt;
  const reply = await new Promise((done) => {
    halt = () => done({ halted: true });
    ctx.onstop?.(halt);
    worker.onmessage = ({ data }) => {
      if (data.done) done(data);
      else if (frames || length) ctx.progress(Math.min(0.99, frames ? data.frame / frames : data.time / length), label);
    };
    worker.onerror = (e) => done({ code: -1, out: [], log: [e.message || "stopped"], broken: true });
    worker.postMessage({ files: list, runs, want: [].concat(want || []) });
  });
  worker.jobs = (worker.jobs || 0) + 1;
  const faulted = reply.code && /memory access|out of memory|table index|unreachable|null function/i.test(reply.log.slice(-6).join());
  release(worker, reply.halted || reply.broken || faulted || worker.jobs > 11);
  if (reply.halted) throw stop();
  // The engine leaves a little behind each time. A fresh one usually copes.
  if (reply.code && (worker.jobs > 1) && /memory access|out of memory|table index|unreachable|null function/i.test(reply.log.slice(-6).join())) return ff(files, args, want, ctx, { length, frames, probe, label });
  if (probe) return reply.log;
  if (reply.code || !reply.out.length) throw Error(explain(reply.log));
  return reply.out;
}
function explain(log) {
  const text = log.join("\n");
  console.warn(text.slice(-3000));
  if (/out of memory|OOM|memory access|Cannot enlarge/i.test(text)) return "That needs more memory than the browser allows. Try a smaller size or a shorter piece.";
  if (/matches no streams|does not contain any stream/i.test(text)) return "That file has no " + (/:a|audio/i.test(text) ? "sound" : "picture") + " to work with.";
  if (/Invalid data found|moov atom|could not find codec/i.test(text)) return "That file is damaged or in a format this engine cannot read.";
  const line = log.findLast((l) => /error|invalid|unable|cannot|failed|no such/i.test(l));
  return "The media engine could not finish" + (line ? ": " + line.replace(/^\[[^\]]+\]\s*/, "").slice(0, 140) : ".");
}
const facts = new WeakMap();
// Length, size, frame rate and streams, read from FFmpeg's own summary.
export async function probe(file, ctx) {
  if (facts.has(file)) return facts.get(file);
  const log = await ff({ [named(file)]: file }, ["-i", named(file)], [], ctx, { probe: true });
  const text = log.join("\n");
  const d = text.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const video = text.match(/Stream #.*Video:.*/)?.[0] || "";
  const size = video.match(/[ ,](\d{2,5})x(\d{2,5})/);
  let [w, h] = size ? [+size[1], +size[2]] : [0, 0];
  // Phones store sideways pictures with a note to turn them.
  const turned = Math.abs(+(text.match(/rotation of (-?[\d.]+)/)?.[1] || 0)) % 180 === 90;
  if (turned) [w, h] = [h, w];
  const info = {
    length: d ? d[1] * 3600 + d[2] * 60 + +d[3] : 0,
    width: w,
    height: h,
    fps: +(video.match(/([\d.]+) fps/)?.[1] || video.match(/([\d.]+) tbr/)?.[1] || 0),
    video: !!video,
    audio: /Stream #.*Audio:/.test(text),
    subs: /Stream #.*Subtitle:/.test(text),
    alpha: /yuva|rgba|bgra|argb|alpha_mode/i.test(text),
    rate: +(text.match(/(\d+) Hz/)?.[1] || 0),
    codec: video.match(/Video: (\w+)/)?.[1] || "",
    sound: text.match(/Audio: (\w+)/)?.[1] || "",
    bitrate: +(text.match(/bitrate: (\d+) kb/)?.[1] || 0),
    text: log.slice(log.findIndex((l) => /^\s*Input #/.test(l))).filter((l) => !/At least one output/.test(l)).join("\n"),
  };
  if (!info.video && !info.audio) throw Error(file.name + " has no picture or sound this engine can read.");
  facts.set(file, info);
  return info;
}
// FFmpeg reads file names as patterns and options, so files get plain ones.
export const named = (file, tag = "input") => tag + "." + ((file.name || "").match(/\.([a-z0-9]{1,5})$/i)?.[1] || "bin").toLowerCase();
