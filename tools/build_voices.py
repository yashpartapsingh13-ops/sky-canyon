"""Radio voices: cuts the recorded takes into single lines, tightens the pauses, gives them the sound of a cockpit radio -> assets/voices.js
    python3 tools/build_voices.py
assets-src/voice/takes.json (node tools/voice_takes.js) says which lines are in which take; <take>.mp3 and <take>.json (word timings) come from ElevenLabs. Needs ffmpeg."""
import base64, json, os, re, subprocess, sys
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(ROOT, 'assets-src', 'voice'); SR = 24000; rng = np.random.default_rng(3); OUT = {}; bad = 0
# band of the radio (Hz), how hard it is driven, hiss, tempo
STYLE = {'Stella': (270, 3700, 1.7, .0035, 1.07), 'Rook': (340, 3100, 2.3, .0075, 1.03), 'Tower': (250, 3600, 1.6, .0045, 1.05), 'Red Kite': (400, 2800, 3.0, .011, 1.0),
         'Wren': (320, 3400, 2.0, .006, 1.05), 'Moose': (260, 3200, 2.2, .007, 1.05), 'Angel Six': (300, 3000, 2.4, .010, 1.04), 'Jet': (180, 5200, 1.2, 0, 1.0)}
def ff(args, data=None): r = subprocess.run(['ffmpeg', '-v', 'error', '-y'] + args, input=data, capture_output=True, check=True); return r.stdout
def env(x, w=.012): n = int(w * SR); return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same') + 1e-12)
def band(x, lo, hi): f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 8) * (1 + .7 * np.exp(-((f - 1900) / 900) ** 2)); return np.fft.irfft(np.fft.rfft(x) * g, len(x))
def tighten(x, most=.30, keep=.19):
    """silence at the ends goes, long pauses inside become short ones"""
    e = env(x); on = e > max(e.max() * .022, 6e-4); i = np.flatnonzero(on)
    if not len(i): return x
    x, on = x[max(i[0] - int(.03 * SR), 0):i[-1] + int(.09 * SR)], on[max(i[0] - int(.03 * SR), 0):i[-1] + int(.09 * SR)]; out, k = [], 0; f = int(.012 * SR)
    while k < len(x):
        j = k
        while j < len(x) and on[j] == on[k]: j += 1
        s = x[k:j].copy()
        if not on[k] and (j - k) > most * SR and j < len(x) and k > 0: n = int(keep * SR) // 2; s = np.concatenate([s[:n], s[-n:]]); s[n - f:n] *= np.linspace(1, 0, f); s[n:n + f] *= np.linspace(0, 1, f)
        out.append(s); k = j
    return np.concatenate(out)
def cuts(x, G):
    """where each line begins and ends. The word timings can be a few tenths late, so every cut goes into the longest silence between two lines"""
    h = SR // 100; n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)); q = e < max(np.percentile(np.abs(x), 99.5) * .022, 3e-4); A = [0.] * len(G); B = [len(x) / SR] * len(G)
    def gap(u, v):
        best, r = None, None
        for i in range(max(0, int(u * 100)), min(n, int(v * 100)) + 1):
            if i < min(n, int(v * 100)) and q[i]: r = i if r is None else r
            elif r is not None:
                if best is None or i - r > best[1] - best[0]: best = (r, i)
                r = None
        return best
    on = np.flatnonzero(~q); A[0] = max(0, on[0] / 100 - .05) if len(on) else 0
    for k in range(1, len(G)):
        g = gap(G[k - 1][-1]['start'], G[k][0]['end'] + .05)
        if g is None: m = (G[k - 1][-1]['end'] + G[k][0]['start']) / 2; g = (int(m * 100), int(m * 100))
        B[k - 1] = min(g[0] / 100 + .16, (g[0] + g[1]) / 200 if g[1] - g[0] < 32 else 1e9); A[k] = max(g[1] / 100 - .05, (g[0] + g[1]) / 200 if g[1] - g[0] < 10 else 0)
    return list(zip(A, B))
tok = lambda s: re.sub(r"[^a-z0-9]+", '', s.lower().replace('\u2019', ''))
for t in json.load(open(os.path.join(D, 'takes.json'))):
    mp3, wj = (os.path.join(D, t['id'] + e) for e in ('.mp3', '.json'))
    if not os.path.exists(mp3): print('missing take', t['id']); bad += 1; continue
    x = np.frombuffer(ff(['-i', mp3, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']), np.float32).astype(np.float64); G, cur, tag = [], [], False
    for w in json.load(open(wj)):                                            # words between the pause marks; marks in brackets are not spoken
        s = w['text']
        if s.startswith('['): tag = True
        if not tag: cur.append(w)
        elif cur: G.append(cur); cur = []
        if s.endswith(']'): tag = False
    if cur: G.append(cur)
    if len(G) != len(t['lines']): print('take', t['id'], 'has', len(G), 'pieces for', len(t['lines']), 'lines'); bad += 1; continue
    lo, hi, drive, hiss, tempo = STYLE[t['w']]; peak = np.abs(x).max()
    CUT = cuts(x, G)
    for k, (g, line) in enumerate(zip(G, t['lines'])):
        if tok(''.join(w['text'] for w in g)) != tok(line): print('text differs:', line, '|', ' '.join(w['text'] for w in g)); bad += 1
        a, b = CUT[k]; s = x[int(a * SR):int(b * SR)]; s = tighten(s)
        s = band(np.concatenate([s, np.zeros(int(.05 * SR))]), lo, hi); e = env(s, .06); act = e > e.max() * .12; s = s / max(np.sqrt((s[act] ** 2).mean()), 1e-6) * .16; e = env(s, .03); s = s * (np.maximum(e, .035) / .16) ** -.55                        # even loudness, as a radio's gain control makes it
        s = np.tanh(s * drive) / np.tanh(drive); n = band(rng.normal(0, 1, len(s)), lo, hi); s = band(s + n * hiss, lo * .8, hi * 1.15); s *= .80 / max(np.percentile(np.abs(s), 99.7), 1e-6); s = np.tanh(s * 1.25) / np.tanh(1.25) * .86; m = int(.012 * SR); s[:m] *= np.linspace(0, 1, m); s[-m * 3:] *= np.linspace(1, 0, m * 3)
        o = ff(['-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-'] + (['-af', f'atempo={tempo}'] if tempo != 1 else []) + ['-c:a', 'aac', '-b:a', '36k', '-movflags', '+faststart', '-f', 'mp4', os.path.join(D, '_l.m4a')], s.astype(np.float32).tobytes()); OUT[t['w'] + '|' + line] = [round(len(s) / SR / tempo, 2), base64.b64encode(open(os.path.join(D, '_l.m4a'), 'rb').read()).decode()]
if os.path.exists(os.path.join(D, '_l.m4a')): os.remove(os.path.join(D, '_l.m4a'))
p = os.path.join(ROOT, 'assets', 'voices.js'); open(p, 'w').write('/* Radio voices, generated with ElevenLabs (elevenlabs.io), cut and filtered by tools/build_voices.py. "speaker|line": [seconds, sound] */\n(window.SCA=window.SCA||{}).voices=' + json.dumps(OUT, ensure_ascii=False) + ';\n'); print(len(OUT), 'lines', round(sum(v[0] for v in OUT.values())), 'seconds,', os.path.getsize(p) // 1024, 'KB,', bad, 'problems')
