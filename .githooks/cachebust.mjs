#!/usr/bin/env node
// Stamp every local asset reference with ?v=<content hash> so no browser or
// CDN can ever pair new code with an old file.
//
// Rewrites references in HTML (attributes, srcset, import maps, inline
// scripts and styles), JS (import / export-from / import(), and any
// root-absolute "/path" string) and CSS (url(), @import). A file's hash is
// taken AFTER its own references are stamped, so a change cascades upward:
// editing materials.js changes gallery.js's import, hence gallery.js's hash,
// hence gallery/index.html.
//
// Usage: node .githooks/cachebust.mjs [--stage] [--check]
//   --stage  git-add files it changed (used by the pre-commit hook)
//   --check  exit 1 if anything would change, write nothing
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"]).toString().trim();
const STAGE = process.argv.includes("--stage");
const CHECK = process.argv.includes("--check");

// Files whose references we rewrite.
const SOURCE = /\.(html?|m?js|css)$/i;
// Never edit third-party or generated code; it is still stamped when referenced.
const FROZEN = /(^|\/)(vendor|node_modules|build|dist|tools|\.githooks)\/|\.min\.(js|css)$/i;
// Video is left alone for the /videos player rewrite.
const ASSET =
  /\.(m?js|css|json|svg|png|jpe?g|webp|avif|gif|ico|glb|gltf|bin|hdr|exr|ktx2|basis|wasm|woff2?|ttf|otf|mp3|wav|ogg|txt|csv|vtt|webmanifest)$/i;

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: ROOT })
  .toString()
  .split("\0")
  .filter(Boolean)
  .filter((f) => fs.existsSync(path.join(ROOT, f)));
const exists = new Set(files);

const sha = (buf) => createHash("sha1").update(buf).digest("hex").slice(0, 10);
let memo = new Map();
let output = new Map();
const visiting = new Set();
// Files found inside an import cycle. They always use their own
// stamp-free content hash, so every importer agrees on one URL (two URLs
// would make the browser evaluate the module twice).
const cyclic = new Set();
const stableHash = (rel) =>
  sha(fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/[?&]v=(?:[0-9a-f]{10}|(?=["']))/g, ""));

const stripV = (s) => s.replace(/([?&])v=[0-9a-zA-Z._-]*(&?)/g, (_, p, amp) => (amp ? p : "")).replace(/[?&]$/, "");

// Resolve a reference to a repo-relative path, or null if it isn't a local asset.
function resolve(ref, baseDir) {
  if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:|\$\{)/i.test(ref)) return null;
  const clean = ref.split(/[?#]/)[0];
  // Only directory links explicitly marked ?v= opt into HTML versioning.
  // Keep normal links, fragments and external navigation untouched.
  if (clean.startsWith("/") && clean.endsWith("/") && ref.startsWith(clean + "?v=")) {
    const page = clean.slice(1) + "index.html";
    return exists.has(page) ? page : null;
  }
  if (!ASSET.test(clean)) return null;
  const rel = clean.startsWith("/")
    ? clean.slice(1)
    : path.posix.normalize(path.posix.join(baseDir, clean));
  if (rel.startsWith("..")) return null;
  return exists.has(rel) ? rel : null;
}

function stamp(ref, target) {
  const [beforeHash, ...hashParts] = ref.split("#");
  const [p, q = ""] = beforeHash.split("?");
  const rest = stripV("?" + q).replace(/^\?/, "");
  // Pages can link back to each other or load the script that links to
  // them. Ignore nested stamps for these links to avoid a hash cycle.
  const v = "v=" + (target.endsWith(".html") ? stableHash(target) : hashOf(target));
  return p + "?" + (rest ? rest + "&" : "") + v + (hashParts.length ? "#" + hashParts.join("#") : "");
}

// JS: import specifiers resolve against the module; other strings only when
// root-absolute (a bare relative string in JS is page-relative: ambiguous).
function rewriteJS(src, moduleDir) {
  return src.replace(
    /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bnew\s+URL\s*\(\s*)?(["'])((?:\.{1,2}\/|\/)[^"'\s\\]*?)\2/g,
    (m, ctx, quote, ref) => {
      if (ref.startsWith("//")) return m;
      const t = ctx || ref.startsWith("/") ? resolve(ref, moduleDir) : null;
      return t ? (ctx || "") + quote + stamp(ref, t) + quote : m;
    },
  );
}

function rewriteCSS(src, dir) {
  return src
    .replace(/url\(\s*(["']?)([^"')\s]+)\1\s*\)/g, (m, q, ref) => {
      const t = resolve(ref, dir);
      return t ? `url(${q}${stamp(ref, t)}${q})` : m;
    })
    .replace(/@import\s+(["'])([^"']+)\1/g, (m, q, ref) => {
      const t = resolve(ref, dir);
      return t ? `@import ${q}${stamp(ref, t)}${q}` : m;
    });
}

function rewriteHTML(src, dir) {
  // Inline <script> and <style> bodies.
  src = src.replace(/(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi, (m, open, attrs, body, close) => {
    if (/type\s*=\s*["']?importmap/i.test(attrs)) {
      body = body.replace(/(["'])([^"']+)\1(\s*[,}\n])/g, (mm, q, ref, tail) => {
        const t = resolve(ref, dir);
        return t ? q + stamp(ref, t) + q + tail : mm;
      });
    } else if (!/type\s*=\s*["']?(speculationrules|application\/(ld\+)?json|text\/template)/i.test(attrs)) {
      body = rewriteJS(body, dir);
    }
    return open + body + close;
  });
  src = src.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, o, body, c) => o + rewriteCSS(body, dir) + c);
  // Attributes: src, href, poster, data-*, content (og:image etc. are absolute URLs, skipped).
  src = src.replace(/(\s(?:src|href|poster|data-[\w-]+)\s*=\s*)(["'])([^"']*)\2/gi, (m, attr, q, ref) => {
    const t = resolve(ref.trim(), dir);
    return t ? attr + q + stamp(ref.trim(), t) + q : m;
  });
  src = src.replace(/(\s(?:srcset|imagesrcset)\s*=\s*)(["'])([^"']*)\2/gi, (m, attr, q, set) => {
    const out = set.replace(/([^\s,]+)(\s+[\d.]+[wx])?/g, (mm, ref, desc = "") => {
      const t = resolve(ref, dir);
      return t ? stamp(ref, t) + desc : mm;
    });
    return attr + q + out + q;
  });
  src = src.replace(/(\sstyle\s*=\s*)(["'])([^"']*)\2/gi, (m, attr, q, css) => attr + q + rewriteCSS(css, dir) + q);
  return src;
}

function rendered(rel) {
  if (output.has(rel)) return output.get(rel);
  const raw = fs.readFileSync(path.join(ROOT, rel));
  if (!SOURCE.test(rel) || FROZEN.test(rel)) {
    output.set(rel, raw);
    return raw;
  }
  const text = raw.toString("utf8");
  const dir = path.posix.dirname(rel) === "." ? "" : path.posix.dirname(rel);
  const out = /\.html?$/i.test(rel)
    ? rewriteHTML(text, dir)
    : /\.css$/i.test(rel)
      ? rewriteCSS(text, dir)
      : rewriteJS(text, dir);
  const buf = Buffer.from(out, "utf8");
  output.set(rel, buf);
  return buf;
}

function hashOf(rel) {
  if (memo.has(rel)) return memo.get(rel);
  if (cyclic.has(rel)) {
    memo.set(rel, stableHash(rel));
    rendered(rel);
    return memo.get(rel);
  }
  if (visiting.has(rel)) {
    cyclic.add(rel);
    return stableHash(rel);
  }
  visiting.add(rel);
  const h = sha(rendered(rel));
  visiting.delete(rel);
  memo.set(rel, h);
  return h;
}

const sources = files.filter((rel) => SOURCE.test(rel) && !FROZEN.test(rel));
for (let pass = 0; ; pass++) {
  const known = cyclic.size;
  memo = new Map();
  output = new Map();
  for (const rel of sources) hashOf(rel);
  if (cyclic.size === known) break;
  if (pass > 5) throw new Error("cachebust: could not settle import cycles");
}
if (cyclic.size) console.log("cachebust: import cycle(s) through " + [...cyclic].join(", "));

const changed = [];
for (const rel of sources) {
  const before = fs.readFileSync(path.join(ROOT, rel));
  const after = rendered(rel);
  if (!before.equals(after)) {
    changed.push(rel);
    if (!CHECK) fs.writeFileSync(path.join(ROOT, rel), after);
  }
}

if (changed.length) {
  console.log(`cachebust: ${CHECK ? "would update" : "updated"} ${changed.length} file(s)`);
  for (const f of changed) console.log("  " + f);
  if (STAGE && !CHECK) execFileSync("git", ["add", "--", ...changed], { cwd: ROOT, stdio: "inherit" });
}
if (CHECK && changed.length) process.exit(1);
