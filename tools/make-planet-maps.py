# Build-time: turn the downloaded planet and moon maps into game textures (2048x1024 and 512x256 JPEG, longitude -180..180 east, 0 in the middle).
# Sources (see CREDITS in the game): Solar System Scope (CC BY 4.0) for planets/Moon/rings; USGS Astrogeology mosaics (public domain) for moons, Pluto, Charon.
# Usage: python3 tools/make-planet-maps.py <download dir> <out dir>
import sys, glob, os, numpy as np, cv2, tifffile
src, out = sys.argv[1], sys.argv[2]
USGS = {  # id: (file prefix, tint for single-band mosaics, roughly the real colour)
 'io': ('Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge', None), 'europa': ('Europa_Voyager_GalileoSSI', (0.97, 0.92, 0.84)),
 'ganymede': ('Ganymede_Voyager_GalileoSSI_Global_ClrMosaic', None), 'callisto': ('Callisto_Voyager', (0.80, 0.74, 0.66)),
 'enceladus': ('Enceladus_Cassini', (0.98, 0.99, 1.0)), 'tethys': ('Tethys_Cassini', (0.97, 0.97, 0.98)), 'dione': ('Dione_Cassini', (0.96, 0.95, 0.94)),
 'rhea': ('Rhea_Cassini', (0.95, 0.94, 0.92)), 'iapetus': ('Iapetus_Cassini', (0.92, 0.86, 0.78)), 'titan': ('Titan_ISS', (0.95, 0.74, 0.45)),
 'triton': ('Triton_Voyager2', (0.96, 0.89, 0.86)), 'pluto': ('Pluto_NewHorizons', (0.96, 0.84, 0.70)), 'charon': ('Charon_NewHorizons', (0.88, 0.86, 0.84)),
 'phobos': ('Phobos_ME_SRC', (0.80, 0.74, 0.68)),
 # JPL/USGS Voyager and Viking maps (space.jpl.nasa.gov/tmaps, credit Caltech/JPL/USGS); Uranian moons were only photographed in the south
 'ariel': ('ura1vuu2', (0.93, 0.92, 0.9)), 'umbriel': ('ura2vuu2', (0.78, 0.77, 0.76)), 'titania': ('ura3vuu2', (0.9, 0.87, 0.84)),
 'oberon': ('ura4vuu2', (0.88, 0.82, 0.78)), 'miranda': ('ura5vuu2', (0.9, 0.89, 0.88)), 'deimos': ('mar2kuu2', (0.82, 0.76, 0.7)),
 # Cassini global map of Mimas, PIA17214 (credit NASA/JPL-Caltech/Space Science Institute)
 'mimas': ('mimas.png', (0.95, 0.95, 0.95)),
}
SSS = {'mercury': '2k_mercury.jpg', 'venus': '2k_venus_atmosphere.jpg', 'venus-surface': '2k_venus_surface.jpg', 'moon': '2k_moon.jpg', 'mars': '2k_mars.jpg',
       'jupiter': '2k_jupiter.jpg', 'saturn': '2k_saturn.jpg', 'uranus': '2k_uranus.jpg', 'neptune': '2k_neptune.jpg'}
def fill_unimaged(img, id):
    # Parts never photographed (Pluto's and Charon's far south, Triton's north) come as flat grey. Replace them with soft
    # made-up terrain in the photographed side's colours, blended over a few degrees. The game's credits say these parts are artist fill.
    f = img.astype(np.float32); g = f.mean(-1)
    sd = np.sqrt(np.maximum(cv2.blur(g * g, (15, 15)) - cv2.blur(g, (15, 15)) ** 2, 0))
    flat = (sd < (3.0 if id == 'triton' else 0.8)).astype(np.uint8) # Triton's own filler is a smooth dark dome, not quite flat
    flat = cv2.morphologyEx(flat, cv2.MORPH_OPEN, np.ones((25, 25), np.uint8))
    if flat.mean() < 0.02: return img
    k = max(3, W // 90) if (W := g.shape[1]) else 3; flat = cv2.dilate(flat, np.ones((k, k), np.uint8)) # swallow the dark rim the mosaics have where the photos stop
    H, W = g.shape; rng = np.random.default_rng(7); n = np.zeros((H, W), np.float32)
    for k, amp in ((16, 0.3), (64, 0.3), (256, 0.25), (1024, 0.15)):
        r = rng.random((max(2, k // 2), k)).astype(np.float32); n += amp * cv2.resize(r, (W, H), interpolation=cv2.INTER_CUBIC)
    n = (n - n.mean()) / (n.std() + 1e-6)
    seen = flat == 0; mean = f[seen].mean(0); spread = g[seen].std() * 0.25
    fake = mean[None, None, :] * (1 + (n * spread / max(1, mean.mean()))[..., None])
    a = cv2.GaussianBlur(flat.astype(np.float32), (0, 0), W / 360 * 3)[..., None]  # ~3° feather
    print('  filled', round(flat.mean() * 100), '% of', id, 'as artist fill')
    return (f * (1 - a) + fake * a).clip(0, 255).astype(np.uint8)
def save(id, img):
    for W, suf, q in ((2048, '', 86), (512, '-s', 82)):
        r = cv2.resize(img, (W, W // 2), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(out, id + suf + '.jpg'), r, [cv2.IMWRITE_JPEG_QUALITY, q])
    print(id, img.shape)
for id, (pre, tint) in USGS.items():
    if pre.endswith('.png'): a = cv2.imread(os.path.join(src, pre))[..., ::-1].copy(); tie = -180 # already -180..180, longitude 0 in the middle
    else:
        f = glob.glob(os.path.join(src, pre + '*.tif'))[0]
        with tifffile.TiffFile(f) as t:
            a = t.asarray(); tp = t.pages[0].tags.get('ModelTiepointTag'); tie = tp.value[3] if tp else -180
    if a.ndim == 3 and a.shape[0] == 3: a = np.moveaxis(a, 0, -1)
    if a.ndim == 3 and tint: a = a[..., :3].mean(-1).astype(np.uint8)  # colour mosaics with odd colour (Triton): grey, then tint
    if a.ndim == 3: a = a[..., :3][..., ::-1].copy()  # RGB → BGR for OpenCV
    small = cv2.resize(a, (4096, 2048), interpolation=cv2.INTER_AREA) if a.shape[1] > 4096 else a
    if abs(tie) < 1: small = np.roll(small, small.shape[1] // 2, axis=1)  # map runs 0..360: put longitude 0 in the middle
    gray = small if small.ndim == 2 else small.mean(-1)
    hole = (gray < 3).astype(np.uint8)  # no-data: fill from the surroundings so there are no black gaps
    if hole.any(): small = cv2.inpaint(small, hole, 9, cv2.INPAINT_TELEA) if hole.mean() < 0.3 else np.where(hole[..., None] if small.ndim == 3 else hole, int(np.median(gray[gray >= 3])), small).astype(np.uint8)
    if small.ndim == 2:  # stretch the levels so dark, low-contrast mosaics (Callisto) read as surfaces, not murk
        v = small[small >= 3]; lo, hi = np.percentile(v, 1), np.percentile(v, 99.5)
        small = ((small.astype(float) - lo) / max(1, hi - lo) * 200 + 35).clip(0, 255).astype(np.uint8)
        small = np.stack([small * tint[2], small * tint[1], small * tint[0]], -1).clip(0, 255).astype(np.uint8)
    small = fill_unimaged(small, id)
    save(id, small)
for id, f in SSS.items():
    save(id, cv2.imread(os.path.join(src, f)))
ring = cv2.imread(os.path.join(src, '2k_saturn_ring_alpha.png'), cv2.IMREAD_UNCHANGED)
cv2.imwrite(os.path.join(out, 'saturn-ring.png'), cv2.resize(ring, (1024, 8), interpolation=cv2.INTER_AREA)); print('ring', ring.shape)
