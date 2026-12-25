#!/usr/bin/env python3
"""New York as the city records it: every lot's type, age, floors and shops (PLUTO), the material of landmarked fronts (Landmarks Preservation Commission)
and every living street tree with its species and trunk (2015 Street Tree Census). All from NYC Open Data. Usage: python3 tools/bake-ny.py <folder of csv files>
One small file per z14 tile: Uint16 lots, trees; then 6 bytes a lot (x, y as Uint16; kind + shop + material; age + floors) and 5 a tree (x, y; species + trunk)."""
import csv, glob, math, os, struct, sys, json
D = sys.argv[1]; Z = 14; N = 2 ** Z; OUT = 'public/street/ny'; os.makedirs(OUT, exist_ok=True)
for f in glob.glob(OUT + '/*'): os.remove(f)
def rows(k):
    for f in sorted(glob.glob(f'{D}/{k}-*.csv')): yield from csv.DictReader(open(f))
def place(lat, lon):
    x = (lon + 180) / 360 * N; r = math.radians(lat); y = (1 - math.asinh(math.tan(r)) / math.pi) / 2 * N; return int(x), int(y), int((x % 1) * 65535), int((y % 1) * 65535)
# material: 0 not recorded, 1 red brick, 2 brownstone, 3 pale stone, 4 tan or buff brick, 5 wood, 6 cast iron, 7 stucco
def mat(s):
    s = s.lower()
    if 'brownstone' in s or 'sandstone' in s: return 2
    if any(w in s for w in ('buff', 'tan ', 'yellow', 'beige', 'roman', 'cream')): return 4
    if 'brick' in s: return 1
    if any(w in s for w in ('limestone', 'granite', 'marble', 'terra', 'stone')): return 3
    if 'wood' in s or 'shingle' in s or 'clapboard' in s: return 5
    if 'iron' in s: return 6
    return 7 if 'stucco' in s else 0
M = {}
for r in rows('lpc'):
    m = mat(r['mat_prim'] or '')
    if m and r['bbl']: M.setdefault(r['bbl'].split('.')[0], m)
# kind: 0 house, 1 walk-up flats, 2 flats with a lift, 3 loft, factory or warehouse, 4 offices, shops, hotels, 5 public building, 6 garage
def kind(c, fl):
    a = c[:1]
    if a in 'AB' or c in ('S0', 'S1', 'S2', 'C0'): return 0
    if a in 'CS': return 1
    if a in 'DR': return 2 if fl > 6 else 1
    if a in 'EFL': return 3
    if a in 'KOHJ': return 4
    return 6 if a in 'GVTUZ' else 5
def age(y): return 0 if y < 1700 else 1 if y < 1850 else 2 if y < 1880 else 3 if y < 1900 else 4 if y < 1920 else 5 if y < 1945 else 6 if y < 1980 else 7
T = {}; n = [0, 0, 0]
for r in rows('lot'):
    try: lat, lon = float(r['latitude']), float(r['longitude']); fl = float(r['numfloors'] or 0)
    except ValueError: continue
    if fl <= 0 or r['bldgclass'][:1] == 'V': continue
    x, y, a, b = place(lat, lon); m = M.get(r['bbl'].split('.')[0], 0); n[2] += m > 0
    T.setdefault((x, y), ([], []))[0].append(struct.pack('<HHBB', a, b, kind(r['bldgclass'], fl) | (8 if float(r['retailarea'] or 0) > 100 else 0) | m << 4, age(int(float(r['yearbuilt'] or 0))) | min(31, round(fl)) << 3)); n[0] += 1
SP = [('planetree', 0), ('honeylocust', 1), ('pear', 2), ('cherry', 6), ('plum', 6), ('crab', 6), ('redbud', 6), ('oak', 3), ('maple', 4), ('linden', 5), ('zelkova', 7), ('elm', 7), ('ginkgo', 8), ('sophora', 1), ('coffeetree', 1), ('pine', 10), ('spruce', 10), ('cedar', 10), ('cypress', 10), ('fir', 10)]
for r in rows('tree'):
    if r['status'] != 'Alive': continue
    s = (r['spc_common'] or '').lower(); g = next((v for k, v in SP if k in s), 9); x, y, a, b = place(float(r['latitude']), float(r['longitude']))
    T.setdefault((x, y), ([], []))[1].append(struct.pack('<HHB', a, b, g | min(15, int(float(r['tree_dbh'] or 3)) // 2) << 4)); n[1] += 1
size = 0
for (x, y), (l, t) in T.items(): b = struct.pack('<HH', len(l), len(t)) + b''.join(l) + b''.join(t); open(f'{OUT}/{x}-{y}.bin', 'wb').write(b); size += len(b)
json.dump(sorted(f'{x}-{y}' for x, y in T), open('src/data/local/ny-tiles.json', 'w')); print('lots', n[0], 'with a recorded material', n[2], 'trees', n[1], 'tiles', len(T), round(size / 1e6, 2), 'MB')
