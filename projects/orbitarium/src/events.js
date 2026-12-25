// Sky events: a curated catalog with sources, plus events calculated with Astronomy Engine.
// Local visibility is always calculated for the selected observing location.
import { AE, observerOf, vecFromRaDec, fmtDate, fmtTime, zoneLabel } from './astro.js?v=ca9a40051e';

export const KINDS = {
  solar: { label: 'Solar eclipse', c: '#f1c58a' },
  lunar: { label: 'Lunar eclipse', c: '#e48e74' },
  meteor: { label: 'Meteor shower', c: '#9fc7e8' },
  planet: { label: 'Planet', c: '#c9b2e8' },
  season: { label: 'Season', c: '#9fd3a6' },
};

// NASA GSFC Five Millennium Canon tables (greatest eclipse, Terrestrial Time; TT − UT ≈ 69 s).
const NASA_SE = 'https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html';
const NASA_LE = 'https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html';
const ECLIPSES = `
S 2023-04-20T04:17:55 Hybrid
S 2023-10-14T18:00:40 Annular
S 2024-04-08T18:18:29 Total
S 2024-10-02T18:46:13 Annular
S 2025-03-29T10:48:36 Partial
S 2025-09-21T19:43:04 Partial
S 2026-02-17T12:13:05 Annular
S 2026-08-12T17:47:05 Total
S 2027-02-06T16:00:47 Annular
S 2027-08-02T10:07:49 Total
S 2028-01-26T15:08:58 Annular
S 2028-07-22T02:56:39 Total
S 2029-01-14T17:13:47 Partial
S 2029-06-12T04:06:13 Partial
S 2029-07-11T15:37:18 Partial
S 2029-12-05T15:03:57 Partial
S 2030-06-01T06:29:13 Annular
S 2030-11-25T06:51:37 Total
L 2023-05-05T17:24:05 Penumbral
L 2023-10-28T20:15:18 Partial
L 2024-03-25T07:13:59 Penumbral
L 2024-09-18T02:45:25 Partial
L 2025-03-14T06:59:56 Total
L 2025-09-07T18:12:58 Total
L 2026-03-03T11:34:52 Total
L 2026-08-28T04:14:04 Partial
L 2027-02-20T23:14:06 Penumbral
L 2027-07-18T16:04:09 Penumbral
L 2027-08-17T07:14:59 Penumbral
L 2028-01-12T04:14:13 Partial
L 2028-07-06T18:20:57 Partial
L 2028-12-31T16:53:15 Total
L 2029-06-26T03:23:22 Total
L 2029-12-20T22:43:12 Total
L 2030-06-15T18:34:34 Partial
L 2030-12-09T22:28:51 Penumbral`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function nasaLink(kind, iso, type) {
  const [y, m, d] = iso.slice(0, 10).split('-');
  const tag = `${y}${MONTHS[+m - 1]}${d}`;
  const L = kind === 'S' ? type[0] : (type === 'Penumbral' ? 'N' : type[0]);
  if (kind === 'S') return type === 'Partial'
    ? `https://eclipse.gsfc.nasa.gov/SEplot/SEplot2001/SE${tag}P.GIF`
    : `https://eclipse.gsfc.nasa.gov/SEgoogle/SEgoogle2001/SE${tag}${L}google.html`;
  return `https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE${tag}${L}.pdf`;
}

// IMO Meteor Shower Calendars 2026 and 2027 (Rendtel, International Meteor Organization).
// Where IMO gives only a date, `dayOnly` is set and the peak is placed at 12h UT.
const IMO26 = 'https://www.imo.net/files/meteor-shower/cal2026.pdf';
const IMO27 = 'https://www.imo.net/files/meteor-shower/cal2027.pdf';
const SHOWERS = [
  ['Quadrantids', '2026-01-03T12:00Z', 230, 49, 80, IMO26, true, 'Bootes / Draco border'],
  ['April Lyrids', '2026-04-22T19:40Z', 271, 34, 18, IMO26, false, 'Lyra'],
  ['η-Aquariids', '2026-05-06T12:00Z', 338, -1, 50, IMO26, true, 'Aquarius'],
  ['Perseids', '2026-08-13T03:00Z', 48, 58, 100, IMO26, false, 'Perseus'],
  ['Orionids', '2026-10-21T12:00Z', 95, 16, 20, IMO26, true, 'Orion'],
  ['Leonids', '2026-11-17T23:45Z', 152, 22, 15, IMO26, false, 'Leo'],
  ['Geminids', '2026-12-14T14:00Z', 112, 33, 150, IMO26, false, 'Gemini'],
  ['Ursids', '2026-12-22T22:00Z', 217, 76, 10, IMO26, false, 'Ursa Minor'],
  ['Quadrantids', '2027-01-04T03:25Z', 230, 49, 80, IMO27, false, 'Bootes / Draco border'],
  ['April Lyrids', '2027-04-23T01:40Z', 271, 34, 18, IMO27, false, 'Lyra'],
  ['η-Aquariids', '2027-05-06T09:00Z', 338, -1, 50, IMO27, false, 'Aquarius'],
  ['Perseids', '2027-08-13T09:00Z', 48, 58, 110, IMO27, false, 'Perseus'],
  ['Orionids', '2027-10-22T12:00Z', 95, 16, 20, IMO27, true, 'Orion'],
  ['Leonids', '2027-11-18T06:00Z', 152, 22, 15, IMO27, false, 'Leo'],
  ['Geminids', '2027-12-14T20:00Z', 112, 33, 150, IMO27, false, 'Gemini'],
  ['Ursids', '2027-12-23T04:00Z', 217, 76, 10, IMO27, false, 'Ursa Minor'],
];

const RANGE = [Date.UTC(2023, 0, 1), Date.UTC(2031, 0, 1)];

export function buildEvents() {
  const out = [];
  for (const line of ECLIPSES.trim().split('\n')) {
    const [k, iso, type] = line.trim().split(/\s+/);
    const tt = Date.parse(iso + 'Z');
    const solar = k === 'S';
    out.push({
      id: `${k}${iso.slice(0, 10)}`, kind: solar ? 'solar' : 'lunar',
      title: `${type} ${solar ? 'solar' : 'lunar'} eclipse`, type, t: tt - 69000,
      target: { body: solar ? 'Sun' : 'Moon' },
      src: [{ label: 'NASA GSFC eclipse catalog', url: solar ? NASA_SE : NASA_LE }, { label: solar ? 'NASA eclipse map' : 'NASA eclipse diagram', url: nasaLink(k, iso, type) }],
    });
  }
  for (const [name, iso, ra, dec, zhr, src, dayOnly, con] of SHOWERS) {
    out.push({
      id: `M${name}${iso.slice(0, 4)}`, kind: 'meteor', title: `${name} peak`, t: Date.parse(iso), dayOnly,
      radiant: { ra, dec, con }, zhr, target: { ra, dec, label: `${name} radiant` },
      src: [{ label: `IMO Meteor Shower Calendar ${iso.slice(0, 4)}`, url: src }],
    });
  }
  // Calculated: oppositions, Venus greatest elongations, equinoxes and solstices.
  const calc = { label: 'Calculated with Astronomy Engine', url: 'https://github.com/cosinekitty/astronomy' };
  for (const body of ['Mars', 'Jupiter', 'Saturn']) {
    let t = AE.MakeTime(new Date(RANGE[0]));
    for (let i = 0; i < 12; i++) {
      let r;
      try { r = AE.SearchRelativeLongitude(AE.Body[body], 180, t); } catch { break; }
      const ms = r.date.getTime();
      if (ms > RANGE[1]) break;
      out.push({ id: `O${body}${ms}`, kind: 'planet', title: `${body} at opposition`, t: ms, target: { body }, src: [calc], body });
      t = AE.MakeTime(new Date(ms + 30 * 86400e3));
    }
  }
  {
    let t = AE.MakeTime(new Date(RANGE[0]));
    for (let i = 0; i < 16; i++) {
      let e;
      try { e = AE.SearchMaxElongation(AE.Body.Venus, t); } catch { break; }
      const ms = e.time.date.getTime();
      if (ms > RANGE[1]) break;
      out.push({ id: `V${ms}`, kind: 'planet', title: `Venus at greatest ${e.visibility} elongation`, t: ms, target: { body: 'Venus' },
        src: [calc], body: 'Venus', elong: e.elongation, visibility: e.visibility });
      t = AE.MakeTime(new Date(ms + 20 * 86400e3));
    }
  }
  for (let y = 2023; y <= 2030; y++) {
    const s = AE.Seasons(y);
    for (const [key, title] of [['mar_equinox', 'March equinox'], ['jun_solstice', 'June solstice'], ['sep_equinox', 'September equinox'], ['dec_solstice', 'December solstice']]) {
      out.push({ id: `Q${y}${key}`, kind: 'season', title, t: s[key].date.getTime(), target: { body: 'Sun' }, src: [calc] });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/* ---------------- local visibility ---------------- */

const T = ms => AE.MakeTime(new Date(ms));
function altOf(body, ms, obs) {
  const t = T(ms), eq = AE.Equator(AE.Body[body], t, obs, true, true);
  return AE.Horizon(t, obs, eq.ra, eq.dec, null).altitude;
}

/**
 * Returns { level: 'yes'|'part'|'no', head, body, goTo (ms), focus } for an event at a location.
 * `loc` has { name, lat, lon, tz }.
 */
export function visibility(ev, loc) {
  const obs = observerOf(loc);
  const at = ms => `${fmtTime(ms, loc.tz)} ${zoneLabel(ms, loc.tz)}`;
  const day = ms => fmtDate(ms, loc.tz);
  try {
    if (ev.kind === 'solar') return solarVis(ev, loc, obs, at, day);
    if (ev.kind === 'lunar') return lunarVis(ev, loc, obs, at);
    if (ev.kind === 'meteor') return meteorVis(ev, loc, obs, at, day);
    if (ev.kind === 'planet') return planetVis(ev, loc, obs, at);
    if (ev.kind === 'season') return seasonVis(ev, loc, obs, at);
  } catch (err) {
    return { level: 'no', head: 'Visibility could not be calculated', body: String(err.message || err), goTo: ev.t };
  }
}

function solarVis(ev, loc, obs, at, day) {
  const local = AE.SearchLocalSolarEclipse(T(ev.t - 2 * 86400e3), obs);
  const peak = local.peak.time.date.getTime();
  const desc = `The Moon passes in front of the Sun. ${ev.type === 'Total' ? 'Inside the narrow path of totality the sky darkens to deep twilight and the corona appears.' : ev.type === 'Annular' ? 'Along the central path the Moon is too far from Earth to cover the Sun, leaving a bright ring.' : ev.type === 'Hybrid' ? 'Along its path it is annular at the ends and total in the middle.' : 'No location sees it as total; the Moon only covers part of the Sun.'} Never look at the Sun without certified eclipse protection.`;
  if (Math.abs(peak - ev.t) > 0.5 * 86400e3) {
    return { level: 'no', head: `Not visible from ${loc.name}`, body: `The Moon’s shadow does not reach this location. The view below shows the Sun and Moon at greatest eclipse (${at(ev.t)}).`, goTo: ev.t, desc };
  }
  const begin = local.partial_begin, end = local.partial_end;
  const sunUpAny = [begin.altitude, local.peak.altitude, end.altitude].some(a => a > 0);
  if (!sunUpAny) return { level: 'no', head: `Below the horizon at ${loc.name}`, body: `The eclipse happens here between ${at(begin.time.date.getTime())} and ${at(end.time.date.getTime())}, but the Sun is below the horizon throughout.`, goTo: peak, desc };
  const pct = Math.round(local.obscuration * 100);
  const kind = local.kind;
  let head = kind === 'total' ? `Total eclipse at ${loc.name}` : kind === 'annular' ? `Annular eclipse at ${loc.name}` : `Partial eclipse at ${loc.name}, ${pct}% of the Sun covered`;
  let body = `Begins ${at(begin.time.date.getTime())} · maximum ${at(peak)} (Sun ${Math.round(local.peak.altitude)}° up) · ends ${at(end.time.date.getTime())}.`;
  if (local.total_begin) body += ` ${kind === 'total' ? 'Totality' : 'Annularity'} from ${at(local.total_begin.time.date.getTime())} to ${at(local.total_end.time.date.getTime())}, ${Math.round((local.total_end.time.date - local.total_begin.time.date) / 1000)} s.`;
  if (local.peak.altitude < 0) body += ' The Sun sets or rises during the eclipse, so only part of it is visible.';
  return { level: kind === 'partial' ? 'part' : 'yes', head, body, goTo: local.peak.altitude > 0 ? peak : (begin.altitude > 0 ? begin.time.date.getTime() : end.time.date.getTime()), desc };
}

function lunarVis(ev, loc, obs, at) {
  const e = AE.SearchLunarEclipse(T(ev.t - 2 * 86400e3));
  const peak = e.peak.date.getTime();
  const m = 60000;
  const phases = [
    ['Penumbral phase begins', peak - e.sd_penum * m], ['Partial phase begins', e.sd_partial ? peak - e.sd_partial * m : null],
    ['Totality begins', e.sd_total ? peak - e.sd_total * m : null], ['Greatest eclipse', peak],
    ['Totality ends', e.sd_total ? peak + e.sd_total * m : null], ['Partial phase ends', e.sd_partial ? peak + e.sd_partial * m : null],
    ['Penumbral phase ends', peak + e.sd_penum * m],
  ].filter(p => p[1]);
  const up = phases.map(([n, t]) => [n, t, altOf('Moon', t, obs)]);
  const key = e.sd_total ? up.filter(p => /Total|Greatest/.test(p[0])) : e.sd_partial ? up.filter(p => /Partial|Greatest/.test(p[0])) : up;
  const anyUp = up.some(p => p[2] > 0), keyUp = key.filter(p => p[2] > 0).length;
  const desc = `Earth’s shadow falls on the Moon. ${e.kind === 'total' ? 'During totality the Moon turns copper-red, lit only by sunlight bent through Earth’s atmosphere.' : e.kind === 'partial' ? 'Part of the Moon enters the dark umbra; the rest dims slightly.' : 'Only the faint outer penumbra touches the Moon, a subtle shading that is easy to miss.'} Safe to watch with the naked eye.`;
  const peakAlt = up.find(p => p[0] === 'Greatest eclipse')[2];
  const list = up.filter(p => /begins|ends|Greatest/.test(p[0])).map(p => `${p[0]} ${at(p[1])}${p[2] < 0 ? ' (Moon below horizon)' : ''}`).join(' · ');
  if (!anyUp) return { level: 'no', head: `Not visible from ${loc.name}`, body: `The Moon is below the horizon here for the whole eclipse. Greatest eclipse is at ${at(peak)}.`, goTo: peak, desc };
  const all = keyUp === key.length;
  return {
    level: all ? 'yes' : 'part',
    head: all ? `Visible from ${loc.name}` : `Partly visible from ${loc.name}`,
    body: `${all ? '' : 'The Moon rises or sets during the eclipse. '}${list}. Moon ${Math.round(peakAlt)}° above the horizon at greatest eclipse.`,
    goTo: peakAlt > 0 ? peak : (key.find(p => p[2] > 0) || up.find(p => p[2] > 0))[1], desc,
  };
}

function meteorVis(ev, loc, obs, at, day) {
  AE.DefineStar(AE.Body.Star2, ev.radiant.ra / 15, ev.radiant.dec, 1000);
  let best = null;
  for (let t = ev.t - 20 * 3600e3; t <= ev.t + 20 * 3600e3; t += 15 * 60e3) {
    const sun = altOf('Sun', t, obs);
    if (sun > -12) continue;
    const tt = T(t), eq = AE.Equator(AE.Body.Star2, tt, obs, true, true);
    const ra = AE.Horizon(tt, obs, eq.ra, eq.dec, null).altitude;
    const score = ra - Math.abs(t - ev.t) / 3600e3 * 1.2; // prefer nights nearest the peak
    if (!best || score > best.score) best = { t, ra, score };
  }
  const desc = `Earth crosses a stream of dust shed by a comet or asteroid. Meteors appear anywhere in the sky but trace back to a radiant in ${ev.radiant.con}. The rate quoted by IMO (ZHR ${ev.zhr}) assumes the radiant overhead under a perfectly dark sky; real counts are lower.`;
  if (!best || best.ra < 0) return { level: 'no', head: `Radiant stays low or below the horizon`, body: `From ${loc.name} the radiant does not rise during darkness near the peak, so few meteors will be seen.`, goTo: ev.t, desc };
  const illum = AE.Illumination(AE.Body.Moon, T(best.t)).phase_fraction;
  const moonAlt = altOf('Moon', best.t, obs);
  const rate = Math.round(ev.zhr * Math.sin(best.ra * Math.PI / 180) * (moonAlt > 0 ? 0.35 + 0.65 * (1 - illum) : 1));
  return {
    level: best.ra > 25 ? 'yes' : 'part',
    head: `Best around ${at(best.t)} on ${day(best.t)}`,
    body: `Radiant ${Math.round(best.ra)}° above the horizon with the Sun well down. Moon ${Math.round(illum * 100)}% lit and ${moonAlt > 0 ? `${Math.round(moonAlt)}° up` : 'below the horizon'}. Rough estimate under a dark sky: up to ~${Math.max(1, rate)} meteors per hour.${ev.dayOnly ? ' IMO lists only the date of maximum for this shower.' : ''}`,
    goTo: best.t, desc, focus: { v: vecFromRaDec(ev.radiant.ra, ev.radiant.dec), label: `${ev.title.replace(' peak', '')} radiant` },
  };
}

function planetVis(ev, loc, obs, at) {
  const body = ev.body;
  if (ev.elong) {
    const evening = ev.visibility === 'evening';
    let t;
    try {
      t = evening ? AE.SearchRiseSet(AE.Body.Sun, obs, -1, T(ev.t - 12 * 3600e3), 2).date.getTime() + 45 * 60e3
        : AE.SearchRiseSet(AE.Body.Sun, obs, +1, T(ev.t - 12 * 3600e3), 2).date.getTime() - 45 * 60e3;
    } catch { t = ev.t; }
    const a = altOf(body, t, obs);
    return {
      level: a > 5 ? 'yes' : a > 0 ? 'part' : 'no',
      head: a > 0 ? `Venus ${Math.round(a)}° up, ${evening ? '45 min after sunset' : '45 min before sunrise'}` : 'Venus stays below the horizon at dusk/dawn here',
      body: `Venus is ${ev.elong.toFixed(1)}° from the Sun, as far as it gets on this apparition, shining as the ${evening ? 'evening' : 'morning'} star. Time shown: ${at(t)}.`,
      goTo: t, desc: 'Greatest elongation is the widest angle between Venus and the Sun as seen from Earth. Through a telescope Venus shows a half-lit phase around this time.',
    };
  }
  let tr;
  try { tr = AE.SearchHourAngle(AE.Body[body], obs, 0, T(ev.t - 12 * 3600e3), +1); } catch { tr = null; }
  const t = tr ? tr.time.date.getTime() : ev.t, a = tr ? tr.hor.altitude : altOf(body, ev.t, obs);
  return {
    level: a > 15 ? 'yes' : a > 0 ? 'part' : 'no',
    head: a > 0 ? `${body} highest at ${at(t)}, ${Math.round(a)}° up` : `${body} stays low or below the horizon here`,
    body: `At opposition ${body} is opposite the Sun: it rises at sunset, is up all night, and is near its closest and brightest for the year.`,
    goTo: t, desc: `Opposition is the best time of year to observe ${body}. ${body === 'Saturn' ? 'Its rings and largest moon, Titan, are easy in a small telescope.' : body === 'Jupiter' ? 'Its four Galilean moons and cloud belts are visible in binoculars and small telescopes.' : 'Surface markings and the polar caps are easiest to see now.'}`,
  };
}

function seasonVis(ev, loc, obs, at) {
  const t = ev.t;
  let rise = null, set = null;
  try {
    rise = AE.SearchRiseSet(AE.Body.Sun, obs, +1, T(t - 14 * 3600e3), 1).date.getTime();
    set = AE.SearchRiseSet(AE.Body.Sun, obs, -1, T(rise), 1).date.getTime();
  } catch { /* polar */ }
  const len = rise && set ? (set - rise) / 3600e3 : null;
  const what = /equinox/.test(ev.title) ? 'The Sun crosses the celestial equator; day and night are close to equal everywhere.'
    : ev.title.startsWith('June') ? 'The Sun reaches its northernmost point in the sky: longest day in the Northern Hemisphere.'
    : 'The Sun reaches its southernmost point in the sky: shortest day in the Northern Hemisphere.';
  return {
    level: 'yes', head: len ? `Daylight at ${loc.name}: ${Math.floor(len)} h ${Math.round((len % 1) * 60)} min` : 'Polar day or night at this latitude',
    body: `${what} Moment of the ${ev.title.toLowerCase()}: ${at(t)}.`,
    goTo: rise && set ? set : t, desc: 'The view jumps to sunset on that day so you can see where on the horizon the Sun goes down.',
  };
}
