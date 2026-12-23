#!/usr/bin/env python3
"""Where each block of Japan's surveyed buildings is (Project PLATEAU, MLIT, CC BY 4.0): public/plateau/<n>.bin and src/data/local/plateau.json.
python3 tools/bake-plateau-index.py workdir   (asks the PLATEAU data catalogue for its building sets, then reads each tileset.json once)
Real roof shapes (LOD2, no photos) where a city has them, surveyed blocks (LOD1) elsewhere. Each .bin: per block uint16 west, south, east, north (shares of the
area's box) uint16 which folder, uint16 spare, uint32 the number in its file name."""
import json, os, struct, sys, urllib.request, concurrent.futures as cf, math, re
W = sys.argv[1]; os.makedirs(W + '/ts', exist_ok=True); os.makedirs('public/plateau', exist_ok=True); cat = W + '/all.json'
def get(u, data=None, tries=3):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u, data, {'content-type': 'application/json'} if data else {}), timeout=90).read()
        except Exception as e: err = e
    raise err
if not os.path.exists(cat): open(cat, 'wb').write(get('https://api.plateauview.mlit.go.jp/datacatalog/graphql', json.dumps({'query': '{ datasets(input:{includeTypes:["bldg"]}){ id ... on PlateauDataset { items{ format url lod texture } } } }'}).encode()))
D = json.loads(open(cat).read())['data']['datasets']; D.sort(key=lambda d: d['id'])
def one(d):
    it = d['items']; q = next((i for i in it if i['lod'] == 2 and i['texture'] == 'NONE'), None); lod = 2 if q else 1; q = q or next((i for i in it if i['lod'] == 1), None)
    if not q: return None
    f = f"{W}/ts/{d['id']}.json"
    if not os.path.exists(f): b = get(q['url']); open(f, 'wb').write(b)
    t = json.loads(open(f).read()); L, odd = [], set()
    def walk(x):
        u = (x.get('content') or {}).get('uri') or (x.get('content') or {}).get('url')
        if x.get('children'): [walk(c) for c in x['children']]
        elif u:
            m = re.fullmatch(r'(.*?)(\d+)(\.b3dm|_bldg_Building\.glb)', u); r = x['boundingVolume'].get('region')
            if m and r: L.append((m[1] + '|' + m[3], int(m[2]), [math.degrees(v) for v in r[:4]]))
            else: odd.add(u[-24:])
    walk(t['root']); return d['id'], lod, q['url'].rsplit('/', 1)[0], L, odd
out = []; n = 0; bad = []
with cf.ThreadPoolExecutor(8) as ex:
    for d, r in zip(D, ex.map(lambda d: (lambda: one(d))() if True else None, D)):
        if not r or not r[3]: bad.append((d['id'], r and list(r[4])[:2])); continue
        i, lod, base, L, odd = r; pre = sorted({p for p, _, _ in L})
        if odd: bad.append((i, list(odd)[:2]))
        b = [min(l[2][0] for l in L), min(l[2][1] for l in L), max(l[2][2] for l in L), max(l[2][3] for l in L)]; q = lambda v, a, c: max(0, min(65535, round((v - a) / (c - a) * 65535)))
        open(f'public/plateau/{len(out)}.bin', 'wb').write(b''.join(struct.pack('<4HHHI', q(r[0], b[0], b[2]), q(r[1], b[1], b[3]), q(r[2], b[0], b[2]), q(r[3], b[1], b[3]), pre.index(p) if len(pre) < 4000 else 0, 0, k) for p, k, r in L)); n += len(L)
        out.append([lod, base.replace('https://assets.cms.plateau.reearth.io/assets/', ''), pre, [round(v, 5) for v in b]])
json.dump({'by': 'Project PLATEAU, MLIT Japan', 'lic': 'CC BY 4.0', 'A': out}, open('src/data/local/plateau.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('most folders', max(len(a[2]) for a in out)); print(len(out), 'areas', n, 'blocks', 'odd:', bad[:12], len(bad))
