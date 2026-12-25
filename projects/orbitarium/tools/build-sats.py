"""Every working satellite, from CelesTrak's list of active ones.
  python3 tools/build-sats.py <active.csv>     writes data/sats.bin
First 8 bytes: the day all angles are given for (float64, julian date). Then 16 bytes each: float32 a (Earth radii); uint16 e, tilt/180, node/360,
argument/360, along/360; uint8 launch year - 1950, uint8 kind (0 other, 1 Starlink, 2 other fleets, 3 navigation, 4 geostationary)."""
import sys, os, csv, struct, math, datetime
rows = list(csv.DictReader(open(sys.argv[1]))); jd = lambda s: (datetime.datetime.fromisoformat(s) - datetime.datetime(2000, 1, 1, 12)).total_seconds() / 86400 + 2451545
at = round(max(sorted(jd(r['EPOCH']) for r in rows)[len(rows) // 2], 0)); out = bytearray(struct.pack('<d', at)); seen = set(); n = 0
for r in rows:
    name = r['OBJECT_NAME']; w = float(r['MEAN_MOTION']); e = float(r['ECCENTRICITY']); i = float(r['INCLINATION'])
    if name.startswith(('ISS (', 'CSS (')) and not name.endswith(('(ZARYA)', '(TIANHE)')): continue
    if name.startswith(('ISS (ZARYA', 'CSS (TIANHE', 'HST')): print(name, at, r['MEAN_MOTION'], e, i, r['RA_OF_ASC_NODE'], r['ARG_OF_PERICENTER'], r['MEAN_ANOMALY'], jd(r['EPOCH'])); continue      # these have shapes of their own
    a = (398600.4418 / (w * 2 * math.pi / 86400) ** 2) ** (1 / 3) / 6378.137; k = 1.5 * 1.08262668e-3 * w * 360 / (a * (1 - e * e)) ** 2; c = math.cos(math.radians(i)); d = at - jd(r['EPOCH'])
    if abs(d) > 40 or a > 30: continue
    node = float(r['RA_OF_ASC_NODE']) - k * c * d; arg = float(r['ARG_OF_PERICENTER']) + k * (2 - 2.5 * (1 - c * c)) * d; M = float(r['MEAN_ANOMALY']) + (w * 360 + k * math.sqrt(1 - e * e) * (1 - 1.5 * (1 - c * c))) * d
    kind = 1 if name.startswith('STARLINK') else 4 if abs(w - 1.0027) < 0.02 else 2 if name.startswith(('ONEWEB', 'KUIPER', 'HULIANWANG', 'QIANFAN', 'IRIDIUM')) else 3 if 1.8 < w < 2.3 else 0
    q = lambda v, top: round(v % top / top * 65535); out += struct.pack('<fHHHHHBB', a, round(e * 65535), round(i / 180 * 65535), q(node, 360), q(arg, 360), q(M, 360), max(0, int(r['OBJECT_ID'][:4]) - 1950), kind); n += 1
open(os.path.join(os.path.dirname(__file__), '../data/sats.bin'), 'wb').write(out); print(n, len(out), at)
