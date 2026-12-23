# WorldPop 2020 1 km (CC BY 4.0, https://data.worldpop.org .../ppp_2020_1km_Aggregated.tif saved as pop1km.tif) -> dens.npy: 12*log2(people per km2 + 1) in a byte
import tifffile,numpy as np
t=tifffile.TiffFile('pop1km.tif');p=t.pages[0]
out=np.lib.format.open_memmap('dens.npy','w+','uint8',(18720,43200));tot=0
fh=t.filehandle;lat0=83.9995832;s=1/120
rps=p.rowsperstrip if not p.is_tiled else None;print('tiled',p.is_tiled,rps,p.predictor)
for seg,idx,shape in p.segments(maxworkers=1):
    if seg is None: continue
    y,x=idx[-3],idx[-2];a=seg.reshape(shape[1],shape[2]);a=np.where(a>0,a,0)[:18720-y,:43200-x];tot+=float(a.sum())
    lat=lat0-(y+np.arange(a.shape[0])+.5)*s;km2=(111.32*s)**2*np.cos(np.radians(lat))
    out[y:y+a.shape[0],x:x+a.shape[1]]=np.round(12*np.log2(a/km2[:,None]+1)).clip(0,255)
print(tot/1e9,out.max())
