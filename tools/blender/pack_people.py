"""Textures and geometry of the pilot (people.npz) and the generated people (humans.npz) -> assets/people.js:  python3 tools/blender/pack_people.py"""
import base64, io, json, os
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); G = np.load(os.path.join(W, 'people.npz')); J = json.load(open(os.path.join(W, 'people.json'))); names = J['mats']; GH = np.load(os.path.join(W, 'humans.npz')); JH = json.load(open(os.path.join(W, 'humans.json'))); b64 = lambda b: base64.b64encode(b).decode(); BIN, off = [], 0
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
KIND = lambda n: 1 if n in ('H-VISOR', 'glass_visors') else 0              # 0 cloth, 1 visor, 2 hair (see-through picture), 3 skin, 4 eyes
def mesh(tag, tiles, size, G=G, names=names, KIND=KIND, box=None):
    P, N, U, M = (G[tag + k] for k in ('_p', '_n', '_u', '_m')); two = tag + '_p2' in G; f = np.floor(U.reshape(-1, 3, 2).min(1) + 1e-6); U = (U.reshape(-1, 3, 2) - f[:, None]).reshape(-1, 2); U = np.clip(U, 0, 1)
    if box: B = np.array([box.get(n, (0, 0, 1, 1)) for n in names], np.float32)[M]; U = np.clip((U - B[:, :2]) / np.maximum(B[:, 2:] - B[:, :2], 1e-6), 0, 1)       # only the part of the picture that is used
    T = np.array([tiles.get(n, (0, 0, 1)) for n in names], np.float32)[M]; u = (T[:, 0] + 1 + U[:, 0] * (T[:, 2] - 2)) / size[0]; v = 1 - (T[:, 1] + 1 + (1 - U[:, 1]) * (T[:, 2] - 2)) / size[1]
    cv = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); kind = np.array([KIND(n) for n in names])[M]; lo, hi = P.min(0), P.max(0)
    if two: lo = np.minimum(lo, G[tag + '_p2'].min(0)); hi = np.maximum(hi, G[tag + '_p2'].max(0))
    lo, hi = cv(np.stack([lo, hi])); lo, hi = np.minimum(lo, hi), np.maximum(lo, hi); s = (hi - lo) / 65534; qp = lambda a: np.round((cv(a) - lo) / s - 32767).astype(np.int16); qn = lambda a: np.concatenate([np.round(cv(a) * 127), kind[:, None] * 30], 1).astype(np.int8)
    A = [qp(P).view(np.uint16), qn(N).view(np.uint16).reshape(-1, 2), np.round(np.stack([u, v], 1) * 65535).astype(np.uint16)]
    if two: A += [qp(G[tag + '_p2']).view(np.uint16), qn(G[tag + '_n2']).view(np.uint16).reshape(-1, 2)]
    A = np.concatenate(A, 1); q, inv = np.unique(A, axis=0, return_inverse=True); inv = inv.ravel(); _, first = np.unique(inv, return_index=True); order = inv[np.sort(first)]; re = np.empty(len(q), np.int64); re[order] = np.arange(len(order)); q = q[order]; t = re[inv].reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; big = len(q) > 65535
    o = dict(nv=len(q), ni=t.size, p=put(q[:, :3].copy()), n=put(q[:, 3:5].copy()), u=put(q[:, 5:7].copy()), i=put(t.astype(np.uint32 if big else np.uint16).ravel()), big=int(big), lo=[round(float(x), 5) for x in lo], s=[float(x) for x in s])
    if two: o.update(p2=put(q[:, 7:10].copy()), n2=put(q[:, 10:12].copy()))
    print(tag, len(q), 'corners', len(t), 'triangles'); return o
PT = {'H-HELMET': (0, 0, 1024), 'H-FACEMASK.002': (1024, 0, 1024), 'C-LIFEVEST': (2048, 0, 1024), 'C-JACKET': (3072, 0, 1024), 'C-STRAPS': (0, 1024, 512), 'C-GLOVES-BOOTS': (512, 1024, 512), 'C-NECKWRAP': (1024, 1024, 512), 'C-PANTS': (1536, 1024, 512), 'H-PIPECABLE': (2048, 1024, 256), 'H-STRAPS': (2304, 1024, 64), 'H-VISOR': (2368, 1024, 64), 'H-VISOR-OPACITYMASK': (2432, 1024, 64)}; PS = (4096, 1536)
PC = atlas(gl('pilot'), PS, PT, {'C-JACKET': ('#6a7058', 1, .12), 'C-PANTS': ('#626850', 1, .12), 'C-NECKWRAP': ('#5e644e', 1, .2), 'C-LIFEVEST': ('#4b4f3f', 1, .15), 'C-STRAPS': ('#3d4034', 1, .35), 'H-HELMET': ('#b9bcbc', 1, .25), 'H-STRAPS': (34, 35, 34), 'H-VISOR': (7, 8, 9), 'H-VISOR-OPACITYMASK': (24, 25, 26)})
# ---- the generated people: find the part of every picture that is used, cut it out, colour the clothes
hn, HM = JH['names'], JH['mats']; TAGS = ('yellow', 'green', 'red', 'guard', 'face'); part = lambda n: n.split(':')[-1]; kd = lambda n: 1 if n == 'glass_visors' else {'brow': 2, 'hair': 2, 'face': 3, 'hands': 3, 'inner': 3, 'eye': 4}.get(part(n), 0) if ':' in n else 0; BX = {}
for t in TAGS:
    U, M = GH[t + '_u'].reshape(-1, 3, 2), GH[t + '_m'][::3]; U = U - np.floor(U.min(1) + 1e-6)[:, None]
    for i in np.unique(M): q = np.clip(U[M == i].reshape(-1, 2), 0, 1); a, b = q.min(0), q.max(0); o = BX.get(hn[i]); BX[hn[i]] = tuple(float(v) for v in (np.concatenate([a, b]) if o is None else np.concatenate([np.minimum(a, o[:2]), np.maximum(b, o[2:])])))
HS_ = (4096, 2048); SIZE = dict(face=512, hands=256, inner=128, top=512, legs=512, vest=512, boots=256, eye=128); AS = (1024, 512); hc, hn_, ha = Image.new('RGB', HS_, (60, 60, 60)), Image.new('RGB', (HS_[0] // 2, HS_[1] // 2), (128, 128, 255)), Image.new('RGBA', AS, (60, 45, 35, 0)); HT, AT = {}, {}; ax = 0; OCC = np.zeros((HS_[1] // 64, HS_[0] // 64), bool)
TOP = dict(yellow='#d29a10', green='#2c6b3a', red='#a3241c', guard='#59614a'); VEST = dict(yellow='#a67a10', green='#1f4e2c', red='#7c1d17'); LEGS = dict(yellow='#3a3f4a', green='#3a3f4a', red='#3a3f4a', guard='#4b523d')
def cut(path, bx, w, mode='RGB'): im = Image.open(path).convert(mode); W_, H_ = im.size; return im.crop((int(bx[0] * W_), int((1 - bx[3]) * H_), max(int(bx[2] * W_), int(bx[0] * W_) + 2), max(int((1 - bx[1]) * H_), int((1 - bx[3]) * H_) + 2))).resize((w, w), Image.LANCZOS)
for n in sorted(hn, key=lambda n: -(1024 if n == 'pilot:face' else SIZE.get(part(n), 64) if ':' in n else 64)):
    e = HM.get(n, {}); k = part(n); who_ = n.split(':')[0]
    if kd(n) == 2:
        w = 512 if k == 'hair' else 128; im = cut(e['c'], BX[n], w, 'RGBA'); b = np.asarray(im).copy(); a = b[..., 3] > 40; b[~a, :3] = b[a, :3].mean(0) if a.any() else 40; b[..., :3] = np.clip(b[..., :3] * .8 + (np.array([46, 34, 26]) if k == 'brow' else 0), 0, 255).astype(np.uint8); ha.paste(Image.fromarray(b), (ax if k == 'hair' else 512 + 128 * (len(AT) % 4), 0 if k == 'hair' else 128 * (len(AT) // 4))); AT[n] = (ax if k == 'hair' else 512 + 128 * (len(AT) % 4), 0 if k == 'hair' else 128 * (len(AT) // 4), w); continue
    w = 1024 if n == 'pilot:face' else SIZE.get(k, 64) if ':' in n else 64
    c = w // 64; x, y = next((i * 64, k_ * 64) for k_ in range(HS_[1] // 64 - c + 1) for i in range(HS_[0] // 64 - c + 1) if not OCC[k_:k_ + c, i:i + c].any()); OCC[y // 64:y // 64 + c, x // 64:x // 64 + c] = True      # first free place
    if e.get('c'):
        im = cut(e['c'], BX[n], w)
        if k == 'top' and who_ in TOP: im = tint(im, TOP[who_], 1, .06)
        if k == 'vest': im = tint(im, VEST[who_], 1, .06)
        if k == 'legs' and who_ in LEGS: im = tint(im, LEGS[who_], 1, .10)
        if k == 'eye':                                                       # natural brown and grey-blue irises instead of red
            q = np.asarray(im).astype(np.float32) / 255; l = q.max(2); sat = np.clip((l - q.min(2)) / np.maximum(l, .02) * 1.6 - .25, 0, 1)[..., None]; c_ = np.array([.62, .47, .34] if who_ in ('green', 'red', 'pilot') else [.50, .58, .64]); im = Image.fromarray((np.clip(q * (1 - sat) + c_ * l[..., None] * 1.15 * sat, 0, 1) * 255).astype(np.uint8))
        if k in ('face', 'hands', 'inner'): q = np.asarray(im).astype(np.float32); g = q.mean(2, keepdims=True); im = Image.fromarray(np.clip((g + (q - g) * .84) * .93, 0, 255).astype(np.uint8))
        if k == 'boots': im = tint(im, '#2a2623', 1, .2)
        if e.get('n') and k not in ('face', 'hands', 'inner', 'eye'): hn_.paste(cut(e['n'], BX[n], w // 2), (x // 2, y // 2))
        if e.get('a') and k in ('top', 'vest', 'legs'): q = np.asarray(cut(e['a'], BX[n], w).convert('L')).astype(np.float32) / 255; im = Image.fromarray((np.asarray(im) * (.35 + .65 * q[..., None])).astype(np.uint8))
    else: im = Image.new('RGB', (w, w), tuple(int(v) for v in srgb(e.get('k', [.1, .1, .1]))))
    hc.paste(im, (x, y)); HT[n] = (x, y, w)
print('atlas used', round(float(OCC.mean()) * 100), '%'); HK = {**HT, **{n: tuple(v * HS_[0] / AS[0] if i != 1 else v * HS_[1] / AS[1] for i, v in enumerate(t)) for n, t in AT.items()}}
# see-through parts live in a picture of their own, with its own proportions: tile height differs from its width there
def human(t):
    o = None; U0 = GH[t + '_u'].copy(); M = GH[t + '_m']; f_ = np.floor(U0.reshape(-1, 3, 2).min(1) + 1e-6); U = np.clip((U0.reshape(-1, 3, 2) - f_[:, None]).reshape(-1, 2), 0, 1); B = np.array([BX.get(n, (0, 0, 1, 1)) for n in hn], np.float32)[M]; U = np.clip((U - B[:, :2]) / np.maximum(B[:, 2:] - B[:, :2], 1e-6), 0, 1); U[np.array([not HM.get(n, {}).get('c') for n in hn])[M]] = .5; T = np.array([AT.get(n) or HT.get(n) for n in hn], np.float32)[M];      # one plain colour: always the middle of its field
    S = np.array([AS if n in AT else HS_ for n in hn], np.float32)[M]; V = np.stack([(T[:, 0] + 1 + U[:, 0] * (T[:, 2] - 2)) / S[:, 0], 1 - (T[:, 1] + 1 + (1 - U[:, 1]) * (T[:, 2] - 2)) / S[:, 1]], 1)
    D = {k: GH[k] for k in GH.files}; D[t + '_u'] = V.astype(np.float32); return mesh(t, {n: (-1, -1, 3) for n in hn}, (1, 1), D, hn, kd)
out = dict(mesh={**{t: mesh(t, PT, PS) for t in ('head', 'body')}, **{t: human(t) for t in TAGS}}, tex=dict(pc=jpg(PC[0], 84), pn=jpg(PC[1], 86), pr=jpg(PC[2], 82), hc=jpg(hc.crop((0, 0, HS_[0], HS_[1])), 85), hn=jpg(hn_, 84)), neck=[J['neck'][0], J['neck'][2], -J['neck'][1]]); q = io.BytesIO(); ha.save(q, 'PNG', optimize=True); out['tex']['ha'] = 'data:image/png;base64,' + b64(q.getvalue()); out['bin'] = b64(b''.join(BIN)); hc.save(os.path.join(W, 'human_atlas.jpg')); ha.save(os.path.join(W, 'human_alpha.png'))
p = os.path.join(ROOT, 'assets', 'people.js'); open(p, 'w').write('/* People made with MPFB, the MakeHuman human generator for Blender (CC0). Pilot suit and helmet: "Fighter Pilot Character" by SoftNote,\n   deck helmets: "aircraft carrier set (carrier crew)" by waelXcm (sketchfab.com), both CC BY 4.0, changed. Built by tools/blender/build_people.py,\n   build_humans.py and pack_people.py */\n(window.SCA=window.SCA||{}).people=' + json.dumps(out) + ';\n'); print('wrote', os.path.getsize(p) // 1024, 'KB', {k: len(v) // 1024 for k, v in out['tex'].items()})
