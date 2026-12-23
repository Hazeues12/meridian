#!/usr/bin/env python3
"""Miami-Dade County's BuildingModel3D (every building, 2015, heights in feet) -> labelled roof polygons that tools/bake-city.c packs.
Download: arcgis.com item ab4d3a61e60c441bbfc1098d701fc991 (Miami-Dade County, provided "as is"; not a survey). pip install pyogrio pyproj numpy
python3 tools/bake-miami.py BuildingModel.gdb part0.gml 0 2 & python3 tools/bake-miami.py BuildingModel.gdb part1.gml 1 2; cat part*.gml | bake-city 32617 raw; python3 tools/bake-city.py raw miami"""
import struct, sys, math, pyogrio, numpy as np
from pyproj import Transformer
FT = 0.3048; T = Transformer.from_crs(3857, 32617, always_xy=True)
def read(b, o=0):
    e = '<' if b[o] else '>'; t = struct.unpack_from(e + 'I', b, o + 1)[0]; o += 5; k = t % 1000 if t < 4000 else t & 0xffff; D = 3 if (1000 < t < 2000 or t & 0x80000000) else 2
    n = struct.unpack_from(e + 'I', b, o)[0]; o += 4
    if k in (3, 17):
        out = []
        for i in range(n):
            m = struct.unpack_from(e + 'I', b, o)[0]; o += 4
            if D == 3 and i == 0 and m > 3: out.append(np.frombuffer(b, e + 'f8', m * 3, o).reshape(m, 3)[:-1])
            o += 8 * m * D
        return out, o
    L = []
    for _ in range(n): q, o = read(b, o); L += q
    return L, o
def fan(p): return [(p[0], p[i], p[i + 1]) for i in range(1, len(p) - 1)]
def roofs(tri):
    """Triangles (metres) -> roof polygons: neighbours in one plane joined, inner edges dropped."""
    F = []; zmin = min(v[2] for t in tri for v in t)
    for a, b, c in tri:
        nx = (b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]); ny = (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]); nz = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]); l = math.sqrt(nx*nx+ny*ny+nz*nz)
        if l < 0.02 or abs(nz) < 0.12 * l or (a[2] + b[2] + c[2]) / 3 < zmin + 1.4: continue
        if nz < 0: b, c = c, b; nx, ny, nz = -nx, -ny, -nz
        F.append(((a, b, c), (nx / l, ny / l, nz / l)))
    E = {}; par = list(range(len(F)))
    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for i, (t, n) in enumerate(F):
        for k in range(3): E.setdefault((t[k], t[(k + 1) % 3]), i)
    for (a, b), i in E.items():
        j = E.get((b, a))
        if j is not None and j != i: p, q = F[i][1], F[j][1]
        else: continue
        if p[0]*q[0] + p[1]*q[1] + p[2]*q[2] > 0.9993: par[root(i)] = root(j)
    G = {}
    for i in range(len(F)): G.setdefault(root(i), []).append(F[i][0])
    out = []
    for g in G.values():
        if len(g) == 1: out.append(list(g[0])); continue
        S = set(); 
        for t in g:
            for k in range(3):
                a, b = t[k], t[(k + 1) % 3]
                if (b, a) in S: S.discard((b, a))
                else: S.add((a, b))
        nx = {}; ok = True
        for a, b in S:
            if a in nx: ok = False; break
            nx[a] = b
        if not ok or not nx: out += [list(t) for t in g]; continue
        s = next(iter(nx)); L = [s]; c = nx[s]
        while c != s and c in nx and len(L) <= len(nx): L.append(c); c = nx[c]
        if len(L) != len(nx) or c != s or len(L) > 250: out += [list(t) for t in g]; continue # a courtyard: leave it in triangles
        K = [p for i, p in enumerate(L) if abs((p[0]-L[i-1][0])*(L[(i+1)%len(L)][1]-p[1]) - (p[1]-L[i-1][1])*(L[(i+1)%len(L)][0]-p[0])) > 0.03 * max(0.3, math.hypot(L[(i+1)%len(L)][0]-L[i-1][0], L[(i+1)%len(L)][1]-L[i-1][1]))]
        out.append(K if len(K) > 2 else L)
    return out, zmin
def main(src, dst, part, parts):
    N = pyogrio.read_info(src)['features']; f = open(dst, 'w'); step = 4000; bad = 0
    for s in range(part * step, N, parts * step):
        d = pyogrio.raw.read(src, skip_features=s, max_features=step, columns=[])
        polys = []; at = []
        for b in d[2]:
            try: q = read(bytes(b))[0]
            except Exception: q = []; bad += 1
            at.append((len(polys), len(polys) + len(q))); polys += q
        if not polys: continue
        n = np.cumsum([0] + [len(p) for p in polys]); P = np.concatenate(polys); x, y = T.transform(P[:, 0], P[:, 1]); V = list(zip(np.round(x, 2).tolist(), np.round(y, 2).tolist(), np.round(P[:, 2] * FT, 2).tolist()))
        for a, b in at:
            tri = [t for k in range(a, b) for t in fan(V[n[k]:n[k + 1]])]
            if not tri: continue
            R, z = roofs(tri)
            if not R: continue
            g = R[0]; f.write('<bldg:Building>\n<bldg:GroundSurface><gml:posList>' + ' '.join('%.2f %.2f %.2f' % (p[0], p[1], z) for p in g[:3]) + '</gml:posList></bldg:GroundSurface><bldg:RoofSurface>\n')
            for r in R: f.write('<gml:posList>' + ' '.join('%.2f %.2f %.2f' % p for p in r) + '</gml:posList>\n')
            f.write('</bldg:RoofSurface>\n')
    print(part, 'done, unreadable:', bad)
main(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))
