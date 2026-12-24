#!/usr/bin/env python3
"""Leaf cluster sheet for the game's trees, made from EZ-Tree's leaf sprays (MIT, Daniel Greenheck): python3 tools/bake-leaves.py <ez-tree>/src/lib/assets/leaves
Five cells, brightness only so a tree's own colour can tint them: oak clump, ash clump, pine bough, bare twigs."""
import sys, math, random, io, base64
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
D = sys.argv[1]; C = 256; S = 2; R = random.Random(11)
def spray(n):
    a = Image.open(f'{D}/{n}_color.png').convert('RGBA'); return a.crop(a.getbbox())
def grey(im, mean=.74):
    a = np.asarray(im).astype(float); l = a[..., :3] @ [.3, .59, .11]; m = a[..., 3] > 128; k = l / max(1, l[m].mean()) * mean * 255; k = np.clip(k, 40, 255); o = np.zeros(a.shape[:2] + (4,), 'uint8'); o[..., :3] = k[..., None]; o[..., 3] = a[..., 3]; return Image.fromarray(o)
def clump(names, n, size):
    N = C * S; out = Image.new('RGBA', (N, N)); P = [grey(spray(x)) for x in names]
    for i in range(n):
        s = P[i % len(P)]; k = N * size * R.uniform(.8, 1.1) / s.height; q = s.resize((max(1, int(s.width * k)), max(1, int(s.height * k))), Image.LANCZOS); a = i * 137.5 + R.uniform(-20, 20); pad = Image.new('RGBA', (q.height * 2, q.height * 2)); pad.paste(q, (q.height - q.width // 2, 0)); pad = pad.rotate(a, Image.BICUBIC); d = 1 - i / n
        shade = .62 + .5 * i / n; b = np.asarray(pad).astype(float).copy(); b[..., :3] = np.clip(b[..., :3] * shade, 0, 255); pad = Image.fromarray(b.astype('uint8')); r = N * .13 * d; x = int(N / 2 + math.cos(a) * r - pad.width / 2); y = int(N / 2 + math.sin(a) * r - pad.height / 2); lay = Image.new('RGBA', (N, N)); lay.paste(pad, (x, y)); out = Image.alpha_composite(out, lay)
    return out.resize((C, C), Image.LANCZOS)
def bough():
    s = grey(spray('pine'), .7); N = C * S; out = Image.new('RGBA', (N, N))
    for a, k, x in [(38, .72, .5), (-38, .72, .5), (0, .98, .5)]:
        q = s.resize((int(s.width * N * k / s.height), int(N * k)), Image.LANCZOS); pad = Image.new('RGBA', (q.height * 2, q.height * 2)); pad.paste(q, (q.height - q.width // 2, 0)); pad = pad.rotate(a, Image.BICUBIC); lay = Image.new('RGBA', (N, N)); lay.paste(pad, (int(N * x - pad.width / 2), int(N - pad.height / 2))); out = Image.alpha_composite(out, lay)
    return out.resize((C, C), Image.LANCZOS)
def twigs():
    N = C * S * 2; im = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(im)
    def grow(x, y, a, l, w, k):
        if k == 0 or l < 6: return
        for _ in range(5): nx, ny = x + math.cos(a) * l / 5, y - math.sin(a) * l / 5; d.line((x, y, nx, ny), fill=(int(120 + 60 * R.random()),) * 3 + (255,), width=max(3, int(w))); x, y = nx, ny; a += R.uniform(-.16, .16)
        for t in range(R.choice([2, 3])): grow(x, y, a + R.uniform(-.8, .8), l * R.uniform(.55, .85), w * .68, k - 1)
    for i in range(4): grow(N / 2, N / 2, i * 1.57 + R.uniform(-.4, .4), N * .19, 8, 4)
    return im.resize((C, C), Image.LANCZOS)
def frond():
    N = C * S * 2; im = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(im); cx = N / 2
    for i in range(46):
        t = i / 45; y = N * (.93 - .86 * t); L = N * (.44 * math.sin(math.pi * (.16 + .8 * t)) ** .7)
        for sd in (-1, 1):
            a = math.radians(28 + 34 * t + R.uniform(-4, 4)); ex, ey = cx + sd * L * math.cos(a), y - L * math.sin(a) * .8; k = R.uniform(120, 215); w = N * .0085; d.polygon([(cx, y - w), (cx, y + w), ((cx + ex) / 2, (y + ey) / 2 + w * 1.1), (ex, ey), ((cx + ex) / 2, (y + ey) / 2 - w * 1.1)], fill=(int(k),) * 3 + (255,))
    d.line((cx, N, cx, N * .06), fill=(205, 205, 205, 255), width=int(N * .013)); return im.resize((C, C), Image.LANCZOS)
sheet = Image.new('RGBA', (C * 3, C * 2))
for i, t in enumerate([clump(['oak'], 15, .45), clump(['ash', 'oak', 'ash'], 19, .46), bough(), twigs(), frond()]): sheet.paste(t, (i % 3 * C, i // 3 * C))
# colour bled under the transparent edge, so smaller mipmaps do not turn dark
a = np.asarray(sheet).astype(float); rgb, al = a[..., :3], a[..., 3:] / 255; blur = np.asarray(Image.fromarray((rgb * al).clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(9))).astype(float); wt = np.asarray(Image.fromarray((al[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(9))).astype(float)[..., None] / 255; fill = np.where(wt > .02, blur / np.maximum(wt, .02), 170); out = np.concatenate([np.clip(np.where(al > .02, rgb, fill), 0, 255), al * 255], 2).astype('uint8')
im = Image.fromarray(out); im.save('/tmp/leaves.png'); b = io.BytesIO(); im.save(b, 'WEBP', quality=62, alpha_quality=70, method=6, exact=True)
open('src/data/leaf-sheet.js', 'w').write("// Leaf clumps for trees: oak, ash, pine bough, bare twigs, palm frond. Made by tools/bake-leaves.py from EZ-Tree's leaf sprays (MIT, Daniel Greenheck).\nexport const LEAF_SHEET = 'data:image/webp;base64," + base64.b64encode(b.getvalue()).decode() + "';\n"); print(len(b.getvalue()), 'bytes')
