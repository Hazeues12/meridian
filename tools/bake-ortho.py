#!/usr/bin/env python3
"""Coverage outlines for src/data/ortho-sources.js, from the OSM Editor Layer Index (CC0): python3 tools/bake-ortho.py eli.geojson ne_10m_admin_1_states_provinces.geojson
Each source keeps the outline its publisher's layer has there, simplified to about a kilometre."""
import json, sys
from shapely.geometry import shape, box
from shapely.ops import unary_union
F = json.load(open(sys.argv[1]))['features']
PICK = {'fr': 'data.geopf.fr/tms', 'nl': 'pdok.nl/hwh', 'ch': 'ch.swisstopo.swissimage', 'at': 'bmaporthofoto', 'es': 'tms-pnoa-ma', 'be-vl': 'OMWRGBMRVL', 'be-wa': 'ORTHO_LAST', 'be-br': 'urbisgrid/ows?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&FORMAT=image/png&TRANSPARENT=true&LAYERS=Ortho&', 'lu': 'opendata/wmts/ortho_latest', 'cz': 'ORTOFOTO', 'ee': 'tms/1.0.0/foto', 'fi': 'kapsi.fi/ortokuva', 'se-got': 'goteborg.se/services/ortofoto', 'pt': 'wms/ortos2018', 'it-bo': 'Ortofoto2026', 'it-st': 'Aerial-2023-RGB', 'jp': 'xyz/seamlessphoto', 'au-nsw': 'NSW_Imagery/', 'uy': 'ide.uy', 'br-rio': 'Mosaico_2024', 'pl': 'ORTO/WMTS/StandardResolution',
        'de-nw': 'wms_nw_dop', 'de-bw': 'WMS_LGL-BW_ATKIS_DOP_20_C', 'de-be': '2026-dop20rgb', 'de-bb': 'bebb_dop20c', 'de-he': 'he_dop20_rgb', 'de-hh': 'wms_dop_zeitreihe_unbelaubt', 'de-mv': 'adv_dop', 'de-ni': 'ni_dop20', 'de-rp': 'rp_dop20.fcgi', 'de-sl': 'sl_dop20_rgb', 'de-sn': 'wms_geosn_dop-rgb', 'de-th': 'services/DOP?LAYERS=th_dop', 'svalbard': 'NP_Ortofoto_Svalbard'}
STATES = {'de-by': ['Bayern'], 'it-to': 'Toscana'}  # no outline there: Natural Earth 1:10m states (public domain), second argument
out = {}
for k, m in PICK.items():
    g = [shape(f['geometry']) for f in F if m in f['properties']['url'] and f['properties'].get('category') == 'photo' and f['geometry']]
    if not g: print('NONE', k, file=sys.stderr); continue
    u = unary_union([x.buffer(0) for x in g[:1]]).simplify(0.012)
    P = [p for p in (u.geoms if u.geom_type == 'MultiPolygon' else [u]) if p.area > 2e-4]
    out[k] = [[[round(x, 3), round(y, 3)] for x, y in p.exterior.coords[:-1]] for p in P]
A = json.load(open(sys.argv[2]))['features']
for k, name in STATES.items():
    u = unary_union([shape(f['geometry']) for f in A if (f['properties']['name'] in name if isinstance(name, list) else f['properties'].get('region') == name)]).simplify(0.012)
    out[k] = [[[round(x, 3), round(y, 3)] for x, y in p.exterior.coords[:-1]] for p in (u.geoms if u.geom_type == 'MultiPolygon' else [u]) if p.area > 2e-4]
js = '// Where each open aerial photo service has pictures: outlines as flat lon, lat lists. Made by tools/bake-ortho.py from the OSM Editor Layer Index (CC0) and Natural Earth.\nexport const ORTHO_COVER = {\n' + ''.join(f"  '{k}': {json.dumps([[c for q in r for c in q] for r in v], separators=(',', ':'))},\n" for k, v in out.items()) + '};\n'
open('src/data/ortho-cover.js', 'w').write(js)
for k, v in out.items():
    xs = [q[0] for r in v for q in r]; ys = [q[1] for r in v for q in r]; print(k, len(v), 'rings', sum(map(len, v)), 'pts', min(xs), min(ys), max(xs), max(ys))
print(len(js), 'bytes')
