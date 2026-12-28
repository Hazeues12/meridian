# Sculpts the Statue of Liberty from distance fields (original work for this game, proportions from the National Park Service's published measurements: heel to head 34 m,
# heel to torch 46 m). Writes src/data/liberty.js. Front is -z, up is +y, metres, feet at y = 0. Run: python3 tools/sculpt-liberty.py
import numpy as np, base64, sys
from skimage.measure import marching_cubes
import fast_simplification
S = 0.13; X = np.arange(-8, 8, S, np.float32); Y = np.arange(-0.6, 47.2, S, np.float32); Z = np.arange(-6.4, 6, S, np.float32)
x, y, z = np.meshgrid(X, Y, Z, indexing='ij')
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def ell(cx, cy, cz, rx, ry, rz, X=None): p = X or (x, y, z); u = (p[0] - cx) / rx; v = (p[1] - cy) / ry; w = (p[2] - cz) / rz; a = np.sqrt(u * u + v * v + w * w); b = np.sqrt((u / rx) ** 2 + (v / ry) ** 2 + (w / rz) ** 2) + 1e-9; return a * (a - 1) / b
def cap(a, b, r0, r1): a = np.array(a); d = np.array(b) - a; h = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1); return np.sqrt((x - a[0] - d[0] * h) ** 2 + (y - a[1] - d[1] * h) ** 2 + (z - a[2] - d[2] * h) ** 2) - (r0 + (r1 - r0) * h)
def rot(px, py, pz, cx, cy, cz, ax=0, ay=0, az=0):
    p, q, r = px - cx, py - cy, pz - cz; c, s = np.cos(ay), np.sin(ay); p, r = p * c - r * s, p * s + r * c; c, s = np.cos(ax), np.sin(ax); q, r = q * c - r * s, q * s + r * c; c, s = np.cos(az), np.sin(az); return p * c - q * s, p * s + q * c, r
def box(p, hx, hy, hz, r=.05): a, b, c = np.abs(p[0]) - hx + r, np.abs(p[1]) - hy + r, np.abs(p[2]) - hz + r; return np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2 + np.maximum(c, 0) ** 2) + np.minimum(np.maximum(a, np.maximum(b, c)), 0) - r
tri = lambda t: np.abs((t % 1) - .5) * 2
th = np.arctan2(z, x)
# the long under-robe: deep pleats that hang from the hips, wander a little and spread at the feet
ys = [0, .6, 3, 8, 14, 19, 22.5, 25, 27, 28.2, 29, 30]; rs = [5.0, 4.85, 4.45, 4.0, 3.75, 3.55, 3.3, 3.25, 3.1, 2.6, 1.5, 1.1]
R = np.interp(y, ys, rs); warp = .5 * np.sin(y * .31 + th * 2) + .28 * np.sin(y * .83 + th * 5)
pl = np.sin(th * 15 + warp * 1.4) * .5 + np.sin(th * 27 - warp * 2 + y * .12) * .3; pl = np.sign(pl) * np.abs(pl) ** .8
low = np.clip((21 - y) / 5, 0, 1); q = np.sqrt(x * x + (z / .86) ** 2); d = (q - R - .46 * low * pl * np.clip(.55 + (20 - y) / 28, .4, 1.2)) * .72
d = np.maximum(d, -y); d = np.maximum(d, y - 29.6)
# one knee pushes forward under the cloth
d = smin(d, cap((1.25, 13.5, -2.4), (1.5, 1.5, -3.3), 1.35, 1.2), 1.6); d = smin(d, cap((1.4, .5, -3.6), (1.5, .35, -5.0), .75, .55), .5); d = smin(d, cap((-1.2, .5, -3.4), (-1.3, .35, -4.7), .75, .55), .5)
# the mantle: over the left shoulder, across the chest, down in diagonal folds to the right hip, and a long edge down the left side
diag = y + x * .95 + np.abs(z) * .15; m = (q - R - .34 - .23 * tri(diag * .78 + .18 * np.sin(th * 3 + y * .4)) ** 1.6 - .1 * tri(diag * 1.9)) * .7
edge = np.maximum(y - 27.4 + np.clip(x, 0, 9) * .55, 8.2 + (x + 3.6) * 1.25 + 1.2 * np.sin(th * 2) - y); d = smin(d, np.maximum(m, edge * .7), .18)
fall = (np.sqrt((x + 3.5) ** 2 + (z + .4) ** 2 / 1.7) - 1.15 - .22 * np.sin(np.arctan2(z + .4, x + 3.5) * 9 + y * .2)) * .75; d = smin(d, np.maximum(fall, np.maximum(4.6 + .5 * np.sin(x * 4) - y, y - 24.5)), .5)
d = smin(d, ell(0, 25.0, -1.9, 2.3, 2.0, 1.5), 1.2)
# shoulders, neck
d = smin(d, cap((-2.6, 27.1, .1), (2.6, 27.2, .1), 1.35, 1.35), .9); d = smin(d, cap((0, 27.5, .2), (0, 30.6, -.15), 1.1, .92), .55)
# head: the long straight nose, heavy brow, full mouth, waved hair drawn back under the diadem
h = ell(0, 31.75, -.15, 1.32, 1.95, 1.55); h = smin(h, ell(0, 30.55, -.85, .85, .75, .75), .5); ax = np.abs(x)
h = smin(h, cap((0, 32.15, -1.6), (0, 31.35, -1.98), .13, .24), .2); h = smin(h, cap((-.18, 31.3, -1.75), (.18, 31.3, -1.75), .16, .16), .12)
def sm(a, b, k): return -smin(-a, b, k)
eye = np.sqrt(((ax - .5) / 1.5) ** 2 + ((y - 31.98) / .8) ** 2 + (z + 1.62) ** 2) - .24; h = sm(h, eye, .2); h = np.minimum(h, np.sqrt(((ax - .5) / 1.45) ** 2 + ((y - 31.98) / .95) ** 2 + (z + 1.38) ** 2) - .235)
brow = np.sqrt((np.maximum(np.abs(ax - .52) - .33, 0)) ** 2 + (y - 32.27 + (ax - .5) ** 2 * .3) ** 2 + (z + 1.5) ** 2) - .13; h = smin(h, brow, .16)
for yy, r in ((30.98, .125), (30.8, .135)): h = smin(h, np.sqrt(np.maximum(ax - .3, 0) ** 2 + (y - yy) ** 2 + (z + 1.5) ** 2) - r, .07)
h = smin(h, ell(0, 30.32, -1.3, .42, .3, .32), .22)
hy = np.sqrt((x / 1.58) ** 2 + ((y - 31.9) / 2.02) ** 2 + ((z - .2) / 1.75) ** 2); hair = (hy - 1) * 1.55 - .1 * np.sin(np.arctan2(y - 31.6, ax + .001) * 11 + z * 3.2) * np.clip(hy * 2 - 1, 0, 1); hair = np.maximum(hair, -(z + 1.02 - np.clip(y - 32.3, 0, 1) * .9)); hair = smin(hair, ell(0, 31.1, 1.75, .8, .85, .75), .4); h = smin(h, hair, .1)
d = smin(d, h, .3)
# diadem and its seven rays
a = np.sqrt(x * x + ((z + .1) / 1.05) ** 2); yk = y - (32.95 - (z + .1) * .12); d = np.minimum(d, np.maximum(np.abs(a - 1.72) - .13, np.maximum(np.abs(yk) - .42 - .16 * np.clip(-z, 0, 2) * .5, z - .75)))
for k in range(7):
    t = (k - 3) * .47; u = np.array([np.sin(t), .55 + .35 * np.cos(t), -np.cos(t) * .72]); u /= np.linalg.norm(u); o = np.array([np.sin(t) * 1.68, 33.2, -np.cos(t) * 1.72 - .1]); e = o + u * (2.9 if k % 2 else 3.2); d = np.minimum(d, cap(o, e, .24, .09))
# right arm raised, bare below the bunched sleeve
A, E, H = (2.95, 27.1, .15), (4.35, 32.3, -.1), (3.95, 38.4, -.55); d = smin(d, cap(A, E, 1.18, .86), .8); d = smin(d, cap(E, H, .86, .55), .3)
sl = cap((2.7, 26.3, .15), (4.2, 31.0, 0), 1.5, 1.3); d = smin(d, (sl - .2 * np.sin((y * 1.1 - x * .8) * 4.2 + np.sin(z * 2))) * .75, .4)
d = smin(d, ell(3.95, 38.95, -.6, .62, .72, .66), .3)
for i in range(4): d = smin(d, cap((3.42, 38.75 + i * .27, -.95), (4.35, 38.72 + i * .27, -1.18), .17, .16), .08)
# torch: handle, cup, gallery with its rail
T = np.sqrt((x - 3.95) ** 2 + (z + .62) ** 2); d = np.minimum(d, np.maximum(T - np.interp(y, [36.6, 37.2, 38, 40, 40.9, 41.5, 41.9], [.12, .3, .27, .34, .62, 1.25, 1.35]), np.maximum(36.5 - y, y - 41.9)))
d = np.minimum(d, np.maximum(np.abs(T - 1.52) - .07, np.abs(y - 42.55) - .07)); d = np.minimum(d, np.maximum(T - 1.62, np.abs(y - 41.9) - .1))
for k in range(14): c = k / 14 * 6.2832; d = np.minimum(d, np.maximum(np.sqrt((x - 3.95 - 1.52 * np.cos(c)) ** 2 + (z + .62 - 1.52 * np.sin(c)) ** 2) - .07, np.abs(y - 42.2) - .4))
# left arm holds the tablet
B, F, G = (-2.9, 26.9, .1), (-4.15, 22.2, -.5), (-3.3, 20.7, -3.1); d = smin(d, cap(B, F, 1.35, 1.12), .8); d = smin(d, cap(F, G, 1.0, .55), .35); d = smin(d, ell(-3.2, 20.7, -3.35, .5, .6, .7), .2)
p = rot(x, y, z, -4.35, 23.6, -2.75, ax=-.16, ay=.42, az=.1); d = np.minimum(d, box(p, 2.05, 3.6, .3)); d = np.minimum(d, np.maximum(box(p, 1.75, 3.3, .36), -box(p, 1.6, 3.15, 1)))
def mesh(f, n):
    v, t, _, _ = marching_cubes(np.pad(f, 1, constant_values=1).astype(np.float32), 0, spacing=(S, S, S)); v = v + [X[0] - S, Y[0] - S, Z[0] - S]; t = t[:, ::-1]; v, t = v.astype(np.float32), t.astype(np.int32)
    for k in range(12):
        if len(t) <= n * 1.05: break
        v, t = fast_simplification.simplify(v, t, target_count=max(n, len(t) // 2), agg=7 + k % 3)
    return v, t
body = mesh(d, 15000)
fl = ell(3.95, 43.9, -.62, .95, 1.5, .95) - .16 * np.sin(np.arctan2(z + .62, x - 3.95) * 5 + y * 2.2); fl = smin(fl, cap((3.95, 44.5, -.62), (4.15, 46.3, -.5), .6, .07), .5); flame = mesh(fl * .8, 700)
def pack(m): v, t = m; q = np.round(v * 500).astype('<i2'); return base64.b64encode(q.tobytes()).decode(), base64.b64encode(t.astype('<u2').tobytes()).decode(), len(v), len(t)
o = [pack(body), pack(flame)]; print([(a[2], a[3]) for a in o], body[0].min(0), body[0].max(0))
open('/home/claude/meridian/src/data/liberty.js', 'w').write('// Baked by tools/sculpt-liberty.py: [positions int16 / 500 m, triangles uint16] for the copper figure and the gilded flame.\nexport const LIBERTY = ' + str([[a[0], a[1]] for a in o]).replace("'", '"') + ';\n')
np.savez('/tmp/lib/m.npz', v=body[0], t=body[1], fv=flame[0], ft=flame[1])
