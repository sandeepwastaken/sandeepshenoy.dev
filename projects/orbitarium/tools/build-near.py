"""43,000 real galaxies around ours with their distances, from the 2MASS Redshift Survey as grouped by Tempel et al. 2016
(J/A+A/588/A14, table1, through VizieR). Their method also takes out the false streaks that clusters' inner motions draw.
  python3 tools/build-near.py <table1.tsv: PGC, Ngal, Distc, RAJ2000, DEJ2000, Ext>     writes data/near.bin
12 bytes each: three int16 (1/60 Mpc, J2000 axes), PGC number uint32, infrared magnitude uint8 (times 20), size of its group uint8."""
import sys, os, numpy as np
rows = [l.split('\t') for l in open(sys.argv[1]) if l[0] != '#' and l.count('\t') == 5 and l.split('\t')[2].strip()[:1].isdigit()]
pgc, n, d, ra, de, k = np.array([[float(x) if x.strip() else 0 for x in r] for r in rows]).T
ok = (d > 1.5) & (d < 540) & (k > 0); pgc, n, d, ra, de, k = (a[ok] for a in (pgc, n, d, ra, de, k)); a, b = np.radians(ra), np.radians(de)
o = np.argsort(k - 5 * np.log10(d)); p = np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], 1) * d[:, None] * 60      # brightest first
out = np.zeros(len(d), dtype=[('p', '<i2', 3), ('id', '<u4'), ('k', 'u1'), ('n', 'u1')]); out['p'] = p.round(); out['id'] = pgc; out['k'] = (k * 20).clip(0, 255); out['n'] = n.clip(0, 255)
out[o].tofile(os.path.join(os.path.dirname(__file__), '../data/near.bin')); print(len(d), out.nbytes / 1e6, 'MB', 'median Mpc', np.median(d))
