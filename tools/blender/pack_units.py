"""Join the converted vehicles and the bomber into assets/units.js:  python3 tools/blender/pack_units.py"""
import base64, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); b64 = lambda f: base64.b64encode(open(os.path.join(W, f), 'rb').read()).decode(); out = {}
for n in ('ural', 'radartruck', 'pantsir', 'tu22'):
    m = json.load(open(os.path.join(W, n + '.json'))); m['bin'] = b64(n + '.bin'); m['col'] = 'data:image/webp;base64,' + b64(n + '_col.webp'); out[n] = m
p = os.path.join(ROOT, 'assets', 'units.js')
open(p, 'w').write('/* Ural 4320: davidbroutian; Renault TRM Radar Truck: MirzaArrafiERV_45; Pantsir-S1: SanderWolf_; Tu-22M3: shermannwolf (sketchfab.com), all CC BY 4.0, changed: simplified,\n   textures packed into one, shading baked. Built by tools/blender/pack_units.py */\n(window.SCA=window.SCA||{}).units=' + json.dumps(out) + ';\n'); print('wrote', os.path.getsize(p) // 1024, 'KB')
