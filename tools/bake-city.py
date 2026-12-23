#!/usr/bin/env python3
"""Deflates what tools/bake-city.c wrote and lists it: python3 tools/bake-city.py <raw dir> <id>  ->  public/city/<id>/<row>_<col>.z and src/data/local/city-packs.json (a bit per cell)."""
import json, os, sys, zlib, glob, base64
raw, name = sys.argv[1:3]; out = f'public/city/{name}'; os.makedirs(out, exist_ok=True); cells = []; tot = 0
for f in sorted(glob.glob(raw + '/*.raw')):
    i, j = map(int, os.path.basename(f)[:-4].split('_')); z = zlib.compress(open(f, 'rb').read(), 9); tot += len(z); open(f'{out}/{i}_{j}.z', 'wb').write(z); cells.append((i, j))
i0, j0 = min(c[0] for c in cells), min(c[1] for c in cells); h, w = max(c[0] for c in cells) - i0 + 1, max(c[1] for c in cells) - j0 + 1; bits = bytearray((w * h + 7) // 8)
for i, j in cells: k = (i - i0) * w + j - j0; bits[k >> 3] |= 1 << (k & 7)
p = 'src/data/local/city-packs.json'; idx = json.load(open(p)) if os.path.exists(p) else {}
idx[name] = [i0, j0, h, w, base64.b64encode(bytes(bits)).decode()]; json.dump(idx, open(p, 'w'), separators=(',', ':')); print(name, len(cells), 'files', tot // 1024, 'KB')
