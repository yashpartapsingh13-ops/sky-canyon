"""Adds the emergency, ejection and helicopter sounds to assets/sounds.js:  python3 tools/add_sounds.py
The recordings (freesound.org, all CC0, see README.md) are in assets-src/snd2. Needs ffmpeg. Run after build_sounds.py."""
import base64, json, os, re, subprocess
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = os.path.join(ROOT, 'assets-src', 'snd2')
T = open(os.path.join(ROOT, 'tools', 'build_sounds.py')).read(); SND = SRC; SR = 44100; PAD = .15                          # the same helpers as the first tool
exec(T[T.index('def rd('):T.index("Z = {")])
def env(x, w): n = int(w * SR); return np.sqrt(np.convolve((x ** 2).mean(1), np.ones(n) / n, 'same') + 1e-12)
def gate(x, k=.10): e = env(x, .02); t = e.max() * k; return x * np.clip((e / t) ** 2, 0, 1)[:, None]                      # room noise between the beats goes
Z = {
    'breath': loop(norm(eq(rd('breath', 0, 13.42), 90, 6500)), .06),
    'heart': loop(norm(gate(eq(rd('heart', .30, 3.62), 28, 170), .22)), .05),
    'chute': fade(norm(rd('chute', .33, 1.3)), .004, .35), 'seat': fade(norm(rd('b52seat', 4.35, 7.4)), .002, 1.2), 'ext': fade(norm(rd('ext2', 20.6, 23.6)), .01, .9),
    'flap': loop(norm(level(rd('flag', 3.4, 9.7), .5, .6)), .5), 'rotor': loop(norm(rd('hawk', 0, 2.6)), .3), 'helo': fade(norm(rd('helopass', 15.5, 30.5, 2)), 1.2, 4)}
SND = os.path.join(ROOT, 'assets-src', 'snd3')                              # storm, whales, birds
Z.update({'thA': fade(norm(rd('t_close', .60, 6.6, 2)), .002, 3), 'thB': fade(norm(rd('t_crack', 2.50, 10, 2)), .002, 4), 'thC': fade(norm(rd('t_ext', .74, 9.2)), .004, 4), 'thD': fade(norm(rd('t_near', .95, 15, 2)), .004, 6), 'thE': fade(norm(rd('t_roll', 31.7, 44, 2)), .05, 6), 'thF': fade(norm(eq(rd('t_roll', 3.3, 17, 2), 25, 900)), .2, 6),
          'rain': loop(level(norm(rd('rainhvy', .4, 11.8, 2)), .5)), 'rainc': loop(level(norm(rd('raincar', 14, 29, 2)), .5), 1.), 'splA': fade(norm(rd('splash1', .84, 2.0, 2)), .01, .5), 'splB': fade(norm(rd('splash2', 3.10, 4.6, 2)), .002, .7), 'blow': fade(norm(rd('blow', 8.75, 10.0, 2)), .05, .5), 'song': fade(norm(rd('song', 10.0, 15.6, 2)), .3, .8),
          'gulls': fade(norm(rd('gulls', 12.4, 20.0, 2)), .3, 1.2)})
LOOPS = ('breath', 'heart', 'flap', 'rotor', 'rain', 'rainc'); p = os.path.join(ROOT, 'assets', 'sounds.js'); s = open(p).read(); i = s.index('sounds=') + 7; out = json.loads(s[i:].rstrip().rstrip(';'))
for k in ('thun1', 'thun2', 'thun3'): out.pop(k, None)                      # replaced by better ones
for k, x in Z.items():
    x = norm(eq(x, 25, 15500)); f = os.path.join(ROOT, 'assets-src', 'snd', k + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k' if x.shape[1] == 1 else '112k', f], input=x.astype(np.float32).tobytes(), check=True)
    out[k] = dict(d=round(len(x) / SR, 4), **(dict(a=PAD, b=round(len(x) / SR - PAD, 5)) if k in LOOPS else {}), s='data:audio/mpeg;base64,' + base64.b64encode(open(f, 'rb').read()).decode()); print(k, out[k]['d'], 's', os.path.getsize(f) // 1024, 'KB')
open(p, 'w').write(s[:i] + json.dumps(out) + ';\n'); print('sounds.js', os.path.getsize(p) // 1024, 'KB', len(out))
