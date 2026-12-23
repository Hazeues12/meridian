# picks what fits: out/ -> lite/ (hard links; pictures re-encoded smaller)
import numpy as np,os,cv2,shutil,sys
from concurrent.futures import ThreadPoolExecutor
P=np.load('pop12.npy');pyr={12:P};Q=P
for z in range(11,5,-1): Q=Q.reshape(2**z,2,2**z,2).sum((1,3));pyr[z]=Q
def ty(lat,z):return int((1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)/2*2**z)
def tx(lon,z):return int((lon+180)/360*2**z)
def us(x,y,z): return tx(-125,z)<=x<=tx(-66.8,z) and ty(49.5,z)<=y<=ty(24.4,z)
def ny(x,y,z): return tx(-75.3,z)<=x<=tx(-72.4,z) and ty(41.5,z)<=y<=ty(39.5,z)
TH={('sat',8):(0,5e5),('sat',9):(8e3,2.6e6),('sat',10):(1e12,1e12),('sat',11):(8e4,2e6),('sat',12):(1.3e5,9e5),('vector',9):(1.2e4,3.2e6),('vector',11):(2e5,3e6),('night',8):(2e3,1.2e5)}
Qy={7:34,8:32,9:30,11:36,12:38}
shutil.rmtree('lite',ignore_errors=True);tot={};jobs=[]
for kind in ['sat','night','ter','vector']:
    for z in sorted(map(int,os.listdir(f'out/{kind}'))):
        for x in os.listdir(f'out/{kind}/{z}'):
            for y in os.listdir(f'out/{kind}/{z}/{x}'):
                X,Y=int(x),int(y);t=TH.get((kind,z))
                if t and z in pyr and not ny(X,Y,z) and pyr[z][Y,X]<=(t[0] if us(X,Y,z) else t[1]): continue
                jobs.append((kind,z,X,Y))
def one(j):
    k,z,x,y=j;s=f'out/{k}/{z}/{x}/{y}';d=f'lite/out/{k}/{z}/{x}/{y}';os.makedirs(os.path.dirname(d),exist_ok=True)
    if k=='sat' and z in Qy:
        a=cv2.imdecode(np.fromfile(s,'uint8'),1);b=cv2.imencode('.webp',a,[cv2.IMWRITE_WEBP_QUALITY,Qy[z]])[1].tobytes();open(d,'wb').write(b);n=len(b)
    else: os.link(s,d);n=os.path.getsize(s)
    return k,z,n
with ThreadPoolExecutor(4) as ex:
    for k,z,n in ex.map(one,jobs): t=tot.setdefault(f'{k}/{z}',[0,0]);t[0]+=1;t[1]+=n
for f in ['dens.npy','hubs.json']: os.link(f,'lite/'+f)
print({k:(a,round(b/1e6,1)) for k,(a,b) in tot.items()},round(sum(b for a,b in tot.values())/1e6))
