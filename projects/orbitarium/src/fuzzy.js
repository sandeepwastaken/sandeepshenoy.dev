// Fuzzy search: names that nearly match, best first. A typed word may be cut short, misspelled, or have letters
// missing or swapped. Every different word in the catalogue is compared once, so tens of thousands of names take a moment.

// Slips no spelling rule would catch.
const NICKNAMES = { beetlejuice: 'betelgeuse', 'beetle juice': 'betelgeuse', 'north star': 'polaris', 'pole star': 'polaris', 'dog star': 'sirius', 'morning star': 'venus', 'evening star': 'venus', 'red planet': 'mars', 'seven sisters': 'pleiades', 'big dipper': 'ursa major', 'little dipper': 'ursa minor', 'milky way center': 'sagittarius a', 'milky way centre': 'sagittarius a' };
const bits = w => { let b = 0; for (let i = 0; i < w.length; i++) b |= 1 << (w.charCodeAt(i) % 31); return b; };
const ones = b => { let n = 0; while (b) { b &= b - 1; n++; } return n; };
// Kepler-22b, Kepler 22 b and kepler22 b are all one name.
const split = k => k.replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, '$1$2 ').split(/[ -]+/).filter(Boolean);
const slips = n => n < 4 ? 0 : n < 6 ? 1 : n < 9 ? 2 : 3;

// Rows of the comparison, kept from one word to the next.
let R0 = new Uint8Array(96), R1 = new Uint8Array(96), R2 = new Uint8Array(96); const full = { d: 99, part: 99 };
/** Fewest slips that turn a into b (d), or into the beginning of b (part). A slip is a wrong, missing, extra or swapped letter. Only what can still come to `most` or fewer is worked out. */
function distance(a, b, most) {
  const n = a.length, m = Math.min(b.length, n + most); full.d = full.part = 99; if (m > 90 || n > 90) return full; let p2 = R0, p = R1, row = R2; for (let j = 0; j <= m; j++) p[j] = j; p[m + 1] = 99;
  for (let i = 1; i <= n; i++) {
    const from = Math.max(1, i - most), to = Math.min(m, i + most), c = a.charCodeAt(i - 1), c1 = i > 1 ? a.charCodeAt(i - 2) : -1; let low = row[from - 1] = from === 1 ? i : 99; if (from > to) return full;
    for (let j = from; j <= to; j++) {
      const e = b.charCodeAt(j - 1); let v = p[j - 1] + (c === e ? 0 : 1); if (p[j] + 1 < v) v = p[j] + 1; if (row[j - 1] + 1 < v) v = row[j - 1] + 1;
      if (j > 1 && i > 1 && c1 === e && c === b.charCodeAt(j - 2) && p2[j - 2] + 1 < v) v = p2[j - 2] + 1;
      row[j] = v; if (v < low) low = v;
    }
    if (to < m + 1) row[to + 1] = 99; if (low > most) return full; const t = p2; p2 = p; p = row; row = t;
  }
  if (m === b.length && m >= n - most) full.d = p[m]; for (let j = Math.max(0, n - most); j <= m; j++) if (p[j] < full.part) full.part = p[j]; return full;
}

/** The different words of the catalogue, each with the names it is found in. */
class Words {
  at = new Map(); list = []; ids = []; bits = new Int32Array(1024);
  put(w, id) { const i = this.at.get(w); if (i !== undefined) { this.ids[i].push(id); return; } const n = this.list.length; if (n === this.bits.length) { const b = new Int32Array(n * 2); b.set(this.bits); this.bits = b; } this.bits[n] = bits(w); this.at.set(w, n); this.list.push(w); this.ids.push([id]); }
}

export class Fuzzy {
  size = 0; entries = []; words = new Words(); joined = new Words(); kept = new Map();
  constructor(norm) { this.norm = norm; }
  /** Take in what was added to the list, for as long as there is time. True once all of it is in. */
  grow(index, until = Infinity) {
    if (this.index !== index || this.size > index.length) { this.index = index; this.size = 0; this.entries = []; this.words = new Words(); this.joined = new Words(); this.kept.clear(); }
    if (this.size === index.length) return true; this.kept.clear();
    while (this.size < index.length) {
      if ((this.size & 255) === 0 && this.size && performance.now() > until) { if (this.pause !== this.size) { this.pause = this.size; return false; } }
      const e = index[this.size++]; if (e.w < -5.5 || e.k.startsWith('hip ') && /^hip \d/.test(e.k)) continue;              // bare catalogue numbers are not things one misspells
      const id = this.entries.push(e) - 1, words = split(e.k); for (let i = 0; i < words.length; i++) if (words.indexOf(words[i]) === i) this.words.put(words[i], id);
      if (words.length > 1) this.joined.put(words.join(''), id);
    }
    this.sum = new Float64Array(this.entries.length); this.word = new Float64Array(this.entries.length); return true;
  }
  /** How well a typed word fits each word of the catalogue, 0 to 1: [which, how well, which, how well, ...]. */
  fits(q, from, whole) {
    const key = (whole ? from === this.joined ? '+' : '=' : '-') + q, was = this.kept.get(key); if (was) return was;
    const out = [], number = /\d/.test(q), most = number ? 0 : slips(q.length), b = bits(q), n = q.length, B = from.bits, L = from.list, near = Math.min(most, n > 5 ? 2 : 1);
    for (let i = 0, end = L.length; i < end; i++) {
      const miss = b & ~B[i]; if (miss !== 0 && (most === 0 || ones(miss) > most)) continue; const w = L[i]; let s = 0;
      if (miss === 0 && w.startsWith(q)) s = w.length === n ? 1 : number ? 0.45 : 0.94 - 0.012 * Math.min(12, w.length - n);
      else if (most && w.length >= n - most && !(whole && w.length > n + most)) {
        const x = distance(q, w, most), part = whole || x.part > near ? 99 : x.part, d = Math.min(x.d, part + 0.6);
        if (d <= most + 0.6) s = 0.92 - d / n * 1.25 - (w[0] === q[0] ? 0 : 0.1);
      }
      if (s > 0.3) out.push(i, s);
    }
    if (this.kept.size > 60) this.kept.delete(this.kept.keys().next().value); this.kept.set(key, out); return out;
  }
  /** Best first: { obj, label, quality (0 to 1) }. */
  search(text, limit = 8) {
    let q = this.norm(text); q = NICKNAMES[q] ?? q; if (q.length < 3) return [];
    const words = split(q).slice(0, 5), total = words.reduce((a, w) => a + w.length, 0), sum = this.sum, best = this.word, met = [];
    words.forEach((w, i) => {
      const fit = this.fits(w, this.words), had = []; for (let j = 0; j < fit.length; j += 2) { const s = fit[j + 1]; for (const id of this.words.ids[fit[j]]) { if (best[id] === 0) had.push(id); if (s > best[id]) best[id] = s; } }
      for (const id of had) { if (sum[id] === 0) met.push(id); sum[id] += best[id] * w.length * (i ? 1 : 1.15); best[id] = 0; }
    });
    const span = total + words[0].length * 0.15; for (const id of met) sum[id] /= span;
    const whole = words.join(''); if (whole.length > 4 && !/\d/.test(whole)) for (const from of words.length > 1 ? [this.joined, this.words] : [this.joined]) { const fit = this.fits(whole, from, true); for (let j = 0; j < fit.length; j += 2) for (const id of from.ids[fit[j]]) { if (sum[id] === 0) met.push(id); if (fit[j + 1] > sum[id]) sum[id] = fit[j + 1]; } }
    const seen = new Map(); let top = -Infinity;
    for (const id of met) {
      const quality = sum[id]; sum[id] = 0; if (quality < 0.5) continue; const e = this.entries[id];
      // Of names that fit equally well, the shorter and the more famous comes first.
      const score = quality * 100 + e.w * 0.55 - Math.max(0, e.k.length - q.length) * 0.35, was = seen.get(e.obj); if (score > top) top = score;
      if (!was) seen.set(e.obj, { obj: e.obj, label: e.label, quality, score }); else if (was.score < score) { was.label = e.label; was.quality = quality; was.score = score; }
    }
    const out = []; for (const x of seen.values()) if (x.score > top - 38) out.push(x); return out.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

/** The letters of a label that were typed, as [text, matched] runs. */
export function matched(label, text) {
  const low = label.toLowerCase(), on = new Uint8Array(label.length);
  for (const q of text.toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean)) {
    const at = low.search(new RegExp('(?<![\\p{L}\\d])' + q, 'u')), mid = at >= 0 ? at : q.length > 2 ? low.indexOf(q) : -1;
    if (mid >= 0) { on.fill(1, mid, mid + q.length); continue; }
    if (q.length < 4) continue;
    // Not there letter for letter: mark what the closest word shares with it, in order.
    let best = null; for (const m of low.matchAll(/[\p{L}\d]+/gu)) { const hits = []; let i = 0; for (let j = 0; j < m[0].length && i < q.length; j++) { const k = q.indexOf(m[0][j], i); if (k >= 0 && k - i < 2) { hits.push(m.index + j); i = k + 1; } } if (hits.length > (best?.length ?? 0)) best = hits; }
    if (best && best.length >= q.length * 0.5) for (const i of best) on[i] = 1;
  }
  const out = []; for (let i = 0; i < label.length; i++) { const l = out.at(-1); if (l && l[1] === !!on[i]) l[0] += label[i]; else out.push([label[i], !!on[i]]); }
  return out;
}
