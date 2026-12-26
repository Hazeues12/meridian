#!/usr/bin/env python3
"""Photo-scanned surfaces from Poly Haven (CC0) -> public/scan/{512,1024}/{layer}{a,n}.webp + src/data/scan-list.js
a: colour with its slow stains evened out (so repeats do not show) and its own cavity shade in; n: surface slope x, y and height.
Usage: python3 tools/bake-scans.py /tmp/scan-src"""
import sys, os, json, subprocess, numpy as np, cv2
SRC = sys.argv[1]; os.makedirs(SRC, exist_ok=True)
L = [('brickRed', 'red_brick'), ('brickDark', 'brick_wall_10'), ('brickTan', 'brick_wall_11'), ('brickOld', 'brick_wall_006'), ('ashlar', 'sandstone_blocks_08'), ('blocks', 'white_sandstone_bricks_03'), ('rubble', 'castle_wall_slates'),
     ('plaster', 'white_plaster_02'), ('concrete', 'concrete_wall_008'), ('boards', 'white_planks_clean'), ('metal', 'corrugated_iron_02'), ('asphalt', 'asphalt_04'), ('slab', 'concrete_floor_02'), ('clayTile', 'clay_roof_tiles_02'), ('slate', 'roof_slates_02'),
     ('gravel', 'gravel_floor'), ('grass', 'leafy_grass'), ('soil', 'brown_mud_leaves_01'), ('rock', 'rock_face_03'), ('sand', 'coast_sand_03'), ('cobble', 'cobblestone_floor_04')]
FLAT = {'asphalt': .9, 'slab': .75, 'plaster': .8, 'concrete': .6, 'grass': .85, 'soil': .5, 'rock': .5, 'sand': .8, 'gravel': .9}
meta = json.load(open('/tmp/ph.json')); out = []
def get(n, kind):
    p = f'{SRC}/{n}_{kind}.jpg'
    if not os.path.exists(p) or os.path.getsize(p) < 9000: subprocess.run(['curl', '-sfL', '-m', '90', '-o', p, f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{n}/{n}_{kind}_1k.jpg'])
    return cv2.imread(p, cv2.IMREAD_COLOR) if os.path.exists(p) else None
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
def blur(a, s): # wraps round, so the tile still joins
    p = a.shape[0] // 2; w = cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_WRAP); w = cv2.GaussianBlur(w, (0, 0), s); return w[p:-p, p:-p]
for i, (name, n) in enumerate(L):
    d, nm, ao, hh = get(n, 'diff'), get(n, 'nor_gl'), get(n, 'ao'), get(n, 'disp'); assert d is not None and nm is not None, n
    a = lin(d.astype(np.float32) / 255); m = a.mean((0, 1)); k = FLAT.get(name, .45); low = blur(a, a.shape[0] / 9); a = a * (1 - k + k * m / np.maximum(low, .004))
    if ao is not None: a *= (ao.astype(np.float32) / 255) ** .6
    hgt = (hh if hh is not None else np.full_like(d, 128))[..., 0]; N = np.dstack([hgt, nm[..., 1], nm[..., 2]]) # stored BGR: height, slope up, slope along
    if name == 'boards': # laid upright in the scan; house siding runs level
        a = np.rot90(a).copy(); r = np.rot90(N).copy(); N = np.dstack([r[..., 0], r[..., 2], 255 - r[..., 1]])
    m = a.mean((0, 1)); size = meta[n]['dimensions'][0] / 1000
    for px, qa, qn in ((1024, 80, 84), (512, 78, 84)):
        o = f'public/scan/{px}'; os.makedirs(o, exist_ok=True); A = cv2.resize(a.astype(np.float32), (px, px), interpolation=cv2.INTER_AREA); B = cv2.resize(N, (px, px), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'{o}/{i}a.webp', np.clip(srgb(A) * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, qa]); cv2.imwrite(f'{o}/{i}n.webp', B, [cv2.IMWRITE_WEBP_QUALITY, qn])
    out.append([name, n, round(size, 3), [round(float(v), 4) for v in m[::-1]]]); print(i, out[-1])
open('src/data/scan-list.js', 'w').write('// Made by tools/bake-scans.py. Photo scans by Poly Haven (polyhaven.com), CC0: [name, scan, metres across, mean colour].\nexport const SCANS = ' + json.dumps(out) + ';\n')
