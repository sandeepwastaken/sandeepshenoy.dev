import { pick, seg, num, slide, color, colors, yes, text, area, file, is, FILES } from "./options.js?v=5548c76a0e";
const T = (id, title, desc, run, options = [], more) => ({ id: "text-" + id, title, desc, run, options, engine: "text", live: true, each: true, view: "text", accept: ".txt,.md,.csv,.tsv,.json,.yaml,.yml,.xml,.html,.htm,.css,.js,.sql,.log,.srt,.svg", end: "txt", ...more });
const C = (id, title, desc, options = [], sample = "") => T(id, title, desc, "code", [seg("do", "Do", { encode: "Encode", decode: "Decode" }), ...options], { code: id, sample });
const gap = pick("indent", "Indent", { 2: "2 spaces", 4: "4 spaces", tab: "Tabs", 0: "None, smallest" });
const by = pick("by", "Separated by", { auto: "Detect", comma: "Commas", semi: "Semicolons", tab: "Tabs", pipe: "Bars" });
const old = (id, title, desc, accept = ".txt,.md") => ({ id, title, desc, legacy: true, accept, text: true });
const people = "name,city,age\nAda,London,36\nGrace,New York,45\nLin,Oslo,29";
const thing = '{"name":"Orbit","tags":["sky","stars"],"size":{"w":1280,"h":720},"live":true}';
export const words = {
  id: "text", title: "Text", desc: "Clean, count, compare, rewrite", icon: "M5 6h14M12 6v13M9 19h6",
  groups: [
    { title: "Count and compare", tools: [
      old("text", "Word count", "Words, sentences and reading time."),
      old("compare", "Compare text", "See what changed between two versions."),
      T("reading", "Readability", "How hard it is to read, and how long it takes.", "reading", [], { sample: "The sky was clear that night. We carried the telescope up the hill and waited for the last light to go." }),
      T("common", "Most used words", "Single words or phrases, by count.", "common", [pick("size", "Look for", { 1: "Words", 2: "Pairs", 3: "Phrases of three", 4: "Phrases of four" }), yes("skip", "Skip little words", true), num("most", "Show", 50, 1, 5000)]),
    ] },
    { title: "Change", tools: [
      T("case", "Change case", "Title, sentence, camel, snake, slug and more.", "letters", [pick("case", "Case", { title: "Title Case", sentence: "Sentence case", upper: "UPPERCASE", lower: "lowercase", every: "Every Word", camel: "camelCase", pascal: "PascalCase", snake: "snake_case", constant: "CONSTANT_CASE", kebab: "kebab-case", slug: "web-slug", dot: "dot.case", mixed: "mIxEd", swap: "sWAP" })], { sample: "the wind in the willows" }),
      T("clean", "Clean up text", "Hidden characters, curly quotes, extra spaces, tags.", "tidy", [yes("hidden", "Hidden characters", true), yes("spaces", "Extra spaces", true), yes("blank", "Extra blank lines", true), yes("quotes", "Straighten quotes and dashes"), yes("unwrap", "Join broken lines"), yes("tags", "HTML tags"), yes("accents", "Accents"), yes("emoji", "Emoji"), yes("punctuation", "Punctuation")]),
      T("replace", "Find and replace", "Plain words or patterns.", "replace", [text("find", "Find", "sky"), text("to", "Replace with", "sea"), yes("regex", "Find is a pattern"), yes("exact", "Match capitals")], { sample: "The sky above, the sky below." }),
      T("extract", "Pull things out", "Emails, links, numbers, phones, dates, colors.", "extract", [pick("what", "Find", { email: "Email addresses", url: "Links", phone: "Phone numbers", number: "Numbers", date: "Dates", hashtag: "Hashtags", mention: "Mentions", ip: "IP addresses", color: "HEX colors", quote: "Quotes" }), yes("once", "Each one once", true), yes("sort", "Sort them")], { sample: "Write to ada@example.com or grace@example.com" }),
      T("fancy", "Fancy letters", "Bold, script, gothic and upside down, for bios.", "fancy", [pick("style", "Style", { bold: "Bold", italic: "Italic", bolditalic: "Bold italic", script: "Script", gothic: "Gothic", double: "Double struck", sans: "Bold plain", mono: "Typewriter", circled: "Circled", squared: "Squared", wide: "Wide", small: "Small capitals", upside: "Upside down", strike: "Struck out", under: "Underlined" })], { sample: "Hello there" }),
      T("reverse", "Reverse", "Letters, words or lines.", "flip", [seg("by", "Reverse", { letters: "Letters", words: "Words", lines: "Lines" })], { sample: "stressed" }),
      T("repeat", "Repeat", "Many copies of the same thing.", "repeat", [num("times", "Copies", 10, 1, 100000), text("mark", "Between them", "\\n")], { sample: "I will not talk in class." }),
      T("wrap", "Wrap lines", "Break long lines at a width.", "wrap", [num("width", "Characters", 72, 5, 500), seg("align", "Align", { left: "Left", center: "Center", right: "Right" })]),
    ] },
    { title: "Lines and lists", tools: [
      T("sort", "Sort lines", "A to Z, by number, by length or shuffled.", "sortLines", [pick("by", "Order", { az: "A to Z", za: "Z to A", number: "By number", short: "Shortest first", long: "Longest first", reverse: "Reversed", shuffle: "Shuffled" }), yes("blank", "Drop blank lines", true), yes("head", "Keep the first line on top")], { sample: "pear\napple\nfig\nbanana" }),
      T("unique", "Remove duplicate lines", "Or keep only the repeated ones.", "unique", [pick("keep", "Keep", { first: "One of each", once: "Only lines that appear once", twice: "Only lines that repeat" }), yes("exact", "Match capitals and spaces"), yes("blank", "Drop blank lines"), yes("count", "Show how many of each")], { sample: "red\nblue\nRed\ngreen\nblue" }),
      T("affix", "Add to every line", "Numbers, bullets, quotes, a prefix or suffix.", "affix", [text("before", "Before", "- "), text("after", "After"), yes("number", "Number the lines"), num("start", "Start at", 1, -1e6, 1e6, { when: (o) => o.number }), text("mark", "After the number", ". ", { when: (o) => o.number }), yes("skip", "Skip blank lines", true)], { sample: "milk\nbread\napples" }),
      T("join", "Join or split lines", "Lines to a comma list and back.", "join", [seg("do", "Do", { join: "Join", split: "Split" }), text("mark", "With", ", "), pick("quotes", "Quotes", { none: "None", double: "Double", single: "Single" }, "none", { when: is("do", "join") }), yes("trim", "Trim spaces", true)], { sample: "red\ngreen\nblue" }),
    ] },
  ],
};
export const data = {
  id: "data", title: "Data & code", desc: "JSON, CSV, encoders, hashes", icon: "M9 5C6 5 8 11 4 12c4 1 2 7 5 7M15 5c3 0 1 6 5 7-4 1-2 7-5 7",
  groups: [
    { title: "JSON, YAML and XML", tools: [
      T("json", "Format JSON", "Indent, sort, shrink, and find the mistake.", "json", [gap, yes("sort", "Sort keys")], { sample: thing, end: "json" }),
      T("json-yaml", "JSON to YAML", "Clean block style.", "jsonYaml", [], { sample: thing, end: "yaml" }),
      T("yaml-json", "YAML to JSON", "Several documents in one file too.", "yamlJson", [gap], { sample: "name: Orbit\ntags:\n  - sky\n  - stars\nlive: true", end: "json" }),
      T("json-xml", "JSON to XML", "Keys that start with @ become attributes.", "jsonXml", [text("root", "Outer tag", "root")], { sample: thing, end: "xml" }),
      T("xml-json", "XML to JSON", "Attributes kept, repeats become lists.", "xmlJson", [gap], { sample: '<star id="7"><name>Vega</name><mag>0.03</mag></star>', end: "json" }),
      T("xml", "Format XML", "Indent or shrink XML and SVG.", "xml", [gap], { sample: '<star id="7"><name>Vega</name><mag>0.03</mag></star>', end: "xml" }),
      T("json-types", "JSON to TypeScript", "Interfaces, with optional fields worked out.", "types", [text("name", "Name", "Root")], { sample: thing, end: "ts" }),
    ] },
    { title: "Tables", tools: [
      T("csv-json", "CSV to JSON", "Objects from headings, or plain rows.", "csvJson", [by, seg("shape", "Each row", { objects: "Object", rows: "List" }), gap], { sample: people, end: "json" }),
      T("json-csv", "JSON to CSV", "Nested keys become dotted columns.", "jsonCsv", [pick("by", "Separate with", { comma: "Commas", semi: "Semicolons", tab: "Tabs" })], { sample: '[{"name":"Ada","home":{"city":"London"}},{"name":"Lin","home":{"city":"Oslo"}}]', end: "csv" }),
      T("csv-table", "CSV to a table", "Markdown, HTML, plain text or SQL.", "csvTable", [by, pick("as", "Make", { md: "Markdown", html: "HTML", plain: "Plain text", sql: "SQL inserts" }), text("name", "Table name", "people", { when: is("as", "sql") })], { sample: people }),
      T("columns", "Edit CSV columns", "Keep, drop, reorder, sort or turn sideways.", "columns", [pick("do", "Do", { keep: "Keep these, in this order", drop: "Remove these", sort: "Sort by this", turn: "Swap rows and columns" }), text("which", "Columns", "city, name", { hint: "By heading or number.", when: is("do", "keep", "drop", "sort") }), yes("down", "Largest first", false, { when: is("do", "sort") }), by], { sample: people, end: "csv" }),
    ] },
    { title: "Code", tools: [
      T("css", "Format or shrink CSS", "Readable, or as small as it goes.", "css", [seg("do", "Do", { neat: "Format", small: "Shrink" })], { sample: ".card{color:#fff;padding:0.5rem 1rem}.card:hover{opacity:0.8}", end: "css" }),
      T("sql", "Format SQL", "One clause a line.", "sql", [yes("caps", "Capital keywords", true)], { sample: "select name, city from people where age > 30 and city = 'Oslo' order by name limit 10", end: "sql" }),
      T("markdown", "Markdown and HTML", "Either way.", "markdown", [seg("do", "Make", { html: "HTML", md: "Markdown" })], { sample: "# Orbit\n\nA *small* list:\n\n- sky\n- stars" }),
      T("regex", "Test a pattern", "Every match, its place and its groups.", "matches", [text("find", "Pattern", "(\\w+)@(\\w+)"), yes("exact", "Match capitals"), yes("plain", "Only list the matches")], { sample: "ada@example grace@navy" }),
    ] },
    { title: "Encode and hash", tools: [
      C("base64", "Base64", "Text to Base64 and back.", [yes("safe", "Safe for links", false, { when: is("do", "encode") })], "Hello there"),
      C("url", "URL encode", "Escape text for a link, and back.", [yes("whole", "It is a whole address", false, { when: is("do", "encode") })], "stars & planets"),
      C("html", "HTML entities", "Show code on a page.", [yes("whole", "Accents and symbols too", false, { when: is("do", "encode") })], "<b>5 > 3</b>"),
      C("hex", "Text and hex", "Bytes as hexadecimal.", [yes("tight", "No spaces", false, { when: is("do", "encode") })], "Hello"),
      C("binary", "Text and binary", "Zeros and ones.", [yes("tight", "No spaces", false, { when: is("do", "encode") })], "Hello"),
      C("escape", "Unicode escapes", "\\u00e9 and friends.", [], "café ☕"),
      C("morse", "Morse code", "Dots and dashes, both ways.", [], "SOS"),
      C("caesar", "Caesar and ROT13", "Shift the alphabet.", [slide("steps", "Shift", 13, 1, 25)], "Meet at dawn"),
      T("spell", "Spell it out", "Alfa, Bravo, Charlie for phone calls.", "spell", [], { sample: "QX7 Sandeep" }),
      T("hash", "Hash text", "MD5, SHA, CRC and keyed HMAC.", "hashes", [pick("kind", "Kind", { all: "All of them", MD5: "MD5", "SHA-1": "SHA-1", "SHA-256": "SHA-256", "SHA-512": "SHA-512", "CRC-32": "CRC-32" }), text("key", "Secret key for HMAC", "", { hint: "Leave empty for a plain hash." })], { sample: "Hello there" }),
      T("jwt", "Read a JWT", "See inside a token. It stays on your device.", "jwt", [], { sample: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0MiIsIm5hbWUiOiJBZGEiLCJpYXQiOjE3NjAwMDAwMDB9.c2lnbmF0dXJl" }),
    ] },
    { title: "Numbers, time and color", tools: [
      T("units", "Unit converter", "Length, weight, heat, speed, data and more.", "measure", [], { sample: "5 ft to cm\n72 °F\n12 kg", hint: "One a line, such as 5 ft to cm" }),
      T("time", "Timestamps", "Unix time to dates and back.", "stamp", [], { sample: "now\n1760000000" }),
      T("days", "Days between dates", "Days, weeks, weekdays, and years apart.", "days", [], { sample: "today\n2030-01-01" }),
      T("bases", "Number bases", "Decimal, hex, binary and octal, any length.", "bases", [], { sample: "255\n0b101010\n0xff" }),
      T("numerals", "Numbers in words", "And Roman numerals, both ways.", "numerals", [], { sample: "2026\nMCMXCIV" }),
      T("colors", "Color codes", "HEX, RGB, HSL, OKLCH and CMYK.", "colorCodes", [], { sample: "#4682b4\ntomato" }),
      T("contrast", "Contrast checker", "Is that text readable on that color?", "contrast", [], { sample: "#777777\n#ffffff" }),
    ] },
  ],
};
const M = (id, title, desc, run, options, more) => ({ id: "make-" + id, title, desc, run, options, engine: "make", live: true, none: true, all: true, view: "make", accept: "", ...more });
const again = { again: true };
export const make = {
  id: "make", title: "Make", desc: "QR codes, passwords, gradients", icon: "M12 4v16M4 12h16",
  groups: [
    { title: "Codes and secrets", tools: [
      M("qr", "QR code", "Links, Wi-Fi, contacts. Your colors, your logo.", "qr", [pick("kind", "Holds", { text: "Link or text", wifi: "Wi-Fi login", card: "Contact card", mail: "Email", sms: "Text message" }), area("text", "Link or text", "https://sandeepshenoy.dev", { rows: 2, when: is("kind", "text") }), text("network", "Network", "Home", { when: is("kind", "wifi") }), text("password", "Password", "", { when: (o) => o.kind === "wifi" && o.lock !== "nopass" }), pick("lock", "Security", { WPA: "WPA, WPA2 or WPA3", WEP: "WEP", nopass: "None" }, "WPA", { when: is("kind", "wifi") }), yes("hidden", "Hidden network", false, { when: is("kind", "wifi") }), text("name", "Name", "Ada Lovelace", { when: is("kind", "card") }), text("phone", "Phone", "", { when: is("kind", "card", "sms") }), text("email", "Email", "", { when: is("kind", "card", "mail") }), text("company", "Company", "", { when: is("kind", "card") }), text("site", "Website", "", { when: is("kind", "card") }), text("subject", "Subject", "", { when: is("kind", "mail") }), text("message", "Message", "", { when: is("kind", "sms") }), seg("shape", "Dots", { square: "Square", soft: "Soft", dots: "Round" }), color("ink", "Ink", "#0b0b0c"), seg("back", "Behind", { color: "Color", clear: "Nothing" }), color("paper", "Paper", "#ffffff", { when: is("back", "color") }), file("logo", "Logo in the middle", FILES.picture), pick("repair", "Survives damage", { M: "Some", L: "Little", Q: "More", H: "Most" }, "M", { when: (o) => !o.logo?.length }), slide("margin", "Margin", 3, 0, 10), num("size", "Size in pixels", 1024, 64, 4096)]),
      M("barcode", "Barcode", "Code 128, Code 39, EAN and UPC.", "barcode", [pick("kind", "Kind", { code128: "Code 128", code39: "Code 39", ean13: "EAN-13", ean8: "EAN-8", upc: "UPC-A" }), text("text", "Holds", "TOOLKIT-2026"), slide("width", "Bar width", 3, 1, 10, " px"), num("height", "Height", 140, 20, 1000), yes("label", "Show the text", true), color("ink", "Ink", "#000000"), color("paper", "Paper", "#ffffff")]),
      M("password", "Passwords", "Made on your device, never sent.", "password", [slide("length", "Length", 20, 4, 128), num("count", "How many", 5, 1, 1000), yes("lower", "Lowercase", true), yes("upper", "Capitals", true), yes("digits", "Numbers", true), yes("signs", "Symbols", true), yes("alike", "Allow look-alikes such as l and 1")], again),
      M("ids", "Unique IDs", "UUID v4, UUID v7, Nano ID.", "ids", [pick("kind", "Kind", { v4: "UUID v4", v7: "UUID v7, sorts by time", nano: "Nano ID", hex: "32 hex digits" }), num("count", "How many", 10, 1, 10000), yes("upper", "Capitals")], again),
    ] },
    { title: "Chance", tools: [
      M("numbers", "Random numbers", "Dice, lottery, samples.", "numbers", [num("from", "From", 1, -1e9, 1e9), num("to", "To", 100, -1e9, 1e9), num("count", "How many", 6, 1, 100000), yes("once", "No repeats", true), yes("sort", "Sort them"), seg("as", "Show", { comma: "In a row", line: "One a line" })], again),
      M("draw", "Draw names", "Winners, teams, running order, gift swaps.", "draw", [area("list", "Names", "Ada\nGrace\nLin\nAlan\nMary\nEdsger", { rows: 6 }), pick("do", "Do", { pick: "Pick winners", teams: "Make teams", order: "Put in random order", pairs: "Gift swap" }), num("count", "How many", 2, 1, 1000, { when: is("do", "pick", "teams") })], again),
      M("lorem", "Filler text", "Paragraphs, sentences or words.", "lorem", [seg("by", "Make", { paragraphs: "Paragraphs", sentences: "Sentences", words: "Words" }), num("count", "How many", 3, 1, 1000), yes("classic", "Start with Lorem ipsum", true), yes("html", "As HTML", false, { when: is("by", "paragraphs") })], again),
    ] },
    { title: "Pictures and pages", tools: [
      M("gradient", "Gradient", "Line, circle, sweep or a loose mix, as PNG and CSS.", "gradient", [pick("kind", "Shape", { mesh: "Loose mix", linear: "Line", radial: "Circle", conic: "Sweep" }), colors("colors", "Colors", ["#14121f", "#5b2a4e", "#d9765b", "#f3d9a4"]), slide("angle", "Angle", 135, 0, 360, "°", { when: is("kind", "linear", "conic") }), slide("seed", "Arrangement", 7, 1, 99, "", { when: is("kind", "mesh") }), slide("grain", "Grain", 7, 0, 60), num("width", "Width", 1600, 16, 6000), num("height", "Height", 900, 16, 6000)]),
      M("harmony", "Color palette", "Matching colors, or a full scale of shades.", "harmony", [color("color", "Start from", "#c8553d"), pick("kind", "Match", { shades: "Shades, 50 to 900", near: "Neighbors", opposite: "Opposite", split: "Split opposite", triad: "Three around", square: "Four around" })]),
      M("placeholder", "Placeholder image", "Any size, with its measurements on it.", "placeholder", [num("width", "Width", 1200, 8, 8000), num("height", "Height", 800, 8, 8000), text("text", "Words", "", { hint: "Empty shows the size." }), color("back", "Background", "#1c1c20"), color("color", "Words", "#8e8e98"), seg("out", "Save as", { png: "PNG", jpg: "JPEG", webp: "WebP" })]),
      M("grain", "Grain texture", "A see-through tile to lay over anything.", "noise", [pick("size", "Tile", { 256: "256 px", 128: "128 px", 512: "512 px" }), slide("strength", "Strength", 12, 1, 100, "%"), seg("kind", "Grain", { one: "One color", color: "Every color" }), color("color", "Color", "#ffffff", { when: is("kind", "one") })], again),
      M("calendar", "Calendar event", "An .ics file any calendar opens.", "calendar", [text("title", "Event", "Star party"), text("start", "Starts", "", { type: "datetime-local" }), num("length", "Minutes", 60, 1, 100000), text("where", "Where"), area("notes", "Notes", "", { rows: 2 }), pick("repeat", "Repeats", { "": "Never", DAILY: "Every day", WEEKLY: "Every week", MONTHLY: "Every month", YEARLY: "Every year" }, ""), pick("alarm", "Remind", { "": "No", 0: "At the start", 10: "10 minutes before", 60: "An hour before", 1440: "A day before" }, "")]),
      M("meta", "Page tags", "Title, preview and social tags for a site.", "meta", [text("title", "Title", "My page"), area("desc", "Description", "", { rows: 2 }), text("url", "Address"), text("image", "Preview picture"), color("color", "Theme color", "#0b0b0c")]),
    ] },
  ],
};
