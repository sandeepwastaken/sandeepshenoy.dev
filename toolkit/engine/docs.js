// Documents, tables and captions. The Word, PDF, Markdown and Excel work lives
// in formats.js; this adds the other office formats around the same blocks.
import * as F from "../formats.js?v=70c1da6cc5";
import { bytes, ext, rename, stem } from "./kit.js?v=cb589a988e";

const parts = async (file) => {
  const list = await F.unpack(file);
  return async (name) => {
    const f = list.find((x) => x.webkitRelativePath === name || x.name === name || x.name === name.split("/").join(":"));
    return f && new DOMParser().parseFromString(await f.text(), "application/xml");
  };
};
const all = (n, name) => (n ? [...n.getElementsByTagNameNS("*", name)] : []);
const at = (n, name) => [...(n?.attributes || [])].find((a) => a.localName === name)?.value;
const link = (h) => (/^(https?:|mailto:|tel:)/i.test(h || "") ? h : undefined);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]).replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, "");
const fromHtml = (html) => F.readDocument(new File([html], "x.html"));

/* ---------- reading ---------- */
async function epub(file) {
  const get = await parts(file),
    path = at(all(await get("META-INF/container.xml"), "rootfile")[0], "full-path"),
    book = path && (await get(path));
  if (!book) throw Error(file.name + " is not an EPUB, or it is copy protected.");
  const base = path.includes("/") ? path.replace(/[^/]+$/, "") : "",
    items = Object.fromEntries(all(book, "item").map((i) => [at(i, "id"), at(i, "href")])),
    out = [];
  for (const ref of all(book, "itemref")) {
    const href = items[at(ref, "idref")];
    if (!href) continue;
    const page = await get(new URL(base + decodeURIComponent(href), "http://x/").pathname.slice(1).replace(/%20/g, " "));
    const body = all(page, "body")[0];
    if (body) out.push(...(await fromHtml("<body>" + new XMLSerializer().serializeToString(body) + "</body>")));
  }
  return out;
}
async function odt(file) {
  const doc = await (await parts(file))("content.xml"),
    body = all(doc, "text")[0];
  if (!body) throw Error(file.name + " is not an OpenDocument text file.");
  const looks = Object.fromEntries(all(doc, "style").map((s) => { const p = all(s, "text-properties")[0]; return [at(s, "name"), { b: at(p, "font-weight") === "bold", i: at(p, "font-style") === "italic" }]; })),
    ordered = new Set(all(doc, "list-style").filter((s) => s.firstElementChild?.localName === "list-level-style-number").map((s) => at(s, "name")));
  const runs = (n, look = {}) => [...n.childNodes].flatMap((c) => {
    if (c.nodeType === 3) return [{ text: c.data.replace(/\s+/g, " "), ...look }];
    if (c.localName === "s") return [{ text: " ".repeat(+at(c, "c") || 1), ...look }];
    if (c.localName === "tab") return [{ text: "\t", ...look }];
    if (c.localName === "line-break") return [{ text: "\n", ...look }];
    if (c.localName === "span") { const s = looks[at(c, "style-name")] || {}; return runs(c, { ...look, ...(s.b && { b: true }), ...(s.i && { i: true }) }); }
    if (c.localName === "a") return runs(c, { ...look, href: link(at(c, "href")) });
    return /^(note|annotation|frame)$/.test(c.localName) ? [] : runs(c, look);
  });
  const walk = (n, depth = -1, num = false) => [...n.children].flatMap((c) => {
    const k = c.localName;
    if (k === "h") return [{ type: "h", level: Math.min(6, +at(c, "outline-level") || 1), runs: runs(c) }];
    if (k === "p") { const r = runs(c); return r.some((x) => x.text.trim()) ? [depth >= 0 ? { type: "li", ordered: num, depth, runs: r } : { type: "p", runs: r }] : []; }
    if (k === "list") return walk(c, depth + 1, at(c, "style-name") ? ordered.has(at(c, "style-name")) : num);
    if (k === "table") return [{ type: "table", rows: all(c, "table-row").map((r) => [...r.children].filter((x) => x.localName === "table-cell").map((x) => all(x, "p").flatMap((p, i) => [...(i ? [{ text: "\n" }] : []), ...runs(p)]))) }];
    return /^(section|list-item|list-header|index-body|table-of-content)$/.test(k) ? walk(c, depth, num) : [];
  });
  return walk(body);
}
async function pptx(file) {
  const get = await parts(file),
    show = await get("ppt/presentation.xml"),
    rels = await get("ppt/_rels/presentation.xml.rels");
  if (!show) throw Error(file.name + " is not a PowerPoint file.");
  const to = Object.fromEntries(all(rels, "Relationship").map((r) => [at(r, "Id"), at(r, "Target")])),
    out = [];
  for (const [i, id] of all(show, "sldId").entries()) {
    const slide = await get("ppt/" + to[[...id.attributes].find((a) => a.prefix && a.localName === "id")?.value]?.replace(/^\/?ppt\//, ""));
    if (!slide) continue;
    let titled = false;
    for (const shape of [...all(slide, "sp"), ...all(slide, "tbl")]) {
      if (shape.localName === "tbl") { out.push({ type: "table", rows: all(shape, "tr").map((r) => all(r, "tc").map((c) => [{ text: all(c, "t").map((t) => t.textContent).join("") }])) }); continue; }
      const kind = at(all(shape, "ph")[0], "type"), title = /title/i.test(kind || "");
      for (const p of all(shape, "p")) {
        const r = all(p, "r").map((x) => ({ text: all(x, "t")[0]?.textContent || "", ...(at(all(x, "rPr")[0], "b") === "1" && { b: true }), ...(at(all(x, "rPr")[0], "i") === "1" && { i: true }) }));
        if (!r.some((x) => x.text.trim())) continue;
        const depth = +at(all(p, "pPr")[0], "lvl") || 0;
        if (title) (out.push({ type: "h", level: titled ? 3 : 2, runs: r }), (titled = true));
        else out.push(kind && !/subTitle/.test(kind) || kind === undefined && all(shape, "ph").length ? { type: "li", ordered: false, depth, runs: r } : { type: "p", runs: r });
      }
    }
    if (!titled && show) out.splice(out.length, 0);
    if (i < all(show, "sldId").length - 1) out.push({ type: "hr" });
  }
  return out;
}
function rtf(text) {
  if (!text.startsWith("{\\rtf")) throw Error("That is not a valid RTF file.");
  const cp = { 0x80: "€", 0x82: "‚", 0x84: "„", 0x85: "…", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x99: "™" };
  const stack = [], blocks = [];
  let s = { b: false, i: false, skip: false, uc: 1 }, runs = [], level = 0, eat = 0, row = null, cell = null;
  const add = (t) => { if (s.skip) return; const last = runs.at(-1); if (last && !!last.b === s.b && !!last.i === s.i) last.text += t; else runs.push({ text: t, ...(s.b && { b: true }), ...(s.i && { i: true }) }); };
  const end = () => { if (row) return add("\n"); if (runs.some((r) => r.text.trim())) blocks.push(level ? { type: "h", level, runs } : { type: "p", runs }); runs = []; };
  const re = /\\([a-z]+)(-?\d+)? ?|\\'([\da-f]{2})|\\([^a-z\d])|([{}])|([^\\{}\r\n]+)/gi;
  for (const [, word, num, hex, sign, brace, plain] of text.matchAll(re)) {
    if (brace === "{") stack.push({ ...s });
    else if (brace === "}") s = stack.pop() || s;
    else if (hex) { if (eat) eat--; else { const n = parseInt(hex, 16); add(cp[n] || String.fromCharCode(n)); } }
    else if (plain) { const t = eat ? plain.slice(eat) : plain; eat = Math.max(0, eat - plain.length); add(t); }
    else if (sign) { if (sign === "*") s.skip = true; else if (sign === "~") add("\u00a0"); else if (sign === "_") add("-"); else if (/[\\{}]/.test(sign)) add(sign); }
    else if (/^(fonttbl|colortbl|stylesheet|info|pict|header\w?|footer\w?|footnote|listtable|listoverridetable|generator|themedata|xmlnstbl)$/.test(word)) s.skip = true;
    else if (word === "b" || word === "i") s[word] = num !== "0";
    else if (word === "plain") (s.b = false), (s.i = false);
    else if (word === "uc") s.uc = +num;
    else if (word === "u") { add(String.fromCharCode(+num < 0 ? +num + 65536 : +num)); eat = s.uc; }
    else if (word === "par" || word === "sect" || word === "page") end();
    else if (word === "pard") level = 0;
    else if (word === "outlinelevel") level = Math.min(6, +num + 1);
    else if (word === "trowd") row ||= [];
    else if (word === "cell") row?.push(runs), (runs = []);
    else if (word === "row" && row) { const last = blocks.at(-1); if (last?.open) last.rows.push(row); else blocks.push({ type: "table", rows: [row], open: true }); row = null; runs = []; }
    else if (word === "tab") add("\t");
    else if (word === "line") add("\n");
    else { const c = { emdash: "—", endash: "–", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”", bullet: "•" }[word]; if (c) add(c); }
  }
  end();
  return blocks;
}
export async function readBlocks(file) {
  const e = ext(file);
  let blocks;
  if (e === "epub") blocks = await epub(file);
  else if (e === "odt") blocks = await odt(file);
  else if (e === "pptx") blocks = await pptx(file);
  else if (e === "rtf") blocks = rtf(await file.text());
  else if (e === "pdf") {
    const { read } = await import("../convert.js?v=c99fec8c20"),
      src = await read(file);
    try {
      blocks = await F.readDocument(file, src.pdf);
    } finally {
      src.task?.destroy();
    }
  } else blocks = await F.readDocument(file);
  if (!blocks.length) throw Error("No text found in " + file.name + "." + (e === "pdf" ? " If it is a scan, use Read a scanned PDF." : ""));
  return blocks;
}
/* ---------- writing ---------- */
const zip = async (files) => {
  const { zipSync } = await import("../vendor/fflate.js?v=a3a0a0275d"),
    map = {};
  // The first entry says what the file is and has to stay unpacked.
  for (const [name, text] of files) map[name] = [new TextEncoder().encode(text), { level: name === "mimetype" ? 0 : 6 }];
  return zipSync(map);
};
async function toEpub(blocks, title) {
  // A new chapter at every top heading.
  const top = Math.min(...blocks.filter((b) => b.type === "h").map((b) => b.level), 7),
    chapters = [[]];
  for (const b of blocks) {
    if (b.type === "h" && b.level === top && chapters.at(-1).length) chapters.push([]);
    chapters.at(-1).push(b);
  }
  const name = (c, i) => (c[0].type === "h" ? c[0].runs.map((r) => r.text).join("") : i ? "Part " + (i + 1) : title);
  const page = (t, body) => {
    const doc = new DOMParser().parseFromString("<body>" + body + "</body>", "text/html"),
      inner = [...doc.body.childNodes].map((n) => new XMLSerializer().serializeToString(n)).join("\n").replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, "");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en"><head><title>${esc(t)}</title><link rel="stylesheet" href="book.css"/></head><body>${inner}</body></html>`;
  };
  const id = "urn:uuid:" + crypto.randomUUID();
  return zip([
    ["mimetype", "application/epub+zip"],
    ["META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ["book/book.opf", `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${id}</dc:identifier><dc:title>${esc(title)}</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="book.css" media-type="text/css"/>${chapters.map((_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join("")}</manifest><spine>${chapters.map((_, i) => `<itemref idref="c${i}"/>`).join("")}</spine></package>`],
    ["book/nav.xhtml", page("Contents", "").replace("</body>", `<nav epub:type="toc"><h1>Contents</h1><ol>${chapters.map((c, i) => `<li><a href="c${i}.xhtml">${esc(name(c, i))}</a></li>`).join("")}</ol></nav></body>`)],
    ["book/book.css", "body{line-height:1.5}h1,h2,h3{line-height:1.2;margin:1.4em 0 .5em}table{border-collapse:collapse}td,th{border:1px solid #999;padding:.3em .5em}blockquote{margin-left:1em;font-style:italic}"],
    ...chapters.map((c, i) => [`book/c${i}.xhtml`, page(name(c, i), F.toHTML(c))]),
  ]);
}
async function toOdt(blocks) {
  const ns = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink"';
  const words = (t) => esc(t).replace(/\n/g, "<text:line-break/>").replace(/\t/g, "<text:tab/>").replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`);
  const inline = (runs) => runs.map((r) => { const look = (r.b ? "B" : "") + (r.i ? "I" : "") + (r.code ? "C" : ""), s = look ? `<text:span text:style-name="${look}">${words(r.text)}</text:span>` : words(r.text); return r.href ? `<text:a xlink:type="simple" xlink:href="${esc(r.href)}">${s}</text:a>` : s; }).join("");
  let body = "";
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === "h") body += `<text:h text:style-name="H${b.level}" text:outline-level="${b.level}">${inline(b.runs)}</text:h>`;
    else if (b.type === "li") {
      let list = "", kind = b.ordered;
      for (; i < blocks.length && blocks[i].type === "li" && (blocks[i].depth > 0 || blocks[i].ordered === kind); i++) { const x = blocks[i], n = x.depth; list += "<text:list-item>" + `<text:list text:style-name="${x.ordered ? "LN" : "LB"}"><text:list-item>`.repeat(n) + `<text:p>${inline(x.runs)}</text:p>` + "</text:list-item></text:list>".repeat(n) + "</text:list-item>"; }
      i--;
      body += `<text:list text:style-name="${kind ? "LN" : "LB"}">${list}</text:list>`;
    } else if (b.type === "table") { const n = Math.max(...b.rows.map((r) => r.length), 1); body += `<table:table><table:table-column table:number-columns-repeated="${n}"/>${b.rows.map((r) => `<table:table-row>${Array.from({ length: n }, (_, c) => `<table:table-cell table:style-name="TC"><text:p>${inline(r[c] || [])}</text:p></table:table-cell>`).join("")}</table:table-row>`).join("")}</table:table>`; }
    else if (b.type === "hr") body += '<text:p text:style-name="HR"/>';
    else if (b.type === "code") body += `<text:p text:style-name="Code">${words(b.text)}</text:p>`;
    else body += `<text:p text:style-name="${b.type === "quote" ? "Q" : "P"}">${inline(b.runs)}</text:p>`;
  }
  const style = (name, para, run) => `<style:style style:name="${name}" style:family="paragraph"><style:paragraph-properties ${para}/><style:text-properties ${run || ""}/></style:style>`,
    span = (name, run) => `<style:style style:name="${name}" style:family="text"><style:text-properties ${run}/></style:style>`,
    b = 'fo:font-weight="bold"', it = 'fo:font-style="italic"', mono = 'fo:font-family="monospace"',
    levels = (make) => [1, 2, 3, 4, 5].map((l) => make(l, `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" fo:text-indent="-0.25in" fo:margin-left="${l * 0.3 + 0.2}in"/></style:list-level-properties>`)).join("");
  const looks = [24, 18, 15, 13, 12, 11].map((s, i) => style("H" + (i + 1), 'fo:margin-top="0.22in" fo:margin-bottom="0.08in" fo:keep-with-next="always"', `${b} fo:font-size="${s}pt"`)).join("") + style("P", 'fo:margin-bottom="0.1in"') + style("Q", 'fo:margin-left="0.4in" fo:margin-bottom="0.1in"', it) + style("Code", 'fo:background-color="#eeeeee" fo:margin-bottom="0.1in"', mono) + style("HR", 'fo:border-bottom="0.5pt solid #999999"') + '<style:style style:name="TC" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid #999999" fo:padding="0.05in"/></style:style>' + span("B", b) + span("I", it) + span("BI", b + " " + it) + span("C", mono) + span("BC", b + " " + mono) + span("IC", it + " " + mono) + span("BIC", [b, it, mono].join(" ")) + `<text:list-style style:name="LB">${levels((l, p) => `<text:list-level-style-bullet text:level="${l}" text:bullet-char="•">${p}</text:list-level-style-bullet>`)}</text:list-style><text:list-style style:name="LN">${levels((l, p) => `<text:list-level-style-number text:level="${l}" style:num-suffix="." style:num-format="1">${p}</text:list-level-style-number>`)}</text:list-style>`;
  return zip([
    ["mimetype", "application/vnd.oasis.opendocument.text"],
    ["META-INF/manifest.xml", '<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>'],
    ["content.xml", `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${ns} office:version="1.2"><office:automatic-styles>${looks}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`],
  ]);
}
function toRtf(blocks) {
  const words = (t) => [...t.replace(/[\\{}]/g, "\\$&")].map((c) => (c === "\n" ? "\\line " : c === "\t" ? "\\tab " : c.codePointAt(0) < 128 ? c : [...Array(c.length).keys()].map((i) => { const n = c.charCodeAt(i); return `\\u${n > 32767 ? n - 65536 : n}?`; }).join(""))).join("");
  const inline = (runs) => runs.map((r) => { const s = `{${r.b ? "\\b" : ""}${r.i ? "\\i" : ""}${r.code ? "\\f1" : ""} ${words(r.text)}}`; return r.href ? `{\\field{\\*\\fldinst HYPERLINK "${words(r.href)}"}{\\fldrslt ${s}}}` : s; }).join("");
  let n = 0;
  const body = blocks.map((b) => {
    if (b.type !== "li") n = 0;
    if (b.type === "h") return `\\pard\\outlinelevel${b.level - 1}\\sb280\\sa100\\keepn{\\b\\fs${[48, 36, 30, 26, 24, 22][b.level - 1]} ${inline(b.runs)}}\\par`;
    if (b.type === "li") return `\\pard\\li${(b.depth + 1) * 360}\\fi-260\\sa60 ${b.ordered ? ++n + "." : "\\bullet"}\\tab ${inline(b.runs)}\\par`;
    if (b.type === "quote") return `\\pard\\li500\\sa140{\\i ${inline(b.runs)}}\\par`;
    if (b.type === "code") return `\\pard\\sa140{\\f1 ${words(b.text)}}\\par`;
    if (b.type === "hr") return "\\pard\\brdrb\\brdrs\\brdrw10\\sa140\\par";
    if (b.type === "table") { const c = Math.max(...b.rows.map((r) => r.length), 1), w = Math.floor(9000 / c); return b.rows.map((r) => "\\trowd" + Array.from({ length: c }, (_, i) => `\\clbrdrt\\brdrs\\clbrdrl\\brdrs\\clbrdrb\\brdrs\\clbrdrr\\brdrs\\cellx${w * (i + 1)}`).join("") + Array.from({ length: c }, (_, i) => `\\pard\\intbl ${inline(r[i] || [])}\\cell`).join("") + "\\row").join("\n") + "\\pard\\par"; }
    return `\\pard\\sa140 ${inline(b.runs)}\\par`;
  }).join("\n");
  return "{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1{\\fonttbl{\\f0 Helvetica;}{\\f1 Courier New;}}\\fs22\n" + body + "\n}";
}
const write = (blocks, out, title) => (out === "epub" ? toEpub(blocks, title) : out === "odt" ? toOdt(blocks) : out === "rtf" ? toRtf(blocks) : F.writeDocument(blocks, out, title));
export const convert = async (file, o) => ({ name: rename(file, o.out), data: await write(await readBlocks(file), o.out, stem(file)) });
export async function join(files, o, ctx) {
  const list = [];
  for (const [i, f] of files.entries()) {
    ctx.progress(i / files.length, f.name);
    if (o.titles) list.push({ type: "h", level: 1, runs: [{ text: stem(f) }] });
    list.push(...(await readBlocks(f)));
  }
  return [{ name: "joined." + o.out, data: await write(list, o.out, "Joined") }];
}
/* ---------- tables ---------- */
async function readSheets(file) {
  if (ext(file) !== "ods") return F.readTables(file);
  const doc = await (await parts(file))("content.xml");
  return all(doc, "table").map((t) => {
    const rows = [];
    for (const r of all(t, "table-row")) {
      const row = [];
      for (const c of r.children) {
        if (!/cell$/.test(c.localName)) continue;
        const kind = at(c, "value-type"), text = all(c, "p").map((p) => p.textContent).join("\n"),
          v = /^(float|currency|percentage)$/.test(kind) ? +at(c, "value") : kind === "boolean" ? at(c, "boolean-value") === "true" : kind === "date" ? at(c, "date-value") : text;
        // A sheet's empty tail is one cell repeated thousands of times.
        for (let n = Math.min(+at(c, "number-columns-repeated") || 1, v === "" ? 256 : 4096); n--; ) row.push(v);
      }
      while (row.at(-1) === "") row.pop();
      for (let n = row.length ? Math.min(+at(r, "number-rows-repeated") || 1, 10000) : 1; n--; ) rows.push([...row]);
    }
    while (rows.length && !rows.at(-1).length) rows.pop();
    return { name: at(t, "name"), rows };
  }).filter((s) => s.rows.length);
}
export async function tables(file, o) {
  return (await F.writeTables(await readSheets(file), o.out, stem(file))).map(({ suffix, data }) => ({ name: rename(file, o.out, suffix), data }));
}
export async function workbook(files, o) {
  let sheets = [];
  const used = new Set();
  for (const f of files) {
    const got = await readSheets(f);
    for (const s of got) {
      const base = (got.length > 1 ? stem(f) + " " + s.name : stem(f)).replace(/[[\]:*?/\\]/g, " ").slice(0, 28);
      let name = base;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = base.slice(0, 26) + " " + n;
      used.add(name.toLowerCase());
      sheets.push({ name, rows: s.rows });
    }
  }
  if (o.how === "stack") {
    const heads = [...new Set(sheets.flatMap((s) => s.rows[0].map(String)))];
    sheets = [{ name: "All", rows: [heads, ...sheets.flatMap((s) => { const at = heads.map((h) => s.rows[0].map(String).indexOf(h)); return s.rows.slice(1).map((r) => at.map((i) => (i < 0 ? "" : (r[i] ?? "")))); })] }];
  }
  return (await F.writeTables(sheets, o.out, "joined")).map(({ suffix, data }) => ({ name: "joined" + suffix + "." + o.out, data }));
}
export async function media(file) {
  const list = (await F.unpack(file)).filter((f) => /\.(png|jpe?g|gif|bmp|tiff?|svg|webp|emf|wmf|mp4|mp3|wav|m4a)$/i.test(f.name));
  if (!list.length) throw Error("No pictures inside " + file.name + ".");
  return list.map((f) => ({ name: stem(file) + "-" + f.name.split(/[/:]/).pop(), data: f }));
}
export async function subtitles(file, o) {
  const cues = (await F.readSubtitles(file)).map((c) => ({ ...c, from: c.from * o.rate, to: c.to * o.rate }));
  return { name: rename(file, o.out), data: F.writeSubtitles(cues, o.out, +o.shift || 0), note: cues.length + " captions" };
}
