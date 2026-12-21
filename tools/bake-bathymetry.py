#!/usr/bin/env python3
"""Build compact depth packs from NOAA/UK/USGS survey-derived rasters.
Requires python3-gdal and python3-numpy; run tools/bake-bathymetry.py INPUT_DIR.
The recipe uses positive underwater magnitudes; land and NoData are never filled.
"""
from pathlib import Path
from osgeo import gdal,osr,ogr
import sys, json, zlib, base64, hashlib
import numpy as np

gdal.UseExceptions()
root=Path(sys.argv[1])
out=Path('data/bathymetry')
out.mkdir(parents=True,exist_ok=True)
records=[]
for stale in out.glob('*.b64'): stale.unlink()
LAKES='https://www.ncei.noaa.gov/products/great-lakes-bathymetry'
ETOPO='https://www.ncei.noaa.gov/products/etopo-global-relief-model'
CUDEM='https://www.ncei.noaa.gov/products/coastal-elevation-models'

def add(key,kind,source,label,file,box,res,minimum=.22,scale=.25,method='bilinear',level=0,mask=None):
    if not file.exists():
        return False
    raster=gdal.Open(str(file))
    if not raster or raster.RasterCount!=1:
        raise ValueError(f'Expected a single depth raster in {file}')
    # Always transform horizontal coordinates only. Keep the source vertical datum.
    horizontal=raster.GetSpatialRef()
    if horizontal and horizontal.IsCompound():
        horizontal=horizontal.Clone();horizontal.StripVertical()
    kw={'srcSRS':horizontal.ExportToWkt()} if horizontal else {'srcSRS':'EPSG:4326'}
    sample=gdal.Warp('',raster,format='MEM',dstSRS='EPSG:4326',
                     outputBounds=box,xRes=res,yRes=res,
                     resampleAlg=method,dstNodata=-99999,warpOptions=['ERROR_OUT_IF_EMPTY_SOURCE_WINDOW=FALSE'],**kw)
    band=sample.GetRasterBand(1);values=band.ReadAsArray().astype(np.float32)
    nodata=values==-99999
    values=values-level
    if mask:
        shapes=ogr.Open(str(root/'lakes.geojson'))
        layer=shapes.GetLayer(0);layer.SetAttributeFilter("name = '"+mask+"'")
        if layer.GetFeatureCount()!=1: raise ValueError('Missing named Natural Earth boundary '+mask)
        model=gdal.GetDriverByName('MEM').Create('',sample.RasterXSize,sample.RasterYSize,1,gdal.GDT_Byte)
        model.SetGeoTransform(sample.GetGeoTransform());model.SetProjection(sample.GetProjection())
        gdal.RasterizeLayer(model,[1],layer,burn_values=[1])
        nodata|=model.ReadAsArray()==0
    values[nodata]=-99999
    ok=np.isfinite(values)&(values<=-minimum)&(values>-12000)
    codes=np.zeros(values.shape,dtype=np.int32)
    codes[ok]=np.maximum(1,np.rint(-values[ok]/scale)).astype(np.int32)
    delta=np.diff(codes,axis=1,prepend=np.zeros((codes.shape[0],1),dtype=np.int32))
    if not ok.any() or np.abs(delta).max()>32767:
        raise ValueError(f'Invalid depth range in {key}')
    raw=delta.astype('<i2').tobytes()
    payload=base64.b64encode(zlib.compress(raw,9)).decode('ascii')
    shards=[]
    for i in range(0,len(payload),120000):
        name=f'{key}-{i//120000:02}.b64'; (out/name).write_text(payload[i:i+120000]+'\n');shards.append(name)
    west,dx,_,north,_,dy=sample.GetGeoTransform()
    records.append(dict(id=key,type=kind,source=source,label=label,west=west,north=north,dx=dx,dy=-dy,
           w=sample.RasterXSize,h=sample.RasterYSize,scale=scale,wrap=key=='world-ocean',files=shards,
           sha256=hashlib.file_digest(file.open('rb'),'sha256').hexdigest()))
    print(key, 'valid',int(ok.sum()),'max m',float(-values[ok].min()),'encoded',len(payload),flush=True)
    return True

for key,box in {
    'ny-shelf':(-75,39.4,-72.5,41), 'pacific':(-122,33,-119,35.3),
    'reef':(145.2,-17.7,147.5,-16.0),'mariana':(141,10,145,13)
}.items():
    add(key,'sea',ETOPO,'NOAA ETOPO 2022 regional grid',root/'ocean.tif',box,1/60,minimum=1,scale=1,method='near')
add('world-ocean','sea',ETOPO,'NOAA ETOPO 2022 global grid',root/'ocean.tif',(-180,-90,180,90),1/5,minimum=85,scale=8,method='bilinear')

for key,name,box in [
 ('michigan','Michigan',(-88.01,41.61,-84.49,46.10)),('huron','Huron',(-84.51,42.99,-79.67,46.51)),
 ('erie','Erie and Lake St. Clair',(-84.01,40.99,-77.99,43.01)),('ontario','Ontario',(-79.91,43.14,-76.04,44.26)),
 ('superior','Superior',(-92.21,45.99,-83.99,49.51)),
]:
    candidates=[root/f'{key}.grd',root/f'{key}_lld.grd',root/f'{key}_lld/{key}_lld.tif']
    for f in candidates:
        try:
            if key=='michigan':
                add('chicago','lake',LAKES,'NOAA Lake Michigan · low-water datum',f,(-87.71,41.74,-87.46,42.09),1/120,.20,.10)
            if add(key,'lake',LAKES,'NOAA Lake '+name+' · low-water datum',f,box,1/90,.20,.25):
                break
        except RuntimeError as e:
            print('Source unavailable or incomplete:',str(f),str(e)[:110],file=sys.stderr)
add('baikal','lake',ETOPO,'NOAA ETOPO · Baikal (456 m reference)',root/'ocean.tif',(103.5,51.28,110.1,56.0),1/60,.6,1,level=456,mask='Lake Baikal')
add('hudson-lower','river',CUDEM,'NOAA CUDEM · Hudson (NAVD88)',root/'ny1.tif',(-74.065,40.711,-74.0003,40.750),1/2400,.30,.10)
add('hudson-upper','river',CUDEM,'NOAA CUDEM · Hudson (NAVD88)',root/'ny2.tif',(-74.000,40.86,-73.84,41.00),1/2400,.30,.10)
add('columbia-lower','river',CUDEM,'NOAA CUDEM · Columbia (NAVD88)',root/'columbia.tif',(-123.2495,46.03,-123.00,46.248),1/2400,.30,.10)
(out/'manifest.json').write_text(json.dumps(records,indent=2)+'\n')
