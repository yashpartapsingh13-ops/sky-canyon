"""Join the converted trees, boulder and ground textures into assets/nature.js (needs only plain Python + Pillow).
    python3 tools/blender/pack_nature.py"""
import base64, io, json, os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = os.path.join(ROOT, 'assets-src', 'baked')
b64 = lambda b: base64.b64encode(b).decode(); url = lambda b: 'data:image/webp;base64,' + b64(b); rd = lambda f: open(os.path.join(W, f), 'rb').read()
TREES = ('pine', 'spruce', 'broadleaf'); out = {'trees': {}, 'ground': {}}
for n in TREES + ('rock',):
    m = json.load(open(os.path.join(W, n + '.json'))); m['bin'] = b64(rd(n + '.bin')); m['bark'] = url(rd(n + '_bark.webp')); m['barkn'] = url(rd(n + '_barkn.webp'))
    if n == 'rock': out['rock'] = m
    else: m['leaf'] = url(rd(n + '_leaf.webp')); out['trees'][n] = m
for k, mode, q in (('far', 'RGBA', 80), ('farn', 'RGB', 78)):          # far-away pictures of all trees on one sheet
    ims = [Image.open(os.path.join(W, f'{n}_{k}.webp')).convert(mode) for n in TREES]; S = Image.new(mode, (ims[0].width, sum(i.height for i in ims))); y = 0
    for i in ims: S.paste(i, (0, y)); y += i.height
    f = io.BytesIO(); S.save(f, 'WEBP', quality=q, exact=True); out[k] = url(f.getvalue())
for n in ('cliff', 'meadow', 'scree', 'forest', 'asphalt', 'flute', 'slab', 'alp', 'snow'): out['ground'][n] = [url(rd(n + '_a.webp')), url(rd(n + '_n.webp'))]
p = os.path.join(ROOT, 'assets', 'nature.js')
open(p, 'w').write('/* Trees, boulder and ground textures. Pine: Oskar "K1TT3N" Adamczyk; spruce: evolveduk; broadleaf: SCADL & Co; boulder: NOT_Lonely (all CC BY 4.0, changed).\n   Cliff, meadow, forest floor, asphalt: Poly Haven (CC0). Stone rubble: Haseeb Ahmed (BlenderKit royalty free). Built by tools/blender/pack_nature.py */\n(window.SCA=window.SCA||{}).nature=' + json.dumps(out) + ';\n')
print('wrote', p, os.path.getsize(p) // 1024, 'KB')
