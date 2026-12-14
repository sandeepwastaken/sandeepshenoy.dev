"""Remove the brightness step at the joins of NASA's Blue Marble 2002 cloud halves.

The west and east 21600×21600 halves were processed separately: at 0° the west half's edge is
~0.025 brighter than the east half's (haze floor and gain differ), and the same happens at
±180°. Rendered, that is a long straight line along the meridian. For each join, measure the
per-row difference across the boundary, smooth it along latitude (robust to real cloud edges
crossing the line), and remove it with a linear ramp over RAMP px on each side.

    python3 tools/deseam-clouds.py <src-dir> <out-dir>      (needs numpy + Pillow)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
EDGE = 24        # px averaged on each side of a join
SMOOTH = 401     # rows: median, then box smoothing of the per-row offset
RAMP = 2000      # px over which the correction fades out (~17°)

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
W = np.array(Image.open(src / 'cloud.W.2001210.21600x21600.png').convert('L'))
E = np.array(Image.open(src / 'cloud.E.2001210.21600x21600.png').convert('L'))


def offset(left_edge, right_edge):
    """Per-row brightness step from the strip left of a join to the strip right of it."""
    d = left_edge.astype(np.float32).mean(axis=1) - right_edge.astype(np.float32).mean(axis=1)
    pad = SMOOTH // 2
    dp = np.pad(d, pad, mode='edge')
    med = np.array([np.median(dp[i:i + SMOOTH]) for i in range(len(d))], dtype=np.float32)
    k = np.ones(SMOOTH, np.float32) / SMOOTH
    return np.convolve(np.pad(med, pad, mode='edge'), k, mode='valid')


def apply(img, delta, side):
    """Add delta·ramp to the strip on `side` ('left' or 'right') of img."""
    ramp = np.linspace(1.0, 0.0, RAMP, dtype=np.float32)
    if side == 'right':
        sl = np.s_[:, -RAMP:]
        ramp = ramp[::-1]
    else:
        sl = np.s_[:, :RAMP]
    strip = img[sl].astype(np.float32) + delta[:, None] * ramp[None, :]
    img[sl] = np.clip(np.rint(strip), 0, 255).astype(np.uint8)


d0 = offset(W[:, -EDGE:], E[:, :EDGE])          # 0°: west's right edge vs east's left edge
d180 = offset(E[:, -EDGE:], W[:, :EDGE])        # ±180°: east's right edge vs west's left edge
print(f'0° step mean {d0.mean():+.2f}, ±180° step mean {d180.mean():+.2f} (8-bit levels)')
apply(W, -d0 / 2, 'right'); apply(E, d0 / 2, 'left')
apply(E, -d180 / 2, 'right'); apply(W, d180 / 2, 'left')
Image.fromarray(W).save(out / 'cloud.W.2001210.21600x21600.png', compress_level=1)
Image.fromarray(E).save(out / 'cloud.E.2001210.21600x21600.png', compress_level=1)
