"""Join the converted buildings, truck and grass into assets/buildings.js:  python3 tools/blender/pack_buildings.py"""
import base64, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); b64 = lambda f: base64.b64encode(open(os.path.join(W, f), 'rb').read()).decode(); out = {}
for n in ('chalet', 'cabin', 'barn', 'chapel', 'tower', 'hangar', 'terminal', 'truck', 'lamp', 'sedan', 'saloon', 'hatch', 'lorry', 'grass'):
    m = json.load(open(os.path.join(W, n + '.json'))); m['bin'] = b64(n + '.bin'); m['col'] = 'data:image/webp;base64,' + b64(n + '_col.webp'); 
    if os.path.exists(os.path.join(W, n + '_glow.webp')): m['glow'] = 'data:image/webp;base64,' + b64(n + '_glow.webp')
    out[n] = m
p = os.path.join(ROOT, 'assets', 'buildings.js')
open(p, 'w').write('/* Alpine Chalet and Airport Building: Gerhald; Wooden Cabin: donnichols; American Old Barn: andrewriddle; Air Traffic Control Tower: abass20; J Type Hangar: ElectricLeo;\n   Fuel Truck: simonthedigger; Grass pack: LOLIPOP; Street Light: KloWorks; saloon cars and lorry: Daniel Zhabotinsky; hatchback: Henry VIII (all CC BY 4.0, changed). Chapel: Kyb3r Project (BlenderKit royalty free). Built by tools/blender/pack_buildings.py */\n(window.SCA=window.SCA||{}).buildings=' + json.dumps(out) + ';\n'); print('wrote', os.path.getsize(p) // 1024, 'KB')
