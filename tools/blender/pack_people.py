"""Textures and geometry of the pilot and the crew -> assets/people.js:  python3 tools/blender/pack_people.py"""
import base64, io, json, os
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); G = np.load(os.path.join(W, 'people.npz')); J = json.load(open(os.path.join(W, 'people.json'))); names = J['mats']; b64 = lambda b: base64.b64encode(b).decode(); BIN, off = [], 0
def jpg(im, q): b = io.BytesIO(); im.save(b, 'JPEG', quality=q, subsampling=0, optimize=True); return 'data:image/jpeg;base64,' + b64(b.getvalue())
def put(a): global off; b = a.tobytes(); b += b'\0' * (-len(b) % 4); BIN.append(b); o = off; off += len(b); return o
def gl(folder): 
    d = os.path.join(ROOT, 'assets-src', folder); j = json.load(open(os.path.join(d, 'scene.gltf'))); f = lambda t: os.path.join(d, j['images'][j['textures'][t['index']]['source']]['uri']) if t else None
    return {m['name']: dict(c=f(m.get('pbrMetallicRoughness', {}).get('baseColorTexture')), r=f(m.get('pbrMetallicRoughness', {}).get('metallicRoughnessTexture')), n=f(m.get('normalTexture')), k=m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])) for m in j['materials']}
srgb = lambda v: 255 * (np.where(np.array(v) < .0031308, np.array(v) * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055))
def tint(im, col, gain, keep):                                               # recolour cloth: its light and dark stays, the colour becomes the wanted one
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255; l = a @ [.3, .59, .11]; l = l / max(np.percentile(l, 70), .02); c = np.array([int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)]); o = c * np.clip(l, 0, 2.2)[..., None] ** .45 * gain; return Image.fromarray((np.clip(a * keep + o * (1 - keep), 0, 1) * 255).astype(np.uint8))
def atlas(M, size, tiles, tints):
    """tiles: material -> x, y, w in pixels"""
    C = Image.new('RGB', size, (40, 40, 40)); N = Image.new('RGB', (size[0] // 2, size[1] // 2), (128, 128, 255)); R = Image.new('RGB', (size[0] // 2, size[1] // 2), (0, 200, 0))
    for m, (x, y, w) in tiles.items():
        d = M[m]; im = Image.open(d['c']).convert('RGB').resize((w, w), Image.LANCZOS) if d['c'] else Image.new('RGB', (w, w), tuple(int(v) for v in srgb(d['k'][:3])))
        if m in tints: im = tint(im, *tints[m]) if isinstance(tints[m][0], str) else Image.new('RGB', (w, w), tints[m])
        C.paste(im, (x, y)); h = w // 2
        if d['n']: N.paste(Image.open(d['n']).convert('RGB').resize((h, h), Image.LANCZOS), (x // 2, y // 2))
        if d['r']: R.paste(Image.open(d['r']).convert('RGB').resize((h, h), Image.LANCZOS), (x // 2, y // 2))
    return C, N, R
KIND = lambda n: 1 if n in ('H-VISOR', 'glass_visors') else 0
def mesh(tag, tiles, size):
    P, N, U, M = (G[tag + k] for k in ('_p', '_n', '_u', '_m')); two = tag + '_p2' in G; f = np.floor(U.reshape(-1, 3, 2).min(1) + 1e-6); U = (U.reshape(-1, 3, 2) - f[:, None]).reshape(-1, 2); U = np.clip(U, 0, 1); T = np.array([tiles.get(n, (0, 0, 1)) for n in names], np.float32)[M]; u = (T[:, 0] + 1 + U[:, 0] * (T[:, 2] - 2)) / size[0]; v = 1 - (T[:, 1] + 1 + (1 - U[:, 1]) * (T[:, 2] - 2)) / size[1]
    cv = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); kind = np.array([KIND(n) for n in names])[M]; lo, hi = P.min(0), P.max(0)
    if two: lo = np.minimum(lo, G[tag + '_p2'].min(0)); hi = np.maximum(hi, G[tag + '_p2'].max(0))
    lo, hi = cv(np.stack([lo, hi])); lo, hi = np.minimum(lo, hi), np.maximum(lo, hi); s = (hi - lo) / 65534; qp = lambda a: np.round((cv(a) - lo) / s - 32767).astype(np.int16); qn = lambda a: np.concatenate([np.round(cv(a) * 127), kind[:, None] * 100], 1).astype(np.int8)
    A = [qp(P).view(np.uint16), qn(N).view(np.uint16).reshape(-1, 2), np.round(np.stack([u, v], 1) * 65535).astype(np.uint16)]
    if two: A += [qp(G[tag + '_p2']).view(np.uint16), qn(G[tag + '_n2']).view(np.uint16).reshape(-1, 2)]
    A = np.concatenate(A, 1); q, inv = np.unique(A, axis=0, return_inverse=True); inv = inv.ravel(); _, first = np.unique(inv, return_index=True); order = inv[np.sort(first)]; re = np.empty(len(q), np.int64); re[order] = np.arange(len(order)); q = q[order]; t = re[inv].reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; big = len(q) > 65535
    o = dict(nv=len(q), ni=t.size, p=put(q[:, :3].copy()), n=put(q[:, 3:5].copy()), u=put(q[:, 5:7].copy()), i=put(t.astype(np.uint32 if big else np.uint16).ravel()), big=int(big), lo=[round(float(x), 5) for x in lo], s=[float(x) for x in s])
    if two: o.update(p2=put(q[:, 7:10].copy()), n2=put(q[:, 10:12].copy()))
    print(tag, len(q), 'corners', len(t), 'triangles'); return o
PT = {'H-HELMET': (0, 0, 1024), 'H-FACEMASK.002': (1024, 0, 1024), 'C-LIFEVEST': (2048, 0, 1024), 'C-JACKET': (3072, 0, 1024), 'C-STRAPS': (0, 1024, 512), 'C-GLOVES-BOOTS': (512, 1024, 512), 'C-NECKWRAP': (1024, 1024, 512), 'C-PANTS': (1536, 1024, 512), 'H-PIPECABLE': (2048, 1024, 256), 'H-STRAPS': (2304, 1024, 64), 'H-VISOR': (2368, 1024, 64), 'H-VISOR-OPACITYMASK': (2432, 1024, 64)}; PS = (4096, 1536)
CT = {'soldier_yellow': (0, 0, 1024), 'soldier_green': (1024, 0, 1024), 'soldier_red': (2048, 0, 1024)}; x = 3072; CM = gl('crew')
for n in names:
    if n in CM and n not in CT: CT[n] = (x, 0, 128); x += 128
CS = (4096, 1024); pc = atlas(gl('pilot'), PS, PT, {'C-JACKET': ('#6a7058', 1, .12), 'C-PANTS': ('#626850', 1, .12), 'C-NECKWRAP': ('#5e644e', 1, .2), 'C-LIFEVEST': ('#4b4f3f', 1, .15), 'C-STRAPS': ('#3d4034', 1, .35), 'H-HELMET': ('#b9bcbc', 1, .25), 'H-STRAPS': (34, 35, 34), 'H-VISOR': (7, 8, 9), 'H-VISOR-OPACITYMASK': (24, 25, 26)}); cc = atlas(CM, CS, CT, {'glass_visors': (10, 11, 12)})
out = dict(mesh={**{t: mesh(t, PT, PS) for t in ('head', 'body')}, **{t: mesh(t, CT, CS) for t in ('yellow', 'green', 'red')}}, tex=dict(pc=jpg(pc[0], 84), pn=jpg(pc[1], 86), pr=jpg(pc[2], 82), cc=jpg(cc[0], 82)), neck=[J['neck'][0], J['neck'][2], -J['neck'][1]]); out['bin'] = b64(b''.join(BIN)); pc[0].save(os.path.join(W, 'pilot_atlas.jpg')); cc[0].save(os.path.join(W, 'crew_atlas.jpg'))
p = os.path.join(ROOT, 'assets', 'people.js'); open(p, 'w').write('/* "Fighter Pilot Character" by SoftNote and "aircraft carrier set (carrier crew)" by waelXcm (sketchfab.com), both CC BY 4.0,\n   changed: simplified, posed, recoloured, textures joined. Built by tools/blender/build_people.py and pack_people.py */\n(window.SCA=window.SCA||{}).people=' + json.dumps(out) + ';\n'); print('wrote', os.path.getsize(p) // 1024, 'KB', {k: len(v) // 1024 for k, v in out['tex'].items()})
