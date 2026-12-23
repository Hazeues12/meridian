#!/usr/bin/env python3
"""Packs the baked map tiles into wm/index.bin + wm/<n>.bin beside the Claude copy (read by src/data/localmap.js).
Order of work, in a scratch folder: bake-localmap-pop.py, bake-localmap-images.py sat|night|ter, bake-localmap-vectors.mjs, then this."""
import numpy as np,os,sys,struct,zlib,glob
src,dst=sys.argv[1],sys.argv[2];os.makedirs(dst,exist_ok=True)
for f in glob.glob(dst+'/*.bin'): os.remove(f)
KIND=['sat','night','ter','vector','pop'];LIM=2_000_000
def morton(x,y): return sum(((x>>i&1)<<(2*i))|((y>>i&1)<<(2*i+1)) for i in range(17))
index=b'';sections=0;buf=[];size=0;pack=0;total={}
def flush():
    global buf,size,pack
    if buf: open(f'{dst}/{pack}.bin','wb').write(b'WMAP'+b''.join(buf));pack+=1 # a header of our own, so no host takes a pack for the picture it starts with
    buf=[];size=0
def section(kind,z,items): # items: [(x,y,read())] in order
    global index,sections,size
    rows=[];t=0
    for x,y,rd in items:
        b=rd()
        if size and size+len(b)>LIM: flush()
        buf.append(b);size+=len(b);t+=len(b);rows.append((x,y,pack,len(b)))
    flush() # a pack never mixes zooms: offsets restart with every pack
    index+=struct.pack('<BBI',KIND.index(kind),z,len(rows))+b''.join(struct.pack('<HHHI',*r) for r in rows);sections+=1;total[f'{kind}/{z}']=(len(rows),t)
import json,math
HUB=json.load(open(src+'/hubs.json'));near=set()
for i,(la,lo,ry,rx) in enumerate(HUB):
    X=int((lo+180)/360*16384);Y=int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*16384)
    r=4 if i==0 else 1 # New York 9 x 9 squares, every other big city 3 x 3
    near|={(x,y) for x in range(X-r-(2 if i==0 else 0),X+r+1) for y in range(Y-r-(3 if i==0 else 0),Y+r+1)} # and on over the Hudson into New Jersey
for kind in KIND[:4]:
    d=f'{src}/out/{kind}'
    for z in sorted(map(int,os.listdir(d))):
        it=[(int(x),int(y),f'{d}/{z}/{x}/{y}') for x in os.listdir(f'{d}/{z}') for y in os.listdir(f'{d}/{z}/{x}')]
        if kind=='vector' and z==14: it=[a for a in it if a[:2] in near]
        if kind=='ter' and z>=8: # finer relief only where there is some (the United States gets it everywhere)
            def relief(f):
                b=open(f,'rb').read();u=np.frombuffer(zlib.decompress(b[1:]),'uint8').reshape(2,-1);q=u[0].astype('int32')|(u[1].astype('int32')<<8);q=((q>>1)^-(q&1)).reshape(256,256).cumsum(0).cumsum(1);n=np.abs(q);h=np.where(n<24,n,24+(n-24)*b[0]);return h.max()-h.min()
            n=2**(z-8);us=lambda x,y:39<=x/n<82 and 86<=y/n<111
            ny=lambda x,y:abs(x/2**z*360-180+74)<1.3 and abs(y/2**z-.3758)<.0035
            it=[a for a in it if ny(a[0],a[1]) or relief(a[2])>((1250 if us(a[0],a[1]) else 1e9) if z==8 else (650 if us(a[0],a[1]) else 1800))]
        it.sort(key=lambda a:morton(a[0],a[1]))
        section(kind,z,[(x,y,(lambda f:lambda:open(f,'rb').read())(f)) for x,y,f in it])
P=np.load(src+'/dens.npy',mmap_mode='r');N=150;off=720 # rows start at 84 N
def block(bx,by):
    r0=by*N-off;out=np.zeros((N,N),'uint8')
    a,b=max(0,r0),min(P.shape[0],r0+N)
    if b>a: out[a-r0:b-r0]=P[a:b,bx*N:(bx+1)*N]
    out=np.round(out/12.)*12;out[out<20]=0 # octave steps: plenty for placing houses, a third of the size
    return out.astype('uint8')
it=[]
for by in range(144):
    for bx in range(288):
        o=block(bx,by)
        if o.max()>36: it.append((bx,by,(lambda o:lambda:zlib.compress(o.tobytes(),9))(o.copy())))
it.sort(key=lambda a:morton(a[0],a[1]));section('pop',9,it)
open(dst+'/index.bin','wb').write(zlib.compress(struct.pack('<H',sections)+index,9))
print({k:(n,round(t/1e6,1)) for k,(n,t) in total.items()},'packs',pack,'MB',round(sum(t for _,t in total.values())/1e6,1),'index',os.path.getsize(dst+'/index.bin'))
