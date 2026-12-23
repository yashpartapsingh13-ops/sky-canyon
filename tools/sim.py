"""Offline 2D combustion simulation that bakes flipbook textures for the game.

Fields on a periodic grid (sponge layers stop wrap-around): velocity (u, v),
temperature T, fuel F and soot S.  Each step: sources -> combustion -> cooling ->
buoyancy + vorticity confinement + curl noise -> semi-Lagrangian advection ->
spectral (exact) pressure projection.  Frames are rendered as data channels and
coloured in the game's shader:
  flame/boom: R = temperature (emission), G = soot opacity, B = soot lit from below
  smoke:      R = density, G = light from above, B = light from below
"""
import sys, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from PIL import Image

def sponge(H, W, m):
    y = np.minimum(np.arange(H), np.arange(H)[::-1]) / m
    x = np.minimum(np.arange(W), np.arange(W)[::-1]) / m
    return np.clip(np.minimum.outer(y, x), 0, 1) ** 0.5

class Sim:
    def __init__(s, H, W, seed, vort=0.35, noise=0.06, buoy=0.55, sootw=0.06, cool=0.035, burn=0.22, heat=2.4, sootY=0.55, sdecay=0.004, rad=0.003):
        s.H, s.W = H, W
        s.rng = np.random.default_rng(seed)
        s.u = np.zeros((H, W)); s.v = np.zeros((H, W))
        s.T = np.zeros((H, W)); s.F = np.zeros((H, W)); s.S = np.zeros((H, W))
        s.yy, s.xx = np.mgrid[0:H, 0:W].astype(float)
        ky = np.fft.fftfreq(H) * 2 * np.pi; kx = np.fft.fftfreq(W) * 2 * np.pi
        s.KX, s.KY = np.meshgrid(kx, ky)
        s.K2 = s.KX ** 2 + s.KY ** 2; s.K2[0, 0] = 1
        s.sp = sponge(H, W, 14)
        s.p = dict(vort=vort, noise=noise, buoy=buoy, sootw=sootw, cool=cool, burn=burn, heat=heat, sootY=sootY, sdecay=sdecay, rad=rad)
        s.nphase = s.rng.uniform(0, 100, 4)
        s.t = 0

    def adv(s, f, order):
        return map_coordinates(f, [s.yy - s.v, s.xx - s.u], order=order, mode='wrap', prefilter=order > 1)

    def step(s):
        p = s.p
        # combustion: fuel above ignition temperature burns into heat + soot
        ign = np.clip((s.T - 0.18) / 0.12, 0, 1)
        b = s.F * (1 - np.exp(-p['burn'] * ign))
        s.F -= b; s.T += b * p['heat']; s.S += b * p['sootY']
        # radiative + mixing cooling
        s.T -= p['cool'] * s.T + p.get('rad', 0.003) * s.T ** 4
        s.T = np.maximum(s.T, 0)
        s.S *= 1 - p['sdecay']
        # forces: buoyancy (hot rises, soot weighs a little)
        s.v += p['buoy'] * s.T * 0.12 - p['sootw'] * s.S * 0.05
        # vorticity confinement
        w = (np.roll(s.v, -1, 1) - np.roll(s.v, 1, 1) - np.roll(s.u, -1, 0) + np.roll(s.u, 1, 0)) * 0.5
        aw = np.abs(w)
        gx = (np.roll(aw, -1, 1) - np.roll(aw, 1, 1)) * 0.5; gy = (np.roll(aw, -1, 0) - np.roll(aw, 1, 0)) * 0.5
        gl = np.sqrt(gx * gx + gy * gy) + 1e-5
        s.u += p['vort'] * (gy / gl) * w; s.v -= p['vort'] * (gx / gl) * w
        # small-scale curl noise so the flame never looks symmetric
        if p['noise'] > 0:
            n = gaussian_filter(s.rng.standard_normal((s.H, s.W)), 2.2)
            n *= (s.T + s.S * 0.3)
            s.u += p['noise'] * (np.roll(n, -1, 0) - np.roll(n, 1, 0)) * 6
            s.v -= p['noise'] * (np.roll(n, -1, 1) - np.roll(n, 1, 1)) * 6
        # clamp speeds (CFL) and damp near the borders
        sp = np.sqrt(s.u ** 2 + s.v ** 2); k = np.minimum(1, 4.0 / (sp + 1e-6))
        s.u *= k * s.sp; s.v *= k * s.sp
        # advection
        u2 = s.adv(s.u, 1); v2 = s.adv(s.v, 1)
        s.T = np.maximum(s.adv(s.T, 3), 0); s.F = np.maximum(s.adv(s.F, 3), 0); s.S = np.maximum(s.adv(s.S, 3), 0)
        s.T *= s.sp; s.F *= s.sp; s.S *= s.sp
        # exact projection on the periodic grid
        U = np.fft.fft2(u2); V = np.fft.fft2(v2)
        d = (s.KX * U + s.KY * V) / s.K2
        s.u = np.real(np.fft.ifft2(U - s.KX * d)); s.v = np.real(np.fft.ifft2(V - s.KY * d))
        s.t += 1

    def blob(s, cx, cy, r, fuel=0, temp=0, soot=0, vx=0, vy=0, radial=0, rough=0.5):
        d2 = ((s.xx - cx) ** 2 + (s.yy - cy) ** 2) / (r * r)
        g = np.exp(-d2 * 2.2)
        if rough:
            g *= np.clip(1 + rough * gaussian_filter(s.rng.standard_normal((s.H, s.W)), r * 0.25) * 4, 0, 2)
        s.F += fuel * g; s.T = np.maximum(s.T, temp * g); s.S += soot * g
        m = g > 0.05
        s.u[m] += (vx + radial * (s.xx[m] - cx) / r) * g[m]
        s.v[m] += (vy + radial * (s.yy[m] - cy) / r) * g[m]

def frame_data(s, crop, out, mode, kS=1.2):
    y0, y1, x0, x1 = crop
    T = gaussian_filter(s.T, 0.75)[y0:y1, x0:x1]; S = gaussian_filter(s.S, 0.75)[y0:y1, x0:x1]
    H, W = T.shape
    fy = np.minimum(np.arange(H), np.arange(H)[::-1]) / (H * 0.12)
    fx = np.minimum(np.arange(W), np.arange(W)[::-1]) / (W * 0.12)
    win = np.clip(np.minimum.outer(fy, fx), 0, 1)
    win = win * win * (3 - 2 * win)
    if mode == 'smoke':
        D = S * win
        top = np.cumsum(D[::-1], 0)[::-1] - D * 0.5   # soot above each texel (rows go up)
        bot = np.cumsum(D, 0) - D * 0.5
        R = 1 - np.exp(-kS * D)
        G = np.exp(-0.55 * top); B = np.exp(-0.55 * bot)
    else:
        R = np.clip(T / 1.5, 0, 1) * win
        R = R ** 0.85
        D = S * win
        G = 1 - np.exp(-kS * D)
        bot = np.cumsum(D, 0) - D * 0.5
        B = np.exp(-0.45 * bot)
    img = np.stack([R, G, B], -1)[::-1]  # flip so "up" is the top of the image
    zy, zx = out[1] / H, out[0] / W
    img = np.stack([zoom(img[..., c], (zy, zx), order=1) for c in range(3)], -1)
    return np.clip(img, 0, 1)

def atlas(frames, cols, rows, fw, fh):
    A = np.zeros((rows * fh, cols * fw, 3))
    for i, f in enumerate(frames[:cols * rows]):
        r, c = divmod(i, cols)
        A[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw] = f
    return A

def save(A, path, q=90):
    Image.fromarray((A * 255 + 0.5).astype(np.uint8), 'RGB').save(path, 'WEBP', quality=q, method=6)

def flame(seed=3):
    """Continuous flame: run past the start-up plume, record a stretch of the
    flickering steady state and cross-fade its end into its start so it loops."""
    H, W = 420, 136
    s = Sim(H, W, seed, vort=0.34, noise=0.06, buoy=1.2, sootw=0.02, cool=0.024, burn=0.1, heat=1.5, sootY=0.35, rad=0.004)
    s.sp = sponge(H, W, 10)
    src = gaussian_filter(s.rng.standard_normal((H + 600, W)), 3.0)  # coherent source noise, scrolled
    yy, xx = s.yy, s.xx
    warm, steps_per, N, X = 230, 2, 64, 16
    frames = []
    for st in range(warm + (N + X) * steps_per):
        k = 0.5 + 0.5 * np.sin(st * 0.29 + s.nphase[0]) * np.sin(st * 0.071 + s.nphase[1])
        cx = 68 + 3 * np.sin(st * 0.13)
        g = np.exp(-(((xx - cx) / (13 + 2 * k)) ** 2 + ((yy - 22) / 9) ** 2) * 2.2)
        g *= np.clip(1 + 0.9 * src[st % 600:st % 600 + H] * 4, 0, 2)
        s.F += 0.26 * g; s.T = np.maximum(s.T, 0.6 * g); s.v += 0.9 * g * (g > .05)
        s.step()
        if st >= warm and (st - warm) % steps_per == 0:
            frames.append(frame_data(s, (8, 8 + 300, 4, 132), (128, 256), 'flame', 1.6))
        if st % 40 == 0:
            ys = np.nonzero(s.T.max(1) > 0.2)[0]
            print('flame', st, round(float(s.T.max()), 2), round(float(s.S.max()), 2), ys.max() if len(ys) else -1, flush=True)
    out = []
    for i in range(N):  # loop: blend the tail into the head
        if i < X:
            w = (i + 0.5) / X
            out.append(frames[i] * w + frames[N + i] * (1 - w))
        else:
            out.append(frames[i])
    return atlas(out, 8, 8, 128, 256)

def boom(seed=7):
    H, W = 320, 320
    s = Sim(H, W, seed, vort=0.5, noise=0.07, buoy=0.42, cool=0.026, burn=0.3, heat=2.2, sootY=1.15, sdecay=0.001, rad=0.004)
    for i in range(12):  # lumpy initial charge
        a = s.rng.uniform(0, 6.28); r = s.rng.uniform(0, 22)
        s.blob(160 + np.cos(a) * r, 125 + np.sin(a) * r, 30, fuel=1.0, temp=1.2, radial=1.5, rough=0.9)
    frames = []; steps_per = 3; N = 64
    for st in range(N * steps_per + 7):
        s.step()
        if st >= 7 and (st - 7) % steps_per == 0:
            frames.append(frame_data(s, (45, 275, 45, 275), (256, 256), 'flame', 1.6))
        if st % 30 == 0: print('boom', st, float(s.T.max()), float(s.S.max()), flush=True)
    return atlas(frames, 8, 8, 256, 256)

def noise3(rng, n, cells):
    g = rng.standard_normal((cells, cells, cells))
    return zoom(np.pad(g, 2, mode='wrap'), n / cells, order=3)[2 * n // cells:2 * n // cells + n, 2 * n // cells:2 * n // cells + n, 2 * n // cells:2 * n // cells + n]

def smoke(seed=11):
    """Volumetric puff: noisy sphere that expands, erodes and drifts, lit from
    above and from below by marching along the volume axes."""
    rng = np.random.default_rng(seed); n = 72
    octs = [(noise3(rng, n, c), a) for c, a in ((4, 1.0), (9, 0.6), (18, 0.42))]
    ax = np.linspace(-1, 1, n); Z, Y, X = np.meshgrid(ax, ax, ax, indexing='ij')
    frames = []
    for i in range(64):
        t = i / 63
        Rr = 0.42 + 0.42 * t
        warp = np.zeros_like(X)
        for k, (nz, a) in enumerate(octs):
            sh = (t * (6 + 5 * k)) % n
            co = [(Z + 1) * 0.5 * (n - 1), ((Y + 1) * 0.5 * (n - 1) - sh) % n, (X + 1) * 0.5 * (n - 1)]
            warp += a * map_coordinates(nz, co, order=1, mode='wrap')
        rr = np.sqrt(X * X + (Y - 0.18 * t) ** 2 * 1.15 + Z * Z)
        shape = 1 - rr / Rr + 0.22 * warp * (0.6 + 0.8 * t)
        dens = np.clip(shape * 3.6, 0, 1) ** 1.5 * (1 - 0.5 * t)
        sig = 9.0 / n
        top = np.cumsum(dens[:, ::-1, :], 1)[:, ::-1, :] - dens * 0.5   # Y axis: index increases upward
        bot = np.cumsum(dens, 1) - dens * 0.5
        Lt = np.exp(-sig * top * 1.2); Lb = np.exp(-sig * bot * 1.2)
        tv = np.cumsum(dens, 0) - dens * 0.5        # view from +Z side front-to-back along axis 0
        Tv = np.exp(-sig * tv)
        w = dens * Tv * sig
        a = 1 - np.exp(-sig * dens.sum(0))
        G = (w * Lt).sum(0) / np.maximum(w.sum(0), 1e-5); B = (w * Lb).sum(0) / np.maximum(w.sum(0), 1e-5)
        img = np.stack([a, G * (a > 0.002), B * (a > 0.002)], -1)[::-1]
        img = np.stack([zoom(img[..., c], 128 / n, order=1) for c in range(3)], -1)
        frames.append(np.clip(img, 0, 1))
        if i % 16 == 0: print('smoke', i, round(float(a.max()), 2), flush=True)
    return atlas(frames, 8, 8, 128, 128)

if __name__ == '__main__':
    out = sys.argv[1]; which = sys.argv[2:] or ['flame', 'boom', 'smoke']
    if 'flame' in which: save(flame(), out + '/flame.webp')
    if 'boom' in which: save(boom(), out + '/boom.webp')
    if 'smoke' in which: save(smoke(), out + '/smoke.webp')
    print('done')
