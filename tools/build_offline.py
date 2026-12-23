"""Build a single-file copy of the game that runs by double-clicking it.

It inlines css/style.css, assets/*.js and js/game.js into index.html and embeds the three
fire textures (fx/*.webp) as data URLs, so nothing has to be loaded from disk.
The three.js library is still loaded from its CDN, so an internet connection
is needed while playing.

Usage (from the project folder):
    python tools/build_offline.py
Writes: play-offline/Sky canyon.html
"""
import base64
import os
import sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'play-offline', 'Sky canyon.html')

html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
css = open(os.path.join(root, 'css', 'style.css'), encoding='utf-8').read()
js = open(os.path.join(root, 'js', 'game.js'), encoding='utf-8').read()

link = '<link rel="stylesheet" href="css/style.css">'
tag = '<script src="js/game.js"></script>'
if link not in html or tag not in html:
    sys.exit('index.html no longer links css/style.css and js/game.js the expected way')

fx = {}
for name in ('flame', 'boom', 'smoke', 'crash'):
    with open(os.path.join(root, 'fx', name + '.webp'), 'rb') as f:
        fx[name] = 'data:image/webp;base64,' + base64.b64encode(f.read()).decode()
fxjs = '<script>window.FXDATA={' + ','.join(f'{k}:"{v}"' for k, v in fx.items()) + '};</script>\n'

html = html.replace(link, '<style>\n' + css + '</style>')
html = html.replace(tag, '<script>\n' + js + '</script>')
for name in ('f18', 'su57', 'nature', 'range', 'buildings'):
    a = f'<script src="assets/{name}.js"></script>'
    if a not in html:
        sys.exit(f'index.html no longer loads assets/{name}.js')
    html = html.replace(a, '<script>\n' + open(os.path.join(root, 'assets', name + '.js'), encoding='utf-8').read() + '</script>')
first = html.index('<script src=')
html = html[:first] + fxjs + html[first:]

os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print('wrote', out, f'({len(html) // 1024} KB)')
