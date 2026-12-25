"""Every asteroid brighter than magnitude 13.2 (as it would look 1 AU away), from JPL's Small-Body Database Query API.
  python3 tools/build-rocks.py <answer.json with fields full_name, a, e, i, om, w, ma, epoch, H>     writes data/rocks.bin
16 bytes each: float32 a (AU); uint16 e, tilt/180, node/360, argument/360, place on 2026-06-09/360, (H+2)/15.9375."""
import sys, os, json, struct
out = bytearray(); n = 0
for name, a, e, i, om, w, ma, epoch, H in json.load(open(sys.argv[1]))['data']:
    if None in (a, e, i, om, w, ma, epoch, H): continue
    a, e, i, om, w, ma, epoch, H = map(float, (a, e, i, om, w, ma, epoch, H))
    if a <= 0 or e >= 1: continue
    M = (ma + (2461200.5 - epoch) * 0.9856076686 / a ** 1.5) % 360; q = lambda v, top: max(0, min(65535, round(v / top * 65535)))
    out += struct.pack('<fHHHHHH', a, q(e, 1), q(i, 180), q(om % 360, 360), q(w % 360, 360), q(M, 360), q(H + 2, 15.9375)); n += 1
path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '../data/rocks.bin'); open(path, 'wb').write(out); print(n, len(out))
