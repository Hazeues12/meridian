#!/usr/bin/env python3
"""Real wall colours by place, from the wall colours and materials mapped on Overture/OpenStreetMap buildings (ODbL): python3 tools/bake-walls.py walls.jsonl
walls.jsonl: one line per Overture row group: [west, south, east, north, buildings, {column: [[value, count]...]}]. Writes src/data/walls-data.js."""
import json, sys, collections, math
import numpy as np
MAT = {'brick': [[158, 98, 76], [140, 82, 64], [172, 118, 92]], 'plaster': [[222, 212, 192], [212, 200, 176], [226, 222, 212]], 'stucco': [[222, 208, 184], [214, 196, 168], [228, 222, 208]], 'stone': [[186, 176, 156], [170, 160, 142], [198, 190, 172]], 'wood': [[150, 116, 84], [128, 98, 74], [196, 186, 168]], 'timber_framing': [[214, 204, 184], [196, 180, 156]],
       'concrete': [[176, 173, 166], [160, 158, 152], [190, 186, 178]], 'cement_block': [[172, 168, 160], [186, 180, 168], [160, 155, 146]], 'metal': [[150, 156, 160], [170, 172, 172]], 'glass': [[122, 146, 164]], 'clay': [[176, 138, 102], [160, 122, 88]], 'adobe': [[182, 146, 110], [168, 130, 96]], 'mud': [[172, 138, 104], [156, 122, 90]], 'sandstone': [[204, 178, 138], [190, 162, 122]], 'loam': [[176, 142, 108]], 'plastic': [[200, 200, 196]], 'marble': [[214, 210, 202]]}
PAINTED = [[238, 230, 210], [228, 216, 192], [242, 238, 230], [224, 200, 172], [208, 222, 216], [234, 208, 190], [240, 226, 180], [216, 214, 206]]  # block houses in the United States are rendered and painted
def hexc(h):
    try: h = h.lstrip('#'); return [int(h[i:i + 2], 16) for i in (0, 2, 4)] if len(h) == 6 else None
    except ValueError: return None
def tame(c):  # tags are often pure named colours: pull them toward what paint and weather leave
    r, g, b = c; l = .3 * r + .59 * g + .11 * b; mx, mn = max(c), min(c); s = mx - mn; k = min(1, 92 / s) if s else 1; o = [l + (v - l) * k for v in c]; l2 = min(226, max(62, l)); return [min(236, max(30, v + l2 - l)) for v in o]
ROOF = {'roof_tiles': [[164, 92, 66], [148, 80, 60], [178, 108, 80], [130, 76, 62]], 'slate': [[84, 88, 96], [98, 102, 108]], 'metal': [[150, 156, 160], [126, 132, 136], [112, 86, 74]], 'copper': [[104, 142, 128]], 'concrete': [[168, 166, 158], [150, 148, 142]], 'gravel': [[150, 146, 138]], 'tar_paper': [[84, 84, 86], [100, 98, 98]], 'thatch': [[150, 126, 86]], 'eternit': [[150, 148, 142]], 'grass': [[108, 128, 80]], 'wood': [[116, 92, 70]], 'glass': [[122, 146, 164]], 'plastic': [[170, 170, 168]]}
def bare(y, x):  # is a 'brick' tag likely to be brick you can see? In central and southern Europe, the Near East and Asia it mostly means brick under plaster
    if -12 < x < 8 and y > 49.4 or 8 <= x < 16 and y > 52.6 or x < -30 or y < 0 and x > 110 or -20 < y < 6 and 28 < x < 42: return 1
    return .45 if 16 <= x < 32 and y > 53 else .12
def gather(col, mat, table, us_rule):
    fine, coarse = collections.defaultdict(list), collections.defaultdict(list)
    for line in open(sys.argv[1]):
        w, s, e, n, tot, d = json.loads(line)
        if e - w > 3 or n - s > 3: continue
        it = [(tame(c), k ** .8) for v, k in d.get(col, []) if (c := hexc(v))]; us = us_rule and 24 < s < 49.5 and -125 < w < -66
        for v, k in d.get(mat, []): m = PAINTED if us and v in ('concrete', 'cement_block', 'stucco', 'plaster') else table.get(v, []); it += [(c, (.15 if table is MAT and v in ('glass', 'metal') else .75 * bare((s + n) / 2, (w + e) / 2) if v == 'brick' else .75) * k ** .8 / len(m)) for c in m]  # glass and metal are tagged on showpieces
        if not it: continue
        y, x = (s + n) / 2, (w + e) / 2; coarse[math.floor(y / 2), math.floor(x / 2)] += it
        if e - w < .6 and n - s < .6: fine[math.floor(y * 4), math.floor(x * 4)] += it
    return fine, coarse
def pal(it, k=8, rng=np.random.default_rng(7)):
    C = np.array([c for c, _ in it], float); W = np.array([w for _, w in it], float); L = C @ [.3, .59, .11]; X = np.c_[L, (C[:, 0] - C[:, 2]) * .8, (C[:, 1] - (C[:, 0] + C[:, 2]) / 2) * .8]; m = min(5, len(np.unique(X.round(), axis=0))); P = X[rng.choice(len(X), m, p=W / W.sum(), replace=False if (W > 0).sum() >= m else True)]
    for _ in range(14):
        a = ((X[:, None] - P[None]) ** 2).sum(2).argmin(1); P = np.array([np.average(X[a == i], axis=0, weights=W[a == i]) if (a == i).any() else P[i] for i in range(m)])
    q = [(W[a == i].sum(), np.average(C[a == i], axis=0, weights=W[a == i])) for i in range(m) if (a == i).any()]; q.sort(key=lambda t: -t[0]); t = sum(w for w, _ in q); out = []
    for w, c in q: out += [c] * max(1, round(k * w / t))
    out = out[:k]; out += [q[0][1]] * (k - len(out)); return [[int(round(v)) for v in c] for c in out]
enc = lambda p: ''.join('%02x%02x%02x' % tuple(c) for c in p)
WG = lambda it: sum(w for _, w in it)
js = '// Real wall and roof colours by place: eight per cell, as common as they are among mapped buildings there. Baked by tools/bake-walls.py from Overture Maps / OpenStreetMap building tags (ODbL).\n'
for name, col, mat, table, us in [('WALL', 'facade_color', 'facade_material', MAT, True), ('ROOFS', 'roof_color', 'roof_material', ROOF, False)]:
    fine, coarse = gather(col, mat, table, us); F = {k: pal(v) for k, v in fine.items() if WG(v) >= 45}; K = {k: pal(v) for k, v in coarse.items() if WG(v) >= 14}
    for tag, T in (('FINE', F), ('COARSE', K)): js += f'export const {name}_{tag} = ' + json.dumps({f'{a},{b}': enc(p) for (a, b), p in sorted(T.items())}, separators=(',', ':')) + ';\n'
    print(name, len(F), 'fine', len(K), 'coarse')
    for n, y, x in [('London', 51.5, -.12), ('Miami', 25.77, -80.2), ('Cairo', 30.05, 31.24), ('Mumbai', 19, 72.85), ('Tokyo', 35.68, 139.7), ('Oslo', 59.91, 10.75), ('Lima', -12.05, -77.04), ('Rome', 41.9, 12.5), ('Moscow', 55.75, 37.6), ('SaoPaulo', -23.55, -46.63), ('Lagos', 6.5, 3.4), ('Beijing', 39.9, 116.4), ('Santorini', 36.42, 25.43), ('Vienna', 48.2, 16.37), ('Kyoto', 35, 135.77), ('Prague', 50.08, 14.42), ('Seville', 37.39, -5.99)]:
        k = (math.floor(y * 4), math.floor(x * 4)); print(' ', n, 'fine' if k in F else 'coarse', (F.get(k) or K.get((math.floor(y / 2), math.floor(x / 2))) or ['none'])[::2])
open('src/data/walls-data.js', 'w').write(js); print(len(js), 'bytes')
