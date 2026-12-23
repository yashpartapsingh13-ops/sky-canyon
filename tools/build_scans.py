"""Grade the Poly Haven drone scans (assets-src/scans/*.jpg, CC0) for the game: even out light, set the average colour,
pack surface direction + height.   python3 tools/build_scans.py   ->  assets-src/baked/<name>_a.webp, <name>_n.webp"""
import os
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); IN = os.path.join(ROOT, 'assets-src', 'scans'); OUT = os.path.join(ROOT, 'assets-src', 'baked')
#       scan, average colour (sRGB), own colour kept, large light/dark patches kept, contrast
JOBS = {'cliff': ('marble_cliff_05', (.50, .488, .465), .55, .45, 1.15), 'flute': ('marble_cliff_04', (.51, .495, .47), .22, .7, 1.05), 'slab': ('aerial_rocks_02', (.36, .365, .27), .75, .7, 1.0),
        'alp': ('rocky_terrain_02', (.315, .355, .185), .6, .75, 1.0), 'snow': ('snow_field_aerial', (.80, .82, .85), .5, .6, .8)}
def rd(f, n=1024): return np.asarray(Image.open(os.path.join(IN, f)).convert('RGB').resize((n, n), Image.BOX), np.float32) / 255
def low(l, k=8):      # wrap-around blur, keeps the tile seamless
    f = np.fft.rfft2(l); n = l.shape[0]; y = np.fft.fftfreq(n)[:, None] * n; x = np.fft.rfftfreq(n)[None] * n; return np.fft.irfft2(f * np.exp(-(x * x + y * y) / (2 * k * k)), s=l.shape)
for name, (src, target, sat, macro, con) in JOBS.items():
    a, n, h, o = rd(src + '_a.jpg'), rd(src + '_n.jpg') * 2 - 1, rd(src + '_h.jpg')[..., 0], rd(src + '_o.jpg')[..., 0]
    a = a * (.55 + .45 * o)[..., None]; l = a @ np.array([.3, .59, .11], np.float32); b = low(l); fix = (l.mean() / np.maximum(b, .02)) ** (1 - macro)
    a = l[..., None] + (a - l[..., None]) * sat; a = a * fix[..., None]; m = a.mean((0, 1)); a = np.array(target) * (1 + (a / m - 1) * con); a = np.where(a > .85, .85 + (a - .85) * .4, a)
    h = np.clip(.5 + (h - h.mean()) / (h.std() + 1e-6) * .17, 0, 1); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-3)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name + '_a.webp'), quality=84)
    Image.fromarray((np.clip(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h], -1), 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name + '_n.webp'), quality=88)
    print(name, a.mean((0, 1)).round(3), 'relief', n[..., :2].std().round(3), [os.path.getsize(os.path.join(OUT, name + s)) // 1024 for s in ('_a.webp', '_n.webp')], 'KB')
