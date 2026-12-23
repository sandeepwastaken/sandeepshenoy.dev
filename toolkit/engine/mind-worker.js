// Small neural networks, run on the visitor's own processor. Only the models and
// the library that runs them come over the network. Pictures and recordings never leave this worker.
const vendor = (name) => new URL("../vendor/mind/" + name, import.meta.url).href;
let ready;
const start = () => (ready ||= (async () => {
  const T = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js"),
    reply = await fetch(vendor("ort-1.31.0.wasm.gz"));
  if (!reply.ok) throw Error("offline");
  let blob = await reply.blob();
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  T.env.allowLocalModels = false;
  T.env.backends.onnx.wasm.wasmPaths = { mjs: vendor("ort-wasm-simd-threaded.asyncify.mjs"), wasm: URL.createObjectURL(new Blob([blob], { type: "application/wasm" })) };
  return T;
})());
// Several files arrive side by side; one number covers them all.
function meter(id) {
  const seen = new Map();
  return (e) => {
    if (e.status !== "progress" || !e.total) return;
    seen.set(e.file, [e.loaded, e.total]);
    let got = 0,
      all = 0;
    for (const [a, b] of seen.values()) (got += a), (all += b);
    if (all > 1e6) postMessage({ id, fetching: got / all, size: all });
  };
}
const kept = new Map();
const model = (key, make) => {
  if (!kept.has(key)) kept.set(key, make().catch((e) => (kept.delete(key), Promise.reject(e))));
  return kept.get(key);
};
const cpu = { dtype: "q8", device: "wasm" };
const picture = (T, { data, width, height }) => new T.RawImage(new Uint8ClampedArray(data), width, height, 4).rgb();
let shown;
const jobs = {
  async matte({ image }, id) {
    const T = await start(),
      cut = await model("matte", () => T.pipeline("background-removal", "onnx-community/ormbg-ONNX", { ...cpu, progress_callback: meter(id) }));
    postMessage({ id, thinking: true });
    const r = [].concat(await cut(picture(T, image)))[0],
      mask = new Uint8Array(r.width * r.height);
    for (let i = 0; i < mask.length; i++) mask[i] = r.data[i * 4 + 3];
    return { mask, width: r.width, height: r.height };
  },
  async depth({ image }, id) {
    const T = await start(),
      see = await model("depth", () => T.pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { ...cpu, progress_callback: meter(id) }));
    postMessage({ id, thinking: true });
    const { depth } = await see(picture(T, image));
    return { mask: new Uint8Array(depth.data), width: depth.width, height: depth.height };
  },
  // Looking at the picture is slow, answering a click is not, so the picture is kept.
  async select({ key, image, points, labels }, id) {
    const T = await start(),
      name = "Xenova/slimsam-77-uniform",
      progress_callback = meter(id),
      [sam, prep] = await model("select", () => Promise.all([T.SamModel.from_pretrained(name, { ...cpu, progress_callback }), T.AutoProcessor.from_pretrained(name, { progress_callback })]));
    postMessage({ id, thinking: true });
    if (shown?.key !== key) {
      const raw = picture(T, image),
        input = await prep(raw, { input_points: [[[[1, 1]]]], input_labels: [[[1]]] });
      shown = { key, raw, seen: await sam.get_image_embeddings(input) };
    }
    const input = await prep(shown.raw, { input_points: [[points]], input_labels: [[labels]] });
    const out = await sam({ ...shown.seen, input_points: input.input_points, input_labels: input.input_labels }),
      [masks] = await prep.post_process_masks(out.pred_masks, input.original_sizes, input.reshaped_input_sizes, { binarize: false }),
      [, , h, w] = masks.dims.length === 4 ? masks.dims : [1, ...masks.dims],
      score = [...out.iou_scores.data],
      best = score.indexOf(Math.max(...score)),
      mask = new Uint8Array(w * h);
    // A soft step around zero keeps the edge smooth.
    for (let i = 0, at = best * w * h; i < mask.length; i++) mask[i] = Math.max(0, Math.min(255, 128 + masks.data[at + i] * 42));
    return { mask, width: w, height: h };
  },
  async hear({ sound, size, language, translate, words }, id) {
    const T = await start(),
      listen = await model("hear" + size, () => T.pipeline("automatic-speech-recognition", "onnx-community/whisper-" + size + "_timestamped", { ...cpu, progress_callback: meter(id) }));
    postMessage({ id, thinking: true });
    const how = { return_timestamps: words ? "word" : true };
    if (size !== "base.en") Object.assign(how, { task: translate ? "translate" : "transcribe" }, language && { language });
    const r = await listen(sound, how);
    return { text: r.text, parts: r.chunks || [] };
  },
  async say({ text, voice, speed }, id) {
    const T = await start();
    void T;
    const talk = await model("say", async () => {
      const { KokoroTTS } = await import("../vendor/mind/kokoro.js?v=6d99217e72");
      return KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { ...cpu, progress_callback: meter(id) });
    });
    postMessage({ id, thinking: true });
    const r = await talk.generate(text, { voice, speed });
    return { sound: r.audio, rate: r.sampling_rate };
  },
};
addEventListener("message", async ({ data: { id, job, input } }) => {
  try {
    const out = await jobs[job](input, id);
    postMessage({ id, out }, [out.mask?.buffer, out.sound?.buffer].filter(Boolean));
  } catch (e) {
    postMessage({ id, error: String(e?.message || e) });
  }
});
