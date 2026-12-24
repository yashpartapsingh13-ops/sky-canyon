"""Turn the downloaded whale, boats, balloons and gulls into game pieces, then run pack_life.py.
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_life.py -- [whale sailboat fisher balloon1 balloon2 balloon3 gulls]
One texture each: own colours times path-traced shading. The whale keeps the relief of its skin; the gulls become eight poses of one wing beat."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_buildings.py')).read().split("\nfor name in want or")[0])
from mathutils import Vector
#        source, scale, turn, bake size, shading distance, triangles near / far, sharp edges from (radians)
R = {'whale': ('whale', 1, -90, 4096, 1.5, 9000, 900, 1.4), 'sailboat': ('sailboat', .0065, 180, 2048, 1.0, 2532, 500, .6), 'fisher': ('fisher', .0196, 180, 2048, .8, 5200, 600, .6),
     'balloon1': ('balloons', 1, 0, 2048, 2., 12000, 900, 1.0), 'balloon2': ('balloons', 1, 0, 2048, 2., 12000, 900, 1.0), 'balloon3': ('balloons', 1, 0, 2048, 2., 12000, 900, 1.0)}
def gulls():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'gulls', 'scene.gltf')); S = bpy.context.scene; o = bpy.data.objects['Object_29']; F = []
    at = lambda f: (S.frame_set(int(f)), o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())[1]
    # one wing beat lasts from picture 44 to 68; the bird flies in a circle, so every pose is turned back to "straight ahead"
    for f in range(44, 68, 3):
        p = [np.array([list(o.matrix_world @ v.co) for v in at(f + d).vertices]) for d in (-1, 1, 0)]; d = (p[1] - p[0]).mean(0); a = math.atan2(d[0], d[1]); c = p[2] - p[2].mean(0); r = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]); c[:, :2] = c[:, :2] @ r.T; F.append(c * .42)
    F = np.array(F); m = at(44); m.calc_loop_triangles(); li = np.array([t.loops[:] for t in m.loop_triangles]).ravel(); vi = np.array([l.vertex_index for l in m.loops])[li]; uv = np.array([list(l.uv) for l in m.uv_layers.active.data])[li]; uv[:, 1] = 1 - uv[:, 1]
    k = np.concatenate([vi[:, None], np.round(uv * 4096)], 1).astype(int); u, ix = np.unique(k, axis=0, return_inverse=True); ix = ix.ravel(); P = F[:, u[:, 0]]; P = np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1); q = float(np.abs(P).max())
    blob = np.round(P / q * 32767).astype('<i2').tobytes() + np.round(u[:, 1:] / 4096 * 65535).astype('<u2').tobytes() + ix.astype('<u2').tobytes(); open(os.path.join(WORK, 'gulls.bin'), 'wb').write(blob); json.dump(dict(n=len(u), i=len(ix), f=len(F), q=q), open(os.path.join(WORK, 'gulls.json'), 'w'))
    im = [i for i in bpy.data.images if 'baseColor' in i.name][0]; im.scale(256, 256); save(px(im)[..., :3], 'gulls_col.webp', 86); print('SC done gulls', len(u), 'points', len(ix) // 3, 'triangles, span', np.ptp(P[0], 0).round(2).tolist(), flush=True)
for name in want or [*R, 'gulls']:
    if name == 'gulls': gulls(); continue
    t0 = time.time(); src, scale, turn, size, dist, t_near, t_far, sharp = R[name]; ms = load(src); S = bpy.context.scene
    if src == 'balloons':
        v = {'1': '', '2': '.002', '3': '.003'}[name[-1]]; ms = [o for o in ms if o.name.startswith(('Basket_low' + v + '_', 'Balloon_low' + v + '_'))]; 
        for o in [o for o in bpy.data.objects if o.type == 'MESH' and o not in ms]: bpy.data.objects.remove(o)                 # the other balloons would throw shadows on this one
        for o in ms:                                                       # the envelope stays as it is, or its pattern gets torn; the basket needs far less
            if o.name.startswith('Basket'): md = o.modifiers.new('d', 'DECIMATE'); md.ratio = .32; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
    if name == 'whale':                                                    # barnacles and eyes are far too detailed: a few triangles each
        for o in ms:
            if len(o.data.polygons) < 1200: md = o.modifiers.new('d', 'DECIMATE'); md.ratio = .05 if 'Sphere' not in o.name else .25; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = o = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    if name == 'whale': bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')      # the original is turned inside out
    tri(o); c = np.array([v.co for v in o.data.vertices]); lo, hi = c.min(0), c.max(0); print('SC', name, 'raw size', (hi - lo).round(3).tolist(), len(o.data.polygons), 'triangles')
    a = math.radians(turn); r = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]); mid = (lo + hi) / 2
    if name == 'whale': z0 = float(np.median(c[(c[:, 0] > -5) & (c[:, 0] < -1) & (np.abs(c[:, 1]) < 1.3), 2])); mid[0] = -1.5
    else: z0 = 0. if name in ('sailboat', 'fisher') else lo[2]
    c[:, :2] = (c[:, :2] - mid[:2]) @ r.T; c[:, 2] -= z0; c *= scale; o.data.vertices.foreach_set('co', c.ravel()); o.data.update()
    if name == 'sailboat':                                                 # the sails lie twice in the same place, one of them with a piece of black hull on it: one clean white layer instead
        sm = bpy.data.materials.new('sail'); sm.use_nodes = True; sm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.74, .74, .71, 1); o.data.materials.append(sm); bm = bmesh.new(); bm.from_mesh(o.data); seen = set(); kill = []
        for f in bm.faces:
            if f.calc_center_median().z > 1.3 and f.calc_area() > .12:
                k = tuple(sorted(tuple(round(x, 2) for x in v.co) for v in f.verts))
                if k in seen: kill.append(f)
                seen.add(k); f.material_index = len(o.data.materials) - 1
        print('SC sail faces', len(seen), 'double', len(kill)); bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free()
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=sharp); o.data.update()
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[1])
    old = o.data.uv_layers[0].name; nu = o.data.uv_layers.new(name='BAKE'); o.data.uv_layers.active = nu
    for m in o.data.materials:
        nt = m.node_tree; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = old
        for n in list(nt.nodes):
            if n.type == 'NORMAL_MAP': n.uv_map = old
            if n.type == 'TEX_IMAGE' and not n.inputs[0].links: nt.links.new(u.outputs[0], n.inputs[0])
            if n.type == 'BSDF_PRINCIPLED':
                for k in ('Metallic', 'Alpha') + (() if name == 'whale' else ('Normal',)):
                    for l in list(n.inputs[k].links): nt.links.remove(l)
                n.inputs['Metallic'].default_value = 0; n.inputs['Alpha'].default_value = 1
    if src == 'balloons':                                                  # the envelope keeps its own layout, the basket moves into the empty corner of it
        uv = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers[old].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); mi = np.repeat([m_.name.startswith('Basket') for m_ in o.data.materials], 1); b = np.zeros(len(o.data.loops), bool)
        for f in o.data.polygons: b[list(f.loop_indices)] = mi[f.material_index]
        uv[b] = (uv[b] % 1.0001) * .42 + [.57, .42]; o.data.uv_layers['BAKE'].data.foreach_set('uv', uv.ravel()); print('SC basket corners', int(b.sum()), 'of', len(b))
    else: bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.002, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.bake.margin = 6; W = bpy.data.worlds.new('w'); S.world = W; W.light_settings.distance = dist; img = {}
    for kind in ('DIFFUSE', 'AO') + (('NORMAL',) if name == 'whale' else ()):
        im = img[kind] = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials: nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; m.node_tree.nodes.active = nd
        S.cycles.samples = {'DIFFUSE': 1, 'AO': 6, 'NORMAL': 1}[kind]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
        else: bpy.ops.object.bake(type=kind)
        print('SC baked', name, kind, round(time.time() - t0, 1), 's', flush=True)
    half = lambda x: (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4
    save(half(srgb(np.clip(px(img['DIFFUSE'])[..., :3] * (.35 + .65 * px(img['AO'])[..., :1]), 0, 1))), name + '_col.webp', 86); parts = []
    if name == 'whale': save(half(half(px(img['NORMAL'])[..., :3])), 'whale_nrm.webp', 88)
    for k, T in (('body', t_near), ('far', t_far)):
        q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); q.data.uv_layers.remove(q.data.uv_layers[old])
        for near in (.004, .012, .03, .06):
            n = len(q.data.polygons)
            if n <= T * 1.1: break
            bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=near); bm.to_mesh(q.data); bm.free(); n = max(len(q.data.polygons), 1); md = q.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, T / n); bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.modifiers.clear(); q.data = me; me.shade_smooth(); me.set_sharp_from_angle(angle=sharp); tri(q)
        parts.append((k, q))
    d = np.array([v.co for v in o.data.vertices]); emit(parts, name, dict(size=[float(x) for x in np.ptp(d, 0).round(2)], lo=[float(x) for x in d.min(0).round(2)], hi=[float(x) for x in d.max(0).round(2)]))
    for _, q in parts: q.hide_render = True
    # a picture from the side with a line every metre, to find out where the water should be
    cm = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cm); S.collection.objects.link(co); S.camera = co; L = float(np.ptp(d, 0).max()); ce = Vector((d.min(0) + d.max(0)) / 2); cm.type = 'ORTHO'; cm.ortho_scale = L * 1.15; co.location = ce + Vector((L * 2, 0, 0)); co.rotation_euler = (ce - co.location).to_track_quat('-Z', 'Y').to_euler()
    W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .9, 1); S.render.resolution_x, S.render.resolution_y, S.cycles.samples = 640, 640, 8; S.render.filepath = os.path.join(WORK, name + '_check.png'); bpy.ops.render.render(write_still=True); print('SC', name, 'middle', [round(v, 2) for v in ce], 'picture', round(L * 1.15, 2), 'm wide', round(time.time() - t0, 1), 's', flush=True)
