// Runs any tool from the catalog. Knows nothing about the page.
const engines = {
  media: () => import("./engine/media.js?v=3ba5e80763"),
  frames: () => import("./engine/frames.js?v=6126e2c342"),
  pixels: () => import("./engine/pixels.js?v=95cadbf5b6"),
  pdf: () => import("./engine/pdf.js?v=4ac0e1acda"),
  files: () => import("./engine/files.js?v=17f053cc09"),
  docs: () => import("./engine/docs.js?v=16894aded0"),
  text: () => import("./engine/text.js?v=0e8f616d35"),
  mind: () => import("./engine/mind.js?v=ded1d13bc7"),
  make: () => import("./engine/make.js?v=dca0ef78e5"),
};
export const warm = (tool) => engines[tool.engine]?.();
export const defaults = (tool) => Object.fromEntries((tool.options || []).map((o) => [o.id, Array.isArray(o.value) ? [...o.value] : o.value]));
const tidy = (r) => [].concat(r ?? []).filter(Boolean);
// ctx: { progress(part, label), stopped, onstop(fn) }. "seen" gets each
// finished file at once, and a file that fails does not take the rest along.
export async function perform(tool, files, options, ctx, seen = () => {}) {
  const engine = await warm(tool),
    fn = engine[tool.run];
  if (!fn) throw Error("This tool is not ready yet.");
  let o = { ...defaults(tool), ...options };
  if (tool.prepare) o = tool.prepare(o);
  if (tool.least && files.length < tool.least) throw Error("Add at least " + tool.least + " files.");
  if (tool.none) return tidy(await fn(null, o, ctx, tool));
  if (!files.length) throw Error("Add a file first.");
  if (tool.view === "frames") {
    const items = [];
    for (const f of files) {
      if (f.file) items.push(f);
      else if (engine.moving(f)) items.push(...(await engine.explode(f, ctx)).frames);
      else items.push({ file: f, hold: 1 });
    }
    return tidy(await fn(items, o, ctx, tool));
  }
  if (tool.all || !tool.each) return tidy(await fn(files, o, ctx, tool));
  const done = new Float32Array(files.length),
    out = Array(files.length),
    failed = [];
  const one = async (i) => {
    const file = files[i],
      child = {
        get stopped() { return ctx.stopped; },
        onstop: (f) => ctx.onstop?.(f),
        progress(part, label) {
          done[i] = part;
          ctx.progress(done.reduce((a, b) => a + b, 0) / files.length, files.length > 1 ? (label || "Working") + ", " + (i + 1) + " of " + files.length : label);
        },
      };
    try {
      if (tool.view === "text") {
        const { readText } = await import("./formats.js?v=70c1da6cc5"),
          r = await fn(await readText(file), o, child, tool);
        out[i] = [{ name: file.name.replace(/\.[^.]+$/, "") + (tool.tail || "") + "." + (tool.end || "txt"), data: r.text ?? r, note: r.note, from: file }];
      } else out[i] = tidy(await fn(file, o, child, tool)).map((r) => ({ ...r, from: file }));
      seen(out[i], i);
    } catch (e) {
      if (e.stopped) throw e;
      failed.push({ file, error: e });
    }
    child.progress(1);
  };
  // The media engine shares its own workers out; the rest run in turn.
  const lanes = tool.engine === "media" ? 4 : 1;
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(lanes, files.length) }, async () => {
    while (next < files.length && !ctx.stopped) await one(next++);
  }));
  if (failed.length === files.length) throw failed[0].error;
  const list = out.flat().filter(Boolean);
  list.failed = failed;
  return list;
}
