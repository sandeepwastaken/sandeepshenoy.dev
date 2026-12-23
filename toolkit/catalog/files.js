import { pick, seg, num, yes, text, slide, is } from "./options.js?v=5548c76a0e";
const T = (id, title, desc, run, options = [], more) => ({ id, title, desc, run, options, engine: "files", each: true, view: "any", accept: "*", ...more });
const secret = (label, more) => text("password", label, "", { secret: true, ...more });
const many = { each: false, all: true };
export default {
  id: "files", title: "Files & archives", desc: "Zip, unzip, lock, rename, verify", icon: "M4 7h6l2 2h8v10H4z M12 13v3",
  groups: [
    { title: "Archives", tools: [
      T("pack", "Create an archive", "ZIP, TAR or TAR.GZ, folders kept.", "pack", [seg("out", "Save as", { zip: "ZIP", tar: "TAR", "tar.gz": "TAR.GZ" }), text("name", "Name", ""), pick("level", "Squeeze", { 6: "Normal", 9: "Smallest", 1: "Fastest", 0: "None" }, "6", { when: is("out", "zip", "tar.gz") })], many),
      T("unpack", "Open an archive", "ZIP, RAR, 7Z, TAR, GZ, XZ, BZ2 and ISO.", "unpack", [secret("Password, if it has one")], { accept: ".zip,.rar,.7z,.tar,.gz,.tgz,.bz2,.xz,.iso,.cab,.jar,.apk,.cbz,.cbr,.epub,.lzma,.cpio" }),
      T("gzip", "Gzip a file", "One file in, one .gz out.", "gzip"),
    ] },
    { title: "Protect and verify", tools: [
      T("lock", "Lock a file", "AES-256 with a password only you know.", "lock", [secret("Password", { hint: "There is no way to recover it." })]),
      T("unlock", "Open a locked file", "For files locked with this toolkit.", "open", [secret("Password")], { accept: ".locked" }),
      T("checksum", "Checksums", "MD5, SHA and CRC, checked against yours.", "checksums", [pick("kind", "Kind", { "SHA-256": "SHA-256", MD5: "MD5", "SHA-1": "SHA-1", "SHA-512": "SHA-512", "CRC-32": "CRC-32", all: "All of them" }), text("expect", "Compare with", "", { hint: "Paste a checksum to see if it matches." })], many),
      T("identify", "What is this file?", "Reads the first bytes, not the name.", "identify", [], many),
      T("hex", "Hex view", "Look at the raw bytes.", "dump", [slide("most", "Show the first", 16, 1, 512, " KB")]),
    ] },
    { title: "Sort and split", tools: [
      T("rename", "Rename many files", "Patterns, numbers, dates, find and replace.", "renameAll", [text("pattern", "New name", "{name}-{n:3}", { hint: "{name}, {n}, {n:3} and {date} fill themselves in." }), num("start", "Count from", 1, 0, 100000), text("find", "Find"), text("swap", "Replace with"), pick("letters", "Letters", { "": "Leave alone", lower: "lowercase", upper: "UPPERCASE", dashes: "web-safe-dashes" }, ""), pick("sort", "Order", { "": "As added", name: "By name", date: "By date" }, "")], many),
      T("twins", "Find duplicates", "Compares contents, not names.", "twins", [yes("keep", "Also give me one of each")], many),
      T("slice", "Split a big file", "Pieces that fit an upload limit.", "slice", [seg("by", "By", { size: "Size", parts: "Parts" }), num("megabytes", "Megabytes each", 24, 0.1, 4000, { step: 0.1, when: is("by", "size") }), num("parts", "Parts", 2, 2, 999, { when: is("by", "parts") })]),
      T("glue", "Join split files", "Put .001, .002 and the rest back together.", "glue", [], many),
    ] },
    { title: "Fonts and code", tools: [
      T("font", "Convert fonts", "TTF, OTF, WOFF and WOFF2, any to any.", "font", [seg("out", "Save as", { woff2: "WOFF2", woff: "WOFF", ttf: "TTF or OTF" })], { accept: ".ttf,.otf,.woff,.woff2" }),
      T("to-base64", "File to Base64", "Any file as plain text.", "toBase64", [yes("url", "As a data URL", true)]),
      T("from-base64", "Base64 to file", "Turn the text back into a file.", "fromBase64", [text("ext", "File type", "", { hint: "Leave empty to detect it." })], { accept: ".txt,.b64,.base64" }),
    ] },
  ],
};
