// The bar that lets time run. Everything stands still, as in a photograph, until it is pressed.
import { Ages, members } from './ages.js?v=6e0297f2a8';
const $ = id => document.getElementById(id), big = (n, d = 3) => +n.toPrecision(d) >= 1000 ? (+n.toPrecision(d)).toLocaleString('en-US') : String(+n.toPrecision(d));
const years = y => y < 2 / 365 ? `${big(y * 8766, 2)} hours` : y < 1.5 ? `${big(y * 365.25, 2)} days` : y < 1e6 ? `${big(y, y < 100 ? 2 : y < 1e4 ? 4 : 3)} years` : `${big(y / 1e6, 3)} million years`;
const span = s => s < 1e-3 ? `${big(s * 1e6, 2)} microseconds` : s < 1 ? `${big(s * 1e3, 2)} milliseconds` : s < 100 ? `${big(s, 2)} seconds` : s < 6000 ? `${big(s / 60, 2)} minutes` : s < 172800 ? `${big(s / 3600, 2)} hours` : years(s / 3.15576e7);

export class Era {
  /** app: { roam, visit(o), fly(o), select(o), toast(text), title(o), objOf(system, body), time() } */
  constructor(app) {
    this.app = app; this.sim = null; this.playing = false; this.rate = 100; this.wreck = null; const on = (id, f) => $(id).addEventListener('click', f);
    on('ageGo', () => this.press()); on('ageAgain', () => { const s = this.stage(); if (s) { s.again(); s.playing = true; } }); on('ageOn', () => this.goOn()); on('ageBack', () => this.end()); $('ageRate').addEventListener('change', e => { this.rate = +e.target.value; this.real = Math.max(this.real ?? 0, Math.min(this.rate, 2000)); this.playing = true; });
  }
  /** What the button on a thing's card should say, if anything. */
  offer(o, visit) {
    if (visit?.open?.bang) return this.stage(o)?.playing ? '' : 'Let it happen'; const s = visit?.system; if (!s || s.hole || this.sim?.system === s || visit.open.body?.craft || visit.open.body?.el) return ''; return members(s).length > 1 ? 'Let ages pass' : '';
  }
  /** The crash being watched, if there is one. */
  stage(o = this.app.roam()?.pivot) { const f = this.app.roam()?.focus; return o?.bang && f?.o === o && f.scene.again ? f.scene : null; }
  start(o) {
    if (o.bang) { const s = this.stage(o); if (s) s.playing = true; else { this.eager = o; this.app.fly(o); } return; }
    const s = this.app.visit(o)?.system; if (!s) return; this.end(); s.update(this.app.time()); this.sim = new Ages(s, this.app.time()); this.home = o; this.playing = true; this.rate = +$('ageRate').value || 100; this.real = this.rate; this.frame(o, s); this.app.changed();
  }
  /** Stand back far enough to see the orbits, a little above them. */
  frame(o, s) {
    const roam = this.app.roam(), star = this.app.starOf(o), a = this.sim.list.map(x => Math.hypot(...x.x)).sort((p, q) => p - q), wide = Math.min(a.at(-1), a[Math.floor(a.length / 2)] * 4) * 1.495978707e8; this.app.fly(star, 3600); const f = roam.flight; if (!f) return;
    const z = this.sim.list[0].b.pole, up = s.name === 'Sun' ? [0, -0.398, 0.917] : this.sim.orbit(this.sim.list[0])?.z ?? z, k = Math.sign(up[0] * f.n[0] + up[1] * f.n[1] + up[2] * f.n[2]) || 1, c = (up[0] * f.n[0] + up[1] * f.n[1] + up[2] * f.n[2]), flat = f.n.map((v, i) => v - up[i] * c), l = Math.hypot(...flat) || 1; f.n1 = up.map((v, i) => v * k * 0.62 + flat[i] / l * 0.785); f.to = Math.log(wide * 2.9 * Math.max(1, Math.min(1.9, innerHeight / innerWidth)));
  }
  press() { const s = this.stage(); if (s) { if (s.over) s.again(); s.playing = !s.playing || !!s.over; s.over = false; } else this.playing = !this.playing; }
  end() { const s = this.sim; if (!s) return; const was = this.wreck; this.sim = this.wreck = null; this.playing = false; s.end(); if (was && this.home) this.app.fly(this.home); this.app.changed(); }
  /** Leave the wreck and carry on with what is left. */
  goOn() { const w = this.wreck, s = this.sim; if (!w || !s) return; this.wreck = null; const b = s.join(w.news), o = this.app.objOf(s.system, b); this.playing = false; if (o) { this.home = o; this.app.fly(o); } this.app.changed(); }
  news(n) {
    if (!n) return; const s = this.sim, name = b => b.short && b.short.length < 3 ? `planet ${b.short}` : b.short ?? b.name, after = `after ${years(n.t)}`, cap = t => t[0].toUpperCase() + t.slice(1);
    if (n.how === 'met') {
      this.playing = false; const spot = { S: this.app.roam().place(s.system.owner ?? this.home).S, k: n.at }, A = n.a.b, B = n.b.b, title = `${A.name} and ${B.short ?? B.name}`; const d = Math.hypot(...spot.S) || 1e-9;
      const sun = [s.system.star.km, Math.hypot(...n.at) / 1.495978707e8, s.system.star.T ?? 5772], tone = b => b.bands ? b.bands[0] : b.crust ? b.crust.tone : b.tint ?? [0.3, 0.3, 0.3];
      const o = { kind: 'dso', id: title, name: '', type: 'bang', typeName: 'Two worlds about to collide', what: 'worlds', extra: true, quiet: true, also: [], alt: '', dim: '', mag: null, seed: (A.seed ?? 5) + (B.seed ?? 7), v: spot.S.map(v => v / d), ra: 0, dec: 0, spot, deep: { pc: d, r: 1e-9 }, bang: { ...n.clash, tones: [tone(A), tone(B)], sun, sunward: n.at.map(v => -v / Math.hypot(...n.at)) }, wonder: { lead: `Their orbits have crossed, ${years(n.t)} from now.`, more: [], made: 'Nobody decided this. Every planet here pulls on every other, and followed step by step, these two met. Another run would end another way.' } };
      this.wreck = { news: n, o }; this.app.toast(`${cap(name(A))} and ${name(B)} are about to collide, ${after}.`); this.app.fly(o, 3600);
    } else { this.app.toast(n.how === 'fell' ? `${cap(name(n.body))} has fallen into its star, ${after}.` : `${cap(name(n.body))} was thrown out into the dark, ${after}.`); if (this.home?.body === n.body) { const o = this.app.starOf(this.home); if (o) { this.home = o; this.app.fly(o); } } if (s.list.length < 2) this.playing = false; this.app.changed(); }
  }
  step(dt) {
    const roam = this.app.roam(), bar = $('ages'), stage = this.stage(), sim = this.sim;
    if (this.eager && roam?.pivot === this.eager && stage?.ready) { stage.playing = true; this.eager = null; }
    if (sim && this.playing && !this.wreck && !roam?.flight) { const { went, news } = sim.run(this.rate * Math.min(dt, 0.1), Math.min(9, 5 + dt * 60)); this.real = (this.real ?? 0) * 0.95 + went / Math.max(dt, 0.004) * 0.05; this.news(news); }
    // Whoever flies off to other stars leaves these to themselves.
    if (sim && !this.wreck && !roam?.flight && roam?.focus && roam.focus.visit.system !== sim.system && !roam.focus.leaving) { this.away = (this.away ?? 0) + dt; if (this.away > 3) this.end(); } else this.away = 0;
    const show = !!(stage || this.sim); if (bar.hidden === show) { bar.hidden = !show; document.body.classList.toggle('aging', show); } if (!show) return;
    const now = performance.now(); if (now - (this.told ?? 0) < 90) return; this.told = now; const run = stage ? stage.playing && !stage.over : this.playing;
    $('ageGo').setAttribute('aria-label', run ? 'Pause' : 'Let it run'); $('ageGo').classList.toggle('on', run); $('ageAgain').hidden = !stage || !(stage.t > 0); $('ageOn').hidden = !this.wreck || !(stage?.t > 0); $('ageRate').parentNode.hidden = !!this.wreck || !!stage || !sim; $('ageBack').hidden = !sim;
    const [a, b] = stage ? this.tell(stage) : this.wreck ? ['On the way to the crash', years(sim.t) + ' from now'] : [sim.t > 0 ? `${years(sim.t)} from now` : 'Today', !this.playing ? 'time stands still' : this.rate > this.real * 1.6 && sim.t > 0 ? `${big(Math.max(1, this.real), 2)} years a second, as fast as this computer can` : `${sim.list.length} planets, all pulling on each other`]; if ($('ageAt').textContent !== a) $('ageAt').textContent = a; if ($('ageSay').textContent !== b) $('ageSay').textContent = b;
  }
  tell(s) { const o = this.app.roam().pivot, B = o.bang, unit = B.what === 'holes' ? B.mass * 4.9255e-6 : Math.sqrt((B.km * 1e3) ** 3 / (6.6743e-11 * B.mass * (B.what === 'worlds' ? 5.972e24 : 1.989e30))), done = s.met >= 0 || s.live && s.t > 0; if (!(s.t > 0)) return ['Held still', B.what === 'holes' ? `${span(s.toGo * unit)} before they are one` : 'just before they touch']; if (B.what === 'holes') return s.met >= 0 ? ['One black hole', `${big(B.mass * 4 * B.m * (1 - B.m) * 0.05, 2)} Suns’ worth went out as waves`] : [`${span(s.toGo * unit)} to go`, `${big(s.pace_ * 299792, 2)} km/s, waves drawn far stronger than they are`]; return done ? [`${span((s.t - s.hitAt) * unit)} after they touched`, s.stars ? 'gas thrown out carries off the spin' : s.gassy ? 'the glow is gas, hotter than a star’s face' : 'the glow is molten rock'] : ['Falling together', 'last moments apart']; }
}
