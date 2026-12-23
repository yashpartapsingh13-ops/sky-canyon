"""Turn the downloaded explosion (330 frames of 3D smoke and fire, "Ground Explosion Animated", BlenderKit) into a flipbook.
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 2 -P tools/blender/build_explosion.py -- <folder with the .vdb files>
For every pixel the light is followed through the smoke: R = fire that gets out, G = how much the smoke hides, B = sunlight
scattered towards the viewer (sun from the upper left). Colours are added in the game, so it works at noon and at night."""
import os, sys, time
import numpy as np
try: import openvdb as V
except ImportError: import pyopenvdb as V
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); D = sys.argv[-1]
name = next(f for f in os.listdir(D) if f.endswith('_0.vdb'))[:-6]
N, COLS, ROWS = 320, 12, 8; CROP = ((113, 333, 220), (75, 375, 300))        # the first 60 pictures show 22 m x 22 m, the rest 30 m x 30 m
frames = list(range(1, 61)) + [int(round(60 + (i + 1) * 92 / 36)) for i in range(36)]
sheet = np.zeros((ROWS * N, COLS * N, 3), np.uint8); t0 = time.time()
def down(a, n):                                                            # to 320 pixels
    c = (np.arange(n) + .5) * a.shape[0] / n - .5; i = np.clip(np.floor(c).astype(int), 0, a.shape[0] - 2); f = np.clip(c - i, 0, 1).reshape(-1, *([1] * (a.ndim - 1))); return a[i] * (1 - f) + a[i + 1] * f
for k, fr in enumerate(frames):
    X0, X1, Z1 = CROP[k >= 60]
    p = os.path.join(D, f'{name}_{fr}.vdb')
    if not os.path.exists(p): continue
    g = {x.name: x for x in V.readAll(p)[0]}; d = g['density']
    if not d.activeVoxelCount(): continue
    lo, hi = d.evalActiveVoxelBoundingBox(); lo = [max(lo[0], X0), lo[1], max(lo[2], 0)]; hi = [min(hi[0], X1 - 1), hi[1], min(hi[2], Z1 - 1)]; sh = [b - a + 1 for a, b in zip(lo, hi)]
    den = np.zeros(sh, np.float32); d.copyToArray(den, ijk=tuple(lo)); fl = np.zeros(sh, np.float32)
    if g['flames'].activeVoxelCount(): g['flames'].copyToArray(fl, ijk=tuple(lo))
    den = np.clip(den, 0, None); fl = np.clip(fl, 0, None); peak = np.percentile(den[den > 1e-4], 98) if (den > 1e-4).any() else 1
    sig = den * (.62 / max(peak, .012) ** .62 * .55); fade = np.clip((156 - fr) / 50, 0, 1); sig *= fade ** .7      # stays thick as it spreads, thins out at the end
    tau = np.cumsum(sig, 1); T = np.exp(-(tau - sig * .5)); top = np.cumsum(sig[:, :, ::-1], 2)[:, :, ::-1]; left = np.cumsum(sig, 0); front = tau
    sun = .62 * np.exp(-(top * .30 + left * .22)) + .38 * np.exp(-(top * .055 + left * .045 + front * .05)); w = T * (1 - np.exp(-sig))
    A = 1 - np.exp(-tau[:, -1]); S = (w * sun).sum(1) / np.maximum(A, 1e-3); E = (T * fl).sum(1) * .30
    im = np.zeros((X1 - X0, Z1, 3), np.float32); im[lo[0] - X0:lo[0] - X0 + sh[0], lo[2]:lo[2] + sh[2]] = np.stack([1 - np.exp(-E * 1.5), A, np.clip(S * 1.15, 0, 1)], -1)
    im = down(im, N); im = down(im.transpose(1, 0, 2), N)[::-1]             # rows from the top
    r, c = divmod(k, COLS); sheet[r * N:(r + 1) * N, c * N:(c + 1) * N] = np.clip(im * 255 + .5, 0, 255)
    if k % 16 == 0: print('SC frame', fr, [round(float(im[..., q].max()), 2) for q in range(3)], round(time.time() - t0, 1), 's', flush=True)
np.save(os.path.join(ROOT, 'assets-src', 'baked', 'explosion.npy'), sheet); print('SC explosion done', sheet.shape, round(time.time() - t0, 1), 's')
