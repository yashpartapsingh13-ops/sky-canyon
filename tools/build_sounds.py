"""Cut the downloaded recordings into game sounds: assets/sounds.js (effects) and music/*.m4a.
    python3 tools/build_sounds.py <folder with the recordings> <folder with the music>
Recordings are CC0 from freesound.org, music is by Kevin MacLeod (CC BY 4.0); names and links are in README.md. Needs ffmpeg."""
import base64, json, os, subprocess, sys
import numpy as np
SND, MUS = sys.argv[1:3]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SR = 44100
def rd(f, a=0, b=None, ch=1):
    c = ['ffmpeg', '-v', 'error', '-ss', str(a)] + (['-t', str(b - a)] if b else []) + ['-i', os.path.join(SND, f + '.mp3'), '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(c, capture_output=True, check=True).stdout, np.float32).reshape(-1, ch).copy()
def fade(x, i=.004, o=.05):
    n, m = int(i * SR), int(o * SR)
    if n: x[:n] *= np.linspace(0, 1, n)[:, None]
    if m: x[-m:] *= (np.linspace(1, 0, m) ** 1.6)[:, None]
    return x
def norm(x, p=.89): return x * p / max(np.abs(x).max(), 1e-6)
def level(x, w=.35, amt=1.):                                              # even out slow loudness changes so a loop does not pulse
    n = int(w * SR); e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(n) / n, 'same') + 1e-9); return x * ((np.median(e) / np.maximum(e, np.median(e) * .3)) ** amt)[:, None]
PAD = .15
def loop(x, xf=.6):                                                       # end faded into the start; a little of each end is repeated outside the loop points
    n = int(xf * SR); t = np.linspace(0, np.pi / 2, n)[:, None]; b = x[:-n].copy(); b[:n] = x[:n] * np.sin(t) + x[-n:] * np.cos(t); p = int(PAD * SR); return np.concatenate([b[-p:], b, b[:p]])
def eq(x, lo=None, hi=None):
    f = np.fft.rfftfreq(len(x), 1 / SR); X = np.fft.rfft(x, axis=0); g = np.ones_like(f)
    if lo: g *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: g *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * g[:, None], len(x), axis=0).astype(np.float32)
Z = {
    'eng': loop(level(norm(rd('ckpt2', 1, 12.4, 2)))), 'cab': loop(level(norm(rd('ckpt', .2, 11.8, 2)))), 'ab': loop(level(norm(rd('ab3', 13, 27, 2)))), 'abon': fade(norm(rd('ab1', 1.0, 6, 2)), .02, 1.2),
    'gun': loop(level(norm(rd('vulcan', 1.0, 2.75)), .2), .25), 'gunend': fade(norm(rd('vulcan', 2.8, 4.3), .6), .004, .6), 'aagun': loop(level(norm(rd('cram', .7, 3.2)), .2), .3),
    'mis': fade(norm(rd('mis1', .1, 4.6, 2)), .01, 1.4), 'fly1': fade(norm(rd('f18p1', 20.5, 30.5, 2)), .4, 3), 'fly2': fade(norm(rd('f18p2', 23, 32, 2)), .4, 3), 'fly3': fade(norm(rd('f15', 6.6, 14, 2)), .1, 3),
    'boom1': fade(norm(rd('ex3', .55, 7, 2)), .002, 3), 'boom2': fade(norm(rd('ex1', 9.02, 12.0, 2)), .002, 1.2), 'boom3': fade(norm(rd('mis3', 2.55, 8.5, 2)), .002, 2.5), 'boomfar': fade(norm(rd('boomdist', 2.28, 6.5, 2)), .002, 2), 'crash': fade(norm(rd('ex4', 0, 4.4, 2)), .002, 1.5),
    'sonic': fade(norm(rd('sonic2', .55, 6, 2)), .002, 2.5), 'hit1': fade(norm(rd('hitm', .235, .8)), .001, .25), 'hit2': fade(norm(rd('ping', .035, .4)), .001, .15), 'thud1': fade(norm(rd('hitpack', .1, .42)), .001, .1), 'thud2': fade(norm(rd('hitpack', 1.1, 1.6)), .001, .15),
    'ric1': fade(norm(rd('ric', .97, 1.5)), .001, .2), 'ric2': fade(norm(rd('ric', 1.62, 2.3)), .001, .2),
    'sqin': fade(norm(rd('sq2', 0, .12), .6), .002, .03), 'sqout': fade(norm(rd('sq3', .12, .24), .6), .004, .02), 'growl': loop(norm(rd('growl', .5, 5.6), .5), .4),
    'thun1': fade(norm(rd('tA', .72, 4.6, 2)), .002, 2), 'thun2': fade(norm(rd('tA', 7.15, 11.5, 2)), .002, 2), 'thun3': fade(norm(rd('tC', .3, 7.5, 2)), .3, 3.5), 'rain': loop(level(norm(rd('rain1', 12, 24, 2)))), 'rocket': fade(norm(rd('hydra', 0, .46)), .001, .12),
    'click': fade(norm(rd('sw2', .03, .16)), .001, .04), 'clack': fade(norm(rd('sw2', .335, .5)), .001, .05),
}
os.makedirs(os.path.join(ROOT, 'assets-src', 'snd'), exist_ok=True); out = {}
LOOPS = ('rain', 'eng', 'cab', 'ab', 'gun', 'aagun', 'growl')
for k, x in Z.items():
    x = eq(x, 30, 15500); x = norm(x, .5 if k == 'growl' else .89); f = os.path.join(ROOT, 'assets-src', 'snd', k + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k' if x.shape[1] == 1 else '112k', f], input=x.astype(np.float32).tobytes(), check=True)
    out[k] = dict(d=round(len(x) / SR, 4), **(dict(a=PAD, b=round(len(x) / SR - PAD, 5)) if k in LOOPS else {}), s='data:audio/mpeg;base64,' + base64.b64encode(open(f, 'rb').read()).decode())
p = os.path.join(ROOT, 'assets', 'sounds.js'); open(p, 'w').write('/* Recordings from freesound.org (CC0), cut by tools/build_sounds.py; the list with links is in README.md */\n(window.SCA=window.SCA||{}).sounds=' + json.dumps(out) + ';\n'); print('sounds.js', os.path.getsize(p) // 1024, 'KB', len(out))
#         file, from, to, fade in, fade out
M = {'menu': ('Americana', 0, 150, .5, 6), 'low': ('Oppressive Gloom', 0, 130, 1, 5), 'fight': ('Five Armies', 14.3, 148, .3, 3), 'strike': ('The Descent', 0, 172, .3, 5), 'ace': ('Black Vortex', 36, 166.5, .5, 3), 'race': ('Full On', 34, 150, 1, 2), 'win': ('Discovery Hit', 6.25, 12.2, .02, 1.5)}
os.makedirs(os.path.join(ROOT, 'music'), exist_ok=True); pr = []
for k, (f, a, b, i, o) in M.items():
    q = os.path.join(ROOT, 'music', k + '.m4a'); pr.append((k, q, subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-ss', str(a), '-t', str(b - a), '-i', os.path.join(MUS, f + '.mp3'), '-af', f'loudnorm=I=-17:TP=-2:LRA=9,afade=t=in:d={i},afade=t=out:st={b - a - o}:d={o}', '-ar', '44100', '-ac', '2', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', q])))
for k, q, c in pr: c.wait(); print(k, os.path.getsize(q) // 1024, 'KB')
