"""Turn the downloaded F/A-18 (assets-src/f18) into the game's jet: assets/f18.js

Run from the project folder:
    /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/build_f18.py

What it does
  * turns the model to the game's axes (nose -Z, up +Y) and scale
  * un-mirrors the lettering on the right-hand side
  * splits it into parts: body, cockpit, glass, wings, ailerons, tail, stabilators, 4 missiles
  * packs all materials into one colour texture and one roughness/metal/bump texture
  * bakes path-traced ambient occlusion with Cycles into a second UV set
  * writes everything, base64-encoded, to assets/f18.js (works from disk, no web server needed)
Model credit: andertan, CC BY 4.0 (see assets-src/f18/license.txt)
"""
import base64, io, json, os, sys
import bpy
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'assets-src', 'f18')
OUT = os.path.join(ROOT, 'assets', 'f18.js')
WORK = os.path.join(ROOT, 'assets-src', 'baked')
os.makedirs(WORK, exist_ok=True)
SCALE, X0, Z0 = .92, -1.65, .6          # model metres -> game metres, model point that becomes the origin
AO_SIZE = 2048
TW, TH = 4096, 2048                      # source texture size

# ---------------------------------------------------------------- load
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'scene.gltf'))
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
flat = {}
for m in bpy.data.materials:
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
    if b:
        flat[m.name] = list(b.inputs['Base Color'].default_value)[:3]
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.mesh.separate(type='LOOSE')

# ---------------------------------------------------------------- classify loose pieces
def side(y): return 'L' if y > 0 else 'R'
def classify(lo, hi, mat):
    c = (lo + hi) / 2; ay = max(abs(lo[1]), abs(hi[1])); cy = abs(c[1]); s = side(c[1])
    if mat == 'side_color': return 'glass'
    if cy > 6.45 and mat not in ('Fa18_R', 'Fa18_L', 'Material.001'): return 'misTip' + s
    if 4.4 < cy < 4.9 and hi[2] < .02 and lo[0] > -5.6 and hi[0] < -2.2 and mat in ('white_mat', 'F15_R', 'Material.003', 'Fa18_R', 'darkenss'): return 'misWing' + s
    if hi[0] < -6.8 and ay > 1.04 and lo[2] > .3 and hi[2] < .44 and mat in ('Fa18_R', 'Fa18_L', 'Material.002'): return 'stab' + s
    if hi[2] > 2.5 and c[0] < -4: return 'tail'
    if cy > 1.9 or (ay > 2.3): return 'wing' + s
    if -1.25 < c[0] < 4.4 and cy < .5 and hi[2] > .85 and lo[2] > .4 and (not mat.startswith('Fa18') or hi[2] > 1.7) and hi[0] < 4.5: return 'cockpit'
    return 'body'

P, N, U, PART, MAT = [], [], [], [], []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    me = o.data
    if not me.polygons: continue
    me.calc_loop_triangles()
    M = np.array(o.matrix_world); R = np.linalg.inv(M[:3, :3]).T
    co = np.array([v.co for v in me.vertices]) @ M[:3, :3].T + M[:3, 3]
    nr = np.array([c.vector for c in me.corner_normals]) @ R.T
    uv = np.array([d.uv for d in me.uv_layers[0].data])
    mat = o.material_slots[0].material.name
    part = classify(co.min(0), co.max(0), mat)
    for t in me.loop_triangles:
        P.append(co[list(t.vertices)]); N.append(nr[list(t.loops)]); U.append(uv[list(t.loops)]); PART.append(part); MAT.append(mat)
P, N, U = np.array(P), np.array(N), np.array(U)
print('SC triangles in', len(P))
U = U.copy(); U[..., 1] = 1 - U[..., 1]                                   # image coordinates, y down
isL = np.array([m in ('Fa18_L', 'F15_L', 'F15_L.001') for m in MAT]); U[isL, :, 0] = 1 - U[isL, :, 0]   # the _L images are mirrored copies of _R

# ---------------------------------------------------------------- polygon clipping on corner data (pos, normal, uv)
def split(poly, f):
    """split a polygon (list of 8-vectors) by f(v)>=0; returns inside, outside"""
    d = [f(v) for v in poly]; a, b = [], []
    for i, v in enumerate(poly):
        w, dv, dw = poly[(i + 1) % len(poly)], d[i], d[(i + 1) % len(poly)]
        (a if dv >= 0 else b).append(v)
        if (dv >= 0) != (dw >= 0):
            x = v + (w - v) * (dv / (dv - dw)); a.append(x); b.append(x)
    return a, b
def cut(poly, fs):
    """inside = satisfies every f; returns inside polygon and the outside pieces"""
    rest = []
    for f in fs:
        poly, out = split(poly, f)
        if len(out) > 2: rest.append(out)
        if len(poly) < 3: return None, rest
    return poly, rest
def fan(poly): return [np.array([poly[0], poly[i], poly[i + 1]]) for i in range(1, len(poly) - 1)]

# lettering blocks in image pixels: centre, flip axis a, other axis b, half sizes along a and b
DECALS = [((3434 - 0, 503), (1, 0), (.9, 1), 40, 64), ((3255, 422), (1, 0), (0, 1), 22, 17), ((3505, 652), (1, 0), (0, 1), 38, 14.5),
          ((1168, 337), (1, .05), (0, 1), 47, 15.5), ((2242, 402), (1, 0), (0, 1), 86, 14), ((1053, 1645), (0, 1), (1, 0), 42, 32), ((1891, 1209), (1, 0), (0, 1), 95, 14)]
T8 = [np.concatenate([P[i], N[i], U[i] * (TW, TH)], 1) for i in range(len(P))]
tris = list(zip(T8, PART, MAT)); nflip = 0
for (c, a, b, A, B) in DECALS:
    Mi = np.linalg.inv(np.array([a, b], float).T); c = np.array(c, float); new = []
    ab = lambda v, Mi=Mi, c=c: Mi @ (v[6:8] - c)
    fs = [lambda v: A - ab(v)[0], lambda v: A + ab(v)[0], lambda v: B - ab(v)[1], lambda v: B + ab(v)[1]]
    for t, p, m in tris:
        q = np.array([ab(v) for v in t])
        if (t[:, 1].mean() > 0) != (m == 'Fa18_L' and p == 'tail') or not m.startswith('Fa18_') or m == 'Fa18_engine' or q[:, 0].min() > A or q[:, 0].max() < -A or q[:, 1].min() > B or q[:, 1].max() < -B:
            new.append((t, p, m)); continue
        ins, rest = cut(list(t), fs)
        for r in rest: new += [(k, p, m) for k in fan(r)]
        if ins:
            nflip += 1; o = []
            for v in ins:
                al, be = ab(v); v = v.copy(); v[6:8] = c - al * np.array(a) + be * np.array(b); o.append(v)
            new += [(k, p, m) for k in fan(o)]
    tris = new
print('SC lettering pieces flipped', nflip)

# ailerons: cut out along the painted hinge line, both wings, upper and lower skin
hx = lambda y: -4.434 - .17 * abs(y); Y1, Y2 = 3.52, 4.36; new = []; az = {'L': [], 'R': []}
for t, p, m in tris:
    if p not in ('wingL', 'wingR') or not (m.startswith('Fa18_') or m == 'Material.001') or t[:, 2].min() < .15 or t[:, 0].min() > -4.9 or abs(t[:, 1]).max() < Y1 or abs(t[:, 1]).min() > Y2:
        new.append((t, p, m)); continue
    ins, rest = cut(list(t), [lambda v: hx(v[1]) - v[0], lambda v: abs(v[1]) - Y1, lambda v: Y2 - abs(v[1])])
    for r in rest: new += [(k, p, m) for k in fan(r)]
    if ins:
        s = p[-1]; new += [(k, 'ail' + s, m) for k in fan(ins)]
        az[s] += [v[2] for v in ins if abs(v[0] - hx(v[1])) < .01]
tris = new
# close the hinge gap with a round nose on the aileron and a matching wall on the wing
for s, sg in (('L', 1), ('R', -1)):
    z0, z1 = min(az[s]), max(az[s]); zc, r = (z0 + z1) / 2, (z1 - z0) / 2 * .8
    print('SC aileron', s, 'hinge z', round(zc, 3), 'half thickness', round(r, 3))
    for i in range(10):
        q = [np.pi * k / 10 - np.pi / 2 for k in (i, i + 1)]
        ring = lambda y, a: np.array([hx(y) + np.cos(a) * r, y * sg, zc + np.sin(a) * r, np.cos(a), 0, np.sin(a), 0, 0])
        A_, B_, C_, D_ = ring(Y1, q[0]), ring(Y2, q[0]), ring(Y2, q[1]), ring(Y1, q[1])
        for k in ([A_, B_, C_], [A_, C_, D_]): tris.append((np.array(k), 'ail' + s, 'Base_paint'))
    az[s] = zc
T = [t for t, _, _ in tris]; PART = [p for _, p, _ in tris]; MAT = [m for _, _, m in tris]
T = np.array(T)
area = np.linalg.norm(np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]), axis=1); ok = area > 1e-9
T = T[ok]; PART = np.array(PART)[ok]; MAT = np.array(MAT)[ok]
print('SC triangles out', len(T), {p: int((PART == p).sum()) for p in sorted(set(PART))})

# ---------------------------------------------------------------- make every face point outwards
from mathutils.bvhtree import BVHTree
from mathutils import Vector
sol = PART != 'glass'
flat_v = T[sol][:, :, :3].reshape(-1, 3); tree = BVHTree.FromPolygons(flat_v.tolist(), np.arange(len(flat_v)).reshape(-1, 3).tolist())
fn = np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
cn = T[:, :, 3:6].mean(1); w = (fn * cn).sum(1) < 0
T[w] = T[w][:, ::-1]; fn[w] *= -1                                          # winding follows the stored normals first
rng = np.random.default_rng(1); D = rng.normal(size=(8, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); turned = 0
for i in range(len(T)):
    c = T[i, :, :3].mean(0); n = fn[i]; free = [0, 0]
    for d in D:
        k = d @ n; d = d if k > 0 else -d
        if abs(k) < .15: continue
        for j, sg in enumerate((1, -1)):
            free[j] += tree.ray_cast(Vector(c + n * sg * .004), Vector(d * sg), 4.)[0] is None
    if free[1] > free[0] + 1: T[i] = T[i][::-1]; T[i, :, 3:6] *= -1; turned += 1
print('SC faces turned outwards', int(w.sum()), '+', turned)

# ---------------------------------------------------------------- one atlas for everything
AW, AH = 4096, 3072
def load(name):
    im = bpy.data.images.load(os.path.join(SRC, 'textures', name)); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1, :, :3].copy()   # sRGB values, y down
atlas = np.full((AH, AW, 3), .5, np.float32); rough = np.full((AH, AW), .55, np.float32); metal = np.zeros((AH, AW), np.float32)
def shrink(a, k): h, w = a.shape[:2]; return a.reshape(h // k, k, w // k, k, 3).mean((1, 3))
atlas[:2048] = load('Fa18_R_diffuse.jpeg'); rough[:2048] = .46; metal[:2048] = .12
f15 = load('F15_R.001_diffuse.jpeg'); atlas[2048:3072, :2048] = shrink(f15, 2); rough[2048:3072, :2048] = .42; metal[2048:3072, :2048] = .15
engx = slice(int(.09 * 2048), int(.155 * 2048)); engy = slice(2048 + int(.47 * 1024), 2048 + int(.62 * 1024)); rough[engy, engx] = .38; metal[engy, engx] = .85
scr = load('screen.001_diffuse.jpeg'); atlas[2048:2304, 2048:3072] = scr; rough[2048:2304, 2048:3072] = .25
srgb = lambda c: np.where(np.array(c) <= .0031308, np.array(c) * 12.92, 1.055 * np.clip(np.array(c), 1e-6, None) ** (1 / 2.4) - .055)
FIX = {'Base_paint': (.42, .45, .49), 'Material.001': (.36, .39, .43), 'Material.002': (.36, .39, .43), 'Material.005': (.02, .02, .02), 'Material.006': (.72, .73, .74), 'Material.008': (.012, .012, .012),
       'white_mat': (.72, .73, .74), 'white_mat.001': (.72, .73, .74), 'Nato_black': (.02, .02, .022), 'Glowing_green.001': (.1, .8, .25), 'glass': (.05, .055, .055), 'material_0': (.40, .43, .47), 'Whitish_grey.001': (.10, .10, .105)}
SW = {}; names = sorted(set(MAT))
for i, m in enumerate(names):
    x, y = 2048 + (i % 32) * 32, 2560 + (i // 32) * 32
    if x >= AW: raise SystemExit('swatch overflow')
    atlas[y:y + 32, x:x + 32] = srgb(FIX.get(m, flat.get(m, (.5, .5, .5))))
    dark = max(FIX.get(m, flat.get(m, (.5,) * 3))) < .15; rough[y:y + 32, x:x + 32] = .75 if dark else .42; metal[y:y + 32, x:x + 32] = .7 if m == 'engine_color' else .1
    SW[m] = ((x + 16) / AW, (y + 16) / AH)
UV = np.empty((len(T), 3, 2))
for m in names:
    k = MAT == m; u = T[k][:, :, 6:8]
    if m in ('Fa18_L', 'Fa18_R'): UV[k] = u / (AW, AH)
    elif m in ('F15_L', 'F15_R', 'F15_L.001', 'F15_R.001', 'Fa18_engine'): UV[k] = (u / (TW, TH) * (2048, 1024) + (0, 2048)) / (AW, AH)
    elif m == 'screen.001': UV[k] = (u / (TW, TH) * (1024, 256) + (2048, 2048)) / (AW, AH)
    else: UV[k] = SW[m]

# bump from the fine detail of the painting (panel lines and rivets), smooth areas stay flat
lum = shrink(atlas, 2) @ np.array([.3, .59, .11], np.float32)
def blur(a, r):
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([np.repeat(np.take(a, [0], ax), r + 1, ax), a, np.repeat(np.take(a, [-1], ax), r, ax)], ax), ax, dtype=np.float64)
        n = a.shape[ax]; a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)
    return a
hp = np.clip(lum - blur(blur(lum, 5), 5), -.09, .03); bump = np.clip(.75 + hp * 2.4, 0, 1)
wear = blur(np.random.default_rng(4).random(lum.shape).astype(np.float32), 9); wear = (wear - wear.mean()) / (wear.std() + 1e-6) * .035
orm = np.stack([bump, np.clip(rough[::2, ::2] + wear, .05, 1), metal[::2, ::2]], -1)

def save(a, path, q):
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, w, 4), np.float32); px[..., :3] = np.clip(a if a.ndim == 3 else a[..., None], 0, 1); im.pixels.foreach_set(px[::-1].ravel())
    im.filepath_raw = path; im.file_format = 'WEBP'; im.save(quality=q); return path
fcol = save(atlas, os.path.join(WORK, 'f18_col.webp'), 84); form = save(orm, os.path.join(WORK, 'f18_orm.webp'), 80)

# ---------------------------------------------------------------- bake ambient occlusion with Cycles
key = np.round(T[:, :, :3].reshape(-1, 3) * 5000).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
verts = T[:, :, :3].reshape(-1, 3)[first]; solid = PART != 'glass'; idx = inv.reshape(-1, 3)
good = solid & (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
me = bpy.data.meshes.new('ao'); me.from_pydata(verts.tolist(), [], idx[good].tolist()); me.uv_layers.new(name='AO'); ob = bpy.data.objects.new('ao', me)
for o in list(bpy.data.objects):
    if o is not ob: bpy.data.objects.remove(o)
S = bpy.context.scene; S.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0012, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new('AO', AO_SIZE, AO_SIZE, float_buffer=False); img.colorspace_settings.name = 'Non-Color'
mt = bpy.data.materials.new('ao'); mt.use_nodes = True; nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = img; mt.node_tree.nodes.active = nd; me.materials.append(mt)
me.normals_split_custom_set(T[good][:, :, 3:6].reshape(-1, 3).tolist())
S.render.engine = 'CYCLES'; S.cycles.samples = 128
w = bpy.data.worlds.new('w'); S.world = w; w.light_settings.distance = 2.5
S.cycles.device = 'CPU'
S.render.bake.margin = 6; bpy.ops.object.bake(type='AO')
ao = np.empty(AO_SIZE * AO_SIZE * 4, np.float32); img.pixels.foreach_get(ao); ao = .28 + .72 * ao.reshape(AO_SIZE, AO_SIZE, 4)[::-1, :, 0]        # never fully black: some light always bounces in
fao = save(ao, os.path.join(WORK, 'f18_ao.webp'), 82)
UV2 = np.zeros((len(T), 3, 2)); l2 = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['AO'].data.foreach_get('uv', l2); l2 = l2.reshape(-1, 3, 2); l2[..., 1] = 1 - l2[..., 1]; UV2[good] = l2

# ---------------------------------------------------------------- to game space and out
def game(p): return np.stack([-p[..., 1] * SCALE, (p[..., 2] - Z0) * SCALE, -(p[..., 0] - X0) * SCALE], -1)
G = game(T[:, :, :3]); GN = np.stack([-T[:, :, 4], T[:, :, 5], -T[:, :, 3]], -1); GN /= np.linalg.norm(GN, axis=-1, keepdims=True) + 1e-9
piv = {}
for s, sg in (('L', 1), ('R', -1)):
    ym = (Y1 + Y2) / 2; piv['ail' + s] = game(np.array([hx(ym), ym * sg, az[s]])); piv['stab' + s] = game(np.array([-8.3, 1.0 * sg, .39]))
    for k in ('misTip', 'misWing'): g = G[PART == k + s].reshape(-1, 3); piv[k + s] = (g.min(0) + g.max(0)) / 2
blob = b''; parts = {}; QS = 10.
for p in sorted(set(PART)):
    k = PART == p; o = piv.get(p, np.zeros(3)); g = (G[k] - o).reshape(-1, 3)
    c = np.concatenate([np.round(g / QS * 32767), np.round(GN[k].reshape(-1, 3) * 127), np.round(np.clip(UV[k], 0, 1).reshape(-1, 2) * 65535), np.round(np.clip(UV2[k], 0, 1).reshape(-1, 2) * 65535)], 1).astype(np.int32)
    uq, ix = np.unique(c, axis=0, return_inverse=True); ix = ix.ravel(); n = len(uq); wide = n > 65535
    parts[p] = dict(n=n, i=len(ix), w=int(wide), at=len(blob), o=[round(float(v), 4) for v in o])
    for a, t in ((uq[:, 0:3], '<i2'), (uq[:, 6:8], '<u2'), (uq[:, 8:10], '<u2'), (ix, '<u4' if wide else '<u2'), (uq[:, 3:6], 'i1')): blob += a.astype(t).tobytes()
    blob += b'\0' * (-len(blob) % 4)
b64 = lambda b: base64.b64encode(b).decode()
url = lambda f: 'data:image/webp;base64,' + b64(open(f, 'rb').read())
with open(OUT, 'w') as f:
    f.write('/* F/A-18E/F Super Hornet by andertan (sketchfab.com/andertan), CC BY 4.0, changed: re-textured into one atlas, lettering corrected, split into parts, shading baked.\n   Built by tools/blender/build_f18.py */\n')
    f.write('(window.SCA=window.SCA||{}).f18=' + json.dumps(dict(q=QS, parts=parts, hinge=round(float(np.arctan(.17)), 4))) [:-1] + ',"bin":"' + b64(blob) + '","col":"' + url(fcol) + '","orm":"' + url(form) + '","ao":"' + url(fao) + '"};\n')
print('SC wrote', OUT, os.path.getsize(OUT) // 1024, 'KB; textures KB', [os.path.getsize(f) // 1024 for f in (fcol, form, fao)], 'geometry KB', len(blob) // 1024)
print('SC parts', json.dumps(parts)); print('SC bounds', G.reshape(-1, 3).min(0).round(2), G.reshape(-1, 3).max(0).round(2))
