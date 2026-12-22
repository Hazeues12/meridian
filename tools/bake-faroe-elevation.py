"""Build the local harbor elevation grid from public Copernicus GLO-30 COGs.
Data: https://registry.opendata.aws/copernicus-dem
See docs/geography-qa.md for notice and source limitations.
Arguments: a folder containing 61.tif and 62.tif, then output JSON.
"""
from pathlib import Path
import base64,json,math,sys
from PIL import Image
folder=Path(sys.argv[1]);out=Path(sys.argv[2])
imgs={n:Image.open(folder/f"{n}.tif") for n in (61,62)}
# The 60-70° latitude GLO-30 COGs are pixel-is-point 1800x3600.
for n,a in imgs.items():
 assert a.size==(1800,3600) and a.tag_v2[33922][3:5]==(-7.0,float(n+1))
dx=1/1800;dy=1/3600
x0=math.floor((-6.84+7)/dx);x1=math.ceil((-6.72+7)/dx)
top=math.ceil(62.05/dy);bottom=math.floor(61.965/dy)
w=x1-x0+1;h=top-bottom+1
values=[]
for j in range(h):
 lat=(top-j)*dy;n=62 if lat>62 else 61
 y=round((n+1-lat)/dy)
 if y>=3600:n-=1;y=0
 for i in range(w):
  z=imgs[n].getpixel((x0+i,y))
  if not math.isfinite(z) or z< -100 or z>1000:raise ValueError((i,j,z))
  values.append(round(z*10))
# Signed delta varints, with runs of equal elevations. Preserve every native
# sample to the stated decimetre precision; no geometric flattening.
def put(x,b):
 while x>=128:b.append((x&127)|128);x>>=7
 b.append(x)
encoded=bytearray();prev=0;i=0
while i<len(values):
 if values[i]==prev:
  end=i+1
  while end<len(values) and values[end]==prev:end+=1
  put(0,encoded);put(end-i,encoded);i=end;continue
 diff=values[i]-prev;put(1+(2*diff if diff>=0 else -2*diff-1),encoded)
 prev=values[i];i+=1
doc={'west':-7+x0*dx,'north':top*dy,'dx':dx,'dy':dy,'w':w,'h':h,'scale':.1,
 'data':base64.b64encode(encoded).decode(),'source':'Copernicus GLO-30 Public 2021, N61/W007 and N62/W007, retrieved 2026-12-22'}
out.write_text(json.dumps(doc,separators=(',',':'))+'\n');print(w,h,len(encoded),out.stat().st_size,min(values)/10,max(values)/10)
