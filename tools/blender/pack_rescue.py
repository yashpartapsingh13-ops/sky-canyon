"""Join helicopter, parachute and seat into assets/rescue.js:  python3 tools/blender/pack_rescue.py"""
import base64, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); b64 = lambda f: base64.b64encode(open(os.path.join(W, f), 'rb').read()).decode(); out = {}
for n in ('seahawk', 'chute', 'seat'):
    m = json.load(open(os.path.join(W, n + '.json'))); m['bin'] = b64(n + '.bin'); m['col'] = 'data:image/webp;base64,' + b64(n + '_col.webp'); out[n] = m
p = os.path.join(ROOT, 'assets', 'rescue.js'); open(p, 'w').write('/* SH-60B Seahawk: MirzaArrafiERV_45; Army Parachute: amaraklov; Fighter Jet Ejection Seat: k.botond431 (sketchfab.com), all CC BY 4.0, changed: simplified, split into parts,\n   recoloured, textures packed into one, shading baked. Built by tools/blender/build_rescue.py and pack_rescue.py */\n(window.SCA=window.SCA||{}).rescue=' + json.dumps(out) + ';\n'); print('rescue.js', os.path.getsize(p) // 1024, 'KB', {k: {a: b['i'] // 3 for a, b in v['parts'].items()} for k, v in out.items()})
