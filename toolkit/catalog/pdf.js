import { FILES, pick, seg, num, slide, yes, text, file, is, draw } from "./options.js?v=5548c76a0e";
const T = (id, title, desc, run, options = [], more) => ({ id: "pdf-" + id, title, desc, run, options, engine: "pdf", each: true, view: "pdf", accept: ".pdf", ...more });
const old = (id, title, desc, accept = ".pdf") => ({ id, title, desc, legacy: true, accept });
const papers = ["A4", "Letter", "A3", "A5", "Legal", "Tabloid"];
const pages = (label = "Pages", value = "1", more) => text("pages", label, value, { hint: "Like 1-3, 5, last. Or odd, even.", ...more });
const secret = (id, label, more) => text(id, label, "", { secret: true, ...more });
export default {
  id: "pdf", title: "PDF", desc: "Merge, split, sign, lock, read", icon: "M6 3h9l4 4v14H6z M14 3v5h5 M9 13h6M9 16.5h4",
  groups: [
    { title: "Arrange", tools: [
      old("pdf", "Organize and merge", "Combine files, reorder, rotate or remove pages."),
      old("split", "Split by pages", "Save a range or break it into separate files."),
      T("chunks", "Split by size or parts", "Under an email limit, in equal parts, odd and even.", "chunks", [pick("by", "Split", { parts: "Equal parts", size: "Under a file size", after: "After certain pages", odd: "Odd and even pages" }), num("parts", "Parts", 2, 2, 200, { when: is("by", "parts") }), num("megabytes", "Megabytes each", 10, 0.1, 1000, { step: 0.1, when: is("by", "size") }), pages("Cut after", "1", { when: is("by", "after") })]),
      T("extract", "Extract pages", "Pull out the ones you name, in your order.", "extract", [pages("Keep")]),
      T("delete", "Delete pages", "Drop the ones you name.", "drop", [pages("Remove", "last")]),
      T("rotate", "Rotate pages", "All of them or just some.", "rotate", [seg("angle", "Turn", { 90: "Right", 270: "Left", 180: "Over" }), pages("Only pages", "")]),
      T("reverse", "Reverse order", "Last page first.", "reverse"),
      T("interleave", "Mix fronts and backs", "Two one-sided scans become one document.", "interleave", [yes("back", "The backs were scanned last page first", true)], { each: false, all: true, least: 2 }),
      T("halve", "Split book scans", "Each two-page spread becomes two pages.", "halve", [seg("order", "Reads", { left: "Left to right", right: "Right to left" })]),
      T("blank", "Add blank pages", "At the start, end or between pages.", "blanks", [pick("where", "Where", { end: "At the end", start: "At the start", every: "After every page", even: "To make the count even", pages: "After certain pages" }), pages("After", "1", { when: is("where", "pages") })]),
    ] },
    { title: "Layout and print", tools: [
      T("paper", "Change paper size", "A4, Letter and more, with margins.", "paper", [pick("paper", "Paper", papers), seg("way", "Turned", { auto: "As it is", tall: "Tall", wide: "Wide" }), num("margin", "Margin, points", 0, 0, 200)]),
      T("crop", "Crop margins", "Trim every page by the same amount.", "crop", ["top", "bottom", "left", "right"].map((s) => num(s, s[0].toUpperCase() + s.slice(1) + ", mm", 10, 0, 300))),
      T("nup", "Pages per sheet", "2, 4, 6, 9 or 16 to a sheet.", "nup", [pick("per", "On each sheet", { 2: "2", 4: "4", 6: "6", 8: "8", 9: "9", 16: "16" }), pick("paper", "Paper", papers), num("gap", "Gap", 10, 0, 100), yes("lines", "Thin line around each")]),
      T("booklet", "Booklet", "Print, fold and staple.", "booklet", [pick("paper", "Sheet", papers)]),
      old("number", "Page numbers", "Add numbers to any corner."),
      T("header", "Headers and footers", "Titles, dates and page counts.", "headers", [text("tl", "Top left"), text("tc", "Top center", "{name}"), text("tr", "Top right"), text("bl", "Bottom left", "{date}"), text("bc", "Bottom center"), text("br", "Bottom right", "{page} of {pages}"), num("size", "Size", 9, 4, 40), yes("skip", "Leave the first page clean")], { note: "Use {page}, {pages}, {date} and {name}." }),
      old("mark", "Watermark", "Set words across every page."),
    ] },
    { title: "Sign and protect", tools: [
      T("sign", "Sign", "Draw your name or use a picture of it.", "sign", [draw("drawn", "Signature"), file("logo", "Or use a picture", FILES.picture), pick("on", "On", { last: "Last page", first: "First page", all: "Every page", pages: "Certain pages" }), pages("Pages", "1", { when: is("on", "pages") }), slide("scale", "Size", 26, 4, 100, "%"), slide("x", "Across", 82, 0, 100, "%"), slide("y", "Down", 88, 0, 100, "%")]),
      T("stamp", "Add a logo", "A picture on any page.", "sign", [file("logo", "Picture", FILES.picture), pick("on", "On", { all: "Every page", first: "First page", last: "Last page" }), slide("scale", "Size", 18, 2, 100, "%"), slide("x", "Across", 95, 0, 100, "%"), slide("y", "Down", 4, 0, 100, "%"), slide("opacity", "Strength", 100, 5, 100, "%")]),
      T("protect", "Lock with a password", "256-bit encryption, done on your device.", "protect", [secret("password", "Password"), yes("limit", "Limit what readers can do"), yes("print", "Allow printing", true, { when: (o) => o.limit }), yes("copying", "Allow copying text", false, { when: (o) => o.limit })]),
      T("unlock", "Unlock", "Remove a password you know.", "unlock", [secret("password", "Password", { hint: "Leave empty if it opens without one." })]),
      T("flatten", "Flatten a form", "Filled-in answers become part of the page.", "flatten"),
      T("plain", "Remove notes and links", "Drops comments, highlights and link areas.", "plain"),
      T("details", "Edit details", "Title, author, subject and keywords, or clear them.", "notes", [yes("clear", "Clear everything"), ...["title", "author", "subject", "keywords"].map((k) => text(k, k[0].toUpperCase() + k.slice(1), "", { when: (o) => !o.clear }))]),
    ] },
    { title: "Shrink and fix", tools: [
      T("compress", "Compress", "Shrinks the pictures, leaves the text sharp.", "squeeze", [pick("side", "Pictures", { 1100: "Small, for screens", 1700: "Balanced", 2600: "Large, for print" }, "1700"), slide("quality", "Quality", 62, 10, 95, "%")]),
      old("compress", "Compress scans hard", "Redraws every page as a picture."),
      T("gray", "Gray, dark or pure ink", "Save toner, or read at night.", "recolor", [pick("look", "Look", { gray: "Grayscale", dark: "Dark mode", ink: "Pure black and white" }), slide("level", "Cutoff", 60, 10, 95, "%", { when: is("look", "ink") }), pick("side", "Sharpness", { 1600: "Normal", 2400: "High", 3200: "Print" }, "2400")]),
      T("repair", "Repair", "Rebuilds the index of a damaged file.", "mend"),
      T("web", "Fast web view", "Opens page by page before it finishes loading.", "web"),
    ] },
    { title: "Convert", tools: [
      old("render", "PDF to images", "Save pages as PNG, JPEG or WebP."),
      T("long", "PDF to one long picture", "Every page stacked in a single PNG.", "long", [num("width", "Width", 1200, 100, 4000), num("gap", "Gap", 0, 0, 200)]),
      T("pictures", "Pull out the pictures", "Save the photos inside a PDF.", "pictures", [num("least", "Skip smaller than, px", 48, 1, 4000)]),
      old("pdfword", "PDF to Word", "Pull the text into an editable document."),
      old("pdftext", "PDF to text", "Copy out everything selectable."),
      T("ocr", "Read a scanned PDF", "Turns pictures of pages into text.", "readScan", [yes("marks", "Mark where pages start", true)]),
      old("book", "Images to PDF", "Bind photos and scans into one file.", FILES.picture),
      T("about", "PDF details", "Pages, paper size, title, form fields.", "about"),
    ] },
  ],
};
