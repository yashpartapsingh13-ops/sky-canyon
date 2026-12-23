"""Turn the downloaded cars into game pieces: one texture each, with the paint left white and marked in the alpha channel
so the game can give every car its own colour. Then run pack_buildings.py.
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 -P tools/blender/build_cars.py -- [names...]"""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_buildings.py')).read().split("\nfor name in want or")[0])
#        scale, turn so the front faces +y (degrees), paint material
CARS = {'sedan': (1., 90, 'bodymat'), 'saloon': (1., 90, 'bodymat'), 'hatch': (4.05 / 611.5, 180, None), 'lorry': (1.05, 90, 'Bodymat')}
for name in want or CARS:
    t0 = time.time(); scale, turn, paint = CARS[name]; ms = load(name); S = bpy.context.scene
    for o in list(ms):                                                    # seats and dashboard are hidden behind dark glass
        bm = bmesh.new(); bm.from_mesh(o.data); d = [f for f in bm.faces if o.data.materials and 'Interiors' in o.data.materials[f.material_index].name]; bmesh.ops.delete(bm, geom=d, context='FACES'); bm.to_mesh(o.data); n = len(bm.faces); bm.free()
        if not n: bpy.data.objects.remove(o); ms.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = ms[0]; tri(o); c = np.array([v.co for v in o.data.vertices]); lo, hi = c.min(0), c.max(0); a = math.radians(turn); r = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    c[:, :2] = (c[:, :2] - ((lo + hi) / 2)[:2]) @ r.T; c[:, 2] -= lo[2]; c *= scale; o.data.vertices.foreach_set('co', c.ravel())
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=.6); o.data.update()
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[1])
    old = o.data.uv_layers[0].name; nu = o.data.uv_layers.new(name='BAKE'); o.data.uv_layers.active = nu; maskim = None
    if not paint:                                                         # blue pixels are paint, see-through grey ones are glass
        im = next(n.image for m in o.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'baseColor' in n.image.name); p = px(im); l = p[..., :3] @ np.array([.3, .59, .11], np.float32)
        blue = (p[..., 2] > p[..., 0] * 1.25) & (p[..., 2] > p[..., 1] * 1.08) & (l < .4) & (l > .02); glass = (p[..., 3] < .9) & (np.ptp(p[..., :3], -1) < .06); med = np.median(l[blue]); p[blue, :3] = np.clip(.86 * (l[blue] / med) ** .6, 0, .95)[:, None]; p[glass, :3] = (.10, .12, .13); p[..., 3] = 1
        im.pixels.foreach_set(p[::-1].ravel().copy()); im.update(); maskim = bpy.data.images.new('MASK', p.shape[1], p.shape[0]); maskim.colorspace_settings.name = 'Non-Color'; maskim.pixels.foreach_set(np.repeat(blue[::-1, :, None], 4, 2).astype(np.float32).ravel())
    for m in o.data.materials:
        nt = m.node_tree; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = old
        for n in nt.nodes:
            if n.type == 'TEX_IMAGE' and not n.inputs[0].links: nt.links.new(u.outputs[0], n.inputs[0])
            if n.type == 'BSDF_PRINCIPLED':
                for k in ('Metallic', 'Alpha'):
                    for l in list(n.inputs[k].links): nt.links.remove(l)
                n.inputs['Metallic'].default_value = 0; n.inputs['Alpha'].default_value = 1
                if paint and paint in m.name:
                    for l in list(n.inputs['Base Color'].links): nt.links.remove(l)
                    n.inputs['Base Color'].default_value = (.70, .70, .70, 1)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.002, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.bake.margin = 5; W = bpy.data.worlds.new('w'); S.world = W; W.light_settings.distance = 1.6; size = 1024; img = {}
    g = bpy.data.meshes.new('road'); g.from_pydata([(-6, -6, -.01), (6, -6, -.01), (6, 6, -.01), (-6, 6, -.01)], [], [(0, 1, 2, 3)]); S.collection.objects.link(bpy.data.objects.new('road', g))
    for kind in ('DIFFUSE', 'AO', 'EMIT'):
        im = img[kind] = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials:
            nt = m.node_tree
            if kind == 'EMIT':
                e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1) if paint and paint in m.name else (0, 0, 0, 1)
                if maskim: t = nt.nodes.new('ShaderNodeTexImage'); t.image = maskim; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = old; nt.links.new(u.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], e.inputs[0])
                nt.links.new(e.outputs[0], next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
            nd = nt.nodes.new('ShaderNodeTexImage'); nd.image = im; nt.nodes.active = nd
        S.cycles.samples = 4 if kind != 'AO' else 24
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
        else: bpy.ops.object.bake(type=kind)
    col = px(img['DIFFUSE'])[..., :3]; ao = px(img['AO'])[..., :1]; mk = np.clip(px(img['EMIT'])[..., :1], 0, 1); res = np.concatenate([srgb(np.clip(col * (.30 + .70 * ao), 0, 1)), .5 + .5 * mk], -1)
    res = (res[::2, ::2] + res[1::2, ::2] + res[::2, 1::2] + res[1::2, 1::2]) / 4; save(res, name + '_col.webp', 86, True); parts = []
    for k, T in (('bark0', 3600), ('bark1', 520)):
        q = o.copy(); q.data = o.data.copy(); S.collection.objects.link(q); n = len(q.data.polygons); q.data.uv_layers.remove(q.data.uv_layers[old])
        if n > T:
            bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004); bm.to_mesh(q.data); bm.free(); md = q.modifiers.new('d', 'DECIMATE'); md.ratio = T / n; bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.modifiers.clear(); q.data = me; me.shade_smooth(); me.set_sharp_from_angle(angle=.6); tri(q)
        parts.append((k, q))
    d = np.array([v.co for v in parts[0][1].data.vertices]); emit(parts, name, dict(size=[float(x) for x in np.ptp(d, 0).round(2)])); print('SC', name, 'paint', round(float(mk.mean()), 2), round(time.time() - t0, 1), 's', flush=True)
