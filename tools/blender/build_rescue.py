"""Turn the downloaded rescue helicopter, parachute and ejection seat into game pieces, then run pack_rescue.py.
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_rescue.py -- [names...]
One texture each: own colours times path-traced shading. The helicopter's two rotors become parts of their own, so they can turn."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_buildings.py')).read().split("\nfor name in want or")[0])
from mathutils import Vector
#        scale, turn, bake size, shading distance, triangles near / far
R = {'seahawk': (.01, 180, 4096, 1.6, 24000, 3000), 'chute': (4.75, 0, 2048, 1.2, 17800, 0), 'seat': (None, 0, 2048, .5, 14900, 0)}
def pieces(o):
    """number of the connected piece every face belongs to, and the box around each piece"""
    c = np.array([v.co for v in o.data.vertices]); _, inv = np.unique(np.round(c / (np.ptp(c, 0).max() * 1e-5)).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); p = list(range(inv.max() + 1))
    def f(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for q in o.data.polygons:
        a = f(inv[q.vertices[0]])
        for i in q.vertices[1:]:
            b = f(inv[i])
            if a != b: p[b] = a
    r = np.array([f(i) for i in inv]); box = {k: (c[r == k].min(0), c[r == k].max(0)) for k in set(r)}; return np.array([r[q.vertices[0]] for q in o.data.polygons]), box
for name in want or R:
    t0 = time.time(); scale, turn, size, dist, t_near, t_far = R[name]; ms = load(name); S = bpy.context.scene
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = ms[0]; tri(o); c = np.array([v.co for v in o.data.vertices]); lo, hi = c.min(0), c.max(0); print('SC', name, 'raw size', (hi - lo).round(3).tolist(), len(o.data.polygons), 'triangles')
    if scale is None: scale = 1.32 / (hi[2] - lo[2])                       # a seat is about 1.3 m high
    a = math.radians(turn); r = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]); mid = np.array([2., -256.5]) if name == 'seahawk' else ((lo + hi) / 2)[:2]      # the helicopter hangs below its main rotor
    c[:, :2] = (c[:, :2] - mid) @ r.T; c[:, 2] -= lo[2]; c *= scale; o.data.vertices.foreach_set('co', c.ravel()); o.data.update()
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=.6 if name != 'chute' else 1.2); o.data.update()
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[1])
    old = o.data.uv_layers[0].name; nu = o.data.uv_layers.new(name='BAKE'); o.data.uv_layers.active = nu
    for m in o.data.materials:
        nt = m.node_tree; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = old
        for n in list(nt.nodes):
            if n.type == 'TEX_IMAGE' and not n.inputs[0].links: nt.links.new(u.outputs[0], n.inputs[0])
            if n.type == 'BSDF_PRINCIPLED':
                for k in ('Metallic', 'Alpha', 'Normal'):
                    for l in list(n.inputs[k].links): nt.links.remove(l)
                n.inputs['Metallic'].default_value = 0; n.inputs['Alpha'].default_value = 1
                if name == 'chute':
                    # a pilot's canopy has panels in four colours, so that searchers can see it: orange, white, sand, green. The cloth keeps the weave and seams of its texture
                    L = nt.nodes.new; ln = nt.links.new; bc = n.inputs['Base Color'].links[0].from_socket; g = L('ShaderNodeNewGeometry'); sp = L('ShaderNodeSeparateXYZ'); ln(g.outputs['Position'], sp.inputs[0]); at = L('ShaderNodeMath'); at.operation = 'ARCTAN2'; ln(sp.outputs[1], at.inputs[0]); ln(sp.outputs[0], at.inputs[1])
                    sc = L('ShaderNodeMath'); sc.operation = 'MULTIPLY_ADD'; sc.inputs[1].default_value = 1 / (2 * math.pi); sc.inputs[2].default_value = .5; ln(at.outputs[0], sc.inputs[0]); cr = L('ShaderNodeValToRGB'); cr.color_ramp.interpolation = 'CONSTANT'; E = cr.color_ramp.elements; COL = [(.78, .16, .03), (.80, .78, .72), (.47, .37, .22), (.10, .17, .07)]
                    E[0].position = 0; E[0].color = (*COL[0], 1); E[1].position = 1 / 8; E[1].color = (*COL[1], 1)
                    for i in range(2, 8): e = E.new(i / 8); e.color = (*COL[i % 4], 1)
                    ln(sc.outputs[0], cr.inputs[0]); bw = L('ShaderNodeRGBToBW'); ln(bc, bw.inputs[0]); mr = L('ShaderNodeMapRange'); mr.inputs[1].default_value = .01; mr.inputs[2].default_value = .09; mr.inputs[3].default_value = .45; mr.inputs[4].default_value = 1.05; ln(bw.outputs[0], mr.inputs[0]); mx = L('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; ln(cr.outputs[0], mx.inputs[0]); ln(mr.outputs[0], mx.inputs[1])
                    zz = L('ShaderNodeMath'); zz.operation = 'GREATER_THAN'; zz.inputs[1].default_value = 5.4; ln(sp.outputs[2], zz.inputs[0]); mi = L('ShaderNodeMix'); mi.data_type = 'RGBA'; ln(zz.outputs[0], mi.inputs[0]); mi.inputs[6].default_value = (.20, .19, .16, 1); ln(mx.outputs[0], mi.inputs[7]); ln(mi.outputs[2], n.inputs['Base Color'])
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0012, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.bake.margin = 5; W = bpy.data.worlds.new('w'); S.world = W; W.light_settings.distance = dist; img = {}
    for kind in ('DIFFUSE', 'AO'):
        im = img[kind] = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials: nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; m.node_tree.nodes.active = nd
        S.cycles.samples = 2 if kind != 'AO' else 10; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
        else: bpy.ops.object.bake(type=kind)
        print('SC baked', name, kind, round(time.time() - t0, 1), 's', flush=True)
    res = srgb(np.clip(px(img['DIFFUSE'])[..., :3] * (.35 + .65 * px(img['AO'])[..., :1]), 0, 1)); res = (res[::2, ::2] + res[1::2, ::2] + res[::2, 1::2] + res[1::2, 1::2]) / 4; save(res, name + '_col.webp', 86); parts = []; piv = {}
    P = {'body': None}
    if name == 'seahawk':
        fp, box = pieces(o); hub = (max(b[0][2] for b in box.values()), ); main = {k for k, b in box.items() if b[0][2] > 3.99 and abs((b[0][1] + b[1][1]) / 2) < 6.2 and (b[1] - b[0]).max() < 9.9 and not (abs((b[0][1] + b[1][1]) / 2) > 4.8 and (b[1] - b[0]).max() < 2)}; tail = {k for k, b in box.items() if b[0][2] > 4.19 and (b[0][1] + b[1][1]) / 2 < -8 and b[0][0] > -.45 and b[1][0] < .5 and k not in main and (b[1][0] - b[0][0]) < .5 and b[0][0] * -1 > .05}
        P = {'rotor': main, 'trotor': tail, 'body': None}; print('SC rotor pieces', len(main), len(tail))
    for k, keep in [(k, v) for k, v in P.items()] + ([('far', None)] if t_far else []):
        q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); q.data.uv_layers.remove(q.data.uv_layers[old]); T = t_far if k == 'far' else t_near
        if name == 'seahawk':
            bm = bmesh.new(); bm.from_mesh(q.data); bm.faces.ensure_lookup_table(); spin = main | tail; bmesh.ops.delete(bm, geom=[f for i, f in enumerate(bm.faces) if (fp[i] not in keep if keep is not None else fp[i] in spin)], context='FACES'); bm.to_mesh(q.data); bm.free()
        for near in (.004, .012, .03, .06):
            n = len(q.data.polygons)
            if n <= T * 1.1: break
            bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=near); bm.to_mesh(q.data); bm.free(); n = max(len(q.data.polygons), 1); md = q.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, T / n); bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.modifiers.clear(); q.data = me; me.shade_smooth(); me.set_sharp_from_angle(angle=.6); tri(q)
        if keep is not None and len(q.data.vertices):
            d = np.array([v.co for v in q.data.vertices]); m = (d.min(0) + d.max(0)) / 2
            if k == 'rotor': m[:2] = 0
            piv[k] = [float(m[0]), float(m[2]), float(-m[1])]
            for v in q.data.vertices: v.co -= Vector(m)
        parts.append((k, q))
    d = np.array([v.co for v in o.data.vertices]); emit(parts, name, dict(size=[float(x) for x in np.ptp(d, 0).round(2)], pivots=piv))
    for _, q in parts: q.hide_render = True
    cm = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cm); S.collection.objects.link(co); S.camera = co; L = float(np.ptp(d, 0).max()); ce = Vector((d.min(0) + d.max(0)) / 2); cm.type = 'ORTHO'; cm.ortho_scale = L * 1.15; co.location = ce + Vector((L * 1.2, L * .8, L * .5)); co.rotation_euler = (ce - co.location).to_track_quat('-Z', 'Y').to_euler()
    W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .9, 1); S.render.resolution_x, S.render.resolution_y, S.cycles.samples = 640, 440, 10; S.render.filepath = os.path.join(WORK, name + '_check.png'); bpy.ops.render.render(write_still=True); print('SC', name, round(time.time() - t0, 1), 's', flush=True)
