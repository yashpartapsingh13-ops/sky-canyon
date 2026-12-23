"""Colour a baked flipbook the way the game shader does, to judge it by eye."""
import sys, numpy as np
from PIL import Image

def ramp(t):
    # blackbody-like: dark red -> orange -> yellow -> white
    stops = np.array([[0, 0, 0], [.55, .06, .01], [1, .32, .04], [1, .62, .18], [1, .86, .55], [1, .97, .9]])
    xs = np.linspace(0, 1, len(stops))
    return np.stack([np.interp(t, xs, stops[:, c]) for c in range(3)], -1)

def colour(img, kind, bg):
    R, G, B = img[..., 0], img[..., 1], img[..., 2]
    if kind == 'smoke':
        a = R * 0.95
        lit = np.array([.95, .93, .9]) * (0.35 + 0.65 * G[..., None]) * 0.55
        c = lit
    else:
        a = np.clip(G * 0.92, 0, 1)
        soot = np.array([.05, .045, .04]) + np.array([1, .45, .15])[None, None] * (R[..., None] * 0.6)
        c = soot
    emis = 0 if kind == 'smoke' else ramp(np.clip(R * 1.05, 0, 1)) * (R[..., None] ** 1.4) * 4.0
    out = bg * (1 - a[..., None]) + c * a[..., None] + emis
    out = out / (1 + out)  # simple tone map
    return np.clip(out ** (1 / 2.2), 0, 1)

if __name__ == '__main__':
    src, kind, dst = sys.argv[1], sys.argv[2], sys.argv[3]
    A = np.asarray(Image.open(src).convert('RGB')).astype(float) / 255
    bg = np.zeros_like(A); bg[...] = (np.array([.35, .5, .75]) ** 2.2) * 0.9
    Image.fromarray((colour(A, kind, bg) * 255).astype(np.uint8)).save(dst)
