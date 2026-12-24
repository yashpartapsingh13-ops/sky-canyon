"""Turn the downloaded military vehicles and the bomber into game pieces: one texture each (colours times path-traced shading),
a near and a far version, and the radar dish as its own part so it can turn. Then run pack_units.py.
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 -P tools/blender/build_units.py -- [names...]"""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_buildings.py')).read().split("\nfor name in want or")[0])
#        scale, turn (degrees), bake size, shading distance, triangles near / far, materials left out (interiors), dish above this height (m)
UNITS = {'ural': (1., 180, 2048, 1.6, 6200, 700, (), None), 'radartruck': (.0102, 180, 2048, 1.6, 9500, 1100, (), 5.0), 'pantsir': (.66, 0, 2048, 1.6, 90000, 9000, (), None),
         'tu22': (.02855, 180, 4096, 3., 15000, 2200, ('Interior', 'Panel', 'Seats', 'Pedals', 'Roll', 'Sides', 'Stick', 'Cockpit', 'Dashboard', 'Misc'), None)}
for name in want or UNITS:
    t0 = time.time(); scale, turn, size, dist, t_near, t_far, drop, cut = UNITS[name]; ms = load(name); S = bpy.context.scene
    for o in list(ms):
        if o.data.materials and o.data.materials[0].name.split('.')[0] in drop: bpy.data.objects.remove(o); ms.remove(o)
    if name == 'pantsir':                                                 # heavy, and one flat colour: simplify each piece before it gets its texture
        for o in ms:                                                      # only the wheels can take it
            if not 4500 < len(o.data.polygons) < 12000 or np.ptp([v.co.z for v in o.data.vertices]) > 2.2: continue
            for l in list(o.data.uv_layers): o.data.uv_layers.remove(l)
            if o.data.has_custom_normals: bpy.context.view_layer.objects.active = o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
            bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.006); bm.to_mesh(o.data); bm.free(); n0 = len(o.data.polygons)
            md = o.modifiers.new('d', 'DECIMATE'); md.ratio = .3; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; me.uv_layers.new(name='UVMap'); print('SC piece', n0, len(me.polygons))
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = ms[0]; tri(o); c = np.array([v.co for v in o.data.vertices]); lo, hi = c.min(0), c.max(0); a = math.radians(turn); r = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    c[:, :2] = (c[:, :2] - ((lo + hi) / 2)[:2]) @ r.T; c[:, 2] -= (lo[2] + hi[2]) / 2 - .25 * (hi[2] - lo[2]) if name == 'tu22' else lo[2]; c *= scale; o.data.vertices.foreach_set('co', c.ravel())
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=.6); o.data.update()
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[1])
    old = o.data.uv_layers[0].name; nu = o.data.uv_layers.new(name='BAKE'); o.data.uv_layers.active = nu
    for m in o.data.materials:
        nt = m.node_tree; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = old
        for n in list(nt.nodes):
            if n.type == 'TEX_IMAGE' and not n.inputs[0].links: nt.links.new(u.outputs[0], n.inputs[0])
            if n.type == 'BSDF_PRINCIPLED':
                for k in ('Metallic', 'Alpha'):
                    for l in list(n.inputs[k].links): nt.links.remove(l)
                n.inputs['Metallic'].default_value = 0
                if 'Glass' in m.name:
                    for l in list(n.inputs['Base Color'].links): nt.links.remove(l)
                    n.inputs['Base Color'].default_value = (.03, .035, .04, 1)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0015, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.bake.margin = 5; W = bpy.data.worlds.new('w'); S.world = W; W.light_settings.distance = dist; img = {}
    if name != 'tu22': g = bpy.data.meshes.new('road'); g.from_pydata([(-9, -9, -.01), (9, -9, -.01), (9, 9, -.01), (-9, 9, -.01)], [], [(0, 1, 2, 3)]); S.collection.objects.link(bpy.data.objects.new('road', g))
    for kind in ('DIFFUSE', 'AO'):
        im = img[kind] = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials: nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; m.node_tree.nodes.active = nd
        S.cycles.samples = 3 if kind != 'AO' else 14; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
        else: bpy.ops.object.bake(type=kind)
    res = srgb(np.clip(px(img['DIFFUSE'])[..., :3] * (.30 + .70 * px(img['AO'])[..., :1]), 0, 1)); res = (res[::2, ::2] + res[1::2, ::2] + res[::2, 1::2] + res[1::2, 1::2]) / 4; save(res, name + '_col.webp', 84); parts = []
    def cutout(q, keep):                                                   # keep only the faces above (True) or below (False) the dish height
        bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median().z > cut) != keep], context='FACES'); bm.to_mesh(q.data); bm.free()
    piv = [0, 0]
    for k, T in (('bark0', t_near), ('bark1', t_far)) + ((('dish', 2600),) if cut else ()) + ((('bark0b', t_near), ('bark0c', t_near)) if name == 'pantsir' else ()):
        q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); q.data.uv_layers.remove(q.data.uv_layers[old])
        if cut and k != 'bark1': cutout(q, k == 'dish')
        n = len(q.data.polygons)
        if name == 'pantsir' and k != 'bark1':                              # too many corners for one 16-bit mesh: cut into three
            bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if ('bark0' if f.calc_center_median().y > 2.4 else 'bark0b' if f.calc_center_median().y > -1.9 else 'bark0c') != k], context='FACES'); bm.to_mesh(q.data); bm.free()
        for near in (.004, .015, .03, .05):                              # some models only simplify once tiny gaps are closed
            n = len(q.data.polygons)
            if n <= T * 1.1: break
            bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=near); bm.to_mesh(q.data); bm.free(); n = max(len(q.data.polygons), 1)
            md = q.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, T / n); bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.modifiers.clear(); q.data = me; me.shade_smooth(); me.set_sharp_from_angle(angle=.6); tri(q)
        if k == 'dish':
            d = np.array([v.co for v in q.data.vertices]); piv = ((d.min(0) + d.max(0)) / 2)[:2].tolist()
            for v in q.data.vertices: v.co.x -= piv[0]; v.co.y -= piv[1]
        parts.append((k, q))
    d = np.array([v.co for v in o.data.vertices]); emit(parts, name, dict(size=[float(x) for x in np.ptp(d, 0).round(2)], pivot=[float(piv[0]), float(-piv[1])]))
    # small picture to check the direction it faces (front should point right)
    for _, q in parts + [('', o)]: q.hide_render = q is not o
    cm = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cm); S.collection.objects.link(co); S.camera = co; L = float(max(d.max(0) - d.min(0))); cm.type = 'ORTHO'; cm.ortho_scale = L * 1.25; from mathutils import Vector
    co.location = (L * 1.2, L * .35, L * .7); co.rotation_euler = (Vector((0, 0, 1)) - co.location).to_track_quat('-Z', 'Y').to_euler(); W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .9, 1)
    S.render.resolution_x, S.render.resolution_y, S.cycles.samples = 560, 340, 12; S.render.filepath = os.path.join(WORK, name + '_check.png'); bpy.ops.render.render(write_still=True); print('SC', name, round(time.time() - t0, 1), 's', flush=True)
