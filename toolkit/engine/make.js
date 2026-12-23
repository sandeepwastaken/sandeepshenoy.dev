// Things made from nothing: codes, names, backgrounds.
import { canvas, brush, toBlob, script, rgb, clamp } from "./kit.js?v=cb589a988e";
import { decode } from "./pixels.js?v=95cadbf5b6";
import { random } from "./text.js?v=0e8f616d35";

const own = (path) => new URL(path, import.meta.url).href;
const text = (name, data, note) => [{ name, data, note }];
const from = (list) => list[random(list.length)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export async function qr(_, o) {
  const make = await script(own("../vendor/small/qrcode.js"), "qrcode");
  make.stringToBytes = make.stringToBytesFuncs["UTF-8"];
  const q = (s) => String(s || "").replace(/[\\;,:"]/g, "\\$&");
  const data = { text: o.text, wifi: `WIFI:T:${o.lock};S:${q(o.network)};${o.lock === "nopass" ? "" : `P:${q(o.password)};`}${o.hidden ? "H:true;" : ""};`, card: `BEGIN:VCARD\nVERSION:3.0\nFN:${o.name}\nN:${(o.name || "").split(" ").slice(-1)};${(o.name || "").split(" ").slice(0, -1).join(" ")};;;${o.phone ? "\nTEL:" + o.phone : ""}${o.email ? "\nEMAIL:" + o.email : ""}${o.company ? "\nORG:" + o.company : ""}${o.site ? "\nURL:" + o.site : ""}\nEND:VCARD`, mail: `mailto:${o.email}?subject=${encodeURIComponent(o.subject || "")}`, sms: `SMSTO:${o.phone}:${o.message || ""}` }[o.kind];
  if (!data?.trim()) throw Error("Type something for the code to hold.");
  const logo = o.logo?.[0] && (await decode(o.logo[0]));
  const code = make(0, logo ? "H" : o.repair);
  try {
    code.addData(data, "Byte");
    code.make();
  } catch {
    throw Error("That is too long for one code.");
  }
  const n = code.getModuleCount(),
    m = +o.margin,
    all = n + m * 2,
    clear = logo ? Math.ceil(n * 0.24) | 1 : 0,
    a = (n - clear) / 2,
    eye = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  let d = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!code.isDark(y, x) || (clear && x >= a && x < a + clear && y >= a && y < a + clear)) continue;
      const [X, Y] = [x + m, y + m];
      if (o.shape === "dots" && !eye(x, y)) d += `M${X + 0.06} ${Y + 0.5}a.44 .44 0 1 0 .88 0a.44 .44 0 1 0 -.88 0`;
      else if (o.shape === "soft" && !eye(x, y)) {
        const on = (u, v) => u >= 0 && v >= 0 && u < n && v < n && code.isDark(v, u),
          [l, r, t, b] = [on(x - 1, y), on(x + 1, y), on(x, y - 1), on(x, y + 1)],
          c = (p, q) => (p || q ? 0 : 0.48);
        const [tl, tr, br, bl] = [c(l, t), c(r, t), c(r, b), c(l, b)];
        d += `M${X + tl} ${Y}H${X + 1 - tr}${tr ? `a${tr} ${tr} 0 0 1 ${tr} ${tr}` : ""}V${Y + 1 - br}${br ? `a${br} ${br} 0 0 1 -${br} ${br}` : ""}H${X + bl}${bl ? `a${bl} ${bl} 0 0 1 -${bl} -${bl}` : ""}V${Y + tl}${tl ? `a${tl} ${tl} 0 0 1 ${tl} -${tl}` : ""}z`;
      } else d += `M${X} ${Y}h1v1h-1z`;
    }
  const svg = (inner = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${all} ${all}" width="${o.size}" height="${o.size}">${o.back === "clear" ? "" : `<rect width="${all}" height="${all}" fill="${o.paper}"/>`}<path fill="${o.ink}" d="${d}"/>${inner}</svg>`;
  const c = canvas(o.size, o.size),
    g = brush(c),
    k = o.size / all;
  if (o.back !== "clear") (g.fillStyle = o.paper), g.fillRect(0, 0, o.size, o.size);
  g.save();
  g.scale(k, k);
  g.fillStyle = o.ink;
  if (!o.shape || o.shape === "square") {
    // Whole pixels keep hairlines from showing between squares.
    g.restore(), g.save();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x) && !(clear && x >= a && x < a + clear && y >= a && y < a + clear)) { const x0 = Math.round((x + m) * k), y0 = Math.round((y + m) * k); g.fillStyle = o.ink; g.fillRect(x0, y0, Math.round((x + m + 1) * k) - x0, Math.round((y + m + 1) * k) - y0); }
  } else g.fill(new Path2D(d));
  g.restore();
  let inner = "";
  if (logo) {
    const box = (clear - 1.2) * k, s = Math.min(box / logo.width, box / logo.height), w = logo.width * s, h = logo.height * s, x = (o.size - w) / 2, y = (o.size - h) / 2;
    g.drawImage(logo, x, y, w, h);
    const p = canvas(Math.min(512, logo.width), Math.min(512, logo.width) * logo.height / logo.width);
    brush(p).drawImage(logo, 0, 0, p.width, p.height);
    inner = `<image href="${p.toDataURL()}" x="${x / k}" y="${y / k}" width="${w / k}" height="${h / k}"/>`;
  }
  return [{ name: "qr-code.png", data: await toBlob(c, "png") }, { name: "qr-code.svg", data: svg(inner) }];
}
const c128 = "212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232".match(/.{6}/g).concat("2331112");
export async function barcode(_, o) {
  // The sample text only suits the letter codes, so the number codes get their own.
  const numbers = { ean13: "4006381333931", ean8: "73513537", upc: "036000291452" };
  let s = String((o.text === "TOOLKIT-2026" && numbers[o.kind]) || o.text || "").trim(), bars = "", label = s;
  if (o.kind === "code128") {
    if (!s || /[^ -~]/.test(s)) throw Error("Use plain letters, numbers and signs.");
    const digits = /^(\d\d){2,}$/.test(s), list = digits ? s.match(/../g).map(Number) : [...s].map((c) => c.charCodeAt(0) - 32), start = digits ? 105 : 104;
    const all = [start, ...list, (start + list.reduce((n, v, i) => n + v * (i + 1), 0)) % 103, 106];
    for (const v of all) [...c128[v]].forEach((w, i) => (bars += (i % 2 ? "0" : "1").repeat(+w)));
  } else if (o.kind === "code39") {
    s = s.toUpperCase();
    const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. *$/+%", map = "nnnwwnwnn wnnwnnnnw nnwwnnnnw wnwwnnnnn nnnwwnnnw wnnwwnnnn nnwwwnnnn nnnwnnwnw wnnwnnwnn nnwwnnwnn wnnnnwnnw nnwnnwnnw wnwnnwnnn nnnnwwnnw wnnnwwnnn nnwnwwnnn nnnnnwwnw wnnnnwwnn nnwnnwwnn nnnnwwwnn wnnnnnnww nnwnnnnww wnwnnnnwn nnnnwnnww wnnnwnnwn nnwnwnnwn nnnnnnwww wnnnnnwwn nnwnnnwwn nnnnwnwwn wwnnnnnnw nwwnnnnnw wwwnnnnnn nwnnwnnnw wwnnwnnnn nwwnwnnnn nwnnnnwnw wwnnnnwnn nwwnnnwnn nwnnwnwnn nwnwnwnnn nwnwnnnwn nwnnnwnwn nnnwnwnwn".split(" ");
    if (!s || [...s].some((c) => c === "*" || !chars.includes(c))) throw Error("Code 39 holds A to Z, 0 to 9 and - . $ / + %");
    bars = [..."*" + s + "*"].map((c) => [...map[chars.indexOf(c)]].map((w, i) => (i % 2 ? "0" : "1").repeat(w === "w" ? 3 : 1)).join("")).join("0");
  } else {
    const n = o.kind === "ean8" ? 7 : o.kind === "upc" ? 11 : 12;
    if (!new RegExp(`^\\d{${n},${n + 1}}$`).test(s)) throw Error(`Type ${n} digits. The last one is worked out for you.`);
    const sum = [...s.slice(0, n)].reverse().reduce((t, c, i) => t + c * (i % 2 ? 1 : 3), 0), check = (10 - (sum % 10)) % 10;
    if (s.length > n && +s[n] !== check) throw Error("The last digit should be " + check + ".");
    label = s = s.slice(0, n) + check;
    const L = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(" "), R = L.map((b) => b.replace(/./g, (c) => 1 - c)), G = R.map((b) => [...b].reverse().join(""));
    if (o.kind === "ean8") bars = "101" + [...s.slice(0, 4)].map((c) => L[c]).join("") + "01010" + [...s.slice(4)].map((c) => R[c]).join("") + "101";
    else {
      const t = o.kind === "upc" ? "0" + s : s, odd = "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split(" ")[t[0]];
      bars = "101" + [...t.slice(1, 7)].map((c, i) => (odd[i] === "L" ? L : G)[c]).join("") + "01010" + [...t.slice(7)].map((c) => R[c]).join("") + "101";
    }
  }
  const k = +o.width, h = +o.height, quiet = 10 * k, foot = o.label ? 30 : 0, w = bars.length * k + quiet * 2, c = canvas(w, h + foot + 20), g = brush(c);
  g.fillStyle = o.paper; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = o.ink;
  let rects = "";
  for (const m of bars.matchAll(/1+/g)) { const x = quiet + m.index * k; g.fillRect(x, 10, m[0].length * k, h); rects += `<rect x="${x}" y="10" width="${m[0].length * k}" height="${h}"/>`; }
  if (o.label) { g.font = "20px ui-monospace, Consolas, monospace"; g.textAlign = "center"; g.fillText(label, w / 2, h + 34); }
  return [{ name: "barcode.png", data: await toBlob(c, "png") }, { name: "barcode.svg", data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h + foot + 20}"><rect width="100%" height="100%" fill="${o.paper}"/><g fill="${o.ink}">${rects}${o.label ? `<text x="${w / 2}" y="${h + 34}" font-family="monospace" font-size="20" text-anchor="middle">${esc(label)}</text>` : ""}</g></svg>` }];
}
export function password(_, o) {
  const sets = [o.lower && "abcdefghijkmnopqrstuvwxyz", o.upper && "ABCDEFGHJKLMNPQRSTUVWXYZ", o.digits && "23456789", o.signs && "!@#$%^&*()-_=+[]{};:,.?"].filter(Boolean).map((s, i) => (o.alike ? s + ["l", "IO", "01", ""][["a", "A", "2", "!"].indexOf(s[0])] : s));
  if (!sets.length) throw Error("Choose at least one kind of character.");
  const all = sets.join(""), out = [];
  for (let i = 0; i < o.count; i++) {
    const p = [...sets.map((s) => from(s)), ...Array.from({ length: Math.max(0, o.length - sets.length) }, () => from(all))];
    for (let j = p.length - 1; j > 0; j--) { const k = random(j + 1); [p[j], p[k]] = [p[k], p[j]]; }
    out.push(p.slice(0, o.length).join(""));
  }
  return text("passwords.txt", out.join("\n"), Math.floor(o.length * Math.log2(all.length)) + " bits of chance in each");
}
export function ids(_, o) {
  const one = {
    v4: () => crypto.randomUUID(),
    v7: () => { const d = crypto.getRandomValues(new Uint8Array(16)), t = BigInt(Date.now()); for (let i = 0; i < 6; i++) d[i] = Number((t >> BigInt(40 - i * 8)) & 255n); d[6] = (d[6] & 15) | 112; d[8] = (d[8] & 63) | 128; return [...d].map((b) => b.toString(16).padStart(2, "0")).join("").replace(/(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-"); },
    nano: () => Array.from({ length: 21 }, () => from("useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict")).join(""),
    hex: () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""),
  }[o.kind];
  const out = Array.from({ length: o.count }, one).join("\n");
  return text("ids.txt", o.upper ? out.toUpperCase() : out);
}
const latin = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
export function lorem(_, o) {
  const sentence = (first) => { const n = 6 + random(11), w = first ? latin.slice(0, 8) : []; while (w.length < n) { const x = from(latin); if (x !== w.at(-1)) w.push(x); } const comma = n > 9 ? 3 + random(n - 6) : 0; return (w[0][0].toUpperCase() + w[0].slice(1) + " " + w.slice(1).map((x, i) => x + (comma && i === comma ? "," : "")).join(" ")) + "."; };
  if (o.by === "words") { let s = o.classic ? latin.slice(0, 8) : []; while (s.length < o.count) s.push(from(latin)); return text("lorem.txt", s.slice(0, o.count).join(" ")); }
  const list = Array.from({ length: o.count }, (_, i) => (o.by === "sentences" ? sentence(!i && o.classic) : Array.from({ length: 3 + random(4) }, (_, j) => sentence(!i && !j && o.classic)).join(" ")));
  return text("lorem." + (o.html ? "html" : "txt"), o.html ? list.map((p) => `<p>${p}</p>`).join("\n") : list.join(o.by === "sentences" ? " " : "\n\n"));
}
export function numbers(_, o) {
  const [lo, hi] = [+o.from, +o.to].sort((a, b) => a - b), span = hi - lo + 1;
  if (o.once && o.count > span) throw Error("There are only " + span + " numbers in that range.");
  if (span > 2 ** 32) throw Error("Use a smaller range.");
  let out;
  if (o.once) { const seen = new Set(); while (seen.size < o.count) seen.add(lo + random(span)); out = [...seen]; } else out = Array.from({ length: o.count }, () => lo + random(span));
  if (o.sort) out.sort((a, b) => a - b);
  return text("numbers.txt", out.join(o.as === "line" ? "\n" : ", "), o.count > 1 ? "Total " + out.reduce((a, b) => a + b, 0).toLocaleString() : "");
}
export function draw(_, o) {
  const list = String(o.list || "").split("\n").map((s) => s.trim()).filter(Boolean);
  if (list.length < 2) throw Error("Write at least two names, one per line.");
  for (let i = list.length - 1; i > 0; i--) { const j = random(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  if (o.do === "pick") return text("picked.txt", list.slice(0, o.count).join("\n"));
  if (o.do === "order") return text("order.txt", list.map((n, i) => i + 1 + ". " + n).join("\n"));
  if (o.do === "pairs") return text("pairs.txt", list.map((n, i) => n + "  →  " + list[(i + 1) % list.length]).join("\n"), "Everyone gives once and receives once");
  const teams = Array.from({ length: Math.min(o.count, list.length) }, () => []);
  list.forEach((n, i) => teams[i % teams.length].push(n));
  return text("teams.txt", teams.map((t, i) => "Team " + (i + 1) + "\n" + t.map((n) => "  " + n).join("\n")).join("\n\n"));
}
// Fine uneven grain hides the bands a plain ramp shows on screen.
function dust(g, w, h, amount) {
  if (!amount) return;
  const image = g.getImageData(0, 0, w, h), d = image.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() + Math.random() - 1) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(image, 0, 0);
}
export async function gradient(_, o) {
  const w = +o.width, h = +o.height, c = canvas(w, h), g = brush(c), list = o.colors.length > 1 ? o.colors : [...o.colors, "#000000"], a = ((o.angle - 90) * Math.PI) / 180;
  let css;
  if (o.kind === "mesh") {
    // Colors pull on every point by distance, so no two edges match.
    const s = 96, m = canvas(s, Math.max(2, Math.round((s * h) / w))), mg = brush(m), im = mg.createImageData(m.width, m.height), pts = list.map((hex, i) => ({ c: rgb(hex), x: ((i * 0.618 + (o.seed * 37 % 100) / 100) % 1) * 1.1 - 0.05, y: ((i * 0.382 + (o.seed * 61 % 100) / 83) % 1) * 1.1 - 0.05, p: 1 + ((i * o.seed) % 5) / 6 }));
    for (let y = 0; y < m.height; y++) for (let x = 0; x < s; x++) { let t = [0, 0, 0], sum = 0; for (const p of pts) { const f = p.p / (0.012 + ((x / s - p.x) ** 2 + (y / m.height - p.y) ** 2) ** 1.25); sum += f; for (let k = 0; k < 3; k++) t[k] += p.c[k] * f; } im.data.set([...t.map((v) => v / sum), 255], (y * s + x) * 4); }
    mg.putImageData(im, 0, 0);
    g.imageSmoothingQuality = "high";
    g.drawImage(m, 0, 0, w, h);
  } else {
    let f;
    if (o.kind === "linear") { const r = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2; f = g.createLinearGradient(w / 2 - Math.cos(a) * r, h / 2 - Math.sin(a) * r, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); css = `linear-gradient(${o.angle}deg, ${list.join(", ")})`; }
    else if (o.kind === "radial") { f = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2); css = `radial-gradient(circle, ${list.join(", ")})`; }
    else { f = g.createConicGradient(a, w / 2, h / 2); css = `conic-gradient(from ${o.angle}deg, ${list.join(", ")}, ${list[0]})`; f.addColorStop(1, list[0]); }
    list.forEach((x, i) => f.addColorStop(o.kind === "conic" ? i / list.length : i / (list.length - 1), x));
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  }
  dust(g, w, h, +o.grain);
  return [{ name: "gradient.png", data: await toBlob(c, "png") }, ...(css ? [{ name: "gradient.css", data: "background: " + css + ";" }] : [])];
}
export async function placeholder(_, o) {
  const w = +o.width, h = +o.height, c = canvas(w, h), g = brush(c), t = o.text || w + " × " + h;
  g.fillStyle = o.back; g.fillRect(0, 0, w, h);
  g.fillStyle = o.color; g.textAlign = "center"; g.textBaseline = "middle";
  let s = h * 0.3; g.font = `600 ${s}px Inter, Helvetica, sans-serif`; s = Math.min(s, (s * w * 0.8) / g.measureText(t).width); g.font = `600 ${s}px Inter, Helvetica, sans-serif`;
  g.fillText(t, w / 2, h / 2);
  return [{ name: `placeholder-${w}x${h}.${o.out}`, data: await toBlob(c, o.out === "jpg" ? "jpeg" : o.out, 0.92) }];
}
const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2; return [d ? (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
const toHex = (h, s, l) => { h = ((h % 360) + 360) % 360; const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return "#" + f(0) + f(8) + f(4); };
export async function harmony(_, o) {
  const [h, s, l] = hsl(rgb(o.color));
  const list = o.kind === "shades" ? [0.95, 0.86, 0.74, 0.62, 0.5, 0.4, 0.31, 0.22, 0.14, 0.08].map((v) => toHex(h, clamp(s * (0.8 + Math.abs(v - 0.5) * 0.5), 0, 1), v)) : { opposite: [0, 180], triad: [0, 120, 240], square: [0, 90, 180, 270], near: [-40, -20, 0, 20, 40], split: [0, 150, 210] }[o.kind].flatMap((d) => [toHex(h + d, s, clamp(l - 0.14, 0.05, 1)), toHex(h + d, s, l), toHex(h + d, s, clamp(l + 0.2, 0, 0.95))]);
  const c = canvas(1500, 420), g = brush(c);
  list.forEach((x, i) => { g.fillStyle = x; g.fillRect(Math.floor((i * 1500) / list.length), 0, Math.ceil(1500 / list.length) + 1, 420); });
  return [{ name: "palette.png", data: await toBlob(c, "png") }, { name: "palette.css", data: ":root {\n" + list.map((x, i) => `  --color-${o.kind === "shades" ? [50, 100, 200, 300, 400, 500, 600, 700, 800, 900][i] : i + 1}: ${x};`).join("\n") + "\n}" }];
}
export async function noise(_, o) {
  const s = +o.size, c = canvas(s, s), g = brush(c), im = g.createImageData(s, s), ink = rgb(o.color), v = crypto.getRandomValues.bind(crypto), raw = new Uint8Array(s * s);
  for (let i = 0; i < raw.length; i += 65536) v(raw.subarray(i, i + 65536));
  for (let i = 0; i < s * s; i++) { const k = o.kind === "color" ? [raw[i], raw[(i * 7 + 3) % raw.length], raw[(i * 13 + 11) % raw.length]] : ink; im.data.set([...k, (raw[i] * o.strength) / 100], i * 4); }
  g.putImageData(im, 0, 0);
  return [{ name: "grain.png", data: await toBlob(c, "png"), note: "Tiles without a seam" }];
}
export function calendar(_, o) {
  if (!o.title || !o.start) throw Error("Give the event a name and a start.");
  const a = new Date(o.start), b = new Date(+a + o.length * 60000), f = (d) => d.toISOString().replace(/[-:]|\.\d+/g, ""), q = (s) => String(s || "").replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  if (isNaN(a)) throw Error("That start is not a date.");
  return text("event.ics", ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Toolkit//EN", "BEGIN:VEVENT", "UID:" + crypto.randomUUID(), "DTSTAMP:" + f(new Date()), "DTSTART:" + f(a), "DTEND:" + f(b), "SUMMARY:" + q(o.title), o.where && "LOCATION:" + q(o.where), o.notes && "DESCRIPTION:" + q(o.notes), o.repeat && "RRULE:FREQ=" + o.repeat, o.alarm !== "" && `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Reminder\r\nTRIGGER:-PT${+o.alarm}M\r\nEND:VALARM`, "END:VEVENT", "END:VCALENDAR", ""].filter((l) => l || l === "").join("\r\n"));
}
export function meta(_, o) {
  const t = esc(o.title), d = esc(o.desc), u = esc(o.url), i = esc(o.image);
  if (!t) throw Error("Give the page a title.");
  return text("head.html", [`<title>${t}</title>`, d && `<meta name="description" content="${d}">`, u && `<link rel="canonical" href="${u}">`, `<meta property="og:type" content="website">`, `<meta property="og:title" content="${t}">`, d && `<meta property="og:description" content="${d}">`, u && `<meta property="og:url" content="${u}">`, i && `<meta property="og:image" content="${i}">`, `<meta name="twitter:card" content="${i ? "summary_large_image" : "summary"}">`, o.color && `<meta name="theme-color" content="${o.color}">`].filter(Boolean).join("\n"));
}
