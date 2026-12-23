"""Pull the textures out of the downloaded BlenderKit materials (assets-src/ground/*.blend) and grade them for the game.
    /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/build_ground.py
Writes assets-src/baked/<name>_a.webp (colour) and <name>_n.webp (surface direction x, y and height)."""
import glob, os
import bpy
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = os.path.join(ROOT, 'assets-src', 'baked')
#        file, average colour (sRGB), how much of its own colour variation to keep, contrast
JOBS = {'cliff': ('cliff-side', (.475, .46, .435), .30, 1.0), 'meadow': ('aerial-grass', (.315, .35, .19), .42, 1.0), 'scree': ('rugged-stone', (.47, .455, .425), .6, 1.0), 'asphalt': ('asphalt-04', (.345, .345, .35), .35, 1.0), 'forest': ('forest-floor', (.27, .225, .155), .55, 1.0)}
def px(im): w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1, :, :3].copy()
def fit(a, n=1024):
    while a.shape[0] > n: a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    return a
def save(a, f, q):
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; p = np.ones((h, w, 4), np.float32); p[..., :3] = np.clip(a, 0, 1); im.pixels.foreach_set(p[::-1].ravel()); im.filepath_raw = os.path.join(WORK, f); im.file_format = 'WEBP'; im.save(quality=q)
import sys
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(JOBS)
for name, (pre, target, sat, con) in ((n, JOBS[n]) for n in want):
    bpy.ops.wm.read_factory_settings(use_empty=True); f = glob.glob(os.path.join(ROOT, 'assets-src', 'ground', pre + '*.blend'))[0]
    with bpy.data.libraries.load(f) as (s, d): d.materials = s.materials
    T = {}
    for m in bpy.data.materials:
        for n in (m.node_tree.nodes if m.node_tree else []):
            if n.type == 'TEX_IMAGE' and n.image:
                l = n.image.name.lower()
                for k, w in (('a', ('diff', 'basecolor', '_col', 'albedo')), ('n', ('nor', 'normal')), ('h', ('disp', 'height'))):
                    if any(x in l for x in w): T.setdefault(k, n.image)
    print('SC', name, {k: (v.name, tuple(v.size)) for k, v in T.items()})
    a = fit(px(T['a'])); n = fit(px(T['n'])) * 2 - 1; h = fit(px(T['h']))[..., 0]
    lum = (a @ np.array([.3, .59, .11], np.float32))[..., None]; a = lum + (a - lum) * sat; m = a.mean((0, 1)); a = a * (np.array(target) / m)
    a = np.clip(a, 0, None); a = np.where(a > .75, .75 + (a - .75) * .5, a)
    h = np.clip(.5 + (h - h.mean()) / (h.std() + 1e-6) * .17, 0, 1); n[..., :2] /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-3)
    save(a, name + '_a.webp', 82); save(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h], -1), name + '_n.webp', 86)
print('SC done')
