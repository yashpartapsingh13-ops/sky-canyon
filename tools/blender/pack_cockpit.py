"""Turn the baked cockpit into assets/cockpit.js:  python3 tools/blender/pack_cockpit.py"""
import base64, io, json, os
import numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); J = json.load(open(os.path.join(W, 'cockpit.json'))); M = np.load(os.path.join(W, 'cockpit_maps.npz')); G = np.load(os.path.join(W, 'cockpit_mesh.npz'))
b64 = lambda b: base64.b64encode(b).decode(); srgb = lambda v: np.where(v < .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); jpg = lambda im, q: (lambda b: (im.save(b, 'JPEG', quality=q, subsampling=0, optimize=True), 'data:image/jpeg;base64,' + b64(b.getvalue()))[1])(io.BytesIO())
v3 = lambda p: [round(float(q), 5) for q in (p[0], p[2], -p[1])]; TEX, MESH, BIN, off = {}, {}, [], 0; LITK = 1.3
for g in 'AB':
    c = M[g + 'col'].astype(np.float32); TEX[g + 'c'] = jpg(Image.fromarray((np.clip(srgb(np.clip(c, 0, 1)), 0, 1) * 255 + .5).astype(np.uint8)), 86)
    l = M[g + 'lit'].astype(np.float32).mean(2); r = M[g + 'rgh'].astype(np.float32)[..., 0]; h = r.shape[0] // 2; r = r.reshape(h, 2, h, 2).mean((1, 3)); li = Image.fromarray((np.clip(np.sqrt(np.clip(l, 0, LITK) / LITK), 0, 1) * 255 + .5).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.6)); print(g, 'sky light: middle', round(float(np.median(l[l > .001])), 3), 'top', round(float(np.percentile(l, 99)), 3))
    TEX[g + 'r'] = jpg(Image.merge('RGB', (li, Image.fromarray((np.clip(r, 0, 1) * 255 + .5).astype(np.uint8)), Image.new('L', li.size, 0))), 88); M_l = l
    if g == 'A': LA = l
# grain: how strongly each surface's fine bumps show (0..1); metal flag
GRAIN = dict(hood=1., rubber=.75, seal=.6, grip=.42, panel=.20, wall=.24, frame=.18, unit=.22, black=.24, button=.28, knob=.25, dark=.1, steel=.16, bezel=.2, red=.3, stripe=.3, white=.2, glassblk=0, lens=.05, gearknob=.05, ink=0, scr=0); names = J['names']; mt = {m['n']: m for m in J['mats']}
def put(a): global off; b = a.tobytes(); b += b'\0' * (-len(b) % 4); BIN.append(b); o = off; off += len(b); return o
def mesh(key, co, nn, uv, tri, mat, piv=(0, 0, 0)):
    co = co - np.array(piv, np.float32); used, inv = np.unique(tri.ravel(), return_inverse=True); vm = np.zeros(len(co), np.int32); vm[tri.ravel()] = np.repeat(mat, 3); co, nn, uv, vm = co[used], nn[used], uv[used], vm[used]; co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); nn = np.stack([nn[:, 0], nn[:, 2], -nn[:, 1]], 1)
    lo, hi = co.min(0), co.max(0); s = np.maximum((hi - lo) / 65534, 1e-9); P = np.round((co - lo) / s - 32767).astype(np.int16); gr = np.array([GRAIN.get(n, .2) for n in names]); me = np.array([mt.get(n, dict(metal=0))['metal'] for n in names]); N = np.concatenate([np.round(nn * 127), (np.round(gr[vm] * 60) + 64 * (me[vm] > .5))[:, None]], 1).astype(np.int8); U = np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16)
    A = np.concatenate([P.view(np.uint16), N.view(np.uint16).reshape(-1, 2), U], 1); u, i2 = np.unique(A, axis=0, return_inverse=True); i2 = i2.ravel(); T = i2[inv].reshape(-1, 3); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    # order the corners the way they are used, so the graphics card can reuse them
    _, first = np.unique(T.ravel(), return_index=True); order = T.ravel()[np.sort(first)]; re = np.empty(len(u), np.int64); re[order] = np.arange(len(order)); u = u[order]; T = re[T]; big = len(u) > 65535
    MESH[key] = dict(nv=len(u), ni=T.size, p=put(u[:, :3].copy()), n=put(u[:, 3:5].copy()), u=put(u[:, 5:].copy()), i=put(T.astype(np.uint32 if big else np.uint16).ravel()), big=int(big), lo=v3([lo[0], -lo[2], lo[1]]), s=[float(q) for q in s], piv=v3(piv)); print(key, len(u), 'corners', len(T), 'triangles')
for g in 'AB':
    co, nn, uv, tri, mat, dy = (G[g + k] for k in ('co', 'n', 'uv', 'tri', 'mat', 'dyn')); mesh(g, co, nn, uv, tri[dy == 0], mat[dy == 0])
    for i, (n, piv) in enumerate(J['dyn'].items()):
        if (dy == i + 1).any(): mesh(n, co, nn, uv, tri[dy == i + 1], mat[dy == i + 1], piv)
# lettering takes the sky light of the surface it is printed on: look it up in the map
co, nn, tri = G['Tco'], G['Tn'], G['Ttri']
from scipy.spatial import cKDTree
lit = np.empty(len(co), np.float32); best = np.full(len(co), 9.)
for g in 'AB':
    c2, t2, u2, dy = G[g + 'co'], G[g + 'tri'], G[g + 'uv'], G[g + 'dyn']; a, b, c = c2[t2[:, 0]], c2[t2[:, 1]], c2[t2[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; rng = np.random.default_rng(1); k = rng.choice(len(t2), 900000, p=ar / ar.sum()); w = rng.random((len(k), 2)); f = w.sum(1) > 1; w[f] = 1 - w[f]; p = a[k] + (b[k] - a[k]) * w[:, :1] + (c[k] - a[k]) * w[:, 1:]; q = u2[t2[k, 0]] * (1 - w.sum(1))[:, None] + u2[t2[k, 1]] * w[:, :1] + u2[t2[k, 2]] * w[:, 1:]
    d, i = cKDTree(p).query(co, k=6); l = M[g + 'lit'].astype(np.float32).mean(2); n = l.shape[0]; s = np.median(l[np.clip(((1 - q[i, 1]) * n).astype(int), 0, n - 1), np.clip((q[i, 0] * n).astype(int), 0, n - 1)], axis=1); m = d[:, 0] < best; lit[m] = s[m]; best[m] = d[m, 0]
mesh('T', co, nn, np.stack([np.sqrt(np.clip(lit, 0, LITK) / LITK), np.zeros(len(co))], 1), tri, np.full(len(tri), names.index('ink')))
fr = lambda d: {**d, 'c': v3(d['c']), 'u': v3(d['u']), 'v': v3(d['v'])}
out = dict(tex=TEX, mesh=MESH, bin=b64(b''.join(BIN)), rect={k: fr(v) for k, v in J['rect'].items()}, lamp={k: fr(v) for k, v in J['lamp'].items()}, gauge={k: fr(v) for k, v in J['gauge'].items()}, mir=[fr(v) for v in J['mir']], hud={**J['hud'], 'c': v3(J['hud']['c'])}, litk=LITK)
p = os.path.join(ROOT, 'assets', 'cockpit.js'); open(p, 'w').write("/* F/A-18E cockpit, built by tools/blender/build_cockpit.py after NASA's public-domain drawing ARC-1993-AC83-0499-34; packed by tools/blender/pack_cockpit.py */\n(window.SCA=window.SCA||{}).cockpit=" + json.dumps(out) + ';\n'); print('wrote', os.path.getsize(p) // 1024, 'KB', {k: len(v) // 1024 for k, v in TEX.items()})
