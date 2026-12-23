import pdf from "./pdf.js?v=9c0ccbdb76";
import image from "./image.js?v=1eb2a5133a";
import video from "./video.js?v=4d84e125c0";
import motion from "./motion.js?v=cbe1f15ba6";
import audio from "./audio.js?v=733ec0e45a";
import docs from "./docs.js?v=a43bee80b0";
import files from "./files.js?v=8f27b3521f";
import { words, data, make } from "./text.js?v=24bc3c2242";

export const shelves = [pdf, image, video, motion, audio, docs, words, data, files, make];
export const tools = shelves.flatMap((shelf) => shelf.groups.flatMap((g) => g.tools.map((t) => ((t.shelf = shelf), t))));
export const byId = new Map(tools.map((t) => [t.id, t]));
// "I have a HEIC and need a JPG." Every pair opens a tool with it filled in.
const list = (s) => s.split(" ");
const families = [
  { tool: "image-convert", from: list("png jpg webp avif heic gif bmp tiff svg ico psd tga qoi ppm pcx jp2 cr2 nef arw dng"), to: list("png jpg webp avif gif bmp tiff ico pdf svg tga qoi ppm pcx jp2") },
  { tool: "video-convert", from: list("mp4 mov webm mkv avi wmv flv mpg ogv m4v ts 3gp vob"), to: list("mp4 webm mov mkv avi wmv flv mpg ogv m4v ts 3gp") },
  { tool: "video-gif", from: list("mp4 mov webm mkv avi m4v wmv flv mpg"), to: ["gif"], fixed: true },
  { tool: "video-webp", from: list("mp4 mov webm mkv"), to: ["webp"], fixed: true },
  { tool: "video-extract", from: list("mp4 mov webm mkv avi m4v wmv flv"), to: list("mp3 wav m4a flac ogg opus") },
  { tool: "audio-convert", from: list("mp3 wav m4a aac flac ogg opus aiff wma ac3 amr caf au m4r"), to: list("mp3 wav m4a flac ogg opus aac aiff wma ac3 caf au") },
  { tool: "doc-convert", from: list("docx odt rtf epub pptx pdf md html txt"), to: list("docx pdf epub odt rtf md html txt") },
  { tool: "doc-sheet", from: list("xlsx ods csv tsv json"), to: list("xlsx csv tsv json md html pdf") },
  { tool: "doc-subs", from: list("srt vtt"), to: list("srt vtt txt") },
  { tool: "font", from: list("ttf otf woff woff2"), to: list("woff2 woff ttf") },
  { tool: "gif-to-mp4", from: ["gif"], to: ["mp4"], fixed: true }, { tool: "gif-to-webm", from: ["gif"], to: ["webm"], fixed: true },
  { tool: "gif-to-webp", from: ["gif"], to: ["webp"], fixed: true }, { tool: "gif-to-apng", from: ["gif"], to: ["apng"], fixed: true }, { tool: "gif-to-mov", from: ["gif"], to: ["mov"], fixed: true },
  { tool: "gif-from-webp", from: ["webp"], to: ["gif"], fixed: true }, { tool: "gif-from-apng", from: ["apng"], to: ["gif"], fixed: true },
  { tool: "render", from: ["pdf"], to: list("png jpg webp"), fixed: true },
];
const pairs = new Map();
for (const f of families)
  for (const a of f.from)
    for (const b of f.to) if (a !== b && !(f.tool === "image-convert" && ((a === "gif" && b === "webp") || (a === "webp" && b === "gif")))) pairs.set(a + " " + b, { from: a, to: b, id: f.tool, preset: f.fixed ? {} : { out: b } });
export { pairs };
export const ending = (f) => (f.name.match(/\.([^.]+)$/)?.[1] || "").toLowerCase();
export const fits = (tool, file) => tool.accept === "*" || (tool.accept || "").split(",").includes("." + ending(file)) || (tool.accept === ".pdf" && file.type === "application/pdf");
