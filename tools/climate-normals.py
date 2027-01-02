#!/usr/bin/env python3
"""Packs monthly climate averages into src/data/climate-normals.json for src/sim/climate.js.

Sources, both public: NASA POWER climatology (temperature at 2 m, snow depth, daily range; https://power.larc.nasa.gov)
fetched in 10 degree boxes as <dir>/pw/<PARAM>_<lon>_<lat>.json, and GPCP precipitation 1991-2020 from NOAA PSL as <dir>/pr.nc.
Temperatures are stored as they would be at sea level (6.2 C per km), so that the game can put any height back on."""
import base64, glob, json, math, re, sys
import h5py, numpy as np
D = sys.argv[1]; W, H, L = 144, 72, .0062; M = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split()
def grid(par, n):
    s = np.zeros((n, H, W)); c = np.zeros((n, H, W)); e = np.zeros((H, W)); q = np.zeros((H, W))
    for f in glob.glob(f'{D}/pw/{par}_[-0-9]*.json'):
        try: F = json.load(open(f))['features']
        except Exception: continue
        for p in F:
            x, y, z = p['geometry']['coordinates']; v = p['properties']['parameter'][par]; i = int(((x + 180) % 360) / 2.5); j = min(H - 1, int((y + 90) / 2.5)); e[j, i] += max(0, z); q[j, i] += 1
            for m in range(n):
                t = v[M[m]] if n > 1 else v['ANN']
                if t <= -990: continue
                s[m, j, i] += t + (L * max(0, z) if par == 'T2M' else 0); c[m, j, i] += 1
    return np.where(c > 0, s / np.maximum(c, 1), 0), e / np.maximum(q, 1), c
t, e, c = grid('T2M', 12); print('temperature cells', (c[0] > 0).sum(), 'of', W * H, t.min(), t.max())
s, _, c = grid('SNODP', 12); print('snow cells', (c[0] > 0).sum(), s.max()); r, _, c = grid('T2M_RANGE', 1); print('range', (c > 0).sum(), r.max())
p = h5py.File(f'{D}/pr.nc')['precip'][:]; p = np.roll(np.nan_to_num(np.clip(p, 0, 60)), 72, axis=2)
h = h5py.File(f'{D}/pr.nc'); assert h['lat'][0] < 0 and h['lon'][0] < 5
def nib(a): a = np.clip(np.rint(a), 0, 15).astype(np.uint8).ravel(); return (a[0::2] | (a[1::2] << 4)).tobytes()
b = lambda x: base64.b64encode(x).decode()
S = np.where(s > .25, 1 + 2 * np.log2(np.maximum(s, .25) / .35), 0)
json.dump({'source': 'NASA POWER climatology; GPCP precipitation 1991-2020, NOAA PSL', 't': b(np.clip(np.rint(t * 2), -127, 127).astype(np.int8).tobytes()), 'p': b(nib(np.sqrt(p * 12))), 's': b(nib(S)), 'r': b(np.clip(np.rint(r[0] * 8), 0, 255).astype(np.uint8).tobytes()), 'e': [int(round(v / 25)) for v in e.ravel()]}, open('src/data/climate-normals.json', 'w'), separators=(',', ':'))
