// Finding names as fast as one can type. Every name is laid end to end in one long text, so that the browser's own text search
// runs over all of them at once, instead of tens of thousands of small comparisons for each letter typed.
const digit = c => c >= 48 && c <= 57;

export class Keys {
  text = '\n'; count = 0; room = 0; exact = new Map(); objects = new Map(); ids = new Map();
  /** Take in whatever was added to the list since the last time. */
  grow(index) {
    if (this.index !== index || this.count > index.length) { Object.assign(this, { index, text: '\n', count: 0, room: 0, exact: new Map(), objects: new Map(), ids: new Map() }); }
    const n = index.length; if (n === this.count) return this;
    if (n > this.room) { this.room = Math.ceil(n * 1.3); for (const [k, T] of [['at', Uint32Array], ['w', Float64Array], ['who', Uint32Array], ['hole', Uint8Array], ['score', Float64Array]]) { const a = new T(this.room + 1); if (this[k]) a.set(this[k].subarray(0, this.count)); this[k] = a; } this.hits = new Uint32Array(this.room); }
    const parts = []; let at = this.text.length;
    for (let i = this.count; i < n; i++) {
      const e = index[i]; this.at[i] = at; at += e.k.length + 1; parts.push(e.k); this.w[i] = e.w; this.hole[i] = e.obj.type === 'bh' ? 1 : 0;
      let id = this.objects.get(e.obj); if (id === undefined) this.objects.set(e.obj, id = this.objects.size); this.who[i] = id; if (e.obj.extra) { const l = e.obj.id.toLowerCase(), was = this.ids.get(l); if (was) was.push(i); else this.ids.set(l, [i]); }
      const same = this.exact.get(e.k); if (same) same.push(i); else this.exact.set(e.k, [i]);
    }
    this.text += parts.join('\n') + '\n'; this.at[n] = at; this.count = n; return this;
  }
  /** The first entry called exactly this, that also fits. */
  named(k, fits) { const l = this.exact.get(k); if (l) for (const i of l) if (fits(this.index[i])) return this.index[i]; return undefined; }
  begins(k) { return this.text.includes('\n' + k); }
  /** Which entry a spot in the text belongs to. from: one known to be before it. */
  entry(spot, from) { const A = this.at; let step = 1, lo = from; while (lo + step < this.count && A[lo + step] <= spot) { lo += step; step *= 2; } let hi = Math.min(this.count, lo + step); while (hi - lo > 1) { const m = lo + hi >> 1; if (A[m] <= spot) lo = m; else hi = m; } return lo; }
  /** The best few, as { obj, label, score }: whole names, beginnings of names, beginnings of words, anything else, then names holding every word. */
  find(n, limit, { star, whole }) {
    const T = this.text, A = this.at, W = this.w, H = this.hits, S = this.score, size = n.length, number = digit(n.charCodeAt(size - 1)); let c = 0;
    const hit = (i, base) => { const s = (star && this.hole[i] ? base + 60 : base) + W[i]; S[i] = s; H[c++] = i; };
    if (size < 3) { for (let p = T.indexOf('\n' + n), i = 0; p >= 0; p = T.indexOf('\n' + n, p + 1)) { i = this.entry(p + 1, i); hit(i, this.start(i, size, number)); } }
    else {
      const words = n.split(' '), wide = words.length > 1 && size > 6, seek = wide ? words.reduce((a, b) => b.length > a.length ? b : a) : n;
      for (let p = T.indexOf(seek), i = 0; p >= 0;) {
        i = this.entry(p, i); const a = A[i], b = A[i + 1], k = wide ? this.index[i].k : ''; let q = wide ? k.indexOf(n) : p, base = -1; if (wide && q >= 0) q += a;
        if (q < 0) { if (words.every(w => k.includes(w))) base = 22; }
        else if (q === a) base = this.start(i, size, number);
        else { base = 30; for (; q >= 0 && q < b; q = T.indexOf(n, q + 1)) if (T.charCodeAt(q - 1) === 32) { base = 45; break; } }
        if (base >= 0) hit(i, base); p = T.indexOf(seek, b - 1);
      }
    }
    for (const i of this.ids.get(whole) ?? []) if (this.has(i, c)) S[i] += 60;      // M87* is not M87
    return this.best(c, limit);
  }
  has(i, c) { let lo = 0, hi = c; while (lo < hi) { const m = lo + hi >> 1; if (this.hits[m] < i) lo = m + 1; else hi = m; } return lo < c && this.hits[lo] === i; }
  start(i, size, number) { const extra = this.at[i + 1] - 1 - this.at[i] - size; return extra ? (number && digit(this.text.charCodeAt(this.at[i] + size)) ? 40 : 70) - extra * 0.5 : 100; }
  /** The highest scores, one for each thing; of equals, the one listed first. */
  best(c, limit) {
    const H = this.hits, S = this.score, O = this.who; let floor = -Infinity, many = Math.min(c, limit * 6);
    // A small sorted heap of scores tells which ones are worth looking at.
    if (c > many) { const top = new Float64Array(many).fill(-Infinity); for (let j = 0; j < c; j++) { const s = S[H[j]]; if (s <= top[0]) continue; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= many) break; if (k + 1 < many && top[k + 1] < top[k]) k++; if (top[k] >= s) break; top[i] = top[k]; i = k; } top[i] = s; } floor = top[0]; }
    for (;;) {
      const got = new Map(); for (let j = 0; j < c; j++) { const i = H[j], s = S[i]; if (s < floor) continue; const was = got.get(O[i]); if (was === undefined || S[was] < s) got.set(O[i], i); }
      if (got.size < limit && floor > -Infinity) { floor = -Infinity; continue; }
      const first = new Map(), list = [...got.values()], tie = list.length > 1; if (tie) for (let j = 0; j < c; j++) { const o = O[H[j]]; if (got.has(o) && !first.has(o)) { first.set(o, j); if (first.size === got.size) break; } }
      return list.sort((a, b) => S[b] - S[a] || first.get(O[a]) - first.get(O[b])).slice(0, limit).map(i => ({ obj: this.index[i].obj, label: this.index[i].label, score: S[i] }));
    }
  }
}
