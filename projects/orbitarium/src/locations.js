// Observing locations. Leander / Austin first; the rest are observatories and event sites.
export const PRESETS = [
  { id: 'leander', name: 'Leander, Texas', lat: 30.5788, lon: -97.8531, elev: 290, tz: 'America/Chicago', lp: 'suburban' },
  { id: 'austin', name: 'Austin, Texas', lat: 30.2672, lon: -97.7431, elev: 149, tz: 'America/Chicago', lp: 'city' },
  { id: 'pedernales', name: 'Pedernales Falls State Park, Texas', lat: 30.3080, lon: -98.2577, elev: 260, tz: 'America/Chicago', lp: 'rural' },
  { id: 'mcdonald', name: 'McDonald Observatory, Texas', lat: 30.6797, lon: -104.0247, elev: 2070, tz: 'America/Chicago', lp: 'dark' },
  { id: 'maunakea', name: 'Maunakea, Hawaiʻi', lat: 19.8207, lon: -155.4681, elev: 4205, tz: 'Pacific/Honolulu', lp: 'dark' },
  { id: 'paranal', name: 'Cerro Paranal, Chile', lat: -24.6272, lon: -70.4039, elev: 2635, tz: 'America/Santiago', lp: 'dark' },
  { id: 'lapalma', name: 'La Palma, Canary Islands', lat: 28.7606, lon: -17.8816, elev: 2396, tz: 'Atlantic/Canary', lp: 'dark' },
  { id: 'luxor', name: 'Luxor, Egypt', lat: 25.6872, lon: 32.6396, elev: 89, tz: 'Africa/Cairo', lp: 'suburban' },
  { id: 'reykjavik', name: 'Reykjavík, Iceland', lat: 64.1466, lon: -21.9426, elev: 20, tz: 'Atlantic/Reykjavik', lp: 'suburban' },
  { id: 'sydney', name: 'Sydney, Australia', lat: -33.8688, lon: 151.2093, elev: 30, tz: 'Australia/Sydney', lp: 'city' },
];

const R = 6371;
export function distKm(a, b) {
  const p = Math.PI / 180, dLat = (b.lat - a.lat) * p, dLon = (b.lon - a.lon) * p;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Best-effort time zone for arbitrary coordinates without a lookup service. */
export function guessZone(lat, lon, browserZone) {
  const near = PRESETS.map(p => [distKm(p, { lat, lon }), p]).sort((a, b) => a[0] - b[0])[0];
  if (near[0] < 400) return { tz: near[1].tz, how: `same zone as ${near[1].name.split(',')[0]}` };
  if (browserZone) return { tz: browserZone, how: 'your browser’s time zone' };
  const off = Math.round(lon / 15) * 60;
  return { tz: `Etc/Solar:${off}`, how: 'mean solar offset from longitude' };
}

export function fmtLatLon(lat, lon) {
  const a = (v, p, n) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? p : n}`;
  return `${a(lat, 'N', 'S')} ${a(lon, 'E', 'W')}`;
}
