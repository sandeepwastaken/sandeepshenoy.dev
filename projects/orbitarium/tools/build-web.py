"""The threads galaxies hang on, grown the way the real ones were: matter spread almost evenly, with the ripples
left from the Big Bang, pulled together by its own weight for 13.8 billion years. A particle-mesh simulation
(Hockney & Eastwood) in a box 560 million parsecs wide whose sides join up. Starting ripples: BBKS (1986).
  python3 tools/build-web.py grow <work folder>    again and again: it carries on where it stopped, until it says done
  python3 tools/build-web.py pack <work folder>    writes data/web.bin (galaxies) and data/matter.bin (all matter, 128 cells a side)
Galaxies are then put where matter is densest, bright ones in the densest places (Dressler 1980)."""
import os, sys, time
import numpy as np
N, L, H, OM, FROM, STEPS = 192, 560.0, 0.7, 0.3, 0.05, 36
job, folder = sys.argv[1:3]; state = f'{folder}/web.npz'; began = time.time()
E = lambda a: np.sqrt(OM / a**3 + 1 - OM)
def growth(a):
    o = OM / (OM + (1 - OM) * a**3); l = 1 - o; return a * 2.5 * o / (o**(4 / 7) - l + (1 + o / 2) * (1 + l / 70))
k1 = (2 * np.pi * np.fft.fftfreq(N, L / N)).astype('f4'); kr = (2 * np.pi * np.fft.rfftfreq(N, L / N)).astype('f4')
K = [k1[:, None, None], k1[None, :, None], kr[None, None, :]]; K2 = K[0]**2 + K[1]**2 + K[2]**2; K2[0, 0, 0] = 1
def pull(dk, ax): return np.fft.irfftn(1j * K[ax] / K2 * dk, s=(N,) * 3, axes=(0, 1, 2)).astype('f4')
def corners(P):
    x = P * (N / L) - 0.5; i = np.floor(x).astype('i4'); f = x - i
    for q in range(8):
        b = [(q >> a) & 1 for a in range(3)]; j = [(i[a] + b[a]) % N for a in range(3)]
        yield (j[0] * N + j[1]) * N + j[2], (f[0] if b[0] else 1 - f[0]) * (f[1] if b[1] else 1 - f[1]) * (f[2] if b[2] else 1 - f[2])
if job == 'grow':
    if os.path.exists(state): z = np.load(state); P, V, n = z['P'], z['V'], int(z['n'])
    else:
        noise = np.random.default_rng(20261223).standard_normal((N,) * 3).astype('f4'); k = np.sqrt(K2)
        def power(k):
            q = k / (OM * H * H); t = np.log(1 + 2.34 * q) / (2.34 * q) * (1 + 3.89 * q + (16.1 * q)**2 + (5.46 * q)**3 + (6.71 * q)**4)**-0.25; return k**0.96 * t * t
        # Loud enough that spheres 8 / h Mpc wide differ by 0.82 today.
        ks = np.arange(1, 6000) * 0.001; x = ks * 8 / H; w = 3 * (np.sin(x) - x * np.cos(x)) / x**3; s = (power(ks) * w * w * ks * ks).sum() * 0.001 / (2 * np.pi**2)
        dk = np.fft.rfftn(noise) * (0.82 / np.sqrt(s) * np.sqrt(N**3 / L**3)) * np.sqrt(power(k)); dk[0, 0, 0] = 0; D = growth(FROM) / growth(1.0)
        g = (np.arange(N, dtype='f4') + 0.5) * L / N; P = np.stack([a.ravel() for a in np.meshgrid(g, g, g, indexing='ij')]); F = np.stack([pull(dk, a).ravel() for a in range(3)]) * D
        P = (P + F) % L; V = F * FROM**2 * E(FROM); n = 0
    while n < STEPS and time.time() - began < 45:
        a0, a1 = FROM * (1 / FROM)**(n / STEPS), FROM * (1 / FROM)**((n + 1) / STEPS); am = np.sqrt(a0 * a1)
        drift = lambda p, q: (P + V * np.float32((q - p) / ((p * q)**1.5 * E(np.sqrt(p * q))))) % np.float32(L)
        P = drift(a0, am); rho = np.zeros(N**3); C = list(corners(P))
        for j, w in C: rho += np.bincount(j, w, N**3)
        dk = np.fft.rfftn((rho - 1).reshape((N,) * 3)); kick = np.float32(1.5 * OM * (a1 - a0) / (am * am * E(am)))
        for ax in range(3):
            F = pull(dk, ax).ravel(); V[ax] += kick * sum(F[j] * w for j, w in C)
        P = drift(am, a1); n += 1
    np.savez(state, P=P, V=V, n=n); print('done' if n == STEPS else f'step {n} of {STEPS}', round(time.time() - began), 's')
if job == 'pack':
    P = np.load(state)['P']; M = 256; WANT = 240000; rnd = np.random.default_rng(7); c = (P * (M / L)).astype('i4') % M; at = (c[0] * M + c[1]) * M + c[2]
    near = np.bincount(at, minlength=M**3).reshape((M,) * 3).astype('f4')
    for a in range(3): near = 0.5 * near + 0.25 * (np.roll(near, 1, a) + np.roll(near, -1, a))      # a lone particle is not a crowd
    d = near.ravel()[at] * M**3 / N**3; print('crowding', np.quantile(d, [.1, .5, .9, .99, .999]).round(2))
    ok = np.flatnonzero(d > 1.8); score = np.log(rnd.random(len(ok))) / np.minimum(d[ok], 60)**0.3; pick = ok[np.argsort(-score)[:WANT]]
    # The first few in the list speak for all when seen from far off, so the brightest come first.
    pick = pick[np.argsort(-np.log(rnd.random(WANT)) / np.minimum(d[pick], 200)**0.5)]
    out = np.zeros(WANT, dtype=[('p', '<u2', 3), ('d', 'u1')]); out['p'] = (P[:, pick].T / L * 65536).clip(0, 65535).astype('u2'); out['d'] = (np.log2(d[pick]) * 32).clip(0, 255)
    # All the matter, seen or not, for the threads themselves: how crowded each cell is, on a log scale.
    G = 128; x = P * (G / L) - 0.5; i = np.floor(x).astype('i4'); f = x - i; m = np.zeros(G**3)
    for q in range(8):
        b = [(q >> a) & 1 for a in range(3)]; j = [(i[a] + b[a]) % G for a in range(3)]; w = np.prod([f[a] if b[a] else 1 - f[a] for a in range(3)], 0)
        m += np.bincount((j[2] * G + j[1]) * G + j[0], w, G**3)      # x runs fastest, as textures want
    m *= G**3 / N**3; print('matter', np.quantile(m, [.05, .5, .9, .99, .999]).round(2)); (np.log2(1 + m * 4) * 26).clip(0, 255).astype('u1').tofile(os.path.join(os.path.dirname(__file__), '../data/matter.bin'))
    out.tofile(os.path.join(os.path.dirname(__file__), '../data/web.bin')); print(len(ok), 'candidates', out.nbytes / 1e6, 'MB')
