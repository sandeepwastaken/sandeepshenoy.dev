"""Where space probes really went, day by day, thinned to as few points as a smooth curve needs.
  python3 tools/build-craft.py <folder of JPL Horizons vector tables (CSV, km and km/s, J2000 equator), one name.txt each>     writes data/craft.json
Each probe: t (days since 2000-01-01 12:00), p (thousands of km), v (m/s), flat lists."""
import sys, os, json, numpy as np
out = {}
for f in sorted(os.listdir(sys.argv[1])):
    r = np.array([[float(x) for x in (l.split(',')[0:1] + l.split(',')[2:8])] for l in open(os.path.join(sys.argv[1], f)) if l.strip()])
    t, p, v = r[:, 0] - 2451545, r[:, 1:4], r[:, 4:7]; keep = [0]; i = 0; n = len(t)
    def fits(i, j):
        h = (t[j] - t[i]) * 86400; s = ((t[i + 1:j] - t[i]) * 86400 / h)[:, None]
        q = (2 * s**3 - 3 * s**2 + 1) * p[i] + (s**3 - 2 * s**2 + s) * h * v[i] + (3 * s**2 - 2 * s**3) * p[j] + (s**3 - s**2) * h * v[j]
        return not len(q) or (np.linalg.norm(q - p[i + 1:j], axis=1) < np.maximum(3000 if f.startswith('jwst') else 20000, 2e-5 * np.linalg.norm(p[i + 1:j], axis=1))).all()
    while i < n - 1:
        step = 1
        while i + step * 2 < n and fits(i, i + step * 2): step *= 2
        add = step // 2
        while add: 
            if i + step + add < n and fits(i, i + step + add): step += add
            add //= 2
        i += step; keep.append(i)
    out[f[:-4]] = {'t': [round(x, 2) for x in t[keep]], 'p': [round(x / 1000, 1 if f.startswith('jwst') else 0) if f.startswith('jwst') else int(round(x / 1000)) for x in p[keep].ravel()], 'v': [int(round(x * 1000)) for x in v[keep].ravel()]}; print(f, n, len(keep))
json.dump(out, open(os.path.join(os.path.dirname(__file__), '../data/craft.json'), 'w'), separators=(',', ':'))
