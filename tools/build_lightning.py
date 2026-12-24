"""Cuts real lightning strikes out of NASA's photographs (Kennedy Space Center, public domain) -> assets/storm.js
    python3 tools/build_lightning.py        the originals are in assets-src/lightning, their numbers are in README.md"""
import base64, io, json, os
import numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(ROOT, 'assets-src', 'lightning')
#        photo, box around the strike (from the top of the picture to the ground), brightness
B = [('KSC-20220610-PH-NAS01_0007', (225, 0, 855, 622), 1.0), ('KSC-20220610-PH-NAS01_0005', (470, 0, 930, 622), 1.0), ('KSC-20220610-PH-NAS01_0009', (310, 0, 690, 616), 1.0), ('KSC-20220912-PH-NAS01_0002', (0, 0, 420, 624), 1.0), ('KSC-20220912-PH-NAS01_0004', (60, 262, 590, 620), 1.15), ('KSC-20220914-PH-NAS01_0004', (740, 90, 960, 632), 1.25)]
CW, CH, N = 512, 640, len(B); at = np.zeros((CH * 2, CW * 3), np.float32); meta = []
for k, (n, box, g) in enumerate(B):
    im = Image.open(os.path.join(D, n + '.png')).convert('RGB').crop(box); a = np.asarray(im, np.float32) / 255; l = a.max(2) * .5 + a.mean(2) * .5; h, w = l.shape
    bg = np.asarray(Image.fromarray((l * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(14)), np.float32) / 255      # the glowing sky behind it
    m = np.clip((l - bg * 1.02 - .055) / np.maximum(1 - bg, .25), 0, 1) ** 1.15 * g
    m = np.maximum(m, np.clip((l - .90) / .08, 0, 1) * np.clip((l - bg) / .12, 0, 1))                                                       # the channel itself is pure white
    small = np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)), np.float32) / 255; near = np.asarray(Image.fromarray(((m > .55) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.GaussianBlur(12)), np.float32) / 255
    m = np.where(m < .12, np.minimum(m, small * 1.4), m) * np.clip(near * 1.4 + (m > .2) * .9, 0, 1)                                      # raindrops on the lens and noise go, branches stay
    y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]; m *= np.clip(y / .05, 0, 1) * np.clip(x / .03, 0, 1) * np.clip((1 - x) / .03, 0, 1)
    s = min(CW / w, CH / h); W, H = int(w * s), int(h * s); c = np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS), np.float32) / 255
    r, q = divmod(k, 3); X, Y = q * CW + (CW - W) // 2, r * CH + CH - H; at[Y:Y + H, X:X + W] = c
    foot = c[-14:].sum(0); meta.append(dict(u0=X / (CW * 3), u1=(X + W) / (CW * 3), v0=Y / (CH * 2), v1=(Y + H) / (CH * 2), a=round(W / H, 4), f=round(float((foot * np.arange(W)).sum() / max(foot.sum(), 1e-6) / W), 4)))
im = Image.fromarray((np.clip(at, 0, 1) * 255).astype(np.uint8)); b = io.BytesIO(); im.convert('RGB').save(b, 'WEBP', quality=90, method=6)
p = os.path.join(ROOT, 'assets', 'storm.js'); open(p, 'w').write('/* Real lightning: photographs by NASA / Kennedy Space Center, public domain. Built by tools/build_lightning.py */\n(window.SCA=window.SCA||{}).storm=' + json.dumps(dict(bolts=meta, img='data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode())) + ';\n'); print('storm.js', os.path.getsize(p) // 1024, 'KB', [(round(m['a'], 2), m['f']) for m in meta])
