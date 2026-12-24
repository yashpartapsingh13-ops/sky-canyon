"""Word timings are missing for some long takes: find where each line begins and ends from the pauses and the length of the lines.
    python3 tools/voice_align.py        writes <take>.json for takes without one; "check" compares the method with the takes whose timings are known"""
import json, os, re, subprocess, sys
import numpy as np
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets-src', 'voice'); SR = 16000
def align(mp3, lines):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32); h = 160; n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)); e = np.convolve(e, np.ones(3) / 3, 'same'); on = e > max(e.max() * .025, 4e-4); R, i = [], 0      # stretches of speech, 10 ms steps
    while i < n:
        if on[i]:
            j = i
            while j < n and on[j]: j += 1
            if j - i > 4: R.append([i, j])
            i = j
        else: i += 1
    S = [R[0]]
    for a, b in R[1:]:
        if a - S[-1][1] < 16: S[-1][1] = b                                    # shorter gaps lie inside words
        else: S.append([a, b])
    m, k = len(S), len(lines); L = np.array([len(re.sub(r'[^A-Za-z0-9]', '', t.replace('57', 'fiftyseven'))) + 1.5 for t in lines], float); talk = sum(b - a for a, b in S); per = talk / L.sum(); stops = [len(re.findall(r'[.,!?](?= )', t)) for t in lines]
    C = np.full((k + 1, m + 1), 1e18); P = np.zeros((k + 1, m + 1), int); C[0, 0] = 0
    for i in range(1, k + 1):
        for j in range(i, m + 1):
            for q in range(max(i - 1, j - 9), j):
                if C[i - 1, q] > 1e17: continue
                d = sum(b - a for a, b in S[q:j]); g = S[q][0] - S[q - 1][1] if q else 60; inner = max([S[z + 1][0] - S[z][1] for z in range(q, j - 1)] or [0]); c = C[i - 1, q] + ((d - per * L[i - 1]) / (per * L[i - 1] * .30 + 14)) ** 2 - min(g, 120) * .035 + max(0, inner - 45) * .05
                if c < C[i, j]: C[i, j] = c; P[i, j] = q
    out, j = [], m
    for i in range(k, 0, -1): q = P[i, j]; out.append((S[q][0] / 100, S[j - 1][1] / 100)); j = q
    return out[::-1]
if __name__ == '__main__':
    for t in json.load(open(os.path.join(D, 'takes.json'))):
        mp3, wj = (os.path.join(D, t['id'] + e) for e in ('.mp3', '.json'))
        if not os.path.exists(mp3): continue
        if 'check' in sys.argv:
            if not os.path.exists(wj) or json.load(open(wj))[0].get('made'): continue
            G, cur, tag = [], [], False
            for w in json.load(open(wj)):
                s = w['text']; tag = tag or s.startswith('[')
                if not tag: cur.append(w)
                elif cur: G.append(cur); cur = []
                if s.endswith(']'): tag = False
            G += [cur] if cur else []; A = align(mp3, t['lines']); w = [(a + b) / 2 for a, b in ((g[0]['start'], g[-1]['end']) for g in G)]; ok = sum(a - .15 <= m <= b + .15 for (a, b), m in zip(A, w)); er = max(abs(a - g[0]['start']) for (a, b), g in zip(A, G)); print(t['id'], len(A), 'lines,', ok, 'right, worst start off by', round(er, 2), 's')
        elif not os.path.exists(wj):
            A = align(mp3, t['lines']); W = []
            for i, ((a, b), l) in enumerate(zip(A, t['lines'])): W += ([{'text': '[pause]', 'start': a, 'end': a}] if i else []) + [{'text': l, 'start': a, 'end': b, 'made': 1}]
            json.dump(W, open(wj, 'w')); print(t['id'], [(round(b - a, 1), l[:22]) for (a, b), l in zip(A, t['lines'])])
