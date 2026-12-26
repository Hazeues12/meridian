#!/usr/bin/env python3
"""WSF 3D building height (DLR, CC BY 4.0) -> public/heights/{x}-{y}.bin: zoom 7 squares of 1024 x 1024 cells, one byte each in half metres, deflated.
Usage: python3 tools/bake-heights.py WSF3D_V02_BuildingHeight.tif"""
import sys, os, json, math, zlib, numpy as np, rasterio
from rasterio.windows import Window
from concurrent.futures import ProcessPoolExecutor
Z, N = 7, 1024
def one(a):
    p, x, y = a; n = 2 ** Z; src = rasterio.open(p); T = src.transform
    lat = lambda v: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * v / n)))); w, e, no, so = x / n * 360 - 180, (x + 1) / n * 360 - 180, lat(y), lat(y + 1)
    c0, c1 = (w - T.c) / T.a, (e - T.c) / T.a; r0, r1 = (no - T.f) / T.e, (so - T.f) / T.e
    if r1 < 0 or r0 > src.height: return None
    a0, b0 = max(0, int(r0)), min(src.height, math.ceil(r1)); q0, q1 = max(0, int(c0)), min(src.width, math.ceil(c1))
    if a0 >= b0 or q0 >= q1: return None
    d = src.read(1, window=Window(q0, a0, q1 - q0, b0 - a0)).astype(np.float32); d[d > 60000] = 0
    if not d.any(): return None
    lats = T.f + (np.arange(a0, b0) + .5) * T.e; m = (1 - np.arcsinh(np.tan(np.radians(lats))) / math.pi) / 2 * n - y; ry = np.floor(m * N).astype(int); rx = np.floor(((T.c + (np.arange(q0, q1) + .5) * T.a + 180) / 360 * n - x) * N).astype(int)
    ok = (ry >= 0) & (ry < N); ox = (rx >= 0) & (rx < N); d = d[ok][:, ox]; ry, rx = ry[ok], rx[ox]; f = np.add.outer(ry * N, rx).ravel(); v = d.ravel() * src.meta_scale if hasattr(src, 'meta_scale') else d.ravel() * SCALE; k = v > 0
    s = np.bincount(f[k], v[k], N * N); c = np.bincount(f[k], minlength=N * N); h = np.where(c > 0, s / np.maximum(c, 1), 0); h[h < 4.5] = 0 # low blocks keep the ordinary guess
    if (h > 0).sum() < 6: return None
    b = zlib.compress(np.clip(np.round(h * 2), 0, 255).astype(np.uint8).tobytes(), 9); open(f'public/heights/{x}-{y}.bin', 'wb').write(b); return f'{x}-{y}', len(b)
SCALE = 0.1
if __name__ == '__main__':
    os.makedirs('public/heights', exist_ok=True); src = rasterio.open(sys.argv[1]); print(src.profile, src.tags(), src.scales, src.overviews(1))
    if len(sys.argv) > 2: sys.exit()
    with ProcessPoolExecutor(2) as e: R = [r for r in e.map(one, [(sys.argv[1], x, y) for y in range(24, 92) for x in range(128)], chunksize=16) if r]
    json.dump([r[0] for r in R], open('public/heights/index.json', 'w')); print(len(R), sum(r[1] for r in R) / 1e6, 'MB')
