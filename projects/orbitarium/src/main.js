// Orbitarium — orchestration: state, render loop, and the instrument UI.
import { tune } from './tune.js?v=8fc950e9bc';
import { AE, Sky, DEG, RAD, horFromAzAlt, azAltFromHor, vecFromRaDec, raDecFromVec, riseSet, nextSunEvent, moonPhaseName,
  constellationAt, fmtRA, fmtDec, fmtAngle, fmtDate, fmtTime, zoneLabel, localParts, zonedToUtc, pad2, compassPoint, MONTH_NAMES } from './astro.js?v=ca9a40051e';
import { View, bindInput, zoomAt, FOV_MAX } from './view.js?v=4a96ddec31';
import { Catalog } from './catalog.js?v=053a47b661';
import { SkyGL } from './skygl.js?v=28f3142327';
import { Overlay } from './overlay.js?v=132686e732';
import { Gaia } from './gaia.js?v=4dac1d87b9';
import { Sketches } from './sketch.js?v=75aa4c8dee';
import { buildEvents, visibility, KINDS } from './events.js?v=457dada4d5';
import { NOTES } from './notes.js?v=02cf3cbfd6';
import { matched } from './fuzzy.js?v=c078ebd11b';
import { flights, sunlit } from './craft.js?v=d31d36ad78';
import { solarSystem } from './system.js?v=920fec4192';
import { Cosmos } from './cosmos.js?v=69eae0497f';
import { Roam, farOf } from './roam.js?v=4753f1a788';
import { Pairs } from './mates.js?v=a287e0f4b7';
import { worldOf } from './visit.js?v=df29174368';
import { Dive, readStars } from './dive.js?v=f8a2f4152e';
import { visitOf, heartOf, distance, lightYears } from './visit.js?v=df29174368';
import { identify, lookup } from './identify.js?v=c97d9b8c9a';
import { colorWord, blackbody } from './physics.js?v=6eb61a9070';
import { Explorer, Finder } from './explore.js?v=ba58144648';
import * as Place from './place.js?v=e4b9b66b63';
import { plain, alphabet, realmName, anyAddress } from './names.js?v=d1a555749b';
import { here as realm, numberOf } from './universe.js?v=0aa567a5f6';
import { Rubble } from './rubble.js?v=a73a2fb4ef';
import { RIM, OUTSIDE } from './roam.js?v=4753f1a788';
import { Era } from './era.js?v=a117f4461b';
import { here } from './endless.js?v=dfeaeaae72';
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

const prefs = store.get('prefs', {});
const st = {
  loc: store.get('loc', null) || PRESETS[0],
  time: Date.now(), rate: 1, playing: true,
  layers: Object.assign({ lines: true, cnames: true, snames: true, dsos: true, ground: true, atmosphere: true, far: false, orbits: true, swarm: false, blur: true }, prefs.layers),
  sel: null, track: false, focus: null,
  limitNote: null,
};

let deepStars = null, hostStars = null, flightPending = 0;
let roam = null, cat, gl, overlay, gaia, sketches, events = [];
const sky = new Sky();
const view = new View();
const dive = new Dive($('dive'));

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
  const band = new Image();
  band.onload = () => gl.setMilkyWay(band); band.src = 'assets/milkyway-2k.jpg';
  // Everything that gives the sky depth follows once the sky itself is up.
  const json = n => fetch(`data/${n}.json`).then(r => r.json()), hosts = Promise.all(['planets', 'tinted'].map(json)); hosts.catch(() => {});
  // Earth's own maps come at the same time, not after.
  dive.scene('world').then(w => w.all.dress(solarSystem(sky).by.Earth)).catch(() => {});
  const later = Promise.all([flights(), fetch('data/deep.json').then(r => r.json()).then(d => cat.addDeep(d)), fetch('data/stars.bin').then(r => r.arrayBuffer()).then(b => { deepStars = readStars(b); })])
    .then(async () => {
      cat.addDepth(deepStars); deepStars = null; gl.setStars(cat);
      await hosts.then(([d, t]) => { cat.addHosts(d); cat.addTinted(t); cat.addRecords(); const f = cat.faint, pos = new Float32Array(f.length * 3); f.forEach((o, i) => pos.set(o.v, i * 3)); const mag = Float32Array.from(f, o => o.mag); hostStars = { set: gl.place(pos, mag, Float32Array.from(f, o => o.bv), false), pos, mag, objs: f, born: 0 }; }).catch(err => console.warn('planets', err));
      cat.familyOf = (o, letter, sun) => { const sys = visitOf(o, { cat, sky, time: st.time })?.system, l = letter.toLowerCase(), m = () => sys?.mates?.stars.find(m => m.label.toLowerCase() === l), b = (sun ? m() : null) ?? sys?.bodies.find(b => (b.short ?? b.name).toLowerCase() === l) ?? m(); return b && worldOf(sys, b, o); };
      cat.worldIn = (o, name) => { const sys = visitOf(o, { cat, sky, time: st.time })?.system, b = sys?.bodies.find(b => b.name === name); return b ? worldOf(sys, b, o) : o; };
      cat.worlds = name => { const sun = cat.bodies.find(b => b.kind === 'sun'), sys = visitOf(sun, { cat, sky, time: st.time }).system, b = sys.bodies.find(b => b.name.toLowerCase() === name); return b && worldOf(sys, b, sun); };
      cat.addOurs(solarSystem(sky).bodies.map(b => [cat.worlds(b.name.toLowerCase()), b.also])); renderExplore();
      // Three megabytes of double stars, pulsars and black holes: fetched once someone could want them, not while the first picture is still coming.
      let more = null; Object.defineProperty(cat, 'ready', { get: () => more ??= fetch('data/pairs.txt').then(r => r.text()).then(t => {
        cat.pairs = new Pairs(t); cat.partner = (label, s) => cat.standing(label, s);
        // Families put together before the pairs were known are put together again.
        for (const o of cat.made) if (o.system !== dive.visit?.system) { delete o.system; } cat.made.clear(); if (st.sel && !dive.on) { familyKey = ''; renderFacts(true); }
      }).catch(err => console.warn('pairs', err)).then(() => fetch('data/pulsars.json')).then(r => r.json()).then(d => cat.addPulsars(d)).catch(err => console.warn('pulsars', err)).then(() => fetch('data/holes.json')).then(r => r.json()).then(d => cat.addHoles(d, heartOf)).then(() => cat.warm()).then(renderExplore).catch(err => console.warn('black holes', err)) });
    }).catch(err => console.warn('deep catalogue', err));
  // What only the sky from the ground needs waits until someone stands there.
  forGround = () => {
    forGround = () => {}; const moonImg = new Image(); moonImg.decoding = 'async'; moonImg.onload = () => { gl.setMoonTexture(moonImg); st.moonTex = moonImg.naturalWidth; };
    moonImg.src = (Math.min(innerWidth, innerHeight) < 700 || (navigator.deviceMemory || 8) < 4) ? 'assets/moon-lroc-2k.jpg' : 'assets/moon-lroc-4k.jpg';
    later.then(() => { sketches = new Sketches({ dive, gl, sky, cat, time: () => st.time }); });
  };

  gaia = new Gaia({ place: (...a) => gl.place(...a), drop: t => gl.drop(t) });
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
  const place = Place.read(location.search), linked = applyHash(later);
  if (linked) { openedAtNight = null; forGround(); }
  renderPlace();
  requestAnimationFrame(frame);
  later.then(() => setTimeout(() => (window.requestIdleCallback ?? setTimeout)(() => dive.scene('star').catch(() => {})), 2500));
  const lift = () => { $('boot').classList.add('done'); setTimeout(() => { if ($('boot').classList.contains('done')) $('boot').hidden = true; }, 1300); setTimeout(() => cat.ready, place ? 0 : 5000); };
  // The journey begins in space, or wherever a link leads. The sky from the ground is there for whoever asks for it.
  if (linked) setTimeout(lift, 120);
  else { msg.textContent = place ? 'Finding the place' : 'Rising above Earth'; if (place?.t) { st.time = place.t; openedAtNight = null; } else { st.time = Date.now(); openedAtNight = null; } later.then(() => setOut(place ? { place } : 'orbit')).catch(err => { console.warn('start', err); return false; }).then(ok => { if (!ok) renderPlace(); lift(); if (ok && !place) greet(); }); setTimeout(() => { if (!roam?.on) lift(); }, 15000); }
}

/**
 * Deep links: #t=2027-08-02T10:07Z&loc=luxor&az=120&alt=40&fov=30&target=Sun&dive=0.5
 * Every key is optional; invalid values are ignored.
 */
function applyHash(later) {
  const h = new URLSearchParams(location.hash.length > 1 ? location.hash.slice(1) : new URLSearchParams(location.search).has('sky') ? location.search : '');
  if (![...h.keys()].length) return false;
  const num = k => { const v = parseFloat(h.get(k)); return isFinite(v) ? v : null; };
  const loc = PRESETS.find(p => p.id === h.get('loc'));
  if (loc) { st.loc = loc; }
  const lat = num('lat'), lon = num('lon');
  if (lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    const g = guessZone(lat, lon, browserZone);
    st.loc = { id: 'link', name: fmtLatLon(lat, lon), lat, lon, elev: 0, tz: g.tz, tzHow: g.how };
  }
  const t = Date.parse(h.get('t') || '');
  if (isFinite(t)) { st.time = t; st.playing = false; }
  forceBodies = true;
  sky.update(st.time, st.loc);
  const az = num('az'), alt = num('alt'), fov = num('fov');
  if (az !== null) view.az = az;
  if (alt !== null) view.alt = alt;
  if (fov !== null) view.fov = fov;
  view.update();
  const q = h.get('target');
  if (q) later.then(async () => {
    const exact = () => { const r = cat.search(q, 1)[0]; return r && (r.label.toLowerCase() === q.toLowerCase() || r.score >= 90) ? r.obj : null; };
    let o = q.endsWith('*') ? null : exact(); if (!o) { await cat.ready; o = exact() ?? cat.search(q, 1)[0]?.obj ?? await lookup(q).catch(() => null); } if (!o || st.sel) return;
    const u = num('dive');
    select(o, { go: az === null && u === null, announce: false });
    if (u !== null) startDive(o).then(ok => { if (ok) { dive.u = dive.goal = Math.max(0, Math.min(1, u)); } });
  });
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
  gl.resize(W, H, Math.min(dpr, tune.sky)); skyOf = [W, H, dpr, tune.sky];
  overlay.resize(W, H, dpr);
  dive.resize(W, H, Math.min(dpr, 2));
  if (stripReady) renderStrip();
}

/* =================================================================== frame */

let skyOf = null, lowSaid = false;
/** What kind of place this is, as far as the cost of drawing it goes. */
function placeKind() {
  if (!roam?.on) return dive.on ? `d-${dive.visit?.scene}` : 'sky'; const f = roam.focus; if (!f || f.show < 0.3) return roam.cam?.scale > 4e7 ? 'web' : 'space'; const s = f.visit.scene; if (s !== 'world') return s;
  const r = f.scene?.all?.relief, high = roam.pivot && roam.solid?.() ? Math.exp(roam.L) / roam.size - 1 : 1; return high > 0.02 ? 'world' : r?.count > 60 && dive.engine.frame - r.sownAt < 4 ? 'grove' : 'low';
}
function ease_(gap) {
  const e = dive.engine, a = e?.watch, b = roam?.cosmos?.watch; let ms = 0; if (roam?.on && b?.x && (b.fresh || a?.fresh)) { ms = b.ms + (roam.focus && !$('dive').hidden && a ? a.ms : 0); b.fresh = false; if (a) a.fresh = false; }
  tune.frame(gap, placeKind(), ms); if (skyOf && skyOf[3] !== tune.sky) gl.resize(skyOf[0], skyOf[1], Math.min(skyOf[2], skyOf[3] = tune.sky));
}
const era = new Era({ roam: () => roam, time: () => st.time, visit: o => visitOf(o, { cat, sky, time: st.time }), fly: (o, ms) => { select(null); roam.flyTo(o, ms ?? 4200); }, toast: t => toast(t, 5200), objOf: (sys, b) => worldOf(sys, b, sys.owner ?? cat.bodies[0]) ?? cat.bodies.find(x => x.name === b.name), starOf: o => o.kind === 'star' || o.kind === 'sun' ? o : o.owner ?? o.star ?? cat.bodies[0], changed: () => { familyKey = ''; if (st.sel) renderFacts(true); } });
let last = performance.now(), lastBodies = -Infinity, lastFacts = 0, lastClock = 0;
/** The arrow keys, a little each frame, setting off and stopping softly. */
const turning = [0, 0];
function turnByKeys(dt) {
  const on = (a, b) => downKeys.has('arrow' + a) - downKeys.has('arrow' + b), fast = downKeys.has('shift') ? 2.4 : 1, k = 1 - Math.exp(-dt * 8), want = [on('right', 'left') * fast, on('up', 'down') * fast]; for (const i of [0, 1]) turning[i] += (want[i] - turning[i]) * k;
  if (Math.abs(turning[0]) + Math.abs(turning[1]) < 0.002) { turning[0] = turning[1] = 0; return; } touched = performance.now(); rested = false; const x = turning[0] * dt, y = turning[1] * dt;
  if (roam?.on) { roam.drag(-x * 620, y * 620); roam.spinning = [0, 0]; } else if (dive.on) dive.drag(-x * 620, y * 620);
  else { view.anim = null; const step = Math.max(0.01, view.fov * 0.75); view.az += x * step / Math.max(0.2, Math.cos(view.alt * DEG)); view.alt += y * step; view.update(); if (st.track) { st.track = false; $('tTrack').setAttribute('aria-pressed', 'false'); } }
}
function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000); ease_((now - last) / 1000);
  last = now;
  if (st.playing) st.time += dt * 1000 * st.rate;
  if (!isFinite(st.time) || st.time < -8.64e15 || st.time > 8.64e15) st.time = Date.now();

  const full = Math.abs(st.time - lastBodies) > (st.rate > 600 ? 60e3 : 1000) || forceBodies;
  sky.update(st.time, st.loc, full);
  if (full) { lastBodies = st.time; forceBodies = false; }

  if (st.track && st.sel && !view.anim && !(dive.on && dive.u > 0.04) && st.sel.kind !== 'constellation') {
    const d = dirOfSel();
    if (d) { const h = sky.toHor(d); const p = azAltFromHor(h); view.az = p.az; view.alt = p.alt; view.update(); }
  }
  turnByKeys(dt);
  if (roam?.on) { drawRoam(now, dt); requestAnimationFrame(frame); return; }
  view.step(now);
  if (st.lock && !dive.on) stepLock(dt);
  if (dive.on) stepDive(dt);
  if (dive.on && !dive.flight && !dive.look) { if (st.goCore && dive.visit.scene === 'galaxy') { if (dive.u < 0.97) dive.fly(1, 2600); else { st.goCore = false; toCore(); } } else if (st.thenHop && dive.u > 0.05 && dive.visit.system === st.thenHop.system) { const o = st.thenHop; st.thenHop = null; hopTo(o); } }
  drawSky(now, dt); followSky(now);
  if (now - lastClock > (dive.on ? 90 : 250)) { renderClock(); renderReadouts(); lastClock = now; }
  if (st.sel && !dive.on && now - lastFacts > 600) { renderFacts(false); lastFacts = now; }
  requestAnimationFrame(frame);
}

function drawSky(now, dt) {
  // --- data limits for the current target and source
  const gone = dive.on ? smooth(0.002, 0.03, dive.u) : 0, u = dive.on ? dive.u : 0;
  if (!dive.on) {
  view.minFov = minFovNow();
  view.maxFov = FOV_MAX;
  if (view.fov < view.minFov + 1e-9) view.fov = view.minFov;
  view.update();
  }

  // --- sky conditions
  const sunAlt = sky.sunAlt, moon = sky.bodies.Moon;
  const atmo = st.layers.atmosphere;
  const lp = LP[st.loc.lp] ?? LP.rural;
  // Solar eclipse: fraction of the Sun's disk still uncovered dims the daylit sky.
  const sunB = sky.bodies.Sun;
  const uncovered = 1 - diskOverlap(sunB.eqj, sunB.radiusDeg, moon.eqj, moon.radiusDeg);
  st.uncovered = uncovered;
  const twilight = smooth(-18, 0, sunAlt) * Math.pow(Math.max(uncovered, 1e-4), 0.35);
  const moonLight = moon.alt > 0 ? Math.pow(moon.phase, 1.5) : 0;
  let lim = atmo ? lp.lim - 7.5 * Math.pow(twilight, 0.55) - 0.8 * moonLight : 6.8;
  // A narrower view gathers fainter stars, as a larger telescope would.
  lim += Math.max(0, 5.2 * Math.log10(50 / view.fov));
  const dayDim = atmo ? smooth(-6, 8, sunAlt) : 0;
  st.limMag = lim; st.dayDim = dayDim;

  const dark = atmo ? (1 - smooth(-16, -7, sunAlt)) * (1 - 0.35 * moonLight) : 1, near = smooth(26, 5, view.fov);
  const reach = Math.hypot(view.W, view.H) / 2 / view.pxPerDeg();
  const land = st.layers.ground ? 1 - gone : 0, air = 1 - smooth(0, 0.1, u);
  const squares = dark > 0.05 && !(land > 0.5 && view.alt < -reach) ? gaia.want(sky.toEqj(view.f), reach, lim) : [];
  if (hostStars && view.fov < 8) squares.push(hostStars);
  const plates = dark > 0.05 && sketches ? sketches.list(view).filter(s => !(land > 0.5 && sky.toHor(s.v)[2] < 0)) : [];
  const goal = dive.on ? dive.target : null, own = goal?.inside ?? goal;
  if (own) for (const s of plates) if (s.o === own) s.fade = 1 - gone;
  // Nothing moves behind a journey that only zooms: the last picture of the sky still holds.
  const same = `${view.f}|${view.scale}|${gone > 0.999 && air < 0.001}|${squares.length}|${plates.length}|${dive.spark?.toFixed(2)}|${lim.toFixed(2)}`;
  const still = dive.on && gone > 0.999 && air < 0.001 && same === lastSky && now - lastChange > 900; if (same !== lastSky) lastChange = now; lastSky = same;
  if (!still || dive.wantSky) { dive.wantSky = false;
  gl.render(view, sky, {
    sunHor: f32(sky.bodies.Sun.hor), moonHor: f32(moon.hor), moonLight, sunVis: Math.pow(Math.max(uncovered, 2e-4), 0.6),
    atmo, ground: land > 0.5, land, air, lp: atmo ? lp.glow : 0,
    mw: (atmo ? (1 - smooth(-18, -10, sunAlt)) * (1 - 0.7 * moonLight) * (1 - lp.glow * 0.75) : 1) * (1 - 0.96 * smooth(12, 2, view.fov)),
    limMag: lim, squares, plates, deep: dark, faint: near, spike: near, dim: 1 - 0.7 * near * dark, twinkle: reduced.matches ? 0 : atmo ? 0.6 : 0,
    time: now / 1000, starSize: view.fov < 1 ? 0.8 : 1,
    bodies: gone < 1 ? bodyParams(lim, 1 - gone) : [], gone: own?.kind === 'star' ? [...dirOfSel(own), 1 - gone + gone * dive.spark] : null, goneArea: own?.deep?.r && gone > 0.5 ? [...own.v, Math.cos(own.deep.r / (own.deep.seen ?? own.deep.pc) * 0.8)] : null,
  });
    if (dive.on && (/^(hole|neutron)$/.test(dive.visit.scene) || dive.visit.open.hole) && !dive.held) dive.engine.backdrop($('gl'));
  }
  $('gl').style.opacity = dive.on && dive.veil < 1 ? (1 - gone + gone * dive.veil).toFixed(3) : '';
  if (dive.on) { dive.render(Math.max(dt, 0.001)); $('dive').style.opacity = dive.hopped || dive.held ? 1 : gone; if (sinking) sinking(); }
  if (now - lastReserve > 400) { reserved = reserveUI(); lastReserve = now; applyShift(); }
  if (dive.on && gone > 0.02) {
    const cam = dive.now, k = -(cam.look[0] * cam.n[0] + cam.look[1] * cam.n[1] + cam.look[2] * cam.n[2]), at = v => cam[v][0] * cam.n[0] + cam[v][1] * cam.n[1] + cam[v][2] * cam.n[2];
    const x = view.W / 2 - at('right') / Math.max(k, 0.01) * dive.focal, y = view.H / 2 + at('up') / Math.max(k, 0.01) * dive.focal;
    const marks = dive.marks.map(m => ({ ...m, obj: objOf(m.body) })).filter(m => m.obj);
    overlay.draw(view, sky, cat, { layers: { snames: st.layers.snames && !dive.held && dive.visit.scene !== 'galaxy' }, limMag: lim, dayDim: 0, reserved, img: near, away: true, marks, cover: k > 0 ? [x, y, Math.min(1e4, dive.disc || (dive.visit.scene === 'world' || dive.visit.scene === 'star' ? 0 : 0.8 * dive.focal / Math.max(0.3, dive.alt)))] : [0, 0, 1e5] }, st.sel);
  } else overlay.limit = lim, overlay.draw(view, sky, cat, { lock: lockSpot(), layers: st.layers, limMag: lim, dayDim, focus: st.focus, reserved, img: near }, st.sel);

  photograph(); develop();
}

/* =================================================================== loose among the stars */

let forGround = () => {}; const downKeys = new Set(); let ghostFor = null, leaving = false, lastNames = -1e9, roamNames = [], roamLines = [], hintUntil = 0;
/** Keep the picture of this moment on top, and let it melt once the next one is ready. */
function photo() { return new Promise(done => { ghostFor = done; lastSky = ''; dive.wantSky = true; }); }
function photograph() {
  if (!ghostFor) return; const done = ghostFor, g = $('ghost'), a = $('gl'), c = g.getContext('2d'); ghostFor = null; g.width = a.width; g.height = a.height; g.getAnimations().forEach(x => x.cancel());
  c.fillStyle = '#020306'; c.fillRect(0, 0, g.width, g.height); c.globalAlpha = a.style.opacity === '' ? 1 : +a.style.opacity; c.drawImage(a, 0, 0); if (!$('dive').hidden) { c.globalAlpha = +$('dive').style.opacity; c.drawImage($('dive'), 0, 0, g.width, g.height); } c.globalAlpha = 1; g.hidden = false; done();
}
function melt(ms = 900) { const g = $('ghost'); if (g.hidden) return; g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced.matches ? 1 : ms, easing: 'ease-in-out' }).finished.then(() => (g.hidden = true)).catch(() => {}); }
/** Leave the sky, or a journey, for open space. how: 'lift' from the ground here, 'loose' from wherever we are, or a world to stand on. */
async function setOut(how) {
  if (leaving || roam?.on) return false; if (!cat.worlds) { toast('Still loading the star map. Try again in a moment.'); return false; }
  leaving = true; const mine = ++flightPending;
  try {
    roam ??= Object.assign(new Roam({ dive, cosmos: new Cosmos(gl, cat), sky, cat, time: () => st.time }), { named: (x, y) => overlay.pick(x, y), onNear: o => select(o), onFloor: roamFloor, onRise: () => (hintUntil = 0), onArrive: () => renderFacts(true), onWorld: () => { if (st.sel) select(null); lastNames = -1e9; } });
    if (how === 'orbit') roam.cosmos.hold = new Promise(go => { roam.cosmos.go = go; setTimeout(go, 6000); }); if (!roam.cosmos.up) busy('Unfolding the universe'); await roam.ready(); busy(''); if (mine !== flightPending) return false; if (cat.stars.length + (cat.faint?.length ?? 0) + 1 !== roam.cosmos.starOf.length) roam.cosmos.placeStars();
    for (let i = 0; sketches?.working && i < 40; i++) await new Promise(r => setTimeout(r, 50)); if (sketches) sketches.off = true;
    $('toast').hidden = true; clearTimeout(toastT); if ($('boot').classList.contains('done')) await photo(); const was = dive.on && { o: dive.target, eye: dive.now ?? dive.eye(), unit: dive.visit.unit, flat: /^(galaxy|cloud|lens)$/.test(dive.visit.scene) }, target = st.sel;
    if (dive.on) endDive(); if (st.sel !== target) st.sel = target; view.anim = null; st.lock = null; st.track = false; pressTrack();
    if (how === 'orbit') { await roam.orbit(); roam.on = true; setTimeout(roam.cosmos.go, 400); }
    else if (how.place) await Place.open(roam, how.place, placeTools);
    else if (typeof how === 'object') { roam.set(how, [1, 0, 0], 2); roam.on = true; roam.land(how); await roam.settle(); }
    else if (was) await roam.loose(was.o, { ...was.eye, unit: was.unit, flat: was.flat });
    else await roam.lift({ zenith: [...sky.toEqj([0, 0, 1])], look: [...sky.toEqj(view.f)], up: [...sky.toEqj(view.u)] });
    if (how === 'loose') roam.free(); if (/^(lift|orbit)$/.test(how)) { if (st.sel === target) select(null); } else if (how.place) select(roam.pivot ?? roam.stand?.o ?? null, { announce: false });
    document.body.classList.add('away', 'roam'); $('roamBar').hidden = false; $('roamPad').hidden = !matchMedia('(pointer: coarse)').matches; roamHint(); if (st.sel) renderFacts(true); melt(); return true;
  } catch (err) { console.warn('set out', err); busy(''); if (roam?.on) comeHome(true); $('ghost').hidden = true; toast(`Space could not be opened: ${err.message}.`, 6000); return false; }
  finally { leaving = false; }
}
function roamHint(text) { const seen = store.get('hints', 0); if (!text && !roam.stand) { if (seen >= 3) return; store.set('hints', seen + 1); } const touch = matchMedia('(pointer: coarse)').matches; $('roamHint').textContent = text ?? (roam.stand ? touch ? 'Drag to look around. Bring two fingers together to lift off.' : 'Drag to look around. Scroll out to lift off.' : touch ? 'Pinch to zoom. Double-tap anything to fly there.' : 'Scroll to zoom. Double-click anything to fly there. WASD to steer.'); $('roamHint').hidden = false; hintUntil = performance.now() + 9000; }
/** The universe one is in, by name. */
const realmTitle = (a = realm.name) => { const n = a ? realmName(a, numberOf(a)) : 'Our universe'; return n.length > 32 ? n.slice(0, 31) + '…' : n; };
const greet = () => { if (!store.get('hinted2', false)) { store.set('hinted2', true); hintUntil = performance.now() + 14000; } };
/** Earth again, from wherever one has strayed to. */
async function homeward() {
  if (leaving || !roam?.on) return; keepPlace(); const earth = cat.worlds('earth'); if (roam.exit?.done) { bound = earth; return; } if (roam.pivot === earth && realm.ours) return; if (!realm.ours || Math.hypot(...roam.P) > 1.05 * RIM) { bound = earth; await crossTo('', true); if (!roam.on) return; if (bound !== earth) return flyTo(bound); } select(null); roam.flyTo(earth, reduced.matches ? 300 : Math.hypot(...roam.P) > 2 * RIM ? 8500 : 6000);
}
/** Step across to another universe, and come to it from its edge. */
let bound = null;
/** through: on to something in there, without stopping before it. */
async function crossTo(name, through = false) {
  if (name === realm.name) return; keepPlace(); select(null);
  if (!reduced.matches && !roam.cosmos.failed) { if (await roam.leave(name, through) && roam.on) { if (!through) { roam.exit = null; roam.v = [0, 0, 0]; } return; } if (!roam.on) return; }
  await photo(); if (!roam.on) return; const way = roam.look; roam.exit = roam.pivot = roam.stand = roam.flight = roam.mark = null; roam.lens = roam.lensGoal = 1; roam.world(name); roam.S = way.map(v => -v * OUTSIDE); roam.e = [0, 0, 0]; roam.body = null; roam.v = [0, 0, 0]; roam.reach = OUTSIDE * 3.0857e13; roam.wait = 0; melt();
}
const placeTools = {
  find: async q => { if (!q) return null; const one = () => { const r = cat.search(q, 1)[0] ?? cat.search(q.split(' · ')[0], 1)[0]; return r && (r.label.toLowerCase() === q.toLowerCase() || titleOf(r.obj).toLowerCase() === q.toLowerCase() || r.score >= 90) ? r.obj : null; }; return one() ?? (await cat.ready, one()); },
  world: (o, name) => { const sys = visitOf(o, { cat, sky, time: st.time })?.system, full = plain(`${titleOf(sys?.owner ?? o)} ${name}`), b = sys?.bodies.find(b => b.name === name || plain(b.name) === full) ?? sys?.mates?.stars.find(m => (m.label ?? m.name) === name); return b ? worldOf(sys, b, o) : null; },
  visit: o => visitOf(o, { cat, sky, time: st.time }), earth: name => cat.worlds(String(name ?? 'earth').toLowerCase()) ?? cat.bodies.find(b => b.name === name) ?? cat.worlds('earth'),
};

/* ---------- the address follows the camera ---------- */
let wrote = '', wroteTime = 0, lastWrite = 0, stillSince = 0, touched = 0, rested = false, shotFor = null, noShots = false; const sent = new Map();
/** A link someone came by, until its picture has been taken. */
let cameBy = Place.read(location.search) || new URLSearchParams(location.search).has('sky') ? location.search : '';
/** pose: where one stands, without the time. The time alone is written again now and then, sooner when it runs fast. */
function address(now, pose, whole, exact) {
  if (pose !== wrote) stillSince = now; if (!exact) rest(now); if (pose === wrote && !exact && Math.abs(st.time - wroteTime) < 1e4) return;
  wrote = pose; wroteTime = st.time; try { history.replaceState(history.state, '', `${location.pathname}?${whole}`); } catch { /* some browsers count these */ }
}
function follow_(now, exact = false) {
  if (!exact && now - lastWrite < 420 || leaving || !roam?.on) return; lastWrite = now; const q = Place.write(roam, { time: st.time, title: o => plain(titleOf(o)) }); address(now, Place.same(q), Place.join(q), exact);
}
/** From the ground, the address says which way one looks. Where someone lives is nobody's business: only a rough spot is written. */
function followSky(now, exact = false) {
  if (!exact && now - lastWrite < 900 || !dive || roam?.on || leaving || !$('boot').hidden) return; lastWrite = now; const r = v => +v.toFixed(view.fov < 2 ? 5 : 2), known = PRESETS.some(p => p.id === st.loc.id), to = dive.on && !dive.hopped && !dive.held ? `&target=${encodeURIComponent(titleOf(dive.target))}&dive=${+dive.u.toFixed(5)}` : '', s = `sky=1&az=${r(view.az)}&alt=${r(view.alt)}&fov=${+view.fov.toPrecision(5)}&${known ? `loc=${st.loc.id}` : `lat=${Math.round(st.loc.lat)}&lon=${Math.round(st.loc.lon)}`}${to}`;
  address(now, s, `${s}&t=${new Date(st.time).toISOString()}`, exact);
}
/** Once the view has come to rest its picture is taken, so that the link has one however it gets copied. */
function rest(now) {
  if (roam?.on && (roam.flight || roam.exit)) { touched = now; rested = false; } if (rested || document.hidden) return;
  // The ground turns under whoever stands on it, so there it is enough that nobody has touched anything for a while.
  if ((now - stillSince > 1500 || now - touched > 4000) && !(roam?.on && roam.focus && roam.focus.show < 0.98)) { rested = true; leaveShot(); }
}
/** A photograph of the view without anything written over it, the size link previews are. */
const shoot = () => new Promise(done => { shotFor?.(null); shotFor = done; });
function develop() {
  if (!shotFor) return; const done = shotFor, a = $('gl'), b = $('dive'), c = document.createElement('canvas'), g = c.getContext('2d'); shotFor = null; c.width = 1200; c.height = 630; const k = Math.max(1200 / a.width, 630 / a.height), w = a.width * k, h = a.height * k, at = [(1200 - w) / 2, (630 - h) / 2, w, h];
  g.fillStyle = '#020306'; g.fillRect(0, 0, 1200, 630); g.imageSmoothingQuality = 'high'; g.globalAlpha = a.style.opacity === '' ? 1 : +a.style.opacity; g.drawImage(a, ...at); if (!b.hidden) { g.globalAlpha = +b.style.opacity; g.drawImage(b, ...at); } c.toBlob(done, 'image/jpeg', 0.88);
}
/** Leave the picture with the link, so that whoever is sent it sees this very view on its card. */
async function leaveShot() {
  if (leaving || noShots || !dive || !roam?.on && !$('boot').hidden) return; const now = performance.now(); (roam?.on ? follow_ : followSky)(now, true); const pose = wrote, q = location.search;
  if (!pose || Math.abs((sent.get(pose) ?? -1e15) - st.time) < 2e4) return; sent.set(pose, st.time); if (sent.size > 500) sent.delete(sent.keys().next().value);
  // The link one came by gets this picture too, unless it led nowhere or one has moved on.
  const first = cameBy; cameBy = ''; const p = first && Place.read(first), both = first && first !== q && (!p || !p.dir || roam?.pivot || roam?.stand || roam?.focus) ? [q, first] : [q];
  const pic = await Promise.race([shoot(), new Promise(r => setTimeout(r, 1500))]); if (!pic) { sent.delete(pose); return; }
  for (const to of both) try { const r = await fetch(`shot.php${to}`, { method: 'POST', body: pic, headers: { 'Content-Type': 'image/jpeg' }, keepalive: pic.size < 60000 }); if (r.status === 501 || r.status === 404) noShots = true; } catch { sent.delete(pose); }
}
async function share() {
  const b = $('roamShare'); b.setAttribute('aria-busy', 'true'); await leaveShot(); b.removeAttribute('aria-busy'); const url = location.href, title = `${$('roamWhere').textContent} · Orbitarium`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied. It opens on exactly this view.'); } catch { toast('The link to this view is in the address bar.'); }
}
/** Before setting off, leave this place behind in the browser's history: Back then means back here. */
function keepPlace() { if (!roam?.on || roam.flight || roam.exit) return; follow_(performance.now(), true); try { history.pushState({ orbit: true }, '', location.href); } catch { /* likewise */ } }
addEventListener('popstate', async () => {
  const p = Place.read(location.search); if (!roam?.on || leaving || !p) return; leaving = true;
  try { await photo(); await Place.open(roam, p, placeTools); if (p.t) st.time = p.t; select(roam.pivot ?? roam.stand?.o ?? null, { announce: false }); } catch (err) { console.warn('back', err); } finally { leaving = false; wrote = ''; melt(); }
});

/* ---------- the ladder: how far out ---------- */
const LEVELS = [['Earth', 0], ['Planets', 7.2e-5], ['Stars', 22], ['Galaxy', 4.6e4], ['Galaxies', 5e6], ['Cosmic web', 4.5e8], ['Universe', 3.9e10], ['Multiverse', 2.4e11]];
function markLevel() {
  const s = roam.stand ? 0 : Math.max(roam.cam.scale, roam.pivot || roam.flight ? 0 : Math.min(1e30, roam.reach / 3.0857e13)); let k = 0; for (let i = 1; i < LEVELS.length; i++) if (s > Math.sqrt(Math.max(LEVELS[i - 1][1], 1e-9) * LEVELS[i][1])) k = i; if (k === 0 && !(realm.ours && Math.hypot(...roam.cam.P) < 1e-4 && (roam.pivot?.body?.name === 'Earth' || roam.stand))) k = -1;
  $('ladder').querySelectorAll('button').forEach((b, i) => i === k ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
}
async function goLevel(i) {
  document.body.classList.remove('climbing'); if (!roam?.on || leaving) return; if (i === 0) return homeward(); keepPlace(); if (roam.level(LEVELS[i][1])) { if (roam.pivot !== st.sel) select(null); return; }
  if (i > 2) return; const sun = cat.bodies[0]; await flyTo(sun); if (roam.flight) roam.flight.to = Math.log(LEVELS[i][1] * 3.0857e13); select(null);
}
/* ---------- anywhere at all ---------- */
/** Every place in the universe is as likely as any other: a point is thrown into all of space, and whatever stands nearest is the goal. */
async function anywhere() {
  if (!roam?.on && !await setOut(dive.on ? 'loose' : 'orbit')) return; if (roam.exit) return; const C = roam.cosmos; await C.whole; if (C.failed) return toast('The map of galaxies did not load, so there is nowhere to go yet.');
  if (Math.hypot(...roam.P) > 1.2 * RIM) { bound = null; await crossTo(anyAddress(), true); toast(`Off to the universe ${realmTitle()}.`); }
  let g = null; for (let i = 0; i < 30 && !g; i++) { const z = Math.random() * 2 - 1, a = Math.random() * 6.2831853, r = 13400 * Math.cbrt(Math.random()), s = Math.sqrt(1 - z * z); g = C.nearestGalaxy([r * s * Math.cos(a), r * s * Math.sin(a), r * z]); } if (!g) return;
  const o = g.tile ? C.islandAt(g.tile, g.id) : C.realObject(g.real), dice = Math.random(); let goal = o; if (dice > 0.24) goal = lodger(o, dice > 0.46) ?? o;
  toast(`Off to ${titleOf(goal)}, ${lightYears(Math.hypot(...roam.place(goal).S))} ${realm.ours ? 'away' : 'from the middle of this universe'}.`); await flyTo(goal);
}
/** Some star of a galaxy, or a world of one. */
function lodger(o, wantWorld) {
  const v = visitOf(o, { cat, sky, time: st.time }), C = roam.cosmos; if (v?.scene !== 'galaxy') return null; const G = roam.place(o).S, a = Math.random() * 6.2831853, r = o.deep.r * (0.12 + 0.72 * Math.sqrt(Math.random())); roam.settleHost(o, G); const H = roam.host, S = G.map((x, i) => x + H.u[i] * r * Math.cos(a) + H.w[i] * r * Math.sin(a)); roam.anchor(S); C.grow(roam.inner(S)); const rows = C.grownRows ?? []; let star = null;
  for (let i = 0; i < 60 && rows.length; i++) { star = roam.settler(rows[Math.floor(Math.random() * rows.length)]); if (!wantWorld) return star; const sys = visitOf(star, { cat, sky, time: st.time })?.system, all = (sys?.bodies ?? []).filter(b => !b.mini); if (all.length) return worldOf(sys, all[Math.floor(Math.random() * all.length)], star); }
  return star;
}
async function comeHome(now) {
  if (!roam?.on) return; forGround(); if (!now) await photo(); roam.close(); const cv = $('dive'); cv.hidden = true; $('gl').style.opacity = ''; if (sketches) sketches.off = false;
  for (const id of ['roamBar', 'roamPad', 'roamHint']) $(id).hidden = true; document.body.classList.remove('away', 'roam'); st.sel = null; $('target').hidden = true; document.body.classList.remove('picked'); view.fov = Math.min(view.fov, 110); view.update(); forceBodies = true; lastSky = ''; melt();
}
/** Scrolled down to the ground: on Earth that is home, elsewhere it is somewhere to stand. */
function roamFloor() { const o = roam.pivot, v = roam.thing; if (o?.body?.name === 'Earth') comeHome(); else if (v?.scene === 'world') standOn(o); }
/** Down among the rocks of a ring; first to its planet, if we are elsewhere. */
function intoRing(o) {
  if (!roam?.on || !o) return; const name = o.body?.name ?? o.name, near = () => roam.focus?.visit.open.body?.name === name && !roam.flight, go = () => { if (roam.dip(o)) { roamHint('W A S D to fly among the rocks. Scroll to go nearer or away.'); return true; } };
  if (near() && go()) return; if (!near()) flyTo(o); const until = performance.now() + 15000, wait = setInterval(() => { if (performance.now() > until || near() && go()) clearInterval(wait); }, 200);
}
/** Over the treetops of a world that has any; first to that world, if we are elsewhere. */
function intoWoods(o) {
  if (!roam?.on || !o) return; const name = o.body?.name ?? o.name, near = () => roam.focus?.visit.open.body?.name === name && !roam.flight, go = () => { if (roam.stand) roam.rise(); if (roam.toWoods(o)) { roamHint('Scroll down to walk under the trees. Drag to look around.'); return true; } };
  if (near() && go()) return; if (!near()) flyTo(o); const until = performance.now() + 40000, wait = setInterval(() => { if (performance.now() > until || near() && go()) clearInterval(wait); }, 200);
}
async function standOn(o) {
  if (!roam?.on) { if (await setOut(o)) say(`Standing on ${titleOf(o)}.`); return; }
  if (o.body?.name === 'Earth') return comeHome(); if (leaving) return; leaving = true; try { await photo(); if (roam.land(o)) await roam.settle(); roamHint(); renderFacts(true); } finally { leaving = false; melt(); }
}
const CLUSTERS = [['Virgo Cluster', 187.7, 12.4, 16.5], ['Fornax Cluster', 54.6, -35.5, 19], ['Centaurus Cluster', 192.2, -41.3, 52], ['Hydra Cluster', 159.2, -27.5, 58], ['Norma Cluster', 248, -60.9, 68], ['Perseus Cluster', 49.95, 41.5, 74], ['Leo Cluster', 176, 19.8, 94], ['Coma Cluster', 194.9, 28, 100], ['Hercules Cluster', 241.3, 17.7, 158], ['Shapley Supercluster', 202, -31.5, 200]].map(([n, a, d, r]) => ({ n, p: [...vecFromRaDec(a, d)].map(v => v * r * 1e6) }));
let figureStars = null;
/** The names worth reading from here. */
function roamLabels() {
  const C = roam.cosmos, P = roam.cam.P, out = Math.hypot(...P), wide = Math.max(out, roam.cam.scale), rows = [], put = (p, o) => rows.push({ p, r: 0, ...o });
  if (!realm.ours || out > 1.15 * RIM) {
    const M = C.many; if (Math.max(out, roam.cam.scale) > 1.9e10 && M?.list) { const top = []; for (const o of M.list) { const c = M.place(o), d = c.map((v, i) => v - P[i]), l = Math.hypot(...d), px = M.size(o) / l * roam.cam.focal; if (px > 16) top.push([px, o, c]); if (top.length > 60) break; } top.sort((a, b) => b[0] - a[0]); for (const [, o, c] of top.slice(0, 14)) { const n = M.name(o); put(c, { text: realmTitle(n), tone: n ? undefined : 'planet', big: true }); } }
    roamLines = []; return rows;
  }
  if (wide < 8000 && st.layers.snames && roam.night > 0.3) {
    const A = C.starAt, M = C.starAbs, top = []; for (let i = 1; i < M.length; i++) { const o = C.starOf[i]; if (!o.name && !o.desig) continue; const r = Math.hypot(A[i * 3] - P[0], A[i * 3 + 1] - P[1], A[i * 3 + 2] - P[2]), m = M[i] + 5 * Math.log10(r / 10 + 1e-12) - (o.name ? 0.9 : 0); if (m < 3.4 && r > 0.02) top.push([m, i]); } top.sort((a, b) => a[0] - b[0]);
    for (const [, i] of top.slice(0, 46)) put([A[i * 3], A[i * 3 + 1], A[i * 3 + 2]], { text: cat.starLabel(C.starOf[i]), obj: C.starOf[i] });
  }
  if (out > 0.02 && wide < 3000) rows.unshift({ p: [0, 0, 0], r: 0, text: 'Sun', obj: cat.bodies[0], tone: 'planet' });
  if (wide > 1.2e4 && wide < 3e8) rows.unshift({ p: wide < 1.5e5 ? [0, 0, 0] : [...roam.cosmos.constructor.middle], r: 0, text: wide < 1.5e5 ? 'You are from here' : 'Milky Way', tone: 'planet' });
  if (wide > 5e4 && wide < 6e7) for (const o of cat.dsos) if (o.name && o.deep?.r && /^(s|e|i|sd|s0|g)$/.test(o.type)) { const d = Math.hypot(...[0, 1, 2].map(i => o.v[i] * o.deep.pc - P[i])); if (d < wide * (o.lots ? 1.1 : 5)) put([...o.v].map(v => v * o.deep.pc), { text: o.extra && !/^NGC/.test(o.id) ? o.id : o.name, obj: o, tone: 'dso' }); }
  if (roam.cam.scale > 1.2e7 && roam.cam.scale < 7e8) for (const c of CLUSTERS) put(c.p, { text: c.n, big: true });
  const au = Math.max(out, roam.cam.scale) * 206264.8; if (!roam.stand && au > 1.6 && au < 260) for (const [text, r, lo, hi] of [['Asteroid belt', 2.75, 1.6, 22], ['Jupiter’s Trojans', 5.2, 5, 26], ['Kuiper belt', 43, 28, 260]]) if (au > lo && au < hi) {
    let a; if (r === 5.2) { const j = solarSystem(sky).by.Jupiter.p; a = j; const n = [0, -0.3978, 0.9175], k = 0.5, c = [n[1] * j[2] - n[2] * j[1], n[2] * j[0] - n[0] * j[2], n[0] * j[1] - n[1] * j[0]]; a = j.map((v, i) => v * k + c[i] * 0.866); } else { const q = roam.right, n = [0, -0.3978, 0.9175], d = q[1] * n[1] + q[2] * n[2]; a = q.map((v, i) => v - n[i] * d); }
    const l = Math.hypot(...a); put(a.map(v => v / l * r / 206264.8), { text, tone: 'dso' }); }
  // The strange things, while they are near enough to be worth a detour.
  for (const o of [...(realm.ours ? cat.wonders ?? [] : []), ...(roam.adrift ?? [])]) { if (o.quiet && o.what !== 'void' && o.type !== 'bang' || o === roam.pivot || o.id === roam.pivot?.id) continue; const w = o.v.map(v => v * o.deep.pc), d = Math.hypot(...w.map((v, i) => v - P[i])), r = o.deep.r; if (o.what === 'void' ? roam.cam.scale > r * 0.6 && roam.cam.scale < r * 7 && d < r * 9 : d < Math.max(r * (o.endless ? 70 : 260), o.deep.pc < 6e3 && !o.endless ? 60 : 0) && roam.cam.scale < d * 40 || o.deep.pc > 1e8 && roam.cam.scale > 5e6 && roam.cam.scale < 2.5e9 && d < roam.cam.scale * 3) put(w, { text: o.id.split(' of Home of ')[0], obj: o, tone: 'dso', big: o.what === 'void' }); }
  roamLines = []; if ((roam.stand ? st.layers.lines : out < 0.05 && st.layers.far) && roam.night > 0.3) {
    figureStars ??= cat.constellations.flatMap(c => c.lines.flatMap(l => l.slice(1).map((b, i) => [l[i], b].map(([ra, dec]) => { const v = [...vecFromRaDec(ra, dec)]; let best = 0, near = -1; for (let k = 0; k < cat.stars.length; k++) { if (cat.starMag[k] > 6.8) break; const d = v[0] * cat.starPos[k * 3] + v[1] * cat.starPos[k * 3 + 1] + v[2] * cat.starPos[k * 3 + 2]; if (d > near) { near = d; best = k; } } const j = C.indexOf.get(cat.stars[best]); return j ? [...C.starAt.subarray(j * 3, j * 3 + 3)] : v.map(x => x * 100); }))));
    if (out < 60) roamLines = figureStars;
  }
  return rows;
}
/** Which part of everything this is. */
function whereabouts() {
  const P = roam.cam.P, out = Math.hypot(...P), pivot = roam.pivot, d = pivot ? roam.L && Math.exp(roam.L) : 0, wide = Math.max(out, d / 3.0857e13), f = roam.focus;
  if (pivot?.bang && !roam.flight) return [titleOf(pivot), `${pivot.typeName} · ${distance(d)} away`]; if (roam.stand) return [`${roam.stand.o.body?.kind === 'air' && roam.stand.o.body.name !== 'Earth' ? 'In the clouds of' : 'Standing on'} ${titleOf(roam.stand.o)}`, out > 0.01 ? `${lightYears(out)} from ${realm.ours ? 'the Sun' : 'its middle'}` : `${distance(Math.hypot(...roam.body.p))} from the Sun`];
  const where = f && f.show > 0.5 && f.visit.system && (f.visit.system.name !== 'Sun' || out < 0.5) ? f.visit.system.name === 'Sun' ? 'The Solar System' : `Near ${f.visit.system.name}` : roam.cam.host ? `Inside ${titleOf(roam.host.o)}` : out > 1.3 * RIM ? 'Between universes' : wide > 1.2e10 ? realm.ours ? 'All we can ever see' : `The universe ${realmTitle()}` : wide > 7e7 ? 'The cosmic web' : wide > 3e6 ? 'Among the galaxies' : wide > 6e4 && realm.ours ? 'The Local Group' : wide > 9000 && realm.ours ? 'The Milky Way' : f && f.show > 0.5 && f.visit.system ? f.visit.system.name === 'Sun' ? 'The Solar System' : `Near ${f.visit.system.name}` : 'Between the stars';
  if (roam.exit) { const w = roam.w ?? 0; return [w < 0.02 ? 'Setting out' : w < 2e3 ? 'Among the stars' : w < 3e5 ? 'Leaving the galaxy' : w < 2e7 ? 'Among neighboring galaxies' : w < 3e8 ? 'Over the cosmic web' : w < 1.5 * RIM ? `Leaving ${realm.ours ? 'our universe' : `the universe ${realmTitle()}`}` : 'Between universes', bound ? `on the way to ${titleOf(bound)}` : 'on the way to another universe']; }
  if (roam.flight?.tour?.way) { const w = roam.w; const home = realm.ours && Math.hypot(...roam.place(roam.flight.o).S) < 6e4; return [w < 0.02 ? (D => !roam.flight.tour.passed ? 'Setting out' : Math.hypot(...roam.from(roam.place(roam.flight.o))) < D * 3.0857e13 * 0.12 ? 'Nearly there' : 'Halfway over')(roam.flight.tour.D) : w < 2e3 ? 'Among the stars' : w < 3e5 ? (roam.flight.tour.passed ? `Coming into ${home ? 'the Milky Way' : titleOf(farOf(roam.flight.o)?.host ?? roam.flight.o)}` : 'Leaving the galaxy') : w < 2e7 ? (c => c ? `In the ${c.n}` : roam.flight.tour.passed || !realm.ours || out > 4e6 + w ? 'Among neighboring galaxies' : 'The Local Group')(realm.ours && CLUSTERS.find(c => Math.hypot(...c.p.map((v, i) => v - roam.S[i])) < 4e6 + w * 1.2 && roam.flight.tour.passed)) : w < 3e8 ? 'Over the cosmic web' : 'Across the universe', `on the way to ${titleOf(roam.flight.o)}, ${distance(Math.hypot(...roam.from(roam.place(roam.flight.o))))} to go`]; }
  if (roam.flight) { const km = Math.hypot(...roam.from(roam.place(roam.flight.o))), w = km / 3.0857e13, far = Math.exp(roam.flight.l) > 1.2 * RIM * 3.0857e13; return [!far ? `Flying to ${titleOf(roam.flight.o)}` : w < 0.02 ? 'Nearly there' : w > 1.3 * RIM ? 'Between universes' : w > 3e8 ? `Coming into ${realm.ours ? 'our universe' : `the universe ${realmTitle()}`}` : w > 2e7 ? 'Over the cosmic web' : w > 3e5 ? 'Among the galaxies' : w > 2e3 ? 'Coming into the galaxy' : 'Among the stars', far ? `on the way to ${titleOf(roam.flight.o)}, ${distance(km)} to go` : `${distance(km)} to go`]; }
  if (roam.mark?.o && !roam.mark.back) return [where, `${distance(Math.exp(roam.mark.L))} to ${titleOf(roam.mark.o)}`];
  if (pivot) return [where, `${distance(Math.max(0.001, d - (roam.solid() ? roam.size : 0)))} from ${titleOf(pivot)}`];
  return [where, out > 0.01 ? `${lightYears(out)} from ${realm.ours ? 'the Sun' : 'its middle'}${roam.speed > 1 ? ` · ${paceOf(roam.speed)}` : ''}` : `${distance(out * 3.0857e13)} from the Sun${roam.speed > 1 ? ` · ${paceOf(roam.speed)}` : ''}`];
}
const paceOf = v => v > 299792 * 2 ? `${distance(v)} a second` : `${distance(v)}/s`;
function drawRoam(now, dt) {
  if (!lowSaid && roam.pivot && !roam.flight && roam.lowness?.() > 0.7) { lowSaid = true; roamHint(matchMedia('(pointer: coarse)').matches ? 'Drag to look around and up.' : 'Drag to look around and up. Scroll out to climb.'); }
  era.step(dt); roam.blur = st.layers.blur && !reduced.matches; roam.paths = st.layers.orbits; roam.sats = st.layers.swarm; roam.step(Math.max(dt, 0.001), hooks.held?.()); roam.render(Math.max(dt, 0.001), { canvas: $('dive'), back: $('gl'), twinkle: reduced.matches ? 0 : 0.6, spike: 0.6 });
  if (now - lastReserve > 400) { reserved = [...reserveUI(), ...['#roamBar', '#roamPad', '#ages'].map(s => document.querySelector(s)).filter(e => !e.hidden).map(e => { const r = e.getBoundingClientRect(); return [r.left - 4, r.top - 4, r.width + 8, r.height + 8]; })]; lastReserve = now; applyShift(); }
  document.body.classList.toggle('touring', !!(roam.flight?.tour || roam.exit));
  if (now - lastNames > 350) { lastNames = now; roamNames = roam.night < 0.3 ? [] : roamLabels(); const [a, b] = whereabouts(); $('roamWhere').textContent = a; $('roamFar').textContent = Math.abs(st.time - Date.now()) > 2 * 864e5 ? `${b} · ${fmtDate(st.time, st.loc.tz, false)}` : b; $('roamToday').hidden = Math.abs(st.time - Date.now()) < 2 * 864e5; const p_ = roam.pivot, v_ = p_ && !roam.flight && roam.focus?.o === p_ && !p_.bang && roam.focus.visit; $('roamAge').hidden = !(v_ && era.offer(p_, v_)); markLevel(); if (now > hintUntil) $('roamHint').hidden = true; }
  const f = roam.focus, body = f?.visit.open.body ?? (f && /^(star|neutron|hole|smash|merge)$/.test(f.visit.scene) ? { p: [0, 0, 0], km: f.visit.unit * (f.visit.scene === 'smash' ? 1.8 : f.visit.scene === 'merge' ? 14 : f.visit.scene === 'hole' ? 3 : 1) } : null), P = roam.cam.P, hid = p => { if (!body || f.show < 0.5) return false; const c = roam.from({ S: f.S, k: body.p }), l = Math.hypot(...c), q = [0, 1, 2].map(i => p[i] - P[i]), m = Math.hypot(...q); if (body.rings && Rubble.veils(body, c, q.map(v => v / m), m * 3.0857e13)) return true; const t = -(c[0] * q[0] + c[1] * q[1] + c[2] * q[2]) / l / m; return m * 3.0857e13 > l && Math.acos(Math.min(1, Math.max(-1, t))) < Math.asin(Math.min(1, body.km / l)); };
  const rows = [], sys = f?.visit.system, own = sys && (sys.owner ?? (sys.name === 'Sun' ? cat.bodies[0] : f.o.star ?? f.o.owner ?? f.o)); const suns = roam.marks.filter(m => !m.body); for (const m of roam.marks) { if (roam.night < 0.3 && m.body && m.r < 5) continue; if (m.body && m.r < 4 && suns.some(s => Math.hypot((s.x - m.x) * view.W, (s.y - m.y) * view.H) < 16)) continue; const obj = m.body ? worldOf(sys, m.body, own) ?? cat.bodies.find(b => b.name === m.body.name) : own; rows.push({ x: m.x * view.W, y: m.y * view.H, r: m.r, text: m.name, obj, world: true }); }
  for (const n of roamNames) { const s = roam.spot(n.p); if (!s || n.obj && n.obj === roam.pivot && f?.show > 0.5 || s[0] < -40 || s[1] < -20 || s[0] > view.W + 40 || s[1] > view.H + 20 || n.obj && rows.some(r => r.world && r.obj === n.obj) || hid(n.p) || rows.some(r => r.world && r.r > 6 && Math.hypot(r.x - s[0], r.y - s[1]) < r.r)) continue; rows.push({ ...n, x: s[0], y: s[1] }); }
  const lines = []; for (const [a, b] of roamLines) { const s = roam.spot(a), t = s && roam.spot(b); if (t && !hid(a) && !hid(b)) lines.push([s[0], s[1], t[0], t[1]]); }
  let sel = null; const large = f?.o === st.sel && f.show > 0.5 && f.visit.unit / Math.hypot(...roam.from(roam.place(f.o))) * roam.cam.focal > 40; if (st.sel && !large && st.sel !== roam.stand?.o && st.sel !== roam.pivot && !(st.sel === roam.host?.o && roam.cam.host)) { const m = rows.find(r => r.obj === st.sel); if (m) sel = { ...m, text: titleOf(st.sel) }; else if (st.sel.kind !== 'constellation') { const s = roam.spotOf(roam.place(st.sel)); if (s) sel = { x: s[0], y: s[1], r: 0, text: titleOf(st.sel), obj: st.sel }; } }
  overlay.roam(rows, reserved, lines, sel); photograph(); develop(); follow_(now);
}

/* =================================================================== the far half of the zoom */

let lastSky = '', lastChange = 0, sinking = null;
/** Moves the journey on, and turns the sky behind it the same way. */
function stepDive(dt) {
  dive.step(dt, hooks.held?.());
  if (dive.held && dive.u < 0) { rise(); return; }
  if (dive.hopped && !dive.look && dive.goal <= 0 && dive.u < 0.03) { goHome(); }
  if (dive.homeward && !dive.look && !dive.hopped) { dive.homeward = false; dive.fly(0, reduced.matches ? 300 : 2600); }
  if (dive.u < 0 || (dive.goal <= 0 && dive.u < 0.0015 && !dive.flight && dive.moved && !dive.held)) { endDive(); return; }
  if (dive.u > 0.004) dive.moved = true;
  document.body.classList.toggle('away', dive.u > 0.03 || !!dive.held);
  dive.visit.system?.update(st.time);
  const cam = dive.now = dive.eye();
  view.aim(sky.toHor(cam.look), sky.toHor(cam.up), dive.lens(divePerRad));
}
let divePerRad = 1, diveFov = 1;
/** A planet, moon or star met on the way, as something that can be chosen. */
function objOf(body) {
  const system = dive.visit?.system; if (!system) return null;
  const star = dive.home1; if (!body) return star;
  if (!body.mate && dive.visit.system.owner) return worldOf(system, body, dive.visit.system.owner);
  return worldOf(system, body, star) ?? cat.bodies.find(b => b.name === body.name);
}
async function startDive(o = st.sel, { fly = false } = {}) {
  let visit = o && visitOf(o, { cat, sky, time: st.time });
  if (!visit) return false;
  if (o.inside) { const g = o.inside; if (!await startDive(g, { fly })) return false; st.goCore = true; return true; }
  if (st.sel !== o) select(o);
  const mine = ++flightPending;
  busy(`Preparing ${titleOf(o)}`);
  try {
    const dir = dirOfSel(o), toward = Array.from(dir), hor = sky.toHor(dir), p = view.project(hor, new Float64Array(3));
    await dive.scene(visit.scene); if (mine !== flightPending) return false;
    if (p[2] < 0 || Math.hypot(p[0] - view.W / 2, p[1] - view.H / 2) > 3) {
      const a = azAltFromHor(hor); view.glideTo({ az: a.az, alt: a.alt, fov: view.fov, track: () => azAltFromHor(sky.toHor(dirOfSel(o))) }, 500, reduced.matches);
      await new Promise(done => setTimeout(done, reduced.matches ? 30 : 520)); if (mine !== flightPending) return false;
    }
    view.anim = null; visit = visitOf(o, { cat, sky, time: st.time }); visit.system?.update(st.time);
    if (!await dive.open(visit, { toward, up: Array.from(sky.toEqj(view.u)), perRad: view.scale }) || mine !== flightPending) return false;
  } catch (err) {
    console.warn('dive', err); if (mine === flightPending) busy(''); toast(`This could not be opened: ${err.message}.`, 6000); return false;
  }
  busy(''); diveFov = view.fov; divePerRad = view.scale; dive.moved = false; dive.target = dive.home0 = o; dive.homeward = false; dive.wantSky = true; $('dive').hidden = false; $('dive').style.opacity = 0;
  dive.home1 = o.owner ? o.owner : o.kind === 'star' || o.kind === 'sun' || o.kind === 'dso' ? o : o.star ?? cat.bodies[0];
  st.lock = null;
  if (fly) dive.fly(dive.there, reduced.matches ? 400 : 5600);
  renderFacts(true);
  say(`Flying to ${titleOf(o)}.`);
  return true;
}
/** Back to the sky, by way of the first stop if we have wandered from it. */
async function goHome() {
  if (dive.homeward) return;
  if (dive.hopped) { dive.homeward = true; dive.goal = dive.u; dive.flight = null; await hopTo(dive.home0, 2200); if (dive.hopped) dive.homeward = false; }
  else dive.fly(0, reduced.matches ? 300 : 3200);
}
/** From one world to another of the same family. */
async function hopTo(o, ms = 4200) {
  const visit = visitOf(o, { cat, sky, time: st.time }); if (!visit) return;
  const mine = ++flightPending; busy(`Preparing ${titleOf(o)}`);
  try {
    if (!await dive.hop(visit, reduced.matches ? 60 : ms) || mine !== flightPending) return;
    dive.target = o; dive.moved = true; st.sel = o; renderFacts(true); $('target').hidden = false; document.body.classList.add('picked'); say(`Flying to ${titleOf(o)}.`);
  } catch (err) { console.warn('hop', err); toast(`This could not be opened: ${err.message}.`, 6000); }
  finally { if (mine === flightPending) busy(''); }
}
/** Past the core of a galaxy waits its black hole. The core stays behind it, and bends. */
let coreBusy = false;
async function toCore() {
  const g = dive.target, hole = dive.visit?.hole && holeOf(dive.visit.hole); if (!hole || coreBusy || dive.held) return;
  coreBusy = true;
  try {
    const visit = visitOf(hole, { cat, sky, time: st.time });
    await dive.scene('hole'); if (!dive.on || dive.target !== g) return;
    const paper = document.createElement('canvas'); paper.width = $('gl').width; paper.height = $('gl').height;
    // Photograph the sky and the galaxy together in the same breath as they are drawn.
    await new Promise(done => { dive.wantSky = true; sinking = () => { sinking = null; const c = paper.getContext('2d'); c.globalAlpha = +$('gl').style.opacity || 1; c.drawImage($('gl'), 0, 0); c.globalAlpha = 1; c.drawImage($('dive'), 0, 0, paper.width, paper.height); done(); }; });
    if (!await dive.sink(visit, () => paper, coreStars())) return;
    dive.under = g; dive.target = hole; st.sel = hole; renderFacts(true); dive.fly(dive.there, reduced.matches ? 400 : 5200); say(`Flying to ${titleOf(hole)}.`);
  } catch (err) { console.warn('core', err); } finally { coreBusy = false; }
}
/** The middle of a galaxy is packed with old stars, a million times closer together than ours. */
let crowd = null;
function coreStars() {
  if (crowd) return crowd;
  crowd = document.createElement('canvas'); const W = crowd.width = 2048, H = crowd.height = 1280, c = crowd.getContext('2d'), tones = ['255,214,170', '255,196,140', '255,228,198', '255,178,120', '226,232,255'];
  c.fillStyle = '#0b0806'; c.fillRect(0, 0, W, H);
  // Unseen stars add up to an uneven glow: thousands of faint, wide smudges.
  for (let i = 0; i < 260; i++) { const x = Math.random() * W, y = Math.random() * H, r = 60 + 240 * Math.random() ** 2, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(170,112,62,${0.012 + 0.03 * Math.random()})`); g.addColorStop(1, 'rgba(170,112,62,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 15000; i++) {
    const x = Math.random() * W, y = Math.random() * H, b = 0.06 * Math.random() ** -0.72, tone = tones[Math.floor(Math.random() ** 1.6 * tones.length)], r = 0.55 + Math.min(1.5, b * 0.7);
    c.fillStyle = `rgba(${tone},${Math.min(1, b + 0.08)})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    if (b > 0.9) { const R = 5 + 5 * Math.min(3, b), g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(${tone},0.4)`); g.addColorStop(0.3, `rgba(${tone},0.09)`); g.addColorStop(1, `rgba(${tone},0)`); c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2); }
  }
  return crowd;
}
function rise() { const g = dive.under; dive.surface(); dive.target = g; dive.wantSky = true; st.sel = g; renderFacts(true); }
const holeOf = h => h.known ? cat.dsos.find(d => d.id === h.known) : h;
dive.onFloor = () => {
  const v = dive.visit; if (v.scene === 'galaxy') { if (v.hole) toCore(); else { const why = v.made.split('. ').find(s => /black hole/.test(s)); if (why && performance.now() - floorSaid > 9000) { floorSaid = performance.now(); toast(why); } } }
};
let floorSaid = -1e9;
function endDive() {
  flightPending++;
  if (!dive.on) return;
  const inner = dive.held ? dive.under : null; dive.close(); $('dive').hidden = true; $('gl').style.opacity = ''; document.body.classList.remove('away'); sinking = null; st.goCore = false;
  const back = inner ?? (st.sel?.kind === 'world' ? dive.home0 : st.sel);
  if (back && back !== st.sel) st.sel = back;
  view.fov = Math.max(diveFov, 0.12);
  const d = back && dirOfSel(back); if (d) { const a = azAltFromHor(sky.toHor(d)); view.az = a.az; view.alt = a.alt; }
  view.update(); forceBodies = true; lastSky = '';
  if (st.sel) renderFacts(true);
}
/** Where the sky hands over to the journey: early enough that both draw the same small picture. */
function handOver(o) {
  const b = sky.bodies[o.name], D = Math.min(view.W, view.H);
  const angle = b ? b.radiusDeg * DEG : o.deep?.r ? o.deep.r / (o.deep.seen ?? o.deep.pc) : 0;
  if (!angle) return FINE;
  const px = b && o.kind === 'planet' ? 5 : o.type === 'lens' ? 0.38 * D : 0.1 * D;      // radius on screen by then
  return Math.max(o.kind === 'planet' ? 0.02 : FINE, Math.min(60, 4 * Math.atan(view.W / 4 / (px / angle)) * RAD));
}
/** How far off a thing is from the camera, in words. */
function wayTo(o) { const km = Math.hypot(...roam.from(roam.place(o))), au = km / 149597870.7; return au < 0.02 ? `${(+km.toPrecision(3)).toLocaleString('en-US')} km` : au < 2000 ? `${(+au.toPrecision(3)).toLocaleString('en-US')} au` : lightYears(km / 3.0857e13); }
/** Go: turn to it first, then leave. */
async function flyTo(o) {
  if (roam?.on) { const at = o.star ?? o.owner ?? o, its = at.realm ?? at.far?.host?.realm ?? ''; if (roam.exit?.done) { bound = o; return; } if (its !== realm.name) { bound = o; await crossTo(its, true); if (!roam.on) return; if (bound !== o) return flyTo(bound); } }      // whoever changes their mind on the way out goes there instead
  if (o.body?.craft) {
    await flights(); o.system.update(st.time); if (o.body.hidden) { goNow(); o.system.update(st.time); }      // not launched yet, at the time being shown
    // Half of every orbit is night. Rather than arrive at something unseen, wait for its next sunrise.
    if (roam?.on && o.body.tle && roam.pivot !== o) { const by = o.system.by, jd = t => t / 864e5 + 2440587.5; let t = st.time; while (!sunlit(o.body, by, jd(t + 5600)) && t - st.time < 45 * 6e4) t += 6e4; if (t > st.time) { t += 5 * 6e4; toast(`It was in Earth’s shadow, so time skipped ${Math.round((t - st.time) / 6e4)} minutes to its sunrise.`, 6000); setTime(t, false); o.system.update(t); } }
  }
  if (roam?.on) { if (o.kind === 'constellation') return; if (st.sel !== o) select(o); if (roam.pivot === o) return; keepPlace(); if (!roam.flyTo(o, reduced.matches ? 300 : Math.hypot(...roam.P) > 2 * RIM ? 8500 : 5600)) toast('A gravitational lens only works from Earth. Go back there to see it.'); else renderFacts(true); return; }
  if (dive.on && dive.target === o) { dive.fly(dive.there, reduced.matches ? 400 : 3600); return; }
  if (dive.on && dive.visit.system) { const next = visitOf(o, { cat, sky, time: st.time }); if (next?.system === dive.visit.system) return hopTo(o); }
  if (dive.on && o.inside && o.inside === dive.target || dive.on && holeOf(dive.visit.hole ?? {}) === o) { dive.fly(1, 2600); st.goCore = true; return; }
  if (o.kind === 'world' && o.body.name === 'Earth') { const star = (o.star.kind === 'sun' && cat.bodies.find(b => b.name === o.body.of)) || o.star; if (dive.on) endDive(); select(star); return flyTo(star).then(() => { st.thenHop = o; }); }
  if (dive.on) { dive.fly(0, reduced.matches ? 100 : 1500); await new Promise(done => setTimeout(done, reduced.matches ? 150 : 1550)); endDive(); }
  if (st.sel !== o) select(o);
  const g = o.inside ?? o, p = azAltFromHor(sky.toHor(dirOfSel(g)));
  const field = Math.max(handOver(g), Math.min(view.fov, g.kind === 'star' || g.kind === 'world' ? 1.2 : 60));
  view.glideTo({ az: p.az, alt: p.alt, fov: field, track: () => azAltFromHor(sky.toHor(dirOfSel(g))) }, 1900, reduced.matches);
  const wait = new Promise(done => setTimeout(done, reduced.matches ? 0 : 1500)), mine = flightPending;
  dive.prepare().then(() => dive.scene(visitOf(g, { cat, sky, time: st.time }).scene)).catch(() => {});
  await wait; if (st.sel !== o || mine !== flightPending) return;
  st.track = true; pressTrack();
  await startDive(o, { fly: true });
}

/* ---------- locking on: zoom at something and the view takes hold of it ---------- */
/** Zoom about a point of the screen, catching whatever lies near it. */
function zoomTo(fov, x, y) {
  if (fov > view.fov && view.fov >= FOV_MAX * 0.999) return setOut('lift');
  const inward = fov < view.fov; if (!inward) { if (st.lock && fov > st.lock.fov * 2.5) st.lock = null; }
  else if (view.fov < 24 && !st.lock) lockOn(x, y);
  const L = st.lock;
  if (L) { const p = spotOf(L); if (p) { x = p[0]; y = p[1]; } }
  else if (st.track && st.sel) { x = view.W / 2; y = view.H / 2; }
  zoomAt(view, fov, x, y);
}
function spotOf(L) { const p = view.project(sky.toHor(L.o ? dirOfSel(L.o) : L.v), new Float64Array(3)); return p[2] > 0 ? p : null; }
const lockSpot = () => { const p = st.lock && !(st.lock.o && st.lock.o === st.sel) && spotOf(st.lock); return p ? { x: p[0], y: p[1], at: st.lock.at } : null; };
function lockOn(x, y) {
  const side = Math.min(view.W, view.H), reach = side * (view.fov > 10 ? 0.08 : view.fov > 4 ? 0.16 : view.fov > 1.6 ? 0.35 : 0.8); let best = null, score = 1e9;
  const weigh = (d, mag) => d - Math.max(-10, Math.min(40, (9 - mag) * 5));
  for (const [hx, hy, r, o] of overlay.hits) {
    if (!o || o.kind === 'constellation' || !visitOfCheap(o)) continue;
    const mine = o === st.sel, d = Math.max(0, Math.hypot(hx - x, hy - y) - r * 0.5), w = weigh(d, o.mag ?? 5) - (mine ? 60 : 0);
    if (d < reach + (mine ? 200 : 0) && w < score) { score = w; best = { o }; }
  }
  // Every star in the catalogue counts, named or not.
  const at = sky.toEqj(view.unproject(x, y)), near = 2 - 2 * Math.cos(Math.min(1, reach / view.scale)), P = cat.starPos, lim = overlay.limit ?? 12;
  for (let i = 0; i < cat.stars.length; i++) {
    const a = P[i * 3] - at[0], b = P[i * 3 + 1] - at[1], c = P[i * 3 + 2] - at[2], d = a * a + b * b + c * c; if (d > near || cat.starMag[i] > lim) continue;
    const w = weigh(Math.sqrt(d) * view.scale, cat.starMag[i]); if (w < score) { score = w; best = { o: cat.stars[i] }; }
  }
  const dot = view.fov < 4 && gaia.pick(Array.from(at), reach / view.scale);
  if (dot && Math.hypot(...dot.v.map((v, i) => v - at[i])) * view.scale + 8 < score) best = dot.obj ? { o: dot.obj } : { v: dot.v, dot };
  if (!best) return;
  st.lock = { ...best, at: performance.now(), fov: view.fov }; st.track = false; pressTrack();
  dive.prepare().then(() => best.o && dive.scene(visitOf(best.o, { cat, sky, time: st.time }).scene)).catch(() => {});
  // A faint dot is looked up while the zoom goes on, so the way in is ready when it gets there.
  if (best.dot) { const L = st.lock, at = raDecFromVec(best.v); L.asked = identify(at.ra, at.dec, best.dot.galaxy ? 12 : 2.5).then(o => { if (o) L.o = o; return o; }).catch(() => { lookFailed = performance.now(); return null; }); }
}
const visitOfCheap = o => o.kind === 'star' || o.kind === 'planet' || o.kind === 'moon' || o.kind === 'sun' || (o.kind === 'dso' && !!o.deep);
/** What is held drifts to the middle as the zoom goes on. */
function stepLock(dt) {
  const p = spotOf(st.lock); if (!p || view.anim) return;
  if (st.lock.o && view.fov < 3 && st.sel !== st.lock.o) { const L = st.lock; select(L.o, { announce: false }); st.lock = L; }
  const k = 1 - Math.exp(-dt * (hooks.held?.() ? 0 : 2.6)), a = view.unproject(view.W / 2 + (p[0] - view.W / 2) * k, view.H / 2 + (p[1] - view.H / 2) * k), q = azAltFromHor(a);
  view.az = q.az; view.alt = q.alt; view.update();
}
/** Zooming past what a telescope can show: go there. */
let deeperBusy = false, deeperAt = 0, lookFailed = -1e9;
async function deeper(folds) {
  if (deeperBusy || dive.on || performance.now() < deeperAt) return;
  deeperBusy = true;
  try {
    const at = hooks.at ?? [view.W / 2, view.H / 2], inView = o => { const d = o && dirOfSel(o); if (!d) return false; const p = view.project(sky.toHor(d), new Float64Array(3)); return p[2] > 0 && Math.hypot(p[0] - view.W / 2, p[1] - view.H / 2) < Math.min(view.W, view.H) * 0.45; };
    if (!st.lock) lockOn(...at);
    const L = st.lock; if (L?.asked && !L.o) { busy('Looking up what this is'); await L.asked; busy(''); }
    let o = L?.o ?? (inView(st.sel) ? st.sel : middle()) ?? overlay.pick(...at) ?? await faint(...at, 90);
    if (o?.kind === 'constellation') o = null;
    if (o && visitOfCheap(o)) { if (await startDive(o)) dive.zoom(Math.max(folds, 0.5)); }
    else if (performance.now() - lookFailed < 60000) { toast('The star catalogue did not answer, so this dot cannot be looked up right now.'); deeperAt = performance.now() + 2500; }
    else if (navigator.onLine && view.fov < 3) { const at_ = raDecFromVec(sky.toEqj(view.unproject(...at))), far = cat.unlisted(here(at_.ra, at_.dec)); select(far); toast('No catalogue lists anything there, so this star is imagined.'); if (await startDive(far)) dive.zoom(Math.max(folds, 0.5)); }
    else { toast(navigator.onLine ? 'Nothing is catalogued right there. Point at a dot and keep zooming.' : 'You are offline, so faint dots cannot be looked up. Bright stars still work.'); deeperAt = performance.now() + 2500; }
  } finally { deeperBusy = false; }
}
/** A streamed dot near this point of the screen, looked up. */
async function faint(x, y, px) {
  const at = view.unproject(x, y), dot = gaia.pick(Array.from(sky.toEqj(at)), px / view.scale);
  return dot?.obj ?? (dot && lookUp(sky.toHor(dot.v), dot.galaxy ? 12 : 2.5));
}
async function lookUp(hor, radius) {
  const { ra, dec } = raDecFromVec(sky.toEqj(hor));
  busy('Looking up what this is');
  try { return await identify(ra, dec, Math.min(180, radius)); }
  catch (err) { lookFailed = performance.now(); toast(navigator.onLine ? `${err.message}. Bright stars still work.` : 'You are offline, so faint dots cannot be looked up. Bright stars still work.', 5000); return null; }
  finally { busy(''); }
}
function busy(text) { const b = $('busy'); b.hidden = !text; if (text) b.lastElementChild.textContent = text; }
const pressTrack = () => $('tTrack').setAttribute('aria-pressed', String(st.track));
let forceBodies = false, reserved = [], lastReserve = 0;
const UI_SEL = ['.ident', '.tools', '#target', '#ruler', '#ladder', '.corner'];
/** On phones the target sheet covers the lower half; lift the sky so the centre stays visible. */
let stageShift = 0;
function applyShift() {
  const sheet = $('target');
  let shift = 0;
  if (innerWidth <= 720 && !sheet.hidden) shift = Math.max(0, Math.round(innerHeight / 2 - sheet.getBoundingClientRect().top / 2));
  if (shift === stageShift) return;
  stageShift = shift;
  const tf = shift ? `translateY(${-shift}px)` : '';
  $('stage').style.transform = tf;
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

/** Where looking ends and travelling begins. */
function minFovNow() {
  const o = st.lock?.o ?? (st.sel && sky.bodies[st.sel.name] ? st.sel : middle());
  if (!o || (!o.deep?.r && !sky.bodies[o.name])) return FINE;
  const p = view.project(sky.toHor(dirOfSel(o)), new Float64Array(3));
  return p[2] > 0 && Math.hypot(p[0] - view.W / 2, p[1] - view.H / 2) < Math.min(view.W, view.H) * 0.5 ? handOver(o) : FINE;
}

const FINE = 0.12;
/** The galaxy, cluster or nebula in the middle of the view, if there is one. */
function middle() {
  const near = o => { const p = view.project(sky.toHor(o.v), new Float64Array(3)); return p[2] > 0 ? Math.hypot(p[0] - view.W / 2, p[1] - view.H / 2) : 1e9; };
  const size = o => o.deep.r / (o.deep.seen ?? o.deep.pc) * view.scale;
  if (st.sel?.kind === 'dso' && st.sel.deep?.r && near(st.sel) < Math.min(view.W, view.H) * 0.3) return st.sel;
  if (st.sel && (st.track || st.sel.kind !== 'dso')) return null;
  let best = null, most = 40;
  for (const o of cat.dsos) if (o.deep?.r && o.type !== 'bh') { const s = size(o); if (s > most && near(o) < s * 0.6) { most = s; best = o; } }
  return best;
}

const ALBEDO = { Sun: [1, 0.95, 0.86], Moon: [0.7, 0.7, 0.68], Mercury: [0.62, 0.6, 0.58], Venus: [0.96, 0.92, 0.8], Mars: [0.88, 0.52, 0.34],
  Jupiter: [0.87, 0.79, 0.66], Saturn: [0.9, 0.82, 0.62], Uranus: [0.66, 0.86, 0.9], Neptune: [0.46, 0.62, 0.96] };
const KIND = { Sun: 0, Moon: 1, Mercury: 2, Venus: 2, Mars: 2, Jupiter: 3, Saturn: 4, Uranus: 2, Neptune: 2 };
const ID9 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
function bodyParams(lim, fade = 1) {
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
      half: Math.max(disk * (kind === 4 ? 2.4 : 1.15), glowPx * 3.2, 3) + 2, pole: f32(fr ? fr.pole : [0, 0, 1]), fade,
    });
  }
  return out;
}

/* =================================================================== selection */

function dirOfSel(o = st.sel) {
  if (!o) return null;
  if (o.v) return o.v; if (o.owner) return dirOfSel(o.owner);
  if (o.kind === 'world') return o.star.kind === 'sun' ? sky.bodies[o.body.of]?.eqj ?? [-1, 0, 0].map((v, i) => i === 2 ? -Math.sin(st.loc.lat * DEG) : v) : dirOfSel(o.star);
  if (o.kind === 'star') return [cat.starPos[o.i * 3], cat.starPos[o.i * 3 + 1], cat.starPos[o.i * 3 + 2]];
  if (o.kind === 'dso' || o.kind === 'constellation') return o.v;
  if (sky.bodies[o.name]) return sky.bodies[o.name].eqj;
  return null;
}
function fovFor(o) {
  if (o.kind === 'constellation') return 55;
  if (o.kind === 'star') return 14;
  if (o.kind === 'dso') { const m = String(o.dim).match(/[\d.]+/); const a = m ? parseFloat(m[0]) / 60 : 0.2; return Math.max(0.6, Math.min(30, a * 4)); }
  const b = sky.bodies[o.name];
  if (o.kind === 'moon' || o.kind === 'sun') return Math.max(1.6, b.radiusDeg * 8);
  return Math.max(0.05, b.radiusDeg * 2 * view.W / Math.min(view.W, view.H) * 6);
}

/** On phones the card is a drawer: a peek at first, the rest when pulled up. */
function pull(open) { $('target').classList.toggle('open', open); $('tGrip').setAttribute('aria-expanded', String(open)); $('tGrip').setAttribute('aria-label', open ? 'Show less' : 'Show more'); if (!open) $('target').scrollTop = 0; document.body.classList.toggle('pulled', open); applyShift(); }
function select(o, { go = false, announce = true } = {}) {
  if (dive.on && o !== st.sel) endDive();
  st.lock = null;
  if (o !== st.sel) flightPending++, busy(''), pull(false);
  st.sel = o;
  st.track = false;
  $('tTrack').setAttribute('aria-pressed', 'false');
  document.body.classList.toggle('picked', !!o);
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
  if (o.kind === 'dso') return o.lots ? o.name ? `${o.id} · ${o.name}` : o.id : o.extra && !/^NGC/.test(o.id) ? o.id : o.name ? `${o.id} · ${o.name}` : o.id;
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
  if (o.mate) {
    type = 'Star'; name = o.label; alt = `Beside ${titleOf(o.owner)}`;
    src = o.system.mates.drawn ? 'Not a real detection.' : 'Pairs and orbits: Washington Double Star Catalog, Sixth Catalog of Orbits of Visual Binary Stars (USNO, Georgia State) and SB9 (Pourbaix et al. 2004).';
  } else if (o.kind === 'star') {
    type = 'Star'; name = o.name || cat.prettyDesig(o.desig || '') || cat.starLabel(o);
    alt = [o.name && o.desig ? cat.prettyDesig(o.desig) : '', o.hip ? `HIP ${o.hip}` : '', o.gaia ? `Gaia DR3 ${o.gaia}` : ''].filter(Boolean).join(' · ');
    rows.push(['Magnitude', `${o.mag.toFixed(2)} <small>${o.band ?? 'V'}</small>`], ['Colour index', `B−V ${o.bv.toFixed(2)} <small>${o.tone ? colorWord(o.tone) : spectral(o.bv)}</small>`]);
    note = NOTES[o.name] || '';
    src = o.record ? 'Position: SIMBAD. Size, temperature and distance: published estimates, which differ from study to study.' : o.endless ? 'Not in any catalogue. Kinds, places and planets follow Kroupa (2001), Bland-Hawthorn and Gerhard (2016) and the planet surveys.' : o.why ? 'Color: Hollands (2026). Distance and temperature: Gaia and Gentile Fusillo et al. (2021).' : o.gaia ? 'Position, distance and temperature: Gaia DR3 (ESA), via VizieR.' : 'Distance and spectrum: HYG 4.1 (Hipparcos, Yale, Gliese). Position: XHIP.';
  } else if (o.kind === 'dso') {
    const own = o.extra && !/^NGC/.test(o.id);
    type = o.typeName; name = own ? o.id : o.name || o.id; alt = own ? o.name :  [o.name ? o.id : '', o.alt && o.alt !== o.name ? o.alt : ''].filter(Boolean).join(' · ');
    if (o.mag != null) rows.push(['Magnitude', `${o.mag}`]);
    if (o.dim) rows.push(['Apparent size', `${o.dim.replace('x', ' × ')}′`]);
    note = NOTES[o.id] || '';
    src = o.found ? `Found in ${o.found}, via VizieR.` : o.type === 'ns' ? 'Position, spin and distance: ATNF Pulsar Catalogue (Manchester et al. 2005), via VizieR.' : o.hole ? 'Position, distance and mass: BlackCAT (Corral-Santana 2016), van den Bosch 2016 and the papers named.' : 'Position: SEDS Messier catalogue, Saguaro Astronomy Club and NED. Tilt: HyperLEDA.';
  } else if (o.kind === 'constellation') {
    type = 'Constellation'; alt = `${o.id} · genitive ${o.gen}`;
    note = `One of the 88 IAU constellations. The lines are a conventional stick figure joining its brighter stars.`;
    src = 'Figure: IAU constellation lines (modified) via d3-celestial. Boundaries for lookups: Astronomy Engine (Roman 1987).';
  } else if (o.kind === 'world') {
    type = o.typeName; alt = o.star.kind === 'sun' ? '' : o.body.of ? `Moon of ${o.body.of}` : `${o.typeName} of ${o.system.hole ? o.system.name : titleOf(o.star)}`;
    src = o.star.kind === 'sun' ? 'Position: Astronomy Engine.' : o.system.drawn ? 'Not a real detection.' : 'Orbit, size and mass: NASA Exoplanet Archive.';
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
    else if (o.name !== 'Sun') src += 'Drawn at its true size, phase and tilt; the surface is schematic.';
  }
  if (con && o.kind !== 'constellation') rows.unshift(['Constellation', con.name]);
  rows.push(['RA / Dec', `${fmtRA(ra)}<br>${fmtDec(dec)} <small>J2000</small>`]);
  rows.push(['Alt / Az', `${h.alt.toFixed(1)}° · ${h.az.toFixed(1)}° <small>${compassPoint(h.az)}</small>`]);
  // rise / transit / set (recomputed when the date moves)
  const key = `${o.kind}${o.id || o.i || o.name}${Math.round(st.time / 3.6e6 / 6)}${dive.on}${st.loc.lat}${st.loc.lon}`;
  if (fresh || key !== factsKey) {
    factsKey = key;
    if (o.kind !== 'constellation') {
      const rs = riseSet(o.kind === 'star' || o.kind === 'dso' || o.kind === 'world' ? { ra, dec } : o.name, st.time, st.loc);
      st.rs = rs;
    } else st.rs = null;
  }
  const rs = st.rs;
  if (rs) {
    const t = ms => ms ? fmtTime(ms, st.loc.tz) : '—';
    if (!rs.rise && !rs.set) rows.push(['Rise / set', rs.transitAlt > 0 ? 'Circumpolar: never sets here' : 'Never rises here']);
    else rows.push(['Rise · transit · set', `${t(rs.rise)} · ${t(rs.transit)} · ${t(rs.set)}`]);
  }
  const visit = visitOf(o, { cat, sky, time: st.time });
  if (visit) type = visit.kind;
  document.documentElement.style.setProperty('--tint', visit?.tint ?? '#dfe6f5');
  $('tType').textContent = type;
  $('tName').textContent = name; $('tName').style.zoom = (long => long > 13 ? 13 / long : '')(Math.max(...name.split(/[\s-]/).map(w => w.length)));
  // Another universe writes in letters of its own, so its names are spelled out in ours below.
  const said = realm.ours ? '' : plain(name), host = o.far?.host ?? o.star?.far?.host; $('tAlt').textContent = [said && said !== name ? `Say “${said}”` : '', alt && plain(alt), host && !/^Home of/.test(titleOf(host)) ? `In the galaxy ${plain(titleOf(host))}` : ''].filter(Boolean).join(' · ');
  $('tLead').textContent = visit?.lead ?? '';
  $('tCompare').innerHTML = visit?.compare ?? '';
  $('tStats').innerHTML = [...(visit?.stats ?? []), ...(o.also?.length && o.kind === 'dso' && o.type !== 'won' ? [['Also called', o.also.slice(0, 4).join(', ')]] : [])].map(([k, v, s]) => `<div><dt>${k}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd></div>`).join('');
  // Nothing in another universe has ever been seen from Earth.
  const theirs = !realm.ours; if (theirs) { $('tStats').querySelectorAll('dt').forEach(d => { if (d.textContent === 'Distance') d.textContent = 'From its middle'; else if (/shift$/.test(d.textContent)) d.parentNode.remove(); }); $('tLead').textContent = [o.words, o.kind === 'dso' ? `It exists only in the universe ${realmTitle()}.` : 'No telescope will ever see it: it shines in another universe.'].filter(Boolean).join(' '); }
  renderFamily(o, visit);
  $('tFacts').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('tMore').hidden = theirs;
  $('tGo').hidden = !visit; $('tGo').querySelector('span').textContent = dive.on ? 'Back to the sky' : 'Fly there';
  $('tGo').classList.toggle('back', dive.on);
  if (roam?.on) { const off = !visit || roam.pivot === o || roam.flight?.o === o || roam.stand?.o === o; $('tGo').hidden = off; $('tGo').classList.remove('back'); if (!off) $('tGo').querySelector('span').textContent = `Go, ${wayTo(o)}`; }
  const floor = visit?.scene === 'world' && !visit.open.hole && !visit.open.body.craft && (visit.open.body.name !== 'Earth' || roam?.on) && roam?.stand?.o !== o; $('tPass').hidden = !(roam?.on && visit?.passed && Math.abs((visit.passed + 14 - 2440587.5) * 864e5 - st.time) > 40 * 864e5); if (visit?.passed) $('tPass').textContent = `See it by the Sun, ${new Date((visit.passed - 2440587.5) * 864e5).getUTCFullYear()}`; $('tStand').hidden = !floor; $('tWoods').hidden = !(roam?.on && floor && (visit.open.body.map === 'earth' || visit.open.body.crust?.leaf)); if (floor) $('tWoods').textContent = visit.open.body.map === 'earth' ? 'Fly to a forest' : 'Fly to its plants'; $('tRing').hidden = !(roam?.on && visit?.open.body?.rings && !visit.open.hole); if (floor) $('tStand').textContent = visit.open.body.kind === 'air' && visit.open.body.map !== 'earth' ? 'Float in its sky' : 'Stand on it';
  const tale = roam?.on ? era.offer(o, visit) : ''; $('tAge').hidden = !tale; $('tAge').textContent = tale; $('tCenter').hidden = dive.on || !!visit || roam?.on; $('tTrack').hidden = dive.on || roam?.on;
  const hole = visit?.hole && holeOf(visit.hole);
  $('tHole').hidden = !hole; $('tHole').onclick = () => flyTo(hole);
  $('tSim').textContent = (visit?.made ?? '') + (theirs ? ` Names here are written in this universe’s own alphabet: ${alphabet()}` : '');
  $('tNote').textContent = note;
  $('tSrc').textContent = src;
}
/** The other worlds around the same star, one click away. */
let familyKey = '';
function renderFamily(o, visit) {
  const sys = visit?.system, el = $('tFamily'), all = [...(sys?.bodies ?? [])], key = sys ? `${sys.name}|${titleOf(o)}|${dive.on}` : '';
  if (key === familyKey) return; familyKey = key; const any = all.length || sys?.mates; el.hidden = !any; if (!any) { el.innerHTML = ''; return; }
  const star = o.owner ? o.owner : o.kind === 'star' || o.kind === 'sun' || o.kind === 'dso' ? o : o.star ?? cat.bodies[0], mates = sys?.mates?.stars ?? [], tone = b => b.bands ? b.bands[0] : b.crust ? (b.crust.sea > 0.4 ? b.crust.shelf : b.crust.tone) : b.tint.map(v => Math.min(1, v * 0.7));
  if ((star.kind === 'sun') !== (sys.name === 'Sun')) { el.hidden = true; familyKey = ''; return; } // mid-flight, card and scene can disagree for a moment
  const ours = star.kind === 'sun', me = o.body?.name ?? o.name, moons = all.filter(b => b.of === me && (me === 'Earth' || !b.craft)), up = o.body?.of ?? (o.kind === 'moon' ? 'Earth' : null), wide = b => !b.of && !b.el;
  const shown = !ours ? o.kind === 'world' && o.body.of ? all.filter(b => b.of === o.body.of || b.name === o.body.of) : all.filter(b => !b.of || b.of === me) : up ? all.filter(b => (b.of === up && !b.craft === !o.body?.craft || b.name === up)) : moons.length ? moons : o.body?.small ? all.filter(b => b.small && !!b.comet === !!o.body.comet && !b.craft === !o.body.craft) : all.filter(wide);
  el.innerHTML = `<h3>${o === star && !mates.length ? sys.hole && !sys.quasar ? 'Its blanets' : 'Its planets' : ours ? moons.length ? me === 'Earth' ? 'Around it' : 'Its moons' : o.body?.craft ? 'Other spacecraft' : up ? 'Same family' : o.body?.comet ? 'Other comets' : o.body?.small ? 'Other small worlds' : 'Nearby' : 'Same family'}${sys.drawn && !(mates.length && !sys.mates.drawn) ? ', imagined' : ''}</h3><div></div>`;
  const row = el.lastElementChild, add = (name, size, color, obj) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<i style="width:${size}px;height:${size}px;background:rgb(${color.map(v => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2)))})"></i>${esc(name)}`; if (obj === o) b.setAttribute('aria-current', 'true'); else b.onclick = () => flyTo(obj); row.append(b); };
  if (o !== star && !(ours && (up || moons.length || o.body?.small))) add(star.kind === 'sun' ? 'Sun' : sys.hole ? sys.name : titleOf(star), 13, sys.hole ? [1, 0.45, 0.12] : sys.star.facts?.tone ?? blackbody(sys.star.T ?? 5772), star);
  for (const m of mates) add(m.name ?? m.short, 13, m.tone, worldOf(sys, m, star));
  const most = Math.max(...shown.map(b => b.km));
  // A giant's crumbs are too many to list unasked.
  const wee = shown.filter(b => b.mini && b !== o.body); if (wee.length) { const b = document.createElement('button'); b.type = 'button'; b.textContent = `and ${wee.length} small ${wee.length > 1 ? 'moons' : 'moon'}`; b.onclick = () => { b.remove(); for (const m of wee) add(m.short, 5, m.tint, worldOf(sys, m, star)); }; queueMicrotask(() => row.append(b)); }
  for (const b of shown) { if (wee.includes(b)) continue; const obj = worldOf(sys, b, star) ?? cat.bodies.find(x => x.name === b.name); if (obj && !(obj === o && !dive.on)) add(b.short ?? b.name, Math.round(5 + 8 * Math.sqrt(b.km / most)), tone(b), obj); }
  el.hidden = !row.childElementCount;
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
  renderRuler();
  if (dive.on) {
    const v = dive.visit, km = dive.km;
    if (v.telescope && dive.u < 0.5) { $('fovRead').textContent = 'Through a telescope'; $('fovKind').textContent = 'from Earth'; }
    else { $('fovRead').textContent = distance(km); $('fovKind').textContent = v.surface === 1 && dive.alt < 3 ? v.over ?? 'above the surface' : v.scene === 'hole' && dive.alt < 60 ? 'from the horizon' : dive.alt < 1 && !v.surface ? 'from the center' : 'away'; }
  } else { $('fovRead').textContent = fmtAngle(view.fov); $('fovKind').textContent = 'across'; }
  $('awayRead').textContent = dive.on ? `${$('fovRead').textContent} ${$('fovKind').textContent}` : '';
  // limit messages, once per kind
  const atLimit = !dive.on && view.fov <= view.minFov * 1.02 && st.limitNote;
  if (atLimit && limitShown !== st.limitNote.key) { limitShown = st.limitNote.key; toast(st.limitNote.text, 6000); }
  if (!atLimit && view.fov > view.minFov * 1.6) limitShown = '';
  renderProvenance();
}

function renderProvenance() {
  if (dive.on) { const html = '<b>Simulation</b>, not a photograph'; if (html !== lastProv) { $('provenance').innerHTML = html; lastProv = html; } return; }
  const parts = [view.fov < 14 && gaia?.shown?.length ? `<b>Live sky</b> · every star is real, from <a href="https://www.cosmos.esa.int/gaia" target="_blank" rel="noopener">Gaia DR3</a>; galaxies and nebulae are 3D models at their measured place, size and tilt` : '<b>Live sky</b> · stars to magnitude 8.5 and NASA’s Milky Way map, drawn for this place and time'];
  const moon = sky.bodies.Moon;
  if (moon && moon.radiusDeg * view.pxPerDeg() > 40 && moon.alt > -1) parts.push('Moon rendered from the NASA SVS LRO colour mosaic');
  const html = parts.join(' · ');
  if (html !== lastProv) { $('provenance').innerHTML = html; lastProv = html; }
}

function renderStatus() {
  const net = navigator.onLine;
  $('credits').innerHTML = `<p>Orbits of moons, dwarf planets, comets and 19,000 asteroids: NASA/JPL Horizons and Small-Body Database. Paths of the space probes: JPL Horizons. Satellites and space stations: CelesTrak, December 2026; they drift from these places over some weeks. Asteroids are drawn far brighter than they are.</p><p>Places and sizes of the wonders come from Green 2024 (supernova remnants), Oei 2024 (Porphyrion), Predehl 2020 (the bubbles of the Milky Way), Norris 2022 (ORC 1), ALMA 2015 (HL Tauri), Reipurth 2019 (HH 212) and Koposov 2010 (GD-1). ${cat.pulsars ? `${cat.pulsars.length.toLocaleString()} neutron stars come from the ATNF Pulsar Catalogue. ` : ''}${cat.stars.length.toLocaleString()} stars and ${cat.dsos.length} deep-sky objects come with the page and work offline. The 43,475 nearest galaxies on the way out are real (2MASS Redshift Survey, Tempel 2016); farther ones, and the threads between them, come from a gravity simulation. The threads are dark matter and thin gas, which no eye could see. Fainter stars stream from Gaia DR3 as you zoom, and dots you click are looked up in Gaia, GLADE+, HyperLEDA and Milliquas. ${cat.holes ? `${(cat.holes.length + cat.far.length).toLocaleString()} black holes, quasars and active galaxies come with the page too; a name found nowhere here is looked up in NASA’s Extragalactic Database. ` : ''}Only a position on the sky, or the name you searched for, is sent.</p><p>Planets, Moon and Sun are calculated in your browser by Astronomy Engine. No photographs of the sky are used. <a href="README.md" target="_blank" rel="noopener">All credits and limits</a></p>`;
  document.body.classList.toggle('offline', !net);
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
  if (roam?.on) comeHome(true); endDive(); st.playing = false;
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
function savePrefs() { store.set('prefs', { layers: st.layers }); }

/* =================================================================== UI wiring */

let openSheetId = null;
function openSheet(id) {
  if (openSheetId && openSheetId !== id) closeSheet(openSheetId, false);
  const el = $(id);
  el.hidden = false; openSheetId = id; if (id === 'exploreSheet' && exploreOld) renderExplore();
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

const hooks = {};
/** Clicking something turns the telescope to it and keeps it there while the sky turns. */
function follow(o) { select(o); if (o.kind !== 'constellation') center(o, Math.min(view.fov, 60)); }

function initUI() {
  // sky interaction
  const skyEl = $('sky');
  Object.assign(hooks, {
    dive: { get on() { return dive.on || roam?.on; }, drag: (...a) => roam?.on ? roam.drag(...a) : dive.drag(...a), zoom: (f, x, y) => roam?.on ? roam.zoom(f, x, y) : dive.zoom(f) }, onDeeper: deeper, onTouch() { if (dive.flight) { dive.goal = dive.u; dive.flight = null; } },
    yOff: () => stageShift,
    onManual() { st.lock = null; if (st.track) { st.track = false; $('tTrack').setAttribute('aria-pressed', 'false'); } },
    zoomTo,
    async onClick(x, y) {
      if (roam?.exit) { roam.exit.rush = 4; return; } if (roam?.flight?.tour) { roam.flight.rush = 5; return; }      // a touch hurries a long journey along
      if (roam?.on) { const o = overlay.pick(x, y) ?? roam.pick(x, y); if (o && (o !== roam.pivot || $('target').hidden)) select(o); else if (!o && st.sel && st.sel !== roam.pivot) select(null); return; }
      if (dive.on) { const o = overlay.pick(x, y); if (o && o !== dive.target) flyTo(o); return; }
      const o = overlay.pick(x, y);
      if (o) return follow(o);
      // A streamed dot: ask the catalogues what it is.
      const mine = ++flightPending, found = await faint(x, y, 14);
      if (mine !== flightPending) return;
      if (found) return follow(found);
      if (st.sel) select(null);
    },
    /** Twice on anything in space: go there. On nothing: go that way. */
    onDoubleSpace(x, y) { if (!roam?.on) return; const o = overlay.pick(x, y) ?? roam.pick(x, y); if (o && o.kind !== 'constellation' && o !== roam.pivot) flyTo(o); else roam.zoom(1, x, y); },
    onDouble(hd) {
      const p = azAltFromHor(hd);
      view.glideTo({ az: p.az, alt: p.alt, fov: Math.max(view.minFov, view.fov / 2) }, 900, reduced.matches);
    },
  });
  bindInput(skyEl, view, hooks);
  initRuler();
  skyEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && st.sel) visitOf(st.sel, { cat, sky, time: st.time }) ? flyTo(st.sel) : center();
  });

  // global keys
  addEventListener('keydown', e => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
    if (e.key === 'Escape') {
      if ($('searchList').hidden === false) return closeSearch();
      if (openSheetId) return closeSheet(openSheetId);
      if (roam?.on) { if (st.sel) select(null); return; }
      if (dive.on) { if (dive.held) endDive(); else goHome(); return; }
      if (st.sel) return select(null);
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    // Arrows turn the view for as long as they are held, unless a list or slider that has the focus wants them.
    if (/^Arrow/.test(k)) { if (e.defaultPrevented || openSheetId || document.activeElement?.closest?.('[role=slider],[role=tablist],[role=listbox],[role=radiogroup]')) return; e.preventDefault(); downKeys.add(k.toLowerCase()); if (e.shiftKey) downKeys.add('shift'); return; }
    if (k === '/') { e.preventDefault(); $('searchInput').focus(); return; }
    if (k === '+' || k === '=') { zoomBy(0.34); return; }
    if (k === '-' || k === '_') { zoomBy(-0.34); return; }
    // Moving always works: from the ground it lifts off, beside a thing it lets go of it.
    const go = k.toLowerCase(); if (!e.ctrlKey && !e.metaKey && !e.altKey) downKeys.add(go); if ('wasd'.includes(go) || roam?.on && 'qerf'.includes(go)) { e.preventDefault(); if (e.repeat && roam?.keys.has(go)) return; if (roam?.on) { roam.keys.add(go); if (roam.pivot || roam.stand) { roam.free(); if (st.sel) renderFacts(true); } } else if (!e.repeat) { setOut(dive.on ? 'loose' : 'lift').then(ok => { if (ok) { roam.free(); for (const h of downKeys) roam.keys.add(h); } }); } return; }
    if (k === 'Shift') { roam?.keys.add('shift'); return; }
    const L = (roam?.on ? ['snames', 'orbits', 'far', 'blur', 'swarm'] : ['snames', 'lines', 'cnames', 'dsos', 'ground', 'atmosphere'])[+k - 1];
    if (L) { toggleLayer(L); return; }
    if (k === 'k' || k === 'K' || (k === ' ' && document.activeElement === skyEl)) { e.preventDefault(); togglePlay(); }
    else if (k === '[') stepTime(-86400);
    else if (k === ']') stepTime(86400);
    else if (k === ',') stepTime(-3600);
    else if (k === '.') stepTime(3600);
    else if (k === 'Home') goNow();
    else if (k === 'r' || k === 'R') resetView();
  });

  addEventListener('keyup', e => { downKeys.delete(e.key.toLowerCase()); roam?.keys.delete(e.key.toLowerCase()); }); addEventListener('blur', () => { downKeys.clear(); roam?.keys.clear(); });
  $('leaveBtn').addEventListener('click', () => setOut('orbit')); $('roamHome').addEventListener('click', homeward); $('roamShare').addEventListener('click', share);
  // Reaching for the address bar takes the page's focus away: that is when a link is about to be copied.
  for (const k of ['pointerdown', 'wheel', 'keydown']) addEventListener(k, () => { touched = performance.now(); rested = false; if (roam?.on || $('boot').hidden) cameBy = ''; }, { passive: true, capture: true });
  addEventListener('blur', () => setTimeout(() => document.activeElement?.tagName !== 'IFRAME' && leaveShot(), 60)); document.documentElement.addEventListener('mouseleave', e => { if (e.clientY <= 0) leaveShot(); }); $('tStand').addEventListener('click', () => standOn(st.sel)); $('tWoods').addEventListener('click', () => intoWoods(st.sel)); $('tRing').addEventListener('click', () => intoRing(st.sel)); $('roamAge').addEventListener('click', () => { era.start(roam.pivot); $('roamAge').hidden = true; }); $('tAge').addEventListener('click', () => { era.start(st.sel); renderFacts(true); });
  $('roamPad').querySelectorAll('button').forEach(b => { b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); if (roam.pivot || roam.stand) roam.free(); roam.push = [0, 0, +b.dataset.push]; }); for (const k of ['pointerup', 'pointercancel']) b.addEventListener(k, () => (roam.push = [0, 0, 0])); });

  // layers
  document.querySelectorAll('.rail__btn[data-layer]').forEach(b => {
    b.setAttribute('aria-pressed', String(!!st.layers[b.dataset.layer]));
    b.addEventListener('click', () => toggleLayer(b.dataset.layer));
  });
  $('roamToday').addEventListener('click', () => { goNow(); familyKey = ''; renderFacts(true); });
  $('skyBtn').addEventListener('click', () => toggleSheet('skySheet')); $('dateBtn').addEventListener('click', () => $('clockBtn').click());
  $('ladder').innerHTML = LEVELS.map(([n]) => `<button type="button"><span>${n}</span></button>`).join(''); $('ladder').querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => goLevel(i)));
  $('roamPlace').addEventListener('click', () => document.body.classList.toggle('climbing')); skyEl.addEventListener('pointerdown', () => document.body.classList.remove('climbing'));
  $('tPass').addEventListener('click', () => { const o = st.sel, v = visitOf(o, { cat, sky, time: st.time }); if (!v?.passed || !roam?.on) return; keepPlace(); st.rate = 1; setTime((v.passed + 14 - 2440587.5) * 864e5, false); v.system.update(st.time); roam.flyTo(o, 3200); familyKey = ''; renderFacts(true); });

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

  // search
  const input = $('searchInput'), list = $('searchList');
  let results = [], active = -1, asking = 0, go = false, asked = new Map();
  const show = () => {
    const q = input.value.trim(), key = q.toLowerCase(); clearTimeout(asking);
    const got = q ? cat.suggest(q) : { list: [], near: 0 }; results = got.list; let guess = q && (!results.length || results[0].close), note = '';
    // "rocky planets", "a random pulsar": a kind of thing rather than a thing.
    const lucky = /^(random|surprise|anywhere|somewhere)/i.test(q), kinds = q.length > 3 && !lucky ? Finder.asks(q) : [];
    const ask = [...(/^(earth.*)?(forests?|woods?|woodlands?|jungles?|rainforests?|trees?)( .*earth.*)?$/i.test(q) ? [{ woods: true, label: 'A forest on Earth', sub: 'A different one every time' }] : []), ...(lucky ? [{ random: true, label: 'Somewhere random', sub: 'A different place every time' }] : []), ...kinds.map(k => ({ find: k.state, label: k.label, sub: 'Browse them, nearest first' }))];
    if (ask.length) { const exact = results.filter(r => !r.close && r.score > 60); results = [...exact.filter(r => r.score >= 95), ...ask, ...exact.filter(r => r.score < 95)].slice(0, 8); guess = false; }
    if (guess) {      // nothing is called exactly that: offer the closest names, and ask NASA meanwhile
      const far = asked.get(key);
      if (far) results = [{ obj: far, label: titleOf(far) }, ...results.filter(r => r.obj !== far)].slice(0, 8);
      else {
        const ask = q.length > 2 && far === undefined && navigator.onLine;
        note = results.length && !(ask && got.near < 0.6) ? 'Closest matches' : ask ? `Looking up “${esc(q)}” in NASA’s catalogue…` : `Nothing is called “${esc(q)}”. Try a name like Vega, Phoenix A, M 42 or NGC 869.`;
        if (ask) asking = setTimeout(async () => {
          const o = await lookup(q).catch(() => null); asked.set(key, o);
          if (input.value.trim().toLowerCase() !== key || list.hidden || active > 0) return;
          const now = go; show(); if (o && now) choose(0);
        }, 650);
      }
    }
    active = results.length && (!guess || asked.get(key) || got.near > 0.6) ? 0 : -1;
    if (!q) { closeSearch(); return; }
    list.hidden = false; $('toast').hidden = true; input.setAttribute('aria-expanded', 'true');
    list.innerHTML = (note ? `<li class="empty" role="option" aria-disabled="true">${note}</li>` : '') + results.map((r, i) => {
      if (!r.obj) return `<li role="option" id="sr${i}" aria-selected="${i === active}" data-i="${i}"><span class="r-name">${r.label}</span><span class="r-kind">Finder</span><span class="r-sub">${r.sub}</span></li>`;
      const o = r.obj, d = dirOfSel(o);
      const h = d ? azAltFromHor(sky.toHor(d)) : null;
      const kind = o.kind === 'star' ? 'Star' : o.kind === 'dso' ? o.typeName : o.kind === 'constellation' ? 'Constellation' : o.typeName.split(' ·')[0];
      const sub = h ? (h.alt >= 0 ? `${Math.round(h.alt)}° up in the ${compassPoint(h.az)}` : `<span class="r-down">below the horizon now</span>`) : '';
      const extra = o.kind === 'star' && o.mag != null ? ` · mag ${o.mag.toFixed(1)}` : o.kind === 'dso' && o.mag ? ` · mag ${o.mag}` : '';
      return `<li role="option" id="sr${i}" aria-selected="${i === active}" data-i="${i}"><span class="r-name">${matched(r.label, q).map(([t, on]) => on ? `<mark>${esc(t)}</mark>` : esc(t)).join('')}</span><span class="r-kind">${esc(kind)}</span><span class="r-sub">${sub}${extra}</span></li>`;
    }).join('');
    input.setAttribute('aria-activedescendant', active >= 0 ? 'sr' + active : '');
  };
  const choose = i => {
    const r = results[i]; if (!r) return;
    closeSearch(); input.value = ''; input.blur();
    if (r.woods) return intoWoods(cat.worlds('earth')); if (r.random) { explorer.show(null); return explorer.any(); } if (r.find) { openSheet('exploreSheet'); return explorer.show(r.find); }
    // Out in space, naming a place is asking to go there.
    if (roam?.on && r.obj.kind !== 'constellation' && visitOf(r.obj, { cat, sky, time: st.time })) flyTo(r.obj); else follow(r.obj);
    $('sky').focus({ preventScroll: true });
  };
  input.addEventListener('input', () => { go = false; show(); });
  input.addEventListener('focus', () => { void cat.ready; if (input.value) show(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
      list.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
      input.setAttribute('aria-activedescendant', 'sr' + active);
      list.querySelector(`#sr${active}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0) choose(active); else go = true; }
  });
  list.addEventListener('pointerdown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(+li.dataset.i); } });
  input.addEventListener('blur', () => setTimeout(closeSearch, 150));

  // target panel
  $('tGrip').addEventListener('click', () => pull(!$('target').classList.contains('open')));
  /** Swiping the top of a drawer. */
  const swipe = (el, grip, up, down) => {
    let y0 = null, id = 0;
    el.addEventListener('pointerdown', e => { if (innerWidth > 720 || !e.target.closest(grip) || e.target.closest('.icon-btn')) return; y0 = e.clientY; id = e.pointerId; });
    el.addEventListener('pointermove', e => { if (y0 === null || e.pointerId !== id) return; const d = e.clientY - y0; if (Math.abs(d) < 28) return; y0 = null; if (d < 0) up?.(); else down?.(); el.addEventListener('click', x => { x.stopPropagation(); x.preventDefault(); }, { capture: true, once: true }); setTimeout(() => el.dispatchEvent(new Event('settled')), 0); });
    for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => (y0 = null));
  };
  swipe($('target'), '#tGrip, header', () => pull(true), () => pull(false));
  document.querySelectorAll('.sheet').forEach(el => swipe(el, '.sheet__head', null, () => closeSheet(el.id)));
  $('tClose').addEventListener('click', () => select(null));
  $('tCenter').addEventListener('click', () => center());
    $('tTrack').addEventListener('click', () => {
    st.track = !st.track;
    $('tTrack').setAttribute('aria-pressed', String(st.track));
    if (st.track) center(st.sel, view.fov);
  });

  // field of view
  $('zoomIn').addEventListener('click', () => zoomBy(0.7, 600)); $('zoomOut').addEventListener('click', () => zoomBy(-0.7, 600));
  $('tGo').addEventListener('click', () => dive.on ? dive.held ? dive.fly(0, 2600) : goHome() : flyTo(st.sel));
  $('exploreBtn').addEventListener('click', () => toggleSheet('exploreSheet'));
  explorer = new Explorer({ cat, els: { root: $('finder'), list: $('exploreList') }, far: lightYears, ready: () => cat.ready ?? new Promise(r => setTimeout(r, 2500)),
    at: () => roam?.on ? roam.P : [0, 0, 0], ours: () => solarSystem(sky).bodies, go: (o, lucky) => { closeSheet('exploreSheet', false); if (lucky) toast(`Off to ${lucky.name}${lucky.near ? '' : `, ${lightYears(lucky.pc)} away`}.`); flyTo(o); } });
  explorer.anywhere = anywhere;
  $('exploreList').addEventListener('click', e => { if (e.target.closest('button[data-woods]')) { closeSheet('exploreSheet', false); return intoWoods(cat.worlds('earth')); } const mo = e.target.closest('button[data-moment]'); if (mo) return goMoment(MOMENTS[+mo.dataset.moment]); const b = e.target.closest('button[data-find]'); if (!b) return; const o = cat.search(b.dataset.find, 1)[0]?.obj; if (o) { closeSheet('exploreSheet', false); flyTo(o); } });

  // time
  $('playBtn').addEventListener('click', togglePlay);
  document.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => stepTime(+b.dataset.step)));
  const setRate = v => { st.rate = +v; st.playing = true; $('rateSel').value = v; };
  $('rateSel').addEventListener('change', e => setRate(e.target.value));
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
  skyEl.addEventListener('pointerdown', () => { if (openSheetId && openSheetId !== 'eventCard') closeSheet(openSheetId, false); });
  addEventListener('online', renderStatus); addEventListener('offline', () => { renderStatus(); toast('You are offline. Bright stars and everything bundled still work; faint stars need a connection.'); });
  $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('The graphics context was lost. Reload the page to restore the sky.'); });
  renderStatus();
}

function zoomBy(folds, ms = 0) {
  if (roam?.on) return roam.zoom(folds * 1.2);
  if (folds < 0 && view.fov >= FOV_MAX * 0.999 && !dive.on) return setOut('lift');
  if (dive.on) return dive.zoom(folds * 1.6);
  if (folds > 0 && view.fov <= view.minFov * 1.002) return deeper(folds);
  const fov = Math.max(view.minFov, Math.min(FOV_MAX, view.fov * Math.exp(-folds)));
  hooks.at = [view.W / 2, view.H / 2];
  ms ? view.glideTo({ fov }, ms, reduced.matches) : zoomTo(fov, view.W / 2, view.H / 2);
}

/* =================================================================== the ruler: one scale from the whole sky to a surface */

const SPLIT = 0.46;
const skyMark = fov => SPLIT * Math.log(FOV_MAX / Math.max(fov, FINE)) / Math.log(FOV_MAX / FINE);
let rulerFor = null;
function renderRuler() {
  const p = dive.on ? SPLIT + (1 - SPLIT) * Math.max(0, dive.u) : skyMark(view.fov);
  $('rulerThumb').style.transform = `translateY(${(p * $('rulerTrack').clientHeight).toFixed(1)}px)`;
  const el = $('rulerTrack'); el.setAttribute('aria-valuenow', Math.round(p * 100)); el.setAttribute('aria-valuetext', `${$('fovRead').textContent} ${$('fovKind').textContent}`);
  const key = dive.on ? dive.visit : null;
  if (key === rulerFor && $('rulerMarks').childElementCount) return;
  rulerFor = key;
  const at = (y, name) => `<span style="top:${(y * 100).toFixed(2)}%">${name}</span>`;
  let html = at(skyMark(150), 'Whole sky') + at(skyMark(25), 'Constellation') + at(skyMark(1.2), 'Telescope');
  if (dive.on) {
    const u = v => SPLIT + (1 - SPLIT) * v, v = dive.visit;
    html += at(u(dive.there), { star: 'Star', hole: 'Black hole', galaxy: 'Galaxy', cloud: st.sel?.typeName?.split(' ').pop().replace(/^./, c => c.toUpperCase()) ?? 'Cloud', lens: 'Lens', neutron: 'Neutron star', world: st.sel?.typeName === 'Moon' || st.sel?.kind === 'moon' ? 'Moon' : 'Planet' }[v.scene]) + at(1, { star: 'Surface', neutron: 'Crust', hole: 'Horizon', galaxy: 'Core', cloud: 'Core', lens: 'Core' }[v.scene]);
  } else html += '<span class="far" style="top:73%">Fly on to<br>anything</span>';
  $('rulerMarks').innerHTML = html;
}
function initRuler() {
  const track = $('rulerTrack'); let held = false;
  const put = e => {
    const b = track.getBoundingClientRect(), p = Math.max(0, Math.min(1, (e.clientY - b.top) / b.height));
    view.anim = null;
    if (dive.on) { if (p >= SPLIT) dive.jump((p - SPLIT) / (1 - SPLIT)); else { dive.jump(0); if (dive.u < 0.05) { endDive(); } } }
    else if (p <= SPLIT) { view.fov = Math.max(view.minFov, FOV_MAX * Math.pow(FINE / FOV_MAX, p / SPLIT)); view.update(); }
    else if (st.sel && !deeperBusy) { deeperBusy = true; startDive(st.sel).then(ok => { if (ok) dive.jump((p - SPLIT) / (1 - SPLIT)); }).finally(() => (deeperBusy = false)); }
    else deeper(0.5);
  };
  track.addEventListener('pointerdown', e => { held = true; track.setPointerCapture(e.pointerId); put(e); });
  track.addEventListener('pointermove', e => { if (held) put(e); });
  for (const k of ['pointerup', 'pointercancel']) track.addEventListener(k, () => (held = false));
  track.addEventListener('keydown', e => { const k = { ArrowDown: 0.34, ArrowRight: 0.34, ArrowUp: -0.34, ArrowLeft: -0.34, PageDown: 1.4, PageUp: -1.4 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); zoomBy(k); } });
}

/* =================================================================== places worth going */

const PLACES = [
  ['Wonders', ['Porphyrion', 'Fermi Bubbles', 'Cassiopeia A', 'SN 1987A', 'Homunculus Nebula', 'HL Tauri', 'HH 212', 'Zeta Ophiuchi’s Bow Shock', 'V838 Monocerotis', 'Hanny’s Voorwerp', 'Bullet Cluster', 'Perseus Cluster Bubbles', 'ORC 1', 'LAB-1', 'Sagittarius Stream', 'GD-1 Stream']],
  ['About to collide', ['Theia', 'HD 172555', 'ASASSN-21qj', 'BD+20 307', 'V1309 Scorpii', 'HM Cancri', 'GW170817', 'GW150914', 'GW190521', 'PKS 2131-021', 'SDSS J1430+2303']],
  ['Great voids', ['Local Void', 'Boötes Void', 'Sculptor Void', 'Giant Void', 'Eridanus Supervoid']],
  ['Our neighbors', ['Moon', 'Mars', 'Jupiter', 'Saturn', 'Titan', 'Enceladus', 'Triton', 'Pluto', 'Ceres']],
  ['Made by people', ['ISS', 'Hubble', 'Webb', 'Tiangong', 'Voyager 1', 'Voyager 2', 'New Horizons', 'Parker Solar Probe', 'Europa Clipper']],
  ['Comets and visitors', ['Halley', 'Hale-Bopp', '67P', 'Encke', 'Tsuchinshan-ATLAS', '3I/ATLAS', 'Oumuamua', 'Bennu']],
  ['Stars with planets', ['TRAPPIST-1', '51 Peg', 'HR 8799', 'Kepler-90', '55 Cnc', 'HD 189733']],
  ['Black holes', ['M87*', 'Sgr A*', 'Cygnus X-1', 'Gaia BH1', 'Phoenix A', 'TON 618', 'Holmberg 15A*', 'OJ 287', 'LMC X-1']],
  ['Jets from both poles', ['3C 273', 'M87*', 'Cygnus A*', '3C 120*', 'OJ 287']],
  ['Neutron stars', ['Crab Pulsar', 'Vela Pulsar', 'SGR 1806-20', 'PSR J1748-2446ad', 'RX J1856', 'Geminga', 'Double Pulsar A']],
  ['Bent light', ['Abell 370', 'SMACS 0723', 'Cosmic Horseshoe', 'Einstein Cross']],
  ['Galaxies', ['M 31', 'M 51', 'M 104', 'NGC 1300', 'Cartwheel', 'Hoag’s Object', 'M 82', 'M 87']],
  ['Stars', ['Sun', 'Betelgeuse', 'Vega', 'Antares', 'Rigel', 'Arcturus']],
  ['Record holders', ['Stephenson 2-18', 'WOH G64', 'VY Canis Majoris', 'WR 102', 'R136a1', '2MASS J0523-1403']],
  ['Two suns or more', ['Sirius', 'Algol', 'Castor', 'Capella', 'Rigil Kentaurus', 'Kepler-16']],
  ['Clusters', ['M 45', 'M 13', 'NGC 5139', 'NGC 869']],
  ['Nebulae', ['M 42', 'M 1', 'M 57', 'NGC 7293', 'M 16']],
];
/** Things that happened, or will: where to be, and when. */
const MOMENTS = [
  ['The Moon’s shadow crosses Egypt', '2027-08-02T10:07Z', 'Earth', 'sun'], ['The Moon’s shadow crosses Texas', '2024-04-08T18:40Z', 'Earth', 'sun'], ['Voyager 1 nears Jupiter', '1979-03-04T06:00Z', 'Voyager 1'], ['Voyager 2 nears Neptune', '1989-08-24T14:00Z', 'Voyager 2'], ['New Horizons nears Pluto', '2015-07-14T09:40Z', 'New Horizons'], ['Halley comes by the Sun', '1986-02-23T00:00Z', 'Halley'], ['Parker grazes the Sun', '2024-12-24T11:50Z', 'Parker Solar Probe'], ['The great comet of 1997', '1997-04-15T00:00Z', 'Hale-Bopp'],
];
async function goMoment([, when, name, how]) {
  closeSheet('exploreSheet', false); if (!roam?.on || leaving || roam.exit) return; await flights(); if (!realm.ours) { bound = null; await crossTo('', true); } const o = cat.search(name, 2)[0]?.obj; if (!o) return; keepPlace(); st.rate = 1; setTime(Date.parse(when), false); const v = visitOf(o, { cat, sky, time: st.time }); v.system.update(st.time);
  select(o); roam.flyTo(o, 5200); if (how === 'sun' && roam.flight) {      // from over the shoulder of the Moon, so its shadow is in full view
    const u = d => { const l = Math.hypot(...d); return d.map(x => x / l); }, m = v.system.by.Moon, b = v.open.body, n = u(m.p.map((x, i) => x - b.p[i])), k = u([n[1], -n[0], 0]); roam.flight.n1 = u(n.map((x, i) => x + k[i] * 0.42 + (i === 2 ? 0.12 : 0)));
  }
  familyKey = ''; renderFacts(true); toast(fmtDate(st.time, st.loc.tz));
}
let explorer = null;
/** Over a hundred searches, so only when someone opens the list, and again only if more has arrived since. */
let exploreOld = true;
function renderExplore() {
  exploreOld = true; if ($('exploreSheet').hidden) return; exploreOld = false;
  $('exploreList').innerHTML = `<section><h3>On Earth</h3><button type="button" data-woods><i style="background:#6f9a4a"></i><b>A forest</b><span>new each time</span></button></section><section><h3>Moments</h3>${MOMENTS.map(([t, d], i) => `<button type="button" data-moment="${i}"><i style="background:#ffd9a0"></i><b>${esc(t)}</b><span>${d.slice(0, 4)}</span></button>`).join('')}</section>` + PLACES.map(([title, ids]) => `<section><h3>${title}</h3>${ids.map(id => {
    const o = cat.search(id, 1)[0]?.obj; if (!o) return '';
    const v = visitOf(o, { cat, sky, time: st.time }), label = o.kind === 'dso' && !o.extra && o.name ? o.name : titleOf(o).split(' · ')[0];
    return `<button type="button" data-find="${esc(id)}"><i style="background:${v?.tint ?? '#fff'}"></i><b>${esc(label)}</b><span>${v?.stats?.[0]?.[0] === 'Distance' ? esc(v.stats[0][1]) : v?.true ? /minutes|hours|seconds/.exec(v.lead) ? esc(v.lead.match(/[\d.,]+ (seconds|minutes|hours)/)[0].replace(/(\d) /, '$1 light‑')) : '' : ''}</span></button>`;
  }).join('')}</section>`).join('');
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
  const names = { lines: 'Constellation figures', cnames: 'Constellation names', snames: 'Star names', dsos: 'Deep-sky objects', far: 'Constellation lines', orbits: 'Orbits', swarm: 'Satellites', blur: 'Motion blur', ground: 'Ground', atmosphere: 'Atmosphere' };
  say(`${names[k]} ${st.layers[k] ? 'on' : 'off'}`);
  if (k === 'ground' && !st.layers[k]) toast('Ground off: you can now see objects below the horizon.');
  if (k === 'atmosphere' && !st.layers[k]) toast('Atmosphere off: no sky glow, extinction or twinkle, so stars show even in daylight.');
}
function togglePlay() { st.playing = !st.playing; if (st.playing && st.rate === 0) st.rate = 1; }
function stepTime(sec) { setTime(st.time + sec * 1000, false); }
function goNow() {
  st.rate = 1; st.playing = true; $('rateSel').value = '1';
  setTime(Date.now(), false); st.focus = null;
  say('Returned to the present moment.');
}
function resetView() {
  endDive();
  st.track = false; $('tTrack').setAttribute('aria-pressed', 'false');
  view.glideTo({ az: 180, alt: innerWidth > innerHeight ? 26 : 30, fov: innerWidth > innerHeight ? 100 : 70 }, 1300, reduced.matches);
  say('View reset: facing south.');
}

window.__orb = { tune, dive, view, st, sky, get gaia() { return gaia; }, get sketches() { return sketches; }, get cat() { return cat; }, get gl() { return gl; }, get roam() { return roam; }, setOut, standOn, comeHome, flyTo, crossTo, lodger, leaveShot, realm, select, era };
boot();
