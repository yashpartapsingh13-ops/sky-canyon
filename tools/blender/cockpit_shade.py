# second half of build_cockpit.py: surfaces, lettering, picture from the pilot's eye, baking, export
from mathutils.bvhtree import BVHTree
def lin(h): h = h.lstrip('#'); return [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (0, 2, 4)]
def shade(n, base, rough, metal=0, wear=None, amount=.5, var=.16, bump=.0, bscale=900, spots=.0, coat=0):
    m = mat(n); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; b = next(q for q in N if q.type == 'BSDF_PRINCIPLED'); m['metal'] = metal; m['rough'] = rough
    def node(t, **k): q = N.new('ShaderNode' + t); [setattr(q, a, v) for a, v in k.items()]; return q
    def math_(op, a, b_=None, c=None, clamp=False):
        q = node('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b_, c)):
            if v is None: continue
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: L.new(v, q.inputs[i])
        return q.outputs[0]
    g = node('NewGeometry'); pos = g.outputs['Position']
    def noise(s, d=3, stretch=None):
        q = node('TexNoise'); q.inputs['Scale'].default_value = s; q.inputs['Detail'].default_value = d; v = pos
        if stretch: mp = node('Mapping'); mp.inputs['Scale'].default_value = stretch; mp.inputs['Rotation'].default_value = (.3, .5, .7); L.new(pos, mp.inputs[0]); v = mp.outputs[0]
        L.new(v, q.inputs['Vector']); return q.outputs['Fac'] if 'Fac' in q.outputs else q.outputs[0]
    n1, n2_ = noise(26, 5), noise(210, 3); f = math_('ADD', math_('MULTIPLY', math_('SUBTRACT', n1, .5), var * 2), math_('MULTIPLY', math_('SUBTRACT', n2_, .5), var * .9)); f = math_('ADD', f, 1.)
    col = node('RGB'); col.outputs[0].default_value = (*base, 1); vm = node('VectorMath', operation='SCALE'); L.new(col.outputs[0], vm.inputs[0]); L.new(f, vm.inputs['Scale']); c = vm.outputs[0]; r = math_('ADD', rough, math_('MULTIPLY', math_('SUBTRACT', noise(60, 5), .5), .22))
    # fine scratches and rubbed places
    s1 = noise(60, 2, (1, 22, 1)); sc = math_('MULTIPLY', math_('SUBTRACT', math_('MULTIPLY', s1, 1.), .69, clamp=True), 4., clamp=True); sc = math_('MULTIPLY', sc, math_('GREATER_THAN', noise(9, 2), .50)); mx = node('MixRGB'); L.new(math_('MULTIPLY', sc, .30 if wear else .10), mx.inputs[0]); L.new(c, mx.inputs[1]); mx.inputs[2].default_value = (*(wear or [min(1, v * 1.8 + .02) for v in base]), 1); c = mx.outputs[0]
    be = node('Bevel', samples=6); be.inputs['Radius'].default_value = .0009
    if wear:
        d = node('VectorMath', operation='DOT_PRODUCT'); b2 = node('Bevel', samples=8); b2.inputs['Radius'].default_value = .0017; L.new(b2.outputs[0], d.inputs[0]); L.new(g.outputs['Normal'], d.inputs[1]); e = math_('MULTIPLY', math_('SUBTRACT', 1., d.outputs['Value']), 9., clamp=True)
        e = math_('MULTIPLY', e, math_('MULTIPLY', math_('SUBTRACT', math_('ADD', noise(48, 4), math_('MULTIPLY', noise(420, 2), .35)), .64 - .16 * amount, clamp=True), 7., clamp=True), clamp=True); mw = node('MixRGB'); L.new(math_('MULTIPLY', e, amount, clamp=True), mw.inputs[0]); L.new(c, mw.inputs[1]); mw.inputs[2].default_value = (*wear, 1); c = mw.outputs[0]; r = math_('SUBTRACT', r, math_('MULTIPLY', e, .18))
    nrm = be.outputs[0]
    if bump:
        t = node('TexVoronoi') if n == 'hood' else node('TexNoise'); t.inputs['Scale'].default_value = bscale; L.new(pos, t.inputs['Vector']); bp = node('Bump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .0006; L.new(t.outputs[0], bp.inputs['Height']); L.new(nrm, bp.inputs['Normal']); nrm = bp.outputs[0]
    if n == 'stripe':                                                        # yellow and black danger stripes
        sp = node('SeparateXYZ'); L.new(pos, sp.inputs[0]); w = math_('GREATER_THAN', math_('SINE', math_('MULTIPLY', math_('ADD', math_('ADD', sp.outputs[0], sp.outputs[1]), sp.outputs[2]), 620.)), 0.); mq = node('MixRGB'); L.new(w, mq.inputs[0]); L.new(c, mq.inputs[1]); mq.inputs[2].default_value = (.012, .012, .012, 1); c = mq.outputs[0]
    L.new(c, b.inputs['Base Color']); L.new(r, b.inputs['Roughness']); b.inputs['Metallic'].default_value = 0 if MODE == 'bake' else metal; L.new(nrm, b.inputs['Normal'])
G231 = lin('#585d61'); shade('panel', G231, .62, 0, lin('#a5a8a6'), .55, .12, .06, 1500); shade('wall', lin('#4c5155'), .68, 0, lin('#9b9d9a'), .5, .16, .08, 1200); shade('frame', lin('#3b3f43'), .55, 0, lin('#a8aaa6'), .62, .18, .05, 1200)
shade('unit', lin('#1d1f21'), .52, 0, lin('#7d7f7e'), .60, .18, .05, 1700); shade('black', lin('#141516'), .55, 0, lin('#6b6c6b'), .48, .2, .05, 1700); shade('button', lin('#25282a'), .62, 0, lin('#5d6062'), .35, .14, .05, 2000); shade('knob', lin('#17181a'), .50, 0, lin('#6a6c6c'), .6, .16)
shade('dark', lin('#0b0b0c'), .8); shade('steel', lin('#8d8f8e'), .36, 1, lin('#c9c9c4'), .4, .2); shade('bezel', lin('#191a1b'), .34, 0, lin('#77787a'), .55); shade('hood', lin('#17191b'), .80, 0, None, 0, .22, .55, 620); shade('rubber', lin('#111213'), .85, 0, None, 0, .2, .2, 900); shade('seal', lin('#1a1a1a'), .9, 0, None, 0, .2, .15, 700)
shade('red', lin('#a3231d'), .5, 0, lin('#d3a49a'), .5); shade('stripe', lin('#d9a81e'), .55, 0, lin('#7b7a72'), .5); shade('white', lin('#e6e4da'), .6); shade('grip', lin('#131415'), .60, 0, lin('#4b4d4e'), .5, .2, .18, 1500); shade('glassblk', lin('#050607'), .08); shade('lens', lin('#17181a'), .22); shade('gearknob', lin('#c9c6bd'), .35, 0, None, 0, .1)
# ---- lettering: real letters, laid on whatever surface is under them
bpy.context.view_layer.update(); V, FC = [], []
def flat(objs):
    V, FC = [], []; dg = bpy.context.evaluated_depsgraph_get()
    for o in objs: me = o.evaluated_get(dg).to_mesh(); k = len(V); V += [tuple(v.co) for v in me.vertices]; FC += [tuple(k + i for i in p.vertices) for p in me.polygons]
    return BVHTree.FromPolygons(V, FC)
TREE = flat(OBJ); fnt = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf'); TXT = bmesh.new()
for F, a, b, s, mm, g, col, al, rot in MARK:
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.font = fnt; cu.size = mm * MM * 1.42; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 2; cu.space_character = 1.06; o = bpy.data.objects.new('t', cu); COL.objects.link(o); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    h = TREE.ray_cast(F.at(a, b, .045), -F.n, .12); d = (h[0] - F.o).dot(F.n) if h[0] else 0; me.transform(F.mat(a, b, d + .10 * MM) @ Matrix.Rotation(math.radians(rot), 4, 'Z')); TXT.from_mesh(me); bpy.data.objects.remove(o)
bmesh.ops.triangulate(TXT, faces=TXT.faces); tme = bpy.data.meshes.new('text'); TXT.to_mesh(tme); tob = bpy.data.objects.new('text', tme); COL.objects.link(tob); shade('ink', lin('#d8d7cd'), .7); tme.materials.append(mat('ink')); print('SC lettering', len(MARK), 'labels', len(tme.polygons), 'triangles', round(time.time() - T0, 1), 's', flush=True)
SC.render.engine = 'CYCLES'; SC.cycles.device = 'CPU'; W = bpy.data.worlds.new('w'); SC.world = W; W.use_nodes = True
if MODE == 'look':
    st = W.node_tree.nodes.new('ShaderNodeTexSky')
    try: st.sky_type = 'NISHITA'
    except Exception: st.sky_type = [i.identifier for i in st.bl_rna.properties['sky_type'].enum_items][-1]
    st.sun_elevation = .85; st.sun_rotation = 2.5; W.node_tree.links.new(st.outputs[0], W.node_tree.nodes['Background'].inputs[0]); W.node_tree.nodes['Background'].inputs[1].default_value = 1.6
    sl = bpy.data.lights.new('s', 'SUN'); sl.energy = 14; sl.angle = .01; so = bpy.data.objects.new('s', sl); COL.objects.link(so); so.rotation_euler = Vector((-.42, .50, -.76)).to_track_quat('-Z', 'Y').to_euler()
    for k, r in RECT.items():                                                # screens as dim glowing plates, so the picture is not empty
        c, u, v = Vector(r['c']), Vector(r['u']) * r['w'] / 2, Vector(r['v']) * r['h'] / 2; me = bpy.data.meshes.new(k); me.from_pydata([c - u - v, c + u - v, c + u + v, c - u + v], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new(k, me); COL.objects.link(o); m = mat('scr'); m.use_nodes = True; q = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); q.inputs['Base Color'].default_value = (.004, .006, .005, 1); q.inputs['Roughness'].default_value = .07; me.materials.append(m)
    cm = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cm); COL.objects.link(co); SC.camera = co; cm.sensor_fit = 'VERTICAL'; cm.clip_start = .01; a = sys.argv[sys.argv.index('--') + 2:] ; vw = a[0] if a else 'front'
    co.location = EYE; tgt, fv = {'front': ((0, 4.6, .68), 66), 'left': ((-.33, 4.25, .42), 58), 'right': ((.33, 4.25, .42), 58), 'panel': ((0, 4.6, .60), 34)}[vw]; cm.angle_y = math.radians(fv); co.rotation_euler = (Vector(tgt) - EYE).to_track_quat('-Z', 'Y').to_euler()
    SC.render.resolution_x, SC.render.resolution_y, SC.cycles.samples = 1280, 720, 20; SC.cycles.use_denoising = True; SC.view_settings.exposure = .3; SC.render.filepath = os.path.join(WORK, f'cockpit_{vw}.png'); bpy.ops.render.render(write_still=True); print('SC picture', vw, round(time.time() - T0, 1), 's', flush=True); sys.exit(0)
# ================================================================ bake
import struct, base64
def join(objs, name):
    """one mesh out of many, with what each corner needs: colour group, metal flag, moving part"""
    dg = bpy.context.evaluated_depsgraph_get(); names = list(MATS); bm = bmesh.new(); dl = bm.faces.layers.int.new('dyn'); keys = [''] + list(DYN)
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); n0 = len(bm.faces); v0 = len(bm.verts); bm.from_mesh(me); bm.faces.ensure_lookup_table(); mi = names.index(o.data.materials[0].name)
        for f in bm.faces[n0:]: f.material_index = mi; f[dl] = keys.index(o.get('dyn', ''))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); [me.materials.append(MATS[n]) for n in names]; o = bpy.data.objects.new(name, me); COL.objects.link(o); return o
JA, JB = [join([o for o in OBJ if o['g'] == g], g) for g in 'AB']; [bpy.data.objects.remove(o) for o in OBJ]
# faces the pilot can never see are taken out of the game mesh, but still throw shade while baking
V, FC = [], []
for o in (JA, JB): k = len(V); V += [tuple(v.co) for v in o.data.vertices]; FC += [tuple(k + i for i in p.vertices) for p in o.data.polygons]
T = BVHTree.FromPolygons(V, FC); EY = [EYE + Vector(d) for d in ((0, 0, 0), (.07, 0, .02), (-.07, 0, .02), (0, .08, -.05), (0, -.05, .05))]; base = 0; HID = []
for o in (JA, JB):
    me = o.data; dy = me.attributes['dyn'].data; hide = []
    for p in me.polygons:
        if dy[p.index].value: continue
        see = False; c, n = p.center, p.normal
        for e in EY:
            d = c - e
            if d.dot(n) >= 0 and p.area > 1e-9: continue
            pts = [c] + [c.lerp(me.vertices[i].co, .92) for i in p.vertices]
            if p.area > 2e-4: vs = [me.vertices[i].co for i in p.vertices]; pts += [sum((v * w for v, w in zip(vs, ws)), Vector()) / sum(ws) for ws in ([random.random() ** 2 + 1e-4 for _ in vs] for _ in range(int(min(260, 20 + p.area * 4000))))]
            for q in pts:
                h = T.ray_cast(e, (q - e).normalized(), 9)
                if h[2] == base + p.index or h[0] and (h[0] - q).length < 4e-4: see = True; break
            if see: break
        if not see: hide.append(p.index)
    base += len(me.polygons); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); hs = set(hide); b2 = bm.copy(); b2.faces.ensure_lookup_table(); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.index not in hs], context='FACES'); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in hide], context='FACES'); n0 = len(me.polygons); bm.to_mesh(me); bm.free(); hm = bpy.data.meshes.new('hidden'); b2.to_mesh(hm); b2.free(); [hm.materials.append(m) for m in me.materials]; ho = bpy.data.objects.new('hidden', hm); COL.objects.link(ho); print('SC group', o.name, n0, 'faces, kept', len(me.polygons), round(time.time() - T0, 1), 's', flush=True)
tob.hide_render = True
for o in (JA, JB):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=.0012, area_weight=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); print('SC unwrapped', o.name, round(time.time() - T0, 1), 's', flush=True)
W.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = 1.0; SC.render.bake.margin = 6; SC.render.bake.use_clear = True; SC.cycles.use_denoising = False; IMG = {}
def bake(o, size, what, samples, data):
    im = bpy.data.images.new(o.name + what, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for m in o.data.materials:
        nt = m.node_tree; q = nt.nodes.get('TGT') or nt.nodes.new('ShaderNodeTexImage'); q.name = 'TGT'; q.image = im; nt.nodes.active = q
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; SC.cycles.samples = samples; bpy.ops.object.bake(type=data['type'], pass_filter=data.get('f', set()), margin=6); a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); IMG[o.name + what] = a.reshape(size, size, 4)[::-1, :, :3].copy(); print('SC baked', o.name, what, round(time.time() - T0, 1), 's', flush=True)
for o in (JA, JB): bake(o, 2048, 'col', 4, dict(type='DIFFUSE', f={'COLOR'})); bake(o, 2048, 'rgh', 3, dict(type='ROUGHNESS')); bake(o, 1024, 'lit', 96, dict(type='DIFFUSE', f={'DIRECT', 'INDIRECT'}))
np.savez_compressed(os.path.join(WORK, 'cockpit_maps.npz'), **{k: v.astype(np.float16) for k, v in IMG.items()})
OUT = {}
def export(o, tag):
    me = o.data; me.calc_loop_triangles(); nl = len(me.loops); vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi]; nn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3); uv = np.zeros(nl * 2, np.float32)
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2); nt = len(me.loop_triangles); tr = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tr); pi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('polygon_index', pi); mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); dy = np.zeros(len(me.polygons), np.int32)
    if 'dyn' in me.attributes: me.attributes['dyn'].data.foreach_get('value', dy)
    return dict(co=co, n=nn, uv=uv, tri=tr.reshape(-1, 3), mat=mi[pi], dyn=dy[pi])
for o in (JA, JB): e = export(o, o.name); OUT.update({o.name + k: v for k, v in e.items()})
tme.calc_loop_triangles(); e = export(tob, 'T'); OUT.update({'T' + k: v for k, v in e.items()})
np.savez_compressed(os.path.join(WORK, 'cockpit_mesh.npz'), **OUT); json.dump(dict(mats=[dict(n=n, metal=MATS[n].get('metal', 0), rough=MATS[n].get('rough', .6)) for n in MATS if n != 'ink' and n != 'scr'], names=list(MATS), rect=RECT, lamp=LAMP, gauge=GAUGE, mir=MIR, hud=HUD, dyn=DYN, bow=dict(y=BY, w=BW, t=BT, b=BB)), open(os.path.join(WORK, 'cockpit.json'), 'w')); print('SC done', round(time.time() - T0, 1), 's', flush=True)
