"""Join the converted buildings, truck and grass into assets/buildings.js:  python3 tools/blender/pack_buildings.py"""
import base64, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked'); b64 = lambda f: base64.b64encode(open(os.path.join(W, f), 'rb').read()).decode(); out = {}
def plain_truck():
    """the fuel truck without the oil company's name and emblem: painted over in the colours around them (texture pixels)"""
    from PIL import Image, ImageDraw
    f = os.path.join(W, 'truck_col.webp'); im = Image.open(f).convert('RGB'); d = ImageDraw.Draw(im)
    for x0, x1 in ((11, 20), (47, 56)): d.rectangle((x0, 914, x1, 958), fill=(253, 184, 39))
    for x in (16, 51): d.ellipse((x - 6, 893, x + 6, 905), fill=(214, 214, 214))
    o = os.path.join(W, 'truck_plain.webp'); im.save(o, quality=88, method=6); return 'truck_plain.webp'
for n in ('chalet', 'cabin', 'barn', 'chapel', 'tower', 'hangar', 'terminal', 'truck', 'lamp', 'sedan', 'saloon', 'hatch', 'lorry', 'grass'):
    m = json.load(open(os.path.join(W, n + '.json'))); m['bin'] = b64(n + '.bin'); m['col'] = 'data:image/webp;base64,' + b64(plain_truck() if n == 'truck' else n + '_col.webp'); 
    if os.path.exists(os.path.join(W, n + '_glow.webp')): m['glow'] = 'data:image/webp;base64,' + b64(n + '_glow.webp')
    out[n] = m
p = os.path.join(ROOT, 'assets', 'buildings.js')
open(p, 'w').write('/* Alpine Chalet and Airport Building: Gerhald; Wooden Cabin: donnichols; American Old Barn: andrewriddle; Air Traffic Control Tower: abass20; J Type Hangar: ElectricLeo;\n   Fuel Truck: simonthedigger; Grass pack: LOLIPOP; Street Light: KloWorks; saloon cars and lorry: Daniel Zhabotinsky; hatchback: Henry VIII (all CC BY 4.0, changed). Chapel: Kyb3r Project (BlenderKit royalty free). Built by tools/blender/pack_buildings.py */\n(window.SCA=window.SCA||{}).buildings=' + json.dumps(out) + ';\n'); print('wrote', os.path.getsize(p) // 1024, 'KB')
