import { FILES, pick, seg, num, slide, color, colors, yes, span, box, is, quality, gifLook, loop } from "./options.js?v=5548c76a0e";
import { even, cropOf, turns, marking } from "./video.js?v=4d84e125c0";
const { picture, movie, moving } = FILES;
const anims = moving + ",.mp4,.webm,.mov";
const see = (o) => !["mp4", "jpg"].includes(o.out);
export const outs = { gif: "GIF", webm: "WebM", mp4: "MP4", mov: "MOV, for editors", webp: "WebP", apng: "APNG", sheet: "Sprite sheet", png: "Separate PNGs" };
// The frame studio. Every "frames to something" tool is this one, set up.
export const studio = (first, more = {}) => [
  pick("out", "Save as", outs, first),
  num("fps", "Frames a second", more.fps || 12, 0.1, 60, { step: 0.1 }),
  pick("order", "Play", { forward: "Forward", reverse: "Backward", boomerang: "Forward, then back" }),
  slide("blend", "Dissolve between frames", 0, 0, 12, " extra", { hint: "Adds crossfaded frames so slow stills melt together." }),
  seg("back", "Background", { clear: "Transparent", solid: "Color" }, more.back || "clear", { when: see }),
  color("color", "Background color", "#ffffff", { when: (o) => o.back === "solid" || !see(o) }),
  yes("key", "Make a color see-through", false, { when: (o) => o.back === "clear" || o.back === "solid" }),
  color("keyColor", "Color to clear", "#ffffff", { when: (o) => o.key, sample: true }),
  slide("reach", "How close a match", 12, 0, 80, "%", { when: (o) => o.key }),
  slide("soft", "Soft edge", 6, 0, 40, "%", { when: (o) => o.key }),
  num("width", "Width", "", 2, 4096, { blank: true }),
  num("height", "Height", "", 2, 4096, { blank: true, hint: "Empty keeps the first frame's size." }),
  pick("fit", "Odd sizes", { contain: "Show it all", fill: "Fill the frame", stretch: "Stretch" }),
  yes("pixels", "Keep pixel art crisp"),
  loop({ when: is("out", "gif", "webp", "apng") }),
  num("repeat", "Times to play", 1, 1, 100, { when: is("out", "webm", "mp4", "mov") }),
  ...gifLook(),
  slide("edge", "Edge cutoff", 128, 1, 254, "", { when: (o) => o.out === "gif" && o.back === "clear", hint: "A GIF pixel is either there or not. This is where the line falls." }),
  yes("lossless", "Lossless", false, { when: is("out", "webp") }),
  slide("quality", "Quality", 85, 10, 100, "%", { when: (o) => ["webm", "mp4", "webp"].includes(o.out) && !(o.out === "webp" && o.lossless) }),
  num("across", "Frames across", "", 1, 200, { blank: true, when: is("out", "sheet") }),
  num("gap", "Gap", 0, 0, 200, { when: is("out", "sheet") }),
];
const S = (id, title, desc, first, more) => ({ id, title, desc, engine: "frames", run: "make", view: "frames", all: true, accept: picture + ",.apng,.mp4,.webm,.mov,.m4v,.mkv,.avi,.zip", options: studio(first, more), ...more?.tool });
const G = (id, title, desc, options, more) => ({ id: "gif-" + id, title, desc, engine: "media", run: "filter", each: true, view: "movie", accept: moving, options, ...more });
const out = (first = "same") => pick("out", "Save as", { same: "Same as the original", gif: "GIF", webp: "WebP", apng: "APNG", mp4: "MP4", webm: "WebM" }, first);
export default {
  id: "motion", title: "GIF & frames", desc: "Animate, edit, recolor, optimize", icon: "M4 6h16v12H4z M8 6v12M16 6v12M4 10h4M4 14h4M16 10h4M16 14h4",
  groups: [
    { title: "From frames", tools: [
      S("frames-gif", "Frames to GIF", "Order, timing, exact colors and transparency.", "gif"),
      S("frames-webm", "Frames to transparent WebM", "Real see-through video for the web.", "webm", { fps: 24 }),
      S("frames-mp4", "Frames to MP4", "Image sequences and renders to video.", "mp4", { fps: 24 }),
      S("frames-mov", "Frames to transparent MOV", "ProRes 4444 for Premiere, Final Cut and Resolve.", "mov", { fps: 24 }),
      S("frames-webp", "Frames to WebP", "Animated, with soft transparent edges.", "webp"),
      S("frames-apng", "Frames to APNG", "Lossless animation that works everywhere PNG does.", "apng"),
      S("frames-sheet", "Frames to sprite sheet", "One picture plus a JSON map for games.", "sheet"),
      S("gif-editor", "GIF frame editor", "Open a GIF, then reorder, hold or drop frames.", "gif"),
      { id: "sheet-gif", title: "Sprite sheet to GIF", desc: "Cut a sheet apart and play it.", engine: "frames", run: "cutSheet", each: true, view: "picture", accept: picture, options: [num("across", "Across", 4, 1, 100), num("down", "Down", 4, 1, 100), num("count", "Frames used", "", 1, 9999, { blank: true }), num("gap", "Gap", 0, 0, 200), num("fps", "Frames a second", 12, 0.1, 60, { step: 0.1 }), pick("out", "Save as", { gif: "GIF", webm: "WebM", webp: "WebP", apng: "APNG", mp4: "MP4", png: "Separate PNGs" }), yes("pixels", "Keep pixel art crisp", true), num("width", "Width", "", 2, 4096, { blank: true }), loop({ when: is("out", "gif", "webp", "apng") })] },
    ] },
    { title: "Change a GIF", tools: [
      G("rate", "Change GIF frame rate", "Fewer frames for size, or smoother motion.", [num("fps", "Frames a second", 12, 1, 50), yes("smooth", "Draw in-between frames", false, { hint: "Invents the missing motion." }), ...gifLook(() => true), out()], { vf: (o) => (o.smooth ? `minterpolate=fps=${o.fps}:mi_mode=mci` : `fps=${o.fps}`), tail: "-rate" }),
      G("speed", "Change GIF speed", "Faster or slower, every frame kept.", [slide("speed", "Speed", 200, 10, 1000, "%"), out()], { vf: (o, i) => `setpts=PTS*${100 / o.speed}` + (i.fps * o.speed / 100 > 50 ? ",fps=50" : `,fps=${Math.max(1, (i.fps * o.speed) / 100).toFixed(3)}`), length: (o) => 100 / o.speed }),
      G("optimize", "Optimize GIF", "Fewer colors, fewer frames, smaller file.", [slide("colors", "Colors", 96, 2, 256), pick("dither", "Shading", { pattern: "Pattern, smallest", soft: "Soft", none: "None" }), pick("skip", "Frames", { 1: "Keep all", 2: "Drop every 2nd", 3: "Keep every 3rd" }), slide("percent", "Size", 100, 10, 100, "%")], { accept: ".gif", end: "gif", vf: (o, i) => [`fps=${Math.max(1, (i.fps || 10) / o.skip).toFixed(3)}`, o.percent < 100 && `scale=iw*${o.percent / 100}:-1:flags=lanczos`].filter(Boolean).join(","), tail: "-small" }),
      G("resize", "Resize GIF", "To a width, a height or a percentage.", [seg("by", "By", { width: "Size", percent: "Percent" }), num("width", "Width", 320, 8, 4096, { when: is("by", "width"), blank: true }), num("height", "Height", "", 8, 4096, { when: is("by", "width"), blank: true }), slide("percent", "Scale", 50, 5, 400, "%", { when: is("by", "percent") }), yes("pixels", "Keep pixel art crisp"), out()], { vf: (o, i) => even(o, i).replace(/-2/g, "-1").replace("lanczos", o.pixels ? "neighbor" : "lanczos"), tail: "-resized" }),
      G("crop", "Crop GIF", "Drag a frame over the part you want.", [box(), out()], { vf: cropOf, tail: "-cropped" }),
      G("trim", "Trim GIF", "Keep one part of the loop.", [span(), out()], { tail: "-trimmed", vf: "setpts=PTS-STARTPTS" }),
      G("rotate", "Rotate and flip GIF", "Turn it or mirror it.", [pick("angle", "Turn", { 90: "Right 90°", 270: "Left 90°", 180: "Upside down", h: "Mirror left to right", v: "Mirror top to bottom" }), out()], { vf: (o) => turns[o.angle], tail: "-turned" }),
      G("reverse", "Reverse GIF", "Play it backward.", [out()], { vf: "reverse" }),
      G("boomerang", "Boomerang GIF", "A loop with no jump.", [out()], { vf: "split[a][b];[b]reverse[r];[a][r]concat=n=2", length: 2 }),
      G("loop", "Change GIF repeat", "Once, forever or a set number.", [loop()], { end: (o) => undefined }),
      { ...G("text", "Add text to a GIF", "Captions and marks on every frame.", [...marking.map((m) => (m.id === "text" ? { ...m, value: "When it works" } : m.id === "scale" ? { ...m, value: 9 } : m.id === "opacity" ? { ...m, value: 100 } : m.id === "place" ? { ...m, value: "bottom" } : m.id === "outline" ? { ...m, value: 5 } : m.id === "font" ? { ...m, value: "heavy" } : m)), out()]), run: "overlay" },
      G("look", "Recolor a GIF", "Mono, sepia, negative, hue and contrast.", [pick("look", "Look", { none: "As it is", mono: "Mono", sepia: "Sepia", negative: "Negative" }), slide("hue", "Hue", 0, -180, 180, "°"), slide("saturation", "Saturation", 0, -100, 200), slide("contrast", "Contrast", 0, -100, 100), slide("brightness", "Brightness", 0, -100, 100), out()], { vf: (o) => [{ mono: "hue=s=0", sepia: "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131", negative: "negate" }[o.look], `hue=h=${o.hue}`, `eq=saturation=${1 + o.saturation / 100}:contrast=${1 + o.contrast / 100}:brightness=${o.brightness / 250}`].filter(Boolean).join(",") }),
      G("palette", "Set GIF colors", "Limit a GIF to colors you choose.", [colors("palette", "Colors", ["#0b0b0c", "#4b4b55", "#a3a4ab", "#f4f4f6"]), pick("dither", "Shading", { pattern: "Pattern", soft: "Soft", detailed: "Detailed", none: "None, flat color" })], { end: "gif", tail: "-recolored" }),
      G("clear", "Transparent GIF", "Clear a flat background color.", [color("key", "Color to clear", "#ffffff"), slide("reach", "How close a match", 12, 1, 60, "%"), out()], { prepare: (o) => ({ ...o, alpha: true }), vf: (o) => `format=rgba,colorkey=${o.key.replace("#", "0x")}:${(o.reach / 100).toFixed(3)}:0` }),
      G("split", "GIF to frames", "Every frame as its own picture.", [seg("type", "Save as", { png: "PNG", jpg: "JPEG" }), num("width", "Width", "", 8, 4096, { blank: true })], { run: "toFrames", prepare: (o) => ({ ...o, pick: "all" }) }),
      { ...G("join", "Join GIFs", "Play several as one.", [slide("fade", "Crossfade", 0, 0, 2, " s", { step: 0.1 }), pick("fit", "Other shapes", { contain: "Show it all", fill: "Fill the frame" }), pick("out", "Save as", { gif: "GIF", mp4: "MP4", webm: "WebM" })]), run: "join", each: false, all: true, least: 2, accept: ".gif,.mp4,.webm" },
    ] },
    { title: "GIF to and from", tools: [
      ...[["mp4", "GIF to MP4", "A tenth of the size, same motion."], ["webm", "GIF to WebM", "Small, for the web."], ["webp", "GIF to WebP", "Smaller, with soft edges."], ["apng", "GIF to APNG", "Lossless, in every browser."], ["mov", "GIF to MOV", "Opens in any editor."]].map(([end, title, desc]) => G("to-" + end, title, desc, end === "webp" ? [quality(80), loop()] : end === "apng" ? [loop()] : [quality(80), num("times", "Times to play", 1, 1, 100)], { accept: ".gif", end, tail: "", ...(["mp4", "webm", "mov"].includes(end) ? { pre: (o) => ["-ignore_loop", 1, "-stream_loop", o.times - 1], length: (o) => o.times } : {}) })),
      G("from-webp", "WebP to GIF", "Animated WebP, frame by frame.", [...gifLook(() => true), loop()], { accept: ".webp", end: "gif", tail: "" }),
      G("from-apng", "APNG to GIF", "Animated PNG to GIF.", [...gifLook(() => true), loop()], { accept: ".png,.apng", end: "gif", tail: "" }),
    ] },
  ],
};
