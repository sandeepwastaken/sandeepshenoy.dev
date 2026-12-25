// A place as a link. What is written down is what one would have to know to stand there again: which universe, what the camera
// keeps to, how far off it hangs, which way it looks, and when. Short enough to read, exact enough to come back to the same view.
import { unit, cross } from './engine.js?v=6b659f4db9';
import { PC_KM } from './physics.js?v=6eb61a9070';
import { farOf } from './roam.js?v=2c73b8c299';
import { called } from './endless.js?v=dfeaeaae72';
import { plain } from './names.js?v=d1a555749b';
import { here, tidy, enter, nameOf } from './universe.js?v=0aa567a5f6';

export const KEYS = ['u', 'near', 'b', 'at', 'from', 'look', 'reach', 'post', 'in', 'as', 'zoom', 't'];
const AU = 149597870.7, LY = 9.4607304725808e12, UNITS = [['km', 1, 3e7], ['au', AU, 0.3 * LY], ['ly', LY, 1e3 * LY], ['kly', 1e3 * LY, 1e6 * LY], ['mly', 1e6 * LY, 1e9 * LY], ['gly', 1e9 * LY, Infinity]];
const num = (v, n) => String(+v.toPrecision(n)).replace('e+', 'e'), len = v => Math.hypot(...v), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const far = (km, n = 9) => { const [u, s] = UNITS.find(([, , top]) => km < top); return num(km / s, n) + u; };
const near = s => { const m = /^([\d.e+-]+)(km|au|ly|kly|mly|gly)$/.exec(s ?? ''), v = m && parseFloat(m[1]) * UNITS.find(u => u[0] === m[2])[1]; return v > 0 && isFinite(v) ? v : null; };
const angles = v => [(Math.atan2(v[1], v[0]) * 57.29577951308232 + 360) % 360, Math.asin(Math.max(-1, Math.min(1, v[2]))) * 57.29577951308232];
const toVector = (a, b) => { a /= 57.29577951308232; b /= 57.29577951308232; return [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]; };
const level = look => { const v = Math.abs(look[2]) < 0.999 ? [0, 0, 1] : [1, 0, 0], r = unit(cross(look, v)); return [cross(r, look), r]; };
const stamp = ms => new Date(ms).toISOString().replace(/[-:Z]/g, ''), unstamp = s => { const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(?:\.(\d{3}))?$/.exec(s ?? ''); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6], m[7] ?? 0) : null; };
/** How far the view is zoomed in when nobody has touched it. */
const usual = roam => roam.stand ? 0.62 : 1;

/** Where the camera is, as the end of an address. title: how a thing is called. */
/** Under way or adrift, a place is written down from whatever is nearest: where the flight is going, or what is in view. */
function afloat(roam, f) {
  const near = f && !f.flat && f.show > 0.5 ? f.o : null, to = roam.flight?.o; if (!to || to === near) return near ?? null;
  const away = o => len(roam.from(roam.place(o))); return near && away(near) < away(to) ? near : to;
}
/** The name of the star, without its world's letter. */
const starOf_ = p => p.b && p.near.endsWith(' ' + p.b) ? p.near.slice(0, -p.b.length - 1) : p.near;
/** Which universe a name was given in, when an old link forgot to say: the nearest one where it leads to this very spot. */
function strayed(p) {
  const name = starOf_(p), R = 9, cells = []; for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) if (x || y || z) cells.push([x, y, z]);
  cells.sort((a, b) => len(a) - len(b)); try { for (const c of cells) { const u = nameOf(c.map(BigInt)); enter(u); const o = called(plain(name)); if (o?.v && len(add(o.v.map(v => v * (o.dist ?? o.deep?.pc)), p.S, -1)) < Math.max(0.05, len(p.S) * 2e-6)) return u; } } catch { /* not a name from anywhere */ } finally { enter(''); } return '';
}
export function write(roam, { time, title }) {
  const q = {}, f = roam.focus, o = roam.pivot ?? roam.stand?.o ?? afloat(roam, f); if (!here.ours) q.u = here.name;
  if (o) {
    const p = roam.place(o), d = roam.from(p), l = len(d); q.near = title(o); const b_ = o.body?.name ?? (o.mate ? o.mate.label ?? o.mate.name : null); if (b_ && len(p.S) > 1e-9) { const star = title(o.system?.owner ?? o.star ?? o.owner), b = plain(b_); q.b = b.startsWith(star + ' ') ? b.slice(star.length + 1) : b; }
    q.at = p.S.map(v => num(v, 13)).join(); q.from = [far(l), ...angles(d.map(v => v / l)).map(v => num(v, 9))].join(); q.as = roam.stand ? 'stand' : roam.pivot ? null : 'free';
  } else { const P = roam.P, r = Math.max(1, roam.reach) / PC_KM, step = 10 ** Math.floor(Math.log10(r * 1e-4)); q.at = P.map(v => num(Math.round(v / step) * step, 16)).join(); q.reach = far(roam.reach, 4); }
  const [u, r] = level(roam.look), roll = Math.atan2(-roam.up.reduce((s, v, i) => s + v * r[i], 0), roam.up.reduce((s, v, i) => s + v * u[i], 0)) * 57.29577951308232; q.look = [...angles(roam.look), roll].map(v => num(Math.round(v * 1e4) / 1e4, 8)).join();
  if (roam.host && roam.within(roam.P) > 0) q.post = (farOf(o)?.post ?? roam.host.post).join(); const nest = o?.nest ?? (q.post ? roam.host.o.nest : null); if (nest && nest !== o) q.in = nest.id; const zoom = roam.lensGoal ?? roam.lens; if (Math.abs(zoom - usual(roam)) > 0.002) q.zoom = num(zoom, 4); q.t = stamp(time);
  return q;
}
/** Commas and the like stay readable. */
export const join = q => KEYS.filter(k => q[k] != null && q[k] !== '').map(k => `${k}=${encodeURIComponent(q[k]).replace(/%2C/g, ',').replace(/%20/g, '+')}`).join('&');
/** The same place, whatever the clock says. */
export const same = q => join({ ...q, t: null });

/** What an address says, or null if it says nothing that makes sense. */
export function read(search) {
  const h = new URLSearchParams(search), list = (k, n) => { const v = (h.get(k) ?? '').split(',').map(Number); return v.length === n && v.every(isFinite) ? v : null; }; if (!h.has('at') && !h.has('u')) return null;
  const at = list('at', 3), look = list('look', 3), post = list('post', 2), f = (h.get('from') ?? '').split(','), d = near(f[0]), a = +f[1], b = +f[2];
  return { u: tidy(h.get('u') ?? ''), S: at && at.every(v => Math.abs(v) < 1e13) ? at : null, d, dir: d && isFinite(a) && isFinite(b) ? toVector(a, b) : null, look, post, reach: near(h.get('reach')), near: (h.get('near') ?? '').slice(0, 80), in: (h.get('in') ?? '').slice(0, 80), b: h.get('b'), as: h.get('as'), zoom: +h.get('zoom') || null, t: unstamp(h.get('t')) };
}
/** Put the camera there. find: a name in the catalogues; world: a body of a star by name; visit: how a thing would be opened. */
export async function open(roam, p, { find, world, visit, earth, clusters }) {
  await roam.ready(); const C = roam.cosmos, far = p.u || !p.S || len(p.S) > 3e4 || (p.reach ?? 0) > 1e5 * PC_KM; if (far) await C.whole;
  if (!p.u && p.S && p.dir && /[^\x00-\x7f]/.test(p.near.normalize('NFKD').replace(/[\u0300-\u036f·−’]/g, ''))) { roam.world(''); const o = await find(p.near); if (!o || len(add(roam.place(o).S, p.S, -1)) > Math.max(0.05, len(p.S) * 2e-6)) p.u = strayed(p); }
  roam.world(p.u); Object.assign(roam, { mark: null, grip: null, flight: null, stand: null, pivot: null, lens: 1, lensGoal: 1, v: [0, 0, 0], first: null, path: false, flat: 0, body: null, under: null, reach: p.reach ?? 1e9, on: true });
  const S = p.S ?? [0, 0, 2.6e10]; roam.S = [...S]; roam.e = p.dir ? p.dir.map(v => v * p.d) : [0, 0, 0]; if (!p.S) roam.reach = 2.6e10 * PC_KM;
  if (p.look) { const l = toVector(p.look[0], p.look[1]), [u, r] = level(l), a = p.look[2] / 57.29577951308232; roam.look = l; roam.up = unit(u.map((v, i) => v * Math.cos(a) - r[i] * Math.sin(a))); } else { roam.look = [0, 0, -1]; roam.up = [0, 1, 0]; }
  // Which other galaxy this is in, and how its stars were laid out. A crash that was measured lies in a galaxy made for it.
  const crash = here.ours && p.near && p.dir ? await find(p.near) : null, known = crash?.type === 'bang' && len(add(roam.place(crash).S, S, -1)) < Math.max(0.05, len(S) * 2e-6) ? crash : null;
  const nest = here.ours && (p.in || p.post && p.near) ? await find(p.in || p.near) : null, round = nest && /^(bh|qso)$/.test(nest.type) && len(add(roam.place(nest).S, S, -1)) < 1e5 ? roam.homeOf(nest) : null; if (round && p.in) p.home = round;
  if (round && p.post) { roam.settleHost(round, p.post); C.grow(roam.inner(roam.P)); }
  else if (known?.far?.host) roam.settleHost(known.far.host, known.far.post); else if (p.post) { const g = C.nearestGalaxy(S.map(v => v / 1e6)); let o = g && (g.tile ? C.islandAt(g.tile, g.id) : C.realObject(g.real)); if (here.ours) for (const x of roam.cat.dsos) if (x.deep?.r && len(add(roam.place(x).S, S, -1)) < x.deep.r * 1.2 && x.type !== 'bh') o = x; if (o) { roam.settleHost(o, p.post); C.grow(roam.inner(roam.P)); } }
  if (!p.dir) { await roam.settle(); return true; }
  const o = known ?? await target(roam, p, S, { find, world, earth, visit }); if (!o) { roam.free(); await roam.settle(); return true; }
  const home = roam.place(o), v = visit(o); v.system?.update(p.t ?? Date.now()); roam.put(roam.place(o), p.dir.map(x => x * p.d)); roam.hold(home.S, v.open?.body ?? o.mate ?? null);
  const look = roam.look, up = roam.up;
  if (p.as === 'stand' && v.open?.body) { roam.land(o); roam.e = p.dir.map(x => x * p.d); const n = unit(p.dir), rise = Math.asin(look.reduce((s, x, i) => s + x * n[i], 0)); Object.assign(roam.stand, { north: unit(add(look, n, -Math.sin(rise))), az: 0, up: rise }); }
  else if (p.as !== 'free') roam.set(o, p.dir, p.d / v.unit - 1);
  else { roam.thing = null; roam.reach = p.d; }
  Object.assign(roam, { look, up }); if (p.zoom > 0.05 && p.zoom < 60) roam.lens = roam.lensGoal = p.zoom; if (roam.pivot && roam.lowness() > 0) roam.nod = Math.acos(Math.max(-1, Math.min(1, -look.reduce((s, x, i) => s + x * roam.n[i], 0)))) - roam.edge(); await roam.settle(); return true;
}
async function target(roam, p, S, { find, world, earth, visit }) {
  const fits = o => o && len(add(roam.place(o).S, S, -1)) < Math.max(0.05, len(S) * 2e-6), C = roam.cosmos, whole = o => { if (!p.b || !o) return o; return world(o, p.b) ?? o; };
  if (p.home && fits(p.home) && p.near === p.home.id) return p.home;
  if (here.ours && len(S) < 1e-9) return earth(p.b ?? p.near);
  if (here.ours) { const o = await find(p.near); if (fits(o)) return whole(o); }
  // What nobody has listed, by its name, in whichever universe this is.
  if (p.near && !p.post) for (const n of new Set([starOf_(p), p.near])) { let o = null; try { o = called(n); } catch { /* not a name from here */ } if (fits(o)) return whole(roam.cat.unlisted(o)); }
  let best = null, least = 0.06; const seen = (S1, make) => { const d = len(add(S1, S, -1)); if (d < least) { least = d; best = make; } };
  if (roam.host && p.post) { for (const r of C.grownRows) seen(roam.outer(r), () => roam.settler(r)); }
  else if (len(S) < 3e4) { const A = C.starAt; if (here.ours) for (let i = 1; i < C.starOf.length; i++) seen([A[i * 3], A[i * 3 + 1], A[i * 3 + 2]], () => C.starOf[i]); if (!best) { C.grow(S); for (const r of C.grownRows ?? []) seen([r[0], r[1], r[2]], () => roam.grown(r)); } }
  for (const o of roam.adrift ?? []) if (fits(o) && (!best || o.id === p.near)) return o; if (best) return whole(best()); const g = C.nearestGalaxy(S.map(v => v / 1e6)); const G = g && g.d * 1e6 < 5e3 + len(S) * 1e-6 ? g.tile ? C.islandAt(g.tile, g.id) : C.realObject(g.real) : null;
  // Its heart, or a world circling that.
  const heart = G && /^Heart of |\* [b-p]\b/.test(p.near) ? visit(G)?.hole : null; return heart?.deep ? whole(heart) : G;
}
