// Readers and writers for documents, tables, subtitles and sound. Each family
// is read into one plain structure, so every input can go to every output.
const zipLibrary = () => import("./vendor/fflate.js?v=a3a0a0275d");
const extension = (name) => (name.match(/\.([^.]+)$/)?.[1] || "").toLowerCase();
const xmlText = (s) =>
  String(s)
    // Characters XML 1.0 cannot carry at all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
export const readable = (bytes) =>
  bytes < 1024 ? bytes + " B" : bytes < 1048576 ? Math.round(bytes / 1024) + " KB" : (bytes / 1048576).toFixed(1) + " MB";

// Files saved by older versions of Excel and Notepad are often not UTF-8.
export async function readText(file) {
  const data = new Uint8Array(await file.arrayBuffer());
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder("utf-16be").decode(data);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}
async function openZip(file, wanted) {
  const { unzipSync } = await zipLibrary();
  let total = 0;
  try {
    return unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => {
        if (f.name.endsWith("/") || (wanted && !wanted.test(f.name))) return false;
        total += f.originalSize;
        if (total > 1.2e9) throw Error("That archive unpacks to more than a browser tab can hold.");
        return true;
      },
    });
  } catch (e) {
    if (/tab can hold/.test(e.message)) throw e;
    throw Error(file.name + " could not be opened. It may be damaged or password protected.");
  }
}
async function xmlParts(file, wanted) {
  const files = await openZip(file, wanted);
  return (name) => {
    const data = files[name.replace(/^\//, "")];
    return data && new DOMParser().parseFromString(new TextDecoder().decode(data), "application/xml");
  };
}
export async function unpack(file) {
  const files = await openZip(file);
  return Object.entries(files)
    .filter(([name]) => !/(^|\/)(__MACOSX\/|\.DS_Store$)/.test(name))
    .map(([name, data]) => new File([data], name));
}
const all = (node, name) => (node ? [...node.getElementsByTagNameNS("*", name)] : []);
const kids = (node, name) => [...(node?.children || [])].filter((c) => !name || c.localName === name);
const attr = (node, name) => {
  for (const a of node?.attributes || []) if (a.localName === name) return a.value;
  return undefined;
};

/* ------------------------------------------------------------ documents
   A document is a list of blocks:
     { type: "h", level, runs }  { type: "p", runs }  { type: "quote", runs }
     { type: "li", ordered, depth, runs }  { type: "code", text }
     { type: "table", rows: [[runs]] }  { type: "hr" }
   and a run is { text, b, i, code, href }. */
const plain = (runs) => runs.map((r) => r.text).join("");
const safeLink = (href) => (/^(https?:|mailto:|tel:)/i.test(href || "") ? href : undefined);
function tidy(runs) {
  const out = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = out.at(-1);
    if (last && ["b", "i", "code", "href"].every((k) => (last[k] || "") === (run[k] || ""))) last.text += run.text;
    else out.push({ ...run });
  }
  return out;
}

export async function readDocument(file, pdf) {
  const type = extension(file.name);
  if (pdf) return fromPDF(pdf);
  if (type === "docx") return fromWord(file);
  const text = (await readText(file)).replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (type === "md" || type === "markdown") return fromMarkdown(text);
  if (type === "html" || type === "htm") return fromHTML(text);
  if (type === "txt")
    return text
      .split(/\n[ \t]*\n+/)
      .filter((t) => t.trim())
      .map((t) => ({ type: "p", runs: [{ text: t.replace(/\n+$/, "") }] }));
  throw Error("Choose a Word (.docx), PDF, Markdown, HTML or text file.");
}

async function fromWord(file) {
  const part = await xmlParts(file, /^word\/(document|styles|numbering|_rels\/document)\.xml/);
  const body = all(part("word/document.xml"), "body")[0];
  if (!body) throw Error(file.name + " is not a Word document.");
  const links = Object.fromEntries(
    all(part("word/_rels/document.xml.rels"), "Relationship").map((r) => [attr(r, "Id"), attr(r, "Target")]),
  );
  const levels = {};
  for (const style of all(part("word/styles.xml"), "style")) {
    const name = attr(kids(style, "name")[0], "val") || "";
    const heading = name.match(/^heading (\d)/i);
    if (heading) levels[attr(style, "styleId")] = +heading[1];
    else if (/^title$/i.test(name)) levels[attr(style, "styleId")] = 1;
  }
  const numbering = part("word/numbering.xml");
  const bullets = {};
  for (const n of all(numbering, "abstractNum"))
    bullets[attr(n, "abstractNumId")] = kids(n, "lvl").map((l) => attr(kids(l, "numFmt")[0], "val") === "bullet");
  const lists = Object.fromEntries(
    all(numbering, "num").map((n) => [attr(n, "numId"), bullets[attr(kids(n, "abstractNumId")[0], "val")]]),
  );
  const on = (props, name) => {
    const node = kids(props, name)[0];
    return !!node && !/^(0|false|off)$/.test(attr(node, "val") || "");
  };
  function runs(p) {
    const out = [];
    (function walk(node, href) {
      for (const child of node.children) {
        if (child.localName === "hyperlink") walk(child, safeLink(links[attr(child, "id")]));
        else if (child.localName === "r") {
          const props = kids(child, "rPr")[0];
          let text = "";
          for (const bit of child.children)
            if (bit.localName === "t") text += bit.textContent;
            else if (bit.localName === "tab") text += "\t";
            else if (bit.localName === "br" || bit.localName === "cr") text += "\n";
            else if (bit.localName === "noBreakHyphen") text += "\u2011";
          const code = /consolas|courier|mono|menlo/i.test(attr(kids(props, "rFonts")[0], "ascii") || "");
          out.push({ text, b: on(props, "b"), i: on(props, "i"), code, href });
        } else if (/^(ins|smartTag|sdt|sdtContent|fldSimple)$/.test(child.localName)) walk(child, href);
      }
    })(p);
    return tidy(out);
  }
  const blocks = [];
  (function walk(parent) {
    for (const node of parent.children) {
      if (node.localName === "sdt" || node.localName === "sdtContent") walk(node);
      else if (node.localName === "tbl") {
        const rows = kids(node, "tr").map((tr) =>
          kids(tr, "tc").map((tc) => tidy(all(tc, "p").flatMap((p, i) => [...(i ? [{ text: "\n" }] : []), ...runs(p)]))),
        );
        // The writers make the first row bold on their own.
        rows[0]?.forEach((c) => c.forEach((run) => (run.b = false)));
        if (rows.length) blocks.push({ type: "table", rows });
      } else if (node.localName === "p") {
        const props = kids(node, "pPr")[0],
          style = attr(kids(props, "pStyle")[0], "val"),
          num = kids(props, "numPr")[0],
          content = runs(node);
        if (!plain(content).trim()) continue;
        if (levels[style]) blocks.push({ type: "h", level: Math.min(6, levels[style]), runs: content.map((r) => ({ ...r, b: false })) });
        else if (/^(code|html ?preformatted|source ?code)/i.test(style || "")) {
          const last = blocks.at(-1);
          if (last?.type === "code" && last.from === node.previousElementSibling) last.text += "\n" + plain(content);
          else blocks.push({ type: "code", text: plain(content) });
          blocks.at(-1).from = node;
        } else if (num || /list/i.test(style || "")) {
          const depth = +(attr(kids(num, "ilvl")[0], "val") || 0);
          const kinds = lists[attr(kids(num, "numId")[0], "val")];
          const bullet = kinds ? kinds[depth] !== false : !/number/i.test(style || "");
          blocks.push({ type: "li", ordered: !bullet, depth, runs: content });
        } else blocks.push({ type: /quote/i.test(style || "") ? "quote" : "p", runs: content });
      }
    }
  })(body);
  return blocks;
}

// A PDF only records where letters sit. Lines are rebuilt from positions and
// headings are guessed from size, so columns and tables come out as text.
async function fromPDF(pdf) {
  const lines = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const { items } = await (await pdf.getPage(n)).getTextContent();
    let line;
    for (const item of items) {
      if (!item.str) continue;
      const [, , c, d, x, y] = item.transform,
        size = Math.hypot(c, d) || item.height;
      if (line && Math.abs(y - line.y) < size * 0.5 && x >= line.end - size) {
        if (x - line.end > size * 0.16 && !/\s$/.test(line.text) && !/^\s/.test(item.str)) line.text += " ";
        line.text += item.str;
        line.end = x + item.width;
        if (item.str.trim()) line.size = Math.max(line.size, size);
      } else if (item.str.trim()) {
        line = { text: item.str, x, y, end: x + item.width, size, page: n };
        lines.push(line);
      }
    }
  }
  if (!lines.length) throw Error("No selectable text found. Scanned pages need OCR first.");
  const weight = {};
  for (const l of lines) weight[Math.round(l.size)] = (weight[Math.round(l.size)] || 0) + l.text.length;
  const body = +Object.entries(weight).sort((a, b) => b[1] - a[1])[0][0];
  const blocks = [];
  let last;
  for (const line of lines) {
    const bullet = line.text.match(/^\s*(?:[•◦▪‣●]|(\d{1,3})[.)])\s+(?=\S)/);
    const level = line.size > body * 1.7 ? 1 : line.size > body * 1.35 ? 2 : line.size > body * 1.12 ? 3 : 0;
    const block = blocks.at(-1);
    const joins =
      last &&
      !bullet &&
      last.page === line.page &&
      Math.abs(last.size - line.size) < 1 &&
      last.y - line.y > 0 &&
      last.y - line.y < line.size * 1.65 &&
      (block.level || 0) === level;
    if (joins) {
      const run = block.runs[0];
      run.text = run.text.trimEnd() + (/[\p{L}]-$/u.test(run.text) && /^\p{Ll}/u.test(line.text) ? "" : " ") + line.text.trim();
    } else {
      const runs = [{ text: line.text.slice(bullet?.[0].length || 0).trim() }];
      blocks.push(level ? { type: "h", level, runs } : bullet ? { type: "li", ordered: !!bullet[1], depth: 0, runs } : { type: "p", runs });
    }
    last = line;
  }
  return blocks;
}

function fromHTML(text) {
  const page = new DOMParser().parseFromString(text, "text/html");
  const blocks = [];
  const outer = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DETAILS|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|SUMMARY|TABLE|UL|BODY)$/;
  const hidden = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|HEAD|SVG|IFRAME|BUTTON|SELECT)$/i;
  function inline(node, style, out) {
    if (node.nodeType === 3) out.push({ ...style, text: node.data.replace(/[ \t\n\r\f]+/g, " ") });
    if (node.nodeType !== 1 || hidden.test(node.tagName)) return;
    if (node.tagName === "BR") return out.push({ ...style, text: "\n" });
    if (node.tagName === "IMG") return out.push({ ...style, text: node.alt });
    const next = { ...style };
    if (/^(B|STRONG)$/.test(node.tagName)) next.b = true;
    if (/^(I|EM|CITE)$/.test(node.tagName)) next.i = true;
    if (/^(CODE|KBD|SAMP)$/.test(node.tagName)) next.code = true;
    if (node.tagName === "A") next.href = safeLink(node.getAttribute("href"));
    for (const child of node.childNodes) inline(child, next, out);
  }
  function flush(kind, nodes) {
    const runs = [];
    nodes.splice(0).forEach((n) => inline(n, {}, runs));
    const clean = tidy(runs);
    if (!plain(clean).trim()) return;
    clean[0].text = clean[0].text.trimStart();
    clean.at(-1).text = clean.at(-1).text.trimEnd();
    clean.forEach((r, i) => i && /\s$/.test(clean[i - 1].text) && (r.text = r.text.replace(/^ /, "")));
    blocks.push({ ...kind, runs: tidy(clean) });
  }
  (function walk(node, kind, depth) {
    const loose = [];
    for (const child of node.childNodes) {
      const tag = child.tagName;
      if (!tag || !(outer.test(tag) || child.querySelector?.("p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,pre"))) {
        loose.push(child);
        continue;
      }
      flush(kind, loose);
      if (hidden.test(tag)) continue;
      if (/^H[1-6]$/.test(tag)) flush({ type: "h", level: +tag[1] }, [...child.childNodes]);
      else if (tag === "HR") blocks.push({ type: "hr" });
      else if (tag === "PRE") blocks.push({ type: "code", text: child.textContent.replace(/\n$/, "") });
      else if (tag === "UL" || tag === "OL") walk(child, kind, depth + 1);
      else if (tag === "LI") walk(child, { type: "li", ordered: node.tagName === "OL", depth: Math.max(0, depth) }, depth);
      else if (tag === "BLOCKQUOTE") walk(child, { type: "quote" }, depth);
      else if (tag === "TABLE")
        blocks.push({
          type: "table",
          rows: [...child.rows].map((row) =>
            [...row.cells].map((cell) => {
              const runs = [];
              cell.childNodes.forEach((n) => inline(n, {}, runs));
              return tidy(runs).map((r, i, a) => ({ ...r, text: a.length === 1 ? r.text.trim() : r.text }));
            }),
          ),
        });
      else walk(child, kind, depth);
    }
    flush(kind, loose);
  })(page.body, { type: "p" }, -1);
  return blocks;
}

function markdownRuns(text, style = {}) {
  const out = [];
  const rule =
    /\\([\\`*_{}[\]()#+\-.!|~>])|(`+)([\s\S]*?[^`])\2(?!`)|!\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)|\[([^\]]+)\]\(\s*<?((?:[^\s()<>]|\([^\s()]*\))+)>?(?:\s+"[^"]*")?\s*\)|<(https?:[^>\s]+)>|(\*\*|__)(?=\S)([\s\S]*?\S)\8|(\*|(?<![\p{L}\p{N}])_)(?=\S)([\s\S]*?\S)\10(?!\*)/gu;
  let at = 0;
  for (const m of text.matchAll(rule)) {
    out.push({ ...style, text: text.slice(at, m.index) });
    at = m.index + m[0].length;
    if (m[1]) out.push({ ...style, text: m[1] });
    else if (m[2]) out.push({ ...style, code: true, text: m[3].trim() });
    else if (m[4] != null) out.push({ ...style, text: m[4] });
    else if (m[5]) out.push(...markdownRuns(m[5], { ...style, href: safeLink(m[6]) }));
    else if (m[7]) out.push({ ...style, href: m[7], text: m[7] });
    else if (m[8]) out.push(...markdownRuns(m[9], { ...style, b: true }));
    else out.push(...markdownRuns(m[11], { ...style, i: true }));
  }
  out.push({ ...style, text: text.slice(at) });
  return tidy(out);
}
function fromMarkdown(text) {
  const lines = text.split("\n"),
    blocks = [];
  const cells = (line) =>
    line
      .trim()
      .replace(/^\||(?<!\\)\|$/g, "")
      .split(/(?<!\\)\|/)
      .map((c) => markdownRuns(c.trim()));
  const starts = /^(\s*([-*+]|\d{1,9}[.)])\s+|#{1,6}\s|\s{0,3}>|\s{0,3}(```|~~~))/;
  const rule = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    let m;
    if (!line.trim()) i++;
    else if ((m = line.match(/^\s{0,3}(`{3,}|~{3,})/))) {
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(m[1]); i++) code.push(lines[i]);
      i++;
      blocks.push({ type: "code", text: code.join("\n") });
    } else if ((m = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/))) {
      blocks.push({ type: "h", level: m[1].length, runs: markdownRuns(m[2]) });
      i++;
    } else if (rule.test(line)) {
      blocks.push({ type: "hr" });
      i++;
    } else if (/\|/.test(line) && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] || "")) {
      const rows = [cells(line)];
      for (i += 2; i < lines.length && /\|/.test(lines[i]); i++) rows.push(cells(lines[i]));
      blocks.push({ type: "table", rows });
    } else if (/^\s{0,3}>/.test(line)) {
      const quote = [];
      for (; i < lines.length && /^\s{0,3}>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
      for (const part of quote.join("\n").split(/\n\s*\n/))
        if (part.trim()) blocks.push({ type: "quote", runs: markdownRuns(part.replace(/\n/g, " ")) });
    } else {
      const item = line.match(/^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/);
      const body = [item ? item[3] : line.trim()];
      for (i++; i < lines.length && lines[i].trim() && !starts.test(lines[i]) && !rule.test(lines[i]) && !/^\s*=+\s*$/.test(lines[i]); i++)
        body.push(lines[i].trim() + (/ {2}$/.test(lines[i]) ? "\n" : ""));
      const runs = markdownRuns(body.join(" ").replace(/\n /g, "\n").trimEnd());
      if (item) blocks.push({ type: "li", ordered: /\d/.test(item[2]), indent: item[1].replace(/\t/g, "    ").length, runs });
      else if (/^\s*=+\s*$/.test(lines[i] || "")) {
        blocks.push({ type: "h", level: 1, runs });
        i++;
      } else blocks.push({ type: "p", runs });
    }
  }
  // Two, three or four spaces all mean one level deeper than the line above.
  let indents = [];
  for (const b of blocks) {
    if (b.type !== "li") {
      indents = [];
      continue;
    }
    while (indents.length && b.indent < indents.at(-1)) indents.pop();
    if (!indents.length || b.indent > indents.at(-1) + 1) indents.push(b.indent);
    b.depth = Math.min(8, indents.length - 1);
    delete b.indent;
  }
  return blocks;
}

// Ordered items count up on their own, starting over with each list.
function numbered(blocks) {
  let counts = [],
    kinds = [];
  return blocks.map((b) => {
    if (b.type !== "li") {
      counts = [];
      return b;
    }
    counts.length = kinds.length = b.depth + 1;
    if (kinds[b.depth] !== b.ordered) counts[b.depth] = 0;
    kinds[b.depth] = b.ordered;
    counts[b.depth] = (counts[b.depth] || 0) + 1;
    return { ...b, n: counts[b.depth] };
  });
}
export function toHTML(blocks) {
  const inline = (runs) =>
    runs
      .map((r) => {
        let t = xmlText(r.text).replace(/\n/g, "<br>");
        if (r.code) t = "<code>" + t + "</code>";
        if (r.i) t = "<em>" + t + "</em>";
        if (r.b) t = "<strong>" + t + "</strong>";
        return r.href ? '<a href="' + xmlText(r.href) + '">' + t + "</a>" : t;
      })
      .join("");
  let html = "";
  const stack = [];
  const close = (to) => {
    while (stack.length > to) html += "</li></" + stack.pop() + ">\n";
  };
  for (const b of blocks) {
    if (b.type === "li") {
      const tag = b.ordered ? "ol" : "ul";
      if (stack.length > b.depth + 1) close(b.depth + 1);
      if (stack.length === b.depth + 1 && stack.at(-1) !== tag) close(b.depth);
      if (stack.length === b.depth + 1) html += "</li>\n<li>";
      while (stack.length < b.depth + 1) {
        stack.push(tag);
        html += "<" + tag + ">\n<li>";
      }
      html += inline(b.runs);
      continue;
    }
    close(0);
    if (b.type === "h") html += `<h${b.level}>${inline(b.runs)}</h${b.level}>\n`;
    else if (b.type === "quote") html += `<blockquote><p>${inline(b.runs)}</p></blockquote>\n`;
    else if (b.type === "code") html += `<pre><code>${xmlText(b.text)}</code></pre>\n`;
    else if (b.type === "hr") html += "<hr>\n";
    else if (b.type === "table")
      html +=
        "<table>\n" +
        b.rows.map((row, i) => "<tr>" + row.map((c) => (i ? "<td>" : "<th>") + inline(c) + (i ? "</td>" : "</th>")).join("") + "</tr>\n").join("") +
        "</table>\n";
    else html += `<p>${inline(b.runs)}</p>\n`;
  }
  close(0);
  return html;
}
function toMarkdown(blocks) {
  const inline = (runs) =>
    runs
      .map((r) => {
        if (r.code) return "`" + r.text + "`";
        const [, before, core, after] = r.text.match(/^(\s*)([\s\S]*?)(\s*)$/);
        if (!core) return r.text;
        let t = core.replace(/([\\`*_[\]])/g, "\\$1").replace(/\n/g, "  \n");
        if (r.i) t = "*" + t + "*";
        if (r.b) t = "**" + t + "**";
        if (r.href) t = "[" + t + "](" + r.href.replace(/\(/g, "%28").replace(/\)/g, "%29") + ")";
        return before + t + after;
      })
      .join("");
  let out = "",
    last;
  for (const b of numbered(blocks)) {
    if (last) out += last.type === "li" && b.type === "li" && !(b.depth === 0 && b.n === 1) ? "\n" : "\n\n";
    if (b.type === "h") out += "#".repeat(b.level) + " " + inline(b.runs);
    else if (b.type === "li") out += "   ".repeat(b.depth) + (b.ordered ? b.n + ". " : "- ") + inline(b.runs);
    else if (b.type === "quote") out += "> " + inline(b.runs).replace(/\n/g, "\n> ");
    else if (b.type === "code") out += "```\n" + b.text + "\n```";
    else if (b.type === "hr") out += "---";
    else if (b.type === "table") {
      const row = (r) => "| " + r.map((c) => inline(c).replace(/\|/g, "\\|").replace(/\s*\n/g, "<br>")).join(" | ") + " |";
      out += row(b.rows[0]) + "\n|" + b.rows[0].map(() => " --- |").join("") + b.rows.slice(1).map((r) => "\n" + row(r)).join("");
    } else out += inline(b.runs).replace(/^(\s*)([#>+-]|\d+\.)(?=\s)/gm, "$1\\$2");
    last = b;
  }
  return out + "\n";
}
function toText(blocks) {
  let out = "",
    last;
  for (const b of numbered(blocks)) {
    if (last) out += last.type === "li" && b.type === "li" && !(b.depth === 0 && b.n === 1) ? "\n" : "\n\n";
    if (b.type === "li") out += "  ".repeat(b.depth) + (b.ordered ? b.n + ". " : "- ") + plain(b.runs);
    else if (b.type === "code") out += b.text;
    else if (b.type === "hr") out += "----------";
    else if (b.type === "table") out += b.rows.map((r) => r.map((c) => plain(c).replace(/\s+/g, " ")).join("\t")).join("\n");
    else out += plain(b.runs);
    last = b;
  }
  return out + "\n";
}

const zipXML = async (files) => {
  const { zipSync, strToU8 } = await zipLibrary();
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([k, v]) => [k, strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + v)]),
    ),
  );
};
const office = "http://schemas.openxmlformats.org/";
const rels = (list) =>
  `<Relationships xmlns="${office}package/2006/relationships">` +
  list.map(([id, type, target, mode]) => `<Relationship Id="${id}" Type="${office}officeDocument/2006/relationships/${type}" Target="${xmlText(target)}"${mode ? ' TargetMode="External"' : ""}/>`).join("") +
  "</Relationships>";
const types = (list) =>
  `<Types xmlns="${office}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
  list.map(([part, type]) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join("") +
  "</Types>";

async function toWord(blocks) {
  const links = [["rStyles", "styles", "styles.xml"], ["rNumbers", "numbering", "numbering.xml"]];
  const text = (t) =>
    t
      .split(/([\t\n])/)
      .map((s) => (s === "\t" ? "<w:tab/>" : s === "\n" ? "<w:br/>" : s && `<w:t xml:space="preserve">${xmlText(s)}</w:t>`))
      .join("");
  const inline = (runs) =>
    runs
      .map((r) => {
        const props =
          (r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : "") +
          (r.b ? "<w:b/>" : "") +
          (r.i ? "<w:i/>" : "") +
          (r.href ? '<w:color w:val="0B57D0"/><w:u w:val="single"/>' : "");
        const run = `<w:r>${props && `<w:rPr>${props}</w:rPr>`}${text(r.text)}</w:r>`;
        if (!r.href) return run;
        const id = "rLink" + links.length;
        links.push([id, "hyperlink", r.href, true]);
        return `<w:hyperlink r:id="${id}">${run}</w:hyperlink>`;
      })
      .join("");
  const p = (props, content) => `<w:p>${props && `<w:pPr>${props}</w:pPr>`}${content}</w:p>`;
  // Every ordered list needs its own number so that it starts from one.
  let list = 1;
  const body = numbered(blocks)
    .map((b) => {
      if (b.type === "li" && b.ordered && b.depth === 0 && b.n === 1) list++;
      if (b.type === "h") return p(`<w:pStyle w:val="Heading${b.level}"/>`, inline(b.runs));
      if (b.type === "quote") return p('<w:pStyle w:val="Quote"/>', inline(b.runs));
      if (b.type === "code") return p('<w:pStyle w:val="Code"/>', `<w:r>${text(b.text)}</w:r>`);
      if (b.type === "hr") return p('<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="AAAAAA"/></w:pBdr>', "");
      if (b.type === "li")
        return p(`<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${b.depth}"/><w:numId w:val="${b.ordered ? Math.max(2, list) : 1}"/></w:numPr>`, inline(b.runs));
      if (b.type === "table") {
        const columns = Math.max(...b.rows.map((r) => r.length), 1),
          width = Math.floor(9360 / columns);
        const edge = ["top", "left", "bottom", "right", "insideH", "insideV"].map((e) => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>`).join("");
        return (
          `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>${edge}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(columns)}</w:tblGrid>` +
          b.rows
            .map((r, i) => `<w:tr>${Array.from({ length: columns }, (_, c) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${p("", inline((r[c] || []).map((x) => ({ ...x, b: x.b || !i }))))}</w:tc>`).join("")}</w:tr>`)
            .join("") +
          "</w:tbl>" +
          p("", "")
        );
      }
      return p("", inline(b.runs));
    })
    .join("");
  const ns = `xmlns:w="${office}wordprocessingml/2006/main" xmlns:r="${office}officeDocument/2006/relationships"`;
  const style = (id, name, props, run = "") =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${props}</w:pPr><w:rPr>${run}</w:rPr></w:style>`;
  const level = (kind, i) =>
    `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${kind === "bullet" ? "bullet" : ["decimal", "lowerLetter", "lowerRoman"][i % 3]}"/><w:lvlText w:val="${kind === "bullet" ? "•◦▪"[i % 3] : `%${i + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
  const levels = (kind) => Array.from({ length: 9 }, (_, i) => level(kind, i)).join("");
  return zipXML({
    "[Content_Types].xml": types([
      ["/word/document.xml", "wordprocessingml.document.main"],
      ["/word/styles.xml", "wordprocessingml.styles"],
      ["/word/numbering.xml", "wordprocessingml.numbering"],
    ]),
    "_rels/.rels": rels([["rId1", "officeDocument", "word/document.xml"]]),
    "word/_rels/document.xml.rels": rels(links),
    "word/document.xml": `<w:document ${ns}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    "word/styles.xml":
      `<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:style>` +
      [36, 28, 25, 23, 22, 22].map((size, i) => style("Heading" + (i + 1), "heading " + (i + 1), `<w:keepNext/><w:spacing w:before="${320 - i * 30}" w:after="100"/><w:outlineLvl w:val="${i}"/>`, `<w:b/><w:sz w:val="${size}"/>`)).join("") +
      style("Quote", "Quote", '<w:ind w:left="560"/>', '<w:i/><w:color w:val="555555"/>') +
      style("Code", "Code", '<w:shd w:val="clear" w:color="auto" w:fill="F3F3F3"/><w:spacing w:line="240" w:lineRule="auto"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/>') +
      style("ListParagraph", "List Paragraph", '<w:spacing w:after="60"/>') +
      "</w:styles>",
    "word/numbering.xml":
      `<w:numbering ${ns}><w:abstractNum w:abstractNumId="0">${levels("bullet")}</w:abstractNum><w:abstractNum w:abstractNumId="1">${levels("number")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>` +
      Array.from({ length: Math.max(1, list - 1) }, (_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("") +
      "</w:numbering>",
  });
}

// The fonts built into every PDF reader only cover Western European letters.
// Anything else is drawn by the browser and placed as a small sharp picture.
export async function scribe(doc) {
  const { StandardFonts: F } = PDFLib;
  const names = [F.Helvetica, F.HelveticaBold, F.HelveticaOblique, F.HelveticaBoldOblique, F.Courier, F.CourierBold];
  const fonts = [];
  for (const name of names) fonts.push(await doc.embedFont(name));
  const known = new Set(fonts[0].getCharacterSet());
  const cache = new Map();
  return async function word(text, { b, i, code } = {}, size) {
    const font = code ? fonts[b ? 5 : 4] : fonts[(b ? 1 : 0) + (i ? 2 : 0)];
    if ([...text].every((c) => known.has(c.codePointAt(0))))
      return { width: font.widthOfTextAtSize(text, size), draw: (page, options) => page.drawText(text, { ...options, size, font }) };
    const color = "rgb(24,24,26)",
      key = [text, b, i, size].join("|");
    if (!cache.has(key)) {
      const c = document.createElement("canvas"),
        g = c.getContext("2d"),
        face = `${i ? "italic " : ""}${b ? "bold " : ""}${size * 4}px Helvetica, Arial, sans-serif`;
      g.font = face;
      const width = Math.max(1, g.measureText(text).width);
      c.width = Math.ceil(width);
      c.height = Math.ceil(size * 6);
      g.font = face;
      g.fillStyle = color;
      g.textBaseline = "alphabetic";
      g.fillText(text, 0, size * 4.4);
      const blob = await new Promise((r) => c.toBlob(r));
      cache.set(key, { image: await doc.embedPng(await blob.arrayBuffer()), width: width / 4 });
    }
    const { image, width } = cache.get(key);
    return {
      width,
      draw: (page, { x, y, rotate, opacity }) => {
        const a = ((rotate?.angle || 0) * Math.PI) / 180,
          drop = size * 0.4;
        page.drawImage(image, { x: x + Math.sin(a) * drop, y: y - Math.cos(a) * drop, width, height: size * 1.5, rotate, opacity });
      },
    };
  };
}
async function toPDF(blocks) {
  const { PDFDocument, rgb, PDFString, PDFName } = PDFLib;
  const doc = await PDFDocument.create(),
    word = await scribe(doc);
  const W = 612,
    H = 792,
    M = 68,
    ink = rgb(0.09, 0.09, 0.1);
  let page, y;
  const turn = () => {
    page = doc.addPage([W, H]);
    y = H - M;
  };
  turn();
  // Breaks runs into lines that fit, keeping each word's own style.
  async function wrap(runs, size, width) {
    const lines = [[]];
    let used = 0;
    for (const run of runs)
      for (const token of run.text.replace(/\t/g, "    ").split(/(\n|[ \u00a0]+)/)) {
        if (!token) continue;
        if (token === "\n") {
          lines.push([]);
          used = 0;
          continue;
        }
        const space = !token.trim();
        if (space && !used && !run.code) continue;
        let pieces = [await word(token, run, size)];
        if (used && used + pieces[0].width > width) {
          lines.push([]);
          used = 0;
          if (space) continue;
        }
        if (pieces[0].width > width) {
          pieces = [];
          let part = "";
          for (const c of token) {
            if (part && (await word(part + c, run, size)).width > width) {
              pieces.push(await word(part, run, size));
              part = "";
            }
            part += c;
          }
          pieces.push(await word(part, run, size));
        }
        pieces.forEach((piece, i) => {
          if (i) {
            lines.push([]);
            used = 0;
          }
          lines.at(-1).push({ ...piece, x: used, run });
          used += piece.width;
        });
      }
    return lines;
  }
  function put(line, x, base, size) {
    for (const w of line) {
      const link = w.run.href;
      w.draw(page, { x: x + w.x, y: base, color: link ? rgb(0.04, 0.34, 0.82) : ink });
      if (link)
        page.node.addAnnot(
          doc.context.register(
            doc.context.obj({
              Type: PDFName.of("Annot"),
              Subtype: PDFName.of("Link"),
              Rect: [x + w.x, base - 2, x + w.x + w.width, base + size],
              Border: [0, 0, 0],
              A: { Type: PDFName.of("Action"), S: PDFName.of("URI"), URI: PDFString.of(link.replace(/[()\\]/g, "\\$&")) },
            }),
          ),
        );
    }
  }
  async function flow(runs, { size = 11, lead = 1.45, indent = 0, after = 8, mark, keep = 0 } = {}) {
    const lines = await wrap(runs, size, W - M * 2 - indent);
    for (const [i, line] of lines.entries()) {
      const step = size * lead;
      if (y - step - (i ? 0 : keep) < M) turn();
      y -= step;
      if (!i && mark) (await word(mark, {}, size)).draw(page, { x: M + indent - 16, y, color: ink });
      put(line, M + indent, y, size);
    }
    y -= after;
  }
  for (const b of numbered(blocks)) {
    if (b.type === "h") {
      const size = [24, 18, 14.5, 12.5, 11.5, 11][b.level - 1];
      if (y < H - M) y -= size * 0.55;
      await flow(b.runs.map((r) => ({ ...r, b: true })), { size, lead: 1.25, after: 7, keep: 34 });
    } else if (b.type === "li") await flow(b.runs, { indent: 18 + b.depth * 18, after: 3, mark: b.ordered ? b.n + "." : "•" });
    else if (b.type === "quote") await flow(b.runs.map((r) => ({ ...r, i: true })), { indent: 22 });
    else if (b.type === "code") await flow([{ text: b.text, code: true }], { size: 9, lead: 1.4, indent: 10 });
    else if (b.type === "hr") {
      y -= 8;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: rgb(0.7, 0.7, 0.72) });
      y -= 10;
    } else if (b.type === "table") {
      const columns = Math.max(...b.rows.map((r) => r.length), 1),
        width = (W - M * 2) / columns,
        size = columns > 6 ? 7.5 : 9.5,
        step = size * 1.4;
      for (const [n, row] of b.rows.entries()) {
        const cells = [];
        for (const cell of row) cells.push(await wrap(cell.map((r) => ({ ...r, b: r.b || !n })), size, width - 10));
        const height = Math.max(1, ...cells.map((c) => c.length));
        // A row taller than what is left continues on the next page.
        for (let l = 0; l < height; l++) {
          if (y - step - 5 < M) turn();
          y -= step + (l ? 0 : 3);
          cells.forEach((c, i) => c[l] && put(c[l], M + 5 + i * width, y, size));
        }
        y -= 6;
        page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: n ? 0.4 : 0.9, color: rgb(0.72, 0.72, 0.74) });
      }
      y -= 12;
    } else await flow(b.runs);
  }
  return doc.save();
}
export async function writeDocument(blocks, format, title) {
  if (format === "docx") return toWord(blocks);
  if (format === "pdf") return toPDF(blocks);
  if (format === "md") return toMarkdown(blocks);
  if (format === "txt") return toText(blocks);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${xmlText(title)}</title>
<style>
body { max-width: 42rem; margin: 3rem auto; padding: 0 1.25rem; font: 1.05rem/1.6 system-ui, sans-serif; color: #1b1b1d; }
h1, h2, h3 { line-height: 1.2; margin: 1.6em 0 .5em; }
pre { overflow: auto; padding: 1rem; background: #f3f3f4; }
blockquote { margin-left: 0; padding-left: 1.2rem; border-left: 2px solid #bbb; color: #555; }
table { border-collapse: collapse; } th, td { padding: .4rem .7rem; border: 1px solid #ccc; text-align: left; vertical-align: top; }
</style>
</head>
<body>
${toHTML(blocks)}</body>
</html>
`;
}

/* --------------------------------------------------------------- tables
   A workbook is a list of { name, rows }, and rows hold strings, numbers
   and booleans. */
// Only text that survives the round trip becomes a number, so postcodes,
// phone numbers and long ids keep every digit.
const value = (s) => (s !== "" && String(Number(s)) === s && Number.isFinite(Number(s)) ? Number(s) : s === "true" ? true : s === "false" ? false : s);

export function parseDelimited(text, delimiter) {
  text = text.replace(/^\ufeff/, "");
  if (!delimiter) {
    const top = text.slice(0, 20000).replace(/"(?:[^"]|"")*"/g, "").split(/\r?\n/).filter(Boolean).slice(0, 12);
    const score = (d) => {
      const n = top.map((l) => l.split(d).length - 1);
      return n[0] ? n.filter((v) => v === n[0]).length * 100 + n[0] : 0;
    };
    delimiter = [",", "\t", ";", "|"].reduce((a, b) => (score(b) > score(a) ? b : a));
  }
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  while (rows.length && rows.at(-1).every((c) => c === "")) rows.pop();
  // One leading zero marks the whole column as codes rather than amounts.
  const codes = new Set(rows.flatMap((r) => r.flatMap((c, i) => (/^0\d/.test(c) ? [i] : []))));
  return rows.map((r) => r.map((c, i) => (codes.has(i) ? c : value(c))));
}
function fromJSON(text) {
  // Ids longer than a number can hold are kept as written.
  let data = JSON.parse(text, (k, v, at) => (typeof v === "number" && !Number.isSafeInteger(v) && /^-?\d+$/.test(at?.source) ? at.source : v));
  if (data && !Array.isArray(data) && typeof data === "object") {
    const lists = Object.values(data).filter((v) => Array.isArray(v) && v.some((x) => x && typeof x === "object"));
    data = lists.length === 1 ? lists[0] : [data];
  }
  if (!Array.isArray(data)) throw Error("This JSON has no list to turn into rows.");
  const flat = (v) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : v);
  if (data.every(Array.isArray)) return data.map((r) => r.map(flat));
  if (!data.some((v) => v && typeof v === "object")) return [["value"], ...data.map((v) => [flat(v)])];
  const keys = [...new Set(data.flatMap((v) => (v && typeof v === "object" ? Object.keys(v) : [])))];
  return [keys, ...data.map((v) => keys.map((k) => flat(v?.[k])))];
}
const columnIndex = (ref) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
async function fromExcel(file) {
  const part = await xmlParts(file, /^xl\/(workbook|styles|sharedStrings|_rels\/workbook|worksheets\/[^/]+)\.xml/);
  const book = part("xl/workbook.xml");
  if (!book) throw Error(file.name + " is not an Excel workbook.");
  const words = all(part("xl/sharedStrings.xml"), "si").map((si) =>
    all(si, "t")
      .filter((t) => t.parentNode.localName !== "rPh")
      .map((t) => t.textContent)
      .join(""),
  );
  const targets = Object.fromEntries(all(part("xl/_rels/workbook.xml.rels"), "Relationship").map((r) => [attr(r, "Id"), attr(r, "Target")]));
  const styles = part("xl/styles.xml");
  const custom = Object.fromEntries(all(styles, "numFmt").map((f) => [attr(f, "numFmtId"), attr(f, "formatCode")]));
  const dated = kids(all(styles, "cellXfs")[0], "xf").map((xf) => {
    const id = +attr(xf, "numFmtId");
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[ymdhs]/i.test((custom[id] || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
  });
  const epoch = /^(1|true)$/.test(attr(all(book, "workbookPr")[0], "date1904") || "") ? 24107 : 25569;
  const date = (n) => {
    const iso = new Date(Math.round((n - epoch) * 86400) * 1000).toISOString();
    if (n < 1) return iso.slice(11, 19);
    return n % 1 ? iso.slice(0, 19).replace("T", " ") : iso.slice(0, 10);
  };
  return all(book, "sheet")
    .map((sheet) => {
      const target = targets[Object.values(sheet.attributes).find((a) => a.localName === "id" && a.prefix)?.value] || "";
      const xml = part(target.startsWith("/") ? target : "xl/" + target);
      if (!xml) return null;
      const rows = [];
      for (const [n, row] of all(xml, "row").entries()) {
        const cells = [];
        for (const c of kids(row, "c")) {
          const kind = attr(c, "t"),
            raw = kids(c, "v")[0]?.textContent ?? "";
          const at = attr(c, "r") ? columnIndex(attr(c, "r")) : cells.length;
          cells[at] =
            kind === "s"
              ? words[+raw]
              : kind === "inlineStr"
                ? all(c, "t").map((t) => t.textContent).join("")
                : kind === "b"
                  ? raw === "1"
                  : kind || raw === ""
                    ? raw
                    : dated[+attr(c, "s")]
                      ? date(+raw)
                      : Number((+raw).toPrecision(15));
        }
        rows[(+attr(row, "r") || n + 1) - 1] = Array.from(cells, (v) => v ?? "");
      }
      return { name: attr(sheet, "name"), rows: Array.from(rows, (r) => r || []) };
    })
    .filter(Boolean);
}
export async function readTables(file) {
  const type = extension(file.name),
    name = file.name.replace(/\.[^.]+$/, "");
  let sheets;
  if (type === "xlsx" || type === "xlsm") sheets = await fromExcel(file);
  else if (type === "json") {
    try {
      sheets = [{ name, rows: fromJSON(await readText(file)) }];
    } catch (e) {
      throw e instanceof SyntaxError ? Error(file.name + " is not valid JSON. " + e.message) : e;
    }
  } else if (type === "csv" || type === "tsv") sheets = [{ name, rows: parseDelimited(await readText(file), type === "tsv" ? "\t" : "") }];
  else throw Error("Choose an Excel (.xlsx), CSV, TSV or JSON file.");
  sheets = sheets.filter((s) => s.rows.length);
  if (!sheets.length) throw Error(file.name + " has no rows.");
  return sheets;
}
async function toExcel(sheets) {
  const letters = (n) => (n < 0 ? "" : letters(Math.floor(n / 26) - 1) + String.fromCharCode(65 + (n % 26)));
  const taken = new Set();
  const names = sheets.map(({ name }, i) => {
    const base = name.replace(/[[\]:*?/\\]/g, " ").replace(/^'|'$/g, "").trim() || "Sheet" + (i + 1);
    let label = base.slice(0, 31);
    for (let n = 2; taken.has(label.toLowerCase()); n++) label = base.slice(0, 27) + " " + n;
    taken.add(label.toLowerCase());
    return label;
  });
  const main = `xmlns="${office}spreadsheetml/2006/main"`;
  const files = {
    "[Content_Types].xml": types([
      ["/xl/workbook.xml", "spreadsheetml.sheet.main"],
      ["/xl/styles.xml", "spreadsheetml.styles"],
      ...sheets.map((_, i) => [`/xl/worksheets/sheet${i + 1}.xml`, "spreadsheetml.worksheet"]),
    ]),
    "_rels/.rels": rels([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/_rels/workbook.xml.rels": rels([...sheets.map((_, i) => ["rId" + (i + 1), "worksheet", `worksheets/sheet${i + 1}.xml`]), ["rStyles", "styles", "styles.xml"]]),
    "xl/workbook.xml": `<workbook ${main} xmlns:r="${office}officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xmlText(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/styles.xml": `<styleSheet ${main}><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`,
  };
  sheets.forEach(({ rows }, i) => {
    const widths = [];
    for (const row of rows.slice(0, 200)) row.forEach((v, c) => (widths[c] = Math.min(60, Math.max(widths[c] || 8, String(v).length + 2))));
    files[`xl/worksheets/sheet${i + 1}.xml`] =
      `<worksheet ${main}>${widths.length ? `<cols>${Array.from(widths, (w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w || 8}" customWidth="1"/>`).join("")}</cols>` : ""}<sheetData>` +
      rows
        .map(
          (row, r) =>
            `<row r="${r + 1}">` +
            row
              .map((v, c) => {
                const at = letters(c) + (r + 1);
                if (v === "") return "";
                if (typeof v === "number") return `<c r="${at}"><v>${v}</v></c>`;
                if (typeof v === "boolean") return `<c r="${at}" t="b"><v>${+v}</v></c>`;
                return `<c r="${at}" t="inlineStr"><is><t xml:space="preserve">${xmlText(v)}</t></is></c>`;
              })
              .join("") +
            "</row>",
        )
        .join("") +
      "</sheetData></worksheet>";
  });
  return zipXML(files);
}
const tableBlock = (rows) => {
  const wide = Math.max(...rows.map((r) => r.length));
  return { type: "table", rows: rows.map((r) => Array.from({ length: wide }, (_, i) => [{ text: String(r[i] ?? "") }])) };
};
// Returns one or more { suffix, data }: text formats hold a single sheet each.
export async function writeTables(sheets, format, title) {
  if (format === "xlsx") return [{ suffix: "", data: await toExcel(sheets) }];
  if (format === "html" || format === "pdf") {
    const blocks = sheets.flatMap((s) => [...(sheets.length > 1 ? [{ type: "h", level: 2, runs: [{ text: s.name }] }] : []), tableBlock(s.rows)]);
    return [{ suffix: "", data: await writeDocument(blocks, format, title) }];
  }
  return sheets.map(({ name, rows }) => {
    let data;
    if (format === "json") {
      const used = new Set();
      const keys = Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => {
        const base = String(rows[0][i] ?? "").trim() || "column" + (i + 1);
        let key = base;
        for (let n = 2; used.has(key); n++) key = base + "_" + n;
        used.add(key);
        return key;
      });
      data = JSON.stringify(rows.slice(1).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ""]))), null, 2) + "\n";
    } else if (format === "md") data = toMarkdown([tableBlock(rows)]);
    else {
      const d = format === "tsv" ? "\t" : ",";
      const quote = (v) => (/["\r\n]/.test(v) || String(v).includes(d) ? '"' + String(v).replace(/"/g, '""') + '"' : v);
      // The mark at the front is what makes Excel read accents correctly.
      data = (format === "csv" ? "\ufeff" : "") + rows.map((r) => r.map(quote).join(d)).join("\r\n") + "\r\n";
    }
    return { suffix: sheets.length > 1 ? "-" + name.replace(/[^\p{L}\p{N} ._-]/gu, "_") : "", data };
  });
}
export const tablePreview = (rows) => toHTML([tableBlock(rows)]);

/* ------------------------------------------------------------ subtitles */
export async function readSubtitles(file) {
  const text = (await readText(file)).replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const time = (s) => s.replace(",", ".").split(":").reduce((n, p) => n * 60 + +p, 0);
  const cues = [];
  for (const block of text.split(/\n[ \t]*\n+/)) {
    const lines = block.split("\n"),
      at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue;
    const m = lines[at].match(/((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)/);
    if (m) cues.push({ from: time(m[1]), to: time(m[2]), text: lines.slice(at + 1).join("\n").trim() });
  }
  if (!cues.length) throw Error("No timed captions found in " + file.name + ".");
  return cues;
}
export function writeSubtitles(cues, format, shift = 0) {
  if (format === "txt") return cues.map((c) => c.text.replace(/<[^>]+>/g, "").replace(/\n/g, " ")).join("\n") + "\n";
  const time = (s) => {
    const ms = Math.max(0, Math.round((s + shift) * 1000));
    const two = (n) => String(Math.floor(n)).padStart(2, "0");
    return two(ms / 3600000) + ":" + two((ms / 60000) % 60) + ":" + two((ms / 1000) % 60) + (format === "srt" ? "," : ".") + String(ms % 1000).padStart(3, "0");
  };
  const body = cues.map((c, i) => (format === "srt" ? i + 1 + "\n" : "") + time(c.from) + " --> " + time(c.to) + "\n" + (format === "srt" ? c.text.replace(/<(?!\/?[biu]>)[^>]+>/g, "") : c.text)).join("\n\n");
  return (format === "vtt" ? "WEBVTT\n\n" : "") + body + "\n";
}

/* ---------------------------------------------------------------- sound */
export async function toWave(file, { mono, rate = 44100 }) {
  let sound;
  try {
    sound = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw Error("This browser cannot read the sound in " + file.name + ".");
  }
  const from = Array.from({ length: Math.min(2, sound.numberOfChannels) }, (_, i) => sound.getChannelData(i));
  const n = mono ? 1 : from.length,
    size = sound.length * n * 2,
    data = new ArrayBuffer(44 + size),
    v = new DataView(data);
  const word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  v.setUint32(4, 36 + size, true);
  word(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, n, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * n * 2, true);
  v.setUint16(32, n * 2, true);
  v.setUint16(34, 16, true);
  word(36, "data");
  v.setUint32(40, size, true);
  const out = new Int16Array(data, 44);
  for (let i = 0; i < sound.length; i++)
    for (let c = 0; c < n; c++) {
      const s = mono && from[1] ? (from[0][i] + from[1][i]) / 2 : from[c][i];
      out[i * n + c] = Math.max(-1, Math.min(1, s)) * 32767;
    }
  return new Uint8Array(data);
}
