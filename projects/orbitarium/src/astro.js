// Astronomy layer: everything time- and place-dependent goes through Astronomy Engine
// (Don Cross, MIT; vendored at vendor/astronomy-2.1.19.min.js and exposed as window.Astronomy).
//
// Frames
//   EQJ  J2000 mean equator / equinox (≈ ICRS to milliarcseconds). Catalog + survey frame.
//   HOR  local horizontal: x = north, y = west, z = zenith (Astronomy Engine convention).
// The per-frame matrix M (EQJ → HOR) includes precession, nutation and Earth rotation.
// Atmospheric refraction is not applied anywhere so stars, planets and imagery stay on one
// geometric frame; near the horizon real objects appear up to ~0.6° higher.

export const AE = globalThis.Astronomy;
export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
export const RADIUS_KM = { Sun: 695700, Moon: 1737.4, Mercury: 2439.7, Venus: 6051.8, Mars: 3389.5, Jupiter: 69911, Saturn: 58232, Uranus: 25362, Neptune: 24622 };
const AU_KM = 149597870.7;

export const observerOf = loc => new AE.Observer(loc.lat, loc.lon, loc.elev || 0);

export function vecFromRaDec(raDeg, decDeg, out = new Float64Array(3)) {
  const a = raDeg * DEG, d = decDeg * DEG, c = Math.cos(d);
  out[0] = c * Math.cos(a); out[1] = c * Math.sin(a); out[2] = Math.sin(d);
  return out;
}
export function raDecFromVec(v) {
  const r = Math.hypot(v[0], v[1], v[2]);
  let ra = Math.atan2(v[1], v[0]) * RAD;
  if (ra < 0) ra += 360;
  return { ra, dec: Math.asin(Math.max(-1, Math.min(1, v[2] / r))) * RAD };
}
/** Unit HOR vector from azimuth (from north through east) and altitude, degrees. */
export function horFromAzAlt(az, alt, out = new Float64Array(3)) {
  const a = az * DEG, h = alt * DEG, c = Math.cos(h);
  out[0] = c * Math.cos(a); out[1] = -c * Math.sin(a); out[2] = Math.sin(h);
  return out;
}
export function azAltFromHor(v) {
  let az = Math.atan2(-v[1], v[0]) * RAD;
  if (az < 0) az += 360;
  return { az, alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) * RAD };
}

/** Sky state for one instant at one place. */
export class Sky {
  constructor() {
    this.M = new Float64Array(9);   // row-major EQJ → HOR
    this.Mgl = new Float32Array(9); // column-major for GLSL (same matrix)
    this.bodies = {};
  }

  /** Recompute the frame every call; bodies only when `full` (they move slowly). */
  update(ms, loc, full = true) {
    const t = AE.MakeTime(new Date(ms));
    const obs = observerOf(loc);
    this.time = t; this.obs = obs; this.ms = ms; this.loc = loc;
    const rot = AE.Rotation_EQJ_HOR(t, obs).rot;
    // RotateVector computes v'_i = Σ_j rot[j][i] v_j, so M[i][j] = rot[j][i].
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      this.M[i * 3 + j] = rot[j][i];
      this.Mgl[j * 3 + i] = rot[j][i];
    }
    if (!full && this.bodies.Sun) {
      for (const name of BODIES) { const b = this.bodies[name]; this.toHor(b.eqj, b.hor || (b.hor = new Float64Array(3))); Object.assign(b, azAltFromHor(b.hor)); }
      this.sunAlt = this.bodies.Sun.alt; this.moonAlt = this.bodies.Moon.alt;
      return this;
    }
    for (const name of BODIES) this.bodies[name] = this.body(name, t, obs);
    this.frames = {};
    for (const name of BODIES) { if (name !== 'Sun') { try { this.frames[name] = this.bodyFrame(name); } catch { /* no model */ } } }
    const sun = this.bodies.Sun, moon = this.bodies.Moon;
    this.sunAlt = sun.alt;
    this.moonAlt = moon.alt;
    return this;
  }

  toHor(eqj, out = new Float64Array(3)) {
    const m = this.M, x = eqj[0], y = eqj[1], z = eqj[2];
    out[0] = m[0] * x + m[1] * y + m[2] * z;
    out[1] = m[3] * x + m[4] * y + m[5] * z;
    out[2] = m[6] * x + m[7] * y + m[8] * z;
    return out;
  }
  toEqj(hor, out = new Float64Array(3)) {
    const m = this.M, x = hor[0], y = hor[1], z = hor[2];
    out[0] = m[0] * x + m[3] * y + m[6] * z;
    out[1] = m[1] * x + m[4] * y + m[7] * z;
    out[2] = m[2] * x + m[5] * y + m[8] * z;
    return out;
  }

  body(name, t, obs) {
    const B = AE.Body[name];
    // Topocentric J2000 apparent direction (light-time and aberration corrected).
    const eq = AE.Equator(B, t, obs, false, true);
    const eqj = vecFromRaDec(eq.ra * 15, eq.dec);
    const hor = this.toHor(eqj);
    const { az, alt } = azAltFromHor(hor);
    const distKm = eq.dist * AU_KM;
    const radiusDeg = Math.asin(Math.min(1, RADIUS_KM[name] / distKm)) * RAD;
    let mag = name === 'Sun' ? -26.74 : NaN, phase = 1, phaseAngle = 0;
    if (name !== 'Sun') {
      try {
        const il = AE.Illumination(B, t);
        mag = il.mag; phase = il.phase_fraction; phaseAngle = il.phase_angle;
        if (name === 'Saturn') this.ringTilt = il.ring_tilt;
      } catch { /* Illumination can throw for degenerate geometry; keep defaults */ }
    }
    return { name, ra: eq.ra * 15, dec: eq.dec, eqj, hor, az, alt, distKm, distAU: eq.dist, radiusDeg, mag, phase, phaseAngle };
  }

  /** Body-fixed orientation matrix (row-major, EQJ → body) from the IAU rotation model. */
  bodyFrame(name) {
    const ax = AE.RotationAxis(AE.Body[name], this.time);
    const a = (ax.ra * 15 + 90) * DEG, b = (90 - ax.dec) * DEG, w = ax.spin * DEG;
    const Rz = th => [Math.cos(th), Math.sin(th), 0, -Math.sin(th), Math.cos(th), 0, 0, 0, 1];
    const Rx = th => [1, 0, 0, 0, Math.cos(th), Math.sin(th), 0, -Math.sin(th), Math.cos(th)];
    const mul = (A, B2) => {
      const o = new Array(9).fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += A[i * 3 + k] * B2[k * 3 + j];
      return o;
    };
    return { m: mul(Rz(w), mul(Rx(b), Rz(a))), pole: vecFromRaDec(ax.ra * 15, ax.dec) };
  }

  jupiterMoons() {
    const jm = AE.JupiterMoons(this.time);
    const j = AE.GeoVector(AE.Body.Jupiter, this.time, true);
    const out = [];
    for (const [key, label] of [['io', 'Io'], ['europa', 'Europa'], ['ganymede', 'Ganymede'], ['callisto', 'Callisto']]) {
      const m = jm[key];
      // Moon state vectors are Jupiter-centric EQJ (AU); combine with Jupiter's geocentric vector.
      const v = [j.x + m.x, j.y + m.y, j.z + m.z];
      const r = Math.hypot(...v);
      // Positive offset along the Earth→Jupiter line means the moon is beyond the planet.
      const farSide = m.x * j.x + m.y * j.y + m.z * j.z > 0;
      out.push({ name: label, eqj: [v[0] / r, v[1] / r, v[2] / r], farSide });
    }
    return out;
  }
}

/* ---------------- rise / set / transit ---------------- */

export function riseSet(target, ms, loc) {
  const obs = observerOf(loc);
  const t0 = AE.MakeTime(new Date(ms - 12 * 3600e3));
  let body;
  if (typeof target === 'string') body = AE.Body[target];
  else { AE.DefineStar(AE.Body.Star1, target.ra / 15, target.dec, 1000); body = AE.Body.Star1; }
  const safe = fn => { try { return fn(); } catch { return null; } };
  const rise = safe(() => AE.SearchRiseSet(body, obs, +1, t0, 1.5));
  const set = safe(() => AE.SearchRiseSet(body, obs, -1, t0, 1.5));
  const transit = safe(() => AE.SearchHourAngle(body, obs, 0, t0, +1));
  return {
    rise: rise && rise.date.getTime(),
    set: set && set.date.getTime(),
    transit: transit && transit.time.date.getTime(),
    transitAlt: transit && transit.hor.altitude,
  };
}

export function nextSunEvent(kind, ms, loc) {
  const obs = observerOf(loc), t = AE.MakeTime(new Date(ms));
  try {
    if (kind === 'sunset') return AE.SearchRiseSet(AE.Body.Sun, obs, -1, t, 2).date.getTime();
    if (kind === 'sunrise') return AE.SearchRiseSet(AE.Body.Sun, obs, +1, t, 2).date.getTime();
    if (kind === 'moonrise') return AE.SearchRiseSet(AE.Body.Moon, obs, +1, t, 2).date.getTime();
    if (kind === 'dark') return AE.SearchAltitude(AE.Body.Sun, obs, -1, t, 2, -18).date.getTime();
  } catch { /* polar day/night: no event within the window */ }
  return null;
}

export function moonPhaseName(ms) {
  const deg = AE.MoonPhase(AE.MakeTime(new Date(ms)));
  const names = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return names[Math.round(deg / 45) % 8];
}

export const constellationAt = (ra, dec) => {
  try { return AE.Constellation(ra / 15, dec); } catch { return null; }
};

/* ---------------- time zones ---------------- */

const fmtCache = new Map();
function fmt(tz, opts) {
  const key = tz + JSON.stringify(opts);
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }));
  return fmtCache.get(key);
}
/** Offset (minutes, local − UTC) of a time zone at a given instant. */
export function tzOffset(ms, tz) {
  if (tz.startsWith('Etc/Solar')) return Number(tz.split(':')[1]) || 0;
  const parts = fmt(tz, { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms));
  const g = k => +parts.find(p => p.type === k).value;
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second'));
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}
/** Wall-clock fields at the site → UTC milliseconds. */
export function zonedToUtc(y, mo, d, h, mi, tz) {
  let guess = Date.UTC(y, mo - 1, d, h, mi);
  for (let i = 0; i < 3; i++) guess = Date.UTC(y, mo - 1, d, h, mi) - tzOffset(guess, tz) * 60000;
  return guess;
}
export function localParts(ms, tz) {
  const off = tzOffset(ms, tz);
  const d = new Date(ms + off * 60000);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay(), off };
}
export function zoneLabel(ms, tz) {
  if (tz.startsWith('Etc/Solar')) {
    const off = tzOffset(ms, tz);
    return `UTC${off < 0 ? '−' : '+'}${Math.abs(off / 60)} (approx.)`;
  }
  try {
    const p = fmt(tz, { timeZoneName: 'short' }).formatToParts(new Date(ms)).find(x => x.type === 'timeZoneName');
    return p ? p.value.replace('-', '−') : tz;
  } catch { return tz; }
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const pad2 = n => String(n).padStart(2, '0');
export function fmtDate(ms, tz, withDay = true) {
  const p = localParts(ms, tz);
  return `${withDay ? DAYS[p.wd] + ' ' : ''}${p.d} ${MONTHS[p.mo - 1]} ${p.y}`;
}
export function fmtTime(ms, tz, secs = false) {
  const p = localParts(ms, tz);
  return `${pad2(p.h)}:${pad2(p.mi)}${secs ? ':' + pad2(p.s) : ''}`;
}
export const MONTH_NAMES = MONTHS;

/* ---------------- formatting ---------------- */

export function fmtRA(deg) {
  let h = ((deg % 360) + 360) % 360 / 15;
  let hh = Math.floor(h), mm = Math.floor((h - hh) * 60), ss = Math.round(((h - hh) * 60 - mm) * 60);
  if (ss === 60) { ss = 0; mm++; } if (mm === 60) { mm = 0; hh = (hh + 1) % 24; }
  return `${hh}h ${pad2(mm)}m ${pad2(ss)}s`;
}
export function fmtDec(deg) {
  const s = deg < 0 ? '−' : '+';
  let a = Math.abs(deg), d = Math.floor(a), m = Math.floor((a - d) * 60), x = Math.round(((a - d) * 60 - m) * 60);
  if (x === 60) { x = 0; m++; } if (m === 60) { m = 0; d++; }
  return `${s}${d}° ${pad2(m)}′ ${pad2(x)}″`;
}
export function fmtAngle(deg) {
  const a = Math.abs(deg);
  if (a >= 10) return `${a.toFixed(0)}°`;
  if (a >= 1) return `${a.toFixed(1)}°`;
  if (a >= 1 / 60) return `${(a * 60).toFixed(a * 60 >= 10 ? 0 : 1)}′`;
  return `${(a * 3600).toFixed(a * 3600 >= 10 ? 0 : 1)}″`;
}
export const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compassPoint = az => COMPASS[Math.round(((az % 360) + 360) % 360 / 22.5) % 16];
