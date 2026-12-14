// Orbitarium — orchestration: state, render loop, and the instrument UI.
import { AE, Sky, DEG, RAD, horFromAzAlt, azAltFromHor, vecFromRaDec, raDecFromVec, riseSet, nextSunEvent, moonPhaseName,
  constellationAt, fmtRA, fmtDec, fmtAngle, fmtDate, fmtTime, zoneLabel, localParts, zonedToUtc, pad2, compassPoint, MONTH_NAMES } from './astro.js?v=8054998e71';
import { View, bindInput, zoomAt, FOV_MAX } from './view.js?v=b52cf49d93';
import { Catalog } from './catalog.js?v=5a13200bd5';
import { SkyGL } from './skygl.js?v=5306ab86e1';
import { Overlay } from './overlay.js?v=2057e12ff8';
import { Imagery, SURVEYS } from './imagery.js?v=8fc7ec759f';
import { buildEvents, visibility, KINDS } from './events.js?v=3df995217c';
import { NOTES } from './notes.js?v=df6d5f0232';
import { PRESETS, guessZone, fmtLatLon } from './locations.js?v=239452245c';

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const store = {
  get(k, d) { try { const v = localStorage.getItem('orb.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('orb.' + k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};
const browserZone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } })();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const LP = { dark: { lim: 6.6, glow: 0.05 }, rural: { lim: 6.1, glow: 0.22 }, suburban: { lim: 5.1, glow: 0.55 }, city: { lim: 3.9, glow: 1 } };
const SHIMMER = ['Off', 'Subtle', 'Moderate', 'Strong'];
const EYEPIECE_AFOV = 52; // degrees, a common Plössl eyepiece
const APERTURE_MM = 200;  // assumed telescope for the resolution note

const prefs = store.get('prefs', {});
const st = {
  loc: store.get('loc', null) || PRESETS[0],
  time: Date.now(), rate: 1, playing: true,
  layers: Object.assign({ lines: true, cnames: true, snames: true, dsos: true, azgrid: false, eqgrid: false, ground: true, atmosphere: true }, prefs.layers),
  imgMode: prefs.imgMode || 'auto', surveyId: prefs.surveyId || 'dss2', shimmer: prefs.shimmer ?? 1,
  lp: null, scope: false, seeing: 2.0, sel: null, track: false, focus: null,
  limitNote: null,
};
st.lp = prefs.lp || st.loc.lp || 'suburban';

let cat, gl, overlay, imagery, events = [];
const sky = new Sky();
const view = new View();

/* =================================================================== boot */

async function boot() {
  const msg = $('bootMsg');
  try {
    if (!AE) throw new Error('The ephemeris library did not load. Reload the page to try again.');
    gl = new SkyGL($('gl'));
    overlay = new Overlay($('overlay'));
  } catch (err) {
    return fatal(err.message.includes('WebGL') ? 'Orbitarium needs WebGL2, which this browser or device does not provide. Try a recent Chrome, Edge, Firefox or Safari.' : err.message);
  }
  try {
    cat = await new Catalog().load('data/sky.json', m => (msg.textContent = m));
  } catch (err) {
    return fatal(navigator.onLine ? `The star catalog could not be loaded. ${err.message}` : 'You are offline and the star catalog is not cached yet. Connect once to load it.');
  }
  msg.textContent = 'Placing the planets';
  gl.setStars(cat);
  gl.setMilkyWay(cat.milkyway);
  const moonImg = new Image();
  moonImg.decoding = 'async';
  moonImg.onload = () => { gl.setMoonTexture(moonImg); st.moonTex = moonImg.naturalWidth; };
  moonImg.src = (Math.min(innerWidth, innerHeight) < 700 || (navigator.deviceMemory || 8) < 4) ? 'assets/moon-lroc-2k.jpg' : 'assets/moon-lroc-4k.jpg';

  imagery = new Imagery($('aladin'), () => { renderStatus(); renderProvenance(); });
  imagery.survey = SURVEYS.find(s => s.id === st.surveyId) || SURVEYS[0];
  try { events = buildEvents(); } catch (err) { console.warn('events', err); events = []; }

  resize();
  addEventListener('resize', resize);
  view.az = 180; view.alt = innerWidth > innerHeight ? 26 : 30; view.fov = innerWidth > innerHeight ? 100 : 70; view.update();
  sky.update(st.time, st.loc);
  // Opening in daylight shows a blue sky with nothing in it. Start at tonight's darkness
  // instead, and say so; "Now" is one click away.
  let openedAtNight = null;
  if (sky.sunAlt > -8) {
    const dark = nextSunEvent('dark', st.time, st.loc);
    if (dark && dark - st.time < 20 * 3600e3) { st.time = dark + 30 * 60e3; openedAtNight = st.time; sky.update(st.time, st.loc); }
  }
  initUI();
  const linked = applyHash();
  if (linked) openedAtNight = null;
  renderPlace();
  requestAnimationFrame(frame);
  setTimeout(() => { $('boot').classList.add('done'); setTimeout(() => { if ($('boot').classList.contains('done')) $('boot').hidden = true; }, 1300); }, 120);
  setTimeout(() => {
    if (location.hash.length > 1) return;
    if (openedAtNight) toast(`It is daytime in ${st.loc.name.split(',')[0]}, so Orbitarium opened at tonight’s dark sky (${fmtTime(openedAtNight, st.loc.tz)} ${zoneLabel(openedAtNight, st.loc.tz)}). Press Now for the present moment.`, 7000);
    else if (!store.get('hinted', false)) toast('Drag to look around · scroll or pinch to zoom · press / to search');
    if (!store.get('hinted', false)) setTimeout(() => toast('Drag to look around · scroll or pinch to zoom · press / to search'), openedAtNight ? 7400 : 0);
    store.set('hinted', true);
  }, 1200);
}

/**
 * Deep links: #t=2027-08-02T10:07Z&loc=luxor&az=120&alt=40&fov=30&target=Sun&scope=1&img=always
 * Every key is optional; invalid values are ignored.
 */
function applyHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (![...h.keys()].length) return false;
  const num = k => { const v = parseFloat(h.get(k)); return isFinite(v) ? v : null; };
  const loc = PRESETS.find(p => p.id === h.get('loc'));
  if (loc) { st.loc = loc; st.lp = loc.lp; }
  const lat = num('lat'), lon = num('lon');
  if (lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    const g = guessZone(lat, lon, browserZone);
    st.loc = { id: 'link', name: fmtLatLon(lat, lon), lat, lon, elev: 0, tz: g.tz, tzHow: g.how };
  }
  const t = Date.parse(h.get('t') || '');
  if (isFinite(t)) { st.time = t; st.playing = false; }
  if (['auto', 'always', 'off'].includes(h.get('img'))) st.imgMode = h.get('img');
  forceBodies = true;
  sky.update(st.time, st.loc);
  const az = num('az'), alt = num('alt'), fov = num('fov');
  if (az !== null) view.az = az;
  if (alt !== null) view.alt = alt;
  if (fov !== null) view.fov = fov;
  view.update();
  const q = h.get('target');
  if (q) { const r = cat.search(q, 1)[0]; if (r) select(r.obj, { go: az === null, announce: false }); }
  if (h.get('scope') === '1') setScope(true);
  return true;
}

function fatal(text) {
  const b = $('boot');
  b.hidden = false; b.classList.remove('done');
  b.classList.add('err');
  $('bootMsg').textContent = text;
}

function resize() {
  const W = innerWidth, H = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, W * H > 2.2e6 ? 1.5 : 2);
  view.resize(W, H, dpr);
  gl.resize(W, H, dpr);
  overlay.resize(W, H, dpr);
  drawReticle();
  if (stripReady) renderStrip();
}

/* =================================================================== frame */

let last = performance.now(), lastBodies = -Infinity, lastFacts = 0, lastClock = 0, lastSeeing = 0;
function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (st.playing) st.time += dt * 1000 * st.rate;
  if (!isFinite(st.time) || st.time < -8.64e15 || st.time > 8.64e15) st.time = Date.now();

  const full = Math.abs(st.time - lastBodies) > (st.rate > 600 ? 60e3 : 1000) || forceBodies;
  sky.update(st.time, st.loc, full);
  if (full) { lastBodies = st.time; forceBodies = false; }

  if (st.track && st.sel && !view.anim && st.sel.kind !== 'constellation') {
    const d = dirOfSel();
    if (d) { const h = sky.toHor(d); const p = azAltFromHor(h); view.az = p.az; view.alt = p.alt; view.update(); }
  }
  view.step(now);

  // --- data limits for the current target and source
  const strength = imageryStrength();
  view.minFov = minFovNow(strength);
  view.maxFov = st.scope ? fovForMag(10) : FOV_MAX;
  if (view.fov < view.minFov + 1e-9) view.fov = view.minFov;
  view.update();

  // --- sky conditions
  const sunAlt = sky.sunAlt, moon = sky.bodies.Moon;
  const atmo = st.layers.atmosphere;
  const lp = LP[st.lp] || LP.suburban;
  // Solar eclipse: fraction of the Sun's disk still uncovered dims the daylit sky.
  const sunB = sky.bodies.Sun;
  const uncovered = 1 - diskOverlap(sunB.eqj, sunB.radiusDeg, moon.eqj, moon.radiusDeg);
  st.uncovered = uncovered;
  const twilight = smooth(-18, 0, sunAlt) * Math.pow(Math.max(uncovered, 1e-4), 0.35);
  const moonLight = moon.alt > 0 ? Math.pow(moon.phase, 1.5) : 0;
  let lim = atmo ? lp.lim - 7.5 * Math.pow(twilight, 0.55) - 0.8 * moonLight : 6.8;
  lim += Math.max(0, 2.2 * Math.log10(60 / Math.max(view.fov, 0.5)));
  const dayDim = atmo ? smooth(-6, 8, sunAlt) : 0;
  st.limMag = lim; st.dayDim = dayDim;

  // In auto mode a bright sky (day, twilight, a partially eclipsed Sun) hides deep survey imagery,
  // as it would at a real telescope; "Always" keeps it for exploring.
  const skyDark = st.imgMode === 'always' || !atmo ? 1 : 1 - smooth(-15, -6, sunAlt);
  imagery.sync(view, sky, strength * skyDark);
  const effImg = imagery.state === 'ready' ? strength * skyDark : 0;
  st.effImg = effImg; st.wantImg = strength * skyDark;

  gl.render(view, sky, {
    sunHor: f32(sky.bodies.Sun.hor), moonHor: f32(moon.hor), moonLight, sunVis: Math.pow(Math.max(uncovered, 2e-4), 0.6),
    atmo, ground: st.layers.ground, lp: atmo ? lp.glow : 0,
    img: effImg, mw: (atmo ? (1 - smooth(-18, -10, sunAlt)) * (1 - 0.7 * moonLight) * (1 - lp.glow * 0.75) : 1) * (1 - effImg),
    limMag: lim, gain: 1, twinkle: reduced.matches ? 0 : [0, 0.6, 1.1, 1.8][st.shimmer] * (atmo ? 1 : 0) * (st.scope ? 0.2 : 1),
    time: now / 1000, starAlpha: 1 - effImg, starSize: view.fov < 1 ? 0.8 : 1,
    bodies: bodyParams(lim),
  });
  if (now - lastReserve > 400) { reserved = reserveUI(); lastReserve = now; applyShift(); }
  overlay.draw(view, sky, cat, { layers: st.layers, limMag: lim, dayDim, focus: st.focus, reserved, img: effImg }, st.sel);

  if (st.scope && now - lastSeeing > (reduced.matches ? 1e9 : 90)) { applySeeing(now); lastSeeing = now; }
  if (now - lastClock > 250) { renderClock(); renderReadouts(); lastClock = now; }
  if (st.sel && now - lastFacts > 600) { renderFacts(false); lastFacts = now; }
  requestAnimationFrame(frame);
}
let forceBodies = false, reserved = [], lastReserve = 0;
const UI_SEL = ['.ident', '#search', '.status__btn', '#rail', '#target', '#fovBox', '#timebar', '#provenance', '#compass'];
/** On phones the target sheet covers the lower half; lift the sky so the centre stays visible. */
let stageShift = 0;
function applyShift() {
  const sheet = $('target');
  let shift = 0;
  if (innerWidth <= 720 && !sheet.hidden) shift = Math.max(0, Math.round(innerHeight / 2 - sheet.getBoundingClientRect().top / 2));
  if (shift === stageShift) return;
  stageShift = shift;
  const tf = shift ? `translateY(${-shift}px)` : '';
  $('stage').style.transform = tf; $('eyepiece').style.transform = tf;
}
/** Screen rectangles occupied by instruments; sky labels avoid them. */
function reserveUI() {
  const out = [];
  for (const sel of UI_SEL) {
    const el = document.querySelector(sel);
    if (!el || el.hidden || el.offsetParent === null) continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.height) out.push([r.left - 4, r.top - 4, r.width + 8, r.height + 8]);
  }
  return out;
}
/** Fraction of disk A covered by disk B (both small; angles in degrees). */
function diskOverlap(a, ra, b, rb) {
  const d = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * RAD;
  if (d >= ra + rb) return 0;
  if (d <= Math.abs(rb - ra)) return rb >= ra ? 1 : (rb * rb) / (ra * ra);
  const r2 = ra * ra, R2 = rb * rb;
  const A = r2 * Math.acos((d * d + r2 - R2) / (2 * d * ra)) + R2 * Math.acos((d * d + R2 - r2) / (2 * d * rb))
    - 0.5 * Math.sqrt((-d + ra + rb) * (d + ra - rb) * (d - ra + rb) * (d + ra + rb));
  return Math.min(1, A / (Math.PI * r2));
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const f32 = a => new Float32Array(a);

function imageryStrength() {
  if (st.imgMode === 'off') return 0;
  if (st.imgMode === 'always') { wantImagery(); return 1; }
  const s = smooth(34, 12, view.fov);
  if (s > 0 || view.fov < 60) wantImagery();
  return s;
}
let imageryAsked = false, imageryRetry = 0;
function wantImagery() {
  if (imageryAsked || performance.now() < imageryRetry) return;
  imageryAsked = true;
  imagery.ensure().catch(() => {
    // Back off before trying again so a dead mirror or offline device is not hammered.
    imageryAsked = false;
    imageryRetry = performance.now() + 60000;
  });
}

/** Narrowest field the visible data supports. */
function minFovNow(strength) {
  const W = view.W, Dmin = Math.min(view.W, view.H);
  const sel = st.sel;
  // a resolved Solar System body near the centre sets its own limit
  if (sel && (sel.kind === 'moon' || sel.kind === 'planet' || sel.kind === 'sun')) {
    const b = sky.bodies[sel.name];
    const p = view.project(b.hor, new Float64Array(3));
    if (st.track || Math.hypot(p[0] - view.W / 2, p[1] - view.H / 2) < Dmin * 0.25) {
      if (sel.kind === 'moon') {
        const texels = (st.moonTex || 2048) / Math.PI; // texels across the visible disk
        st.limitNote = { key: 'moon', text: `Closest view of the Moon supported by the ${st.moonTex >= 4096 ? '4k' : '2k'} LRO colour mosaic used here (about ${Math.round(10921 / (st.moonTex || 2048) * 10) / 10} km per texel). Zooming further would only enlarge texels.` };
        return Math.max(0.05, 2 * b.radiusDeg * W / (texels * 1.5));
      }
      st.limitNote = { key: 'planet', text: `${sel.name} is drawn as a schematic disk at its true size, phase and orientation. Orbitarium has no planetary surface imagery at this scale.` };
      return Math.max(2 * b.radiusDeg * W / (Dmin * 0.7), 0.002);
    }
  }
  if (strength > 0.5 && imagery.state === 'ready') {
    const pix = imagery.pixelDeg();
    st.limitNote = { key: 'img' + imagery.survey.id, text: `Native resolution of ${imagery.survey.name} reached (${fmtAngle(pix)} per survey pixel). Zooming further would only enlarge pixels, so the view stops here.` };
    return pix * W / 2;
  }
  st.limitNote = st.imgMode === 'off'
    ? { key: 'cat', text: 'The catalog view holds stars to magnitude 6 only. Turn survey imagery on in the Sky panel to zoom into real photographs.' }
    : { key: 'cat2', text: imagery.state === 'failed' ? 'Survey imagery is unavailable right now, so the view stops at the catalog limit.' : 'Loading survey imagery…' };
  return imagery.state === 'ready' || imagery.state === 'loading' ? 2 : 1.5;
}

const ALBEDO = { Sun: [1, 0.95, 0.86], Moon: [0.7, 0.7, 0.68], Mercury: [0.62, 0.6, 0.58], Venus: [0.96, 0.92, 0.8], Mars: [0.88, 0.52, 0.34],
  Jupiter: [0.87, 0.79, 0.66], Saturn: [0.9, 0.82, 0.62], Uranus: [0.66, 0.86, 0.9], Neptune: [0.46, 0.62, 0.96] };
const KIND = { Sun: 0, Moon: 1, Mercury: 2, Venus: 2, Mars: 2, Jupiter: 3, Saturn: 4, Uranus: 2, Neptune: 2 };
const ID9 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
function bodyParams(lim) {
  const out = [], pxd = view.pxPerDeg(), p = new Float64Array(3);
  const sun = sky.bodies.Sun;
  const S = sun.eqj.map(v => v * sun.distAU);
  const order = Object.values(sky.bodies).slice().sort((a, b) => b.distAU - a.distAU);
  for (const b of order) {
    if (st.layers.ground && b.alt < -b.radiusDeg - 0.5) continue;
    view.project(b.hor, p);
    if (p[2] < -0.2) continue;
    const disk = b.radiusDeg * pxd;
    const kind = KIND[b.name];
    const reach = Math.max(disk * (kind === 4 ? 2.4 : 1.1), 30);
    if (p[0] < -reach || p[1] < -reach || p[0] > view.W + reach || p[1] > view.H + reach) continue;
    let glow, glowPx;
    if (kind === 0) {
      const u = st.uncovered ?? 1;
      glow = 0.9 * Math.sqrt(u) + 0.4 * smooth(0.02, 0.0005, u); // faint inner corona glow only near totality
      glowPx = Math.max(6, disk * (u < 0.02 ? 1.9 : 1.6));
    }
    else {
      const rel = Math.pow(10, -0.4 * ((isFinite(b.mag) ? b.mag : 5) - lim));
      glow = rel < 0.6 ? 0 : Math.min(1, 0.22 * Math.pow(rel, 0.32)) * Math.max(0, 1 - disk / 5);
      glowPx = 1.6 + 1.2 * Math.pow(rel, 0.14);
      if (kind === 1) glow *= 0.25;
    }
    const B = b.eqj.map(v => v * b.distAU);
    const sd = kind === 0 ? [0, 0, 1] : (b.name === 'Moon' ? S.map((v, i) => v - B[i]) : S.map((v, i) => v - B[i]));
    const n = Math.hypot(...sd);
    const fr = sky.frames?.[b.name];
    out.push({
      c: f32(b.eqj), rho: Math.sin(b.radiusDeg * DEG), frame: f32(fr ? fr.m : ID9), sunDir: f32(sd.map(v => v / n)),
      kind, albedo: f32(ALBEDO[b.name]), glow, glowPx, px: p[0], py: p[1],
      half: Math.max(disk * (kind === 4 ? 2.4 : 1.15), glowPx * 3.2, 3) + 2, pole: f32(fr ? fr.pole : [0, 0, 1]), fade: 1,
    });
  }
  return out;
}

/* =================================================================== selection */

function dirOfSel(o = st.sel) {
  if (!o) return null;
  if (o.kind === 'star') return [cat.starPos[o.i * 3], cat.starPos[o.i * 3 + 1], cat.starPos[o.i * 3 + 2]];
  if (o.kind === 'dso' || o.kind === 'constellation') return o.v;
  if (sky.bodies[o.name]) return sky.bodies[o.name].eqj;
  return null;
}
function fovFor(o) {
  if (st.scope) return view.fov;
  if (o.kind === 'constellation') return 55;
  if (o.kind === 'star') return 14;
  if (o.kind === 'dso') { const m = String(o.dim).match(/[\d.]+/); const a = m ? parseFloat(m[0]) / 60 : 0.2; return Math.max(0.6, Math.min(30, a * 4)); }
  const b = sky.bodies[o.name];
  if (o.kind === 'moon' || o.kind === 'sun') return Math.max(1.6, b.radiusDeg * 8);
  return Math.max(0.05, b.radiusDeg * 2 * view.W / Math.min(view.W, view.H) * 6);
}

function select(o, { go = false, announce = true } = {}) {
  st.sel = o;
  st.track = false;
  $('tTrack').setAttribute('aria-pressed', 'false');
  if (!o) { $('target').hidden = true; return; }
  forceBodies = true;
  $('target').hidden = false;
  renderFacts(true);
  if (go) center(o);
  if (announce) say(`${titleOf(o)} selected. ${altText(o)}`);
}
function center(o = st.sel, fov) {
  if (!o) return;
  const d = dirOfSel(o);
  if (!d) return;
  const h = sky.toHor(d), p = azAltFromHor(h);
  if (p.alt < -1 && st.layers.ground) {
    // Don't dive underground: face the horizon where it is, and say when it rises.
    view.glideTo({ az: p.az, alt: 14, fov: Math.max(70, Math.min(view.fov, 110)) }, 1400, reduced.matches);
    st.track = false; $('tTrack').setAttribute('aria-pressed', 'false');
    const rs = o.kind === 'constellation' ? null : riseSet(o.kind === 'star' || o.kind === 'dso' ? raDecFromVec(d) : o.name, st.time, st.loc);
    const when = rs && rs.rise && rs.rise > st.time ? ` It rises at ${fmtTime(rs.rise, st.loc.tz)}${rs.rise - st.time > 20 * 3600e3 ? ` on ${fmtDate(rs.rise, st.loc.tz, false)}` : ''}.` : '';
    toast(`${titleOf(o)} is ${Math.abs(Math.round(p.alt))}° below the ${compassPoint(p.az)} horizon right now.${when} Turn off Ground to see through it, or change the time.`, 6500);
    return;
  }
  view.glideTo({ az: p.az, alt: p.alt, fov: fov ?? fovFor(o), track: () => azAltFromHor(sky.toHor(dirOfSel(o))) }, 1500, reduced.matches);
  st.track = true;
  $('tTrack').setAttribute('aria-pressed', 'true');
}
function titleOf(o) {
  if (o.kind === 'star') return cat.starLabel(o);
  if (o.kind === 'dso') return o.name ? `${o.id} · ${o.name}` : o.id;
  return o.name;
}
function altText(o) {
  const d = dirOfSel(o); if (!d) return '';
  const p = azAltFromHor(sky.toHor(d));
  return p.alt >= 0 ? `${Math.round(p.alt)}° above the ${compassPoint(p.az)} horizon.` : `Below the horizon (${Math.round(p.alt)}°).`;
}

let factsKey = '';
function renderFacts(fresh) {
  const o = st.sel; if (!o) return;
  const d = dirOfSel(o);
  const { ra, dec } = raDecFromVec(d);
  const h = azAltFromHor(sky.toHor(d));
  const rows = [];
  let type = '', name = titleOf(o), alt = '', note = '', src = '';
  const con = constellationAt(ra, dec);
  if (o.kind === 'star') {
    type = 'Star'; name = o.name || cat.prettyDesig(o.desig || '') || `HIP ${o.hip}`;
    alt = [o.name && o.desig ? cat.prettyDesig(o.desig) : '', `HIP ${o.hip}`].filter(Boolean).join(' · ');
    rows.push(['Magnitude', `${o.mag.toFixed(2)} <small>V</small>`], ['Colour index', `B−V ${o.bv.toFixed(2)} <small>${spectral(o.bv)}</small>`]);
    note = NOTES[o.name] || '';
    src = 'Position and magnitude: XHIP / Hipparcos (Anderson & Francis 2012), J2000, via d3-celestial.';
  } else if (o.kind === 'dso') {
    type = o.typeName; name = o.name || o.id; alt = [o.name ? o.id : '', o.alt && o.alt !== o.name ? o.alt : ''].filter(Boolean).join(' · ');
    if (o.mag != null) rows.push(['Magnitude', `${o.mag}`]);
    if (o.dim) rows.push(['Apparent size', `${o.dim.replace('x', ' × ')}′`]);
    note = NOTES[o.id] || '';
    src = 'Catalog data: SEDS Messier catalogue and Saguaro Astronomy Club database, via d3-celestial.';
  } else if (o.kind === 'constellation') {
    type = 'Constellation'; alt = `${o.id} · genitive ${o.gen}`;
    note = `One of the 88 IAU constellations. The lines are a conventional stick figure joining its brighter stars.`;
    src = 'Figure: IAU constellation lines (modified) via d3-celestial. Boundaries for lookups: Astronomy Engine (Roman 1987).';
  } else {
    const b = sky.bodies[o.name];
    type = o.typeName;
    if (isFinite(b.mag)) rows.push(['Magnitude', b.mag.toFixed(1)]);
    rows.push(['Apparent size', fmtAngle(b.radiusDeg * 2)]);
    rows.push(['Distance', o.name === 'Moon' ? `${Math.round(b.distKm).toLocaleString('en-US')} km` : `${b.distAU.toFixed(3)} AU <small>${(b.distKm / 1e6).toFixed(1)} million km</small>`]);
    if (o.name === 'Moon') rows.push(['Phase', `${moonPhaseName(st.time)} <small>${Math.round(b.phase * 100)}% lit</small>`]);
    else if (o.name !== 'Sun' && b.phase < 0.995) rows.push(['Illuminated', `${Math.round(b.phase * 100)}%`]);
    if (o.name === 'Saturn' && sky.ringTilt != null) rows.push(['Ring tilt', `${sky.ringTilt.toFixed(1)}°`]);
    note = NOTES[o.name] || '';
    src = 'Position: Astronomy Engine (VSOP87 / ELP), topocentric, light-time corrected. ';
    if (o.name === 'Moon') src += 'Surface: NASA SVS CGI Moon Kit (LRO WAC colour mosaic), lit and oriented by Orbitarium; a rendering, not a telescope photograph.';
    else if (o.name !== 'Sun') src += 'Disk: schematic at true size, phase and orientation; no surface imagery.';
  }
  if (con && o.kind !== 'constellation') rows.unshift(['Constellation', con.name]);
  rows.push(['RA / Dec', `${fmtRA(ra)}<br>${fmtDec(dec)} <small>J2000</small>`]);
  rows.push(['Alt / Az', `${h.alt.toFixed(1)}° · ${h.az.toFixed(1)}° <small>${compassPoint(h.az)}</small>`]);
  // rise / transit / set (recomputed when the date moves)
  const key = `${o.kind}${o.id || o.i || o.name}${Math.round(st.time / 3.6e6 / 6)}${st.loc.lat}${st.loc.lon}`;
  if (fresh || key !== factsKey) {
    factsKey = key;
    if (o.kind !== 'constellation') {
      const rs = riseSet(o.kind === 'star' || o.kind === 'dso' ? { ra, dec } : o.name, st.time, st.loc);
      st.rs = rs;
    } else st.rs = null;
  }
  const rs = st.rs;
  if (rs) {
    const t = ms => ms ? fmtTime(ms, st.loc.tz) : '—';
    if (!rs.rise && !rs.set) rows.push(['Rise / set', rs.transitAlt > 0 ? 'Circumpolar: never sets here' : 'Never rises here']);
    else rows.push(['Rise · transit · set', `${t(rs.rise)} · ${t(rs.transit)} · ${t(rs.set)}`]);
  }
  $('tType').textContent = type;
  $('tName').textContent = name;
  $('tAlt').textContent = alt;
  $('tFacts').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('tNote').textContent = note;
  $('tSrc').textContent = src;
}
function spectral(bv) {
  return bv < -0.1 ? 'blue-white' : bv < 0.3 ? 'white' : bv < 0.6 ? 'yellow-white' : bv < 0.9 ? 'yellow' : bv < 1.4 ? 'orange' : 'red-orange';
}

/* =================================================================== readouts */

function renderClock() {
  const tz = st.loc.tz;
  $('clockDate').textContent = fmtDate(st.time, tz);
  $('clockTime').textContent = fmtTime(st.time, tz, true);
  $('clockZone').textContent = zoneLabel(st.time, tz);
  const isNow = Math.abs(st.time - Date.now()) < 30e3 && st.rate === 1 && st.playing;
  $('nowBtn').classList.toggle('is-now', isNow);
  document.body.classList.toggle('paused', !st.playing);
  $('playBtn').setAttribute('aria-label', st.playing ? 'Pause time' : 'Play time');
  if (stripReady) moveStripMarkers();
}

let lastProv = '', limitShown = '';
function renderReadouts() {
  $('fovRead').textContent = fmtAngle(view.fov);
  $('fovKind').textContent = st.scope ? 'True field' : 'Field of view';
  $('compassDir').textContent = `${compassPoint(view.az)} ${Math.round(view.az)}°`;
  $('compassAlt').textContent = `${view.alt >= 0 ? '' : '−'}${Math.abs(Math.round(view.alt))}° up`;
  if (st.scope) {
    const D = Math.min(view.W, view.H) * 0.84;
    const trueField = view.fov * D / view.W;
    const mag = EYEPIECE_AFOV / trueField;
    $('epField').textContent = fmtAngle(trueField);
    $('epMag').textContent = `${Math.round(mag)}×`;
    $('magOut').textContent = `${Math.round(mag)}×`;
    const m = magToSlider(mag);
    if (document.activeElement !== $('magRange')) $('magRange').value = m;
    $('epSeeing').textContent = `${st.seeing.toFixed(1)}″ · simulated`;
    const c = raDecFromVec(sky.toEqj(view.f));
    $('epCoord').textContent = `${fmtRA(c.ra)}  ${fmtDec(c.dec)}`;
  }
  // limit messages, once per kind
  const atLimit = view.fov <= view.minFov * 1.02 && st.limitNote;
  if (atLimit && limitShown !== st.limitNote.key) { limitShown = st.limitNote.key; toast(st.limitNote.text, 6000); }
  if (!atLimit && view.fov > view.minFov * 1.6) limitShown = '';
  renderProvenance();
}

function renderProvenance() {
  const s = imagery?.survey;
  const parts = [];
  const eff = st.effImg || 0;
  if (eff > 0.5) parts.push(`<b>${esc(s.name)}</b> · ${esc(s.band)}, ${esc(s.wl)} · ${esc(s.epoch)} · <a href="${s.link}" target="_blank" rel="noopener">${esc(s.credit)}</a> · ${esc(imagery.source || '')}`);
  else {
    parts.push('<b>Catalog sky</b> · XHIP stars to magnitude 6 and the Vieira Milky Way outline, rendered for this place and time; not a photograph');
    if (eff > 0) parts.push(`fading into ${esc(s.name)} survey imagery`);
    if (st.imgMode !== 'off' && imagery?.state === 'failed' && (st.wantImg || 0) > 0) parts.push(`<span style="color:var(--warn)">survey imagery unavailable: ${esc(imagery.detail || '')}</span>`);
  }
  const moon = sky.bodies.Moon;
  if (moon && moon.radiusDeg * view.pxPerDeg() > 40 && moon.alt > -1) parts.push('Moon rendered from the NASA SVS LRO colour mosaic');
  parts.push('Alt/az view of J2000 data; no refraction');
  const html = parts.join(' · ');
  if (html !== lastProv) { $('provenance').innerHTML = html; lastProv = html; }
}

function renderStatus() {
  const rows = [];
  const net = navigator.onLine;
  rows.push(['ok', 'Star catalog', `${cat.stars.length.toLocaleString()} stars, ${cat.dsos.length} deep-sky objects, 88 constellations. Bundled with the app, works offline once loaded.`]);
  rows.push(['ok', 'Ephemeris', 'Astronomy Engine 2.1.19 runs in the browser; positions are calculated, not downloaded.']);
  const im = imagery.state;
  rows.push([im === 'ready' ? 'ok' : im === 'failed' ? 'bad' : im === 'loading' ? 'warn' : '', 'Survey imagery',
    im === 'ready' ? `${imagery.detail}. Tiles stream from the HiPS server as you zoom.` : im === 'failed' ? `${imagery.detail}. The catalog sky keeps working.` : im === 'loading' ? `${imagery.detail}…` : 'Loads when you zoom in, or set it to Always in the Sky panel.']);
  if (!net) rows.push(['bad', 'Offline', 'No network connection. Survey imagery needs a connection; the catalog sky and calculations do not.']);
  $('statusPanel').innerHTML = rows.map(([c, t, d]) => `<div class="status__row"><span class="dot ${c}"></span><b>${t}</b><span>${d}</span></div>`).join('') +
    '<p class="hint">Credits and limits are listed in the <a href="README.md" target="_blank" rel="noopener">project README</a>.</p>';
  const worst = !net || im === 'failed' ? 'warn' : im === 'loading' ? 'warn' : 'ok';
  $('statusDot').className = 'dot ' + worst;
  $('statusText').textContent = !net ? 'Offline' : im === 'failed' ? 'Catalog only' : im === 'loading' ? 'Connecting' : im === 'ready' ? 'Survey online' : 'Catalog sky';
}

/* =================================================================== telescope */

const magToSlider = m => Math.round((Math.log(m / 10) / Math.log(600 / 10)) * 1000);
const sliderToMag = v => 10 * Math.pow(600 / 10, v / 1000);
function setScope(on) {
  st.scope = on;
  document.body.classList.toggle('scope', on);
  $('eyepiece').hidden = !on;
  $('scopeCtl').hidden = !on;
  $('scopeBtn').setAttribute('aria-pressed', String(on));
  $('stage').classList.toggle('seeing', false);
  $('stage').style.filter = '';
  if (on) {
    const mag = st.sel && (st.sel.kind === 'planet') ? 180 : st.sel && st.sel.kind === 'moon' ? 60 : st.sel && st.sel.kind === 'dso' ? 40 : 50;
    const fov = fovForMag(mag);
    if (st.sel) center(st.sel, fov); else view.glideTo({ fov }, 1200, reduced.matches);
    say('Telescope mode. Use the magnification and seeing controls.');
  } else {
    view.glideTo({ fov: Math.min(FOV_MAX, Math.max(view.fov * 3, 40)) }, 1100, reduced.matches);
  }
  drawReticle();
}
const fovForMag = mag => EYEPIECE_AFOV / mag * view.W / (Math.min(view.W, view.H) * 0.84);
function setMag(mag, glide) {
  const fov = fovForMag(mag);
  if (glide) view.glideTo({ fov }, 1200, reduced.matches); else { zoomAt(view, fov, view.W / 2, view.H / 2); }
}
function applySeeing(now) {
  const pxPerArcsec = view.pxPerDeg() / 3600;
  const sigma = st.seeing * pxPerArcsec / 2.355;
  const stage = $('stage');
  const shim = reduced.matches ? 0 : [0, 0.6, 1, 1.6][st.shimmer];
  if (sigma < 0.25 && shim === 0) { stage.style.filter = ''; stage.classList.remove('seeing'); return; }
  const blur = sigma >= 0.25 ? ` blur(${Math.min(12, sigma).toFixed(2)}px)` : '';
  if (shim > 0 && sigma > 0.3) {
    $('seeingMap').setAttribute('scale', (Math.min(10, sigma * 1.6) * shim).toFixed(2));
    $('seeingNoise').setAttribute('seed', String(Math.floor(now / 90) % 997));
    stage.style.filter = `url(#seeing)${blur}`;
  } else stage.style.filter = blur.trim();
}
function drawReticle() {
  const svg = $('scopeReticle');
  if (!svg || !st.scope) { if (svg) svg.innerHTML = ''; return; }
  const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.42;
  const ticks = [];
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2, l = i % 18 === 0 ? 14 : i % 6 === 0 ? 8 : 4;
    ticks.push(`M${cx + Math.cos(a) * (R - l)} ${cy + Math.sin(a) * (R - l)}L${cx + Math.cos(a) * R} ${cy + Math.sin(a) * R}`);
  }
  const g = R * 0.06;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', W); svg.setAttribute('height', H);
  svg.innerHTML = `
    <defs><mask id="ep"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="#000"/></mask>
    <radialGradient id="vig" cx="50%" cy="50%" r="50%"><stop offset="0.82" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="#010204" fill-opacity="0.94" mask="url(#ep)"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#vig)"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(216,162,94,.55)" stroke-width="1"/>
    <path d="${ticks.join('')}" stroke="rgba(216,162,94,.6)" stroke-width="1" fill="none"/>
    <path d="M${cx - R * 0.5} ${cy}H${cx - g}M${cx + g} ${cy}H${cx + R * 0.5}M${cx} ${cy - R * 0.5}V${cy - g}M${cx} ${cy + g}V${cy + R * 0.5}" stroke="rgba(241,197,138,.5)" stroke-width="1" fill="none"/>
    <circle cx="${cx}" cy="${cy}" r="${g * 0.35}" fill="none" stroke="rgba(241,197,138,.6)" stroke-width="1"/>`;
  const pos = (el, x, y, alignRight, alignBottom) => {
    el.style.left = alignRight ? '' : `${x}px`; el.style.right = alignRight ? `${W - x}px` : '';
    el.style.top = alignBottom ? '' : `${y}px`; el.style.bottom = alignBottom ? `${H - y}px` : '';
    el.style.textAlign = alignRight ? 'right' : 'left';
  };
  const k = R * 0.72;
  pos(document.querySelector('.ep-read--tl'), cx - k - 10, cy - k, true, false);
  pos(document.querySelector('.ep-read--tr'), cx + k + 10, cy - k, false, false);
  pos(document.querySelector('.ep-read--bl'), cx - k - 10, cy + k, true, true);
  pos(document.querySelector('.ep-read--br'), cx + k + 10, cy + k, false, true);
  if (W < 720) {
    pos(document.querySelector('.ep-read--tl'), 14, cy - R - 60, false, false);
    pos(document.querySelector('.ep-read--tr'), W - 14, cy - R - 60, true, false);
    pos(document.querySelector('.ep-read--bl'), 14, cy + R + 64, false, true);
    pos(document.querySelector('.ep-read--br'), W - 14, cy + R + 64, true, true);
  }
}

/* =================================================================== time strip */

let stripReady = false, stripWin = null;
const DAY = 86400e3;
function stripWindow() {
  const span = innerWidth < 720 ? 200 * DAY : 400 * DAY;
  if (!stripWin || st.time < stripWin[0] + span * 0.08 || st.time > stripWin[1] - span * 0.08) {
    const start = st.time - span * 0.22;
    stripWin = [start, start + span];
    renderStrip();
  }
  return stripWin;
}
function renderStrip() {
  stripReady = true;
  const track = $('stripTrack');
  if (!stripWin) { stripWindow(); return; }
  const [a, b] = stripWin, w = track.clientWidth || 600;
  const x = t => (t - a) / (b - a) * w;
  const tz = st.loc.tz;
  let html = '<div class="strip__scale">';
  // month ticks in local time
  let p = localParts(a, tz);
  let y = p.y, m = p.mo;
  for (let i = 0; i < 20; i++) {
    const t = zonedToUtc(y, m, 1, 0, 0, tz);
    if (t > b) break;
    if (t >= a) {
      const major = m === 1;
      html += `<span class="strip__tick${major ? ' strip__tick--major' : ''}" style="left:${x(t).toFixed(1)}px"></span>`;
      html += `<span class="strip__lab" style="left:${x(t).toFixed(1)}px">${major ? y : MONTH_NAMES[m - 1]}</span>`;
    }
    m++; if (m > 12) { m = 1; y++; }
  }
  html += '</div>';
  const inWin = events.filter(e => e.t >= a && e.t <= b);
  // Allocate full labels by importance, then lay everything out in time order.
  const pri = e => e.kind === 'solar' ? 0 : e.kind === 'lunar' ? (e.type === 'Penumbral' ? 4 : 1) : e.kind === 'meteor' ? (e.zhr >= 50 ? 2 : 5) : e.kind === 'planet' ? 3 : 6;
  const taken = [], labelled = new Set();
  for (const e of inWin.slice().sort((p, q) => pri(p) - pri(q) || p.t - q.t)) {
    const ex = x(e.t), half = (shortTitle(e).length * 6.9 + 30) / 2;
    if (ex - half < 0 || ex + half > w) continue;
    if (taken.some(([l, r]) => ex - half < r + 6 && ex + half > l - 6)) continue;
    taken.push([ex - half, ex + half]); labelled.add(e);
  }
  for (const e of inWin) {
    const ex = x(e.t);
    const compact = !labelled.has(e) || taken.some(([l, r]) => !labelled.has(e) && ex > l && ex < r);
    if (!labelled.has(e) && taken.some(([l, r]) => ex > l - 4 && ex < r + 4)) continue; // hidden under a label; still in the Events list
    const label = `${e.title}, ${fmtDate(e.t, tz, false)}`;
    html += `<button type="button" class="strip__ev${compact ? ' compact' : ''}" data-ev="${e.id}" style="left:${ex.toFixed(1)}px;--k:${KINDS[e.kind].c}" title="${esc(label)}" aria-label="${esc(label)}"><i></i><span>${esc(shortTitle(e))}</span></button>`;
  }
  html += '<span class="strip__now" id="stripNow"></span><span class="strip__sel" id="stripSel"></span>';
  track.innerHTML = html;
  moveStripMarkers();
}
const shortTitle = e => e.kind === 'solar' ? `${e.type} solar eclipse` : e.kind === 'lunar' ? `${e.type} lunar eclipse` : e.kind === 'planet' ? e.title.replace(' at opposition', ' opposition').replace(/Venus at greatest (\w+) elongation/, 'Venus, $1') : e.title.replace(' peak', '');
function moveStripMarkers() {
  const [a, b] = stripWindow();
  const w = $('stripTrack').clientWidth || 600;
  const x = t => (t - a) / (b - a) * w;
  const sel = $('stripSel'), now = $('stripNow');
  if (sel) sel.style.left = `${x(st.time)}px`;
  if (now) { const nx = x(Date.now()); now.style.display = nx < 0 || nx > w ? 'none' : ''; now.style.left = `${nx}px`; }
}

/* =================================================================== events */

const visCache = new Map();
function visOf(ev) {
  const key = ev.id + st.loc.lat + st.loc.lon;
  if (!visCache.has(key)) visCache.set(key, visibility(ev, st.loc));
  return visCache.get(key);
}
function openEvent(ev) {
  const v = visOf(ev);
  st.playing = false;
  setTime(v.goTo, false);
  forceBodies = true;
  sky.update(st.time, st.loc, true);
  st.focus = v.focus || null;
  // target
  let obj = null;
  if (ev.target.body) obj = cat.bodies.find(b => b.name === ev.target.body);
  if (obj) select(obj, { go: false, announce: false });
  const d = obj ? dirOfSel(obj) : vecFromRaDec(ev.target.ra, ev.target.dec);
  const h = azAltFromHor(sky.toHor(d));
  const fov = ev.kind === 'meteor' ? 100 : ev.kind === 'season' ? 90 : ev.kind === 'solar' ? 4 : ev.kind === 'lunar' ? 3 : obj && obj.kind === 'planet' ? 30 : 40;
  const alt = ev.kind === 'meteor' ? Math.max(20, Math.min(60, h.alt)) : ev.kind === 'season' ? Math.max(8, h.alt + 12) : h.alt;
  if (h.alt > -2 || !st.layers.ground) {
    view.glideTo({ az: h.az, alt, fov, track: obj && ev.kind !== 'season' ? () => azAltFromHor(sky.toHor(dirOfSel(obj))) : null }, 1600, reduced.matches);
    if (obj && ev.kind !== 'season') { st.track = true; $('tTrack').setAttribute('aria-pressed', 'true'); }
  } else view.glideTo({ az: h.az, alt: 20, fov: 100 }, 1400, reduced.matches);
  // card
  $('evKind').textContent = KINDS[ev.kind].label;
  $('evTitle').textContent = ev.title;
  const peakLabel = ev.kind === 'solar' || ev.kind === 'lunar' ? 'greatest eclipse (NASA, global)' : ev.kind === 'meteor' ? 'predicted maximum (IMO)' : ev.kind === 'season' ? 'exact moment' : 'exact moment (calculated)';
  $('evWhen').textContent = `${fmtDate(ev.t, st.loc.tz)} · ${ev.dayOnly ? 'date of maximum (IMO)' : `${fmtTime(ev.t, st.loc.tz)} ${zoneLabel(ev.t, st.loc.tz)}, ${peakLabel}`}`;
  const box = $('evVis');
  box.className = `ev__vis ${v.level}`;
  box.innerHTML = `<b>${esc(v.head)}</b>${esc(v.body)}`;
  $('evDesc').textContent = v.desc || '';
  $('evSrc').innerHTML = 'Source: ' + ev.src.map(s => `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ') + '. Local circumstances calculated for this location with Astronomy Engine.';
  openSheet('eventCard');
  say(`${ev.title}. ${v.head}. Time set to ${fmtDate(st.time, st.loc.tz)} ${fmtTime(st.time, st.loc.tz)}.`);
}
function renderEventList(filter) {
  const now = Date.now();
  let list = events;
  if (filter === 'upcoming') list = events.filter(e => e.t > now - DAY).slice(0, 30);
  if (filter === 'eclipse') list = events.filter(e => e.kind === 'solar' || e.kind === 'lunar');
  const tz = st.loc.tz;
  $('eventsList').innerHTML = list.length ? list.map(e => {
    let vis = '';
    if (e.kind === 'solar' || e.kind === 'lunar' || e.kind === 'meteor') {
      const v = visOf(e);
      vis = `<small class="${v.level === 'yes' ? 'vis-yes' : v.level === 'part' ? 'vis-part' : ''}">${esc(v.head)}</small>`;
    }
    return `<li><button type="button" data-ev="${e.id}" class="${e.t < now ? 'past' : ''}"><i style="--k:${KINDS[e.kind].c}"></i><b>${esc(e.title)}</b><time>${fmtDate(e.t, tz, false)}</time>${vis}</button></li>`;
  }).join('') : '<li class="events__empty">No events in this range.</li>';
}

/* =================================================================== time + location */

function setTime(ms, announce = true) {
  st.time = ms;
  forceBodies = true;
  if (announce) say(`Time set to ${fmtDate(ms, st.loc.tz)}, ${fmtTime(ms, st.loc.tz)}.`);
}
function setLocation(loc, note) {
  st.loc = loc;
  if (loc.lp) setLP(loc.lp);
  store.set('loc', loc);
  forceBodies = true;
  visCache.clear();
  renderPlace();
  if (st.sel) renderFacts(true);
  if (!$('eventCard').hidden) closeSheet('eventCard');
  renderStrip();
  toast(`Observing from ${loc.name}${note ? ` · ${note}` : ''}`);
}
function renderPlace() {
  $('placeName').textContent = st.loc.name;
  $('placeCoord').textContent = fmtLatLon(st.loc.lat, st.loc.lon);
  $('presets').querySelectorAll('button').forEach(b => b.setAttribute('aria-current', String(b.dataset.id === st.loc.id)));
}
function setLP(lp) {
  st.lp = lp; savePrefs();
  $('lpSel').querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.lp === lp)));
}
function savePrefs() { store.set('prefs', { layers: st.layers, imgMode: st.imgMode, surveyId: imagery?.survey?.id || st.surveyId, shimmer: st.shimmer, lp: st.lp }); }

/* =================================================================== UI wiring */

let openSheetId = null;
function openSheet(id) {
  if (openSheetId && openSheetId !== id) closeSheet(openSheetId, false);
  const el = $(id);
  el.hidden = false; openSheetId = id;
  document.querySelectorAll(`[aria-controls="${id}"]`).forEach(b => b.setAttribute('aria-expanded', 'true'));
  const first = el.querySelector('[data-close]');
  if (first && !el.contains(document.activeElement)) setTimeout(() => (el.querySelector('input,select,button:not([data-close])') || first).focus({ preventScroll: true }), 30);
}
function closeSheet(id, restore = true) {
  const el = $(id); if (!el || el.hidden) return;
  el.hidden = true;
  if (openSheetId === id) openSheetId = null;
  const opener = document.querySelector(`[aria-controls="${id}"]`);
  document.querySelectorAll(`[aria-controls="${id}"]`).forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (id === 'eventCard') st.focus = null;
  if (restore && opener) opener.focus({ preventScroll: true });
}
function toggleSheet(id) { $(id).hidden ? openSheet(id) : closeSheet(id); }

let toastT = 0;
function toast(text, ms = 4200) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), ms);
}
const say = text => { $('skyStatus').textContent = text; };

function initUI() {
  // sky interaction
  const skyEl = $('sky');
  bindInput(skyEl, view, {
    yOff: () => stageShift,
    onManual() { if (st.track) { st.track = false; $('tTrack').setAttribute('aria-pressed', 'false'); } },
    onZoom() { if (st.scope) { /* magnification follows the field */ } },
    onClick(x, y) {
      const o = overlay.pick(x, y);
      if (o) select(o);
      else if (st.sel) select(null);
    },
    onDouble(hd) {
      const p = azAltFromHor(hd);
      view.glideTo({ az: p.az, alt: p.alt, fov: Math.max(view.minFov, view.fov / 2) }, 900, reduced.matches);
    },
  });
  skyEl.addEventListener('keydown', e => {
    const step = (e.shiftKey ? 3 : 1) * Math.max(0.01, view.fov / 18);
    const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (keys[e.key]) {
      e.preventDefault();
      view.anim = null;
      view.az += keys[e.key][0] * step / Math.max(0.2, Math.cos(view.alt * DEG));
      view.alt += keys[e.key][1] * step; view.update();
      if (st.track) { st.track = false; $('tTrack').setAttribute('aria-pressed', 'false'); }
    }
    if (e.key === 'Enter' && st.sel) center();
  });

  // global keys
  addEventListener('keydown', e => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
    if (e.key === 'Escape') {
      if ($('searchList').hidden === false) return closeSearch();
      if (openSheetId) return closeSheet(openSheetId);
      if (st.scope) return setScope(false);
      if (st.sel) return select(null);
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === '/') { e.preventDefault(); $('searchInput').focus(); return; }
    if (k === '+' || k === '=') { zoomAt(view, view.fov / 1.4, view.W / 2, view.H / 2); return; }
    if (k === '-' || k === '_') { zoomAt(view, view.fov * 1.4, view.W / 2, view.H / 2); return; }
    const L = { c: 'lines', v: 'cnames', s: 'snames', d: 'dsos', z: 'azgrid', e: 'eqgrid', g: 'ground', a: 'atmosphere' }[k.toLowerCase()];
    if (L) { toggleLayer(L); return; }
    if (k === 't' || k === 'T') setScope(!st.scope);
    else if (k === 'n' || k === 'N') toggleNight();
    else if (k === 'k' || k === 'K' || (k === ' ' && document.activeElement === skyEl)) { e.preventDefault(); togglePlay(); }
    else if (k === '[') stepTime(-86400);
    else if (k === ']') stepTime(86400);
    else if (k === ',') stepTime(-3600);
    else if (k === '.') stepTime(3600);
    else if (k === 'Home') goNow();
    else if (k === 'r' || k === 'R') resetView();
  });

  // layers
  document.querySelectorAll('.rail__btn[data-layer]').forEach(b => {
    b.setAttribute('aria-pressed', String(!!st.layers[b.dataset.layer]));
    b.addEventListener('click', () => toggleLayer(b.dataset.layer));
  });
  $('nightBtn').addEventListener('click', toggleNight);
  $('skyBtn').addEventListener('click', () => toggleSheet('skySheet'));
  $('compass').addEventListener('click', resetView);

  // sky sheet
  const segInit = (id, attr, current, fn) => {
    const g = $(id);
    g.querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-checked', String(b.dataset[attr] === current));
      b.addEventListener('click', () => { g.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); fn(b.dataset[attr]); });
    });
    g.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const bs = [...g.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
      n.focus(); n.click();
    });
  };
  segInit('imgMode', 'm', st.imgMode, m => { st.imgMode = m; savePrefs(); if (m !== 'off') wantImagery(); });
  segInit('lpSel', 'lp', st.lp, setLP);
  $('surveys').innerHTML = SURVEYS.map(s => `<li><button type="button" role="radio" aria-checked="${s === imagery.survey}" data-s="${s.id}" style="--c:${s.c}">
      <i></i><b>${esc(s.name)}</b><em>${esc(s.band)}</em><small>${esc(s.wl)} · ${esc(s.epoch)}${s.partial ? ' · ' + esc(s.partial) : ''}</small></button></li>`).join('');
  $('surveys').addEventListener('click', async e => {
    const b = e.target.closest('button[data-s]'); if (!b) return;
    const s = SURVEYS.find(x => x.id === b.dataset.s);
    $('surveys').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    st.surveyId = s.id; savePrefs();
    if (st.imgMode === 'off') { st.imgMode = 'auto'; $('imgMode').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x.dataset.m === 'auto'))); }
    if (imagery.aladin) await imagery.use(s); else { imagery.survey = s; wantImagery(); }
    if (view.fov > 30) view.glideTo({ fov: Math.max(view.minFov, 20) }, 1200, reduced.matches);
    toast(`${s.name}: ${s.band}, ${s.wl}. ${s.credit}.`);
  });
  $('shimRange').value = st.shimmer;
  $('shimOut').textContent = SHIMMER[st.shimmer];
  $('shimRange').addEventListener('input', e => { st.shimmer = +e.target.value; $('shimOut').textContent = SHIMMER[st.shimmer]; savePrefs(); });

  // search
  const input = $('searchInput'), list = $('searchList');
  let results = [], active = -1;
  const show = () => {
    const q = input.value.trim();
    results = q ? cat.search(q) : [];
    active = results.length ? 0 : -1;
    if (!q) { closeSearch(); return; }
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
    list.innerHTML = results.length ? results.map((r, i) => {
      const o = r.obj, d = dirOfSel(o);
      const h = d ? azAltFromHor(sky.toHor(d)) : null;
      const kind = o.kind === 'star' ? 'Star' : o.kind === 'dso' ? o.typeName : o.kind === 'constellation' ? 'Constellation' : o.typeName.split(' ·')[0];
      const sub = h ? (h.alt >= 0 ? `${Math.round(h.alt)}° up in the ${compassPoint(h.az)}` : `<span class="r-down">below the horizon now</span>`) : '';
      const extra = o.kind === 'star' && o.mag != null ? ` · mag ${o.mag.toFixed(1)}` : o.kind === 'dso' && o.mag ? ` · mag ${o.mag}` : '';
      return `<li role="option" id="sr${i}" aria-selected="${i === active}" data-i="${i}"><span class="r-name">${esc(r.label)}</span><span class="r-kind">${esc(kind)}</span><span class="r-sub">${sub}${extra}</span></li>`;
    }).join('') : `<li class="empty" role="option" aria-disabled="true">Nothing matches “${esc(q)}”. Try a name like Vega, a planet, M 42 or NGC 869.</li>`;
    input.setAttribute('aria-activedescendant', active >= 0 ? 'sr' + active : '');
  };
  const choose = i => {
    const r = results[i]; if (!r) return;
    closeSearch(); input.value = ''; input.blur();
    select(r.obj, { go: true });
    $('sky').focus({ preventScroll: true });
  };
  input.addEventListener('input', show);
  input.addEventListener('focus', () => { if (input.value) show(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
      list.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
      input.setAttribute('aria-activedescendant', 'sr' + active);
      list.querySelector(`#sr${active}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); choose(Math.max(0, active)); }
  });
  list.addEventListener('pointerdown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(+li.dataset.i); } });
  input.addEventListener('blur', () => setTimeout(closeSearch, 150));

  // target panel
  $('tClose').addEventListener('click', () => select(null));
  $('tCenter').addEventListener('click', () => center());
  $('tScope').addEventListener('click', () => { if (!st.scope) setScope(true); else center(st.sel, view.fov); });
  $('tTrack').addEventListener('click', () => {
    st.track = !st.track;
    $('tTrack').setAttribute('aria-pressed', String(st.track));
    if (st.track) center(st.sel, view.fov);
  });

  // field of view
  $('zoomIn').addEventListener('click', () => view.glideTo({ fov: Math.max(view.minFov, view.fov / 2) }, 600, reduced.matches));
  $('zoomOut').addEventListener('click', () => view.glideTo({ fov: Math.min(FOV_MAX, view.fov * 2) }, 600, reduced.matches));
  $('scopeBtn').addEventListener('click', () => setScope(!st.scope));
  $('magRange').addEventListener('input', e => setMag(sliderToMag(+e.target.value), false));
  $('seeRange').addEventListener('input', e => { st.seeing = +e.target.value / 10; $('seeOut').textContent = `${st.seeing.toFixed(1)}″`; });

  // time
  $('playBtn').addEventListener('click', togglePlay);
  document.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => stepTime(+b.dataset.step)));
  const setRate = v => { st.rate = +v; st.playing = true; $('rateSel').value = v; $('rateSel2').value = v; };
  $('rateSel').addEventListener('change', e => setRate(e.target.value));
  $('rateSel2').addEventListener('change', e => setRate(e.target.value));
  $('nowBtn').addEventListener('click', goNow);
  $('clockBtn').addEventListener('click', () => {
    const p = localParts(st.time, st.loc.tz);
    $('dtIn').value = `${p.y}-${pad2(p.mo)}-${pad2(p.d)}T${pad2(p.h)}:${pad2(p.mi)}`;
    $('dtHint').textContent = `Time zone: ${zoneLabel(st.time, st.loc.tz)}${st.loc.tzHow ? ` (${st.loc.tzHow})` : ''}. Ephemeris accuracy is best between 1700 and 2200.`;
    $('dtErr').textContent = '';
    toggleSheet('timeSheet');
  });
  $('timeForm').addEventListener('submit', e => {
    e.preventDefault();
    const m = $('dtIn').value.match(/^(-?\d{1,6})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
    if (!m) { $('dtErr').textContent = 'Enter a complete date and time.'; return; }
    const ms = zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], st.loc.tz);
    if (!isFinite(ms) || +m[1] < 1 || +m[1] > 9999) { $('dtErr').textContent = 'Choose a year between 1 and 9999.'; return; }
    st.playing = false; setTime(ms); closeSheet('timeSheet');
  });
  document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => {
    const t = nextSunEvent(b.dataset.jump, st.time, st.loc);
    if (!t) { toast('That event does not happen within the next two days at this latitude.'); return; }
    st.playing = false; setTime(t); closeSheet('timeSheet');
    if (b.dataset.jump === 'moonrise') select(cat.bodies[1], { go: true });
    if (b.dataset.jump === 'sunset' || b.dataset.jump === 'sunrise') { const s = sky.update(t, st.loc).bodies.Sun; view.glideTo({ az: s.az, alt: 10, fov: 90 }, 1200, reduced.matches); }
  }));

  // strip
  const track = $('stripTrack');
  track.tabIndex = 0;
  track.setAttribute('aria-label', 'Event timeline. Drag to scrub the date; left and right arrows move one day.');
  let scrub = null;
  track.addEventListener('pointerdown', e => {
    if (e.target.closest('.strip__ev')) return;
    track.setPointerCapture(e.pointerId);
    scrub = { x: e.clientX, t: st.time, moved: false };
  });
  track.addEventListener('pointermove', e => {
    if (!scrub) return;
    const [a, b] = stripWin, w = track.clientWidth;
    const dx = e.clientX - scrub.x;
    if (Math.abs(dx) > 3) scrub.moved = true;
    st.playing = false;
    setTime(scrub.t + dx / w * (b - a), false);
    moveStripMarkers();
  });
  const endScrub = e => {
    if (!scrub) return;
    if (!scrub.moved) {
      const [a, b] = stripWin, r = track.getBoundingClientRect();
      st.playing = false;
      setTime(a + (e.clientX - r.left) / r.width * (b - a));
    } else say(`Date set to ${fmtDate(st.time, st.loc.tz)}.`);
    scrub = null;
    stripWindow();
  };
  track.addEventListener('pointerup', endScrub);
  track.addEventListener('pointercancel', () => (scrub = null));
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepTime((e.key === 'ArrowRight' ? 1 : -1) * 86400 * (e.shiftKey ? 30 : 1)); }
  });
  track.addEventListener('click', e => {
    const b = e.target.closest('.strip__ev'); if (!b) return;
    const ev = events.find(x => x.id === b.dataset.ev); if (ev) openEvent(ev);
  });
  new ResizeObserver(() => renderStrip()).observe(track);
  stripWindow(); renderStrip();

  // events list
  $('eventsBtn').addEventListener('click', () => { renderEventList(currentFilter); toggleSheet('eventsSheet'); });
  let currentFilter = 'upcoming';
  segInit('evFilter', 'f', 'upcoming', f => { currentFilter = f; renderEventList(f); });
  $('eventsList').addEventListener('click', e => {
    const b = e.target.closest('button[data-ev]'); if (!b) return;
    const ev = events.find(x => x.id === b.dataset.ev); if (ev) { closeSheet('eventsSheet', false); openEvent(ev); }
  });

  // location
  $('placeBtn').addEventListener('click', () => toggleSheet('placeSheet'));
  $('presets').innerHTML = PRESETS.map(p => `<li><button type="button" data-id="${p.id}"><b>${esc(p.name)}</b><span>${fmtLatLon(p.lat, p.lon)}</span></button></li>`).join('');
  $('presets').addEventListener('click', e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    setLocation(PRESETS.find(p => p.id === b.dataset.id));
    closeSheet('placeSheet');
  });
  const tzs = (() => { try { return Intl.supportedValuesOf('timeZone'); } catch { return [browserZone || 'UTC']; } })();
  $('tzIn').innerHTML = `<option value="">Automatic</option>` + tzs.map(z => `<option>${z}</option>`).join('');
  $('manualForm').addEventListener('submit', e => {
    e.preventDefault();
    const lat = parseFloat($('latIn').value.replace('−', '-')), lon = parseFloat($('lonIn').value.replace('−', '-'));
    const err = $('coordErr');
    if (!isFinite(lat) || lat < -90 || lat > 90) { err.textContent = 'Latitude must be a number between −90 and 90.'; return; }
    if (!isFinite(lon) || lon < -180 || lon > 180) { err.textContent = 'Longitude must be a number between −180 and 180.'; return; }
    err.textContent = '';
    const g = $('tzIn').value ? { tz: $('tzIn').value, how: 'chosen' } : guessZone(lat, lon, null);
    setLocation({ id: 'custom', name: `${fmtLatLon(lat, lon)}`, lat, lon, elev: 0, tz: g.tz, tzHow: g.how }, g.how !== 'chosen' ? `time zone: ${g.how}` : '');
    closeSheet('placeSheet');
  });
  $('geoBtn').addEventListener('click', () => {
    const hint = $('geoHint');
    if (!('geolocation' in navigator)) { hint.textContent = 'This browser cannot share a location. Pick a place or enter coordinates.'; return; }
    hint.textContent = 'Waiting for your browser…';
    navigator.geolocation.getCurrentPosition(pos => {
      const { latitude: lat, longitude: lon, altitude } = pos.coords;
      setLocation({ id: 'geo', name: 'Your location', lat: +lat.toFixed(4), lon: +lon.toFixed(4), elev: altitude || 0, tz: browserZone || guessZone(lat, lon).tz, tzHow: 'your browser’s time zone' });
      hint.textContent = 'Location set. It is stored only in this browser.';
      closeSheet('placeSheet');
    }, err => {
      hint.textContent = err.code === 1 ? 'Permission was declined. Choose a place below or enter coordinates instead.' : 'Your location could not be determined. Choose a place below or enter coordinates.';
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
  });

  // sheets: close buttons + outside click
  document.querySelectorAll('.sheet [data-close]').forEach(b => b.addEventListener('click', () => closeSheet(b.closest('.sheet').id)));
  $('statusBtn').addEventListener('click', () => {
    const p = $('statusPanel'); p.hidden = !p.hidden; $('statusBtn').setAttribute('aria-expanded', String(!p.hidden)); renderStatus();
  });
  skyEl.addEventListener('pointerdown', () => { if (openSheetId && openSheetId !== 'eventCard') closeSheet(openSheetId, false); $('statusPanel').hidden = true; });
  addEventListener('online', () => { imageryRetry = 0; renderStatus(); }); addEventListener('offline', () => { renderStatus(); toast('You are offline. The catalog sky still works; survey imagery needs a connection.'); });
  $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('The graphics context was lost. Reload the page to restore the sky.'); });
  renderStatus();
}

function closeSearch() {
  $('searchList').hidden = true;
  $('searchInput').setAttribute('aria-expanded', 'false');
  $('searchInput').removeAttribute('aria-activedescendant');
}
function toggleLayer(k) {
  st.layers[k] = !st.layers[k];
  document.querySelector(`.rail__btn[data-layer="${k}"]`)?.setAttribute('aria-pressed', String(st.layers[k]));
  savePrefs();
  const names = { lines: 'Constellation figures', cnames: 'Constellation names', snames: 'Star names', dsos: 'Deep-sky objects', azgrid: 'Alt/az grid', eqgrid: 'Equatorial grid', ground: 'Ground', atmosphere: 'Atmosphere' };
  say(`${names[k]} ${st.layers[k] ? 'on' : 'off'}`);
  if (k === 'ground' && !st.layers[k]) toast('Ground off: you can now see objects below the horizon.');
  if (k === 'atmosphere' && !st.layers[k]) toast('Atmosphere off: no sky glow, extinction or twinkle, so stars show even in daylight.');
}
function toggleNight() {
  const on = !document.body.classList.contains('night');
  document.body.classList.toggle('night', on);
  $('nightBtn').setAttribute('aria-pressed', String(on));
  say(on ? 'Red night-vision light on' : 'Red light off');
}
function togglePlay() { st.playing = !st.playing; if (st.playing && st.rate === 0) st.rate = 1; }
function stepTime(sec) { setTime(st.time + sec * 1000, false); }
function goNow() {
  st.rate = 1; st.playing = true; $('rateSel').value = '1'; $('rateSel2').value = '1';
  setTime(Date.now(), false); st.focus = null;
  say('Returned to the present moment.');
}
function resetView() {
  if (st.scope) setScope(false);
  st.track = false; $('tTrack').setAttribute('aria-pressed', 'false');
  view.glideTo({ az: 180, alt: innerWidth > innerHeight ? 26 : 30, fov: innerWidth > innerHeight ? 100 : 70 }, 1300, reduced.matches);
  say('View reset: facing south.');
}

boot();
