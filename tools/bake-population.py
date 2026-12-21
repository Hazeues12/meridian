#!/usr/bin/env python3
"""Aggregate the EU JRC GHS-POP 2020 1 km Mollweide raster for Meridian.
Requires NumPy and Rasterio. Usage: python tools/bake-population.py downloaded.zip
Input: https://human-settlement.emergency.copernicus.eu/ghs_pop2023.php
No geocoding API, personal data, or generated population values.
"""
import argparse
import base64
import json
from pathlib import Path
import zipfile
import zlib

import numpy as np
import rasterio
from rasterio.windows import Window

PRODUCT = 'GHS_POP_E2020_GLOBE_R2023A_54009_1000_V1_0'
SOURCE = (f'https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/'
          f'{PRODUCT.removesuffix("_V1_0")}/V1-0/{PRODUCT}.zip')
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('archive', type=Path)
parser.add_argument('--out', type=Path, default=Path('data/crowd-population.json'))
args = parser.parse_args()
with zipfile.ZipFile(args.archive) as archive:
    files = [name for name in archive.namelist() if name.endswith(('.tif', '.tiff'))]
    if len(files) != 1 or PRODUCT not in files[0]:
        raise ValueError('Expected the official 2020 GHS-POP 1 km Mollweide GeoTIFF')
    name = files[0]

size = 16
with rasterio.open(f'zip://{args.archive.resolve()}!{name}') as src:
    assert src.crs.to_proj4().find('+proj=moll') >= 0 and src.res == (1000., 1000.), src.crs
    height, width = (src.height + size - 1) // size, (src.width + size - 1) // size
    quantized = np.zeros((height, width), dtype=np.uint8)
    total = 0.0
    for r in range(0, src.height, size * 16):
        rows = min(size * 16, src.height - r)
        a = src.read(1, window=Window(0, r, src.width, rows))
        a[~np.isfinite(a) | (a < 0)] = 0
        pad = np.pad(a, ((0, (-rows) % size), (0, (-src.width) % size)))
        sums = pad.reshape(-1, size, width, size).sum(axis=(1, 3), dtype=np.float64)
        total += float(sums.sum())
        # Logarithmic density bins. A value of zero means fewer than about eight estimated residents per cell.
        codes = np.rint(np.log2(1 + sums / (size * size)) * 12).clip(0, 255).astype(np.uint8)
        quantized[r // size:r // size + len(codes)] = codes
    doc = dict(product=PRODUCT, source=SOURCE, license='CC BY 4.0', width=width, height=height,
               west=src.transform.c, north=src.transform.f, cellMetres=size * 1000,
               encoding='deflate-base64 uint8, density = 2^(value/12)-1', data=base64.b64encode(
                   zlib.compress(quantized.tobytes(), 9)).decode('ascii'))
    assert 7.5e9 < total < 8.2e9, total
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(doc, separators=(',', ':')) + '\n')
    print(f'{doc["width"]} × {doc["height"]}; {total:,.0f} estimated residents; {args.out.stat().st_size:,} bytes')
