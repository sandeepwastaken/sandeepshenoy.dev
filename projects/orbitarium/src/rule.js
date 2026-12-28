// Filters joined by AND and OR. However they are nested, they come down to one form: a list of groups that must all hold, each satisfied by any one of
// its picks. A pick is { g: which set of filters, k: which filter, no: true if it must not be so }.
const same = (a, b) => a.g === b.g && a.k === b.k && !a.no === !b.no, key = c => c.map(p => `${p.no ? '!' : ''}${p.g}.${p.k}`).sort().join('|');
/** What a set of chosen filters means when nobody has said otherwise. */
export function plain(t, s) {
  const out = []; for (const g of t.groups) { const on = (s.on[g.id] ?? []).map(k => ({ g: g.id, k })); if (g.any) { if (on.length) out.push(on); } else for (const p of on) out.push([p]); for (const k of s.off?.[g.id] ?? []) out.push([{ g: g.id, k, no: true }]); } return out;
}
export const ruleOf = (t, s) => s.rule ?? plain(t, s);
const alike = (a, b) => a.map(key).sort().join('&') === b.map(key).sort().join('&');
/** Keeps a rule only where it says something the filters alone do not. */
export function settle(t, s) { if (s.rule && alike(s.rule, plain(t, s))) delete s.rule; return s; }
/** A filter was switched on (1), against (-1) or off (0): the rule follows. */
export function follow(t, s, g, k, how) {
  if (!s.rule) return s; const p = { g, k, ...(how < 0 ? { no: true } : {}) }, had = s.rule.some(c => c.some(x => x.g === g && x.k === k));
  if (!how) s.rule = s.rule.map(c => c.filter(x => x.g !== g || x.k !== k)).filter(c => c.length); else if (had) s.rule = s.rule.map(c => c.map(x => x.g === g && x.k === k ? p : x));
  else { const c = how > 0 && t.groups.find(x => x.id === g).any && s.rule.findLast(c => c.every(x => x.g === g && !x.no)); if (c) c.push(p); else s.rule.push([p]); } return settle(t, s);
}
/** Turn the word between two neighbors from AND to OR, or back. n counts the gaps from the start. */
export function flip(t, s, n) {
  const l = ruleOf(t, s).map(c => [...c]); let i = 0; for (let c = 0; c < l.length; c++) { if (n < i + l[c].length - 1) { l.splice(c, 1, l[c].slice(0, n - i + 1), l[c].slice(n - i + 1)); break; } i += l[c].length - 1; if (n === i && l[c + 1]) { l.splice(c, 2, [...l[c], ...l[c + 1]]); break; } i++; }
  s.rule = l; return settle(t, s);
}
/** In words. */
export function told(t, l) { const name = p => (p.no ? 'not ' : '') + t.groups.find(g => g.id === p.g).items.find(i => i[0] === p.k)[1].toLowerCase() + (p.g === 'hue' ? ' plants' : ''); return l.map(c => c.length > 1 && l.length > 1 ? `(${c.map(name).join(' or ')})` : c.map(name).join(' or ')).join(' and '); }

/* From words to a rule. */
const single = w => w.replace(/^(leaves|leafs)$/, 'leaf').replace(/ies$/, 'y').replace(/^nebulae$/, 'nebula').replace(/^(?!gas$)(.*[^s])s$/, '$1');
const NOUN = { sea: 'sea', ocean: 'sea', lake: 'sea', plant: 'hue', leaf: 'hue', foliage: 'hue', vegetation: 'hue', forest: 'hue', flora: 'hue', tree: 'hue', air: 'air', atmosphere: 'air' }, ALONE = { sea: ['has', 'water'], hue: ['has', 'leaf'] };
const ELEMENT = { carbon: ['chem', 'carbon'], sulfur: ['sea', 'sulfur'], methane: ['air', 'CH4'], ammonia: ['air', 'NH3'], nitrogen: ['air', 'N2'], oxygen: ['air', 'O2'] };
const FILL = /^(a|an|the|near|nearby|nearest|closest|random|some|any|to|me|find|show|both|either|all|has|have|had|in|on|of|system|like|as|at|by|it|its|is|are|be|being|for|from|host|light|source|together|at|least|one|my|here|there|now|look|looking|colored|coloured|color|colour|made)$/, BREAK = /^(with|that|which|whose|having|where|orbit|orbiting|orbited|around|round|circling|circle|circled|,|;|but)$/;
/** The filters a run of words asks for: [picks], or null if a word means nothing here. */
function picks(t, words, noun) {
  const out = []; let i = 0; while (i < words.length) {
    let best = null; for (const g of t.groups) { if (g.id === 'hue' && noun !== 'hue') continue; for (const [k, name, more] of g.items) { const own = name.toLowerCase().replace(/,/g, '').split(' ').map(single); let n = 0; while (n < own.length && words[i + n] === own[n]) n++; if (n && n < own.length && !(n > 1)) n = own.length === 2 && /^(sea|star|like)$/.test(own[1]) || g.id === noun ? 1 : 0; if (!n && more.split(' ').some(x => x && (single(x) === words[i] || x === words[i]))) n = 1; if (!n) continue; const w = n * 10 + (g.id === noun ? 5 : 0) + (g.id === 'with' ? -3 : 0); if (!best || w > best.w) best = { w, n, g, l: [k] }; else if (w === best.w && g === best.g && !g.any) best.l.push(k); } }
    const e = t.key === 'world' && noun !== 'sea' && noun !== 'hue' && ELEMENT[words[i].replace('sulph', 'sulf')]; if (e && (!best || best.n < 2) && !(noun === 'air' && best?.g.id === 'air')) { out.push({ g: e[0], k: e[1] }); i++; continue; }
    if (!best) return null; for (const k of best.l) out.push({ g: best.g.id, k }); i += best.n;
  } return out;
}
const and = l => ({ op: 'and', l }), or = l => ({ op: 'or', l });
/** { rule, range } for words with "and", "or", "not" and brackets, or null. */
export function read(t, q, wants = []) {
  const own = t.words.split(' '), range = {}; let named = false;
  const raw = q.toLowerCase().replace(/sulphur/g, 'sulfur').replace(/magnetic fields?/g, 'magnetic').replace(/carbon dioxide(?= (air|atmosphere))/g, 'co2').replace(/frozen (seas?|oceans?)/g, 'snowball').replace(/boiling (seas?|oceans?)/g, 'boiling').replace(/\b(seas?|oceans?|lakes?|plants?|foliage|air|atmosphere)( that are)? (made of|of|colou?red|in)\b/g, ' ; ::$1 ').replace(/&+|\+/g, ' and ').replace(/[|/]+/g, ' or ').replace(/[^a-z0-9(),;: -]/g, ' ').replace(/([(),;])/g, ' $1 ').split(/\s+/).filter(Boolean);
  const T = []; for (const r of raw) {      // [kind, word]
    if (r === '(' || r === ')') T.push([r]); else if (r === 'and' || r === 'or') T.push([r]); else if (/^(not|no|without|except|minus)$/.test(r)) T.push([r === 'not' ? 'not' : 'none']);
    else if (r.startsWith('::')) T.push(['all', NOUN[single(r.slice(2))]]); else if (BREAK.test(r)) T.push(['break']); else { const w = single(r); if (own.includes(w) && !(t.key !== 'world' && w !== 'star' && /\b(or|and|not|no)\b/.test(q) && t.groups.some(g => g.items.some(i => single(i[1].toLowerCase()) === w))) && !(t.key !== 'world' && t.groups.some(g => g.items.some(i => i[1].toLowerCase().split(' ').map(single).includes(w))) && T.at(-1)?.[0] === 'w' && w !== 'star')) { named = true; T.push(['break']); } else if (FILL.test(r) || t.key === 'world' && /^(star|sun)$/.test(w)) continue; else T.push(['w', w]); }
  }
  // Words in a row belong together. One without a noun of its own borrows the next one along: "ammonia or methane seas".
  const L = []; let lead = ''; for (const x of T) { if (x[0] === 'all') { lead = x[1]; continue; } if (x[0] === 'w') { const n = NOUN[x[1]]; if (L.at(-1)?.[0] !== 'leaf') L.push(['leaf', { words: [], noun: '', lead }]); const f = L.at(-1)[1]; if (n) { f.noun = n; L.push(['end']); } else f.words.push(x[1]); } else { if (x[0] === 'break') lead = ''; L.push(x); } }
  const M = L.filter(x => x[0] !== 'end'); let next = ''; for (let i = M.length - 1; i >= 0; i--) { if (M[i][0] === 'break') next = ''; if (M[i][0] !== 'leaf') continue; const f = M[i][1]; f.given = !f.noun && next; if (f.noun) next = f.noun; f.kind = f.noun || f.lead || next; }
  for (let i = 0; i < M.length; i++) if (M[i][0] === 'leaf' && !M[i][1].words.length) { let lent = false; for (let j = i - 1; j >= 0 && M[j][0] !== 'break'; j--) if (M[j][0] === 'leaf') { const f = M[j][1], n = M[i][1].noun; lent = !!f.given && f.given === n && (n === 'sea' && f.words.includes('water') || !!picks(t, f.words, n)?.some(p => p.g === n)); break; } M[i][1].lent = lent; }
  let i = 0, bad = false; const at = () => M[i]?.[0];
  const unit = () => {
    if (at() === 'not') { i++; const u = unit(); return u && { op: 'not', l: [u] }; } if (at() === 'none') { i++; const u = either(); return u && { op: 'not', l: [u] }; }
    if (at() === '(') { i++; const u = whole(true); if (at() === ')') i++; else bad = true; return u; }
    if (at() === 'leaf') { const f = M[i++][1]; if (!f.words.length) { if (f.lent) return null; const a = ALONE[f.noun]; if (!a || t.key !== 'world') { bad = true; return null; } return { p: { g: a[0], k: a[1] } }; } if (f.words.length === 1 && f.words[0] === 'moon' && t.key === 'world') return { p: { g: 'kind', k: 'moon' } }; const l = picks(t, f.words, f.kind); if (!l) { bad = true; return null; } return l.length > 1 ? and(l.map(p => ({ p }))) : { p: l[0] }; }
    return undefined;
  };
  const both = () => { const l = []; for (;;) { if (at() === 'and') { i++; continue; } if (!at() || at() === 'or' || at() === ')' || at() === 'break') break; const from = i, u = unit(); if (u) l.push(u); if (i === from) { bad = true; break; } } return l.length > 1 ? and(l) : l[0] ?? null; };
  const either = () => { const l = []; for (;;) { const u = both(); if (u) l.push(u); if (at() !== 'or') break; i++; } return l.length > 1 ? or(l) : l[0] ?? null; };
  const whole = inside => { const l = []; for (;;) { const from = i; while (at() === 'break') i++; if (!at() || at() === ')') { if (at() === ')' && !inside) bad = true; break; } const u = either(); if (u) l.push(u); if (bad || i === from) break; } return l.length > 1 ? and(l) : l[0] ?? null; };
  const tree = whole(false); if (bad || !tree) return null;
  // Every "not" is pushed down to the single filters, then ANDs are pulled out of the ORs.
  const cnf = (n, no) => {
    if (n.p) return [[no ? { ...n.p, no: true } : n.p]]; if (n.op === 'not') return cnf(n.l[0], !no); const all = n.op === 'and' !== no, kids = n.l.map(x => cnf(x, no)); if (all) return kids.flat();
    return kids.reduce((a, b) => { const out = []; for (const x of a) for (const y of b) { if (out.length > 60) return out; out.push([...x, ...y.filter(p => !x.some(q => same(p, q)))]); } return out; });
  };
  let rule = cnf(tree, false).filter(c => !c.some(p => c.some(q => p.g === q.g && p.k === q.k && !p.no !== !q.no))); if (rule.length > 40) return null;
  rule = rule.filter((c, i) => !rule.some((d, j) => j !== i && d.every(p => c.some(q => same(p, q))) && (d.length < c.length || j < i)));      // a narrower group already says it
  rule = rule.filter(c => { if (c.length === 1 && c[0].no && c[0].g === 'kind' && c[0].k === 'moon') { range.moons = [0, 0]; return false; } return true; });
  if (t.key === 'world') { const suns = rule.filter(c => c.length === 1 && c[0].g === 'sun' && !c[0].no); if (suns.length > 1) for (const c of suns) if (c[0].k !== 'quasar') c[0] = { ...c[0], g: 'with' }; }
  for (const [w, n] of wants) { const sl = t.sliders.find(x => x.words?.split(' ').includes(w)); if (!sl) return null; range[sl.id] = [Math.min(1, sl.of(n)), 1]; }
  return { rule, range, named };
}
