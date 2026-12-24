"""Build the F/A-18E cockpit: assets-src/baked/cockpit.* (then run pack_cockpit.py).
    tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_cockpit.py -- [look | bake]
Positions and sizes are read off NASA's drawing "F/A-18 Hornet cockpit" (ARC-1993-AC83-0499-34, public domain): px() takes its pixel positions.
look = quick path-traced picture from the pilot's eye, bake = textures and mesh for the game."""
import bpy, bmesh, math, os, sys, json, random, time
import numpy as np
from mathutils import Vector, Matrix
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = os.path.join(ROOT, 'assets-src', 'baked'); T0 = time.time()
MODE = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'look'; random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene; COL = SC.collection
# ---------------------------------------------------------------- frames. Blender: x right, y forward, z up. The eye is at (0, 3.92, .89)
EYE = Vector((0, 3.92, .89)); MM = .001; PXM = 1.214 * MM; TILT = math.radians(13)
class Frame:                                                                # a flat panel: o origin, u right, v up, n towards the pilot
    def __init__(s, o, u, v): s.o, s.u, s.v = Vector(o), Vector(u).normalized(), Vector(v).normalized(); s.n = s.u.cross(s.v)
    def at(s, a, b, d=0): return s.o + s.u * a + s.v * b + s.n * d
    def mat(s, a, b, d=0): m = Matrix((s.u, s.v, s.n)).transposed().to_4x4(); m.translation = s.at(a, b, d); return m
MAIN = Frame((0, EYE.y + .665, EYE.z), (1, 0, 0), (0, math.sin(TILT), math.cos(TILT)))
def px(x, y): return ((x - 612) * PXM, (262 - y) * PXM)
# ---------------------------------------------------------------- materials (names only here; shaders are made at the end)
MATS = {}
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n)
    return MATS[n]
OBJ = []
def obj(bm, name, m, group='A', M=None, smooth=.7):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if M: me.transform(M)
    o = bpy.data.objects.new(name, me); COL.objects.link(o); me.materials.append(mat(m)); o['g'] = group; me.shade_smooth(); me.set_sharp_from_angle(angle=smooth); OBJ.append(o); return o
def bev(bm, w, seg=2, edges=None):
    if w > 0: bmesh.ops.bevel(bm, geom=edges or bm.edges[:], offset=w, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
def box(F, a, b, w, h, d0, d1, m, r=.8 * MM, g='A', seg=2, corner=0, rot=0):
    """rounded box centred at a, b on frame F, from depth d0 to d1"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * h, (d0 + d1) / 2 + v.co.z * (d1 - d0)))
    if corner: bev(bm, corner, 5, [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6])
    bev(bm, r, seg, [e for e in bm.edges if e.calc_face_angle(0) > .5] if corner else None)
    return obj(bm, 'box', m, g, F.mat(a, b) @ Matrix.Rotation(rot, 4, 'Z'))
def ring_box(F, a, b, w, h, iw, ih, d0, d1, m, r=1 * MM, g='A', corner=4 * MM):
    """a frame with a hole in it (display surround)"""
    bm = bmesh.new(); co = lambda W, H, z: [bm.verts.new((x * W / 2, y * H / 2, z)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    o0, o1, i1, i0 = co(w, h, d0), co(w, h, d1), co(iw, ih, d1), co(iw, ih, d0)
    for i in range(4):
        j = (i + 1) % 4
        for A, B in ((o0, o1), (o1, i1), (i1, i0)): bm.faces.new((A[i], A[j], B[j], B[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); vert = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6]
    bev(bm, corner, 4, vert); bev(bm, r, 2, [e for e in bm.edges if not e.is_boundary and e.calc_face_angle(0) > .6]); return obj(bm, 'surround', m, g, F.mat(a, b))
def cyl(F, a, b, rad, d0, d1, m, g='A', seg=28, r=.5 * MM, r2=None, rot=0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=rad, radius2=rad if r2 is None else r2, depth=d1 - d0, matrix=Matrix.Translation((0, 0, (d0 + d1) / 2)))
    bev(bm, r, 2, [e for e in bm.edges if e.calc_face_angle(0) > 1]); return obj(bm, 'cyl', m, g, F.mat(a, b) @ Matrix.Rotation(rot, 4, 'Z'))
def screw(F, a, b, rad=2.6 * MM, d=0, g='A', m='steel'):
    cyl(F, a, b, rad, d - .2 * MM, d + .7 * MM, m, g, 14, .25 * MM); q = random.random() * 3
    for k in (0, math.pi / 2): box(F, a, b, rad * 1.35, rad * .28, d + .55 * MM, d + .74 * MM, 'dark', 0, g, rot=q + k)
def dzus(F, a, b, d=0, g='B'):                                              # quarter-turn fastener with a slot
    cyl(F, a, b, 4.2 * MM, d - .2 * MM, d + .9 * MM, 'steel', g, 18, .3 * MM); box(F, a, b, 6.4 * MM, 1.1 * MM, d + .7 * MM, d + .95 * MM, 'dark', 0, g, rot=random.random() * 3)
def knob(F, a, b, rad, h, d=0, g='A', m='knob', turn=None, line=True):
    """knurled knob with a skirt and a white pointer"""
    turn = random.uniform(-2.2, 2.2) if turn is None else turn; n = 24; bm = bmesh.new(); L = []
    for z, k in ((0, 1.0), (h * .92, .93), (h, .80)): L.append([bm.verts.new((math.cos(i / (n * 2) * 6.2832) * rad * k * (1 if i % 2 else .93), math.sin(i / (n * 2) * 6.2832) * rad * k * (1 if i % 2 else .93), z)) for i in range(n * 2)])
    for A, B in zip(L, L[1:]):
        for i in range(n * 2): bm.faces.new((A[i], A[(i + 1) % (n * 2)], B[(i + 1) % (n * 2)], B[i]))
    bm.faces.new(L[-1]); obj(bm, 'knob', m, g, F.mat(a, b, d) @ Matrix.Rotation(turn, 4, 'Z'), .9); cyl(F, a, b, rad * 1.22, d, d + h * .16, m, g, 32, .4 * MM)
    if line: M = F.mat(a, b, d) @ Matrix.Rotation(turn, 4, 'Z'); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, rad * .52, h + .05 * MM)) @ Matrix.Diagonal((rad * .13, rad * .72, .3 * MM, 1))); obj(bm, 'mark', 'white', g, M)
def toggle(F, a, b, d=0, g='A', tilt=None, L=15 * MM, cap=None):
    """bat-handle switch with its nut"""
    tilt = random.choice((-.42, .42)) if tilt is None else tilt; cyl(F, a, b, 5.6 * MM, d, d + 2.2 * MM, 'steel', g, 6, .4 * MM, rot=random.random()); cyl(F, a, b, 3.4 * MM, d + 2 * MM, d + 4.4 * MM, 'steel', g, 18, .3 * MM)
    bm = bmesh.new(); P = [(0, 1.3), (.25, 1.4), (.6, 2.0), (.85, 2.6), (.95, 2.45), (1, 1.6)]; n = 14; R = [[bm.verts.new((math.cos(i / n * 6.2832) * r * MM, math.sin(i / n * 6.2832) * r * MM, z * L)) for i in range(n)] for z, r in P]
    for A, B in zip(R, R[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    bm.faces.new(R[-1]); obj(bm, 'bat', cap or 'steel', g, F.mat(a, b, d + 3 * MM) @ Matrix.Rotation(-tilt, 4, 'X'))
def button(F, a, b, w, h, d=0, g='A', m='button', H=4 * MM): box(F, a, b, w + 2 * MM, h + 2 * MM, d - 1 * MM, d + .5 * MM, 'dark', .3 * MM, g); box(F, a, b, w, h, d - 1 * MM, d + H, m, 1.0 * MM, g, 3, 1.4 * MM)
def plate(F, pts, d0, d1, m, r=1.2 * MM, g='A'):
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, d1)) for x, y in pts]); f.normal_update()
    if f.normal.z < 0: f.normal_flip()
    ex = bmesh.ops.extrude_face_region(bm, geom=[f])['geom']; bmesh.ops.translate(bm, verts=[v for v in ex if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, d0 - d1)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bev(bm, r, 2, [e for e in bm.edges if e.calc_face_angle(0) > .5]); return obj(bm, 'plate', m, g, F.mat(0, 0))
RECT, LAMP, GAUGE, MARK = {}, {}, {}, []                                    # what the game draws: screens, lamps, dials; MARK = lettering
def screen(name, F, a, b, w, h, d): c = F.at(a, b, d); RECT[name] = dict(c=list(c), u=list(F.u), v=list(F.v), w=w, h=h)
def text(F, a, b, s, mm=2.7, g='A', col='w', al='c', rot=0): MARK.append((F, a, b, s, mm * (1.42 if g == 'A' else 1.6), g, col, al, rot))
# ================================================================ main panel
def poly(L): return [px(*p) for p in L]
plate(MAIN, poly([(346, 578), (346, 482), (398, 402), (430, 380), (490, 358), (536, 356), (536, 578)]), -12 * MM, 0, 'panel')
plate(MAIN, poly([(880, 578), (880, 482), (828, 402), (796, 380), (736, 358), (692, 356), (692, 578)]), -12 * MM, 0, 'panel')
plate(MAIN, poly([(538, 356), (690, 356), (690, 578), (538, 578)]), -14 * MM, -2 * MM, 'panel')
BACK = [px(346, 585), px(346, 482), px(398, 402), px(430, 380), px(490, 352), px(736, 352), px(828, 402), px(880, 482), px(880, 585)]; plate(MAIN, BACK, -30 * MM, -13 * MM, 'dark', 0)
LOW = Frame(MAIN.at(*px(612, 577), 0), (1, 0, 0), (0, math.sin(math.radians(20)), math.cos(math.radians(20)))); lp = lambda x, y: ((x - 612) * PXM, (577 - y) * PXM)
plate(LOW, [lp(*p) for p in [(336, 582), (523, 582), (523, 712), (336, 712)]], -12 * MM, 0, 'panel'); plate(LOW, [lp(*p) for p in [(695, 582), (888, 582), (888, 716), (695, 716)]], -12 * MM, 0, 'panel')
plate(LOW, [lp(*p) for p in [(525, 582), (693, 582), (693, 770), (525, 770)]], -4 * MM, 10 * MM, 'panel')
def display(F, a, b, size, scr, d, name, top=True):
    """a display unit: surround, twenty push buttons, corner knobs, screws"""
    W = size * 1.0; ring_box(F, a, b, W, W * 1.04, scr, scr, d, d + 22 * MM, 'unit', 1.6 * MM, 'A', 5 * MM); ring_box(F, a, b, scr + 7 * MM, scr + 7 * MM, scr - 1 * MM, scr - 1 * MM, d + 18 * MM, d + 24 * MM, 'unit', .8 * MM, 'A', 5 * MM)
    e = (W / 2 + scr / 2) / 2 + 1.2 * MM; s = scr * .165
    for k in range(5):
        t = (k - 2) * s
        for x, y in ((t, e), (t, -e), (e, t), (-e, t)): button(F, a + x, b + y, 9.2 * MM, 9.2 * MM, d + 22 * MM); 
    for x, y in ((-1, -1), (1, -1)): knob(F, a + x * e, b + y * e, 5.2 * MM, 10 * MM, d + 22 * MM)
    if top: knob(F, a, b + W * .55 + 2 * MM, 6.5 * MM, 11 * MM, 0); text(F, a - 17 * MM, b + W * .55 + 4 * MM, 'NIGHT', 2.4); text(F, a, b + W * .55 + 13 * MM, 'AUTO', 2.4); text(F, a + 16 * MM, b + W * .55 + 4 * MM, 'DAY', 2.4)
    text(F, a - e + 13 * MM, b - e - 1 * MM, 'BRT', 2.3); text(F, a + e - 14 * MM, b - e - 1 * MM, 'CONT', 2.3); screen(name, F, a, b, scr - 1 * MM, scr - 1 * MM, d + 16.5 * MM)
    for x, y in ((-1, 1), (1, 1)): screw(F, a + x * e, b + y * e, 2.6 * MM, d + 22 * MM)
DDI = .170
for cx, n in ((458, 'ddiL'), (772, 'ddiR')):
    a, b = px(cx, 478); display(MAIN, a, b, DDI, .131, 0, n)
    for x in (-52, 52): box(MAIN, a + x * PXM, b - .100, 26 * MM, 14 * MM, -1 * MM, 3 * MM, 'panel', 1 * MM, corner=3 * MM); cyl(MAIN, a + x * PXM, b - .100, 5 * MM, 0, 5.5 * MM, 'steel', seg=6); 
    box(MAIN, a, b - .099, 66 * MM, 7 * MM, 0, 7 * MM, 'steel', 2.5 * MM)
display(LOW, *lp(609, 666), .188, .152, 10 * MM, 'mpcd', False)
# up-front control display: a touch screen with keys around it
a, b = px(613, 438); ring_box(MAIN, a, b, 178 * MM, 124 * MM, 118 * MM, 92 * MM, -2 * MM, 20 * MM, 'unit', 1.6 * MM); screen('ufcd', MAIN, a, b, 118 * MM, 92 * MM, 15 * MM)
for sx in (-1, 1):
    for k, y in enumerate((38, 13, -13)): button(MAIN, a + sx * 73 * MM, b + y * MM, 12 * MM, 10 * MM, 20 * MM)
    knob(MAIN, a + sx * 73 * MM, b - 42 * MM, 7.5 * MM, 13 * MM, 20 * MM)
text(MAIN, a - 73 * MM, b - 29.5 * MM, 'COMM 1', 2.3); text(MAIN, a + 73 * MM, b - 29.5 * MM, 'COMM 2', 2.3)
a, b = px(613, 498)
for i, t in enumerate(('A/P', 'IFF', 'TCN', 'ILS', 'D/L', 'BCN', 'ON')): button(MAIN, a + (i - 3) * 21 * MM, b - 6 * MM, 15 * MM, 9.5 * MM, -2 * MM, H=6 * MM); text(MAIN, a + (i - 3) * 21 * MM, b - 6 * MM, t, 3.1)
box(MAIN, *px(613, 547), 178 * MM, 70 * MM, -2 * MM, 5 * MM, 'unit', 1.2 * MM, corner=3 * MM)
for i, (t, u, l) in enumerate((('HUD', 'NORM', 'REJ'), ('BRT', '', 'OFF'), ('BLACK LVL', '', ''), ('AOA', 'BRT', 'DIM'), ('ALT', 'BARO', 'RDR'), ('ATT', 'INS', 'STBY'))):
    a, b = px(613, 545); a += (i - 2.5) * 28 * MM; text(MAIN, a, b + 24 * MM, t, 2.6); text(MAIN, a, b + 15 * MM, u, 2.1); text(MAIN, a, b - 16 * MM, l, 2.1); (knob(MAIN, a, b, 6.4 * MM, 12 * MM, 5 * MM) if i in (1, 2, 3) else toggle(MAIN, a, b, 5 * MM))
for x, y in ((-82, 29), (82, 29), (-82, -29), (82, -29)): a, b = px(613, 547); screw(MAIN, a + x * MM, b + y * MM, 2.8 * MM, 5 * MM)
# warning lights above the displays: FIRE, MASTER CAUTION and the small caption blocks
def caption(F, a, b, rows, w, h, name, d=2 * MM):
    box(F, a, b, w * len(rows[0]) + 4 * MM, h * len(rows) + 4 * MM, 0, d, 'dark', .6 * MM)
    for j, r in enumerate(rows):
        for i, t in enumerate(r): x, y = a + (i - (len(r) - 1) / 2) * w, b - (j - (len(rows) - 1) / 2) * h; box(F, x, y, w - 1.6 * MM, h - 1.6 * MM, d - .5 * MM, d + 2 * MM, 'lens', .5 * MM); LAMP[name + t] = dict(c=list(F.at(x, y, d + 2.2 * MM)), u=list(F.u), v=list(F.v), w=w - 2 * MM, h=h - 2 * MM, t=t)
caption(MAIN, *px(452, 387), [['FIRE L']], 24 * MM, 15 * MM, 'L:', 6 * MM); caption(MAIN, *px(481, 387), [['MASTER CAUTION']], 24 * MM, 15 * MM, 'L:', 6 * MM); caption(MAIN, *px(515, 387), [['GO', 'NO GO'], ['L BAR', 'REC'], ['XMIT', 'ASPJ']], 17.5 * MM, 8.4 * MM, 'L:')
caption(MAIN, *px(748, 390), [['APU FIRE']], 24 * MM, 15 * MM, 'R:', 6 * MM); caption(MAIN, *px(777, 390), [['FIRE R']], 24 * MM, 15 * MM, 'R:', 6 * MM); caption(MAIN, *px(716, 387), [['RCDR ON', 'DISP'], ['SAM', 'AI'], ['AAA', 'CW']], 17.5 * MM, 8.4 * MM, 'R:')
# left edge: master mode, master arm, emergency jettison. right edge: sensor switches
a, b = px(367, 498); caption(MAIN, a, b + 14 * MM, [['A/A'], ['A/G']], 19 * MM, 12 * MM, 'M:', 4 * MM); text(MAIN, a, b - 6 * MM, 'ARM', 2.6); toggle(MAIN, a, b - 19 * MM, tilt=-.42, L=17 * MM); text(MAIN, a, b - 32 * MM, 'SAFE', 2.6); text(MAIN, a + 13.5 * MM, b - 19 * MM, 'MASTER', 2.2, rot=90)
a, b = px(366, 552); cyl(MAIN, a, b, 16 * MM, 0, 3 * MM, 'stripe', seg=40); cyl(MAIN, a, b, 12.5 * MM, 0, 9 * MM, 'dark', seg=40, r=1.6 * MM); text(MAIN, a, b + 21 * MM, 'EMERG JETT', 2.4)
a, b = px(860, 480); text(MAIN, a, b + 17 * MM, 'IR COOL', 2.4); toggle(MAIN, a, b + 3 * MM); text(MAIN, a, b - 11 * MM, 'OFF', 2.1); text(MAIN, a, b - 25 * MM, 'MAP GAIN', 2.4); knob(MAIN, a, b - 37 * MM, 7 * MM, 11 * MM); text(MAIN, a, b - 55 * MM, 'HMD', 2.4); knob(MAIN, a, b - 67 * MM, 6 * MM, 11 * MM); text(MAIN, a, b - 80 * MM, 'OFF     BRT', 2.0)
for p in ((352, 566), (874, 566), (352, 494), (874, 492), (408, 404), (818, 404), (498, 363), (728, 363)): screw(MAIN, *px(*p), 3 * MM)
# lower left: station select and the engine and fuel display
a, b = lp(361, 645); box(LOW, a, b, 42 * MM, 138 * MM, 0, 4 * MM, 'unit', 1.2 * MM, corner=3 * MM); text(LOW, a, b + 60 * MM, 'STATION', 2.6); text(LOW, a, b + 55 * MM, 'JETT SELECT', 2.2)
for j, r in enumerate((('CTR',), ('LI', 'RI'), ('LO', 'RO'))):
    for i, t in enumerate(r): x, y = a + (i - (len(r) - 1) / 2) * 17 * MM, b + (42 - j * 17) * MM; button(LOW, x, y, 13 * MM, 12 * MM, 4 * MM); text(LOW, x, y, t, 2.8)
for j, t in enumerate(('NOSE', 'LEFT', 'RIGHT')): LAMP['G:' + t] = dict(c=list(LOW.at(a + (0 if j == 0 else (-9 if j == 1 else 9)) * MM, b - (12 if j == 0 else 24) * MM, 5.2 * MM)), u=list(LOW.u), v=list(LOW.v), w=15 * MM, h=8.5 * MM, t=t); box(LOW, a + (0 if j == 0 else (-9 if j == 1 else 9)) * MM, b - (12 if j == 0 else 24) * MM, 16 * MM, 9.5 * MM, 3 * MM, 5 * MM, 'lens', .5 * MM)
for j, t in enumerate(('HALF', 'FULL', 'FLAPS')): LAMP['F:' + t] = dict(c=list(LOW.at(a + (j - 1) * 13 * MM, b - 40 * MM, 5.2 * MM)), u=list(LOW.u), v=list(LOW.v), w=11.5 * MM, h=8 * MM, t=t); box(LOW, a + (j - 1) * 13 * MM, b - 40 * MM, 12.2 * MM, 9 * MM, 3 * MM, 5 * MM, 'lens', .5 * MM)
a, b = lp(455, 647); ring_box(LOW, a, b, 152 * MM, 138 * MM, 118 * MM, 102 * MM, 0, 16 * MM, 'unit', 1.6 * MM); screen('efd', LOW, a, b, 118 * MM, 102 * MM, 11 * MM)
for sx in (-1, 1):
    for k in range(4): button(LOW, a + sx * 67.5 * MM, b + (36 - k * 24) * MM, 8.5 * MM, 10 * MM, 16 * MM)
for x, y in ((-68, 61), (68, 61), (-68, -61), (68, -61)): screw(LOW, a + x * MM, b + y * MM, 2.6 * MM, 16 * MM)
# lower right: standby attitude, threat display, airspeed, altimeter, climb
def dial(name, F, a, b, r, sq, hi=0): 
    box(F, a, b, sq, sq, 0, 7 * MM, 'unit', 1.4 * MM, corner=5 * MM); bm = bmesh.new(); n = 48; P = [(r * 1.16, 7), (r * 1.13, 11.5 + hi), (r * 1.05, 12.2 + hi), (r * 1.0, 10.8 + hi), (r * .985, 6.8)]; R = [[bm.verts.new((math.cos(i / n * 6.2832) * q, math.sin(i / n * 6.2832) * q, z * MM)) for i in range(n)] for q, z in P]
    for A, B in zip(R, R[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    obj(bm, 'bezel', 'bezel', 'A', F.mat(a, b)); cyl(F, a, b, r * 1.0, 1 * MM, 7.1 * MM, 'black', seg=48, r=0); GAUGE[name] = dict(c=list(F.at(a, b, 7.4 * MM)), u=list(F.u), v=list(F.v), r=r * .985, glass=(3.6 + hi) * MM)
    for x in (-1, 1):
        for y in (-1, 1): screw(F, a + x * (sq / 2 - 5.5 * MM), b + y * (sq / 2 - 5.5 * MM), 2.5 * MM, 7 * MM)
dial('adi', LOW, *lp(743, 620), 32 * MM, 84 * MM, 5); dial('rwr', LOW, *lp(824, 620), 34 * MM, 84 * MM); dial('asi', LOW, *lp(727, 682), 25 * MM, 64 * MM); dial('alt', LOW, *lp(783, 682), 25 * MM, 64 * MM); dial('vsi', LOW, *lp(840, 682), 25 * MM, 64 * MM)
a, b = lp(743, 620); knob(LOW, a + 31 * MM, b - 31 * MM, 7 * MM, 12 * MM, 7 * MM, line=False); knob(LOW, *[q + w for q, w in zip(lp(783, 682), (23 * MM, -23 * MM))], 5 * MM, 9 * MM, 7 * MM, line=False)
for x, y in ((342, 590), (517, 590), (517, 705), (342, 705), (701, 590), (882, 590), (701, 710), (882, 710), (532, 590), (686, 590), (532, 762), (686, 762)): screw(LOW, *lp(x, y), 3 * MM, 10 * MM if 524 < x < 694 else 0)
# ================================================================ head-up display
HF = Frame(MAIN.at(*px(613, 352), 0), (1, 0, 0), (0, 0, 1))
box(HF, 0, -4 * MM, 204 * MM, 30 * MM, -210 * MM, -4 * MM, 'black', 4 * MM, corner=8 * MM); box(HF, 0, 9 * MM, 178 * MM, 10 * MM, -190 * MM, -22 * MM, 'black', 3 * MM); ring_box(HF, 0, -2 * MM, 204 * MM, 34 * MM, 150 * MM, 20 * MM, -6 * MM, 1 * MM, 'black', 1.2 * MM)
for s in (-1, 1):                                                          # side arms that hold the glass
    bm = bmesh.new(); L = [(-.004, .012), (.018, .060), (.028, .192), (.022, .200), (.008, .200), (-.012, .066), (-.030, .012)]; f = [[bm.verts.new((s * (103 + k) * MM, -y - .010, z - .004)) for y, z in L] for k in (-2.4, 2.4)]
    bm.faces.new(f[0]); bm.faces.new(f[1][::-1]); n = len(L)
    for i in range(n): bm.faces.new((f[0][i], f[1][i], f[1][(i + 1) % n], f[0][(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bev(bm, 1.2 * MM, 2, [e for e in bm.edges if e.calc_face_angle(0) > .5]); obj(bm, 'arm', 'black', 'A', Matrix.Translation(HF.o)); cyl(Frame(HF.o + Vector((s * 101 * MM, .012, .060)), (0, -s, 0), (0, 0, 1)), 0, 0, 4 * MM, -1 * MM, 6 * MM, 'steel', seg=18)
HUD = dict(c=list(HF.o + Vector((0, .012, .108))), w=.2016, h=.184, tilt=.12)
cyl(HF, 0, 20 * MM, 9 * MM, -60 * MM, 4 * MM, 'black', seg=28, r=1.5 * MM); cyl(HF, 0, 20 * MM, 6 * MM, 2 * MM, 5 * MM, 'glassblk', seg=24)      # camera
AF = Frame(HF.o + Vector((-117 * MM, -.018, .052)), (1, 0, .0), (0, .1, 1)); box(AF, 0, 0, 13 * MM, 48 * MM, -12 * MM, 0, 'black', 1.6 * MM, corner=3 * MM)
for i, t in enumerate(('V', 'O', 'A')): LAMP['AOA:' + t] = dict(c=list(AF.at(0, (15 - i * 15) * MM, .6 * MM)), u=list(AF.u), v=list(AF.v), w=10 * MM, h=11 * MM, t=t)
# ================================================================ glare shield: one padded hood over both displays, cut out for the head-up display
def hood():
    bm = bmesh.new(); nx, ny = 97, 26; V = []; W = .326
    def top(x):                                                              # height of the hood's edge above the panel, from the drawing's outline
        q = abs(x) / PXM; h = [(0, 352), (76, 352), (118, 350), (178, 372), (214, 396), (240, 436), (264, 474), (285, 520)]; y = np.interp(q, [p[0] for p in h], [p[1] for p in h]); return (262 - y) * PXM + .014
    for i in range(nx):
        x = -W + 2 * W * i / (nx - 1); row = []; t = top(x); near = -.118 * (1 - .80 * (abs(x) / W) ** 5)
        if abs(x) < .110: near = .012
        elif abs(x) < .126: near = .012 + (near - .012) * ((abs(x) - .110) / .016) ** .7
        for j in range(ny):
            k = j / (ny - 1); y = near + (.50 - near) * k; fall = .11 * max(0, k - .25) ** 1.5 + .010 * math.exp(-k * 14); zb = MAIN.at(x, t).z; yb = MAIN.at(x, t).y; bulge = .012 * math.sin(min(1, k * 3) * math.pi / 2)
            row.append(bm.verts.new((x * (1 - .16 * k), yb + y, zb + bulge - fall - .012 * (1 - min(1, k * 9)) ** 2)))
        V.append(row)
    for i in range(nx - 1):
        for j in range(ny - 1): bm.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); f = max(bm.faces, key=lambda f: f.calc_center_median().z); f.normal_update()
    if f.normal.z < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    o = obj(bm, 'hood', 'hood', 'B', None, 3); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .011; m.offset = -1; b = o.modifiers.new('b', 'BEVEL'); b.width = .005; b.segments = 3; b.limit_method = 'ANGLE'; b.angle_limit = .9; return o
hood()
# ================================================================ canopy bow with mirrors, handles, compass; sills
def sweep(P, sec, m, g='B', up=None, closed=False):
    """sweep a cross section (list of x, y) along points P"""
    bm = bmesh.new(); R = []; n = len(P)
    for i, p in enumerate(P):
        t = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized(); a = (up or Vector((0, 1, 0))); s = t.cross(a).normalized(); a = s.cross(t); R.append([bm.verts.new(p + s * x + a * y) for x, y in sec])
    k = len(sec)
    for A, B in zip(R, R[1:]):
        for i in range(k): bm.faces.new((A[i], A[(i + 1) % k], B[(i + 1) % k], B[i]))
    bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj(bm, 'sweep', m, g, None, .6)
def rr(w, h, r, n=4): return [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in [(a0 + i / n) * math.pi / 2 for i in range(n + 1)]]
BY, BW, BT, BB = EYE.y + .47, .400, 1.215, .625
bowp = lambda q: Vector((-math.cos(q) * BW * (1 + .03 * math.sin(q * 2) ** 2), BY - .05 * (1 - math.sin(q)) , BB + (BT - BB) * math.sin(q) ** .92))
sweep([bowp(math.pi * i / 72) if 0 < i < 72 else bowp(math.pi * min(max(i / 72, .002), .998)) for i in range(73)], rr(.046, .030, .007), 'frame'); sweep([bowp(math.pi * min(max(i / 72, .002), .998)) + Vector((0, .016, .0)) for i in range(73)], rr(.034, .012, .003), 'seal')
for i in range(3, 70, 3): q = math.pi * i / 72; p = bowp(q); n = Vector((math.cos(q), 0, -math.sin(q))); F = Frame(p + Vector((0, -.0152, 0)) + n * .012, (math.sin(q), 0, math.cos(q)), (-math.cos(q), 0, math.sin(q))); screw(F, 0, 0, 2.7 * MM, 0, 'B')
MIR = []
def mirror(q, w, h, name):
    p = bowp(q); inward = Vector((math.cos(q), 0, -math.sin(q))); c = p + inward * (.026 + h / 2) + Vector((0, -.022, 0)); n = (EYE + Vector((0, -.05, 0)) - c).normalized(); n = (n + Vector((0, -.6, 0))).normalized(); u = (Vector((math.sin(q), 0, math.cos(q))) if name != 'mid' else Vector((1, 0, 0))); v = n.cross(u).normalized(); u = v.cross(n).normalized(); F = Frame(c, u, v)
    box(F, 0, 0, w, h, -14 * MM, 0, 'black', 3 * MM, 'B', 3, h * .32); box(F, 0, 0, .020, .018, -.034, -.010, 'black', 2 * MM, 'B'); MIR.append(dict(c=list(F.at(0, 0, 1 * MM)), u=list(u), v=list(v), w=w - 8 * MM, h=h - 8 * MM))
mirror(math.pi / 2, .150, .042, 'mid'); mirror(math.pi * .245, .125, .044, 'l'); mirror(math.pi * .755, .125, .044, 'r')
q = math.pi * .39; p = bowp(q); F = Frame(p + Vector((0, -.026, 0)), (math.sin(q), 0, math.cos(q)), (-math.cos(q), 0, math.sin(q))); cyl(Frame(F.at(0, 0, 0), F.v, F.n), 0, 0, 15 * MM, -26 * MM, 26 * MM, 'black', 'B', 28, 2 * MM); cyl(F, 0, 0, 10.5 * MM, 10 * MM, 15.5 * MM, 'glassblk', 'B', 24)   # standby compass
q = math.pi * .61; p = bowp(q); F = Frame(p + Vector((0, -.017, 0)), (math.sin(q), 0, math.cos(q)), (-math.cos(q), 0, math.sin(q))); box(F, 0, 0, .020, .046, -4 * MM, 3 * MM, 'black', 1.5 * MM, 'B')
for i, t in enumerate(('LOCK', 'SHOOT')): LAMP['S:' + t] = dict(c=list(F.at(0, (11 - i * 22) * MM, 3.4 * MM)), u=list(F.u), v=list(F.v), w=17 * MM, h=19 * MM, t=t)
for s in (-1, 1):                                                          # sills, side walls, grab handles, canopy rail
    sweep([Vector((s * (.405 + .006 * math.sin(k * 3)), EYE.y + .47 - k * 1.25, .628 - .02 * k)) for k in np.linspace(0, 1, 20)], rr(.050, .034, .008), 'frame'); sweep([Vector((s * .392, EYE.y + .44 - k * 1.2, .600 - .02 * k)) for k in np.linspace(0, 1, 16)], rr(.018, .026, .004), 'seal')
    plate(Frame((s * .425, EYE.y, .43), (0, s * -1, 0), (0, 0, 1)), [(-.86, -.42), (.86, -.42), (.86, .19), (-.86, .19)], -.010, 0, 'wall', 2 * MM, 'B')
    for k in range(6): W = Frame((s * .425, EYE.y + .42 - k * .19, .47), (0, -s, 0), (0, 0, 1)); box(W, 0, 0, .016, .27, 0, 9 * MM, 'wall', 2 * MM, 'B'); [screw(W, 0, z, 3 * MM, 9 * MM, 'B') for z in (-.11, 0, .11)]
    q = [bowp(math.pi * (.5 - s * (.5 - v))) + Vector((0, -.026, 0)) for v in np.linspace(.075, .185, 14)]; sweep(q, rr(.013, .013, .006), 'black')
    for v in (.075, .185): p = bowp(math.pi * (.5 - s * (.5 - v))); sweep([p + Vector((0, -.012, 0)), p + Vector((0, -.027, 0))], rr(.015, .015, .007), 'black', 'B', Vector((0, 0, 1)))
# ================================================================ side consoles
def console(s, P):
    CF = Frame((s * .305, 0, .405), (1, 0, 0), (0, 1, 0)); y0, y1 = EYE.y - .60, EYE.y + .40; plate(CF, [(-.108, y0), (.108, y0), (.108, y1), (-.108, y1)], -.26, -4 * MM, 'wall', 4 * MM, 'B'); y = y1 - .012
    for name, L, items in P:
        c = y - L / 2; box(CF, 0, c, .196, L - 2.5 * MM, -5 * MM, 0, 'panel', 1.0 * MM, 'B', 2, 2.5 * MM); text(CF, 0, y - 7 * MM, name, 3.0, 'B')
        for sx in (-1, 1):
            for yy in (c + L / 2 - 9 * MM, c - L / 2 + 9 * MM): dzus(CF, sx * .089, yy, 0)
        for it in items:
            k, x, yy, t = it[:4]; X, Y = x * MM, c + yy * MM
            if k == 'k': knob(CF, X, Y, (it[4] if len(it) > 4 else 9) * MM, 14 * MM, 0, 'B'); text(CF, X, Y + 17 * MM, t, 2.5, 'B')
            if k == 't': toggle(CF, X, Y, 0, 'B', cap=it[4] if len(it) > 4 else None); text(CF, X, Y + 14 * MM, t, 2.4, 'B'); text(CF, X, Y - 13 * MM, 'OFF', 2.0, 'B')
            if k == 'b': button(CF, X, Y, 14 * MM, 12 * MM, 0, 'B'); text(CF, X, Y, t, 2.4, 'B')
            if k == 'g':                                                     # guarded switch: striped base, red cover
                box(CF, X, Y, 19 * MM, 34 * MM, 0, 2 * MM, 'stripe', .5 * MM, 'B'); box(CF, X, Y + 2 * MM, 13 * MM, 26 * MM, 2 * MM, 15 * MM, 'red', 2.5 * MM, 'B', 3); text(CF, X, Y + 21 * MM, t, 2.4, 'B')
        y -= L
    return CF
console(-1, [('EXT LT', .070, [('k', -45, -4, 'POSN'), ('k', 0, -4, 'FORM'), ('t', 45, -2, 'STROBE')]), ('APU', .075, [('t', -40, 0, 'APU'), ('t', 0, 0, 'ENG CRANK'), ('g', 48, -2, 'FUEL DUMP')]), ('THROTTLE', .235, []), ('FCS', .085, [('k', -30, -4, 'RUD TRIM', 13), ('b', 20, 2, 'T/O TRIM'), ('t', 58, 0, 'GAIN')]), ('COMM', .125, [('k', -60, 28, 'VOX', 7), ('k', -20, 28, 'ICS', 7), ('k', 20, 28, 'RWR', 7), ('k', 60, 28, 'WPN', 7), ('k', -40, -24, 'TCN', 9), ('k', 5, -24, 'AUX', 9), ('t', 50, -24, 'IFF')]), ('OXY', .10, [('t', -40, 0, 'OBOGS'), ('k', 20, 0, 'FLOW', 11)]), ('NUC WPN', .30, [('t', -40, 90, 'AUX REL'), ('k', 30, 90, 'MODE')])])
RC = console(1, [('ECS', .125, [('k', -52, 26, 'CABIN TEMP', 9), ('k', 0, 26, 'SUIT TEMP', 9), ('t', 52, 26, 'BLEED AIR'), ('t', -52, -28, 'ANTI ICE'), ('t', 0, -28, 'PITOT'), ('g', 52, -30, 'CABIN PRESS')]), ('ELEC', .095, [('t', -56, 0, 'L GEN'), ('t', -10, 0, 'BATT'), ('t', 40, 0, 'R GEN')]), ('INTR LT', .115, [('k', -58, 22, 'CONSOLES', 8), ('k', -20, 22, 'INST PNL', 8), ('k', 20, 22, 'FLOOD', 8), ('k', 58, 22, 'CHART', 8), ('t', -30, -28, 'LT TEST'), ('t', 30, -28, 'MODE')]), ('SNSR', .130, [('t', -52, 28, 'FLIR'), ('t', 0, 28, 'LTD/R'), ('t', 52, 28, 'LST/NFLR'), ('k', -40, -26, 'RADAR', 11), ('k', 34, -26, 'INS', 13)]), ('KY 58', .110, [('k', -50, 0, 'MODE', 10), ('k', 0, 0, 'FILL', 10), ('k', 50, 0, 'VOL', 8)]), ('UTILITY', .42, [('t', -40, 140, 'DEFOG'), ('k', 30, 140, 'W/SHIELD')])])
# canopy jettison handle (yellow and black) on the left sill, gear handle bracket, hook handle on the right
F = Frame((-.372, EYE.y + .30, .56), (0, 1, 0), (0, 0, 1)); box(F, 0, 0, .085, .030, 0, .014, 'stripe', 3 * MM, 'B', 3, 6 * MM)
GH = Frame(LOW.at(*lp(322, 640), 0), (1, 0, 0), LOW.v); box(GH, 0, 0, 26 * MM, .120, -10 * MM, 0, 'panel', 1.2 * MM, 'B', 2, 3 * MM); box(GH, 0, .010, 6 * MM, .085, -.5 * MM, .6 * MM, 'dark', 0, 'B'); text(GH, 0, .052, 'LDG GEAR', 2.5, 'B')
HK = Frame(LOW.at(*lp(904, 650), 0), (1, 0, 0), LOW.v); box(HK, 0, 0, 24 * MM, .110, -10 * MM, 0, 'panel', 1.2 * MM, 'B', 2, 3 * MM); sweep([HK.at(0, .02, 0), HK.at(0, .015, .045), HK.at(0, -.005, .060)], rr(.010, .008, .003), 'steel', 'B', Vector((1, 0, 0))); box(HK, 0, -.008, .020, .034, .052, .066, 'black', 4 * MM, 'B', 3); text(HK, 0, .046, 'HOOK', 2.5, 'B')
plate(LOW, [lp(300, 560), lp(926, 560), lp(926, 730), lp(300, 730)], -34 * MM, -13 * MM, 'wall', 1 * MM, 'B')
for s in (-1, 1): plate(Frame((s * .352, EYE.y + .640, .43), (1, 0, 0), (0, 0, 1)), [(-.085, -.42), (.085, -.42), (.085, .185), (-.085, .185)], -.02, 0, 'wall', 2 * MM, 'B')
WB = lambda t, dx=0, dz=0: Vector((-math.cos(t) * (.405 + dx), BY - .02 + math.sin(t) * (.92 + dx), .628 + .030 * math.sin(t) + dz)); sweep([WB(math.pi * i / 60) for i in range(61)], rr(.036, .030, .007), 'frame'); sweep([WB(math.pi * i / 60, .012, .020) for i in range(61)], rr(.014, .014, .004), 'seal')
bm = bmesh.new(); R = [[bm.verts.new((-math.cos(math.pi * i / 48) * .415 * k, BY - .03 + math.sin(math.pi * i / 48) * .93 * k, .612 + .030 * math.sin(math.pi * i / 48) * k + .05 * (1 - k))) for i in range(49)] for k in np.linspace(1, .02, 9)]
for A, B in zip(R, R[1:]):
    for i in range(48): bm.faces.new((A[i], B[i], B[i + 1], A[i + 1]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
if sum(f.normal.z for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < EYE.y + .80 and abs(f.calc_center_median().x) < .325], context='FACES'); obj(bm, 'deck', 'hood', 'B')
RD = EYE.y - .56; plate(Frame((0, RD, .30), (-1, 0, 0), (0, 0, 1)), [(-.43, -.30), (.43, -.30), (.43, .33), (-.43, .33)], -.03, 0, 'wall', 2 * MM, 'B'); plate(Frame((0, RD - .60, .63), (1, 0, 0), (0, 1, 0)), [(-.43, -.62), (.43, -.62), (.43, .60), (-.43, .60)], -.02, 0, 'hood', 2 * MM, 'B')
ST = Frame((0, EYE.y - .235, .80), (-1, 0, 0), (0, -.12, 1)); box(ST, 0, .02, .30, .44, -.24, -.02, 'unit', .010, 'B', 3, .030); box(ST, 0, .06, .20, .20, -.03, .018, 'rubber', .012, 'B', 4, .030); [box(ST, s * .172, -.02, .060, .40, -.20, .000, 'black', .008, 'B', 3, .012) for s in (-1, 1)]; [cyl(ST, s * .10, .232, .016, -.16, -.02, 'steel', 'B', 24, 2 * MM) for s in (-1, 1)]
box(Frame((0, EYE.y - .27, .40), (-1, 0, 0), (0, -.10, 1)), 0, -.02, .40, .50, -.14, 0, 'rubber', .020, 'B', 4, .040); box(Frame((0, EYE.y - .02, .17), (1, 0, 0), (0, 1, .06)), 0, 0, .40, .44, -.10, 0, 'rubber', .024, 'B', 4, .040)
for s in (-1, 1): sweep([Vector((s * .045, EYE.y + .19, .185)), Vector((s * .040, EYE.y + .205, .235)), Vector((s * .012, EYE.y + .215, .252)), Vector((0, EYE.y + .215, .252))], rr(.013, .013, .006), 'stripe')
# floor, pedestal, pedals, boot of the stick
plate(Frame((0, EYE.y + .1, .02), (1, 0, 0), (0, 1, 0)), [(-.42, -.7), (.42, -.7), (.42, .9), (-.42, .9)], -.01, 0, 'wall', 0, 'B'); box(Frame((0, EYE.y + .69, .2), (1, 0, 0), (0, 0, 1)), 0, 0, .20, .34, -.12, 0, 'wall', 4 * MM, 'B', 3, 8 * MM)
for s in (-1, 1): F = Frame((s * .165, EYE.y + .80, .20), (1, 0, 0), (0, .45, 1)); box(F, 0, 0, .105, .15, -.02, 0, 'steel', 4 * MM, 'B', 3, 8 * MM); [box(F, 0, z, .095, .008, 0, 4 * MM, 'dark', 1 * MM, 'B') for z in np.linspace(-.05, .05, 5)]
F = Frame((0, EYE.y + .36, .125), (1, 0, 0), (0, 1, 0)); bm = bmesh.new(); n = 40; R = [[bm.verts.new((math.cos(i / n * 6.2832) * r, math.sin(i / n * 6.2832) * r, z)) for i in range(n)] for r, z in [(.080, 0), (.078, .012), (.066, .020), (.069, .030), (.055, .040), (.058, .050), (.044, .060), (.046, .070), (.032, .080), (.020, .096)]]
for A, B in zip(R, R[1:]):
    for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
obj(bm, 'boot', 'rubber', 'B', F.mat(0, 0)); STICK = [0, EYE.y + .36, .155]
# ================================================================ moving parts: stick, throttles, gear handle. each keeps its own pivot
def dyn(name, fn, piv):
    n0 = len(OBJ); fn(); 
    for o in OBJ[n0:]: o['g'] = 'B'; o['dyn'] = name
    DYN[name] = piv
DYN = {}
def lathe(P, m, M, n=26, sm=.7):
    bm = bmesh.new(); R = [[bm.verts.new((math.cos(i / n * 6.2832) * (rx), math.sin(i / n * 6.2832) * (ry) + dy, z)) for i in range(n)] for rx, ry, dy, z in P]
    for A, B in zip(R, R[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); return obj(bm, 'lathe', m, 'B', M, sm)
def stick():
    M = Matrix.Translation(STICK); lathe([(.011, .011, 0, .0), (.011, .011, 0, .20), (.013, .013, -.004, .215)], 'steel', M)
    # the grip: narrow waist, palm swell, hand rest, broad head tilted to the left
    G = M @ Matrix.Translation((0, 0, .205)) @ Matrix.Rotation(-.16, 4, 'X'); lathe([(.030, .034, -.006, 0), (.031, .036, -.007, .006), (.024, .030, -.004, .013), (.0205, .027, -.002, .030), (.0215, .029, -.004, .050), (.0220, .0285, -.004, .068), (.0205, .026, -.001, .086), (.0225, .028, .003, .100), (.0275, .033, .006, .114), (.0285, .034, .007, .126), (.0265, .031, .007, .134), (.018, .022, .006, .139)], 'grip', G, 36)
    T = Frame(G @ Vector((0, .006, .1385)), G.to_3x3() @ Vector((1, 0, 0)), G.to_3x3() @ Vector((0, 1, 0)))
    def hat(a, b, r, h, m='button'): cyl(T, a, b, r * 1.25, -2 * MM, 1.6 * MM, 'dark', 'B', 24); cyl(T, a, b, r * .6, 0, h * .7, 'dark', 'B', 16); cyl(T, a, b, r, h * .6, h, m, 'B', 20, 1.1 * MM); [box(T, a + x * r * .5, b + y * r * .5, r * .5, r * .5, h - .6 * MM, h + .7 * MM, m, .4 * MM, 'B') for x, y in ((0, 1), (1, 0), (0, -1), (-1, 0))]
    hat(0, 11 * MM, 5.4 * MM, 9 * MM); hat(-13 * MM, -4 * MM, 5 * MM, 8 * MM); hat(12 * MM, -5 * MM, 5 * MM, 8 * MM); cyl(T, 14 * MM, 11 * MM, 4.6 * MM, -1 * MM, 4.5 * MM, 'red', 'B', 20, 1 * MM); B = Frame(G @ Vector((0, .034, .098)), G.to_3x3() @ Vector((1, 0, 0)), G.to_3x3() @ Vector((0, 0, 1))); 
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((.011, .010, .030, 1))); bev(bm, .003, 3); obj(bm, 'trig', 'red', 'B', G @ Matrix.Translation((0, .036, .088)) @ Matrix.Rotation(.25, 4, 'X')); lathe([(.006, .006, 0, 0), (.006, .006, 0, .012)], 'button', G @ Matrix.Translation((.018, -.024, .060)) @ Matrix.Rotation(1.57, 4, 'X'))
dyn('stick', stick, STICK)
THR = [-.305, EYE.y + .06, .40]
def throttles():
    for s in (-1, 1):
        M = Matrix.Translation(THR) @ Matrix.Translation((s * .031, 0, 0)); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, .045)) @ Matrix.Diagonal((.013, .028, .10, 1))); bev(bm, .003, 2); obj(bm, 'arm', 'steel', 'B', M)
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); 
        for v in bm.verts: v.co = Vector((v.co.x * (.056 if v.co.z > 0 else .046), v.co.y * (.088 if v.co.z > 0 else .074), v.co.z * .070 + (.010 if v.co.y > 0 and v.co.z > 0 else 0)))
        bev(bm, .014, 5); obj(bm, 'thr', 'grip', 'B', M @ Matrix.Translation((0, 0, .118)) @ Matrix.Rotation(.10, 4, 'X'), 1.2); F = Frame(M @ Vector((-s * .028, .012, .126)), (0, s, 0), (0, 0, 1)); cyl(F, 0, 0, 6 * MM, -2 * MM, 6 * MM, 'button', 'B', 20, 1 * MM); F2 = Frame(M @ Vector((0, -.045, .125)), (1, 0, 0), (0, 0, 1)); [cyl(F2, (i - .5) * .020, j * .020, 5 * MM, -3 * MM, 5 * MM, 'button', 'B', 18, 1 * MM) for i in (0, 1) for j in (0, 1)]; box(F2, 0, -.014, .026, .010, -3 * MM, 3 * MM, 'dark', 1.5 * MM, 'B')
dyn('throttle', throttles, THR)
CF = Frame((-.305, 0, .405), (1, 0, 0), (0, 1, 0)); [box(CF, sx * .031, THR[1] + .02, .017, .19, -.4 * MM, .8 * MM, 'dark', 0, 'B') for sx in (-1, 1)]; [text(CF, .072, THR[1] + y, t, 2.6, 'B') for y, t in ((.105, 'MAX'), (.070, 'MIL'), (-.055, 'IDLE'), (-.085, 'OFF'))]
GP = GH.at(0, .010, 0)
def gearh(): 
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, .022)) @ Matrix.Diagonal((.005, .010, .046, 1))); bev(bm, .0012, 2); obj(bm, 'lever', 'steel', 'B', GH.mat(0, .010)); lathe([(.0165, .0165, 0, -.007), (.0185, .0185, 0, -.004), (.0185, .0185, 0, .004), (.0165, .0165, 0, .007)], 'gearknob', GH.mat(0, .010, .054) @ Matrix.Rotation(1.5708, 4, 'Y'), 32)
dyn('gear', gearh, list(GP))
print('SC built', len(OBJ), 'pieces', sum(len(o.data.polygons) for o in OBJ), 'faces', round(time.time() - T0, 1), 's', flush=True)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cockpit_shade.py')).read())
