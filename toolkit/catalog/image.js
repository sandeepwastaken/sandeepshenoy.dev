import { FILES, file, spots, pick, seg, num, slide, color, colors, yes, text, area, box, boxes, is, quality, pictureOut } from "./options.js?v=5548c76a0e";
import { marking } from "./video.js?v=4d84e125c0";
import * as P from "../engine/pixels.js?v=95cadbf5b6";
const { picture } = FILES;
const lossy = (o) => ["jpg", "webp", "avif", "same"].includes(o.out);
const q = (v = 88) => ({ ...quality(v), when: lossy });
// A painter: one picture in, one out, previewed live as the options change.
const E = (id, title, desc, paint, options, more) => ({ id: "image-" + id, title, desc, paint, options: [...options, pictureOut(), q()], engine: "pixels", run: "edit", each: true, view: "picture", accept: picture, ...more });
const J = (id, title, desc, run, options, more) => ({ id: "image-" + id, title, desc, run, options, engine: "pixels", each: true, view: "picture", accept: picture, ...more });
const clean = (paint) => (c, o, k) => paint(c, o.kind === "logo" ? { ...o, text: "" } : { ...o, logo: null }, k);
const matte = color("matte", "Fill behind see-through parts", "#ffffff", { when: is("out", "jpg", "bmp", "pdf", "pcx", "ppm") });
// These download a small network the first time, then run it on this device.
const N = (id, title, desc, run, options, more) => J(id, title, desc, run, options, { engine: "mind", ...more });
const BACK = [seg("back", "Behind it", { clear: "Nothing", color: "Color", blur: "Blur", picture: "Picture" }), color("fill", "Background color", "#ffffff", { when: is("back", "color") }), file("scene", "Background picture", picture, { when: is("back", "picture") }), slide("haze", "Blur", 14, 2, 60, "", { when: is("back", "blur") }), slide("edge", "Edge", 0, -50, 50, "", { hint: "Right trims it tighter." }), yes("snug", "Crop to what is left", false, { when: is("back", "clear") }), pictureOut("png"), q(92)];
export default {
  id: "image", title: "Image", desc: "Convert, edit, compress, cut out", icon: "M4 5h16v14H4z M4 16l5-5 4 4 2-2 5 5 M15.5 8.5h.01",
  groups: [
    { title: "Convert and shrink", tools: [
      J("convert", "Convert images", "PNG, JPEG, WebP, AVIF, HEIC, TIFF, SVG, RAW and more.", "convert", [pick("out", "Save as", { png: "PNG", jpg: "JPEG", webp: "WebP", avif: "AVIF", gif: "GIF", bmp: "BMP", tiff: "TIFF", ico: "ICO", pdf: "PDF", svg: "SVG", tga: "TGA", qoi: "QOI", ppm: "PPM", pcx: "PCX", jp2: "JPEG 2000" }), { ...quality(90), when: is("out", "jpg", "webp", "avif", "jp2") }, matte, num("width", "Largest width", "", 1, 16384, { blank: true })], { tail: "" }),
      J("compress", "Compress images", "By quality, or to an exact file size.", "compress", [seg("by", "Aim for", { quality: "Quality", size: "File size" }), { ...quality(68), when: is("by", "quality") }, num("kb", "Kilobytes", 200, 2, 50000, { when: is("by", "size") }), num("width", "Largest width", "", 1, 16384, { blank: true }), pick("out", "Save as", { same: "Same as the original", jpg: "JPEG", webp: "WebP", avif: "AVIF", png: "PNG" })]),
      E("resize", "Resize", "Pixels, percent or longest side.", P.resize, [seg("by", "By", { size: "Size", percent: "Percent", long: "Longest side" }), num("width", "Width", 1200, 1, 16384, { when: is("by", "size"), blank: true }), num("height", "Height", "", 1, 16384, { when: is("by", "size"), blank: true, hint: "Leave one empty to keep the shape." }), slide("percent", "Scale", 50, 1, 400, "%", { when: is("by", "percent") }), num("side", "Longest side", 1600, 1, 16384, { when: is("by", "long") }), pick("fit", "If the shape differs", { fill: "Fill and trim", inside: "Fit inside", pad: "Pad with color", stretch: "Stretch" }, "fill", { when: (o) => o.by === "size" && o.width && o.height }), color("color", "Padding", "#ffffff", { when: (o) => o.by === "size" && o.fit === "pad" }), yes("never", "Never enlarge"), yes("pixels", "Keep pixel art crisp")], { tail: "-resized" }),
      J("svg", "Optimize SVG", "Drops editor leftovers, keeps the drawing.", "shapes", [slide("digits", "Decimal places", 2, 0, 5), yes("titles", "Keep titles for screen readers", true)], { accept: ".svg" }),
      J("trace", "Picture to SVG", "Trace a logo or drawing into shapes.", "trace", [slide("colors", "Colors", 8, 2, 48), slide("smooth", "Smoothing", 1, 0.1, 5, "", { step: 0.1 }), slide("specks", "Ignore specks under", 8, 0, 60, " px")]),
    ] },
    { title: "Shape", tools: [
      E("crop", "Crop", "Drag a frame, freely or to a set shape.", P.crop, [box()], { tail: "-cropped" }),
      E("rotate", "Rotate, flip, straighten", "Quarter turns and fine ones.", P.turn, [seg("angle", "Turn", { 0: "None", 90: "Right", 270: "Left", 180: "Over" }), pick("flip", "Flip", { "": "None", h: "Left to right", v: "Top to bottom", both: "Both" }, ""), slide("fine", "Straighten", 0, -45, 45, "°", { step: 0.1 }), yes("trim", "Trim the corners", true, { when: (o) => +o.fine })], { tail: "-turned" }),
      E("round", "Round corners", "Soft corners or a full circle.", P.round, [yes("circle", "Cut a circle"), slide("radius", "Corners", 12, 1, 50, "%", { when: (o) => !o.circle })], { clear: true, tail: "-round" }),
      E("border", "Frame and shadow", "Borders, polaroids and floating screenshots.", P.border, [slide("size", "Border", 6, 0.5, 30, "%", { step: 0.5 }), seg("back", "Fill", { color: "Color", clear: "Transparent" }), color("color", "Color", "#ffffff", { when: is("back", "color") }), slide("radius", "Round the picture", 0, 0, 30, "%"), slide("shadow", "Shadow", 0, 0, 90, "%"), yes("polaroid", "Deep bottom edge, like a polaroid")], { clear: true, tail: "-framed" }),
      E("trim", "Trim empty edges", "Cuts blank margins off scans and logos.", P.snug, [slide("reach", "How close counts as blank", 6, 0, 40, "%"), slide("margin", "Leave a margin", 0, 0, 20, "%")], { tail: "-trimmed" }),
      J("tiles", "Split into tiles", "Grids for posts, posters and carousels.", "tiles", [num("across", "Across", 3, 1, 30), num("down", "Down", 3, 1, 30), pictureOut(), q(92)]),
      J("collage", "Collage and join", "Grid, masonry, a row or one tall strip.", "collage", [pick("layout", "Layout", { grid: "Grid", masonry: "Masonry", row: "In a row", column: "One tall strip" }), num("across", "Across", 3, 1, 12, { when: is("layout", "grid", "masonry") }), pick("shape", "Cell shape", ["1:1", "4:3", "3:4", "16:9", "3:2"], "1:1", { when: is("layout", "grid") }), slide("gap", "Gap", 16, 0, 120, " px"), slide("radius", "Round corners", 0, 0, 50, "%"), seg("back", "Background", { color: "Color", clear: "Transparent" }), color("color", "Color", "#ffffff", { when: is("back", "color") }), pick("out", "Save as", { png: "PNG", jpg: "JPEG", webp: "WebP" }), q(90)], { each: false, all: true, least: 2 }),
    ] },
    { title: "Color and light", tools: [
      E("adjust", "Adjust", "Exposure, contrast, shadows, warmth and more.", P.adjust, [["exposure", "Exposure"], ["contrast", "Contrast"], ["brightness", "Brightness"], ["shadows", "Shadows"], ["lights", "Highlights"], ["saturation", "Saturation"], ["vibrance", "Vibrance"], ["warmth", "Warmth"], ["tint", "Tint"], ["fade", "Fade"]].map(([id, name]) => slide(id, name, 0, id === "fade" ? 0 : -100, 100)).concat(slide("hue", "Hue", 0, -180, 180, "°"), slide("gamma", "Gamma", 1, 0.2, 3, "", { step: 0.05 }))),
      E("levels", "Auto levels", "Fixes washed-out photos and color casts.", P.levels, []),
      E("gray", "Black and white", "Choose how each color turns to gray.", P.gray, [pick("look", "Mix", { eye: "As the eye sees", red: "Red filter, dark skies", green: "Green filter", blue: "Blue filter, old film", even: "Even" }), slide("amount", "Strength", 100, 0, 100, "%")]),
      E("invert", "Invert", "A negative, or dark mode for a screenshot.", P.invert, [yes("keep", "Flip light only, keep hues")]),
      E("duotone", "Gradient map", "Repaint light and dark in your colors.", P.duotone, [colors("colors", "Dark to light", ["#141226", "#a1385f", "#f6c98a"])]),
      E("threshold", "Pure black and white", "Clean line art, stamps and scans.", P.threshold, [slide("level", "Cutoff", 50, 1, 99, "%"), color("dark", "Ink", "#000000"), color("light", "Paper", "#ffffff")]),
      E("posterize", "Posterize", "A few flat tones.", P.posterize, [slide("steps", "Tones", 4, 2, 16)]),
      E("splash", "Color splash", "Keep one color, fade the rest.", P.splash, [color("color", "Color to keep", "#d8342b", { sample: true }), slide("reach", "Range", 28, 2, 120, "°")]),
      E("swap", "Replace a color", "Turn one color into another.", P.swap, [color("from", "From", "#ffffff", { sample: true }), color("to", "To", "#ffd200"), slide("reach", "How close a match", 14, 1, 60, "%"), yes("shade", "Keep shading", true)]),
    ] },
    { title: "Texture and blur", tools: [
      N("lens", "Blur the background", "Real lens blur, by distance. Click to choose the focus.", "lensBlur", [spots({ single: true, optional: true, label: "Focus", hint: "Click a spot to focus there. Left alone, the nearest thing is sharp." }), slide("amount", "Blur", 14, 1, 45), slide("sharp", "Depth in focus", 14, 0, 60, "%"), slide("shine", "Glowing highlights", 30, 0, 100, "%"), pictureOut(), q(92)], { size: 35 }),
      E("blur", "Blur", "Soften the whole picture.", P.blur, [slide("amount", "Amount", 12, 1, 100)]),
      E("sharpen", "Sharpen", "Crisper edges.", P.sharpen, [slide("amount", "Amount", 45, 5, 200, "%"), slide("radius", "Radius", 1.6, 0.8, 8, " px", { step: 0.2 })]),
      E("hide", "Blur a face or a number", "Drag over anything private.", P.hide, [boxes(), pick("how", "Cover with", { pixels: "Blocks", blur: "Blur", solid: "Solid color" }), color("color", "Color", "#000000", { when: is("how", "solid") })], { tail: "-hidden" }),
      E("pixelate", "Pixelate", "Big square pixels.", P.pixelate, [slide("size", "Block size", 14, 2, 100)]),
      E("tilt", "Tilt shift", "Make a street look like a model.", P.tilt, [seg("shape", "Focus", { band: "Band", round: "Round" }), slide("at", "Height", 55, 0, 100, "%"), slide("band", "Sharp area", 22, 2, 90, "%"), slide("amount", "Blur", 14, 2, 50)]),
      E("glow", "Soft glow", "Highlights bloom like old film.", P.glow, [slide("amount", "Strength", 55, 5, 100, "%"), slide("spread", "Spread", 18, 2, 60)]),
      E("grain", "Film grain", "Clumped in the midtones, like the real thing.", P.grain, [slide("amount", "Amount", 24, 2, 100), slide("size", "Grain size", 1, 1, 6), yes("color", "Color grain")]),
      E("vignette", "Vignette", "Darken or tint the corners.", P.vignette, [slide("amount", "Strength", 60, 5, 100, "%"), slide("reach", "Reach", 55, 10, 100, "%"), color("color", "Color", "#000000")]),
      E("shift", "Color split", "Pull red and blue apart.", P.shift, [slide("amount", "Distance", 8, 1, 60), slide("angle", "Direction", 0, 0, 180, "°")]),
      E("halftone", "Halftone", "Printed dots, in ink or full color.", P.halftone, [slide("size", "Dot size", 10, 3, 60), slide("angle", "Angle", 28, 0, 90, "°"), yes("color", "Keep the photo's colors"), color("ink", "Ink", "#111114", { when: (o) => !o.color }), color("paper", "Paper", "#f4f1e8")]),
      E("dither", "Dither", "Any palette, any dot size.", P.dither, [colors("colors", "Colors", ["#0b0b0c", "#f2f2f4"]), slide("dot", "Dot size", 3, 1, 16, " px"), seg("how", "Pattern", { spread: "Scattered", grid: "Grid" })]),
      E("emboss", "Emboss, edges and sketch", "Relief or pencil lines.", P.emboss, [seg("kind", "Style", { sketch: "Sketch", edges: "Edges", emboss: "Emboss" }), slide("amount", "Strength", 50, 5, 150)]),
    ] },
    { title: "Cut out and mark", tools: [
      N("nobg", "Remove background", "Finds the subject by itself, hair and all.", "nobg", BACK, { size: 51 }),
      N("pick", "Cut out by clicking", "Click a thing to lift it out. Click again to add or drop parts.", "pickOut", [spots({ hint: "Click what you want. Hold Alt, or switch to Leave out, for parts you do not." }), seg("take", "Keep", { thing: "What I clicked", rest: "Everything else" }), ...BACK], { size: 21, one: true }),
      E("cutout", "Remove a plain background", "For product shots, logos and signatures.", P.cutout, [yes("auto", "Read the color from the corners", true), color("color", "Background color", "#ffffff", { when: (o) => !o.auto, sample: true }), slide("reach", "How close a match", 12, 1, 60, "%"), slide("soft", "Soft edge", 1, 0, 6, " px"), yes("inside", "Clear enclosed areas too"), seg("back", "Replace with", { clear: "Nothing", color: "Color" }), color("fill", "New background", "#ffffff", { when: is("back", "color") }), yes("snug", "Crop to what is left", false, { when: is("back", "clear") })], { clear: true, tail: "-cutout" }),
      E("fill", "Fill transparency", "Put a color behind a see-through picture.", P.fill, [color("color", "Color", "#ffffff")]),
      E("watermark", "Watermark", "Words or a logo, once or tiled.", clean(P.stamp), marking.map((m) => (m.id === "scale" ? { ...m, value: 5 } : m)), { tail: "-marked" }),
      E("text", "Add text", "A caption in your own type and color.", P.stamp, [area("text", "Words", "Somewhere near the sea", { rows: 2 }), pick("font", "Letters", { serif: "Serif", sans: "Plain", heavy: "Heavy", mono: "Typewriter" }), color("color", "Color", "#ffffff"), slide("scale", "Size", 9, 1, 40, "%"), slide("outline", "Outline", 0, 0, 12), color("edge", "Outline color", "#000000", { when: (o) => o.outline > 0 }), slide("opacity", "Strength", 100, 5, 100, "%"), slide("angle", "Turn", 0, -90, 90, "°"), { id: "place", label: "Position", kind: "place", value: "center" }]),
      E("meme", "Meme maker", "Top text, bottom text.", P.meme, [text("top", "Top", "One does not simply"), text("bottom", "Bottom", "upload their files"), slide("scale", "Size", 10, 3, 24, "%"), yes("caps", "Capitals", true)]),
    ] },
    { title: "Read and inspect", tools: [
      N("depth", "Depth map", "How far away everything is, for 3D work.", "depthMap", [seg("near", "Nearest is", { light: "Light", dark: "Dark" }), seg("look", "Draw it in", { gray: "Gray", heat: "Heat colors" })], { size: 35 }),
      J("ocr", "Picture to text", "Read the words in a photo or screenshot.", "ocr", [], { view: "picture" }),
      J("scan", "Read a QR code", "From a photo or screenshot.", "scan", []),
      J("palette", "Pull out a palette", "Its main colors, as HEX and CSS.", "palette", [slide("count", "Colors", 6, 2, 24), pick("sort", "Order", { share: "Most used", light: "Dark to light" })]),
      { id: "colors", title: "Color picker", desc: "Magnify a pixel, copy HEX, RGB or HSL.", legacy: true, accept: picture },
      J("ascii", "Picture to text art", "Rebuild a photo out of characters.", "ascii", [slide("across", "Characters across", 140, 20, 400), pick("ramp", "Characters", { home: "Like the home page", classic: "Classic", fine: "Fine", blocks: "Blocks" }), yes("color", "In color"), yes("flip", "Dark on light")]),
      J("compare", "Compare two pictures", "Lights up every pixel that changed.", "differ", [slide("reach", "Ignore changes under", 4, 0, 50, "%"), color("color", "Mark in", "#ff4d3d")], { each: false, all: true, least: 2 }),
      J("details", "Photo details", "Camera, lens, exposure, location.", "about", []),
      J("private", "Remove private details", "Location and camera notes, picture untouched.", "strip", []),
      J("base64", "Picture to code", "A data URL, CSS or an HTML tag.", "encodeText", [pick("as", "Give me", { url: "Data URL", css: "CSS background", html: "HTML image", raw: "Plain Base64" })]),
    ] },
    { title: "Icons", tools: [
      J("icons", "Favicon and app icons", "Every size for a site, iOS, Android or an extension.", "iconPack", [pick("kind", "For", { site: "Website", ios: "iOS app", android: "Android app", extension: "Browser extension" }), text("name", "Site name", "", { when: is("kind", "site") }), seg("back", "Background", { clear: "Transparent", color: "Color" }), color("color", "Color", "#0b0b0c", { when: is("back", "color") })]),
    ] },
  ],
};
