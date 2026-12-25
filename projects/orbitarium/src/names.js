// What to call a hundred billion things nobody has named. A name here is a number said out loud: every syllable is a digit, so
// the word leads back to the one star or galaxy it stands for, and nothing has to be written down.
// Each universe speaks its own way. It keeps some sounds and drops others, and writes with 26 letters of its own, drawn from a
// far larger pool. Ours has the 26 you know.
import { here } from './universe.js?v=0aa567a5f6';

const list = s => s.split(' ');
// How a word may begin, go on in the middle, what vowels it has inside, and how it may end. The first of each are how ours speaks.
const FIRST = ['', ...list('b c d f g h j k l m n p r s t v w z th sh ch ph br cr dr fr gr kr pr tr vr bl cl fl gl pl sl sk st sp sn sm sw tw kh zh gh thr str kl zv sv dv tv vl gn kn mn ts dz hl rh ks sr shr skr q x zl zr nj mb nd ng tl dr\u200b').filter(x => !x.includes('\u200b'))];
const INNER = list('b c d f g h k l m n p r s t v z ll rr nn ss tt mm th sh ch ph ld lk lm ln lt lv ls rb rc rd rg rk rl rm rn rs rt rv nd nt nc ng nk ns mb mp mn st sk sp str ndr ntr rth lth nth dr tr zh kh gh j w x q zz kk vr zr kt pt ft gd zd sm sn rz lz mbr ngr shk hl kr gl tl bl');
const VOWEL = list('a e i o u ae y ia ei au ou ea ai oa uo iu ui oi eo');
const LAST = list('a e i o is us on en an ar or el al il ia os as es in ir um ion eth ith ys ax ix une ane ael iel eus ur ul yn ei ae ay uth ath oth ek ak ok ik ash ish esh uz iz oz ang ong ing aum oum u y').filter(x => /^[aeiouy]+[^aeiouy]*$/.test(x));
const VOWELS = 'aeiouy', A = 'abcdefghijklmnopqrstuvwxyz';

// Other alphabets, letter for letter by sound where there is one. Only shapes no one could mistake for a plain Latin letter.
const POOL = [
  'αβχδεφγηιξκλμνωπθρστυψϝϗϋζ', 'ябцдэфгҳижклмнөпҷҕштювщӿыз', 'աբծդէֆգհիջկլմնոպքրստեվւխըզ', 'აბცდეფგჰიჯკლმნოპყრსტუვჭხჟზ',
  'åḇçđëƒğħïĵķłṁñøṗɋřšŧůṽŵẋÿž', 'æɓćðęḟǧĥįǰǩľḿŋœþʠŕşțűʋẅẍŷź', A,
].map(s => [...s.normalize('NFC')]);

const roll = w => { let s = w >>> 0; return () => { s = s + 0x9e3779b9 >>> 0; let t = Math.imul(s ^ s >>> 16, 0x21f0aaad); t = Math.imul(t ^ t >>> 15, 0x735a2d97); return ((t ^ t >>> 15) >>> 0) / 4294967296; }; };
const some = (from, n, next) => { if (!next) return from.slice(0, n); const a = [...from]; for (let i = 0; i < n; i++) { const j = i + Math.floor(next() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const tongues = new Map();
/** How they speak in the universe one is in. */
function tongue() {
  const was = tongues.get(here.name); if (was) return was; const next = here.ours ? null : roll(here.words[0] ^ here.words[2] >>> 7);
  // One script leads, a second lends it letters, so that it looks like a writing and not like a ransom note.
  const T = { first: some(FIRST, 64, next), inner: some(INNER, 64, next), vowel: some(VOWEL, 8, next), last: some(LAST, 32, next), letters: [...A], key: here.ours ? [0x2545f491n, 0x1b873593n] : here.words.slice(0, 2).map(BigInt) };
  if (next) { const lead = Math.floor(next() * 6), lend = next() < 0.5 ? 4 + Math.floor(next() * 3) : lead, share = 0.12 + 0.3 * next(); const used = new Set(); T.letters = [...A].map((_, i) => { let c = POOL[next() < share ? lend : lead][i]; if (used.has(c)) c = POOL[lead][i]; used.add(c); return c; }); }
  T.back = new Map(T.letters.flatMap((c, i) => [[c, A[i]], [c.toUpperCase(), A[i]]])); for (const k of ['first', 'inner', 'vowel', 'last']) T[k + 'At'] = new Map(T[k].map((s, i) => [s, i]));
  if (tongues.size > 60) tongues.clear(); tongues.set(here.name, T); return T;
}

/* ---------- numbers and words ---------- */
const bits = k => BigInt(9 * (k - 1) + 11), inverse = (a, m) => { let x = a; for (let i = 0; i < 6; i++) x = x * (2n - a * x) & m; return x; };
/** Neighboring numbers must not sound alike: a shuffle of all numbers of so many bits, and the way back. */
function shuffle(n, w, key) { const m = (1n << w) - 1n, h = w + 1n >> 1n; for (const k of key) { n = n * (k | 1n) + k & m; n ^= n >> h; } return n; }
function unshuffle(n, w, key) { const m = (1n << w) - 1n, h = w + 1n >> 1n; for (const k of [...key].reverse()) { n ^= n >> h; n = (n - k & m) * inverse(k | 1n & m, m) & m; } return n; }
function say(n, k, T) { const end = Number(n & 31n); n >>= 5n; let s = ''; const on = Number(n & 63n); n >>= 6n; for (let i = k - 1; i > 0; i--) { const v = T.vowel[Number(n & 7n)], c = Number(n >> 3n & 63n); n >>= 9n; s += (i === k - 1 ? T.first : T.inner)[c] + v; } return s + T.inner[on] + T.last[end]; }
function hear(s, T) {
  const runs = s.match(/[aeiouy]+|[^aeiouy]+/g); if (!runs || /[^a-z]/.test(s)) return null; if (VOWELS.includes(runs[0][0])) runs.unshift(''); const tail = runs.length % 2 ? runs.pop() : '', k = runs.length / 2; if (k < 2 || k > 8) return null;
  const end = T.lastAt.get(runs[runs.length - 1] + tail), on = T.innerAt.get(runs[runs.length - 2]); if (end === undefined || on === undefined) return null; let n = 0n;
  for (let i = k - 2; i >= 0; i--) { const c = (i ? T.innerAt : T.firstAt).get(runs[i * 2]), v = T.vowelAt.get(runs[i * 2 + 1]); if (c === undefined || v === undefined) return null; n = n << 9n | BigInt(c << 3 | v); }
  return { n: (n << 6n | BigInt(on)) << 5n | BigInt(end), k };
}
/** Any whole number as one word: small numbers short, large ones longer. */
export function word(n) { const T = tongue(); n = BigInt(n); let k = 2; while (n >= 1n << bits(k)) { n -= 1n << bits(k); k++; } return write(say(shuffle(n, bits(k), T.key), k, T)); }
/** The number of a word, in either writing, or null. */
export function unword(s) { const T = tongue(), h = hear(plain(s).toLowerCase(), T); if (!h) return null; let n = unshuffle(h.n, bits(h.k), T.key); for (let k = 2; k < h.k; k++) n += 1n << bits(k); return n; }
/** A number below 2^40 as two short words. */
export function pair(n, dash = ' ') { const T = tongue(), m = shuffle(BigInt(n), 40n, T.key); return write(say(m >> 20n, 2, T)) + dash + write(say(m & 0xfffffn, 2, T)); }
export function unpair(a, b) { const T = tongue(), x = hear(plain(a).toLowerCase(), T), y = hear(plain(b).toLowerCase(), T); return x?.k === 2 && y?.k === 2 ? unshuffle(x.n << 20n | y.n, 40n, T.key) : null; }

/* ---------- letters ---------- */
const big = c => /[ა-ჰ]/.test(c) ? c : c.toUpperCase().length === 1 ? c.toUpperCase() : c;      // Georgian has no capitals to speak of
function write(s) { const T = tongue(), t = [...s].map(c => T.letters[A.indexOf(c)]); t[0] = big(t[0]); return t.join(''); }
/** The same in the letters we know, as near as one can say it. */
export function plain(s) { if (here.ours) return s; const T = tongue(); return [...String(s).normalize('NFC')].map((c, i, all) => { const a = T.back.get(c); return a ? c !== c.toLowerCase() || i === 0 && /[ა-ჰ]/.test(c) || /[ა-ჰ]/.test(c) && /[\s-]/.test(all[i - 1]) ? a.toUpperCase() : a : c; }).join(''); }
/** The alphabet of the universe one is in. */
export const alphabet = () => tongue().letters.join(' ');
/** What to call a universe: by its address if someone wrote words, else by what the address sounds like. */
export function realmName(address, n) {
  if (!address) return 'Our universe'; if (/[a-z]{4}/.test(address) && !/\d[a-z]|[a-z]\d/.test(address) && (address.match(/[aeiouy]/g) ?? []).length > address.length * 0.22) { const t = address.replace(/-+/g, ' ').trim(); return t[0].toUpperCase() + t.slice(1); }
  const T = OURS; let k = 2; n = BigInt(n); while (k < 6 && n >= 1n << bits(k)) { n -= 1n << bits(k); k++; } const s = say(shuffle(n & (1n << bits(k)) - 1n, bits(k), T.key), k, T); return s[0].toUpperCase() + s.slice(1);
}
const OURS = { first: FIRST.slice(0, 64), inner: INNER.slice(0, 64), vowel: VOWEL.slice(0, 8), last: LAST.slice(0, 32), key: [0x6a09e667n, 0x3c6ef372n] };
/** An address nobody has thought of yet, made of words. */
export function anyAddress() { const T = OURS, one = () => { const k = 2 + Math.floor(Math.random() * 2); return say(BigInt(Math.floor(Math.random() * 2 ** Number(bits(k)))), k, T); }; return Array.from({ length: 1 + Math.floor(Math.random() * 3) }, one).join('-'); }
/** Small whole numbers stay small: 0, −1, 1, −2, 2 … become 0, 1, 2, 3, 4 …, and three of them are woven into one. */
export function weave(a) { const f = a.map(v => BigInt(v < 0 ? -v * 2 - 1 : v * 2)); let n = 0n; for (let i = 0n; f.some(v => v >> i); i++) for (let k = 0; k < 3; k++) n |= (f[k] >> i & 1n) << i * 3n + BigInt(k); return n; }
export function unweave(n) { const f = [0n, 0n, 0n]; for (let i = 0n, k = 0; n > 0n; n >>= 1n) { f[k] |= (n & 1n) << i; if (++k === 3) { k = 0; i++; } } return f.map(v => Number(v & 1n ? -(v + 1n) / 2n : v / 2n)); }
