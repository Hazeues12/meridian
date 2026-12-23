# satellite + night lights + terrain -> small files under out/<kind>/<z>/<x>/<y>
import numpy as np,os,sys,io,zlib,threading,time,cv2,urllib.request
from concurrent.futures import ThreadPoolExecutor
kind=sys.argv[1]
P=np.load('pop12.npy');pyr={12:P};Q=P
for z in range(11,-1,-1): Q=Q.reshape(2**z,2,2**z,2).sum((1,3));pyr[z]=Q
def ty(lat,z):return int((1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)/2*2**z)
def tx(lon,z):return int((lon+180)/360*2**z)
def grow(m): k=np.ones((3,3),'uint8');return cv2.dilate(m.astype('uint8'),k)>0
def sel(z,us,world,g=False):
    p=pyr[z];m=p>world;b=np.zeros_like(m);b[ty(49.5,z):ty(24.4,z)+1,tx(-125,z):tx(-66.8,z)+1]=1
    m|=b&(p>us)
    if z>=9: # wider belt round New York, where the game starts
        c=np.zeros_like(m);c[ty(41.4,z):ty(40.0,z)+1,tx(-75.2,z):tx(-72.6,z)+1]=1;m|=c&(p>0)
    return grow(m) if g else m
sets={'sat':{0:(-1,-1),1:(-1,-1),2:(-1,-1),3:(-1,-1),4:(-1,-1),5:(0,0,1),6:(0,0,1),7:(0,0,1),8:(0,50e3),9:(500,5e5),10:(5e4,1e6),11:(5e4,1e6),12:(1e5,6e5)},
'night':{3:(-1,-1),4:(-1,-1),5:(0,0),6:(0,0),7:(1e3,1e4),8:(2e3,3e4)},
'ter':{6:(0,0,1),8:(0,1e6),10:(1.5e5,1.5e6)}}[kind]
jobs=[(z,int(x),int(y)) for z,s in sets.items() for y,x in np.argwhere(sel(z,*s))]
print(kind,len(jobs),{z:sum(j[0]==z for j in jobs) for z in sets},flush=True)
if len(sys.argv)>2: sys.exit()
U={'sat':'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg','night':'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png','ter':'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'}[kind]
bad=[];N=[0,0];step={6:12,8:6,10:3}
def one(j):
    z,x,y=j;f=f'out/{kind}/{z}/{x}/{y}'
    if os.path.exists(f):return
    for k in range(5):
        try: b=urllib.request.urlopen(U.format(z=z,x=x,y=y),timeout=30).read();break
        except urllib.error.HTTPError as e:
            if e.code==404: return
            time.sleep(1+k*2)
        except Exception: time.sleep(1+k*2)
    else: bad.append(j);return
    a=cv2.imdecode(np.frombuffer(b,'uint8'),cv2.IMREAD_COLOR)
    if a is None: bad.append(j);return
    if kind=='sat':
        if a.std()<1.2 and z>5: return   # empty sea
        o=cv2.imencode('.webp',a,[cv2.IMWRITE_WEBP_QUALITY,42])[1].tobytes()
    elif kind=='night':
        g=a.max(2)
        if g.max()<40: return
        o=cv2.imencode('.webp',a,[cv2.IMWRITE_WEBP_QUALITY,35])[1].tobytes()
    else:
        a=a.astype('int32');h=(a[...,2]*256+a[...,1]+a[...,0]/256-32768);s=step[z]
        n=np.abs(h);q=(np.sign(h)*np.where(n<24,np.round(n),24+np.round((n-24)/s))).astype('int32');q=np.maximum(q,-24-600//s) # 1 m steps near sea level, s metres above and below
        d=q.copy();d[:,1:]-=q[:,:-1];d[1:,1:]-=d[:-1,1:]*0;d2=d.copy();d2[1:]-=d[:-1];d2=((d2<<1)^(d2>>31)).astype('uint16')
        o=bytes([s])+zlib.compress(d2.astype('<u2').view('uint8').reshape(-1,2).T.tobytes(),9)
    os.makedirs(os.path.dirname(f),exist_ok=True);open(f,'wb').write(o);N[0]+=1;N[1]+=len(o)
t=time.time()
with ThreadPoolExecutor(14) as ex:
    for i,_ in enumerate(ex.map(one,jobs)):
        if i%2000==0: print(i,N,int(time.time()-t),flush=True)
print('done',N,'bad',len(bad),int(time.time()-t))
