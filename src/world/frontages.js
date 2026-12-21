// Inferred architectural detail, not surveyed businesses or entrances.
import * as THREE from 'three';

const GRID=32, key=(x,z)=>Math.floor(x/GRID)+','+Math.floor(z/GRID);
const half={1:8,2:5.5,3:4.5,4:3.75,5:3,7:1.8,8:1.4,9:.95,10:6};
const hash=(x,z)=>{const v=Math.sin(x*.169+z*.177)*27463.274;return v-Math.floor(v);};

export function frontageRoads(a){
 const cells=new Map(), put=(x,z,r)=>{const k=key(x,z);if(!cells.has(k))cells.set(k,new Set());cells.get(k).add(r);};
 for(let p=0;p<(a.r_class?.length??0);p++){
  const c=a.r_class[p],form=a.r_form?.[p]??0;
  if(!half[c]||a.r_flag?.[p]||a.r_layer?.[p])continue;
  const w=a.r_lanes?.[p]&&c<=5?Math.min(16,(a.r_lanes[p]*3.3+(form===1?2.4:.7))*.5):form===3?2.8:half[c];
  for(let j=a.r_vstart[p];j+1<a.r_vstart[p+1];j++){
   const x=a.r_v[2*j],z=a.r_v[2*j+1],dx=a.r_v[2*j+2]-x,dz=a.r_v[2*j+3]-z,l=Math.hypot(dx,dz);
   if(l<.8)continue;
   const r={x,z,dx,dz,l,w,front:c>=2&&c<=5&&form!==3&&a.r_surface?.[p]!==2};
   const n=Math.ceil(l/16);
   for(let s=0;s<=n;s++)put(x+dx*s/n,z+dz*s/n,r);
  }
 }
 return (x,z)=>{
  const i=Math.floor(x/GRID),j=Math.floor(z/GRID),out=[];
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const r of cells.get(a+','+b)??[])out.push(r);
  return out;
 };
}
function projection(r,x,z){
 const t=Math.min(1,Math.max(0,((x-r.x)*r.dx+(z-r.z)*r.dz)/(r.l*r.l)));
 return [r.x+t*r.dx-x,r.z+t*r.dz-z];
}
export function chooseFront(ring,{height,ground,roads,blocked,water,base,top,seed=0}){
 let area=0;
 for(let j=0;j<ring.length;j++){const [x,z]=ring[j],[X,Z]=ring[(j+1)%ring.length];area+=(x-ring[0][0])*(Z-ring[0][1])-(X-ring[0][0])*(z-ring[0][1]);}
 if(Math.abs(area)<42||height<3||height<17&&Math.abs(area)>3400)return null;
 let best=null;
 for(let j=0;j<ring.length;j++){
  const [x,z]=ring[j],[X,Z]=ring[(j+1)%ring.length],l=Math.hypot(X-x,Z-z);
  if(l<4.5)continue;
  const tx=(X-x)/l,tz=(Z-z)/l,nx=tz*Math.sign(area),nz=-tx*Math.sign(area);
  const mx=(x+X)*.5,mz=(z+Z)*.5,y=ground(mx+nx*.35,mz+nz*.35);
  if(!Number.isFinite(y)||y<base-.95||y+2.45>top||water(mx+nx*.7,mz+nz*.7))continue;
  const rr=roads(mx,mz);
  let score=Infinity;
  for(const r of rr){
   if(!r.front)continue;
   const [dx,dz]=projection(r,mx,mz),d=Math.hypot(dx,dz),gap=d-r.w;
   if(gap<1.05||gap>20||dx*nx+dz*nz<.60*d||Math.abs(r.dx*tx+r.dz*tz)<.66*r.l)continue;
   const s=gap-Math.min(30,l)*.075;
   if(s<score)score=s;
  }
  if(!Number.isFinite(score)||best?.score<=score)continue;
  const style=height>=48?'lobby':height<=12?'home':seed<.63?'shop':'entry';
  const w=Math.min(l*.64,{home:1.35,shop:4.45,entry:2.25,lobby:5.2}[style]);
  const d=style==='shop'?.95:style==='lobby'?.76:.28;
  let clear=true;
  for(const along of [-w*.54,0,w*.54]){
   const a=mx+along*tx+nx*d,b=mz+along*tz+nz*d;
   if(Math.abs(ground(a,b)-y)>.54||blocked(a,y+1.15,b)||blocked(a,y+2.55,b)||water(a,b)
       ||rr.some(r=>Math.hypot(...projection(r,a,b))<r.w+.18)){clear=false;break;}
  }
  if(clear)best={x:mx,y,z:mz,nx,nz,tx,tz,yaw:Math.atan2(nx,nz),w,d,style,score,seed};
 }
 return best;
}

// Shared unit boxes; camera-local transforms. Three draws regardless of frontage count.
export class Frontages{
 constructor(scene,night,low){
  this.root=new THREE.Group();this.root.name='Building frontages';scene.add(this.root);
  this.night=night;this.limit=low?32:68;this.radius=low?105:165;this.meshes=null;
  this.cache=new WeakMap();this.rows=[];this.t=0;this.last=null;
 }
 reset(){this.cache=new WeakMap();this.rows=[];this.t=0;this.last=null;this.root.visible=false;}
 init(){
  const g=new THREE.BoxGeometry(1,1,1);
  this.frameMat=new THREE.MeshLambertMaterial();
  this.glass=new THREE.MeshLambertMaterial({color:0xa6bfd0,emissive:0x8aa3b3});
  const cloth=new THREE.MeshLambertMaterial();
  this.meshes=[this.frameMat,this.glass,cloth].map(m=>{
   const b=new THREE.InstancedMesh(g,m,this.limit*12);
   b.count=0;b.frustumCulled=false;this.root.add(b);return b;
  });
  this.obj=new THREE.Object3D();this.color=new THREE.Color();
 }
 update(dt,p,city,{ground,water,hidden}){
  const I=city.index;
  if(hidden||!city.active||p.y-ground(p.x,p.z)>75){this.root.visible=false;this.last=null;return;}
  if(this.meshes)this.glass.emissiveIntensity=.024+.065*(this.night.value??0);
  this.t-=dt;
  const changed=this.rows.some(q=>!I.alive[q.i])||this.holeN!==city.holeN;
  if(!changed&&this.last&&this.t>0&&Math.hypot(p.x-this.last.x,p.z-this.last.z)<16)return;
  this.t=.66;this.last={x:p.x,z:p.z};this.holeN=city.holeN;
  const sources=[];
  for(const rec of city.recs.values()){
   const b=rec.b;
   if(!b||!rec.cell?.roads||p.x<b.x0-this.radius-36||p.x>b.x1+this.radius+36||p.z<b.z0-this.radius-36||p.z>b.z1+this.radius+36)continue;
   if(!this.cache.has(rec))this.cache.set(rec,frontageRoads(rec.tile.arrays));
   sources.push(this.cache.get(rec));
  }
  const candidates=[];
  I.queryRadius(p.x,p.z,this.radius,i=>{
   const n=I.vn[i],o=I.vo[i]*2,b=4*i;
   if(n<3||n>96||I.top[i]-I.base[i]<3)return;
   const d=Math.hypot((I.bb[b]+I.bb[b+2])*.5-p.x,(I.bb[b+1]+I.bb[b+3])*.5-p.z);
   if(d<this.radius)candidates.push({i,n,o,d});
  });
  candidates.sort((a,b)=>a.d-b.d);
  const rows=[];
  for(const {i,n,o} of candidates.slice(0,this.limit*3)){
   const ring=Array.from({length:n},(_,k)=>[I.xz[o+2*k],I.xz[o+2*k+1]]);
   const seed=hash(...ring[0]);
   const q=chooseFront(ring,{height:I.top[i]-I.base[i],base:I.base[i],top:I.top[i],ground,water,
    roads:(x,z)=>sources.flatMap(f=>f(x,z)),seed,blocked:(x,y,z)=>I.containsAt(x,y,z)>=0});
   if(q&&!city.holes.value.some(h=>h.w>0&&Math.hypot(h.x-q.x,h.y-q.y-1.6,h.z-q.z)<h.w+q.w*.52+1.1))rows.push({...q,i});
   if(rows.length>=this.limit)break;
  }
  this.rows=rows;this.root.visible=rows.length>0;
  if(!rows.length)return;
  if(!this.meshes)this.init();
  this.glass.emissiveIntensity=.024+.065*(this.night.value??0);
  const x0=Math.floor(p.x/128)*128,z0=Math.floor(p.z/128)*128;
  this.root.position.set(x0,0,z0);
  for(const m of this.meshes)m.count=0;
  for(const q of rows){
   const w=q.w,o=this.obj,d=q.d,shop=q.style==='shop',lobby=q.style==='lobby',home=q.style==='home';
   const put=(idx,x,y,z,sx,sy,sz,col,tilt=0)=>{
    const m=this.meshes[idx];
    o.position.set(q.x-x0-q.tx*x+q.nx*z,q.y+y,q.z-z0-q.tz*x+q.nz*z);
    o.rotation.set(tilt,q.yaw,0,'YXZ');o.scale.set(sx,sy,sz);o.updateMatrix();
    m.setColorAt(m.count,this.color.setHex(col));m.setMatrixAt(m.count++,o.matrix);
   };
   const trim=lobby?0x697780:home?0xb4a38e:0x413e38;
   const pane=home?0x51433b:0x43505a;
   put(0,0,1.15,.026,w,2.3,.17,trim);
   if(home)put(0,0,1.16,.12,w-.19,2.17,.045,pane);
   else {
    const panels=shop||lobby?[[0,.35],[-.325,.25],[.325,.25]]:[[0,.81]];
    for(const [x,k] of panels)put(1,x*w,1.21,.13,w*k,1.98,.052,lobby?0x6c8494:0x586972);
    put(0,0,1.92,.164,w-.12,.049,.078,trim);
    put(0,0,.30,.147,w-.13,.24,.065,lobby?0x606f78:0x504840);
   }
   put(0,0,.085,.13,w,.17,.13,0x76716a);
   for(const f of (shop||lobby?[-.47,-.19,.19,.47]:[-.44,.44]))put(0,f*w,1.13,.159,.07,2.11,.083,trim);
   put(0,home?.34:-.19,.99,.19,.10,.09,.085,0xba9b64);
   if(shop||lobby){
    const roof=shop?[0x80463b,0x436553,0x425974,0x8a7552][Math.floor(q.seed*4)]:0x687883;
    put(2,0,2.57,d*.47,w+.16,.12,d+.08,roof,shop?.22:0);
    put(2,0,shop?2.39:2.54,d*.92,w+.17,.17,.075,roof);
    if(shop)for(const f of [-.41,.41])put(0,f*w,2.28,d*.49,.07,.075,d,trim,-.28);
   }
  }
  for(const m of this.meshes){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.visible=m.count>0;}
 }
}
