// Text in, text out. Each tool is (text, options, context) => string,
// or { text, note } when there is something to say about it.
import { script, bytes } from "./kit.js?v=cb589a988e";
import { digest, hex } from "./files.js?v=17f053cc09";
import { parseDelimited } from "../formats.js?v=70c1da6cc5";

const own = (path) => new URL(path, import.meta.url).href;
const yamlLib = () => script(own("../vendor/small/yaml.js"), "jsyaml");
const lines = (t) => t.replace(/\r\n?/g, "\n").split("\n");
const utf = (t) => new TextEncoder().encode(t);
const from8 = (d) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(d);
  } catch {
    throw Error("That decodes to raw data, not text.");
  }
};
const amount = (n, word) => n.toLocaleString() + " " + word + (n === 1 ? "" : "s");

/* ---------- data formats ---------- */
function parseJson(t) {
  try {
    return JSON.parse(t);
  } catch (e) {
    const at = +e.message.match(/position (\d+)/)?.[1];
    if (Number.isFinite(at)) {
      const before = t.slice(0, at).split("\n");
      throw Error("Line " + before.length + ", column " + (before.at(-1).length + 1) + ": " + e.message.replace(/ (in JSON )?at position.*/s, ""));
    }
    throw Error("Not valid JSON. " + e.message);
  }
}
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const indent = (o) => ({ 2: 2, 4: 4, tab: "\t", 0: 0 })[o.indent ?? 2];
export const json = (t, o) => JSON.stringify(o.sort ? sorted(parseJson(t)) : parseJson(t), null, indent(o));
export const jsonYaml = async (t) => (await yamlLib()).dump(parseJson(t), { lineWidth: 100, noRefs: true });
export async function yamlJson(t, o) {
  const lib = await yamlLib();
  try {
    const all = lib.loadAll(t);
    return JSON.stringify(all.length === 1 ? all[0] : all, null, indent(o));
  } catch (e) {
    throw Error(e.reason ? "Line " + ((e.mark?.line ?? 0) + 1) + ": " + e.reason : e.message);
  }
}
const value = (s) => (s !== "" && String(Number(s)) === s ? Number(s) : s === "true" ? true : s === "false" ? false : s);
const table = (t, o = {}) => {
  const rows = parseDelimited(t.replace(/^\ufeff/, ""), { comma: ",", semi: ";", tab: "\t", pipe: "|" }[o.by] || "").filter((r) => r.some((c) => c !== ""));
  if (!rows.length) throw Error("There are no rows in that.");
  return rows;
};
export const csvJson = (t, o) => {
  const [head, ...rows] = table(t, o);
  const out = o.shape === "rows" ? [head, ...rows].map((r) => r.map(value)) : rows.map((r) => Object.fromEntries(head.map((k, i) => [String(k || "column" + (i + 1)), value(String(r[i] ?? ""))])));
  return { text: JSON.stringify(out, null, indent(o)), note: amount(rows.length, "row") };
};
const cell = (v, d) => {
  const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /["\r\n]/.test(s) || s.includes(d) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const flat = (v, path = "", out = {}) => {
  if (v && typeof v === "object" && !Array.isArray(v)) for (const k in v) flat(v[k], path ? path + "." + k : k, out);
  else out[path || "value"] = v;
  return out;
};
export const jsonCsv = (t, o) => {
  let v = parseJson(t);
  if (!Array.isArray(v)) v = Object.values(v).find(Array.isArray) || [v];
  const rows = v.map((r) => flat(r)),
    keys = [...new Set(rows.flatMap(Object.keys))],
    d = { comma: ",", semi: ";", tab: "\t" }[o.by] || ",";
  return { text: [keys, ...rows.map((r) => keys.map((k) => r[k]))].map((r) => r.map((c) => cell(c, d)).join(d)).join("\n"), note: amount(rows.length, "row") };
};
export const csvTable = (t, o) => {
  const rows = table(t, o).map((r) => r.map(String));
  const n = Math.max(...rows.map((r) => r.length)),
    wide = Array.from({ length: n }, (_, i) => Math.max(3, ...rows.map((r) => [...(r[i] || "")].length)));
  const fit = (s = "", i) => s + " ".repeat(wide[i] - [...s].length);
  if (o.as === "html") {
    const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
    const row = (r, tag) => "    <tr>" + wide.map((_, i) => `<${tag}>${esc(r[i] || "")}</${tag}>`).join("") + "</tr>";
    return `<table>\n  <thead>\n${row(rows[0], "th")}\n  </thead>\n  <tbody>\n${rows.slice(1).map((r) => row(r, "td")).join("\n")}\n  </tbody>\n</table>`;
  }
  if (o.as === "sql") {
    const id = (s) => '"' + s.replace(/"/g, '""') + '"';
    return rows.slice(1).map((r) => `INSERT INTO ${id(o.name || "items")} (${rows[0].map(id).join(", ")}) VALUES (${rows[0].map((_, i) => { const v = r[i] ?? ""; return v === "" ? "NULL" : String(Number(v)) === v ? v : "'" + v.replace(/'/g, "''") + "'"; }).join(", ")});`).join("\n");
  }
  if (o.as === "plain") {
    const bar = "+" + wide.map((w) => "-".repeat(w + 2)).join("+") + "+";
    const row = (r) => "| " + wide.map((_, i) => fit(r[i], i)).join(" | ") + " |";
    return [bar, row(rows[0]), bar, ...rows.slice(1).map(row), bar].join("\n");
  }
  const row = (r) => "| " + wide.map((_, i) => fit((r[i] || "").replace(/\|/g, "\\|").replace(/\n/g, "<br>"), i)).join(" | ") + " |";
  return [row(rows[0]), "| " + wide.map((w) => "-".repeat(w)).join(" | ") + " |", ...rows.slice(1).map(row)].join("\n");
};
export const columns = (t, o) => {
  const rows = table(t, o),
    d = { comma: ",", semi: ";", tab: "\t", pipe: "|" }[o.by] || (t.split("\n")[0].includes("\t") ? "\t" : ",");
  let out = rows;
  if (o.do === "turn") out = rows[0].map((_, i) => rows.map((r) => r[i] ?? ""));
  else {
    const at = String(o.which || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => (/^\d+$/.test(s) ? s - 1 : rows[0].findIndex((h) => String(h).toLowerCase() === s.toLowerCase())));
    if (!at.length || at.some((i) => i < 0 || i >= rows[0].length)) throw Error("Name columns by number or heading. This has: " + rows[0].join(", "));
    if (o.do === "sort") {
      const [i] = at;
      out = [rows[0], ...rows.slice(1).sort((a, b) => String(a[i] ?? "").localeCompare(String(b[i] ?? ""), undefined, { numeric: true }) * (o.down ? -1 : 1))];
    } else out = rows.map((r) => (o.do === "drop" ? r.filter((_, i) => !at.includes(i)) : at.map((i) => r[i] ?? "")));
  }
  return out.map((r) => r.map((c) => cell(c, d)).join(d)).join("\n");
};
const parseXml = (t) => {
  const doc = new DOMParser().parseFromString(t, "text/xml"),
    bad = doc.querySelector("parsererror");
  if (bad) throw Error("Not valid XML. " + bad.textContent.replace(/\s+/g, " ").match(/error on line.*?(?=Below|$)/)?.[0]?.trim());
  return doc;
};
const escXml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export function xml(t, o) {
  const doc = parseXml(t),
    gap = o.indent === "tab" ? "\t" : " ".repeat(+(o.indent ?? 2)),
    head = t.match(/^\s*<\?xml[^>]*\?>/)?.[0].trim();
  if (!+o.indent && o.indent !== "tab") return (head || "") + new XMLSerializer().serializeToString(doc.documentElement).replace(/>\s+</g, "><");
  const walk = (n, d) => {
    const p = gap.repeat(d);
    if (n.nodeType === 3) return n.data.trim() ? p + escXml(n.data.trim()) : "";
    if (n.nodeType === 4) return p + "<![CDATA[" + n.data + "]]>";
    if (n.nodeType === 8) return p + "<!--" + n.data + "-->";
    if (n.nodeType !== 1) return "";
    const open = p + "<" + n.nodeName + [...n.attributes].map((a) => ` ${a.name}="${escXml(a.value)}"`).join("");
    if (!n.childNodes.length) return open + "/>";
    if ([...n.childNodes].every((c) => c.nodeType === 3)) return open + ">" + escXml(n.textContent.trim()) + "</" + n.nodeName + ">";
    return open + ">\n" + [...n.childNodes].map((c) => walk(c, d + 1)).filter(Boolean).join("\n") + "\n" + p + "</" + n.nodeName + ">";
  };
  return [head, ...[...doc.childNodes].map((n) => walk(n, 0))].filter(Boolean).join("\n");
}
export function xmlJson(t, o) {
  const walk = (n) => {
    const out = {};
    for (const a of n.attributes) out["@" + a.name] = a.value;
    const text = [...n.childNodes].filter((c) => c.nodeType === 3 || c.nodeType === 4).map((c) => c.data).join("").trim();
    for (const c of n.children) {
      const v = walk(c);
      if (Object.hasOwn(out, c.nodeName)) (Array.isArray(out[c.nodeName]) ? out[c.nodeName] : (out[c.nodeName] = [out[c.nodeName]])).push(v);
      else out[c.nodeName] = v;
    }
    if (!Object.keys(out).length) return value(text);
    if (text) out["#text"] = text;
    return out;
  };
  const root = parseXml(t).documentElement;
  return JSON.stringify({ [root.nodeName]: walk(root) }, null, indent(o));
}
export function jsonXml(t, o) {
  const tag = (k) => String(k).replace(/[^\p{L}\p{N}_.-]/gu, "_").replace(/^(?=[^\p{L}_])/u, "_");
  const walk = (k, v, d) => {
    const p = "  ".repeat(d);
    if (Array.isArray(v)) return v.map((x) => walk(k, x, d)).join("\n");
    if (v === null || v === "") return p + `<${tag(k)}/>`;
    if (typeof v !== "object") return p + `<${tag(k)}>${escXml(v)}</${tag(k)}>`;
    const at = Object.entries(v).filter(([n]) => n[0] === "@").map(([n, x]) => ` ${tag(n.slice(1))}="${escXml(x)}"`).join(""),
      rest = Object.entries(v).filter(([n]) => n[0] !== "@");
    if (rest.length === 1 && rest[0][0] === "#text") return p + `<${tag(k)}${at}>${escXml(rest[0][1])}</${tag(k)}>`;
    return p + `<${tag(k)}${at}>\n` + rest.map(([n, x]) => walk(n, x, d + 1)).join("\n") + `\n${p}</${tag(k)}>`;
  };
  const v = parseJson(t),
    keys = v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v) : [];
  const one = keys.length === 1 && !Array.isArray(v[keys[0]]);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + (one ? walk(keys[0], v[keys[0]], 0) : Array.isArray(v) ? walk(o.root || "root", { item: v }, 0) : walk(o.root || "root", v, 0));
}
export function types(t, o) {
  const made = [],
    seen = new Map(),
    name = (s) => String(s).replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, a, b) => b.toUpperCase()).replace(/^\d/, "_$&") || "Item";
  const type = (v, key) => {
    if (v === null) return "null";
    if (Array.isArray(v)) {
      if (!v.length) return "unknown[]";
      const objects = v.filter((x) => x && typeof x === "object" && !Array.isArray(x)),
        rest = [...new Set(v.filter((x) => !objects.includes(x)).map((x) => type(x, key)))];
      if (objects.length) rest.unshift(shape(objects, key.replace(/ies$/, "y").replace(/([^s])s$/, "$1")));
      return rest.length > 1 ? "(" + rest.join(" | ") + ")[]" : rest[0] + "[]";
    }
    return typeof v === "object" ? shape([v], key) : typeof v;
  };
  const shape = (list, key) => {
    const keys = [...new Set(list.flatMap(Object.keys))];
    const body = keys.map((k) => {
      const has = list.filter((x) => k in x),
        all = [...new Set(has.map((x) => type(x[k], k)))];
      return `  ${/^[a-z_$][\w$]*$/i.test(k) ? k : JSON.stringify(k)}${has.length < list.length ? "?" : ""}: ${all.join(" | ")};`;
    }).join("\n");
    if (seen.has(body)) return seen.get(body);
    let n = name(key);
    for (let i = 2; made.some((m) => m.startsWith("export interface " + n + " ")); i++) n = name(key) + i;
    seen.set(body, n);
    made.push(`export interface ${n} {\n${body}\n}`);
    return n;
  };
  const v = parseJson(t),
    root = type(v, o.name || "Root");
  if (!v || typeof v !== "object" || Array.isArray(v)) made.push(`export type ${name(o.name || "Root")}${Array.isArray(v) ? "List" : ""} = ${root};`);
  return made.reverse().join("\n\n");
}
export function css(t, o) {
  // Strings and urls are set aside so nothing inside them is touched.
  const held = [];
  let s = t.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)/g, (m) => (m.startsWith("/*") ? "" : "\u0001" + (held.push(m) - 1) + "\u0002"));
  s = s.replace(/\s+/g, " ").replace(/\s*([{};,])\s*/g, "$1").replace(/;}/g, "}").trim();
  if (o.do === "small") s = s.replace(/([{;][\w-]+)\s*:\s*/g, "$1:").replace(/(:|\s)0\.(\d)/g, "$1.$2");
  else {
    let d = 0,
      out = "";
    for (const c of s.replace(/([{;][\w-]+)\s*:\s*/g, "$1: ")) {
      if (c === "{") out += " {\n" + "  ".repeat(++d);
      else if (c === "}") out = out.trimEnd() + (out.trimEnd().endsWith("{") ? "" : ";") + "\n" + "  ".repeat((d = Math.max(0, d - 1))) + "}\n" + (d ? "" : "\n") + "  ".repeat(d);
      else if (c === ";") out += ";\n" + "  ".repeat(d);
      else out += c;
    }
    s = out.replace(/,(?=\S)/g, ", ").replace(/};/g, "}").replace(/\n +\n/g, "\n").trim();
  }
  return s.replace(/\u0001(\d+)\u0002/g, (_, i) => held[i]);
}
const words = "SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|UNION ALL|UNION|INSERT INTO|VALUES|UPDATE|SET|DELETE FROM|LEFT JOIN|RIGHT JOIN|INNER JOIN|FULL JOIN|CROSS JOIN|JOIN|RETURNING|WITH";
export function sql(t, o) {
  const held = [];
  let s = t.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|`[^`]*`|--[^\n]*|\/\*[\s\S]*?\*\//g, (m) => "\u0001" + (held.push(m.startsWith("--") ? "/*" + m.slice(2) + " */" : m) - 1) + "\u0002").replace(/\s+/g, " ").trim();
  if (o.caps !== false) s = s.replace(/\b(select|from|where|group by|order by|having|limit|offset|union|all|insert into|values|update|set|delete|left|right|inner|full|cross|outer|join|on|and|or|not|in|is|null|as|distinct|case|when|then|else|end|between|like|exists|desc|asc|returning|with|create|table|primary key|default|count|sum|avg|min|max)\b/gi, (m) => m.toUpperCase());
  let d = 0,
    out = "";
  const parts = s.split(new RegExp("(\\(|\\)|,|;|\\b(?:" + words + "|AND|OR)\\b)", "i"));
  const nest = [];
  for (const p of parts) {
    const u = p.toUpperCase().trim();
    if (!u) out += p && !/\s$/.test(out) ? " " : "";
    else if (u === "(") nest.push(d), (out += "("), (d += 1);
    else if (u === ")") (d = nest.pop() ?? 0), (out = out.trimEnd() + ")");
    else if (u === ",") out = out.trimEnd() + (nest.length ? ", " : ",\n  ");
    else if (u === ";") out = out.trimEnd() + ";\n\n";
    else if (new RegExp("^(" + words + ")$").test(u) && !nest.length) out = (out.trimEnd() + (/(^|\n)$/.test(out) ? "" : "\n") + p.trim() + (/JOIN|LIMIT|OFFSET|UPDATE|INTO|DELETE|UNION/.test(u) ? " " : "\n  ")).trimStart();
    else if (/^(AND|OR)$/.test(u) && !nest.length && !/BETWEEN\s+\S+\s*$/i.test(out)) out = out.trimEnd() + "\n  " + p.trim() + " ";
    else out += p.replace(/^ /, /\s$|\($/.test(out) ? "" : " ");
  }
  return out.replace(/ +\n/g, "\n").trim().replace(/\u0001(\d+)\u0002/g, (_, i) => held[i]);
}
/* ---------- encoders ---------- */
const b64 = (d) => {
  let s = "";
  for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192));
  return btoa(s);
};
const unb64 = (t) => {
  try {
    return Uint8Array.from(atob(t.replace(/^data:[^,]*,/, "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  } catch {
    throw Error("That is not Base64.");
  }
};
const groups = (t, n, base, what) => {
  const s = t.replace(/0x|\\x|0b|[\s,:]+/g, " ").trim();
  const list = s.includes(" ") ? s.split(/\s+/) : s.match(new RegExp(".{1," + n + "}", "g")) || [];
  if (!list.every((p) => p.length <= n && new RegExp(base === 16 ? "^[\\da-f]+$" : "^[01]+$", "i").test(p))) throw Error("That is not " + what + ".");
  return Uint8Array.from(list, (p) => parseInt(p, base));
};
const morse = Object.fromEntries("A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----. ..-.-.- ,--..-- ?..--.. !-.-.-- /-..-. @.--.-. :---... =-...- +.-.-. -....-".split(" ").map((s) => [s[0], s.slice(1)]));
const nato = "Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu".split(" ");
const caesar = (t, n) => t.replace(/[a-z]/gi, (c) => { const b = c < "a" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + n + 26 * 9) % 26) + b); });
const codes = {
  base64: [(t, o) => (o.safe ? b64(utf(t)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b64(utf(t))), (t) => from8(unb64(t))],
  url: [(t, o) => (o.whole ? encodeURI(t) : encodeURIComponent(t)), (t) => { try { return decodeURIComponent(t.replace(/\+/g, " ")); } catch { throw Error("That has a broken % code in it."); } }],
  html: [(t, o) => t.replace(o.whole ? /[&<>"'\u0080-\uffff]/g : /[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || "&#" + c.charCodeAt(0) + ";"), (t) => { const a = document.createElement("textarea"); a.innerHTML = t.replace(/</g, "&lt;"); return a.value; }],
  hex: [(t, o) => [...utf(t)].map((b) => b.toString(16).padStart(2, "0")).join(o.tight ? "" : " "), (t) => from8(groups(t, 2, 16, "hexadecimal"))],
  binary: [(t, o) => [...utf(t)].map((b) => b.toString(2).padStart(8, "0")).join(o.tight ? "" : " "), (t) => from8(groups(t, 8, 2, "binary"))],
  morse: [(t) => lines(t.toUpperCase()).map((l) => l.trim().split(/\s+/).map((w) => [...w].map((c) => morse[c] || "").filter(Boolean).join(" ")).join(" / ")).join("\n"), (t) => { const back = Object.fromEntries(Object.entries(morse).map(([k, v]) => [v, k])); return lines(t.replace(/[·•]/g, ".").replace(/[−–—_]/g, "-")).map((l) => l.trim().split(/\s*\/\s*|\s{3,}/).map((w) => w.split(/\s+/).map((c) => (c ? back[c] || "?" : "")).join("")).join(" ")).join("\n"); }],
  escape: [(t) => JSON.stringify(t).slice(1, -1).replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")), (t) => t.replace(/\\u\{([\da-f]+)\}|\\u([\da-f]{4})|\\x([\da-f]{2})|\\([nrt"'\\/])/gi, (_, a, b, c, d) => (d ? { n: "\n", r: "\r", t: "\t" }[d] || d : String.fromCodePoint(parseInt(a || b || c, 16))))],
  caesar: [(t, o) => caesar(t, +o.steps), (t, o) => caesar(t, -o.steps)],
};
export const code = (t, o, ctx, tool) => codes[tool.code][o.do === "decode" ? 1 : 0](t, o);
export const spell = (t) => [...t.toUpperCase()].map((c) => (/[A-Z]/.test(c) ? nato[c.charCodeAt(0) - 65] : c === " " ? "\n" : c)).join(" ").replace(/ ?\n ?/g, "\n");
export async function hashes(t, o) {
  const d = utf(t);
  if (o.key) {
    const kind = o.kind === "all" || !/^SHA/.test(o.kind) ? "SHA-256" : o.kind,
      key = await crypto.subtle.importKey("raw", utf(o.key), { name: "HMAC", hash: kind }, false, ["sign"]);
    return { text: hex(await crypto.subtle.sign("HMAC", key, d)), note: "HMAC with " + kind };
  }
  const kinds = o.kind === "all" ? ["MD5", "SHA-1", "SHA-256", "SHA-384", "SHA-512", "CRC-32"] : [o.kind];
  const out = [];
  for (const k of kinds) out.push((kinds.length > 1 ? k.padEnd(9) : "") + (await digest(k, d)));
  return out.join("\n");
}
export function jwt(t) {
  const [head, body, sig] = t.trim().replace(/^Bearer\s+/i, "").split(".");
  if (!body) throw Error("A token has three parts with dots between them.");
  const read = (s) => parseJson(from8(unb64(s))),
    b = read(body),
    when = ["iat", "nbf", "exp"].filter((k) => b[k]).map((k) => ({ iat: "Issued ", nbf: "Valid from ", exp: "Expires " })[k] + new Date(b[k] * 1000).toLocaleString());
  return { text: "Header\n" + JSON.stringify(read(head), null, 2) + "\n\nContents\n" + JSON.stringify(b, null, 2) + (when.length ? "\n\n" + when.join("\n") : "") + "\n\nSignature\n" + (sig || "none"), note: b.exp ? (b.exp * 1000 < Date.now() ? "Expired" : "Not expired") + ". The signature is not checked." : "The signature is not checked." };
}
/* ---------- writing ---------- */
const split = (t) => t.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2").replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : "");
const plainly = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/ø/gi, "o").replace(/æ/gi, "ae").replace(/ł/gi, "l");
const small = new Set("a an and as at but by for from in nor of on or the to with".split(" "));
const cases = {
  upper: (l) => l.toUpperCase(),
  lower: (l) => l.toLowerCase(),
  sentence: (l) => l.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\bi\b/g, "I"),
  title: (l) => { const w = l.toLowerCase().split(/(\s+)/), last = w.length - 1; return w.map((x, i) => (i && i !== last && small.has(x) ? x : x.replace(/\p{L}/u, (c) => c.toUpperCase()))).join(""); },
  every: (l) => l.toLowerCase().replace(/(^|[\s("-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  camel: (l) => split(l).map((w, i) => (i ? cap(w) : w.toLowerCase())).join(""),
  pascal: (l) => split(l).map(cap).join(""),
  snake: (l) => split(l).join("_").toLowerCase(),
  constant: (l) => split(l).join("_").toUpperCase(),
  kebab: (l) => split(l).join("-").toLowerCase(),
  slug: (l) => split(plainly(l)).join("-").toLowerCase(),
  dot: (l) => split(l).join(".").toLowerCase(),
  mixed: (l) => { let i = 0; return l.replace(/\p{L}/gu, (c) => (i++ % 2 ? c.toUpperCase() : c.toLowerCase())); },
  swap: (l) => l.replace(/\p{L}/gu, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())),
};
export const letters = (t, o) => lines(t).map(cases[o.case]).join("\n");
export function sortLines(t, o) {
  let l = lines(t);
  if (o.blank) l = l.filter((s) => s.trim());
  const head = o.head ? l.splice(0, 1) : [];
  const by = { az: (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }), za: (a, b) => b.localeCompare(a, undefined, { numeric: true, sensitivity: "base" }), short: (a, b) => a.length - b.length, long: (a, b) => b.length - a.length, number: (a, b) => (parseFloat(a.match(/-?[\d.]+/)?.[0]) || 0) - (parseFloat(b.match(/-?[\d.]+/)?.[0]) || 0) }[o.by];
  if (by) l.sort(by);
  else if (o.by === "reverse") l.reverse();
  else for (let i = l.length - 1; i > 0; i--) { const j = random(i + 1); [l[i], l[j]] = [l[j], l[i]]; }
  return [...head, ...l].join("\n");
}
export function random(n) {
  const cap = 2 ** 32 - (2 ** 32 % n),
    a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= cap);
  return a[0] % n;
}
export function unique(t, o) {
  const count = new Map(),
    key = (l) => (o.exact ? l : l.trim().toLowerCase()),
    l = lines(t).filter((x) => x.trim() || !o.blank);
  l.forEach((x) => count.set(key(x), (count.get(key(x)) || 0) + 1));
  const seen = new Set();
  let out = l.filter((x) => !seen.has(key(x)) && seen.add(key(x)));
  if (o.keep === "twice") out = out.filter((x) => count.get(key(x)) > 1);
  if (o.keep === "once") out = out.filter((x) => count.get(key(x)) === 1);
  if (o.count) out = out.map((x) => count.get(key(x)) + "\t" + x);
  return { text: out.join("\n"), note: amount(l.length - out.length, "line") + " removed" };
}
export const affix = (t, o) => lines(t).map((l, i) => (!l.trim() && o.skip ? l : (o.number ? String(i + +o.start) + (o.mark || ". ") : "") + (o.before || "") + l + (o.after || ""))).join("\n");
export function tidy(t, o) {
  let s = t.replace(/\r\n?/g, "\n");
  if (o.hidden) s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad]/g, "").replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, " ");
  if (o.quotes) s = s.replace(/[“”„«»]/g, '"').replace(/[‘’‚]/g, "'").replace(/…/g, "...").replace(/[–—]/g, "-");
  if (o.unwrap) s = s.replace(/-\n(?=\p{Ll})/gu, "").replace(/([^\n])\n(?!\n|\s*[-*•\d])/g, "$1 ");
  if (o.spaces) s = s.replace(/[ \t]+/g, " ").replace(/^ | $/gm, "");
  if (o.blank) s = s.replace(/\n{3,}/g, "\n\n");
  if (o.tags) { const d = new DOMParser().parseFromString(s.replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, "$&\n"), "text/html"); d.querySelectorAll("script,style").forEach((n) => n.remove()); s = d.body.textContent.replace(/\n{3,}/g, "\n\n"); }
  if (o.accents) s = plainly(s);
  if (o.emoji) s = s.replace(/[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}\u200d\ufe0f]/gu, "");
  if (o.punctuation) s = s.replace(/[^\p{L}\p{N}\s]/gu, "");
  s = s.trim();
  return { text: s, note: amount(Math.max(0, t.length - s.length), "character") + " removed" };
}
const pattern = (o, flags) => {
  if (!o.find) throw Error("Type what to look for.");
  try {
    return new RegExp(o.regex ? o.find : o.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags + (o.exact ? "" : "i") + "mu");
  } catch (e) {
    throw Error("That pattern is not valid. " + e.message.replace(/^.*\/: /, ""));
  }
};
export function replace(t, o) {
  const re = pattern({ ...o, find: o.word && !o.regex ? o.find : o.find }, "g");
  let n = 0;
  for (const m of t.matchAll(re)) n += m[0] !== "" || 1;
  const to = (o.to || "").replace(/\\n/g, "\n").replace(/\\t/g, "\t");
  return { text: t.replace(re, o.regex ? to : () => to), note: amount(n, "match").replace("matchs", "matches") };
}
export function matches(t, o) {
  const re = pattern({ ...o, regex: true }, "g"),
    out = [];
  for (const m of t.matchAll(re)) {
    const at = t.slice(0, m.index).split("\n");
    out.push(o.plain ? (m[1] ?? m[0]) : `${at.length}:${at.at(-1).length + 1}  ${JSON.stringify(m[0])}` + m.slice(1).map((g, i) => `\n    group ${i + 1}: ${JSON.stringify(g ?? null)}`).join("") + Object.entries(m.groups || {}).map(([k, v]) => `\n    ${k}: ${JSON.stringify(v ?? null)}`).join(""));
    if (out.length > 5000) break;
  }
  return { text: out.join("\n"), note: out.length === 1 ? "1 match" : out.length + " matches" };
}
const finds = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, url: /https?:\/\/[^\s<>"')\]]+/g, phone: /(?:\+\d{1,3}[ .-]?)?\(?\d{2,4}\)?(?:[ .-]?\d{2,4}){2,4}/g, number: /-?\d[\d,]*(?:\.\d+)?/g, hashtag: /[#][\p{L}\p{N}_]+/gu, mention: /(?<![\w.])@[\w.]+\w/g, ip: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, date: /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/g, color: /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b/gi, quote: /"[^"\n]+"|“[^”\n]+”/g,
};
export function extract(t, o) {
  let list = t.match(finds[o.what]) || [];
  if (o.what === "url") list = list.map((u) => u.replace(/[.,;:!?]+$/, ""));
  if (o.once) list = [...new Set(list)];
  if (o.sort) list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return { text: list.join("\n"), note: list.length ? list.length + " found" : "Nothing found" };
}
export function join(t, o) {
  const mark = (o.mark ?? ", ").replace(/\\n/g, "\n").replace(/\\t/g, "\t");
  if (o.do === "split") return t.split(mark || "").map((s) => (o.trim ? s.trim() : s)).join("\n");
  const q = { none: "", double: '"', single: "'" }[o.quotes] || "";
  return lines(t).filter((l) => l.trim()).map((l) => q + (o.trim ? l.trim() : l) + q).join(mark);
}
export const wrap = (t, o) => lines(t).map((l) => { const out = [""]; for (const w of l.split(/ +/)) { if (out.at(-1) && (out.at(-1) + " " + w).length > o.width) out.push(w); else out[out.length - 1] += (out.at(-1) ? " " : "") + w; } return out.map((r) => (o.align === "center" ? " ".repeat(Math.max(0, Math.floor((o.width - r.length) / 2))) + r : o.align === "right" ? r.padStart(o.width) : r)).join("\n"); }).join("\n");
export const flip = (t, o) => {
  const seg = (s) => (Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].map((x) => x.segment) : [...s]);
  if (o.by === "words") return lines(t).map((l) => l.split(/(\s+)/).reverse().join("")).join("\n");
  if (o.by === "lines") return lines(t).reverse().join("\n");
  return lines(t).map((l) => seg(l).reverse().join("")).join("\n");
};
export function common(t, o) {
  const list = t.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || [],
    skip = o.skip ? new Set("the a an and or but if of to in on at for with by from is are was were be been it its this that these those as i you he she we they not have has had do does did will would can could my your his her our their me him them so".split(" ")) : new Set(),
    count = new Map();
  for (let i = 0; i + +o.size <= list.length; i++) {
    const w = list.slice(i, i + +o.size);
    if (w.some((x) => skip.has(x))) continue;
    const k = w.join(" ");
    count.set(k, (count.get(k) || 0) + 1);
  }
  const rows = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, o.most);
  return { text: rows.map(([w, n]) => String(n).padStart(6) + "  " + w).join("\n"), note: amount(count.size, "different " + (+o.size > 1 ? "phrase" : "word")) };
}
const syllables = (w) => Math.max(1, (w.toLowerCase().replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g) || []).length);
export function reading(t) {
  const w = t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [],
    s = Math.max(1, (t.match(/[^.!?]+[.!?]+/g) || [t]).length);
  if (!w.length) return "";
  const y = w.reduce((n, x) => n + syllables(x), 0),
    ease = 206.835 - 1.015 * (w.length / s) - 84.6 * (y / w.length),
    grade = 0.39 * (w.length / s) + 11.8 * (y / w.length) - 15.59,
    min = (n) => (n < 1 ? Math.max(1, Math.round(n * 60)) + " seconds" : Math.floor(n) + " min " + Math.round((n % 1) * 60) + " s");
  const kind = ease > 80 ? "Very easy" : ease > 65 ? "Plain" : ease > 50 ? "Fairly hard" : ease > 30 ? "Hard" : "Very hard";
  return Object.entries({ "Reading ease": ease.toFixed(0) + " of 100, " + kind.toLowerCase(), "School grade": Math.max(0, grade).toFixed(1), Words: w.length.toLocaleString(), Sentences: s, Characters: t.length.toLocaleString(), "Characters without spaces": t.replace(/\s/g, "").length.toLocaleString(), "Words per sentence": (w.length / s).toFixed(1), "Longest word": w.reduce((a, b) => (b.length > a.length ? b : a), ""), "Reading time": min(w.length / 238), "Speaking time": min(w.length / 140) }).map(([k, v]) => k.padEnd(28) + v).join("\n") + "\n\nReading ease is measured for English.";
}
const styles = { bold: [0x1d400, 0x1d41a, 0x1d7ce], italic: [0x1d434, 0x1d44e], bolditalic: [0x1d468, 0x1d482], script: [0x1d4d0, 0x1d4ea], gothic: [0x1d56c, 0x1d586], double: [0x1d538, 0x1d552, 0x1d7d8], sans: [0x1d5d4, 0x1d5ee, 0x1d7ec], mono: [0x1d670, 0x1d68a, 0x1d7f6], circled: [0x24b6, 0x24d0], squared: [0x1f130, 0x1f130], wide: [0xff21, 0xff41, 0xff10] };
const gaps = { "ℎ": 0x1d455, "ℂ": 0x1d53a, "ℍ": 0x1d53f, "ℕ": 0x1d545, "ℙ": 0x1d547, "ℚ": 0x1d548, "ℝ": 0x1d549, "ℤ": 0x1d551 };
const holes = Object.fromEntries(Object.entries(gaps).map(([c, n]) => [n, c]));
const upside = Object.fromEntries([..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890.,!?'\"()[]{}<>&_"].map((c, i) => [c, [..."ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ᗺƆᗡƎℲ⅁HIſʞ˥WNOԀΌᴚS⊥∩ΛMX⅄ZƖᄅƐㄣϛ9ㄥ860˙'¡¿,„)(][}{><⅋‾"][i]]));
export const fancy = (t, o) => {
  if (o.style === "upside") return lines(t).map((l) => [...l].reverse().map((c) => upside[c] || c).join("")).reverse().join("\n");
  if (o.style === "strike" || o.style === "under") return [...t].map((c) => (c === "\n" ? c : c + (o.style === "strike" ? "\u0336" : "\u0332"))).join("");
  if (o.style === "small") return t.replace(/[a-z]/g, (c) => [..."ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ"][c.charCodeAt(0) - 97]);
  const [A, a, n] = styles[o.style];
  return t.replace(/[A-Z]|[a-z]|[0-9]/g, (c) => { const at = c >= "a" ? a + c.charCodeAt(0) - 97 : c >= "A" ? A + c.charCodeAt(0) - 65 : n ? n + +c : 0; return at ? holes[at] || String.fromCodePoint(at) : c; });
};
export const repeat = (t, o) => { if (t.length * o.times > 2e7) throw Error("That would be too long. Use fewer copies."); return Array(+o.times).fill(t).join((o.mark ?? "\\n").replace(/\\n/g, "\n")); };
export async function markdown(t, o) {
  const { readDocument, writeDocument, toHTML } = await import("../formats.js?v=70c1da6cc5"),
    file = new File([t], "text." + (o.do === "md" ? "html" : "md"));
  const blocks = await readDocument(file);
  return o.do === "md" ? writeDocument(blocks, "md") : toHTML(blocks);
}
/* ---------- numbers and time ---------- */
export function stamp(t) {
  return lines(t).filter((l) => l.trim()).map((l) => {
    const s = l.trim(),
      n = /^-?\d+(\.\d+)?$/.test(s) ? +s * (Math.abs(+s) < 1e11 ? 1000 : Math.abs(+s) < 1e14 ? 1 : 0.001) : /^now$/i.test(s) ? Date.now() : Date.parse(s),
      d = new Date(n);
    if (isNaN(d)) return s + "\n  Not a date I can read";
    const far = (d - Date.now()) / 1000,
      [unit, k] = [["year", 31557600], ["month", 2629800], ["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]].find(([, k]) => Math.abs(far) >= k) || ["second", 1];
    return [s, "  Seconds       " + Math.floor(d / 1000), "  Milliseconds  " + +d, "  UTC           " + d.toISOString(), "  Here          " + d.toLocaleString(undefined, { dateStyle: "full", timeStyle: "long" }), "  That is       " + new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(far / k), unit)].join("\n");
  }).join("\n\n");
}
export const bases = (t) => lines(t).filter((l) => l.trim()).map((l) => {
  const s = l.trim().toLowerCase().replace(/[_,\s]/g, "");
  let n;
  try { n = /^#[\da-f]+$/.test(s) ? BigInt("0x" + s.slice(1)) : BigInt(s); } catch { return l + "\n  Not a whole number. Try 255, 0xff, 0b1010 or 0o17."; }
  const f = (b, mark) => (n < 0n ? "-" : "") + mark + (n < 0n ? -n : n).toString(b);
  return `${l.trim()}\n  Decimal  ${n}\n  Hex      ${f(16, "0x")}\n  Binary   ${f(2, "0b")}\n  Octal    ${f(8, "0o")}`;
}).join("\n\n");
const units = {
  Length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344, nmi: 1852, au: 149597870700, ly: 9460730472580800, pc: 3.0856775814913673e16 },
  Weight: { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237, st: 6.35029318 },
  Volume: { ml: 0.001, cl: 0.01, dl: 0.1, l: 1, m3: 1000, tsp: 0.00492892159375, tbsp: 0.01478676478125, cup: 0.2365882365, pt: 0.473176473, qt: 0.946352946, gal: 3.785411784, floz: 0.0295735295625 },
  Area: { cm2: 0.0001, m2: 1, ha: 10000, km2: 1e6, in2: 0.00064516, ft2: 0.09290304, yd2: 0.83612736, acre: 4046.8564224, mi2: 2589988.110336 },
  Speed: { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704, kn: 1852 / 3600, "ft/s": 0.3048, c: 299792458 },
  Data: { bit: 0.125, b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824, tib: 1099511627776 },
  Time: { ms: 0.001, s: 1, min: 60, h: 3600, d: 86400, wk: 604800, mo: 2629746, yr: 31556952 },
  Energy: { j: 1, kj: 1000, cal: 4.184, kcal: 4184, wh: 3600, kwh: 3.6e6, btu: 1055.05585262, ev: 1.602176634e-19 },
  Pressure: { pa: 1, kpa: 1000, bar: 1e5, atm: 101325, psi: 6894.757293168, mmhg: 133.322387415 },
  Angle: { deg: Math.PI / 180, rad: 1, turn: 2 * Math.PI, grad: Math.PI / 200 },
};
const names = { feet: "ft", foot: "ft", inch: "in", inches: "in", '"': "in", "'": "ft", metre: "m", metres: "m", meter: "m", meters: "m", mile: "mi", miles: "mi", pound: "lb", pounds: "lb", lbs: "lb", ounce: "oz", ounces: "oz", gram: "g", grams: "g", kilo: "kg", kilos: "kg", litre: "l", litres: "l", liter: "l", liters: "l", gallon: "gal", gallons: "gal", cups: "cup", hour: "h", hours: "h", hr: "h", day: "d", days: "d", week: "wk", weeks: "wk", minutes: "min", minute: "min", sec: "s", second: "s", seconds: "s", year: "yr", years: "yr", month: "mo", months: "mo", kph: "km/h", kmh: "km/h", knots: "kn", "°": "deg", degrees: "deg", acres: "acre", "m²": "m2", "ft²": "ft2", sqft: "ft2", sqm: "m2", bytes: "b", byte: "b", "°c": "c°", "°f": "f°", celsius: "c°", fahrenheit: "f°", kelvin: "k°", k: "k°", f: "f°" };
const neat = (n) => (n === 0 ? "0" : Math.abs(n) >= 1e15 || Math.abs(n) < 1e-6 ? n.toExponential(6).replace(/\.?0+e/, "e") : String(+n.toPrecision(9)));
export const measure = (t) => lines(t).filter((l) => l.trim()).map((l) => {
  const m = l.trim().match(/^(-?[\d.,]+(?:e-?\d+)?)\s*([^\s\d]\S*?)(?:\s+(?:to|in|as)\s+(\S+))?$/i);
  if (!m) return l + "\n  Write it like 12 kg, or 5 ft to cm";
  const n = +m[1].replace(/,/g, ""),
    fix = (u) => { const s = u?.toLowerCase(); return names[s] || s; };
  let from = fix(m[2]);
  const to = fix(m[3]);
  if (from === "c" && (!to || /°$/.test(to))) from = "c°";
  if (/°$/.test(from)) {
    const c = from === "c°" ? n : from === "f°" ? ((n - 32) * 5) / 9 : n - 273.15;
    return `${l.trim()}\n  ${neat(+c.toFixed(6))} °C\n  ${neat(+((c * 9) / 5 + 32).toFixed(6))} °F\n  ${neat(+(c + 273.15).toFixed(6))} K`;
  }
  const kind = Object.values(units).find((u) => from in u && (!to || to in u));
  if (!kind) return l.trim() + "\n  I do not know that unit" + (to ? " pair" : "");
  if (to) return `${l.trim()}\n  ${neat((n * kind[from]) / kind[to])} ${to}`;
  return l.trim() + "\n" + Object.entries(kind).filter(([u]) => u !== from).map(([u, k]) => "  " + neat((n * kind[from]) / k) + " " + u).join("\n");
}).join("\n\n");
const roman = [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]];
const ones = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "),
  tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const say = (n) => {
  if (n < 20n) return ones[Number(n)];
  if (n < 100n) return tens[Number(n / 10n) - 2] + (n % 10n ? "-" + ones[Number(n % 10n)] : "");
  if (n < 1000n) return ones[Number(n / 100n)] + " hundred" + (n % 100n ? " and " + say(n % 100n) : "");
  let out = [], i = 0;
  for (; n; n /= 1000n, i++) if (n % 1000n) out.unshift(say(n % 1000n) + ["", " thousand", " million", " billion", " trillion", " quadrillion", " quintillion"][i]);
  return out.join(", ");
};
export const numerals = (t) => lines(t).filter((l) => l.trim()).map((l) => {
  const s = l.trim().toUpperCase().replace(/,/g, "");
  if (/^-?\d{1,20}$/.test(s)) {
    const big = BigInt(s), a = big < 0n ? -big : big;
    let n = +s, r = "";
    if (n > 0 && n < 4000) for (const [c, v] of roman) while (n >= v) (r += c), (n -= v);
    return `${l.trim()}\n  ${big < 0n ? "minus " : ""}${say(a)}` + (r ? "\n  " + r : "");
  }
  if (/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s)) { let i = 0, n = 0; while (i < s.length) for (const [c, v] of roman) if (s.startsWith(c, i)) { n += v; i += c.length; break; } return `${l.trim()}\n  ${n}\n  ${say(BigInt(n))}`; }
  return l + "\n  Write a whole number or a Roman numeral";
}).join("\n\n");
export function days(t) {
  const [a, b] = lines(t).map((l) => l.trim()).filter(Boolean).map((l) => (/^today$/i.test(l) ? new Date(new Date().setHours(0, 0, 0, 0)) : new Date(/^\d{4}-\d{2}-\d{2}$/.test(l) ? l + "T00:00" : l)));
  if (!a || !b || isNaN(a) || isNaN(b)) throw Error("Write two dates, one per line, such as 2026-01-31 or today.");
  const [x, y] = a < b ? [a, b] : [b, a],
    n = Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5);
  let m = (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth();
  if (y.getDate() < x.getDate()) m--;
  const from = new Date(x.getFullYear(), x.getMonth() + m, x.getDate()),
    rest = Math.round((y - from) / 864e5);
  let work = 0;
  if (n < 2e5) for (let i = 0, d = new Date(x); i < n; i++, d.setDate(d.getDate() + 1)) if (d.getDay() % 6) work++;
  return [amount(n, "day"), `${amount(Math.floor(m / 12), "year")}, ${amount(m % 12, "month")}, ${amount(rest, "day")}`, `${amount(Math.floor(n / 7), "week")} and ${amount(n % 7, "day")}`, amount(work, "weekday"), "", "From " + x.toLocaleDateString(undefined, { dateStyle: "full" }), "To " + y.toLocaleDateString(undefined, { dateStyle: "full" })].join("\n");
}
/* ---------- color ---------- */
const readColor = (s) => {
  const g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!CSS.supports("color", s)) return null;
  g.fillStyle = s;
  g.fillRect(0, 0, 1, 1);
  return [...g.getImageData(0, 0, 1, 1).data];
};
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const colorCodes = (t) => lines(t).filter((l) => l.trim()).map((l) => {
  const s = l.trim(),
    c = readColor(s) || readColor("#" + s);
  if (!c) return s + "\n  Not a color CSS knows";
  const [r, g, b, al] = c,
    hx = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join(""),
    [R, G, B] = [r, g, b].map((v) => v / 255),
    max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min, L = (max + min) / 2,
    h = d ? (max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60 : 0,
    k = 1 - max, pc = (v) => Math.round(v * 100);
  const [lr, lg, lb] = [r, g, b].map(linear),
    l1 = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb), m1 = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb), s1 = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb),
    ok = [0.2104542553 * l1 + 0.793617785 * m1 - 0.0040720468 * s1, 1.9779984951 * l1 - 2.428592205 * m1 + 0.4505937099 * s1, 0.0259040371 * l1 + 0.7827717662 * m1 - 0.808675766 * s1];
  return [s, "  HEX    " + hx, `  RGB    rgb(${r} ${g} ${b})`, `  HSL    hsl(${Math.round(h)} ${pc(d ? d / (1 - Math.abs(2 * L - 1)) : 0)}% ${pc(L)}%)`, `  HSV    ${Math.round(h)}°, ${pc(max ? d / max : 0)}%, ${pc(max)}%`, `  OKLCH  oklch(${ok[0].toFixed(3)} ${Math.hypot(ok[1], ok[2]).toFixed(3)} ${((Math.atan2(ok[2], ok[1]) * 180) / Math.PI + 360).toFixed(1) % 360})`, `  CMYK   ${(k === 1 ? [0, 0, 0] : [R, G, B].map((v) => pc((1 - v - k) / (1 - k)))).concat(pc(k)).join(", ")}`, al < 255 ? "  Alpha  " + pc(al / 255) + "%" : ""].filter(Boolean).join("\n");
}).join("\n\n");
export function contrast(t) {
  const [a, b] = lines(t).map((l) => l.trim()).filter(Boolean).map((s) => readColor(s) || readColor("#" + s));
  if (!a || !b) throw Error("Write two colors, one per line: the text, then what is behind it.");
  const lum = (c) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]),
    [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x),
    r = (hi + 0.05) / (lo + 0.05),
    ok = (n) => (r >= n ? "Pass" : "Fail");
  return `Contrast ${(Math.floor(r * 100) / 100).toFixed(2)} to 1\n\nBody text (AA, 4.5)        ${ok(4.5)}\nLarge text (AA, 3)         ${ok(3)}\nIcons and controls (3)     ${ok(3)}\nBody text (AAA, 7)         ${ok(7)}\nLarge text (AAA, 4.5)      ${ok(4.5)}`;
}
