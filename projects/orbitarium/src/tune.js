// How much each frame may cost. A slow machine gives up first what nobody misses: how finely clouds are walked through, how many
// triangles a far leaf has, how often a shadow is redrawn. Sharpness goes last, and never below a floor. Nothing is ever said about it.
// Each kind of place has a step of its own, so that a deep forest does not blur the planet visited after it.

/** From everything (0) to the least (10). dense: most points per css pixel along a side. */
const LADDER = {
  dense:  [9, 9, 1.6, 1.4, 1.25, 1.1, 1, 0.85, 0.72, 0.6, 0.5],      // of the deep canvas
  sky:    [9, 9, 9, 1.5, 1.5, 1.25, 1.25, 1, 1, 1, 0.75],             // of the canvas of stars behind it
  keep:   [1, 1, 0.92, 0.92, 0.84, 0.84, 0.76, 0.7, 0.64, 0.58, 0.46],      // least share of full size a plain screen keeps; see share()
  puff:   [0.5, 0.5, 0.45, 0.42, 0.4, 0.38, 0.35, 0.33, 0.3, 0.27, 0.25],      // clouds, against the picture
  stride: [0.0165, 0.0175, 0.0185, 0.02, 0.021, 0.022, 0.0235, 0.025, 0.0265, 0.028, 0.03],
  drops:  [1, 1, 0.85, 0.75, 0.65, 0.55, 0.48, 0.42, 0.36, 0.3, 0.25],
  leaf:   [1.7, 1.8, 2, 2.3, 2.6, 3, 3.5, 4, 4.6, 5.2, 6],        // how much nearer a plant must be to be drawn whole
  crowd:  [1, 1, 0.92, 0.84, 0.76, 0.68, 0.58, 0.48, 0.4, 0.32, 0.24],
  edges:  [4, 4, 4, 4, 2, 2, 2, 2, 2, 0, 0],
  cast:   [1536, 1536, 1280, 1280, 1024, 1024, 1024, 768, 768, 512, 512],
  rest:   [1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5],                      // shadows are redrawn every so many frames while the eye rests
  boil:   [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4],
  soft:   [1, 1, 0.92, 0.85, 0.8, 0.74, 0.68, 0.62, 0.56, 0.5, 0.42],      // gas, nebulae, galaxies
  dots:   [0.85, 0.75, 0.66, 0.58, 0.48, 0.4, 0.34, 0.29, 0.25, 0.2, 0.16],
  steps:  [40, 36, 32, 28, 26, 24, 22, 20, 18, 16, 14],
  hairs:  [1, 0.8, 0.65, 0.52, 0.42, 0.34, 0.28, 0.22, 0.17, 0.12, 0.08],
};
const LAST = LADDER.dense.length - 1;
/** How much more than usual a place asks of a machine, in steps. */
const HEAVY = { grove: 3, low: 1, web: 2, merge: 1, star: 0, world: -2, hole: 0 };
/** How long a frame may take before something has to give, in ms: 50 a second at first, but no beauty is thrown away for more than 40, then 30. */
const GOAL = [19.5, 19.5, 19.5, 19.5, 19.5, 22, 24.5, 28, 31, 38, 1e9];
/** The same where the screen can show 120 pictures a second: there, 50 look like stumbling. Sharpness is not given up for it. */
const QUICK = [12.5, 12.5, 12.5, 12.5, 14, 22, 24.5, 28, 31, 38, 1e9];
const STORE = 'orbitarium-ease';

class Tune {
  constructor() {
    this.known = new Map(); this.base = 0; this.key = ''; this.level = 0; this.gaps = []; this.sum = 0; this.quiet = 1.2; this.fine = 0; this.waits = new Map(); this.cap = 0; this.fall = null; this.gpu = 0;
    if (typeof window === 'undefined') { this.fixed = true; this.set(0); return; }      // a worker only makes things, it draws none
    const asked = new URLSearchParams(location.search).get('ease'); if (asked !== null) { this.fixed = true; this.level = Math.max(0, Math.min(LAST, +asked || 0)); }
    else { const weak = window.Pace?.level ?? 0, hand = matchMedia('(pointer: coarse)').matches; this.base = weak > 1 ? 6 : weak ? 4 : hand ? 2 : 0; try { const s = localStorage.getItem(STORE); if (s !== null && isFinite(+s)) this.base = Math.max(0, Math.min(LAST, +s)); } catch {} this.level = Math.round(this.base); }
    this.set(this.level);
  }
  set(level) { this.level = level; for (const k in LADDER) this[k] = LADDER[k][level]; }
  /** What share of its full size a picture is drawn at, along a side. dpr: points of the screen to a css pixel. */
  share(dpr) { return Math.min(1, dpr > 1.05 ? Math.max(0.3, this.dense / dpr) : this.keep); }
  /** Drivers that draw on the processor get the least from the start. */
  hopeless() { if (!this.fixed) { this.base = LAST; this.set(LAST); } }
  guess(key) { return Math.max(0, Math.min(LAST, Math.round(this.base > 0 ? this.base + (HEAVY[key] ?? 0) : 0))); }
  /** Something heavy is being made or fetched: the next moments say nothing about the machine. */
  hush(s = 0.8) { this.quiet = Math.max(this.quiet, s); this.gaps.length = 0; this.sum = 0; }
  settle() {
    const l = this.level; this.known.set(this.key, l); const own = Math.max(0, l - (HEAVY[this.key] ?? 0)); this.base += (own - this.base) * (l === 0 && this.base < 1.5 ? 1 : 0.5); try { localStorage.setItem(STORE, this.base.toFixed(2)); } catch {}
  }
  go(level, quiet = 0.45) { level = Math.max(0, Math.min(LAST, level)); if (level === this.level) return false; this.set(level); this.hush(quiet); return true; }
  /** Once a frame. gap: seconds since the last. key: what kind of place this is. gpu: ms the last measured frame kept the chip busy, 0 if unknown. */
  frame(gap, key, gpu = 0) {
    if (this.fixed) return; if (document.hidden) { this.hush(1); return; }
    // One long wait is something loading. Three in a row are a machine that cannot keep up.
    if (gap > 0.4) { if ((this.long = (this.long ?? 0) + 1) < 3) { this.hush(0.6); return; } this.quiet = 0; gap = Math.min(gap, 1); } else this.long = 0;
    if (key !== this.key) { if (key !== this.next) { this.next = key; this.held = 0; } if ((this.held += gap) > (this.key ? 0.4 : 0)) { this.key = key; this.fall = this.tried = null; this.fine = 0; if (!this.go(this.known.get(key) ?? this.guess(key), 0.7)) this.hush(0.5); } return; }
    this.next = key; if ((this.quiet -= gap) > 0) return; if (gpu) this.gpu = this.gpu ? this.gpu * 0.8 + gpu * 0.2 : gpu;
    this.gaps.push(gap * 1000); this.sum += gap; const n = this.gaps.length; if (n < 10 && !(n > 3 && this.sum > 0.6) || this.sum < 0.45 && n < 40) return;
    // The slowest tenth are hiccups of the browser. The rest is what drawing takes.
    const l = this.gaps.sort((a, b) => a - b), most = Math.max(1, Math.floor(n * 0.9)); let took = 0; for (let i = 0; i < most; i++) took += l[i]; took /= most; const even = l[Math.floor(n * 0.85)] - l[Math.floor(n * 0.15)] < 3, sum = this.sum; this.gaps = []; this.sum = 0; const busy = this.gpu; this.gpu = 0;
    if (l[n >> 1] < 10) this.quick = true; const goal = Math.max((this.quick ? QUICK : GOAL)[this.level], this.cap * 1.12);
    if (this.level === LAST && this.fall && this.stuck(took)) return;
    if (took > goal) {
      this.fine = 0;
      // A step up that did not hold: back, and longer until the next try.
      if (this.tried) { const back = this.tried.from; this.tried = null; this.waits.set(this.key, Math.min(240, (this.waits.get(this.key) ?? 4) * 2.5)); if (took < goal * 1.5) { this.go(back); this.settle(); return; } }
      // The browser itself holds back, to save the battery: frames come evenly, while the chip is mostly idle.
      if (busy && even && took > 30 && busy < took * 0.45) { this.cap = took; return; }
      this.fall ??= { from: this.level, took };
      this.go(this.level + Math.max(1, Math.min(took > 80 ? 7 : 4, Math.ceil(Math.log(took / Math.min(goal, 24)) / Math.log(1.22))))); return;
    }
    if (this.fall) { this.fall = null; this.settle(); }
    this.fine += sum; if (this.tried && this.fine > 2.5) { this.tried = null; this.settle(); }
    if (!this.level || this.tried) return;
    // Room to spare? Known where the chip can be timed; elsewhere it takes a careful try.
    const spare = busy > 0 ? busy < Math.max(this.quick ? 5.5 : 8.5, this.cap * 0.45) : null, wait = this.waits.get(this.key) ?? 4;
    if (took < (this.quick ? 11 : 18) + this.cap && (spare === true && this.fine > Math.min(wait, 60) * 0.4 || spare === null && this.fine > wait)) { this.tried = { from: this.level }; this.fine = 0; this.go(this.level - 1); }
  }
  /** At the bottom, and it changed nothing: the limit lies elsewhere, so everything is given back. */
  stuck(took) { const f = this.fall; if (!f || this.level < LAST || f.from > LAST - 4 || took < f.took * 0.9) return false; this.cap = took; this.fall = null; this.go(f.from); this.settle(); return true; }
}
export const tune = new Tune(); if (globalThis.window?.Pace) window.Pace.held = true;

/** Times the graphics chip where the browser allows it, one frame in five. */
export class Watch {
  constructor(gl) { this.gl = gl; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.n = 0; this.ms = 0; this.fresh = false; }
  begin() {
    const { gl, x } = this; if (!x) return;
    if (this.q) { if (!gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) return; const bad = gl.getParameter(x.GPU_DISJOINT_EXT), t = gl.getQueryParameter(this.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(this.q); this.q = null; if (!bad && t > 0) { this.ms = t; this.fresh = true; } }
    if (++this.n % 5) return; this.q = gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, this.q); this.on = true;
  }
  end() { if (this.on) { this.gl.endQuery(this.x.TIME_ELAPSED_EXT); this.on = false; } }
}
