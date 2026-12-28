// The finder's face: kinds of things, filters to stack, sliders, and what fits them.
import { flip, follow, ruleOf } from './rule.js?v=60f94259f5';
import { Finder, Hunt, Helpers, THINGS, blank } from './finder.js?v=0bc97dd30b';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export class Explorer {
  /** els: { root, list (the hand-picked places) }. go(object): fly there. far(pc): a distance in words. ready(): the catalogues, once loaded. */
  constructor({ cat, ours, els, go, far, ready, at }) {
    Object.assign(this, { els, go, far, ready, finder: Object.assign(new Finder(cat, ours), { at }), state: null, want: 10, hunt: null, helpers: new Helpers() });
    els.root.innerHTML = `<button type="button" class="btn finder__any" data-any><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3.5c5 0 6 10 11 10H20M4 17h3.5c1.6 0 2.8-1 3.7-2.4M13.4 9.2C14.6 7.8 16 7 18.5 7H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/></svg><span>Take me somewhere random</span></button>
      <p class="sheet__k" id="findTitle">Or search for</p><div class="chips" role="group" aria-labelledby="findTitle" data-things>${THINGS.map(t => `<button type="button" data-thing="${t.key}" aria-pressed="false"><i style="--k:${t.color}"></i>${t.name}</button>`).join('')}</div>
      <div class="filters" hidden></div><div class="found" hidden><div class="found__top"><div class="rule" hidden></div><p role="status"></p><button type="button" class="found__clear" data-see>See them</button><button type="button" class="found__clear" data-clear>Clear</button></div><div class="found__list"></div><div class="found__end"><button type="button" class="btn" data-any>Random match</button><button type="button" class="btn" data-more>Show more</button></div></div>`;
    const q = s => els.root.querySelector(s); Object.assign(this, { filters: q('.filters'), found: q('.found'), status: q('.found p'), rows: q('.found__list'), more: q('[data-more]'), clear: q('[data-clear]') });
    // The count stays in view under the filters; its button goes once the results themselves are on screen.
    this.see = q('[data-see]'); new IntersectionObserver(([x]) => { this.see.classList.toggle('gone', x.isIntersecting); }, { rootMargin: '0px 0px -90px 0px' }).observe(q('.found__list'));
    els.root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if ('gap' in d) { flip(this.thing, this.state, +d.gap); this.spell(+d.gap); this.look(); } else if (d.thing) this.show(this.state?.thing === d.thing ? null : blank(d.thing));
      else if (d.k) {      // once: it must. Twice: it must not. Three times: either will do.
        const on = this.state.on[d.g] ??= [], off = (this.state.off ??= {})[d.g] ??= [], i = on.indexOf(d.k), j = off.indexOf(d.k); if (i >= 0) { on.splice(i, 1); off.push(d.k); } else if (j >= 0) off.splice(j, 1); else on.push(d.k); const how = i < 0 && j < 0 ? 1 : i >= 0 ? -1 : 0; follow(this.thing, this.state, d.g, d.k, how); this.press(b, how); this.spell(); this.look(); }
      else if ('any' in d) this.any(b); else if ('more' in d) { this.want += 10; this.hunt.want = this.want; this.work(); }
      else if ('see' in d) this.rows.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); else if ('clear' in d) this.show(blank(this.state.thing)); else if (d.n) { const x = this.laid?.[+d.n]; if (x) this.go(x.go()); }
    });
    this.filters.addEventListener('input', e => {
      const box = e.target.closest('.slide'); if (!box) return; const sl = this.thing.sliders.find(s => s.id === box.dataset.s), [a, b] = [...box.querySelectorAll('input')], step = 1 / a.max;
      if (+a.value > +b.value) { if (e.target === a) a.value = b.value; else b.value = a.value; }
      const r = [a.value * step, b.value * step]; if (r[0] <= 0 && r[1] >= 1) delete this.state.range[sl.id]; else this.state.range[sl.id] = r; this.mark(box, sl); this.look(140);
    });
  }
  get thing() { return THINGS.find(t => t.key === this.state?.thing); }
  /** 1: wanted, −1: unwanted, 0: neither. */
  press(b, how) { b.setAttribute('aria-pressed', String(how > 0)); b.classList.toggle('not', how < 0); b.setAttribute('aria-label', `${how < 0 ? 'Not ' : ''}${b.textContent}`); }
  mark(box, sl) {
    const [a, b] = this.state.range[sl.id] ?? [0, 1], say = Finder.span(sl, [a, b]); box.style.setProperty('--a', a); box.style.setProperty('--b', b); box.querySelector('output').textContent = say; box.classList.toggle('set', say !== 'any');
    box.querySelectorAll('input').forEach((el, i) => { el.value = Math.round([a, b][i] * el.max); el.setAttribute('aria-valuetext', String(sl.text(sl.at([a, b][i])))); el.style.zIndex = i === 0 && a > 0.5 ? 2 : 1; });
  }
  /** Lay out a set of filters; null goes back to the hand-picked places. */
  show(state) {
    if (state && !this.waited) this.ready().then(() => this.finder.warm()); this.state = state; this.els.root.querySelectorAll('[data-thing]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.thing === state?.thing))); this.els.list.hidden = !!state; this.filters.hidden = this.found.hidden = !state;
    if (!state) { this.hunt = null; clearTimeout(this.timer); return; } const t = this.thing;
    this.filters.innerHTML = t.groups.map(g => `<fieldset><legend${g.name ? '' : ' class="gone"'}>${g.name || 'Also'}</legend><div class="chips chips--small">${g.items.map(([k, name]) => `<button type="button" data-g="${g.id}" data-k="${k}" aria-pressed="${!!state.on[g.id]?.includes(k)}"${state.off?.[g.id]?.includes(k) ? ` class="not" aria-label="Not ${name}"` : ''}>${name}</button>`).join('')}</div></fieldset>`).join('') + '<p class="filters__tip">Tap a filter twice to rule it out. With two or more, tap “and” or “or” below to switch it.</p>'
      + `<div class="slides">${t.sliders.map(s => { const n = s.steps ?? 100; return `<div class="slide" data-s="${s.id}" role="group" aria-label="${s.name}"><span>${s.name}</span><output></output><div><input type="range" min="0" max="${n}" step="1" aria-label="${s.name}, least"><input type="range" min="0" max="${n}" step="1" aria-label="${s.name}, most"></div></div>`; }).join('')}</div>`;
    this.filters.querySelectorAll('.slide').forEach(b => this.mark(b, t.sliders.find(s => s.id === b.dataset.s))); this.spell(); this.look();
  }
  /** The filters as one sentence, whose ANDs and ORs can be tapped. */
  spell(at = -1) {
    const box = this.found.querySelector('.rule'), t = this.thing, l = ruleOf(t, this.state); box.hidden = l.flat().length < 2; let n = 0; const name = p => `<b${p.no ? ' class="not"' : ''}>${p.no ? 'not ' : ''}${esc(t.groups.find(g => g.id === p.g).items.find(i => i[0] === p.k)[1])}</b>`, word = w => `<button type="button" data-gap="${n++}" class="${w}" aria-label="${w}, tap for ${w === 'or' ? 'and' : 'or'}">${w}</button>`;
    box.innerHTML = l.map((c, i) => `${i ? word('and') : ''}<span${c.length > 1 && l.length > 1 ? ' class="any"' : ''}>${c.map((p, j) => (j ? word('or') : '') + name(p)).join('')}</span>`).join(''); if (at >= 0) box.querySelector(`[data-gap="${at}"]`)?.focus({ preventScroll: true });
  }
  look(wait = 0) {
    clearTimeout(this.timer); this.want = 10; this.hunt = null; this.laid = []; this.shown = ''; this.rows.textContent = ''; this.status.textContent = this.waited ? 'Searching…' : 'Loading the catalogues…'; this.see.hidden = this.more.hidden = this.els.root.querySelector('.found__end [data-any]').hidden = true;      // what fitted the old filters says nothing about the new ones
    this.clear.hidden = !Object.values(this.state.on).some(v => v.length) && !Object.values(this.state.off ?? {}).some(v => v.length) && !Object.keys(this.state.range).length;
    const never = Finder.cannot(this.state); if (never) { this.status.textContent = never; return; }
    this.timer = setTimeout(async () => { const mine = this.state; this.hunt = null; if (!this.waited) { this.status.textContent = 'Loading the catalogues…'; await this.ready(); this.waited = true; this.finder.warm(); if (this.state !== mine) return; } this.hunt = new Hunt(this.finder, this.state, this.want, this.helpers); this.shown = ''; this.work(); }, wait);
  }
  /** Look for a few milliseconds each frame, so that nothing else stutters. */
  work() {
    const h = this.hunt; if (!h || this.working) return; this.working = true; const began = performance.now(); let told = 0;
    const turn = now => {
      if (this.hunt !== h) { this.working = false; this.work(); return; }
      const open = this.els.root.offsetParent !== null; if (open) h.step(h.far ? h.list.length < 3 ? 12 : 7 : 20);      // the catalogues first, and quickly: someone is waiting
      if (now - told > 160 || !h.busy) { told = now; this.tell(); }
      if (h.busy && open && performance.now() - began < 45000) requestAnimationFrame(turn); else { this.working = false; this.tell(true); }
    }; requestAnimationFrame(turn);
  }
  tell(end = false) {
    const h = this.hunt; if (!h) return; const l = h.list.slice(0, this.want), n = h.known.length, seen = h.seen.toLocaleString('en-US'), { thing, on } = this.state, ends = l => l?.some(k => k === 'hole' || k === 'neutron'), what = thing === 'hole' ? 'unlisted holes' : thing === 'event' ? 'unlisted places' : thing === 'neutron' ? 'unlisted neutron stars' : ends(on.with) ? 'unlisted dead stars' : on.sun?.length === 1 && on.sun[0] === 'hole' ? 'unlisted black holes' : 'unlisted stars';
    this.status.textContent = h.mixed && l.length ? `The nearest ${l.length === 1 ? 'one' : l.length}, listed and imagined` : !h.far && !h.done ? `Searching the catalogues…${n ? ` ${n.toLocaleString('en-US')} so far` : ''}` : h.busy && !end ? `${n ? `${n} listed. ` : ''}Searching past the catalogues: ${seen} ${what} so far` : !l.length ? end && h.busy ? `Nothing yet among ${seen} ${what}. It may be very rare.` : 'Nothing fits. Try fewer filters.' : h.grown.length && h.seen > 40 ? `${n ? `${n} listed, then ` : ''}${n ? 'about' : 'About'} 1 in ${Math.max(1, +(h.seen / h.grown.length).toPrecision(2)).toLocaleString('en-US')} ${what} ${this.state.thing === 'world' ? 'has one' : 'fits'}` : `${n.toLocaleString('en-US')} found, nearest first`;
    this.see.hidden = !l.length; const key = l.map(x => x.name).join(); if (key !== this.shown) { this.shown = key; this.laid = l; this.rows.innerHTML = l.map((x, i) => `<button type="button" data-n="${i}"><b>${esc(x.name)}</b><span>${x.near ?? this.far(x.pc)}</span><span>${esc(x.about)}</span></button>`).join(''); }
    this.more.hidden = !l.length && !(end && h.busy); this.more.textContent = l.length ? 'Show more' : 'Keep looking'; if (h.done && h.list.length <= this.want) this.more.hidden = true; this.els.root.querySelector('.found__end [data-any]').hidden = !l.length;
  }
  /** One at random: among everything that fits, or, with nothing chosen, any kind of thing at all. */
  async any(button) {
    button?.setAttribute('aria-busy', 'true');
    try {
      if (!this.state && this.anywhere) return void await this.anywhere();
      await this.ready(); const kinds = ['world', 'world', 'star', 'star', 'hole', 'quasar', 'neutron', 'galaxy', 'nebula', 'cluster', 'event'], state = this.state ?? blank(kinds[Math.floor(Math.random() * kinds.length)]);
      // As likely as not, one nobody has listed.
      const f = this.finder, was = [f.from, f.fromHole]; f.from = Math.floor(Math.random() * 1.3e11); f.fromHole = Math.floor(Math.random() * 3.4e10); const h = new Hunt(f, state, 6, this.helpers), until = performance.now() + 2600; while (!h.done && performance.now() < until && h.grown.length < 6 && (h.want = h.known.length + 6)) { h.step(8); await new Promise(r => requestAnimationFrame(r)); } [f.from, f.fromHole] = was;
      const pool = h.grown.length && (!h.known.length || Math.random() < 0.5) ? h.grown : h.known, x = pool[Math.floor(Math.random() * pool.length)]; if (!x) return; if (x.name === this.last && pool.length > 1) return this.any(button); this.last = x.name; this.go(x.go(), x);
    } finally { button?.removeAttribute('aria-busy'); }
  }
}
export { Finder };
