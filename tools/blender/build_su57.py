"""Turn the downloaded Su-57 (assets-src/su57) into the enemy jet: assets/su57.js (same file layout as f18.js)
    /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/build_su57.py
Model credit: andertan, CC BY 4.0 (see assets-src/su57/license.txt)"""
import base64, json, os
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = os.path.join(ROOT, 'assets-src', 'su57'); WORK = os.path.join(ROOT, 'assets-src', 'baked'); OUT = os.path.join(ROOT, 'assets', 'su57.js')
K, X0, Z0 = 6.83, .645, .045                              # scale, and the model point that becomes the origin
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'scene.gltf'))
flat = {}
for m in bpy.data.materials:
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
    if b: flat[m.name] = list(b.inputs['Base Color'].default_value)[:3]; print('SC mat', m.name, [round(v, 2) for v in flat[m.name]], 'alpha', round(b.inputs['Alpha'].default_value, 2))
HULL = ('Su57_L', 'Su57_R', 'Su57_bottom_R', 'Su57_LL'); T, MAT = [], []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    me = o.data; mat = o.material_slots[0].material.name; me.transform(o.matrix_world); o.parent = None; o.matrix_world.identity()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5); bm.to_mesh(me); bm.free()
    if me.has_custom_normals: bpy.context.view_layer.objects.active = o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    n = len(me.polygons); r = .5 if mat in HULL else .3 if n > 1500 else 1
    if r < 1: md = o.modifiers.new('d', 'DECIMATE'); md.ratio = r
    q = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.shade_smooth(); q.set_sharp_from_angle(angle=.7); q.calc_loop_triangles()
    co = np.array([v.co for v in q.vertices]); nr = np.array([c.vector for c in q.corner_normals]); uv = np.array([d.uv for d in q.uv_layers[0].data])
    for t in q.loop_triangles: l = list(t.loops); T.append(np.concatenate([co[list(t.vertices)], nr[l], uv[l]], 1)); MAT.append(mat)
T = np.array(T); MAT = np.array(MAT); ok = np.linalg.norm(np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]), axis=1) > 1e-10; T, MAT = T[ok], MAT[ok]; print('SC triangles', len(T))
# faces outwards
solid = MAT != 'Darkness.001'; fv = T[solid][:, :, :3].reshape(-1, 3); tree = BVHTree.FromPolygons(fv.tolist(), np.arange(len(fv)).reshape(-1, 3).tolist())
fn = np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]); fn /= np.linalg.norm(fn, axis=1, keepdims=True); D = np.random.default_rng(1).normal(size=(8, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); turned = 0
for i in range(len(T)):
    c = T[i, :, :3].mean(0); n = fn[i]; f = [0, 0]
    for d in D:
        k = d @ n; d = d if k > 0 else -d
        if abs(k) < .15: continue
        for j, s in enumerate((1, -1)): f[j] += tree.ray_cast(Vector(c + n * s * .0006), Vector(d * s), .6)[0] is None
    if f[1] > f[0] + 1: T[i] = T[i][::-1]; T[i, :, 3:6] *= -1; turned += 1
print('SC turned', turned)
# atlas
AW, AH = 4096, 2048; atlas = np.full((AH, AW, 3), .5, np.float32); rough = np.full((AH, AW), .5, np.float32); metal = np.full((AH, AW), .1, np.float32)
def load(n): im = bpy.data.images.load(os.path.join(SRC, 'textures', n)); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1, :, :3].copy()
REG = {'Su57_LL': ('Su57_LL_baseColor.jpeg', 0, 0, 2048, 2048), 'Su57_L': ('Su57_L_baseColor.jpeg', 2048, 0, 1024, 1024), 'Su57_bottom_R': ('Su57_bottom_R_baseColor.jpeg', 3072, 0, 1024, 1024), 'Engine_back': ('Engine_back_baseColor.jpeg', 2048, 1024, 1024, 256)}
REG['Su57_R'] = REG['DARKNESS'] = REG['Su57_L']
for f, x, y, w, h in set(REG.values()): atlas[y:y + h, x:x + w] = load(f)
srgb = lambda c: np.where(np.array(c) <= .0031308, np.array(c) * 12.92, 1.055 * np.clip(np.array(c), 1e-6, None) ** (1 / 2.4) - .055)
UV = np.empty((len(T), 3, 2)); u = T[:, :, 6:8].copy(); u[..., 1] = 1 - u[..., 1]
for i, m in enumerate(sorted(set(MAT))):
    k = MAT == m
    if m in REG: _, x, y, w, h = REG[m]; p = np.clip(u[k], 1 / w, 1 - 1 / w); UV[k] = (p * (w, h) + (x, y)) / (AW, AH)
    else:
        x, y = 2048 + i * 32, 1536; c = flat[m]; atlas[y:y + 32, x:x + 32] = srgb(c); UV[k] = ((x + 16) / AW, (y + 16) / AH)
        if m == 'material_0' or max(c) < .1: rough[y:y + 32, x:x + 32] = .7
rough[1024:1280, 2048:3072] = .4; metal[1024:1280, 2048:3072] = .8
def half(a): return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
lum = half(atlas) @ np.array([.3, .59, .11], np.float32); p = np.pad(lum, 3, 'edge'); bl = sum(p[3 + dy:3 + dy + lum.shape[0], 3 + dx:3 + dx + lum.shape[1]] for dy in range(-3, 4) for dx in range(-3, 4)) / 49
orm = np.stack([np.clip(.75 + np.clip(lum - bl, -.09, .03) * 2, 0, 1), rough[::2, ::2], metal[::2, ::2]], -1)
def save(a, f, q):
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; x = np.ones((h, w, 4), np.float32); x[..., :3] = np.clip(a if a.ndim == 3 else a[..., None], 0, 1)
    im.pixels.foreach_set(x[::-1].ravel()); im.filepath_raw = os.path.join(WORK, f); im.file_format = 'WEBP'; im.save(quality=q); return im.filepath_raw
fcol, form = save(atlas, 'su57_col.webp', 82), save(orm, 'su57_orm.webp', 78)
# ambient occlusion
_, first, inv = np.unique(np.round(T[:, :, :3].reshape(-1, 3) * 3e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); idx = inv.reshape(-1, 3); good = solid & (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
me = bpy.data.meshes.new('ao'); me.from_pydata(T[:, :, :3].reshape(-1, 3)[first].tolist(), [], idx[good].tolist()); me.uv_layers.new(name='AO'); ob = bpy.data.objects.new('ao', me)
for o in list(bpy.data.objects):
    if o is not ob: bpy.data.objects.remove(o)
S = bpy.context.scene; S.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0015); bpy.ops.object.mode_set(mode='OBJECT')
N = 1024; img = bpy.data.images.new('AO', N, N); img.colorspace_settings.name = 'Non-Color'; mt = bpy.data.materials.new('ao'); mt.use_nodes = True; nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = img; mt.node_tree.nodes.active = nd; me.materials.append(mt)
me.normals_split_custom_set(T[good][:, :, 3:6].reshape(-1, 3).tolist()); S.render.engine = 'CYCLES'; S.cycles.samples = 96; w = bpy.data.worlds.new('w'); S.world = w; w.light_settings.distance = .37
S.cycles.device = 'CPU'; S.render.bake.margin = 5; bpy.ops.object.bake(type='AO')
a = np.empty(N * N * 4, np.float32); img.pixels.foreach_get(a); fao = save(.3 + .7 * a.reshape(N, N, 4)[::-1, :, 0], 'su57_ao.webp', 80)
UV2 = np.zeros((len(T), 3, 2)); l = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['AO'].data.foreach_get('uv', l); l = l.reshape(-1, 3, 2); l[..., 1] = 1 - l[..., 1]; UV2[good] = l
# to game space, split for break-ups
G = np.stack([T[:, :, 1] * K, (T[:, :, 2] - Z0) * K, (T[:, :, 0] - X0) * K], -1); GN = np.stack([T[:, :, 4], T[:, :, 5], T[:, :, 3]], -1); GN /= np.linalg.norm(GN, axis=-1, keepdims=True) + 1e-9
c = G.mean(1); PART = np.where(MAT == 'Darkness.001', 'glass', np.where((c[:, 2] > 4.3) & (abs(c[:, 0]) > 1.75), 'tail', np.where(c[:, 0] < -2.1, 'wingL', np.where(c[:, 0] > 2.1, 'wingR', 'body'))))
blob = b''; parts = {}; Q = 11.
for p in sorted(set(PART)):
    k = PART == p; x = np.concatenate([np.round(G[k].reshape(-1, 3) / Q * 32767), np.round(GN[k].reshape(-1, 3) * 127), np.round(np.clip(UV[k], 0, 1).reshape(-1, 2) * 65535), np.round(np.clip(UV2[k], 0, 1).reshape(-1, 2) * 65535)], 1).astype(np.int32)
    uq, ix = np.unique(x, axis=0, return_inverse=True); ix = ix.ravel(); n = len(uq); wd = n > 65535; parts[p] = dict(n=n, i=len(ix), w=int(wd), at=len(blob), o=[0, 0, 0])
    for q, t in ((uq[:, 0:3], '<i2'), (uq[:, 6:8], '<u2'), (uq[:, 8:10], '<u2'), (ix, '<u4' if wd else '<u2'), (uq[:, 3:6], 'i1')): blob += q.astype(t).tobytes()
    blob += b'\0' * (-len(blob) % 4)
b64 = lambda b: base64.b64encode(b).decode(); url = lambda f: 'data:image/webp;base64,' + b64(open(f, 'rb').read())
open(OUT, 'w').write('/* Sukhoi Su-57 "Felon" by andertan (sketchfab.com/andertan), CC BY 4.0, changed: simplified, textures packed into one, shading baked.\n   Built by tools/blender/build_su57.py */\n(window.SCA=window.SCA||{}).su57=' + json.dumps(dict(q=Q, parts=parts))[:-1] + ',"bin":"' + b64(blob) + '","col":"' + url(fcol) + '","orm":"' + url(form) + '","ao":"' + url(fao) + '"};\n')
e = T[MAT == 'Complete_darkness'][:, :, :3].reshape(-1, 3); h = e[e[:, 1] > 0]; print('SC engine centre', [round(float(v), 2) for v in ((h[:, 1].min() + h[:, 1].max()) / 2 * K, ((h[:, 2].min() + h[:, 2].max()) / 2 - Z0) * K, (h[:, 0].max() - X0) * K)], 'size', round(float((h[:, 1].max() - h[:, 1].min()) * K), 2))
print('SC wrote', os.path.getsize(OUT) // 1024, 'KB', {p: v['i'] // 3 for p, v in parts.items()}, 'bounds', G.reshape(-1, 3).min(0).round(2), G.reshape(-1, 3).max(0).round(2))
