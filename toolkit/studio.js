// The room a tool opens into: the file on the left, the options on the right,
// the result where the file was.
import { perform, warm, defaults } from "./run.js?v=c776a4ccf8";
import { controls, make, ratioOf } from "./controls.js?v=9f832eb6c2";
import { ending, fits } from "./catalog/index.js?v=45b2af1d54";
import { glyphs } from "./glyphs.js?v=7900b043f8";

const $ = (s, el = document) => el.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const weigh = (n) => (n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB" : n < 1073741824 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB" : (n / 1073741824).toFixed(2) + " GB");
const clock = (s) => Math.floor(s / 60) + ":" + (s % 60).toFixed(1).padStart(4, "0");
const KIND = {
  picture: /^(png|jpe?g|webp|avif|gif|bmp|svg|ico|apng)$/,
  movie: /^(mp4|m4v|webm|mov|mkv|ogv)$/,
  sound: /^(mp3|wav|m4a|aac|ogg|oga|opus|flac|m4r|weba|mka)$/,
  pdf: /^pdf$/,
  text: /^(txt|md|json|csv|tsv|css|html|xml|yaml|yml|srt|vtt|ass|ics|svg|js|ts|sql|rtf|log)$/,
};
const TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", bmp: "image/bmp", ico: "image/x-icon", apng: "image/apng", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", ogv: "video/ogg", mkv: "video/x-matroska", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", m4r: "audio/mp4", ogg: "audio/ogg", opus: "audio/ogg", flac: "audio/flac", aac: "audio/aac", pdf: "application/pdf", html: "text/html", txt: "text/plain", json: "application/json", csv: "text/csv", zip: "application/zip" };
export const asFile = (r) => (r.file ||= new File([r.data], r.name, { type: TYPES[ending(r)] || "application/octet-stream" }));
export function download(file, name = file.name) {
  const url = URL.createObjectURL(file),
    a = make("a", { href: url, download: name.split("/").pop() });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export async function zip(files, name = "files.zip") {
  const { pack } = await import("./engine/files.js?v=17f053cc09"),
    [r] = await pack(files, { out: "zip", level: "0", name: "files" }, { progress() {} });
  download(asFile({ ...r, file: null }), name);
}
const nouns = { picture: "pictures", movie: "a video", sound: "a recording", pdf: "a PDF", frames: "frames, GIFs or clips", any: "files", text: "a text file" };
const nameOf = (tool) => {
  const a = tool.accept || "";
  if (tool.legacy) return a === ".pdf" ? "PDFs" : tool.id === "pdf" ? "PDFs and pictures" : tool.id === "colors" ? "a picture" : "pictures";
  if (tool.all || tool.view === "picture" || tool.view === "any" || tool.view === "frames") return tool.view === "any" && a !== "*" ? "a file" : tool.one ? "a picture" : nouns[tool.view];
  return tool.view === "movie" && a.startsWith(".gif") && a.length < 24 ? "a GIF" : nouns[tool.view] || "a file";
};
// What the main button says, by the first pattern a tool's name fits.
const VERBS = [
  [/unlock/, "Unlock"], [/protect|^lock/, "Lock"], [/^pdf-sign/, "Sign"], [/^unpack/, "Open it"], [/^pack/, "Pack"], [/^rename/, "Rename"], [/^twins/, "Search"],
  [/speak|tone$/, "Make it"], [/duotone|compressor/, "Apply"], [/transcribe|caption$/, "Write it out"], [/nobg|pick/, "Cut out"],
  [/about|details|checksum|identify|hex|palette|ocr|compare/, "Look"], [/still/, "Save the frame"], [/base64/, "Convert"],
  [/compress|optimize|target|squeeze/, "Compress"], [/convert|sheet$|gif-to|gif-from|^frames|webp$|video-gif|font|doc-subs|trace|ascii/, "Convert"],
  [/join|mix|collage|stack|slideshow|song|interleave|glue/, "Put together"], [/split|extract|frames|-gif$|chunks|tiles|slice/, "Split"], [/trim|crop/, "Cut"], [/delete/, "Remove"], [/repair/, "Repair"],
];
const verb = (tool) => VERBS.find(([r]) => r.test(tool.id))?.[1] || "Apply";

// The empty stage: a word of glyphs naming what the tool takes.
export function invitation(stage, tool, choose) {
  stage.className = "stage empty";
  const c = make("canvas", { ariaHidden: "true" }),
    kinds = tool.accept === "*" ? ["ANY", "FILE"] : tool.accept.split(",").map((x) => x.slice(1).toUpperCase()).filter((x) => !/^(JPEG|TIFF|MARKDOWN|HTM|OGA|AIF|XLSM|MPEG|M4B|WEBA|HEIF|YML|MTS)$/.test(x));
  stage.replaceChildren(
    c,
    make("div", { className: "ask" }, make("strong", { textContent: "Drop " + nameOf(tool) + " here" }), make("small", { textContent: tool.accept === "*" ? "Any kind of file" : kinds.slice(0, 7).join(", ") + (kinds.length > 7 ? " and " + (kinds.length - 7) + " more" : "") }), make("button", { className: "primary", textContent: "Choose files", onclick: choose })),
  );
  return glyphs(c, { words: kinds.slice(0, 9), at: 0.55, tall: 0.56 });
}

export function studio(root, { say, reuse }) {
  let tool,
    files = [],
    o = {},
    at = 0,
    made = null,
    showing = "file",
    job = null,
    urls = [],
    view = null,
    field = null,
    fresh = 0,
    lately = 0;
  root.innerHTML = `<div class="split">
    <div class="desk">
      <div id="stage" class="stage"></div>
      <div id="timeline" hidden></div>
      <div id="strip" class="strip"></div>
    </div>
    <aside class="panel" id="side"><div id="optionsBox"></div><div id="outcome" hidden></div><div class="go"><button id="run" class="primary"></button><button id="taste" class="solid" hidden>Preview 3 seconds</button><button id="halt" class="solid" hidden>Stop</button></div><p class="muted" id="sizeNote"></p></aside>
  </div>`;
  const stage = $("#stage", root),
    strip = $("#strip", root),
    time = $("#timeline", root),
    side = $("#side", root),
    outcome = $("#outcome", root),
    go = $("#run", root),
    taste = $("#taste", root),
    halt = $("#halt", root),
    note = $("#sizeNote", root);
  const has = (kind) => tool.options?.find((x) => x.kind === kind);
  const link = (file) => {
    const u = URL.createObjectURL(file);
    urls.push(u);
    return u;
  };
  const wipe = () => {
    view?.stop?.();
    view = null;
    field?.stop();
    field = null;
    urls.forEach(URL.revokeObjectURL);
    urls = [];
    stage.replaceChildren();
    stage.className = "stage";
    time.hidden = true;
    time.replaceChildren();
  };
  const isText = () => tool.view === "text",
    isMake = () => tool.none;

  /* ---------- empty stage ---------- */
  function invite() {
    wipe();
    field = invitation(stage, tool, choose);
  }
  function choose() {
    const input = make("input", { type: "file", multiple: !tool.one, accept: tool.accept === "*" ? "" : tool.accept });
    input.onchange = () => add([...input.files]);
    input.click();
  }

  /* ---------- files ---------- */
  async function add(list) {
    const good = list.filter((f) => fits(tool, f)),
      bad = list.length - good.length;
    if (!good.length) return say(list.length === 1 ? list[0].name + " does not fit this tool." : "None of those fit this tool.", true);
    if (bad) say(bad + (bad === 1 ? " file does" : " files do") + " not fit this tool and stayed out.", true);
    if (isText()) return loadText(good[0]);
    if (tool.one) files = [];
    if (tool.view === "frames") {
      const mine = ++fresh,
        F = await import("./engine/frames.js?v=6126e2c342");
      try {
        for (const f of good)
          if (F.moving(f) && !/^(webp|png)$/.test(ending(f)) || /^(webp|png)$/.test(ending(f)) && (await animated(f))) {
            say("Opening " + f.name + "…", false, true);
            const got = await F.explode(f, { progress() {}, onstop() {} });
            if (mine !== fresh) return;
            if (!files.length && tool.options.some((x) => x.id === "fps")) o.fps = Math.round(got.fps * 10) / 10;
            files.push(...got.frames);
          } else files.push({ file: f, hold: 1 });
        say("");
        panel();
      } catch (e) {
        return say(e.message, true);
      }
    } else files.push(...good);
    stale();
    await show();
  }
  async function animated(f) {
    const d = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
    let s = "";
    for (const b of d) s += String.fromCharCode(b);
    return s.includes("acTL") || s.includes("ANIM");
  }
  const fileAt = (i) => files[i]?.file || files[i];
  function rows() {
    const frames = tool.view === "frames";
    strip.className = "strip" + (frames ? " frames" : "");
    strip.hidden = !files.length || (tool.one && !made);
    if (strip.hidden) return;
    const list = files.map((item, i) => {
      const f = fileAt(i),
        results = made?.filter((r) => r.from === f) || [];
      const row = make("article", { className: i === at ? "on" : "", draggable: !!(tool.all || frames) });
      if (frames) {
        const im = make("img", { loading: "lazy", decoding: "async", alt: "" });
        im.src = item.url ||= URL.createObjectURL(f);
        const nav = make("nav");
        const b = (text, label, fn) => nav.append(make("button", { textContent: text, title: label, ariaLabel: label + " " + (i + 1), onclick: (e) => (e.stopPropagation(), fn(), stale(), rows(), view?.refresh?.()) }));
        b("−", "Shorter hold, frame", () => (item.hold = Math.max(1, item.hold - 1)));
        b("+", "Longer hold, frame", () => item.hold++);
        b("⧉", "Duplicate frame", () => files.splice(i + 1, 0, { ...item }));
        b("×", "Drop frame", () => (files.splice(i, 1), (at = clamp(at, 0, files.length - 1)), files.length || show()));
        row.append(make("div", { className: "shot" }, im), make("small", { textContent: i + 1 + (item.hold > 1 ? " ×" + item.hold : "") }), nav);
        row.onclick = () => ((at = i), view?.seek?.(i), mark());
      } else {
        const wide = results.reduce((n, r) => n + asFile(r).size, 0),
          x = make("button", { className: "x", ariaLabel: "Remove " + f.name, textContent: "×", onclick: (e) => (e.stopPropagation(), files.splice(i, 1), (at = clamp(at, 0, files.length - 1)), stale(), show()) });
        const failed = made?.failed?.find((e) => e.file === f);
        row.append(make("b", { textContent: (ending(f) || "file").slice(0, 4) }), make("span", { textContent: f.webkitRelativePath || f.name, title: f.name }), make("small", { textContent: failed ? failed.error.message : weigh(f.size) + (results.length ? " → " + weigh(wide) : ""), className: failed ? "bad" : "" }));
        if (results.length === 1 && files.length > 1) row.append(make("button", { className: "get", textContent: "Save", onclick: (e) => (e.stopPropagation(), download(asFile(results[0]))) }));
        row.append(x);
        row.onclick = () => ((at = i), show());
      }
      row.ondragstart = (e) => (e.dataTransfer.setData("text/plain", i), (strip.dragged = i));
      row.ondragend = () => (strip.dragged = null);
      row.ondragover = (e) => strip.dragged != null && (e.preventDefault(), row.classList.add("over"));
      row.ondragleave = () => row.classList.remove("over");
      row.ondrop = (e) => {
        if (strip.dragged == null) return;
        e.preventDefault();
        e.stopPropagation();
        files.splice(i, 0, files.splice(strip.dragged, 1)[0]);
        strip.dragged = null;
        at = i;
        stale();
        rows();
        view?.refresh?.();
      };
      return row;
    });
    const more = !tool.one && make("button", { className: "more", textContent: frames ? "+" : "Add files", ariaLabel: "Add files", onclick: choose });
    strip.replaceChildren(...list, ...(more ? [more] : []));
  }
  const mark = () => [...strip.children].forEach((r, i) => r.classList.toggle("on", i === at));

  /* ---------- views ---------- */
  async function show(which) {
    if (isText() || isMake()) return;
    showing = which || (made && !made.partial ? "result" : "file");
    if (!files.length) {
      strip.hidden = true;
      invite();
      return finish();
    }
    rows();
    finish();
    wipe();
    const mine = ++fresh,
      f = fileAt(at),
      results = made && showing === "result" ? (made.partial ? made : made.filter((r) => !r.from || r.from === f)) : [];
    if (results.length) return look(results, mine);
    if (tool.view === "frames") return flipbook(mine);
    const e = ending(f);
    if (tool.view === "picture") return easel(f, mine);
    if (tool.view === "pdf" || e === "pdf") return leaves(f, mine);
    if ((tool.view === "movie" || tool.view === "any") && KIND.picture.test(e)) return e === "gif" && has("box") ? easel(f, mine) : plain(f);
    if (KIND.movie.test(e) || tool.view === "movie") return screen(f, mine);
    if (KIND.sound.test(e) || tool.view === "sound") return wave(f, mine);
    if (KIND.text.test(e)) return paper(f, mine);
    card(f);
  }
  function plain(f) {
    stage.append(make("img", { className: "fill", src: link(f), alt: f.name }));
  }
  function card(f, extra = "") {
    const c = make("canvas", { ariaHidden: "true" });
    stage.classList.add("lone");
    stage.append(c, make("p", { textContent: f.name + " · " + weigh(f.size) + extra }));
    field = glyphs(c, { words: [(ending(f) || "file").toUpperCase().slice(0, 5)], tall: 0.42, at: 0.46 });
  }
  async function paper(f, mine) {
    const t = await f.slice(0, 60000).text();
    if (mine !== fresh) return;
    const pre = make("pre", { className: "paper", textContent: t + (f.size > 60000 ? "\n…" : "") });
    pre.dataset.lenisPrevent = "";
    stage.append(pre);
  }
  async function leaves(f, mine) {
    stage.classList.add("busy");
    try {
      const { read, paint } = await import("./convert.js?v=c99fec8c20"),
        src = await read(f);
      if (mine !== fresh) return src.task?.destroy();
      stage.classList.remove("busy");
      let page = tool.run === "sign" && showing !== "result" && o.on === "last" ? src.count - 1 : 0,
        chain = Promise.resolve();
      const c = make("canvas"),
        holder = make("div", { className: "fit" }, c),
        mark = make("img", { className: "seal", alt: "", hidden: true }),
        count = make("span"),
        prev = make("button", { textContent: "‹", ariaLabel: "Previous page" }),
        next = make("button", { textContent: "›", ariaLabel: "Next page" });
      holder.append(mark);
      const seal = async () => {
        if (tool.run !== "sign" || showing === "result") return;
        const art = o.drawn || o.logo?.[0],
          on = o.on === "all" || (o.on === "first" && page === 0) || (o.on === "last" && page === src.count - 1) || o.on === "pages";
        mark.hidden = !art || !on;
        if (!art) return;
        if (mark.art !== art) {
          mark.art = art;
          mark.src = art instanceof Blob ? link(art) : art.toDataURL();
          await mark.decode().catch(() => {});
        }
        const box = c.getBoundingClientRect(),
          w = (box.width * o.scale) / 100,
          h = (w * mark.naturalHeight) / mark.naturalWidth;
        Object.assign(mark.style, { width: w + "px", left: ((box.width - w) * o.x) / 100 + "px", top: ((box.height - h) * o.y) / 100 + "px", opacity: (o.opacity ?? 100) / 100 });
      };
      const turn = () => (chain = chain.then(() => paint({ src, index: page, turn: 0 }, c, 1100)).then(() => {
        count.textContent = page + 1 + " of " + src.count;
        prev.disabled = !page;
        next.disabled = page === src.count - 1;
        seal();
      }).catch(() => {}));
      prev.onclick = () => (page--, turn());
      next.onclick = () => (page++, turn());
      stage.append(holder, make("div", { className: "pager" }, prev, count, next));
      view = { stop: () => src.task?.destroy(), change: seal };
      await turn();
    } catch (e) {
      if (mine !== fresh) return;
      stage.classList.remove("busy");
      card(f, /password|encrypted/i.test(e.message + e.name) ? " · locked" : "");
    }
  }
  /* ---------- pictures, with live preview, frames and points on top ---------- */
  function overlay(holder, natural) {
    const box = has("box"),
      boxes = has("boxes"),
      spots = has("spots");
    if (!box && !boxes && !spots) return () => {};
    const layer = make("div", { className: "layer" + (boxes ? " drawing" : spots ? " pointing" : "") });
    holder.append(layer);
    const point = (e) => {
      const b = layer.getBoundingClientRect();
      return [clamp((e.clientX - b.left) / b.width, 0, 1), clamp((e.clientY - b.top) / b.height, 0, 1)];
    };
    if (box) {
      o.box ||= { x: 0, y: 0, w: 1, h: 1 };
      const frame = make("div", { className: "frame", tabIndex: 0, ariaLabel: "Crop frame. Arrow keys move it, Shift and arrow keys resize it." }, ...["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((d) => make("i", { className: d })), make("output"));
      layer.append(frame);
      let ratio = 0;
      const draw = () => {
        const b = o.box;
        for (const [k, v] of Object.entries({ left: b.x, top: b.y, width: b.w, height: b.h })) frame.style[k] = v * 100 + "%";
        frame.lastChild.textContent = Math.round(b.w * natural.w) + " × " + Math.round(b.h * natural.h);
      };
      const put = (b) => ((o.box = b), draw(), changed("box"));
      actions.shape = (key, reset) => {
        ratio = ratioOf(key, natural.w / natural.h);
        if (reset || !ratio) return reset && put({ x: 0, y: 0, w: 1, h: 1 });
        const k = (ratio * natural.h) / natural.w,
          w = Math.min(1, k),
          h = w / k;
        put({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
      };
      frame.onkeydown = (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        const b = { ...o.box },
          [x, y] = [d[0] / natural.w * 4, d[1] / natural.h * 4];
        if (e.shiftKey) (b.w = clamp(b.w + x, 0.01, 1 - b.x)), (b.h = clamp(ratio ? (b.w * natural.w) / ratio / natural.h : b.h + y, 0.01, 1 - b.y));
        else (b.x = clamp(b.x + x, 0, 1 - b.w)), (b.y = clamp(b.y + y, 0, 1 - b.h));
        put(b);
      };
      layer.onpointerdown = (e) => {
        e.preventDefault();
        layer.setPointerCapture(e.pointerId);
        const grip = e.target.tagName === "I" ? e.target.className : e.target === layer ? "new" : "all",
          [x0, y0] = point(e),
          b0 = { ...o.box };
        layer.onpointermove = (m) => {
          const [x, y] = point(m);
          let b = { ...b0 };
          if (grip === "all") (b.x = clamp(b0.x + x - x0, 0, 1 - b.w)), (b.y = clamp(b0.y + y - y0, 0, 1 - b.h));
          else {
            let l = b0.x, r = b0.x + b0.w, t = b0.y, d = b0.y + b0.h;
            if (grip === "new") (l = Math.min(x, x0)), (r = Math.max(x, x0)), (t = Math.min(y, y0)), (d = Math.max(y, y0));
            else {
              if (grip.includes("w")) l = Math.min(x, r - 0.01);
              if (grip.includes("e")) r = Math.max(x, l + 0.01);
              if (grip.includes("n")) t = Math.min(y, d - 0.01);
              if (grip.includes("s")) d = Math.max(y, t + 0.01);
            }
            b = { x: l, y: t, w: Math.max(0.01, r - l), h: Math.max(0.01, d - t) };
            if (ratio) {
              const k = (natural.w / natural.h) / ratio;
              if (grip === "n" || grip === "s") b.w = b.h / k;
              else b.h = b.w * k;
              const fit = Math.min(1, (grip.includes("w") ? r : 1 - b.x) / b.w, (grip.includes("n") ? d : 1 - b.y) / b.h);
              b.w *= fit;
              b.h *= fit;
              if (grip.includes("w")) b.x = r - b.w;
              if (grip.includes("n")) b.y = d - b.h;
            }
          }
          o.box = b;
          draw();
        };
        layer.onpointerup = layer.onpointercancel = () => ((layer.onpointermove = null), changed("box"));
      };
      draw();
      return draw;
    }
    if (boxes) {
      const draw = () => layer.replaceChildren(...o.boxes.map((b, i) => {
        const el = make("div", { className: "patch" }, make("button", { textContent: "×", ariaLabel: "Remove area " + (i + 1), onpointerdown: (e) => e.stopPropagation(), onclick: () => ((o.boxes = o.boxes.filter((_, j) => j !== i)), draw(), changed("boxes")) }));
        for (const [k, v] of Object.entries({ left: b.x, top: b.y, width: b.w, height: b.h })) el.style[k] = v * 100 + "%";
        return el;
      }));
      layer.onpointerdown = (e) => {
        e.preventDefault();
        layer.setPointerCapture(e.pointerId);
        const [x0, y0] = point(e),
          kept = o.boxes;
        layer.onpointermove = (m) => {
          const [x, y] = point(m);
          o.boxes = [...kept, { x: Math.min(x, x0), y: Math.min(y, y0), w: Math.abs(x - x0), h: Math.abs(y - y0) }];
          draw();
        };
        layer.onpointerup = layer.onpointercancel = () => {
          layer.onpointermove = layer.onpointerup = null;
          o.boxes = o.boxes.filter((b) => b.w > 0.004 && b.h > 0.004);
          draw();
          changed("boxes");
        };
      };
      draw();
      return draw;
    }
    const shade = make("canvas", { className: "shade" });
    let round = 0;
    const draw = async () => {
      layer.replaceChildren(shade, ...o.spots.map((s) => Object.assign(make("b", { className: s.keep === false ? "no" : "" }), { style: `left:${s.x * 100}%;top:${s.y * 100}%` })));
      const mine = ++round;
      if (tool.run !== "pickOut") return;
      if (!o.spots.length) return (shade.width = 1);
      layer.classList.add("busy");
      try {
        const { select } = await import("./engine/mind.js?v=ded1d13bc7"),
          got = await select(fileAt(at), o.spots, { progress: (p, l) => mine === round && p < 0.5 && say(l + ", " + Math.round(p * 200) + "%", false, true), stopped: false });
        if (mine !== round || !shade.isConnected) return;
        say("");
        const k = Math.min(1, 1200 / Math.max(got.mask.width, got.mask.height));
        shade.width = got.mask.width * k;
        shade.height = got.mask.height * k;
        const g = shade.getContext("2d");
        // Dim everything that is not picked.
        g.fillStyle = "#050506cc";
        g.fillRect(0, 0, shade.width, shade.height);
        g.globalCompositeOperation = "destination-out";
        g.drawImage(got.mask, 0, 0, shade.width, shade.height);
      } catch (e) {
        if (mine === round && !e.stopped) say(e.message, true);
      } finally {
        if (mine === round) layer.classList.remove("busy");
      }
    };
    layer.onclick = (e) => {
      const [x, y] = point(e),
        s = { x, y, keep: !(e.altKey || actions.keep === false) };
      o.spots = spots.single ? [s] : [...o.spots, s];
      draw();
      changed("spots");
    };
    draw();
    return draw;
  }
  async function easel(f, mine) {
    stage.classList.add("busy");
    let P, base, whole;
    try {
      P = await import("./engine/pixels.js?v=95cadbf5b6");
      whole = await P.decode(f, { ctx: { progress() {}, onstop() {} } });
    } catch (e) {
      if (mine !== fresh) return;
      stage.classList.remove("busy");
      card(f);
      return say(e.message, true);
    }
    if (mine !== fresh) return;
    stage.classList.remove("busy");
    const k = Math.min(1, [1400, 1000, 760][window.Pace?.level || 0] / Math.max(whole.width, whole.height));
    base = k < 1 ? P.scaled(whole, Math.round(whole.width * k), Math.round(whole.height * k)) : P.copy(whole);
    const natural = { w: whole.width, h: whole.height },
      c = make("canvas"),
      holder = make("div", { className: "fit checks" }, c),
      live = tool.paint && !has("box");
    whole.close?.();
    const put = (image) => {
      c.width = image.width;
      c.height = image.height;
      c.getContext("2d").drawImage(image, 0, 0);
    };
    put(base);
    stage.append(holder);
    let redraw = overlay(holder, natural),
      queued = false,
      working = false,
      peeking = false;
    const paint = async () => {
      if (!live || peeking) return;
      if (working) return (queued = true);
      working = true;
      try {
        const out = await tool.paint(P.copy(base), tool.prepare ? tool.prepare(o) : o, k);
        if (mine === fresh && !peeking) put(out);
      } catch (e) {
        if (mine === fresh) put(base);
        console.warn(e);
      }
      working = false;
      if (queued && mine === fresh) (queued = false), requestAnimationFrame(paint);
    };
    if (live) {
      const b = make("button", { className: "peek", textContent: "Hold for original" });
      const on = (v) => ((peeking = v), v ? put(base) : paint());
      b.onpointerdown = () => on(true);
      b.onpointerup = b.onpointerleave = () => peeking && on(false);
      b.onkeydown = (e) => e.key === " " && !e.repeat && on(true);
      b.onkeyup = () => peeking && on(false);
      stage.append(b);
    }
    actions.redraw = () => redraw();
    actions.sample = (done) => {
      say("Click a color in the picture.");
      put(base);
      peeking = true;
      holder.classList.add("sampling");
      holder.onclick = (e) => {
        const b = c.getBoundingClientRect(),
          d = P.copy(base).getContext("2d").getImageData(clamp(((e.clientX - b.left) / b.width) * base.width, 0, base.width - 1) | 0, clamp(((e.clientY - b.top) / b.height) * base.height, 0, base.height - 1) | 0, 1, 1).data;
        holder.onclick = null;
        holder.classList.remove("sampling");
        peeking = false;
        done("#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""));
      };
    };
    view = { change: (id) => (["box", "boxes", "spots"].includes(id) && !live ? 0 : paint()) };
    paint();
  }
  /* ---------- video and sound ---------- */
  function transport(media, length) {
    const span = has("span");
    if (!span) return;
    time.hidden = false;
    const track = make("div", { className: "track" }),
      held = make("div", { className: "held" }),
      head = make("div", { className: "head" });
    const grip = (side) => make("button", { type: "button", className: "grip " + side, role: "slider", ariaLabel: { a: "Start", b: "End" }[side], ariaValueMin: 0, ariaValueMax: length.toFixed(1) });
    const a = grip("a"),
      b = grip("b"),
      from = make("input", { type: "number", step: 0.1, min: 0, ariaLabel: span.single ? "Moment, in seconds" : "Start, in seconds" }),
      to = make("input", { type: "number", step: 0.1, min: 0, ariaLabel: "End, in seconds" }),
      total = make("span");
    let s = o[span.id] || { from: 0, to: span.single ? 0 : Math.min(length, span.most || length) };
    if (s.to > length || s.from >= length) s = { from: 0, to: Math.min(length, span.most || length) };
    const draw = () => {
      a.style.left = (s.from / length) * 100 + "%";
      b.style.left = (s.to / length) * 100 + "%";
      held.style.left = a.style.left;
      held.style.width = ((s.to - s.from) / length) * 100 + "%";
      a.ariaValueNow = s.from.toFixed(1);
      b.ariaValueNow = s.to.toFixed(1);
      if (document.activeElement !== from) from.value = s.from.toFixed(1);
      if (document.activeElement !== to) to.value = s.to.toFixed(1);
      total.textContent = span.single ? "of " + clock(length) : clock(s.to - s.from) + " kept of " + clock(length);
    };
    const put = (side, t, quiet) => {
      const most = span.most || Infinity;
      if (span.single) s = { from: clamp(t, 0, Math.max(0, length - 0.05)), to: 0 };
      else if (side === "a") (s = { from: clamp(t, 0, s.to - 0.1), to: s.to }), s.to - s.from > most && (s.to = s.from + most);
      else (s = { from: s.from, to: clamp(t, s.from + 0.1, length) }), s.to - s.from > most && (s.from = s.to - most);
      o[span.id] = s;
      draw();
      if (media) media.currentTime = side === "a" ? s.from : s.to;
      if (!quiet) changed(span.id);
    };
    track.onpointerdown = (e) => {
      e.preventDefault();
      const box = track.getBoundingClientRect(),
        t = ((e.clientX - box.left) / box.width) * length,
        side = span.single || (e.target !== b && (e.target === a || Math.abs(t - s.from) < Math.abs(t - s.to))) ? "a" : "b";
      track.setPointerCapture(e.pointerId);
      const slide = (m) => put(side, ((m.clientX - box.left) / box.width) * length, true);
      slide(e);
      track.onpointermove = slide;
      track.onpointerup = track.onpointercancel = () => ((track.onpointermove = track.onpointerup = null), changed(span.id));
    };
    for (const [el, side] of [[a, "a"], [b, "b"]])
      el.onkeydown = (e) => {
        const d = { ArrowLeft: -0.1, ArrowRight: 0.1, PageDown: -1, PageUp: 1 }[e.key];
        if (d) e.preventDefault(), put(side, (side === "a" ? s.from : s.to) + d * (e.shiftKey ? 10 : 1));
      };
    from.onchange = () => (put("a", +from.value || 0), draw());
    to.onchange = () => (put("b", +to.value || length), draw());
    track.append(held, a, ...(span.single ? [] : [b]), head);
    time.append(track, make("div", { className: "times" }, from, ...(span.single ? [] : [make("span", { textContent: "to" }), to]), total));
    o[span.id] = s;
    draw();
    if (!media) return track;
    const tick = () => {
      if (!time.contains(track)) return;
      head.style.left = (media.currentTime / length) * 100 + "%";
      // Playing stays inside the part that is kept.
      if (!media.paused && !span.single && media.currentTime >= s.to) media.currentTime = s.from;
      requestAnimationFrame(tick);
    };
    tick();
    return track;
  }
  async function lengthOf(f) {
    const { probe } = await import("./engine/ff.js?v=98543b82ef");
    return probe(f, { progress() {}, onstop() {} });
  }
  async function screen(f, mine) {
    const v = make("video", { src: link(f), controls: !has("box"), playsInline: true, preload: "auto", muted: true, loop: true });
    const holder = make("div", { className: "fit" }, v);
    const ok = await new Promise((r) => {
      v.onloadeddata = () => r(v.videoWidth > 0);
      v.onerror = () => r(false);
      setTimeout(() => r(v.readyState > 1 && v.videoWidth > 0), 5000);
    });
    if (mine !== fresh) return;
    let info;
    if (!ok) {
      // The browser cannot play it, the engine still can: show one frame.
      stage.classList.add("busy");
      try {
        info = await lengthOf(f);
        const { still: grab } = await import("./engine/media.js?v=3ba5e80763"),
          shot = grab && [].concat(await grab(f, { at: { from: Math.min(1, info.length / 3) }, type: "jpg" }, { progress() {}, onstop() {} }))[0];
        if (mine !== fresh) return;
        if (!shot) throw Error();
        const im = make("img", { src: link(new Blob([shot.data])), alt: "" });
        await im.decode();
        holder.replaceChildren(im);
        stage.append(make("p", { className: "aside", textContent: "This browser cannot play " + ending(f).toUpperCase() + ", but the tool can work on it." }));
      } catch {
        if (mine !== fresh) return;
        stage.classList.remove("busy");
        return card(f);
      }
      stage.classList.remove("busy");
    }
    stage.prepend(holder);
    v.muted = false;
    actions.redraw = overlay(holder, { w: info?.width || v.videoWidth, h: info?.height || v.videoHeight });
    const length = Number.isFinite(v.duration) && v.duration ? v.duration : info?.length || (await lengthOf(f)).length;
    if (mine !== fresh) return;
    if (length) transport(ok ? v : null, length);
    view = { media: v, length, stop: () => (v.pause(), v.removeAttribute("src"), v.load()) };
    finish();
  }
  async function peaks(f) {
    const audio = new OfflineAudioContext(1, 1, 8000),
      data = (await audio.decodeAudioData(await f.arrayBuffer())).getChannelData(0),
      n = 640,
      out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let top = 0;
      for (let j = Math.floor((i * data.length) / n), end = Math.floor(((i + 1) * data.length) / n); j < end; j++) top = Math.max(top, Math.abs(data[j]));
      out[i] = top;
    }
    const most = Math.max(0.05, ...out);
    return { bars: out.map((v) => v / most), length: data.length / 8000 };
  }
  async function wave(f, mine, solo) {
    const c = make("canvas", { className: "wave" }),
      a = make("audio", { src: link(f), controls: true });
    stage.classList.add("sound");
    stage.append(c, a);
    view = { media: a, stop: () => a.pause() };
    let p;
    try {
      p = f.size < 1.2e8 && (await peaks(f));
    } catch {}
    if (mine !== fresh) return;
    let length = p?.length;
    if (!length) length = Number.isFinite(a.duration) && a.duration ? a.duration : (await lengthOf(f).catch(() => ({}))).length;
    if (mine !== fresh) return;
    const draw = () => {
      if (!c.isConnected) return;
      const w = (c.width = c.clientWidth * Math.min(2, devicePixelRatio)),
        h = (c.height = c.clientHeight * Math.min(2, devicePixelRatio)),
        g = c.getContext("2d"),
        n = Math.floor(w / 6);
      const s = !solo && has("span") && o.span;
      for (let i = 0; i < n; i++) {
        const v = p ? Math.max(...p.bars.slice(Math.floor((i * 640) / n), Math.floor(((i + 1) * 640) / n) + 1)) : 0.04,
          t = (i / n) * length,
          on = !s || (t >= s.from && t <= s.to);
        g.fillStyle = t < a.currentTime ? "#fff" : on ? "#8f9098" : "#3a3b41";
        const y = Math.max(3, v * h * 0.86);
        g.beginPath();
        g.roundRect(i * 6 + 1, (h - y) / 2, 3.4, y, 2);
        g.fill();
      }
      if (!a.paused) requestAnimationFrame(draw);
    };
    a.onplay = a.onseeked = a.ontimeupdate = draw;
    c.onclick = (e) => ((a.currentTime = (e.offsetX / c.clientWidth) * length), draw());
    if (!solo && length) transport(a, length);
    view = { media: a, length, change: draw, stop: () => a.pause() };
    draw();
    finish();
  }
  /* ---------- frames ---------- */
  async function flipbook(mine) {
    const F = await import("./engine/frames.js?v=6126e2c342"),
      P = await import("./engine/pixels.js?v=95cadbf5b6");
    if (mine !== fresh) return;
    const c = make("canvas"),
      play = make("button", { className: "peek", textContent: "Pause" }),
      cache = new Map();
    stage.append(make("div", { className: "fit checks" }, c), play);
    const g = c.getContext("2d", { willReadFrequently: true });
    let on = true,
      i = 0,
      next = 0,
      left = 0,
      list,
      first,
      going = false;
    const image = async (f) => {
      if (!cache.has(f)) {
        if (cache.size > 160) {
          const [old] = cache.keys();
          (await cache.get(old).catch(() => {}))?.close?.();
          cache.delete(old);
        }
        cache.set(f, P.decode(f, { ctx: { progress() {}, onstop() {} } }));
      }
      return cache.get(f);
    };
    const refresh = async () => {
      list = F.order(files.map((f, n) => ({ ...f, n })), o);
      if (!files.length) return;
      first = await image(files[0].file);
      const [w, h] = F.frameSize(first, o, 900);
      if (c.width !== w || c.height !== h) (c.width = w), (c.height = h);
      if (!on) draw();
    };
    const draw = async () => {
      const item = list[clamp(i, 0, list.length - 1)];
      if (!item) return;
      const im = await image(item.file);
      if (mine === fresh) F.compose(g, im, o);
      if (at !== item.n && files.length < 400) (at = item.n), mark();
    };
    const tick = async (now) => {
      if (mine !== fresh || !c.isConnected) return;
      requestAnimationFrame(tick);
      if (!on || going || now < next || !list?.length) return;
      next = Math.max(now - 40, next) + 1000 / clamp(o.fps, 0.1, 60);
      if (left-- > 0) return;
      going = true;
      i = (i + 1) % list.length;
      left = (list[i].hold || 1) - 1;
      await draw().catch(() => {});
      going = false;
    };
    play.onclick = () => ((on = !on), (play.textContent = on ? "Pause" : "Play"));
    actions.sample = (done) => {
      say("Click a color in the picture.");
      on = false;
      play.textContent = "Play";
      const key = o.key;
      o.key = false;
      draw();
      c.classList.add("sampling");
      c.onclick = (e) => {
        const b = c.getBoundingClientRect(),
          d = g.getImageData(((e.clientX - b.left) / b.width) * c.width, ((e.clientY - b.top) / b.height) * c.height, 1, 1).data;
        c.onclick = null;
        c.classList.remove("sampling");
        o.key = key;
        on = true;
        play.textContent = "Pause";
        done("#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""));
      };
    };
    view = {
      refresh,
      change: refresh,
      seek: (n) => ((on = false), (play.textContent = "Play"), (i = Math.max(0, list.findIndex((x) => x.n === n))), draw()),
      stop: () => cache.forEach((p) => p.then((im) => im.close?.()).catch(() => {})),
    };
    await refresh();
    requestAnimationFrame(tick);
  }
  /* ---------- results ---------- */
  async function look(results, mine) {
    let k = 0;
    const show = async () => {
      const f = asFile(results[k]),
        e = ending(f);
      if (KIND.picture.test(e) && f.size < 8e7) stage.append(make("div", { className: "fit checks" }, make("img", { src: link(f), alt: f.name })));
      else if (KIND.movie.test(e) && document.createElement("video").canPlayType(TYPES[e] || "")) stage.append(make("div", { className: "fit" + (["webm", "mov"].includes(e) ? " checks" : "") }, make("video", { src: link(f), controls: true, loop: true, autoplay: true, muted: true, playsInline: true })));
      else if (KIND.sound.test(e)) await wave(f, mine, true);
      else if (e === "pdf") await leaves(f, mine);
      else if (KIND.text.test(e)) await paper(f, mine);
      else card(f);
    };
    await show();
    if (results.length > 1 && mine === fresh) {
      const nav = make("div", { className: "tabs" });
      results.slice(0, 60).forEach((r, i) => nav.append(make("button", { textContent: r.name.split("/").pop(), title: r.name, className: i === k ? "on" : "", onclick: async () => {
        const again = ++fresh;
        mine = again;
        k = i;
        wipe();
        await show();
        if (mine === fresh) stage.append(nav), [...nav.children].forEach((b, j) => b.classList.toggle("on", j === k));
      } })));
      stage.append(nav);
    }
  }
  function finish() {
    const n = files.length,
      done = made && !made.partial && made.length;
    side.classList.toggle("done", !!done);
    outcome.hidden = !done;
    go.hidden = isText() || (isMake() && tool.live && !tool.again);
    go.disabled = !isMake() && !n;
    go.className = done ? "solid" : "primary";
    go.textContent = done ? "Run again" : isMake() ? (tool.again ? "Another" : verb(tool)) : verb(tool) + (n > 1 && !tool.all ? " " + n + " files" : "");
    taste.hidden = !(tool.view === "movie" && tool.engine === "media" && (tool.run === "filter" || !tool.run) && !has("span") && view?.length > 8 && !job);
    note.textContent = tool.size && !done ? "The first use downloads " + tool.size + " MB to this browser. Your files stay here." : "";
    if (!done) return;
    const total = made.reduce((s, r) => s + asFile(r).size, 0),
      before = [...new Set(made.map((r) => r.from).filter(Boolean))].reduce((s, f) => s + f.size, 0),
      change = before && made.every((r) => r.from) ? Math.round((1 - total / before) * 100) : 0;
    const big = make("p", { className: "sum" }, make("b", { textContent: weigh(total) }), make("span", { textContent: Math.abs(change) >= 1 && before ? Math.abs(change) + "% " + (change > 0 ? "smaller" : "larger") + ", from " + weigh(before) : made.length > 1 ? made.length + " files" : made[0].name.split("/").pop() }));
    const notes = [...new Set(made.map((r) => r.note).filter(Boolean))].slice(0, 3);
    const all = make("button", { className: "primary", textContent: made.length > 1 ? "Download all, as ZIP" : "Download" });
    all.onclick = () => (made.length > 1 ? zip(made.map(asFile), tool.id + ".zip").catch((e) => say(e.message, true)) : download(asFile(made[0])));
    const flip = files.length && make("button", { className: "solid", textContent: showing === "result" ? "Show original" : "Show result", onclick: () => show(showing === "result" ? "file" : "result") });
    outcome.replaceChildren(big, ...notes.map((t) => make("p", { className: "muted", textContent: t })), ...(made.failed?.length ? [make("p", { className: "bad", textContent: made.failed.length + " could not be done. See the list." })] : []), all, make("div", { className: "row" }, ...(flip ? [flip] : []), make("button", { className: "solid", textContent: "Use in another tool", onclick: () => reuse(made.map(asFile)) })));
  }
  function stale() {
    if (made) (made = null), !isText() && !isMake() && rows();
    outcome.hidden = true;
    finish();
  }

  /* ---------- running ---------- */
  async function run(extra) {
    if (job) return;
    const stops = [];
    job = { stopped: false };
    const mine = job;
    field?.stop();
    const veil = make("div", { className: "veil" }),
      c = make("canvas", { ariaHidden: "true" }),
      words = make("p", { textContent: "Starting" });
    veil.append(c, words);
    // Quick jobs finish before the curtain would be noticed.
    let ink;
    const curtain = setTimeout(() => {
      stage.append(veil);
      ink = glyphs(c, { words: ["0%"], tall: 0.34, at: 0.44 });
      ink.progress(0);
    }, 180);
    const lock = (on) => {
      side.querySelectorAll("#optionsBox input,#optionsBox select,#optionsBox button,#optionsBox textarea").forEach((x) => (x.disabled = on));
      strip.inert = on;
      go.hidden = on;
      halt.hidden = !on;
      if (on) taste.hidden = true;
    };
    lock(true);
    view?.media?.pause();
    let last = 0;
    const ctx = {
      get stopped() { return mine.stopped; },
      onstop: (fn) => stops.push(fn),
      progress(part, label) {
        const p = clamp(part || 0, 0, 1);
        if (p < last - 0.2 || p > last) last = p;
        ink?.say(Math.round(last * 100) + "%");
        ink?.progress(last);
        if (label) words.textContent = label;
      },
    };
    halt.onclick = () => {
      mine.stopped = true;
      stops.forEach((fn) => fn());
    };
    try {
      const input = tool.view === "frames" ? files : extra ? [fileAt(at)] : files,
        list = await perform(tool, isMake() ? [] : input, { ...o, ...extra }, ctx);
      if (mine.stopped) throw Object.assign(Error(), { stopped: true });
      if (!list.length) throw Error("Nothing came out. Try other settings.");
      list.partial = !!extra;
      made = list;
      if (list.failed?.length) say(list.failed.length + " of " + files.length + " could not be done.", true);
      return true;
    } catch (e) {
      if (!e.stopped && !mine.stopped) {
        console.error(e);
        say(/encrypted|password/i.test(e.name + e.message) && tool.id !== "pdf-unlock" && !/password/i.test(e.message) ? "This PDF is locked. Unlock it first." : e.message || "That did not work.", true);
      } else say("Stopped.");
    } finally {
      clearTimeout(curtain);
      ink?.progress(1);
      ink?.stop();
      veil.remove();
      job = null;
      lock(false);
      if (isMake()) {
        if (made && !tool.live) await look(made, (wipe(), ++fresh));
        finish();
      } else await show(made ? "result" : "file");
      // Bring what came out back into view if the page was scrolled past it.
      const top = root.getBoundingClientRect().top;
      if (made && (top < 40 || top > innerHeight * 0.5)) {
        const y = scrollY + top - 100;
        window.Site?.lenis ? window.Site.lenis.scrollTo(y, { duration: 0.7 }) : scrollTo({ top: y });
      }
    }
  }
  go.onclick = () => {
    if (isMake() && tool.live) return generate();
    made = null;
    run();
  };
  taste.onclick = () => {
    const t = Math.min(view.media?.currentTime || 0, Math.max(0, view.length - 3));
    run({ span: { from: t, to: t + 3 } }).then((ok) => {
      if (!ok) return;
      stage.append(make("p", { className: "aside", textContent: "A 3 second preview" }));
      const back = make("button", { className: "peek", textContent: "Back to the video", onclick: () => ((made = null), show()) });
      stage.append(back);
    });
  };

  /* ---------- text in, text out ---------- */
  let input, output;
  async function transform() {
    const mine = ++lately;
    if (!input.value) return (output.value = ""), (note.textContent = "");
    try {
      const engine = await warm(tool),
        r = await engine[tool.run](input.value, tool.prepare ? tool.prepare(o) : o, { progress() {} }, tool);
      if (mine !== lately) return;
      output.value = r.text ?? r;
      note.textContent = r.note || "";
      output.classList.remove("wrong");
    } catch (e) {
      if (mine !== lately) return;
      output.value = "";
      note.textContent = e.message;
      output.classList.add("wrong");
    }
  }
  function writing(keep) {
    wipe();
    strip.hidden = true;
    stage.className = "stage desks";
    side.hidden = !tool.options?.length;
    const box = (label, props) => {
      const t = make("textarea", { spellcheck: false, ariaLabel: label, ...props });
      t.dataset.lenisPrevent = "";
      return t;
    };
    input = box("Text to work on", { value: keep ?? tool.sample ?? "", placeholder: tool.hint || "Type, paste or drop a text file" });
    output = box("Result", { readOnly: true, placeholder: "The result appears here" });
    let wait;
    input.oninput = () => (clearTimeout(wait), (wait = setTimeout(transform, input.value.length > 50000 ? 350 : 60)));
    stage.append(
      make("div", { className: "slab" }, make("div", { className: "bar" }, make("span", { className: "name", textContent: "In" }), make("button", { className: "solid", textContent: "Open file", onclick: choose }), make("button", { className: "solid", textContent: "Clear", onclick: () => ((input.value = ""), transform(), input.focus()) })), input),
      make("div", { className: "slab" }, make("div", { className: "bar" }, make("span", { className: "name", textContent: "Out" }), make("button", { className: "solid", textContent: "Copy", onclick: () => copy(output.value) }), make("button", { className: "solid", textContent: "Download", onclick: () => output.value && download(new File([output.value], "text." + (tool.end || "txt"))) })), output),
    );
    if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true }), input.select();
    transform();
  }
  async function copy(text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      say("Copied");
    } catch {
      say("The clipboard is not available. Select the text and copy it.", true);
    }
  }
  async function loadText(f) {
    if (f.size > 2e7) return say("That is too long for this tool. It takes up to 20 MB.", true);
    const { readText } = await import("./formats.js?v=70c1da6cc5"),
      t = await readText(f);
    if (t.includes("\0")) return say(f.name + " is not a text file.", true);
    if (input) (input.value = t), transform();
    else writing(t);
  }

  /* ---------- things made from nothing ---------- */
  async function generate() {
    const mine = ++lately;
    try {
      const list = await perform(tool, [], o, { progress() {}, onstop() {} });
      if (mine !== lately) return;
      made = list;
      const old = urls;
      urls = [];
      const main = list[0],
        f = asFile(main),
        words = KIND.text.test(ending(f)) && ending(f) !== "svg";
      let el;
      if (words) {
        el = make("pre", { className: "paper big", textContent: (await f.text()).slice(0, 60000) });
        el.dataset.lenisPrevent = "";
      } else {
        el = make("img", { src: link(f), alt: "" });
        await el.decode().catch(() => {});
        el = make("div", { className: "fit checks" }, el);
      }
      if (mine !== lately) return;
      const side = list[1] && KIND.text.test(ending(list[1])) && ending(list[1]) !== "svg" && make("pre", { className: "caption", textContent: (await asFile(list[1]).text()).slice(0, 3000) });
      stage.className = "stage" + (words ? " words" : "");
      stage.replaceChildren(el, ...(side ? [side] : []));
      old.forEach(URL.revokeObjectURL);
      outcome.hidden = false;
      outcome.replaceChildren(
        ...(main.note ? [make("p", { className: "muted", textContent: main.note })] : []),
        ...(words ? [make("button", { className: "primary", textContent: "Copy", onclick: async () => copy(await f.text()) })] : []),
        make("div", { className: "row wrap" }, ...list.map((r, i) => make("button", { className: i || words ? "solid" : "primary", textContent: "Download " + ending(r).toUpperCase(), onclick: () => download(asFile(r)) }))),
      );
      note.textContent = "";
    } catch (e) {
      if (mine !== lately) return;
      note.textContent = e.message;
    }
  }

  /* ---------- in and out ---------- */
  const actions = {};
  let beat;
  function changed(id) {
    if (isText()) return transform();
    if (isMake()) {
      if (tool.live) clearTimeout(beat), (beat = setTimeout(generate, 90));
      else stale();
      return;
    }
    const was = made;
    stale();
    if (was) return show("file");
    view?.change?.(id);
  }
  function panel() {
    $("#optionsBox", root).replaceChildren(controls(tool, o, changed, actions));
  }
  return {
    get busy() { return !!job; },
    get drop() { return field; },
    accepts: () => tool?.accept,
    add,
    async open(next, { preset = {}, list = [] } = {}) {
      tool = next;
      o = { ...defaults(tool), ...preset };
      files = [];
      at = 0;
      made = null;
      input = output = null;
      for (const k of Object.keys(actions)) delete actions[k];
      note.textContent = "";
      outcome.hidden = true;
      side.classList.remove("done");
      side.hidden = false;
      panel();
      taste.hidden = halt.hidden = true;
      // Start fetching the engine while the file is being chosen.
      warm(tool)?.catch?.(() => {});
      if (isText()) return writing(), list[0] && loadText(list[0]), finish();
      if (isMake()) {
        wipe();
        strip.hidden = true;
        finish();
        if (tool.live) return generate();
        const c = make("canvas", { ariaHidden: "true" });
        stage.className = "stage lone";
        stage.append(c);
        field = glyphs(c, { words: [tool.engine === "mind" ? "SPEAK" : "TONE"], tall: 0.36, at: 0.48 });
        return;
      }
      if (list.length) return add(list);
      show();
    },
    close() {
      if (job) halt.onclick();
      fresh++;
      lately++;
      files.forEach((f) => f.url && URL.revokeObjectURL(f.url));
      files = [];
      made = null;
      wipe();
    },
  };
}
