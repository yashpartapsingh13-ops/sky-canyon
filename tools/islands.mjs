// Grows a tropical archipelago: volcanic islands rise out of the sea, rivers cut valleys down to the coast,
// steep slopes slide, and the sea floor falls away from each coast in a shallow reef shelf, then deep ocean.
// The same method as tools/erode.mjs (the Alps), with the sea as the level every river runs down to.
// One core, about 15 seconds:  node tools/islands.mjs assets/islands.js [preview.ppm]
// Output: 1024 x 1024 heights (uint16, 0..65535 = LO..HI m), 32 m apart, covering 32.8 km; the tile repeats seamlessly.
// The tile's corner sits at world x = X0, z = Z0, so the two airfields and the sea channel land where the game expects them.
import fs from 'fs';
const out = process.argv[2] || 'assets-src/baked/islands.bin', LO = -400, HI = 1400, L = 32768, X0 = -18384, Z0 = -26384;
let sd = 7121; const rnd = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) };
/* repeating gradient noise, f cells across the tile */
function noise(f) {
  const g = new Float32Array(f * f * 2); for (let i = 0; i < f * f; i++) { const a = rnd() * 6.2832; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a) }
  return (u, v) => {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * a * (a * (a * 6 - 15) + 10), t = b * b * b * (b * (b * 6 - 15) + 10),
      G = (p, q) => { const k = ((((j + q) % f) + f) % f * f + (((i + p) % f) + f) % f) * 2; return g[k] * (a - p) + g[k + 1] * (b - q) };
    const A = G(0, 0), B = G(1, 0), C = G(0, 1), D = G(1, 1); return 1.5 * (A + (B - A) * s + (C - A) * t + (A - B - C + D) * s * t)
  }
}
const n4 = noise(4), n9 = noise(9), n17 = noise(17), n40 = noise(40), n90 = noise(90), wa = noise(7), wb = noise(7), wc = noise(23), wd = noise(23), dip = noise(5);

/* the islands, in world metres: centre, radius, peak uplift (1 = the big volcano). The first two carry the airfields on
   their low coastal plains; the rest are placed by hand round the sea channel, then small islets are scattered. */
const ISL = [
  { x: 7600, z: -3600, r: 6200, a: 1, plain: [2400, -1500, 2300] },   // Valle Alta's island: a big old volcano, airfield on its west plain
  { x: -10800, z: -17600, r: 4700, a: .78, plain: [-6200, -19500, 2400] }, // Lago Nord's island
  { x: -4600, z: -6400, r: 2900, a: .52 }, { x: 4900, z: -13300, r: 3300, a: .62 }, { x: -3700, z: -12600, r: 2100, a: .4 },
  { x: 3600, z: -21800, r: 2500, a: .45 }, { x: -2600, z: 3400, r: 2300, a: .42 }, { x: 5200, z: 4600, r: 2000, a: .36 },
  { x: -9800, z: -4200, r: 3100, a: .58 }, { x: 11800, z: -15200, r: 3600, a: .7 }, { x: -12500, z: 3800, r: 2700, a: .5 },
  { x: 10200, z: 6200, r: 2300, a: .44 }, { x: -1500, z: -23800, r: 1900, a: .36 }, { x: -14500, z: -10200, r: 2400, a: .48 },
];
for (let k = 0; k < 22; k++) {  // small islets and motus, kept off the big islands
  const x = X0 + rnd() * L, z = Z0 + rnd() * L, r = 320 + rnd() * 800;
  if (ISL.some(s => Math.hypot(s.x - x, s.z - z) < s.r + r + 700)) { k--; continue }
  ISL.push({ x, z, r, a: .06 + rnd() * .14 });
}
/* every island gets its own stretch, turn and summit; about a third get a barrier reef with a lagoon inside */
for (const s of ISL) { if (!s.plain) s.r *= .84; s.ax = 1 + rnd() * .55; s.rot = rnd() * Math.PI; s.pk = .9 + rnd() * 1.1; s.sum = rnd(); s.reef = !s.plain && s.r > 1500 && rnd() < .45 }
const wrap = d => d - Math.round(d / L) * L;   // shortest distance across the repeating tile
function uplift(u, v) {
  const x = X0 + (u + wa(u, v) * .018 + wc(u, v) * .006) * L, z = Z0 + (v + wb(u, v) * .018 + wd(u, v) * .006) * L;
  let U = 0;
  for (const s of ISL) {
    const ex = wrap(x - s.x), ez = wrap(z - s.z), c = Math.cos(s.rot), sn = Math.sin(s.rot), a1 = (ex * c + ez * sn) / s.ax, a2 = (ez * c - ex * sn) * Math.sqrt(s.ax);
    const d = Math.hypot(a1, a2) / s.r; if (d >= 1.4) continue;
    /* a broad shield with a summit of its own; coastlines broken into bays and headlands */
    const edge = d + (n9(u, v) * .2 + n17(u, v) * .16 + n40(u, v) * .08) * Math.min(1, d * 1.5);
    const sh = Math.pow(Math.max(0, 1 - edge * edge), s.pk) * (.62 + .38 * Math.pow(Math.max(0, 1 - d * (1.6 + s.sum * 1.6)), 1.5)) * s.a;
    U = Math.max(U, sh);
    if (s.plain) { const [px, pz, pr] = s.plain, q = Math.hypot(x - px, z - pz) / pr; if (q < 1.2) U = Math.max(U, .05 * smooth(1.15, .55, q)) }
  }
  return U < .012 ? 0 : U;
}
let N = 128, h = null;
function up(h0, n) { const m = n * 2, o = new Float32Array(m * m); for (let j = 0; j < m; j++)for (let i = 0; i < m; i++) { const x = i / 2, y = j / 2, a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b, g = (p, q) => h0[((b + q) % n) * n + (a + p) % n]; o[j * m + i] = (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy } return o }
for (const [n, steps] of [[128, 200], [256, 100], [512, 56], [1024, 30]]) {
  const t0 = performance.now(), C = L / n, M = n * n; if (h) { h = up(h, N) } else h = new Float32Array(M); N = n;
  const U = new Float32Array(M), R = new Float32Array(M), hard = new Float32Array(M), rec = new Int32Array(M), A = new Float32Array(M), ord = new Int32Array(M), cnt = new Int32Array(M), dl = new Float32Array(M);
  for (let j = 0; j < n; j++)for (let i = 0; i < n; i++) { const k = j * n + i, u = i / n, v = j / n; U[k] = uplift(u, v); R[k] = n40(u, v) * .6 + n90(u, v) * .5; hard[k] = dip(u, v) * 140; h[k] += (rnd() - .5) * C * .02 + (steps === 200 ? U[k] * 40 + (n17(u, v) + n40(u, v)) * 50 * U[k] : n9(u * 2, v * 2) * C * .2 * U[k]) }
  const nb = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], UD = 17, KK = 1 / 100, m = .5;   // big rivers cut hardest: deep valleys, sharp ridges
  for (let s = 0; s < steps; s++) {
    /* where each cell drains to; the sea (no uplift) is where every river ends */
    cnt.fill(0);
    for (let j = 0; j < n; j++)for (let i = 0; i < n; i++) { const k = j * n + i; let b = k, bs = 0, bd = C; if (U[k] > 0) for (let q = 0; q < 8; q++) { const e = nb[q], kk = ((j + e[1] + n) % n) * n + (i + e[0] + n) % n, d = q < 4 ? C : C * 1.41421, sl = (h[k] - h[kk]) / d * (.55 + .9 * rnd()); if (sl > bs) { bs = sl; b = kk; bd = d } } rec[k] = b; dl[k] = bd; if (b !== k) cnt[b]++; A[k] = C * C }
    let w = 0; for (let k = 0; k < M; k++)if (cnt[k] === 0) ord[w++] = k; for (let r = 0; r < w; r++) { const k = ord[r], b = rec[k]; if (b !== k && --cnt[b] === 0) ord[w++] = b }
    for (let r = 0; r < w; r++) { const k = ord[r], b = rec[k]; if (b !== k) A[b] += A[k] }
    /* uplift, then river cutting solved from the coast upwards; hard lava beds resist and stand as cliffs */
    for (let r = w - 1; r >= 0; r--) {
      const k = ord[r], b = rec[k]; if (U[k] <= 0) { h[k] *= .85; continue }
      const hu = h[k] + U[k] * UD * (1 + R[k] * .35); if (b === k) { h[k] = hu; continue }
      const bed = (hu + hard[k]) / 120, f = bed - Math.floor(bed), res = f > .45 && f < .8 && hu > 150 ? .35 : 1, F = KK * UD * res * Math.pow(A[k], m) / dl[k]; h[k] = (hu + F * h[b]) / (1 + F)
    }
    for (let p = 0; p < (n > 300 ? 3 : 2); p++)for (let j = 0; j < n; j++)for (let i = 0; i < n; i++) {
      const k = j * n + i, bed = (h[k] + hard[k]) / 120, f = bed - Math.floor(bed), T = (f > .45 && f < .8 && h[k] > 150 ? 2.8 : .9) * C;
      for (let q = 0; q < 4; q++) { const e = nb[q], kk = ((j + e[1] + n) % n) * n + (i + e[0] + n) % n, d = h[k] - h[kk] - T; if (d > 0) { h[k] -= d * .24; h[kk] += d * .24 } }
    }
  }
  let mx = 0; for (let k = 0; k < M; k++)mx = Math.max(mx, h[k]); console.log(n, 'cells', steps, 'steps', ((performance.now() - t0) / 1000).toFixed(1) + ' s', 'max', mx.toFixed(0));
}
/* soften the cell pattern on the land, then build the sea floor from the distance to the nearest coast */
const M = N * N, C = L / N;
{
  const blur = (a, r) => { for (const ax of [0, 1]) { const o = new Float32Array(M); for (let j = 0; j < N; j++)for (let i = 0; i < N; i++) { let q = 0; for (let t = -r; t <= r; t++)q += ax ? a[j * N + ((i + t + N) % N)] : a[((j + t + N) % N) * N + i]; o[j * N + i] = q / (2 * r + 1) } a = o } return a };
  const b1 = blur(h, 1); for (let k = 0; k < M; k++)h[k] = h[k] * .6 + b1[k] * .4;
}
const land = k => h[k] > 1.2, dist = new Float32Array(M).fill(1e9);
for (let k = 0; k < M; k++)if (land(k)) dist[k] = 0;
for (let it = 0; it < 2; it++) {   // two chamfer sweeps each way, wrapping round the tile
  for (let j = 0; j < N; j++)for (let i = 0; i < N; i++) { const k = j * N + i; for (const [di, dj, w] of [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]) { const kk = ((j + dj + N) % N) * N + (i + di + N) % N; if (dist[kk] + w < dist[k]) dist[k] = dist[kk] + w } }
  for (let j = N - 1; j >= 0; j--)for (let i = N - 1; i >= 0; i--) { const k = j * N + i; for (const [di, dj, w] of [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]]) { const kk = ((j + dj + N) % N) * N + (i + di + N) % N; if (dist[kk] + w < dist[k]) dist[k] = dist[kk] + w } }
}
/* barrier reefs fade in near the islands that have them, so the sea floor has no seams */
const reefW = (x, z) => { let w = 0; for (const s of ISL) if (s.reef) { const d = Math.hypot(wrap(x - s.x), wrap(z - s.z)) - s.r * 1.1; w = Math.max(w, smooth(2600, 900, d)) } return w };
for (let j = 0; j < N; j++)for (let i = 0; i < N; i++) {
  const k = j * N + i; if (land(k)) continue; const u = i / N, v = j / N, d = dist[k] * C, sz = n9(u, v) * .5 + n17(u, v) * .3, w = reefW(X0 + u * L, Z0 + v * L);
  /* a fringing reef flat, its edge, then the drop-off into deep water */
  const shelf = 180 + 380 * (sz * .5 + .5), fr = -1.2 - 4.5 * smooth(0, shelf, d), fs1 = smooth(shelf, shelf + 800, d), deep1 = -45 - 330 * smooth(shelf + 600, shelf + 4200, d);
  let hh = fr * (1 - fs1) + deep1 * fs1;
  if (w > 0) {
    /* lagoon, then a reef crest just under the surface (broken by passes), then the outer slope */
    const R = 900 + 700 * (sz * .5 + .5), lag = -3 - 14 * smooth(0, R * .45, d) * smooth(R * 1.05, R * .55, d), crest = Math.exp(-(((d - R) / 85) ** 2)), pass = smooth(.25, .45, n40(u, v) * .5 + .5);
    const reef = lag + (-.6 - lag) * crest * (1 - pass * .85), sl = smooth(R + 60, R + 700, d), deep = -50 - 330 * smooth(R + 500, R + 4000, d);
    hh = hh * (1 - w) + (reef * (1 - sl) + deep * sl) * w;
  }
  h[k] = hh;
}
const o = new Uint16Array(M); for (let k = 0; k < M; k++)o[k] = Math.min(65535, Math.max(0, Math.round((h[k] - LO) / (HI - LO) * 65535)));
/* a .js output is the game's asset file; anything else gets the raw numbers */
if (out.endsWith('.js')) fs.writeFileSync(out, `/* Heights of the tropical islands, 1024 x 1024 at 32 m, ${LO}..${HI} m, made by tools/islands.mjs */\n(window.SCA=window.SCA||{}).islands=${JSON.stringify(Buffer.from(o.buffer).toString('base64'))};\n`);
else fs.writeFileSync(out, Buffer.from(o.buffer));
let lm = 0, mx = 0; for (let k = 0; k < M; k++) { if (land(k)) lm++; mx = Math.max(mx, h[k]) } console.log('land', (lm / M * 100).toFixed(1) + '%', 'highest', mx.toFixed(0) + ' m');
if (process.argv[3]) {  // shaded preview: sea in blue by depth, land in grey by slope
  const b = Buffer.alloc(M * 3);
  for (let j = 0; j < N; j++)for (let i = 0; i < N; i++) {
    const k = j * N + i, g = (p, q) => h[((j + q + N) % N) * N + (i + p + N) % N], dx = (g(1, 0) - g(-1, 0)) / (2 * C), dz = (g(0, 1) - g(0, -1)) / (2 * C), l = Math.hypot(dx, 1, dz), sh = Math.max(0, (dx * .55 + .5 + dz * .67) / l);
    if (h[k] > 1.2) { const t = Math.min(1, h[k] / 900); b[k * 3] = 60 + sh * 150 * (1 - t * .3); b[k * 3 + 1] = 90 + sh * 130; b[k * 3 + 2] = 40 + sh * 90 } else { const t = Math.min(1, -h[k] / 300); b[k * 3] = 40 * (1 - t); b[k * 3 + 1] = 190 - 150 * t; b[k * 3 + 2] = 200 - 90 * t }
  }
  fs.writeFileSync(process.argv[3], Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), b]));
}
