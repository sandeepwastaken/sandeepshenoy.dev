import { pick, num, seg, yes } from "./options.js?v=5548c76a0e";
const old = (id, title, desc, accept) => ({ id, title, desc, legacy: true, accept });
const docs = ".docx,.odt,.rtf,.epub,.pptx,.md,.markdown,.html,.htm,.txt,.pdf";
const sheets = ".xlsx,.xlsm,.ods,.csv,.tsv,.json";
const T = (id, title, desc, run, options, accept, more) => ({ id: "doc-" + id, title, desc, run, options, engine: "docs", each: true, view: "any", accept, ...more });
export default {
  id: "docs", title: "Documents", desc: "Word, Excel, EPUB, slides, captions", icon: "M6 3h9l4 4v14H6z M9 9h7M9 13h7M9 17h4",
  groups: [
    { title: "Documents and tables", tools: [
      T("convert", "Convert documents", "Word, OpenDocument, RTF, EPUB, slides, PDF, Markdown, HTML.", "convert", [pick("out", "Save as", { docx: "Word", pdf: "PDF", epub: "EPUB", odt: "OpenDocument", rtf: "RTF", md: "Markdown", html: "HTML", txt: "Plain text" })], docs),
      T("join", "Join documents", "Several files become one, in your order.", "join", [pick("out", "Save as", { docx: "Word", pdf: "PDF", epub: "EPUB", odt: "OpenDocument", rtf: "RTF", md: "Markdown", html: "HTML", txt: "Plain text" }), yes("titles", "Start each with its file name")], docs, { each: false, all: true, least: 2 }),
      T("sheet", "Convert spreadsheets", "Excel, OpenDocument, CSV, TSV and JSON.", "tables", [pick("out", "Save as", { xlsx: "Excel", csv: "CSV", tsv: "TSV", json: "JSON", md: "Markdown", html: "HTML", pdf: "PDF" })], sheets),
      T("workbook", "Join spreadsheets", "Each file becomes a sheet, or one long table.", "workbook", [seg("how", "Make", { sheets: "Separate sheets", stack: "One long table" }), pick("out", "Save as", { xlsx: "Excel", csv: "CSV", json: "JSON" })], sheets, { each: false, all: true, least: 2 }),
      T("media", "Pull pictures from a document", "Every image inside Word, slides, EPUB or Excel.", "media", [], ".docx,.pptx,.xlsx,.epub,.odt,.odp"),
    ] },
    { title: "Captions", tools: [
      T("subs", "Convert and shift captions", "SRT, WebVTT and plain text, with new timing.", "subtitles", [seg("out", "Save as", { srt: "SRT", vtt: "VTT", txt: "Text" }), num("shift", "Shift by seconds", 0, -86400, 86400, { step: 0.1 }), pick("rate", "Frame rate fix", { 1: "None", "0.95904": "Made for 23.976, video is 25", "1.04271": "Made for 25, video is 23.976" })], ".srt,.vtt"),
    ] },
  ],
};
