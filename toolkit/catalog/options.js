// The controls a tool can ask for. Each is plain data; studio.js draws them.
const list = (c) => (Array.isArray(c) ? Object.fromEntries(c.map((v) => [v, v])) : c);
export const pick = (id, label, choices, value, more) => ({ id, label, kind: "pick", choices: list(choices), value: value ?? Object.keys(list(choices))[0], ...more });
export const seg = (id, label, choices, value, more) => ({ ...pick(id, label, choices, value, more), kind: "seg" });
export const num = (id, label, value, min, max, more) => ({ id, label, kind: "num", value, min, max, ...more });
export const slide = (id, label, value, min, max, unit = "", more) => ({ id, label, kind: "slide", value, min, max, step: 1, unit, ...more });
export const color = (id, label, value, more) => ({ id, label, kind: "color", value, ...more });
export const colors = (id, label, value, more) => ({ id, label, kind: "colors", value, ...more });
export const yes = (id, label, value = false, more) => ({ id, label, kind: "yes", value, ...more });
export const text = (id, label, value = "", more) => ({ id, label, kind: "text", value, ...more });
export const area = (id, label, value = "", more) => ({ id, label, kind: "area", value, ...more });
export const file = (id, label, accept, more) => ({ id, label, kind: "file", accept, value: null, ...more });
export const place = (id, label, value = "bottom right", more) => ({ id, label, kind: "place", value, ...more });
export const span = (more) => ({ id: "span", label: "Keep", kind: "span", value: null, ...more });
export const moment = (more) => ({ id: "at", label: "Moment", kind: "span", single: true, value: null, ...more });
export const box = (more) => ({ id: "box", label: "Shape", kind: "box", value: null, ...more });
export const boxes = (more) => ({ id: "boxes", label: "Areas", kind: "boxes", value: [], ...more });
export const spots = (more) => ({ id: "spots", label: "Points", kind: "spots", value: [], ...more });
export const draw = (id, label, more) => ({ id, label, kind: "draw", value: null, ...more });
export const is = (id, ...values) => (o) => values.includes(o[id]);

export const FILES = {
  picture: ".png,.jpg,.jpeg,.webp,.avif,.gif,.bmp,.svg,.ico,.heic,.heif,.tif,.tiff,.psd,.tga,.qoi,.ppm,.pgm,.pcx,.jp2,.dds,.exr,.cr2,.nef,.arw,.dng,.orf,.rw2,.raf,.pef,.srw",
  movie: ".mp4,.m4v,.mov,.webm,.mkv,.avi,.wmv,.flv,.mpg,.mpeg,.ogv,.ts,.mts,.3gp,.vob",
  sound: ".mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac,.aif,.aiff,.wma,.ac3,.amr,.caf,.au,.m4r,.m4b,.weba,.mka",
  moving: ".gif,.webp,.apng,.png",
  pdf: ".pdf",
};
export const quality = (value = 72) => slide("quality", "Quality", value, 10, 100, "%");
export const movieOut = (first = "same", more) => pick("out", "Save as", { ...(first === "same" ? { same: "Same as the original" } : {}), mp4: "MP4", webm: "WebM", mov: "MOV", mkv: "MKV", gif: "GIF" }, first, more);
export const soundOut = (first = "same", more) => pick("out", "Save as", { ...(first === "same" ? { same: "Same as the original" } : {}), mp3: "MP3", wav: "WAV", m4a: "M4A", flac: "FLAC", ogg: "OGG", opus: "Opus", aiff: "AIFF" }, first, more);
export const pictureOut = (first = "same", more) => pick("out", "Save as", { ...(first === "same" ? { same: "Same as the original" } : {}), png: "PNG", jpg: "JPEG", webp: "WebP", avif: "AVIF", gif: "GIF", tiff: "TIFF", bmp: "BMP" }, first, more);
export const kbps = (value = "192", more) => pick("kbps", "Bitrate", { 64: "64 kbps, speech", 96: "96 kbps", 128: "128 kbps", 192: "192 kbps", 256: "256 kbps", 320: "320 kbps, best" }, value, { when: (o) => !["wav", "flac", "aiff"].includes(o.out), ...more });
const isGif = (o) => o.out === "gif";
export const loop = (more) => pick("loop", "Repeat", { 0: "Forever", once: "Play once", 2: "Twice", 3: "3 times", 5: "5 times", 10: "10 times" }, "0", more);
// Everything a GIF palette can do.
export const gifLook = (when = isGif) => [
  slide("colors", "Colors", 256, 2, 256, "", { when: (o) => when(o) && !o.palette?.length }),
  colors("palette", "Exact colors", [], { when, hint: "Leave empty to measure the best palette from the picture.", empty: true }),
  pick("dither", "Shading", { soft: "Soft", detailed: "Detailed", pattern: "Pattern, smaller file", coarse: "Coarse pattern", none: "None, flat color" }, "soft", { when }),
  yes("scenes", "Fresh palette for every frame", false, { when: (o) => when(o) && !o.palette?.length, hint: "Better when colors change a lot. Larger file." }),
];
// Shared by everything that writes speech down.
export const speech = () => [
  pick("language", "Spoken language", { "": "Work it out", en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", nl: "Dutch", pl: "Polish", uk: "Ukrainian", ru: "Russian", tr: "Turkish", ar: "Arabic", hi: "Hindi", ur: "Urdu", zh: "Chinese", ja: "Japanese", ko: "Korean", vi: "Vietnamese", id: "Indonesian", sv: "Swedish", el: "Greek", he: "Hebrew" }, "en"),
  yes("translate", "Translate it into English", false, { when: (o) => o.language !== "en" }),
  pick("model", "Listen", { base: "Quickly, 77 MB", small: "Carefully, 250 MB" }, "base", { hint: "Careful is three times slower and better with accents and noise." }),
];
