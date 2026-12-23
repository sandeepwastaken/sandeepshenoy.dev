import { FILES, pick, seg, num, slide, color, yes, text, file, place, span, moment, box, is, quality, speech, movieOut, gifLook, loop } from "./options.js?v=5548c76a0e";
const { movie, sound, picture } = FILES;
const both = movie + ",.gif";
const speedOf = (o) => o.speed / 100;
const tempo = (s) => {
  const out = [];
  while (s < 0.5) out.push("atempo=0.5"), (s /= 0.5);
  while (s > 2) out.push("atempo=2"), (s /= 2);
  return [...out, "atempo=" + s.toFixed(5)].join(",");
};
export const even = (o, i) => (o.by === "percent" ? `scale=iw*${o.percent / 100}:ih*${o.percent / 100}:flags=lanczos` : o.width && o.height ? `scale=${o.width}:${o.height}:flags=lanczos` : o.height && !o.width ? `scale=-2:${o.height}:flags=lanczos` : `scale=${o.width || i.width}:-2:flags=lanczos`);
export const cropOf = (o) => (o.box ? `crop=iw*${o.box.w.toFixed(5)}:ih*${o.box.h.toFixed(5)}:iw*${o.box.x.toFixed(5)}:ih*${o.box.y.toFixed(5)}` : "");
export const turns = { 90: "transpose=1", 180: "hflip,vflip", 270: "transpose=2", h: "hflip", v: "vflip" };
const N = { engine: "media", each: true, accept: both, view: "movie" };
const V = (id, title, desc, opts, more) => ({ id: "video-" + id, title, desc, options: opts, ...N, run: "filter", ...more });
const J = (id, title, desc, run, opts, more) => ({ id: "video-" + id, title, desc, run, options: opts, ...N, ...more });
export const marking = [
  seg("kind", "Mark", { text: "Words", logo: "Picture" }),
  text("text", "Words", "Sandeep", { when: is("kind", "text") }),
  file("logo", "Picture", picture, { when: is("kind", "logo") }),
  pick("font", "Letters", { sans: "Plain", serif: "Serif", heavy: "Heavy", mono: "Typewriter" }, "sans", { when: is("kind", "text") }),
  color("color", "Color", "#ffffff", { when: is("kind", "text") }),
  slide("scale", "Size", 6, 1, 60, "%"),
  slide("opacity", "Strength", 70, 5, 100, "%"),
  place("place", "Position", "bottom right", { tile: true }),
  slide("angle", "Turn", 0, -90, 90, "°"),
  slide("outline", "Outline", 0, 0, 12, "", { when: is("kind", "text") }),
];
const clean = (o) => (o.kind === "logo" ? { ...o, text: "" } : { ...o, logo: null });
export default {
  id: "video", title: "Video", desc: "Convert, cut, resize, restyle", icon: "M4 5h16v14H4z M10 9l5 3-5 3z",
  groups: [
    { title: "Convert and shrink", tools: [
      V("convert", "Convert video", "MP4, WebM, MOV, MKV, AVI, WMV and more.", [pick("out", "Save as", { mp4: "MP4", webm: "WebM", mov: "MOV", mkv: "MKV", avi: "AVI", wmv: "WMV", flv: "FLV", mpg: "MPEG", ogv: "OGV", m4v: "M4V", ts: "TS", "3gp": "3GP", gif: "GIF" }), quality(), yes("careful", "Take longer, save a smaller file"), ...gifLook()], { tail: "" }),
      V("compress", "Compress video", "A smaller file that still looks right.", [quality(48), pick("height", "Picture height", { "": "Keep", 1080: "1080p", 720: "720p", 480: "480p", 360: "360p" }, ""), yes("careful", "Take longer, save a smaller file", true), pick("kbps", "Sound", { 160: "Good", 96: "Small", 64: "Smallest" }, "96")], { end: "mp4", tail: "-small", vf: (o, i) => (o.height && i.height > o.height ? `scale=-2:${o.height}` : "") }),
      J("target", "Compress to a size", "Get under an upload limit exactly.", "target", [pick("preset", "Limit", { 8: "8 MB", 10: "10 MB, Discord", 16: "16 MB, WhatsApp", 25: "25 MB, email", 50: "50 MB", own: "Another size" }, "10"), num("own", "Megabytes", 100, 1, 2000, { when: is("preset", "own") })], { accept: movie, prepare: (o) => ({ ...o, megabytes: +(o.preset === "own" ? o.own : o.preset) }) }),
      V("gif", "Video to GIF", "Pick the part, the size and the colors.", [span(), num("fps", "Frames a second", 15, 1, 50), num("width", "Width", 480, 16, 1920), slide("speed", "Speed", 100, 25, 400, "%"), loop(), ...gifLook(() => true)], { accept: movie, end: "gif", tail: "", vf: (o) => `setpts=PTS/${speedOf(o)},fps=${o.fps},scale='min(${o.width},iw)':-1:flags=lanczos`, length: (o) => 1 / speedOf(o) }),
      V("webp", "Video to WebP", "Animated, with far more color than a GIF.", [span(), num("fps", "Frames a second", 15, 1, 50), num("width", "Width", 480, 16, 1920), quality(75), loop()], { accept: movie, end: "webp", tail: "", vf: (o) => `fps=${o.fps},scale='min(${o.width},iw)':-1:flags=lanczos` }),
      J("repack", "Change container", "Swap MKV for MP4 in seconds, with no quality lost.", "remux", [pick("out", "Save as", { mp4: "MP4", mkv: "MKV", mov: "MOV" })], { accept: movie }),
    ] },
    { title: "Cut and arrange", tools: [
      J("trim", "Trim", "Keep one part and drop the rest.", "trim", [span(), yes("exact", "Cut exactly on the frame", true, { hint: "Off is instant, but the cut may land a second early." }), movieOut()]),
      J("split", "Split into parts", "By length, or into equal pieces.", "split", [seg("by", "Split", { every: "Every", parts: "Equal parts" }), num("every", "Seconds each", 30, 1, 3600, { when: is("by", "every") }), num("parts", "Parts", 3, 2, 50, { when: is("by", "parts") })], { accept: movie }),
      J("join", "Join videos", "One after another, with crossfades if you like.", "join", [slide("fade", "Crossfade", 0, 0, 3, " s", { step: 0.1 }), pick("transition", "Transition", { fade: "Dissolve", fadeblack: "Through black", wipeleft: "Wipe", slideleft: "Slide", circleopen: "Circle", smoothup: "Soft push", pixelize: "Pixels", radial: "Clock" }, "fade", { when: (o) => o.fade > 0 }), pick("fit", "Other shapes", { contain: "Show it all", fill: "Fill the frame" }), pick("out", "Save as", { mp4: "MP4", webm: "WebM", mov: "MOV", gif: "GIF" }), quality()], { all: true, least: 2 }),
      J("stack", "Side by side", "Play several clips at once.", "stack", [seg("layout", "Layout", { row: "Row", column: "Column", grid: "Grid" }), seg("until", "Ends with", { longest: "Longest", shortest: "Shortest" }), quality()], { all: true, least: 2 }),
      J("inset", "Picture in picture", "A small clip in the corner of a big one.", "inset", [slide("scale", "Small clip", 28, 10, 60, "%"), place("place", "Corner"), seg("hear", "Sound from", { big: "Big", small: "Small" }), quality()], { all: true, least: 2 }),
      V("loop", "Loop", "Repeat a clip as many times as you need.", [num("times", "Times to play", 3, 2, 50), movieOut()], { pre: (o) => ["-stream_loop", o.times - 1], length: (o) => o.times, tail: "-looped" }),
      V("boomerang", "Boomerang", "Forward, then backward.", [span(), movieOut()], { sound: false, vf: "split[a][b];[b]reverse[r];[a][r]concat=n=2", length: 2 }),
      V("reverse", "Reverse", "Play it backward, sound included.", [span(), yes("mute", "Without sound"), movieOut()], { vf: "reverse", af: "areverse" }),
    ] },
    { title: "Shape and speed", tools: [
      V("resize", "Resize", "To a width, a height or a percentage.", [seg("by", "By", { width: "Size", percent: "Percent" }), num("width", "Width", 1280, 16, 7680, { when: is("by", "width"), blank: true }), num("height", "Height", "", 16, 4320, { when: is("by", "width"), blank: true, hint: "Leave one empty to keep the shape." }), slide("percent", "Scale", 50, 5, 300, "%", { when: is("by", "percent") }), quality(), movieOut()], { vf: even, tail: "-resized" }),
      V("crop", "Crop", "Drag a frame over the part you want.", [box(), quality(80), movieOut()], { vf: cropOf, tail: "-cropped" }),
      J("reframe", "Change shape", "Tall, square or wide, with a soft blurred fill.", "reframe", [pick("shape", "Shape", { "9:16": "9:16, Reels and Shorts", "1:1": "1:1, square", "4:5": "4:5, feed", "16:9": "16:9, wide", "4:3": "4:3", "21:9": "21:9, cinema" }), seg("fill", "Empty space", { blur: "Blur", color: "Color", crop: "Crop in" }), color("color", "Color", "#000000", { when: is("fill", "color") }), pick("size", "Short side", { 1080: "1080", 720: "720", 540: "540" }, "720"), quality()], { accept: movie }),
      V("rotate", "Rotate and flip", "Fix a sideways clip or mirror it.", [pick("angle", "Turn", { 90: "Right 90°", 270: "Left 90°", 180: "Upside down", h: "Mirror left to right", v: "Mirror top to bottom" }), quality(82), movieOut()], { vf: (o) => turns[o.angle], tail: "-turned" }),
      V("speed", "Change speed", "Slow motion to timelapse, voice kept natural.", [slide("speed", "Speed", 200, 10, 1000, "%"), yes("smooth", "Draw in-between frames", false, { hint: "For slow motion. Takes a while.", when: (o) => o.speed < 100 }), yes("mute", "Without sound"), movieOut()], { vf: (o, i) => `setpts=PTS/${speedOf(o)}` + (o.smooth && o.speed < 100 ? `,minterpolate=fps=${Math.min(60, Math.round(i.fps || 30))}:mi_mode=mci` : ""), af: (o) => tempo(speedOf(o)), length: (o) => 1 / speedOf(o) }),
      V("fps", "Change frame rate", "Drop frames, or invent smooth new ones.", [num("fps", "Frames a second", 30, 1, 120), yes("smooth", "Draw in-between frames", false, { hint: "Motion looks fluid. Takes a while." }), movieOut()], { vf: (o) => (o.smooth ? `minterpolate=fps=${o.fps}:mi_mode=mci` : `fps=${o.fps}`), tail: "-fps" }),
      V("timelapse", "Timelapse", "Hours into seconds.", [num("speed", "Times faster", 20, 2, 500), quality()], { accept: movie, end: "mp4", sound: false, vf: (o) => `setpts=PTS/${o.speed},fps=30`, length: (o) => 1 / o.speed }),
    ] },
    { title: "Look", tools: [
      V("adjust", "Color and light", "Brightness, contrast, saturation and warmth.", [slide("brightness", "Brightness", 0, -100, 100), slide("contrast", "Contrast", 0, -100, 100), slide("saturation", "Saturation", 0, -100, 200), slide("warmth", "Warmth", 0, -100, 100), slide("gamma", "Midtones", 0, -100, 100), quality(82), movieOut()], { vf: (o) => `eq=brightness=${o.brightness / 250}:contrast=${1 + o.contrast / 100}:saturation=${1 + o.saturation / 100}:gamma=${2 ** (o.gamma / 100)},colorbalance=rm=${o.warmth / 300}:bm=${-o.warmth / 300}:rh=${o.warmth / 500}:bh=${-o.warmth / 500}` }),
      V("filter", "Filters", "Mono, sepia, vintage, noir, neon and more.", [pick("look", "Look", { mono: "Mono", noir: "Noir", sepia: "Sepia", vintage: "Vintage", cold: "Cold", dream: "Dream", grain: "Film grain", vhs: "Tape", edges: "Neon edges", negative: "Negative", pixel: "Pixels" }), quality(82), movieOut()], { vf: (o) => ({ mono: "hue=s=0", noir: "hue=s=0,eq=contrast=1.45:brightness=-0.04,vignette", sepia: "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131", vintage: "curves=preset=vintage,vignette=PI/5", cold: "colorbalance=rm=-.12:bm=.14:bh=.08,eq=saturation=.85", dream: "split[a][b];[b]gblur=sigma=14[c];[a][c]blend=all_mode=screen:all_opacity=.55,format=yuv420p", grain: "noise=alls=16:allf=t,eq=saturation=.9", vhs: "rgbashift=rh=4:bh=-4,noise=alls=12:allf=t,eq=saturation=1.35:contrast=.95,gblur=sigma=.7", edges: "edgedetect=mode=colormix:high=.12:low=.04,eq=saturation=2.4:brightness=.05", negative: "negate", pixel: "scale=iw/10:ih/10:flags=area,scale=iw*10:ih*10:flags=neighbor" })[o.look], tail: "-look" }),
      V("blur", "Blur", "Soften the whole picture.", [slide("amount", "Amount", 8, 1, 60), quality(), movieOut()], { vf: (o) => `gblur=sigma=${o.amount}` }),
      V("sharpen", "Sharpen", "Bring back soft footage.", [slide("amount", "Amount", 40, 5, 100), quality(82), movieOut()], { vf: (o) => `unsharp=5:5:${o.amount / 40}:5:5:0` }),
      V("denoise", "Clean up noise", "Calm the grain in dark footage.", [slide("amount", "Strength", 40, 5, 100), quality(80), movieOut()], { accept: movie, vf: (o) => `hqdn3d=${o.amount / 8}` }),
      V("steady", "Steady shaky video", "Takes the edge off hand shake.", [slide("reach", "How much it may shift", 32, 8, 64, " px"), quality(80)], { accept: movie, end: "mp4", vf: (o) => `deshake=rx=${o.reach}:ry=${o.reach}:edge=mirror` }),
      V("fade", "Fade in and out", "Picture and sound together.", [slide("start", "Fade in", 1, 0, 10, " s", { step: 0.1 }), slide("finish", "Fade out", 1, 0, 10, " s", { step: 0.1 }), color("color", "Through", "#000000"), movieOut()], { vf: (o, i) => [o.start && `fade=in:st=0:d=${o.start}:color=${o.color.replace("#", "0x")}`, o.finish && `fade=out:st=${Math.max(0, i.length - o.finish)}:d=${o.finish}:color=${o.color.replace("#", "0x")}`].filter(Boolean).join(","), af: (o, i) => [o.start && `afade=in:d=${o.start}`, o.finish && `afade=out:st=${Math.max(0, i.length - o.finish)}:d=${o.finish}`].filter(Boolean).join(",") }),
      V("greenscreen", "Remove green screen", "Save a clip with a see-through background.", [color("key", "Color to remove", "#00d000"), slide("reach", "Reach", 22, 1, 60, "%"), slide("soft", "Soft edge", 8, 0, 40, "%"), yes("spill", "Take the tint off edges", true), pick("out", "Save as", { webm: "Transparent WebM", mov: "Transparent MOV, for editors", gif: "GIF", webp: "WebP", apng: "APNG" }), quality(80)], { accept: both, prepare: (o) => ({ ...o, alpha: true }), vf: (o) => `chromakey=${o.key.replace("#", "0x")}:${(o.reach / 100).toFixed(3)}:${(o.soft / 100).toFixed(3)}` + (o.spill ? ",despill=type=" + (parseInt(o.key.slice(5), 16) > parseInt(o.key.slice(3, 5), 16) ? "blue" : "green") : "") + ",format=yuva420p", tail: "-clear" }),
      J("watermark", "Watermark", "Words or a logo over the whole clip.", "overlay", [...marking, quality(80), movieOut()], { prepare: clean }),
      { ...J("autocaption", "Caption it for me", "Listens, writes the captions and draws them in.", "autoCaptions", [...speech(), yes("burn", "Draw them into the picture", true), pick("style", "Style", { words: "Light up each word", plain: "Plain" }, "words", { when: (o) => o.burn }), slide("size", "Size", 20, 8, 48, "", { when: (o) => o.burn }), color("color", "Color", "#ffffff", { when: (o) => o.burn }), color("lit", "Word being said", "#ffd24a", { when: (o) => o.burn && o.style === "words" }), slide("outline", "Outline", 2, 0, 6, "", { when: (o) => o.burn }), slide("lift", "Height", 30, 0, 200, "", { when: (o) => o.burn }), quality(80)], { accept: movie }), engine: "mind", size: 84 },
      J("captions", "Add captions", "Burn an SRT into the picture, or attach it.", "captions", [yes("burn", "Draw them into the picture", true), slide("size", "Size", 20, 8, 48, "", { when: (o) => o.burn }), color("color", "Color", "#ffffff", { when: (o) => o.burn }), slide("outline", "Outline", 2, 0, 6, "", { when: (o) => o.burn }), slide("lift", "Height", 22, 0, 200, "", { when: (o) => o.burn }), quality(80)], { all: true, least: 2, accept: movie + ",.srt,.vtt,.ass,.ssa" }),
    ] },
    { title: "Sound and details", tools: [
      V("mute", "Mute", "Take the sound out.", [movieOut()], { sound: false, accept: movie }),
      V("volume", "Change volume", "Turn a quiet clip up.", [slide("level", "Volume", 150, 0, 500, "%"), yes("even", "Stop loud parts clipping", true)], { accept: movie, af: (o) => `volume=${o.level / 100}` + (o.even ? ",alimiter=limit=.97" : "") }),
      J("sound", "Add music", "Lay a track under a clip or replace its sound.", "addSound", [slide("volume", "Music volume", 70, 0, 200, "%"), yes("keep", "Keep the original sound", true), yes("repeat", "Repeat short music", true)], { all: true, least: 2, accept: movie + "," + sound }),
      V("extract", "Video to audio", "Pull the soundtrack out.", [pick("out", "Save as", { mp3: "MP3", wav: "WAV", m4a: "M4A", flac: "FLAC", ogg: "OGG", opus: "Opus" }), pick("kbps", "Bitrate", { 128: "128 kbps", 192: "192 kbps", 320: "320 kbps" }, "192")], { accept: movie, tail: "" }),
      J("frames", "Video to frames", "Every frame, or a few a second, as pictures.", "toFrames", [span(), pick("pick", "Take", { fps: "Some a second", count: "A set number", all: "Every frame" }), num("fps", "A second", 2, 0.1, 60, { step: 0.1, when: is("pick", "fps") }), num("count", "Frames", 24, 1, 1000, { when: is("pick", "count") }), num("width", "Width", "", 16, 7680, { blank: true }), seg("type", "Save as", { png: "PNG", jpg: "JPEG" })]),
      J("still", "Grab a still", "One frame at full quality.", "still", [moment(), seg("type", "Save as", { png: "PNG", jpg: "JPEG" })]),
      J("sheet", "Contact sheet", "The whole clip as a grid of stills.", "sheet", [num("across", "Across", 4, 1, 12), num("down", "Down", 4, 1, 20), num("width", "Each picture", 320, 60, 960), slide("gap", "Gap", 8, 0, 60, " px"), color("color", "Background", "#0b0b0c")]),
      J("subtitles", "Extract captions", "Save a built-in caption track.", "pullCaptions", [seg("type", "Save as", { srt: "SRT", vtt: "VTT", ass: "ASS" })], { accept: movie }),
      J("private", "Remove private details", "Location, device and dates, without re-encoding.", "strip", [], { accept: movie }),
      J("details", "File details", "Codec, size, frame rate, bitrate.", "details", [], { accept: both + "," + sound, view: "any" }),
    ] },
    { title: "Make a video", tools: [
      J("slideshow", "Photos to video", "A slow drift, a dissolve and your music.", "album", [slide("hold", "Seconds each", 3, 0.5, 15, " s", { step: 0.5 }), slide("fade", "Dissolve", 0.8, 0, 3, " s", { step: 0.1 }), pick("transition", "Transition", { fade: "Dissolve", fadeblack: "Through black", wipeleft: "Wipe", slideleft: "Slide", circleopen: "Circle", smoothup: "Soft push" }), yes("drift", "Drift slowly closer", true), pick("shape", "Shape", { "1280x720": "Wide 720p", "1920x1080": "Wide 1080p", "720x1280": "Tall 720p", "1080x1080": "Square" }), pick("fill", "Fit", { blur: "Blur the edges", crop: "Fill the frame", color: "Plain color" }), color("color", "Color", "#000000", { when: is("fill", "color") }), quality()], { all: true, accept: picture + "," + sound, view: "picture" }),
      J("song", "Song to video", "A cover and a moving wave, ready to upload.", "soundVideo", [pick("wave", "Wave", { line: "Solid wave", dots: "Dots", bars: "Spectrum bars", none: "Cover only" }), color("color", "Wave color", "#ffffff"), color("back", "Background", "#0b0b0c"), pick("shape", "Shape", { "1280x720": "Wide 720p", "1920x1080": "Wide 1080p", "1080x1080": "Square", "720x1280": "Tall" })], { all: true, accept: picture + "," + sound, view: "any" }),
    ] },
  ],
};
