"""Real people for the cut scenes: assets-src/baked/humans.npz, then pack_people.py -> assets/people.js
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_humans.py -- [look]
Bodies, faces, skins and clothes come from MPFB, the MakeHuman human generator for Blender (its assets are CC0). The deck helmets are from
"aircraft carrier set (carrier crew)" by waelXcm (CC BY 4.0). Needs the MPFB extension with the "makehuman system assets" pack."""
import bpy, os, sys, math, json, importlib, addon_utils
import numpy as np
from mathutils import Vector, Matrix, Quaternion
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = os.path.join(ROOT, 'assets-src'); LOOK = 'look' in sys.argv; MOD = 'bl_ext.user_default.mpfb'
bpy.context.preferences.use_preferences_save = False                      # switched on for this run only
if MOD not in bpy.context.preferences.addons: addon_utils.enable(MOD, default_set=True)
svc = lambda n, c: getattr(importlib.import_module(f'{MOD}.services.{n}'), c); HS, LS = svc('humanservice', 'HumanService'), svc('locationservice', 'LocationService'); DATA = LS.get_user_data(); print('SC data', DATA, flush=True)
f = lambda *a: os.path.join(DATA, *a); mh = lambda k, n: f(k, n, n + '.mhclo'); OUT, META = {}, dict(mats={})
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
F = lambda x, y, z: Vector((-x, -y, z))                                      # poses are written facing +y, MPFB people face -y
def human(name, skin, clothes, hair=None, boots='toigo_ankle_boots_male', **m):
    race = m.pop('race'); d = dict(gender=1., age=.55, muscle=.62, weight=.5, proportions=.62, height=.55, cupsize=.4, firmness=.6); d.update(m); d['race'] = dict(asian=0., caucasian=0., african=0.); d['race'].update(race)
    b = HS.create_human(macro_detail_dict=d); b.name = name; HS.add_builtin_rig(b, 'game_engine'); HS.set_character_skin(f('skins', skin, skin + '.mhmat'), b, skin_type='MAKESKIN')
    add = lambda p, t: HS.add_mhclo_asset(p, b, asset_type=t, subdiv_levels=0, material_type='MAKESKIN'); add(mh('eyes', 'low-poly'), 'Eyes'); add(mh('eyebrows', 'eyebrow001' if d['gender'] > .5 else 'eyebrow009'), 'Eyebrows')
    for c in clothes: add(mh('clothes', c), 'Clothes')
    if boots: add(mh('clothes', boots), 'Clothes')
    if hair: add(mh('hair', hair), 'Hair')
    rig = b.parent if b.parent and b.parent.type == 'ARMATURE' else next(o for o in bpy.data.objects if o.type == 'ARMATURE'); parts = [o for o in bpy.data.objects if o.type == 'MESH' and (o == b or o.parent in (b, rig))]; print('SC', name, [(o.name, len(o.data.vertices), o.data.materials[0].name if o.data.materials else None) for o in parts], flush=True); return b, rig, parts
upd = lambda: bpy.context.view_layer.update()
class Pose:
    def __init__(s, rig): s.rig = rig; s.P = rig.pose.bones; s.H = max((s.rig.matrix_world @ b.tail_local).z for b in rig.data.bones)
    def reset(s):
        for b in s.P: b.matrix_basis = Matrix()
        upd()
    def head(s, n): return s.P[n].matrix.to_translation()
    def turn(s, n, q, at=None): p = s.P[n]; m = p.matrix.copy(); p.matrix = Matrix.Translation(at if at is not None else m.to_translation()) @ q.to_matrix().to_4x4() @ m.to_3x3().to_4x4(); upd()
    def aim(s, n, d): p = s.P[n]; c = p.matrix.to_3x3() @ Vector((0, 1, 0)); s.turn(n, c.rotation_difference(d))
    def limb(s, a, b, tgt, pole, end):
        S, E, W = s.head(a), s.head(b), s.head(end); l1, l2 = (E - S).length, (W - E).length; d = tgt - S; L = d.length; L2 = min(L, (l1 + l2) * .999); u = d / max(L, 1e-6); k = (l1 * l1 - l2 * l2 + L2 * L2) / (2 * L2); h = math.sqrt(max(l1 * l1 - k * k, 0)); p = (pole - u * pole.dot(u)).normalized(); s.aim(a, u * k + p * h); upd(); s.aim(b, S + u * L2 - s.head(b))
    def fingers(s, d, curl, point=False):
        """close the hand; point: index finger stays straight"""
        hand = s.P['hand_' + d].matrix.to_3x3() @ Vector((0, 1, 0)); th = s.head('thumb_01_' + d) - s.head('hand_' + d); across = (s.head('index_01_' + d) - s.head('pinky_01_' + d)).normalized(); ax = across if d == 'r' else -across
        n = hand.cross(across); ax = across                                  # turn about the line of the knuckles, towards the palm
        sg = 1 if (th - hand * th.dot(hand)).dot(n) > 0 else -1
        for f_ in ('index', 'middle', 'ring', 'pinky'):
            for i in (1, 2, 3):
                a = curl * (0.12 if point and f_ in ('index', 'middle') else 1) * (.8 if i == 1 else 1.1); s.turn(f'{f_}_0{i}_{d}', Quaternion(ax, math.radians(a) * PALM * (1 if d == 'r' else -1)))
        for i in (2, 3): s.turn(f'thumb_0{i}_{d}', Quaternion(ax, math.radians(curl * .45) * PALM * (1 if d == 'r' else -1)))
    def set(s, q):
        s.reset(); k = s.H / 1.80; X = Vector((1, 0, 0)); T = lambda v: F(*v) * k
        s.turn('pelvis', Quaternion(X, math.radians(q.get('pelvis', 0))), s.head('pelvis') + T(q.get('hip', (0, 0, 0))))
        for b in ('spine_01', 'spine_02', 'spine_03'): s.turn(b, Quaternion(X, math.radians(q.get('torso', 0)) / 3))
        s.turn('neck_01', Quaternion(X, math.radians(q.get('neck', 0)) * .4)); s.turn('head', Quaternion(X, math.radians(q.get('neck', 0)) * .6)); s.turn('head', Quaternion(Vector((0, 0, 1)), math.radians(q.get('look', 0))))
        for d, D in (('r', 'R'), ('l', 'L')):
            if 'sh' + D in q: s.turn('clavicle_' + d, Quaternion(Vector((0, 1, 0)), math.radians(q['sh' + D] * (1 if d == 'r' else -1))))
            s.limb('thigh_' + d, 'calf_' + d, T(q.get('foot' + D, REST[D])), F(*q.get('knee' + D, (0, 1, 0))), 'foot_' + d)
            if 'toe' + D in q: s.aim('foot_' + d, F(*q['toe' + D]))
            else: p = s.P['foot_' + d]; r = s.rig.data.bones['foot_' + d].matrix_local.to_3x3(); p.matrix = Matrix.Translation(p.matrix.to_translation()) @ (Matrix.Rotation(math.radians(8 if d == 'r' else -8), 3, 'Z') @ r).to_4x4(); upd()
            if 'hand' + D in q: s.limb('upperarm_' + d, 'lowerarm_' + d, T(q['hand' + D]), F(*q['pole' + D]), 'hand_' + d)
            if 'grip' + D in q: s.aim('hand_' + d, F(*q['grip' + D]))
            if 'twist' + D in q: a = s.P['hand_' + d].matrix.to_3x3() @ Vector((0, 1, 0)); s.turn('lowerarm_' + d, Quaternion((s.P['lowerarm_' + d].matrix.to_3x3() @ Vector((0, 1, 0))), math.radians(q['twist' + D]) * .5)); s.turn('hand_' + d, Quaternion(a, math.radians(q['twist' + D]) * .5))
            s.fingers(d, q.get('curl' + D, 26), q.get('point' + D, False))
PALM = 1; REST = dict(R=(.115, -.01, .09), L=(-.115, .01, .09))
A = dict(
    stand=dict(handR=(.27, .02, .86), poleR=(.35, -1, 0), handL=(-.27, .02, .86), poleL=(-.35, -1, 0), curlR=32, curlL=32),
    # engines up: arm high, two fingers turning; left arm out to the side
    run=dict(torso=-3, handR=(.33, .12, 2.02), poleR=(1, .1, -.3), gripR=(-.05, .02, 1), shR=22, curlR=78, pointR=True, handL=(-.60, .16, 1.10), poleL=(-.3, -1, -.3), gripL=(-1, .25, -.15), curlL=14, footR=(.20, -.12, .09), footL=(-.20, .10, .09), neck=-4),
    # launch: deep lunge, arm and two fingers pointing down the runway
    launch=dict(hip=(0, .10, -.34), pelvis=10, torso=26, neck=-26, handR=(.13, 1.25, 1.06), poleR=(1, 0, -.4), gripR=(0, 1, .03), curlR=72, pointR=True, handL=(-.34, -.42, .92), poleL=(-1, -.5, .5), gripL=(-.3, -1, .1), curlL=40, footR=(.12, .62, .09), kneeR=(.1, 1, .5), footL=(-.13, -.74, .13), kneeL=(-.05, .7, -.5), toeL=(0, .5, -.75)),
    salute=dict(handR=(.155, .125, 1.665), poleR=(1, .2, -.45), gripR=(-.82, .10, .42), curlR=4, twistR=0, handL=(-.24, .02, .84), poleL=(-.35, -1, 0), curlL=34),
    # down on one knee, thumb up towards the pilot
    kneel=dict(hip=(0, -.02, -.43), torso=4, neck=-3, look=-12, footR=(.14, .36, .09), kneeR=(.12, 1, .4), footL=(-.12, -.43, .13), kneeL=(0, .9, -.3), toeL=(0, .35, -.8), handR=(.44, .42, 1.18), poleR=(.6, -.4, -1), gripR=(.25, .85, .25), curlR=84, handL=(-.13, .33, .66), poleL=(-1, -.2, 0), curlL=30),
    guard=dict(handR=(.20, .20, 1.02), poleR=(1, -.7, 0), gripR=(-.8, .5, -.2), curlR=50, handL=(-.17, .23, 1.05), poleL=(-1, -.7, 0), gripL=(.8, .5, -.2), curlL=50, footR=(.14, -.02, .09), footL=(-.13, .04, .09)),
    listen=dict(handR=(.255, .06, .88), poleR=(.6, -1, 0), curlR=40, handL=(-.255, .04, .88), poleL=(-.6, -1, 0), curlL=40, footR=(.15, -.04, .09), footL=(-.13, .06, .09), neck=-15, look=42, torso=-4))
def grab(o):
    """the mesh as it stands now, with materials and uv"""
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e); me.transform(o.matrix_world); me.calc_loop_triangles(); n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', t); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    return co.reshape(-1, 3), vi[t].reshape(-1, 3), uv.reshape(-1, 2)[t].reshape(-1, 3, 2)
def normals(co, tv): _, inv = np.unique(np.round(co * 20000).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); f_ = np.cross(co[tv[:, 1]] - co[tv[:, 0]], co[tv[:, 2]] - co[tv[:, 0]]); n = np.zeros((inv.max() + 1, 3)); [np.add.at(n, inv[tv[:, i]], f_) for i in range(3)]; n = n[inv]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def image(m):                                                               # picture files a MakeSkin material uses
    r = {}
    for nd in (m.node_tree.nodes if m and m.use_nodes else []):
        if nd.type == 'TEX_IMAGE' and nd.image: k = (nd.name + ' ' + nd.label + ' ' + os.path.basename(nd.image.filepath)).lower(); g = any(l.to_node.type in ('NORMAL_MAP', 'BUMP') for o_ in nd.outputs for l in o_.links); r['n' if g or 'norm' in k or 'bump' in k else 's' if '-spec' in k else 'a' if '_ao' in k or 'aomap' in k else 'c'] = bpy.path.abspath(nd.image.filepath)
    return r
def clip(V, T, U, d):
    """cut triangles along the line where d (a number per point, worked out from the rest pose V[0]) is zero and keep the side above it"""
    d = d(V[0]); n = len(V[0]); new, T2, U2, seen = [], [], [], {}
    def mid(i, j):
        k = (min(i, j), max(i, j))
        if k not in seen: seen[k] = n + len(new); new.append((k[0], k[1], d[k[0]] / (d[k[0]] - d[k[1]])))
        return seen[k]
    for t, u in zip(T, U):
        a = d[t] >= 0; c = a.sum()
        if c == 3: T2.append(t); U2.append(u)
        elif c:
            i = int(np.argmax(a) if c == 1 else np.argmin(a)); j, k = (i + 1) % 3, (i + 2) % 3; f1, f2 = d[t[i]] / (d[t[i]] - d[t[j]]), d[t[i]] / (d[t[i]] - d[t[k]]); m1, m2 = mid(t[i], t[j]), mid(t[i], t[k]); u1, u2 = u[i] + (u[j] - u[i]) * f1, u[i] + (u[k] - u[i]) * f2
            if c == 1: T2.append([t[i], m1, m2]); U2.append([u[i], u1, u2])
            else: T2 += [[m1, t[j], t[k]], [m1, t[k], m2]]; U2 += [[u1, u[j], u[k]], [u1, u[k], u2]]
    if new: I, J, F_ = (np.array([q[x] for q in new]) for x in range(3)); I, J = I.astype(int), J.astype(int); V = [np.concatenate([v, v[I] + (v[J] - v[I]) * F_[:, None]]) for v in V]
    return V, np.array(T2, np.int32).reshape(-1, 3), np.array(U2).reshape(-1, 3, 2)
# ---------------------------------------------------------------- deck helmets: taken off the older figures, by colour
def gear():
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'crew', 'scene.gltf')); upd(); new = [o for o in bpy.context.selected_objects if o.type == 'MESH']; allo = list(bpy.context.selected_objects); ctr = lambda o: sum((o.matrix_world @ Vector(v) for v in o.bound_box), Vector()) / 8; G = {}
    for col in ('yellow', 'green', 'red'):
        b = next(o for o in new if o.data.materials[0].name == 'soldier_' + col); bz = np.array([(b.matrix_world @ v.co)[:] for v in b.data.vertices]); top = bz[:, 2].max(); hv = bz[bz[:, 2] > top - 1.35]; c = np.array([np.median(bz[:, 0]), (hv[:, 1].min() + hv[:, 1].max()) / 2, top]); w = hv[:, 0].max() - hv[:, 0].min(); L = []
        for o in new:
            if o == b or (ctr(o).xy - ctr(b).xy).length > 1.6 or ctr(o).z < top - 1.5 or o.data.materials[0].name in ('Material.024', 'Material.007', 'Material.001', 'Material'): continue    # his own face and eyes
            co, tv, uv = grab(o); L.append((o.data.materials[0].name, co - c, tv, uv))
        G[col] = (L, w); print('SC gear', col, [(m, len(t)) for m, _, t, _ in L], 'head width', round(w, 3))
    for m in bpy.data.materials:
        if m.use_nodes and m.name.startswith(('helmet', 'Material', 'glass')): b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); META['mats'][m.name] = dict(k=[float(v) for v in b.inputs['Base Color'].default_value[:3]] if b else [.1, .1, .1])
    for o in allo: bpy.data.objects.remove(o)
    return G
G = gear(); SHOW = []
def person(tag, spec, poses, vest=None, helmet=None):
    b, rig, parts = human(tag, **spec); ps = Pose(rig); res = []; ps.reset(); W = np.array(b.matrix_world); body = grab(b)[0]; top = body[:, 2].max(); hd = body[body[:, 2] > top - .20]; hw = hd[:, 0].max() - hd[:, 0].min(); hc = np.array([0, (hd[:, 1].min() + hd[:, 1].max()) / 2, top]); Hm0 = ps.P['head'].matrix.copy(); wrist = abs(ps.head('hand_l').x) - .045; ey = grab(next(o for o in parts if 'low-poly' in o.name))[0]; ez = (ey[:, 2].min() + ey[:, 2].max()) / 2
    rest = {o.name: grab(o) for o in parts}; vg = {o.name: o for o in parts}
    for pose in poses:
        ps.set(A[pose]); upd(); q = []
        for o in parts:
            co = grab(o)[0]; _, tv, uv = rest[o.name]; im = image(o.data.materials[0]); nm = os.path.basename(im.get('c', o.name)).split('.')[0].lower(); k0 = ('skin' if o == b else 'eye' if 'eyes' in str(im.get('c', '')) else 'brow' if 'eyebrow' in str(im.get('c', '')) else 'hair' if os.sep + 'hair' + os.sep in str(im.get('c', '')) else 'cloth'); rc = rest[o.name][0]
            if len(rc) != len(co): raise Exception('mesh changed')
            def part(sel, name, off=0):
                t = tv[sel]
                if not len(t): return
                c = co + (normals(co, tv) * off[:, None] if off is not 0 and not isinstance(off, int) else 0); u, inv = np.unique(t, return_inverse=True); q.append((name, c[u], inv.reshape(-1, 3), uv[sel])); META['mats'].setdefault(name, dict(kind=k0, **im))
            z = rc[tv].mean(1); H = top
            if o == b:
                neck = z[:, 2] > H * .80; hand = (np.abs(z[:, 0]) > wrist) & ~neck; um = uv.mean(1); sh = (um[:, 0] > .64) & (um[:, 1] > .2); neck = neck & ~((z[:, 2] > ez + .050) | (z[:, 1] > hc[1] - .012) & (z[:, 2] > ez - .085)) if helmet else neck;      # what a helmet covers is left out
                part(neck & sh, tag + ':face'); part(neck & ~sh, tag + ':inner'); part(hand, tag + ':hands')
            elif k0 == 'cloth' and len(spec['clothes']) and spec['clothes'][0] in str(im.get('c', '')).lower() or k0 == 'cloth' and 'boot' not in nm and 'shoe' not in nm:
                belt = H * .565
                for nm2, sg in ((':top', 1), (':legs', -1)): V2, T2, U2 = clip([rc, co], tv, uv, lambda v: sg * (v[:, 2] - belt)); u, inv = np.unique(T2, return_inverse=True); q.append((tag + nm2, V2[1][u], inv.reshape(-1, 3), U2)); META['mats'].setdefault(tag + nm2, dict(kind='cloth', **im))
                if vest:                                                    # a padded safety vest over the shirt, cut out cleanly, with two reflective bands
                    V, T, UU = [rc, co, normals(co, tv)], tv[(z[:, 2] > H * .55) & (np.abs(z[:, 0]) < H * .17)], uv[(z[:, 2] > H * .55) & (np.abs(z[:, 0]) < H * .17)]; arm = lambda v: H * .098 - np.abs(v[:, 0]) - np.clip(v[:, 2] - H * .80, -1, 0) * .16; neck_ = lambda v: np.hypot(v[:, 0], (v[:, 1] - hc[1] - .01) * .9) - H * .043 + np.clip(H * .80 - v[:, 2], 0, 1) * 3
                    for d in (lambda v: v[:, 2] - H * .578, arm, neck_): V, T, UU = clip(V, T, UU, d)
                    cuts = [(.578, .648, ':vest'), (.648, .662, 'strip'), (.662, .742, ':vest'), (.742, .756, 'strip'), (.756, .95, ':vest')]
                    for lo_, hi_, nm2 in cuts:
                        V2, T2, U2 = clip(V, T, UU, lambda v: v[:, 2] - H * lo_); V2, T2, U2 = clip(V2, T2, U2, lambda v: H * hi_ - v[:, 2]);
                        if not len(T2): continue
                        r = V2[0]; e = np.minimum.reduce([(r[:, 2] - H * .578) / .05, arm(r) / .03, neck_(r) / .03]); off = .010 + .012 * np.clip(e, 0, 1) + (.0015 if nm2 == 'strip' else 0); nn = V2[2] / np.maximum(np.linalg.norm(V2[2], axis=1, keepdims=True), 1e-9); c2 = V2[1] + nn * off[:, None]; u, inv = np.unique(T2, return_inverse=True); q.append((tag + nm2 if nm2[0] == ':' else nm2, c2[u], inv.reshape(-1, 3), U2)); META['mats'].setdefault(q[-1][0], dict(kind='cloth', **im) if nm2[0] == ':' else dict(k=[.72, .74, .74]))
            else: part(np.ones(len(tv), bool), tag + ':' + (k0 if k0 != 'cloth' else 'boots'))
        if helmet:
            L, w = G[helmet]; s = hw / w * 1.06; Hm = np.array(ps.P['head'].matrix @ Hm0.inverted())
            for m, c, t, u in L:
                c2 = c * s + hc + np.array([0, .004, .012])
                if m.startswith('glass') or (m == 'Material.004' and len(t) in (GOG,)): c2 = (c2 - hc) @ np.array(Matrix.Rotation(math.radians(-30), 3, 'X')).T + hc + np.array([0, .0, .052])
                q.append((m, c2 @ Hm[:3, :3].T + Hm[:3, 3], t, u))
        res.append(q)
    C, N, U, M, C2, N2 = [], [], [], [], [], []; flip = np.array([-1, -1, 1.]); names = META.setdefault('names', [])
    for i, (m, c, t, u) in enumerate(res[0]):
        if m not in names: names.append(m)
        n = normals(c, t); C.append((c[t] * flip).reshape(-1, 3)); N.append((n[t] * flip).reshape(-1, 3)); U.append(u.reshape(-1, 2)); M.append(np.full(len(t) * 3, names.index(m)))
        if len(res) > 1: c = res[1][i][1]; n = normals(c, t); C2.append((c[t] * flip).reshape(-1, 3)); N2.append((n[t] * flip).reshape(-1, 3))
    OUT.update({tag + '_p': np.concatenate(C).astype(np.float32), tag + '_n': np.concatenate(N).astype(np.float32), tag + '_u': np.concatenate(U).astype(np.float32), tag + '_m': np.concatenate(M).astype(np.int16)})
    if C2: OUT.update({tag + '_p2': np.concatenate(C2).astype(np.float32), tag + '_n2': np.concatenate(N2).astype(np.float32)})
    lo = OUT[tag + '_p'][:, 2].min(); OUT[tag + '_p'][:, 2] -= lo
    if C2: OUT[tag + '_p2'][:, 2] -= OUT[tag + '_p2'][:, 2].min()
    print('SC person', tag, len(OUT[tag + '_p']) // 3, 'triangles, height', round(top, 2), 'poses', poses, flush=True)
    for o in parts + [rig]: bpy.data.objects.remove(o)
GOG = -1
PALM = PALM
person('yellow', dict(skin='middleage_caucasian_male', clothes=['male_casualsuit01'], race=dict(caucasian=1.), age=.62, muscle=.6, weight=.48), ('run', 'launch'), vest=1, helmet='yellow')
person('green', dict(skin='young_african_female', clothes=['male_casualsuit01'], race=dict(african=1.), gender=0., age=.5, muscle=.55, weight=.42, height=.52), ('kneel',), vest=1, helmet='green')
person('red', dict(skin='middleage_asian_male', clothes=['male_casualsuit01'], race=dict(asian=1.), age=.66, muscle=.62, weight=.54, height=.68), ('stand', 'salute'), vest=1, helmet='red')
person('guard', dict(skin='young_caucasian_male2', clothes=['male_casualsuit05'], hair='short02', race=dict(caucasian=1.), age=.48, muscle=.62, weight=.47, height=.6), ('guard', 'listen'))
# the pilot's face, to sit inside his helmet: head only, eyes at the origin
b, rig, parts = human('pilot', 'young_caucasian_male', [], boots=None, race=dict(caucasian=.85, asian=.15), age=.52, muscle=.6, weight=.45); upd(); q = []; eye = np.concatenate([grab(o)[0] for o in parts if 'eyes' in str(image(o.data.materials[0]).get('c', ''))]); ec = np.array([0, eye[:, 1].min(), (eye[:, 2].min() + eye[:, 2].max()) / 2]); C, N, U, M = [], [], [], []
for o in parts:
    co, tv, uv = grab(o); im = image(o.data.materials[0]); c = co - ec; z = c[tv].mean(1); k0 = 'skin' if o == b else 'eye' if 'eyes' in str(im.get('c', '')) else 'brow'; nm = 'pilot:' + dict(skin='face', eye='eye', brow='brow')[k0]; um = uv.mean(1); sel = ((um[:, 0] > .64) & (um[:, 1] > .2) if o == b else True) & (np.abs(z[:, 0]) < .075) & (z[:, 2] > -.085) & (z[:, 2] < .062) & (z[:, 1] < .085); t = tv[sel]; META['mats'].setdefault(nm, dict(kind=k0, **im)); names = META['names']; names.append(nm); n = normals(c, tv); fl = np.array([-1, -1, 1.]); C.append((c[t] * fl).reshape(-1, 3)); N.append((n[t] * fl).reshape(-1, 3)); U.append(uv[sel].reshape(-1, 2)); M.append(np.full(len(t) * 3, names.index(nm)))
OUT.update(face_p=np.concatenate(C).astype(np.float32), face_n=np.concatenate(N).astype(np.float32), face_u=np.concatenate(U).astype(np.float32), face_m=np.concatenate(M).astype(np.int16)); print('SC face', len(OUT['face_p']) // 3, 'triangles')
np.savez_compressed(os.path.join(SRC, 'baked', 'humans.npz'), **OUT); json.dump(META, open(os.path.join(SRC, 'baked', 'humans.json'), 'w')); print('SC saved', META['names'])
if LOOK:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    SC = bpy.context.scene; COL = SC.collection; TI = dict(yellow=(.75, .5, .03), green=(.08, .28, .10), red=(.5, .04, .03), guard=(.16, .17, .10)); x = 0
    def mat(n, tag):
        k = n + tag
        if k in bpy.data.materials: return bpy.data.materials[k]
        m = bpy.data.materials.new(k); m.use_nodes = True; nt = m.node_tree; b = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); e = META['mats'].get(n, {}); b.inputs['Roughness'].default_value = .6
        if e.get('c'):
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(e['c'], check_existing=True); nt.links.new(t.outputs[0], b.inputs['Base Color'])
            if e['kind'] in ('brow', 'hair'): nt.links.new(t.outputs[1], b.inputs['Alpha'])
        else: b.inputs['Base Color'].default_value = (*e.get('k', (.2, .2, .2)), 1)
        if n.endswith((':top', ':vest')) and tag in TI:
            for l in list(b.inputs['Base Color'].links): nt.links.remove(l)
            c = TI[tag]; b.inputs['Base Color'].default_value = (*(tuple(v * .6 for v in c) if n.endswith(':vest') else c), 1)
        return m
    for tag in ('yellow', 'green', 'red', 'guard'):
        for s in ('_p', '_p2'):
            if tag + s not in OUT: continue
            P, U, M = OUT[tag + s], OUT[tag + '_u'], OUT[tag + '_m']; me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v + np.array([x, 0, 0])) for v in P], [], [(i, i + 1, i + 2) for i in range(0, len(P), 3)]); ul = me.uv_layers.new(); ul.data.foreach_set('uv', U.ravel()); ids = sorted(set(M)); [me.materials.append(mat(META['names'][i], tag)) for i in ids]; me.polygons.foreach_set('material_index', [ids.index(i) for i in M[::3]]); me.normals_split_custom_set([tuple(v) for v in OUT[tag + s.replace('p', 'n')]]); o = bpy.data.objects.new('m', me); COL.objects.link(o); x += 1.25
    P, U, M = OUT['face_p'], OUT['face_u'], OUT['face_m']; me = bpy.data.meshes.new('f'); me.from_pydata([tuple(v * 5 + np.array([x + .5, 0, 1.])) for v in P], [], [(i, i + 1, i + 2) for i in range(0, len(P), 3)]); me.uv_layers.new().data.foreach_set('uv', U.ravel()); ids = sorted(set(M)); [me.materials.append(mat(META['names'][i], 'p')) for i in ids]; me.polygons.foreach_set('material_index', [ids.index(i) for i in M[::3]]); me.normals_split_custom_set([tuple(v) for v in OUT['face_n']]); COL.objects.link(bpy.data.objects.new('f', me))
    SC.render.engine = 'CYCLES'; SC.cycles.device = 'CPU'; SC.cycles.samples = 16; SC.cycles.use_denoising = True; W = bpy.data.worlds.new('w'); SC.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[1].default_value = .8; W.node_tree.nodes['Background'].inputs[0].default_value = (.8, .87, 1, 1); l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; lo = bpy.data.objects.new('s', l); COL.objects.link(lo); lo.rotation_euler = (.9, .2, 2.5); cm = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cm); COL.objects.link(co); SC.camera = co; cm.type = 'ORTHO'; cm.ortho_scale = 10; SC.render.resolution_x = 2000; SC.render.resolution_y = 500; d = Vector((math.sin(math.radians(205)), -math.cos(math.radians(205)), .06)); co.location = Vector((4.6, 0, 1.0)) + d * 20; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); SC.view_settings.view_transform = 'Standard'; SC.render.filepath = os.path.join(SRC, 'baked', 'humans.png'); bpy.ops.render.render(write_still=True); print('SC picture', flush=True)
