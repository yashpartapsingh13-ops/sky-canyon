"""Turn the downloaded trees and boulder into assets/nature.js

    /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/build_trees.py -- pine      (one species, or 'rock')
    python3 tools/blender/pack_nature.py                                                              (joins the pieces)

Per tree: a detailed mesh, a light mesh, path-traced ambient occlusion per vertex, and 24 pictures from around and
above (8 directions x 3 heights, colour with occlusion + surface direction) that stand in for the tree far away.
"""
import json, os, sys, math
import bpy, bmesh
import numpy as np
from mathutils import Vector
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = os.path.join(ROOT, 'assets-src', 'baked'); os.makedirs(WORK, exist_ok=True)
NAME = sys.argv[sys.argv.index('--') + 1]
#        height m, leaf materials, target triangles bark/leaves (near), (middle distance)
CFG = {'pine': (17., ('M_TreeAtlas',), (180, 2600), (60, 620)), 'spruce': (21., ('spruce_branch_1Mat', 'branch06_2Mat'), (700, 2000), (110, 620)),
       'broadleaf': (13., ('ST_BroadLeaf3_LeafsBig_Mat',), (900, 3000), (160, 640)), 'rock': (1., (), (640, 0), (170, 0))}
HT, LEAF, T0, T1 = CFG[NAME]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets-src', NAME, 'scene.gltf'))
S = bpy.context.scene
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    M = o.matrix_world.copy(); o.parent = None; o.matrix_world = M; o.data.transform(M); o.matrix_world.identity(); o.modifiers.clear()
objs = [o for o in bpy.data.objects if o.type == 'MESH']
P = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in objs]); lo, hi = P.min(0), P.max(0)
if NAME == 'rock': c = (lo + hi) / 2; k = 2 / max(hi - lo)
else: low = P[P[:, 2] < lo[2] + (hi[2] - lo[2]) * .03]; c = np.array([*low[:, :2].mean(0), lo[2]]); k = HT / (hi[2] - lo[2])
for o in objs:
    for v in o.data.vertices: v.co = (Vector(v.co) - Vector(c)) * k
def tex(mat, sock):
    n = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); q = [l.from_node for l in n.inputs[sock].links]
    for _ in range(6):
        for x in q:
            if x.type == 'TEX_IMAGE': return x.image
        q = [l.from_node for x in q for i in x.inputs for l in i.links]
def px(im): w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1].copy()
def shrink(a, n):
    while a.shape[1] > n: a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    return a
def save(a, f, q, alpha=False):
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=alpha); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'
    p = np.ones((h, w, 4), np.float32); p[..., :a.shape[2]] = np.clip(a, 0, 1); im.pixels.foreach_set(p[::-1].ravel()); im.filepath_raw = os.path.join(WORK, f); im.file_format = 'WEBP'; im.save(quality=q)
def spread(rgb, al, n=7):
    """push leaf colour out into the see-through parts so distant mip levels do not turn dark or grey"""
    w = (al > .5).astype(np.float32); acc = rgb * w[..., None]; out = rgb.copy(); lv = []
    a, b = acc, w
    for _ in range(n): lv.append((a, b)); a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]); b = b[::2, ::2] + b[1::2, ::2] + b[::2, 1::2] + b[1::2, 1::2]
    fill = np.zeros_like(a) + a.sum((0, 1)) / max(b.sum(), 1)
    for a, b in reversed(lv): fill = np.repeat(np.repeat(fill, 2, 0), 2, 1); m = np.clip(b, 0, 1)[..., None]; fill = np.where(b[..., None] > 0, a / np.maximum(b, 1e-6)[..., None], fill)
    return np.where(w[..., None] > 0, rgb, fill)

# ---------------------------------------------------------------- textures (leaf materials are placed side by side)
mats = {m.name: m for m in bpy.data.materials if m.node_tree}
leafm = [m for m in LEAF if m in mats]; barkm = next(m for m in mats if m not in LEAF and any(o.material_slots[0].material.name == m for o in objs))
bark = shrink(px(tex(mats[barkm], 'Base Color')), 1024 if NAME == 'rock' else 512)[..., :3]; bn = shrink(px(tex(mats[barkm], 'Normal')), 1024 if NAME == 'rock' else 512)[..., :3]
save(bark, NAME + '_bark.webp', 80); save(bn, NAME + '_barkn.webp', 82)
if leafm:
    L = []
    for m in leafm:
        a = shrink(px(tex(mats[m], 'Base Color')), 1024); rgb = spread(a[..., :3], a[..., 3]); L.append(np.concatenate([rgb, a[..., 3:]], -1))
    save(np.concatenate(L, 1), NAME + '_leaf.webp', 80, True); print('SC leaf texture', np.concatenate(L, 1).shape, 'cover', [round(float(x[..., 3].mean()), 2) for x in L])

# ---------------------------------------------------------------- group into bark / leaf objects, fold leaf UVs into the joined texture
def join(sel, n):
    bpy.ops.object.select_all(action='DESELECT')
    for o in sel: o.select_set(True)
    bpy.context.view_layer.objects.active = sel[0]
    if len(sel) > 1: bpy.ops.object.join()
    o = sel[0]; o.name = n; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
for o in objs:
    m = o.material_slots[0].material.name
    if m in leafm and len(leafm) > 1:
        i = leafm.index(m)
        for d in o.data.uv_layers[0].data: d.uv = ((i + min(max(d.uv[0], 0), 1)) / len(leafm), d.uv[1])
    o.data.uv_layers[0].name = 'UV'
B = join([o for o in objs if o.material_slots[0].material.name not in leafm], 'bark'); F = join([o for o in objs if o.material_slots[0].material.name in leafm], 'leaf') if leafm else None

S.render.engine = 'CYCLES'; S.cycles.use_denoising = False
S.cycles.device = 'CPU'; W = bpy.data.worlds.new('w'); S.world = W; W.light_settings.distance = 5. if NAME != 'rock' else .7

def reduce(o, n, name):
    q = o.copy(); q.data = o.data.copy(); q.name = name; S.collection.objects.link(q); t = len(q.data.polygons)
    if t > n:
        bm = bmesh.new(); bm.from_mesh(q.data); bm.verts.ensure_lookup_table()
        seen = set(); isl = []
        for v in bm.verts:
            if v.index in seen: continue
            st = [v]; seen.add(v.index); g = []
            while st:
                x = st.pop(); g.append(x)
                for e in x.link_edges:
                    y = e.other_vert(x)
                    if y.index not in seen: seen.add(y.index); st.append(y)
            isl.append(g)
        if name.startswith('leaf') and len(isl) > 60 and t / len(isl) < 14:           # many small cards: keep some and enlarge them
            f = min(1, n / t); rng = np.random.default_rng(5); rng.shuffle(isl); keep = int(len(isl) * f)
            for g in isl[:keep]:
                m = sum((v.co for v in g), Vector()) / len(g); s = min(1.75, f ** -.42)
                for v in g: v.co = m + (v.co - m) * s
            bmesh.ops.delete(bm, geom=[v for g in isl[keep:] for v in g], context='VERTS'); bm.to_mesh(q.data)
        else:
            md = q.modifiers.new('d', 'DECIMATE'); md.ratio = n / t; bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.modifiers.clear(); q.data = me
        bm.free()
    print('SC', name, t, '->', len(q.data.polygons)); return q
parts = {}
for lod, T in (('0', T0), ('1', T1)):
    parts['bark' + lod] = reduce(B, T[0], 'bark' + lod)
    if F: parts['leaf' + lod] = reduce(F, T[1], 'leaf' + lod)

# ---------------------------------------------------------------- ambient occlusion per corner, each detail level on its own
allo = list(parts.values()) + [B] + ([F] if F else [])
for lod in '01':
    grp = [parts[k] for k in parts if k.endswith(lod)]
    for o in allo: o.hide_render = o not in grp
    for o in grp:
        a = o.data.color_attributes.new('AO', 'BYTE_COLOR', 'CORNER'); o.data.color_attributes.active_color = a
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        S.cycles.samples = 32; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
blob = b''; out = {}
for k, o in parts.items():
    me = o.data; n = len(me.loops); vi = np.empty(n, np.int64); me.loops.foreach_get('vertex_index', vi)
    co = np.array([v.co for v in me.vertices])[vi]; nr = np.array([c.vector for c in me.corner_normals]); uv = np.empty(n * 2, np.float32); me.uv_layers['UV'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]
    ao = np.array([d.color_srgb[0] for d in me.color_attributes['AO'].data])
    if k.startswith('leaf'):                                                          # soft, rounded shading for the crown
        z0, z1 = co[:, 2].min(), co[:, 2].max(); r = np.hypot(co[:, 0], co[:, 1]); q = np.stack([co[:, 0], co[:, 1], (.55 * r + .4) if NAME != 'broadleaf' else (co[:, 2] - (z0 * .62 + z1 * .38)) * .8], 1)
        q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-6; s = np.sign((nr * q).sum(1, keepdims=True)); s[s == 0] = 1; nr = q * .8 + nr * s * .2
    nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
    G = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); GN = np.stack([nr[:, 0], nr[:, 2], -nr[:, 1]], 1); u0 = uv.min(0); us = np.maximum(uv.max(0) - u0, 1e-6); qs = float(np.abs(G).max())
    c = np.concatenate([np.round(G / qs * 32767), np.round((uv - u0) / us * 65535), np.round(GN * 127), np.round(np.clip(ao, 0, 1)[:, None] * 255)], 1).astype(np.int32)
    uq, ix = np.unique(c, axis=0, return_inverse=True); ix = ix.ravel(); assert len(uq) < 65536
    out[k] = dict(n=len(uq), i=len(ix), at=len(blob), q=qs, u0=[float(x) for x in u0], us=[float(x) for x in us])
    for a, t in ((uq[:, :3], '<i2'), (uq[:, 3:5], '<u2'), (ix, '<u2'), (uq[:, 5:8], 'i1'), (uq[:, 8], 'u1')): blob += a.astype(t).tobytes()
    blob += b'\0' * (-len(blob) % 4)
meta = dict(parts=out)

# ---------------------------------------------------------------- pictures for far away
if F:
    for o in allo: o.hide_render = o not in (B, F)
    co = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in (B, F)]); cz = (co[:, 2].min() + co[:, 2].max()) / 2; R = float(np.sqrt(co[:, 0] ** 2 + co[:, 1] ** 2 + (co[:, 2] - cz) ** 2).max()); meta.update(cy=float(cz), r=R)
    N = 192; S.render.resolution_x = S.render.resolution_y = N; S.render.film_transparent = True; S.cycles.samples = 20; S.render.use_persistent_data = True; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.cycles.transparent_max_bounces = 24; S.cycles.max_bounces = 2; W.light_settings.distance = 6.
    cd = bpy.data.cameras.new('c'); co_ = bpy.data.objects.new('c', cd); S.collection.objects.link(co_); S.camera = co_; cd.type = 'ORTHO'; cd.ortho_scale = 2 * R; cd.clip_end = 500
    def setup(kind):
        for name in [barkm] + leafm:
            m = mats[name]; nt = m.node_tree; o = nt.nodes['SC_OUT'] if 'SC_OUT' in nt.nodes else None
            if o is None:
                img = nt.nodes.new('ShaderNodeTexImage'); img.name = 'SC_T'; img.image = tex(m, 'Base Color'); o = nt.nodes.new('ShaderNodeOutputMaterial'); o.name = 'SC_OUT'; o.is_active_output = True
                uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UV'
                if name in leafm and len(leafm) > 1:                                  # undo the side-by-side layout for the original pictures
                    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (len(leafm), 1, 1); mp.inputs['Location'].default_value = (-leafm.index(name), 0, 0); nt.links.new(uvn.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], img.inputs[0])
                else: nt.links.new(uvn.outputs[0], img.inputs[0])
            img = nt.nodes['SC_T']
            for n in ('SC_E', 'SC_A', 'SC_X', 'SC_M', 'SC_TR', 'SC_G'):
                if n in nt.nodes: nt.nodes.remove(nt.nodes[n])
            em = nt.nodes.new('ShaderNodeEmission'); em.name = 'SC_E'
            if kind == 'col':
                ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.name = 'SC_A'; ao.samples = 8; ao.inputs['Distance'].default_value = 5.; x = nt.nodes.new('ShaderNodeMix'); x.name = 'SC_X'; x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = .8
                nt.links.new(img.outputs['Color'], x.inputs[6]); nt.links.new(ao.outputs['Color'], x.inputs[7]); nt.links.new(x.outputs[2], em.inputs[0])
            else:
                g = nt.nodes.new('ShaderNodeNewGeometry'); g.name = 'SC_G'; x = nt.nodes.new('ShaderNodeVectorMath'); x.name = 'SC_X'; x.operation = 'MULTIPLY_ADD'; x.inputs[1].default_value = (.5,) * 3; x.inputs[2].default_value = (.5,) * 3
                nt.links.new(g.outputs['Normal'], x.inputs[0]); nt.links.new(x.outputs[0], em.inputs[0])
            if name in leafm:
                tr = nt.nodes.new('ShaderNodeBsdfTransparent'); tr.name = 'SC_TR'; mx = nt.nodes.new('ShaderNodeMixShader'); mx.name = 'SC_M'; nt.links.new(img.outputs['Alpha'], mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs[0])
            else: nt.links.new(em.outputs[0], o.inputs[0])
    EL = [4, 36, 70]; sheets = {}
    for kind in ('col', 'nrm'):
        setup(kind); A = np.zeros((3 * N, 8 * N, 4), np.float32)
        for j, el in enumerate(EL):
            for i in range(8):
                az = i / 8 * 2 * math.pi; d = Vector((math.cos(az) * math.cos(math.radians(el)), math.sin(az) * math.cos(math.radians(el)), math.sin(math.radians(el))))
                co_.location = Vector((0, 0, cz)) + d * 150; co_.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); f = os.path.join(WORK, f'_{NAME}.png'); S.render.filepath = f; bpy.ops.render.render(write_still=True)
                im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'STRAIGHT'; A[j * N:(j + 1) * N, i * N:(i + 1) * N] = px(im); bpy.data.images.remove(im)
        sheets[kind] = A
    os.remove(os.path.join(WORK, f'_{NAME}.png'))
    C, Q = sheets['col'], sheets['nrm']; al = C[..., 3]
    srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 1e-6, 1) ** (1 / 2.4) - .055)
    n = Q[..., :3] * 2 - 1; n = np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1)       # game axes
    yy, xx = np.mgrid[0:N, 0:N]; 
    for j, el in enumerate(EL):                                                        # round off the crown so far trees shade like near ones
        for i in range(8):
            az = i / 8 * 2 * math.pi; e = math.radians(el); d = np.array([math.cos(az) * math.cos(e), math.sin(e), -math.sin(az) * math.cos(e)]); rt = np.cross([0, 1, 0], d); rt /= np.linalg.norm(rt); up = np.cross(d, rt)
            u, v = (xx + .5) / N * 2 - 1, 1 - (yy + .5) / N * 2; w = np.sqrt(np.clip(1 - (u * 1.9) ** 2 - (v * .6) ** 2, .05, 1)); q = rt * (u * 1.9)[..., None] + up * (v * .6)[..., None] + d * w[..., None] + np.array([0, .35, 0]); q /= np.linalg.norm(q, axis=-1, keepdims=True)
            sl = (slice(j * N, (j + 1) * N), slice(i * N, (i + 1) * N)); m = n[sl]; f = np.sign((m * d).sum(-1, keepdims=True)); f[f == 0] = 1; r = q * .7 + m * f * .3; n[sl] = r / (np.linalg.norm(r, axis=-1, keepdims=True) + 1e-6)
    save(np.concatenate([spread(srgb(C[..., :3]), al, 5), al[..., None]], -1), NAME + '_far.webp', 82, True); save(spread(n * .5 + .5, al, 5), NAME + '_farn.webp', 80)
    print('SC pictures: cover', round(float((al > .5).mean()), 3), 'radius', round(R, 2), 'centre', round(cz, 2), 'mean colour', (srgb(C[..., :3])[al > .5]).mean(0).round(3))
open(os.path.join(WORK, NAME + '.bin'), 'wb').write(blob); json.dump(meta, open(os.path.join(WORK, NAME + '.json'), 'w'))
print('SC done', NAME, len(blob) // 1024, 'KB', {k: v['i'] // 3 for k, v in out.items()})
