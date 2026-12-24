"""Join whale, boats, balloons and gulls into assets/life.js:  python3 tools/blender/pack_life.py"""
import base64, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); b64 = lambda f: base64.b64encode(open(os.path.join(W, f), 'rb').read()).decode(); out = {}
for n in ('whale', 'sailboat', 'fisher', 'balloon1', 'balloon2', 'balloon3', 'gulls'):
    m = json.load(open(os.path.join(W, n + '.json'))); m['bin'] = b64(n + '.bin'); m['col'] = 'data:image/webp;base64,' + b64(n + '_col.webp'); out[n] = m
    if n == 'whale': m['nrm'] = 'data:image/webp;base64,' + b64('whale_nrm.webp')
p = os.path.join(ROOT, 'assets', 'life.js'); open(p, 'w').write('/* High-Poly Humpback Whale: K9239; Sailboat: sergeif; Fisher boat: Batuhan13; PBR Hot Air Balloons: ferociousindustries.matthias; Seagulls animated: deathcow (sketchfab.com), all CC BY 4.0,\n   changed: simplified, textures packed into one, shading baked. Built by tools/blender/build_life.py and pack_life.py */\n(window.SCA=window.SCA||{}).life=' + json.dumps(out) + ';\n'); print('life.js', os.path.getsize(p) // 1024, 'KB')
