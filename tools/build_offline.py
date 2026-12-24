"""Build a single-file copy of the game that runs by double-clicking it, with no internet connection.

Everything is put inside the page: styles, fonts, the three.js library, models, sounds, music, pictures and code.

Usage (from the project folder):
    python3 tools/build_offline.py
Writes: play-offline/Sky canyon.html
"""
import base64
import os
import re
import sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'play-offline', 'Sky canyon.html')
rd = lambda *p: open(os.path.join(root, *p), encoding='utf-8').read()


def url(kind, *p):
    with open(os.path.join(root, *p), 'rb') as f:
        return f'data:{kind};base64,' + base64.b64encode(f.read()).decode()


html = rd('index.html')
css = rd('css', 'style.css')
css = re.sub(r'url\(\.\./fonts/([^)]+)\)', lambda m: f'url({url("font/woff2", "fonts", m[1])})', css)
css = re.sub(r'url\(\.\./fx/([^)]+)\)', lambda m: f'url({url("image/webp", "fx", m[1])})', css)
link = '<link rel="stylesheet" href="css/style.css">'
if link not in html or 'url(../' in css:
    sys.exit('index.html or css/style.css changed in a way this script does not know')
html = html.replace(link, '<style>\n' + css + '</style>')

data = '<script>window.FXDATA={' + ','.join(f'{n}:"{url("image/webp", "fx", n + ".webp")}"' for n in ('flame', 'boom', 'smoke', 'crash')) + '};'
data += 'window.SCMUSIC={' + ','.join(f'{f[:-4]}:"{url("audio/mp4", "music", f)}"' for f in sorted(os.listdir(os.path.join(root, 'music'))) if f.endswith('.m4a')) + '};</script>\n'
tags = re.findall(r'<script src="([^"]+)"></script>', html)
for t in tags:
    if '://' in t:
        sys.exit('still loads something from the internet: ' + t)
    html = html.replace(f'<script src="{t}"></script>', '<script>\n' + rd(*t.split('/')).replace('</script', '<\\/script') + '</script>')
i = html.index('<script>\n')
html = html[:i] + data + html[i:]

os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print('wrote', out, f'({os.path.getsize(out) // 1024 // 1024} MB, {len(tags)} scripts)')
