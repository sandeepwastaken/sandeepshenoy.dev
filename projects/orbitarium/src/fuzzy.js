// Fuzzy search: names that nearly match, best first. A typed word may be cut short, misspelled, or have letters
// missing or swapped. Every different word in the catalogue is compared once, so tens of thousands of names take a moment.

// Slips no spelling rule would catch.
const NICKNAMES = { beetlejuice: 'betelgeuse', 'beetle juice': 'betelgeuse', 'north star': 'polaris', 'pole star': 'polaris', 'dog star': 'sirius', 'morning star': 'venus', 'evening star': 'venus', 'red planet': 'mars', 'seven sisters': 'pleiades', 'big dipper': 'ursa major', 'little dipper': 'ursa minor', 'milky way center': 'sagittarius a', 'milky way centre': 'sagittarius a' };
const bits = w => { let b = 0; for (let i = 0; i < w.length; i++) b |= 1 << (w.charCodeAt(i) % 31); return b; };
const ones = b => { let n = 0; while (b) { b &= b - 1; n++; } return n; };
// Kepler-22b, Kepler 22 b and kepler22 b are all one name.
const split = k => k.replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, '$1$2 ').split(/[ -]+/).filter(Boolean);
const slips = n => n < 4 ? 0 : n < 6 ? 1 : n < 9 ? 2 : 3;

/** Fewest slips that turn a into b, or into the beginning of b. A slip is a wrong, missing, extra or swapped letter. */
function distance(a, b, most, whole) {
  const m = Math.min(b.length, a.length + most); let p2 = null, p = Array.from({ length: m + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let low = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(p[j] + 1, row[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      row[j] = v; if (v < low) low = v;
    }
    if (low > most) return 99; p2 = p; p = row;
  }
  return whole ? m === b.length ? p[m] : 99 : Math.min(...p);
}

export class Fuzzy {
  constructor(index, norm) {
    this.norm = norm; this.size = index.length; this.entries = []; this.words = new Map(); this.joined = new Map();
    for (const e of index) {
      if (e.w < -5.5 || /^hip \d/.test(e.k)) continue;              // bare catalogue numbers are not things one misspells
      const id = this.entries.push(e) - 1, words = split(e.k);
      for (const w of new Set(words)) this.put(this.words, w, id);
      if (words.length > 1) this.put(this.joined, words.join(''), id);
    }
  }
  put(map, w, id) { const x = map.get(w); if (x) x.ids.push(id); else map.set(w, { bits: bits(w), ids: [id] }); }
  /** How well a typed word fits each word of the catalogue, 0 to 1. */
  fits(q, map, whole) {
    const out = new Map(), number = /\d/.test(q), most = number ? 0 : slips(q.length), b = bits(q);
    for (const [w, x] of map) {
      let s = 0;
      if (w === q) s = 1;
      else if (w.startsWith(q)) s = number ? 0.45 : 0.94 - 0.012 * Math.min(12, w.length - q.length);
      else if (most && w.length >= q.length - most && !(whole && w.length > q.length + most) && ones(b & ~x.bits) <= most) {
        const full = distance(q, w, most, true), part = whole ? 99 : distance(q, w, Math.min(most, q.length > 5 ? 2 : 1), false), d = Math.min(full, part + 0.6);
        if (d <= most + 0.6) s = 0.92 - d / q.length * 1.25 - (w[0] === q[0] ? 0 : 0.1);
      }
      if (s > 0.3) out.set(x, s);
    }
    return out;
  }
  /** Best first: { obj, label, quality (0 to 1) }. */
  search(text, limit = 8) {
    let q = this.norm(text); q = NICKNAMES[q] ?? q; if (q.length < 3) return [];
    const words = split(q).slice(0, 5), total = words.reduce((a, w) => a + w.length, 0), sum = new Map();
    words.forEach((w, i) => { const best = new Map(); for (const [x, s] of this.fits(w, this.words)) for (const id of x.ids) if (!(best.get(id) >= s)) best.set(id, s); for (const [id, s] of best) sum.set(id, (sum.get(id) ?? 0) + s * w.length * (i ? 1 : 1.15)); });
    const span = total + words[0].length * 0.15; for (const [id, v] of sum) sum.set(id, v / span);
    const whole = words.join(''); if (whole.length > 4 && !/\d/.test(whole)) for (const map of words.length > 1 ? [this.joined, this.words] : [this.joined]) for (const [x, s] of this.fits(whole, map, true)) for (const id of x.ids) if (!(sum.get(id) >= s)) sum.set(id, s);
    const seen = new Map();
    for (const [id, quality] of sum) {
      const e = this.entries[id]; if (quality < 0.5) continue;
      // Of names that fit equally well, the shorter and the more famous comes first.
      const score = quality * 100 + e.w * 0.55 - Math.max(0, e.k.length - q.length) * 0.35, was = seen.get(e.obj);
      if (!was || was.score < score) seen.set(e.obj, { obj: e.obj, label: e.label, quality, score });
    }
    const out = [...seen.values()].sort((a, b) => b.score - a.score), top = out[0]?.score ?? 0;
    return out.filter(x => x.score > top - 38).slice(0, limit);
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
