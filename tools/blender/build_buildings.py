"""Turn the downloaded buildings, truck and grass into game pieces, one after another.
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 -P tools/blender/build_buildings.py -- [names...]
Each model gets one texture: its own colours multiplied by path-traced ambient occlusion. Then run pack_buildings.py."""
import bpy, bmesh, glob, json, math, os, sys, time
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = os.path.join(ROOT, 'assets-src'); WORK = os.path.join(SRC, 'baked')
#          scale, turn (degrees), ground height above the lowest point, texture size, triangles near / far, brightness
CFG = {'chalet': (1.6, 0, .25, 1024, 1995, 700, 1.15), 'cabin': (.0155, 0, .04, 1024, 2200, 420, 1.0), 'barn': (.0667, 0, .15, 1024, 4200, 900, .95), 'chapel': (1.5, 0, .1, 1024, 4200, 900, 1.0),
       'tower': (.55, 0, 0, 2048, 5178, 1500, 1.0), 'hangar': (.62, 90, 1.35, 1024, 8112, 2200, 1.7), 'terminal': (1.6, 0, 1.55, 1024, 9000, 2500, .92), 'truck': (1., 0, 0, 1024, 9000, 1200, 1.0), 'lamp': (-8.5, 0, 0, 512, 608, 300, 1.0)}
# windows that light up at night, as boxes in the original texture (1024 px): (boxes, True = bright panes / False = dark glass)
WIN = {'chalet': ([(256, 520, 328, 574), (255, 652, 328, 742), (836, 588, 918, 660), (836, 784, 918, 858), (560, 876, 618, 948), (805, 350, 840, 396), (160, 568, 196, 614), (425, 440, 482, 488), (355, 786, 396, 838), (332, 855, 370, 898), (748, 880, 780, 922), (740, 172, 864, 240)], True),
       'tower': ([(224, 768, 274, 832), (304, 778, 358, 844), (382, 780, 482, 838), (572, 768, 624, 842), (642, 762, 694, 828), (744, 320, 846, 378), (194, 697, 216, 840), (892, 540, 956, 660), (790, 670, 842, 812), (738, 704, 764, 850), (38, 830, 58, 950)], False)}
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def save(a, f, q, alpha=False):
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=alpha); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; p = np.ones((h, w, 4), np.float32); p[..., :a.shape[2]] = np.clip(a, 0, 1)
    im.pixels.foreach_set(p[::-1].ravel()); im.filepath_raw = os.path.join(WORK, f); im.file_format = 'WEBP'; im.save(quality=q)
def px(im): w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1].copy()
srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 1e-6, None) ** (1 / 2.4) - .055)
def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if name == 'chapel':
        with bpy.data.libraries.load(glob.glob(os.path.join(SRC, 'chapel', '*.blend'))[0]) as (s, d): d.objects = s.objects
        for o in d.objects:
            if o: bpy.context.scene.collection.objects.link(o)
    else: bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name, 'scene.gltf'))
    bpy.context.view_layer.update(); ms = [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons)]
    for o in ms: M = o.matrix_world.copy(); o.data = o.data.copy(); o.parent = None; o.matrix_world.identity(); o.data.transform(M); o.modifiers.clear()
    for o in ms:
        if M.determinant() < 0: o.data.flip_normals()
    return ms
def emit(parts, name, meta):
    blob = b''; out = {}
    for k, o in parts:
        me = o.data; n = len(me.loops); vi = np.empty(n, np.int64); me.loops.foreach_get('vertex_index', vi); co = np.array([v.co for v in me.vertices])[vi]; nr = np.array([c.vector for c in me.corner_normals]); uv = np.empty(n * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]
        if name == 'grass': nr = np.tile([0, 0, 1.], (n, 1)) * .8 + nr * .2
        G = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); GN = np.stack([nr[:, 0], nr[:, 2], -nr[:, 1]], 1); GN /= np.linalg.norm(GN, axis=1, keepdims=True) + 1e-9; qs = float(np.abs(G).max()); u0 = uv.min(0); us = np.maximum(uv.max(0) - u0, 1e-6)
        col = np.clip(G[:, 1] / .35, 0, 1) * .55 + .45 if name == 'grass' else np.ones(n)
        c = np.concatenate([np.round(G / qs * 32767), np.round((uv - u0) / us * 65535), np.round(GN * 127), np.round(col[:, None] * 255)], 1).astype(np.int32); uq, ix = np.unique(c, axis=0, return_inverse=True); ix = ix.ravel(); assert len(uq) < 65536, (k, len(uq))
        out[k] = dict(n=len(uq), i=len(ix), at=len(blob), q=qs, u0=[float(x) for x in u0], us=[float(x) for x in us])
        for a, t in ((uq[:, :3], '<i2'), (uq[:, 3:5], '<u2'), (ix, '<u2'), (uq[:, 5:8], 'i1'), (uq[:, 8], 'u1')): blob += a.astype(t).tobytes()
        blob += b'\0' * (-len(blob) % 4)
    open(os.path.join(WORK, name + '.bin'), 'wb').write(blob); meta['parts'] = out; json.dump(meta, open(os.path.join(WORK, name + '.json'), 'w')); print('SC done', name, {k: v['i'] // 3 for k, v in out.items()}, len(blob) // 1024, 'KB', meta.get('size'), flush=True)
def tri(o): bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()

for name in want or list(CFG) + ['grass']:
    t0 = time.time(); ms = load(name); S = bpy.context.scene
    if name == 'grass':                                                   # a 4 m patch of short and tall tufts, scattered
        tex = {}
        for m in ('Grass_Mat', 'Tall_grass_Mat'):
            im = next(n.image for n in bpy.data.materials[m].node_tree.nodes if n.type == 'TEX_IMAGE' and 'baseColor' in n.image.name); a = px(im)
            while a.shape[0] > 512: a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
            w = a[..., 3:] > .4; mean = (a[..., :3] * w).sum((0, 1)) / w.sum(); a[..., :3] = np.where(w, a[..., :3], mean); tex[m] = a
        save(np.concatenate([tex['Grass_Mat'], tex['Tall_grass_Mat']], 1), 'grass_col.webp', 82, True)
        rng = np.random.default_rng(3); short = [o for o in ms if 'main' in o.name]; tall = [o for o in ms if 'tall' in o.name]; fresh = [o for o in short if 'fresh' in o.name]; made = []
        def put(o, k):
            q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); c = np.array([v.co for v in q.data.vertices]); c[:, :2] -= c[:, :2].mean(0); c[:, 2] -= c[:, 2].min() + .02; a = rng.random() * 6.283; r = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]); c[:, :2] = c[:, :2] @ r.T; c *= k; c[:, :2] += rng.random(2) * 4 - 2
            for v, p in zip(q.data.vertices, c): v.co = p
            i = 0 if o in short else 1
            for d in q.data.uv_layers.active.data: d.uv = ((min(max(d.uv[0], 0), 1) + i) / 2, d.uv[1])
            made.append(q)
        for i in range(46): q = fresh if rng.random() < .68 and fresh else short; put(q[rng.integers(len(q))], 1.2 + rng.random() * .9)
        for i in range(7): put(tall[rng.integers(len(tall))], .5 + rng.random() * .4)
        bpy.ops.object.select_all(action='DESELECT')
        for o in made: o.select_set(True)
        bpy.context.view_layer.objects.active = made[0]; bpy.ops.object.join(); tri(made[0]); emit([('bark0', made[0])], 'grass', {}); continue
    scale, turn, sink, size, t_near, t_far, bright = CFG[name]
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = ms[0]; tri(o); bpy.ops.object.shade_smooth_by_angle(angle=.6) if not o.data.has_custom_normals else None
    c = np.array([v.co for v in o.data.vertices])
    if scale < 0: scale = -scale / np.ptp(c[:, 2])
    lo, hi = np.percentile(c, 1, 0), np.percentile(c, 99, 0); mid = (lo + hi) / 2; a = math.radians(turn); r = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    c[:, :2] = (c[:, :2] - mid[:2]) @ r.T; c[:, 2] -= c[:, 2].min(); c *= scale; c[:, 2] -= sink
    o.data.vertices.foreach_set('co', c.ravel()); 
    if turn and o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear(); bpy.ops.object.shade_smooth_by_angle(angle=.6)
    o.data.update()
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[1])
    old = o.data.uv_layers[0].name; nu = o.data.uv_layers.new(name='BAKE'); o.data.uv_layers.active = nu
    for m in o.data.materials:                                            # the original textures keep using the original UVs
        nt = m.node_tree; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = old
        for n in nt.nodes:
            if n.type == 'TEX_IMAGE' and not n.inputs[0].links: nt.links.new(u.outputs[0], n.inputs[0])
            if n.type == 'BSDF_PRINCIPLED':
                for l in list(n.inputs['Metallic'].links): nt.links.remove(l)
                n.inputs['Metallic'].default_value = 0
                for k in ('Transmission Weight', 'Alpha'):
                    if k in n.inputs and k != 'Alpha': n.inputs[k].default_value = 0
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.002, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.bake.margin = 5; W = bpy.data.worlds.new('w'); S.world = W; W.light_settings.distance = 6.
    img = {}
    for kind in ('DIFFUSE', 'AO'):
        im = img[kind] = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials: nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; m.node_tree.nodes.active = nd
        S.cycles.samples = 4 if kind == 'DIFFUSE' else 40
        if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
        else: bpy.ops.object.bake(type='AO')
    if name in WIN or name in ('terminal', 'lamp'):
        gl = bpy.data.images.new('GLOW', 512, 512, float_buffer=True); gl.colorspace_settings.name = 'Non-Color'; mask = None
        if name in WIN:
            src = next(n.image for m in o.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'baseColor' in n.image.name); a = px(src); q = a.shape[0] / 1024; lum = a[..., :3].mean(-1); mk = np.zeros_like(lum); boxes, bright_ = WIN[name]
            for x0, y0, x1, y1 in boxes: b = (slice(int(y0 * q), int(y1 * q)), slice(int(x0 * q), int(x1 * q))); mk[b] = (lum[b] > .62) if bright_ else (lum[b] < .16)
            mask = bpy.data.images.new('MASK', a.shape[1], a.shape[0]); mask.colorspace_settings.name = 'Non-Color'; mask.pixels.foreach_set(np.repeat(mk[::-1, :, None], 4, 2).astype(np.float32).ravel())
        for m in o.data.materials:
            nt = m.node_tree; em = nt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (0, 0, 0, 1); out_ = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
            if mask: t = nt.nodes.new('ShaderNodeTexImage'); t.image = mask; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = old; nt.links.new(u.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], em.inputs[0])
            elif name == 'terminal' and 'Glass' in m.name: em.inputs[0].default_value = (1, 1, 1, 1)
            elif name == 'lamp':
                t = next((n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image and 'emissive' in n.image.name), None)
                if t: nt.links.new(t.outputs[0], em.inputs[0])
            nt.links.new(em.outputs[0], out_.inputs[0]); nd = nt.nodes.new('ShaderNodeTexImage'); nd.image = gl; nt.nodes.active = nd
        S.cycles.samples = 4; bpy.ops.object.bake(type='EMIT'); g = np.clip(px(gl)[..., :3].max(-1, keepdims=True) * (1.6 if name == 'lamp' else 1), 0, 1); save(np.repeat(g, 3, 2), name + '_glow.webp', 80); print('SC glow', name, round(float((g > .5).mean()), 4), flush=True)
    col = px(img['DIFFUSE'])[..., :3]; ao = px(img['AO'])[..., :1]; res = srgb(np.clip(col * bright * (.32 + .68 * ao), 0, 1)); save(res, name + '_col.webp', 84)
    print('SC baked', name, 'mean', res.mean((0, 1)).round(2), round(time.time() - t0, 1), 's', flush=True); parts = []
    for k, T in (('bark0', t_near), ('bark1', t_far)):
        q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); n = len(q.data.polygons); q.data.uv_layers.remove(q.data.uv_layers[old])
        if n > T:
            bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004); bm.to_mesh(q.data); bm.free(); md = q.modifiers.new('d', 'DECIMATE'); md.ratio = T / n; bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.modifiers.clear(); q.data = me; me.shade_smooth(); me.set_sharp_from_angle(angle=.6); tri(q)
        parts.append((k, q))
    d = np.array([v.co for v in parts[0][1].data.vertices]); emit(parts, name, dict(size=[float(x) for x in np.ptp(d, 0).round(1)]))
