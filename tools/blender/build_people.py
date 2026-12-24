"""Pose the pilot and the ground crew: assets-src/baked/people.npz, then pack_people.py -> assets/people.js
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_people.py -- [look]
Models: "Fighter Pilot Character" by SoftNote, "aircraft carrier set (carrier crew)" by waelXcm (sketchfab.com, CC BY 4.0). Neither has a skeleton:
the joints are given here by hand, every point follows the nearest bones, arms and legs are solved from where hands and feet should be."""
import bpy, os, sys, math, json
import numpy as np
from mathutils import Vector, Matrix
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = os.path.join(ROOT, 'assets-src'); OUT = {}; META = {}
LOOK = 'look' in sys.argv; A = lambda *v: np.array(v, np.float64)
def load(folder, keep, ratio):
    """import, put into world space, thin out; returns one list of parts: name, material, corner points, uv"""
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, folder, 'scene.gltf')); L = []; bpy.context.view_layer.update()
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
        k = keep(o)
        if k is None: continue
        r = ratio(o)
        if r < 1: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = r
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(o.matrix_world); me.calc_loop_triangles(); n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); uv = np.zeros(len(me.loops) * 2)
        if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
        t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', t); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); L.append(dict(k=k, o=o.name, m=o.data.materials[0].name, co=co.reshape(-1, 3), tv=vi[t].reshape(-1, 3), tuv=uv.reshape(-1, 2)[t].reshape(-1, 3, 2)))
    return L
# ---------------------------------------------------------------- skeleton
unit = lambda v: v / max(np.linalg.norm(v), 1e-9)
def arc(a, b):                                                              # smallest turn that takes direction a to b
    a, b = unit(a), unit(b); return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
rot = lambda ax, deg: np.array(Matrix.Rotation(math.radians(deg), 3, ax))
def bend(S, W, l1, l2, pole):                                               # where the elbow or knee goes
    d = W - S; L = np.linalg.norm(d); L2 = min(L, (l1 + l2) * .999); u = d / max(L, 1e-9); a = (l1 * l1 - l2 * l2 + L2 * L2) / (2 * L2); h = math.sqrt(max(l1 * l1 - a * a, 0)); p = unit(pole - u * pole.dot(u)); return S + u * a + p * h, S + u * L2
class Rig:
    def __init__(s, J): s.J = {k: A(*v) for k, v in J.items()}; s.B = {}
    CH = dict(torso=('hip', 'neck'), head=('neck', 'top'), uaL=('shL', 'elL'), faL=('elL', 'wrL'), haL=('wrL', 'fiL'), uaR=('shR', 'elR'), faR=('elR', 'wrR'), haR=('wrR', 'fiR'), thL=('hiL', 'knL'), snL=('knL', 'anL'), ftL=('anL', 'toL'), thR=('hiR', 'knR'), snR=('knR', 'anR'), ftR=('anR', 'toR'))
    NEAR = dict(head=('torso',), torso=(), uaL=('torso',), uaR=('torso',), thL=('torso',), thR=('torso',), faL=('uaL',), faR=('uaR',), haL=('faL',), haR=('faR',), snL=('thL',), snR=('thR',), ftL=('snL',), ftR=('snR',))
    def weights(s, co, only=None, soft=.10, girth=None, sep=None):
        names = only or list(s.CH); D = []
        if sep is not None: arm, low = sep
        for n in names:
            a, b = s.J[s.CH[n][0]], s.J[s.CH[n][1]]
            if n == 'torso': d = np.maximum(np.abs(co[:, 0]) - girth[0], 0) + np.maximum(s.J['hip'][2] - .02 - co[:, 2], 0) * .8 + np.maximum(co[:, 2] - s.J['neck'][2], 0)
            else: ab = b - a; t = np.clip(((co - a) @ ab) / ab.dot(ab), 0, 1); d = np.maximum(np.linalg.norm(co - a - t[:, None] * ab, axis=1) - (girth[1] if n[:2] in ('th', 'sn') else girth[2] if n != 'head' else girth[3]), 0)
            if sep is not None: d = d + 9 * (low & (arm != (n[:2] in ('ua', 'fa', 'ha'))))
            D.append(d)
        D = np.stack(D, 1); lo = D.min(1, keepdims=True); w = np.clip(1 - (D - lo) / soft, 0, 1) ** 2 + 1e-9 * (D == lo); return names, w / w.sum(1, keepdims=True)
    def pose(s, q):
        """q: turn of the torso, place of the hips, hand and foot targets"""
        J = s.J; T = {}; Rt = q.get('torso', np.eye(3)); hip = q['hip']; T['torso'] = (Rt, J['hip'], hip); f = lambda b, p: T[b][0] @ (p - T[b][1]) + T[b][2]
        T['head'] = (q.get('head', Rt), J['neck'], f('torso', J['neck'])); pel = q.get('pelvis', Rt); fp = lambda p: pel @ (p - J['hip']) + hip
        for d in 'LR':
            sh, el, wr, fi = (J[k + d] for k in ('sh', 'el', 'wr', 'fi')); S = f('torso', sh) + q.get('lift' + d, 0); E, Wn = bend(S, q['hand' + d], np.linalg.norm(el - sh), np.linalg.norm(wr - el), q['pole' + d]); T['ua' + d] = (arc(el - sh, E - S), sh, S); T['fa' + d] = (arc(wr - el, Wn - E), el, E); hd = q.get('grip' + d); T['ha' + d] = (arc(fi - wr, hd) if hd is not None else T['fa' + d][0], wr, Wn)
            if 'twist' + d in q: a = unit(q['grip' + d]); T['ha' + d] = (np.array(Matrix.Rotation(math.radians(q['twist' + d]), 3, Vector(a))) @ T['ha' + d][0], wr, Wn)
            hi, kn, an, to = (J[k + d] for k in ('hi', 'kn', 'an', 'to')); S = fp(hi); K, An = bend(S, q['foot' + d], np.linalg.norm(kn - hi), np.linalg.norm(an - kn), q['knee' + d]); T['th' + d] = (arc(kn - hi, K - S), hi, S); T['sn' + d] = (arc(an - kn, An - K), kn, K); td = q.get('toe' + d); T['ft' + d] = (arc(to - an, td) if td is not None else np.eye(3), an, An)
        return T
    def skin(s, co, names, w, T):
        r = np.zeros_like(co)
        for i, n in enumerate(names): R, h, t = T[n]; r += w[:, i:i + 1] * ((co - h) @ R.T + t)
        return r
def curl(co, wr, fi, amount, palm):
    """close the hand: the further towards the finger tips, the more a point is turned towards the palm"""
    ax = unit(fi - wr); L = np.linalg.norm(fi - wr); t = (co - wr) @ ax / L; m = (t > .45) & (np.linalg.norm(co - wr, axis=1) < L * 1.5); side = unit(np.cross(ax, palm)); r = co.copy(); k = np.clip((t[m] - .45) / .65, 0, 1); K = wr + ax * L * .45; ang = np.radians(amount) * k; p = co[m] - K; c, sn = np.cos(ang)[:, None], np.sin(ang)[:, None]; r[m] = K + p * c + np.cross(side, p) * sn + side * (p @ side)[:, None] * (1 - c); return r
def normals(co, tv):                                                        # smooth, joined over seams
    key = np.round(co * 4000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); f = np.cross(co[tv[:, 1]] - co[tv[:, 0]], co[tv[:, 2]] - co[tv[:, 0]]); n = np.zeros((inv.max() + 1, 3)); [np.add.at(n, inv[tv[:, i]], f) for i in range(3)]; n = n[inv]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def put(tag, parts, posed, extra=None):
    """store as triangles: points, normals, uv, material number"""
    mats = META.setdefault('mats', []); C, N, U, M, C2, N2 = [], [], [], [], [], []
    for i, p in enumerate(parts):
        if p['m'] not in mats: mats.append(p['m'])
        tv = p['tv']; c = posed[i]; n = normals(c, tv); C.append(c[tv].reshape(-1, 3)); N.append(n[tv].reshape(-1, 3)); U.append(p['tuv'].reshape(-1, 2)); M.append(np.full(len(tv) * 3, mats.index(p['m'])))
        if extra: c = extra[i]; n = normals(c, tv); C2.append(c[tv].reshape(-1, 3)); N2.append(n[tv].reshape(-1, 3))
    OUT.update({tag + '_p': np.concatenate(C).astype(np.float32), tag + '_n': np.concatenate(N).astype(np.float32), tag + '_u': np.concatenate(U).astype(np.float32), tag + '_m': np.concatenate(M).astype(np.int16)})
    if extra: OUT.update({tag + '_p2': np.concatenate(C2).astype(np.float32), tag + '_n2': np.concatenate(N2).astype(np.float32)})
    print('SC', tag, len(np.concatenate(M)) // 3, 'triangles', flush=True)
# ================================================================ the pilot, seated. Cockpit space: x right, y forward, z up, eye at (0, 3.92, .89)
K = .266; RP = {'C-PANTS': .16, 'C-NECKWRAP': .14, 'C-GLOVES-BOOTS': .28, 'C-JACKET': .34, 'C-LIFEVEST': .34, 'C-STRAPS': .5, 'H-STRAPS': .28}
L = load('pilot', lambda o: None if 'OPACITYMASK' in o.data.materials[0].name else o.data.materials[0].name, lambda o: next((v for k, v in RP.items() if o.data.materials[0].name.startswith(k)), 1))
turn = lambda c: np.stack([-c[:, 0], -c[:, 1], c[:, 2]], 1) * K                # now facing forward (+y): his left hand is at -x
for p in L: p['co'] = turn(p['co'])
j = lambda x, y, z: (-x * K, -y * K, z * K); JP = {}
for d, s in (('L', 1), ('R', -1)): JP.update({'sh' + d: j(.68 * s, .24, 5.24), 'el' + d: j(1.28 * s, .20, 4.44), 'wr' + d: j(1.90 * s, .02, 3.62), 'fi' + d: j(2.28 * s, -.10, 3.10), 'hi' + d: j(.33 * s, .12, 3.05), 'kn' + d: j(.33 * s, .10, 1.80), 'an' + d: j(.33 * s, .16, .55), 'to' + d: j(.36 * s, -.45, .10)})
JP.update(hip=j(0, .12, 3.05), neck=j(0, .12, 5.50), top=j(0, 0, 6.4)); R = Rig(JP); names = None; back = rot('X', 15); eye = A(0, 3.93, .905); em = A(*j(0, -.32, 5.98))
Hrot = rot('X', -3); neck = eye - Hrot @ (em - R.J['neck']); hip = neck - back @ (R.J['neck'] - R.J['hip'])
q = dict(torso=back, pelvis=rot('X', 60), hip=hip, head=Hrot, handL=A(-.300, 3.86, .575), poleL=A(-.5, -.8, -.7), gripL=A(.05, .9, -.42), handR=A(.035, 4.185, .47), poleR=A(.75, -.2, -.9), gripR=A(-.15, .75, -.12), twistR=-60, footL=A(-.165, 4.50, .13), footR=A(.165, 4.50, .13), kneeL=A(-.15, .2, 1), kneeR=A(.15, .2, 1), toeL=A(0, .7, .5), toeR=A(0, .7, .5))
T = R.pose(q); print('SC hips at', np.round(hip, 3), 'shoulders', np.round(T['uaL'][2], 3)); pos = []; HEAD = ('H-HELMET', 'H-VISOR', 'H-STRAPS', 'H-FACEMASK')
for p in L:
    c = p['co']
    if p['m'].startswith(HEAD): nm, w = ['head'], np.ones((len(c), 1))
    elif p['m'].startswith('H-PIPE'): t = np.clip((c[:, 2] - R.J['neck'][2] + .10) / .16, 0, 1); nm, w = ['torso', 'head'], np.stack([1 - t, t], 1)
    elif p['m'].startswith(('C-LIFEVEST',)): nm, w = ['torso'], np.ones((len(c), 1))
    else: nm, w = R.weights(c, soft=.085, girth=(.165, .075, .045, .10))
    if p['m'].startswith('C-GLOVES'):
        for d, pl in (('L', A(.8, 0, -.6)), ('R', A(-.8, 0, -.6))): m = (c[:, 0] < -.35) if d == 'L' else (c[:, 0] > .35); c = np.where(m[:, None], curl(c, R.J['wr' + d], R.J['fi' + d], 50, pl), c)
    pos.append(R.skin(c, nm, w, T))
hd = [i for i, p in enumerate(L) if p['m'].startswith(HEAD)]; bd = [i for i in range(len(L)) if i not in hd]; put('head', [L[i] for i in hd], [pos[i] for i in hd]); put('body', [L[i] for i in bd], [pos[i] for i in bd]); META['neck'] = [float(v) for v in neck]
if LOOK: PIL = [(L[i], pos[i]) for i in range(len(L))]
# ================================================================ the ground crew: standing height 1.80 m, facing +y
KC = 1.80 / 10.79; bodies = {}
def who(o):                                                                  # every person stands apart: sort the pieces by the nearest body
    if not bodies:
        for b in bpy.context.scene.objects:
            if b.type == 'MESH' and b.data.materials[0].name.startswith('soldier_') and len(b.data.vertices) > 9000: c = sum((b.matrix_world @ Vector(v) for v in b.bound_box), Vector()) / 8; bodies[b.data.materials[0].name] = c
    c = sum((o.matrix_world @ Vector(v) for v in o.bound_box), Vector()) / 8; k = min(bodies, key=lambda n: (bodies[n].xy - c.xy).length); return k if (bodies[k].xy - c.xy).length < 1.6 * SCL[0] and k in ('soldier_yellow', 'soldier_green', 'soldier_red') else None
SCL = [1]; bodies = {}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'crew', 'scene.gltf')); bpy.context.view_layer.update(); b = next(o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.materials[0].name.startswith('soldier_yellow')); h = (b.matrix_world @ Vector(b.bound_box[1]) - b.matrix_world @ Vector(b.bound_box[0])).length; SCL[0] = max((b.matrix_world @ v.co).z for v in b.data.vertices[:]) / 10.79; print('SC crew scale', SCL[0], h)
L = load('crew', who, lambda o: .42 if len(o.data.vertices) > 5000 else .55 if len(o.data.vertices) > 700 else 1); J = lambda x, y, z: (-x * KC, -y * KC, z * KC); JC = {}
for d, s in (('L', 1), ('R', -1)): JC.update({'sh' + d: J(.98 * s, .10, 8.55), 'el' + d: J(1.42 * s, .12, 6.85), 'wr' + d: J(1.72 * s, -.10, 5.25), 'fi' + d: J(1.85 * s, -.25, 4.20), 'hi' + d: J(.50 * s, .0, 5.35), 'kn' + d: J(.56 * s, .0, 3.0), 'an' + d: J(.58 * s, .10, .75), 'to' + d: J(.62 * s, -.70, .20)})
JC.update(hip=J(0, 0, 5.35), neck=J(0, .08, 9.15), top=J(0, 0, 10.4)); RC = Rig(JC); up = A(0, 0, 1); hp = RC.J['hip']; F = {d: RC.J['an' + d] for d in 'LR'}; H0 = {d: RC.J['wr' + d] for d in 'LR'}
stand = dict(hip=hp, handL=H0['L'] + A(.03, .02, 0), handR=H0['R'] + A(-.03, .02, 0), poleL=A(-.4, -1, 0), poleR=A(.4, -1, 0), footL=F['L'], footR=F['R'], kneeL=A(0, 1, 0), kneeR=A(0, 1, 0))
P = lambda **k: {**stand, **k}
POSE = dict(stand=stand,
    # engines up: arm high, two fingers turning; left arm out to the side
    run=P(torso=rot('X', 4), handR=A(.34, .10, 2.02), poleR=A(1, .2, -.2), gripR=A(-.1, .05, 1), handL=A(-.62, .12, 1.12), poleL=A(-.3, -1, -.3), gripL=A(-1, .2, -.1), footL=F['L'] + A(-.10, .10, 0), footR=F['R'] + A(.10, -.12, 0)),
    # launch: deep lunge, arm and hand pointing down the runway
    launch=P(torso=rot('X', -38), pelvis=rot('X', -8), head=rot('X', -4), hip=hp + A(0, .16, -.36), handR=A(.16, 1.26, 1.02), poleR=A(1, 0, -.4), gripR=A(0, 1, .02), handL=A(-.30, -.36, .86), poleL=A(-1, -.6, .3), footR=A(.12, .62, F['R'][2]), kneeR=A(.1, 1, .5), footL=A(-.14, -.72, F['L'][2] + .05), kneeL=A(0, .6, -.4), toeL=A(0, .5, -.42)),
    salute=P(handR=A(.135, .16, 1.625), poleR=A(1, .15, -.35), gripR=A(-.75, .1, .55), handL=H0['L'] + A(.06, .02, -.01)),
    kneel=P(hip=hp + A(0, -.02, -.44), torso=rot('X', -10), head=rot('X', 0), footR=A(.13, .34, F['R'][2]), kneeR=A(.1, 1, .4), footL=A(-.13, -.40, F['L'][2] + .06), kneeL=A(0, .9, -.3), toeL=A(0, .35, -.6), handR=A(.52, .34, 1.22), poleR=A(.6, -.4, -1), gripR=A(.5, .6, .5), handL=A(-.17, .30, .60), poleL=A(-1, -.2, 0)))
def armset(co, tv, cut):
    """below the armpits: everything that hangs together with a hand is arm"""
    _, inv = np.unique(np.round(co * 5000).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; z = np.zeros(n); z[inv] = co[:, 2]; par = np.arange(n); e = np.concatenate([tv[:, [0, 1]], tv[:, [1, 2]]]); e = inv[e]; e = e[(z[e] < cut).all(1)]
    while True:
        a, b = par[e[:, 0]], par[e[:, 1]]; m = np.minimum(a, b); q = par.copy(); np.minimum.at(q, a, m); np.minimum.at(q, b, m); q = q[q]
        if (q == par).all(): break
        par = q
    g = par[inv]; ids = [g[np.argmin(np.linalg.norm(co - RC.J['fi' + d], axis=1))] for d in 'LR']; low = co[:, 2] < cut; print('SC arm points', int(np.isin(g, ids).sum()), 'of', len(co)); return np.isin(g, ids) & low, low
def person(col, tag, a, b2=None):
    q = [p for p in L if p['k'] == col]; c0 = next(p for p in q if p['m'].startswith('soldier_'))['co']; mid = A((c0[:, 0].min() + c0[:, 0].max()) / 2, np.median(c0[:, 1]), 0); k = 1.80 / c0[:, 2].max(); out = []
    if 'rest' not in q[0]:
        for p in q: c = (p['co'] - mid) * k; p['rest'] = np.stack([-c[:, 0], -c[:, 1], c[:, 2]], 1)
    for ps in (a, b2):
        if ps is None: continue
        T = RC.pose(POSE[ps]); r = []
        for p in q:
            c = p['rest']; lo = c[:, 2].min()
            if p['m'].startswith('soldier_'): nm, w = RC.weights(c, soft=.09, girth=(.175, .075, .04, .11), sep=armset(c, p['tv'], 7.7 * KC))
            elif lo > 1.42: nm, w = ['head'], np.ones((len(c), 1))
            else: t = np.clip((c[:, 2] - 1.42) / .12, 0, 1); nm, w = ['torso', 'head'], np.stack([1 - t, t], 1)
            r.append(RC.skin(c, nm, w, T))
        out.append(r)
    put(tag, q, *out); return q, out
SHOW = [person('soldier_yellow', 'yellow', 'run', 'launch'), person('soldier_green', 'green', 'kneel'), person('soldier_red', 'red', 'stand', 'salute')]
np.savez_compressed(os.path.join(SRC, 'baked', 'people.npz'), **OUT); json.dump(META, open(os.path.join(SRC, 'baked', 'people.json'), 'w')); print('SC saved', META['mats'])
if LOOK:                                                                     # quick picture of everybody
    bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene; COL = SC.collection
    def show(p, co, off, c):
        me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v + off) for v in co], [], [tuple(t) for t in p['tv']]); me.shade_smooth(); o = bpy.data.objects.new('m', me); COL.objects.link(o); m = bpy.data.materials.new('m'); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .5; me.materials.append(m)
    for p, c in PIL: show(p, c, A(0, -3.9, .3), (.05, .05, .05) if 'VISOR' in p['m'] else (.35, .36, .33))
    x = 1.3
    for q, out in SHOW:
        for r in out:
            for p, c in zip(q, r): show(p, c, A(x, 0, 0), dict(soldier_yellow=(.7, .5, .05), soldier_green=(.1, .35, .1), soldier_red=(.6, .06, .04))[p['k']] if p['m'].startswith(('soldier', 'helmet')) else (.12, .12, .12))
            x += 1.45
    SC.render.engine = 'CYCLES'; SC.cycles.samples = 14; SC.cycles.use_denoising = True; W = bpy.data.worlds.new('w'); SC.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[1].default_value = .8; W.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, 1, 1); l = bpy.data.lights.new('s', 'SUN'); l.energy = 3; lo = bpy.data.objects.new('s', l); COL.objects.link(lo); lo.rotation_euler = (.9, .2, 2.4)
    cm = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cm); COL.objects.link(co); SC.camera = co; cm.type = 'ORTHO'; cm.ortho_scale = 8.6; SC.render.resolution_x = 1700; SC.render.resolution_y = 430
    for n, a in (('f', 200), ('s', 90)):
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), .12)); 
        if n == 's': cm.ortho_scale = 4.2; [setattr(o, 'location', (0, (o.data.vertices[0].co.x // 1.45) * 0, 0)) for o in COL.objects if o.type == 'MESH']
        co.location = Vector((3.5 if n == 'f' else 0, 0, .95)) + d * 20; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); SC.render.filepath = os.path.join(SRC, 'baked', f'people_{n}.png')
        if n == 'f': bpy.ops.render.render(write_still=True)
