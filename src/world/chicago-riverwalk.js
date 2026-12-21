import * as THREE from 'three';
import {CHICAGO_RUN} from '../sim/chicago-run.js';
import {CHICAGO_RIVER_LEVEL} from './chicago-water.js';

const HALF=1.42, LEVEL=CHICAGO_RIVER_LEVEL+1.44;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const unit=(a,b)=>{const L=dist(a,b);return [(b[0]-a[0])/L,(b[1]-a[1])/L];};
const plus=(a,b,d)=>[a[0]+b[0]*d,a[1]+b[1]*d];

export function riverwalkPaths(t,cx,cz){
 const paths=[];
 // Limited landmark approach: exterior path segments run only from the
 // western curve around DuSable to the east riverwalk. No roads are added.
 const lo=cx-154,hi=cx+118;
 for(let p=0;p<t.cls.length;p++){
  if(t.cls[p]!==9||t.foot?.[p]!==2||t.flags?.[p]||!/^Chicago Riverwalk$/i.test(t.names?.[p]??''))continue;
  const chain=[];
  const emit=()=>{
    if(chain.length<2){chain.length=0;return;}
    if(chain.at(-1)[0]<chain[0][0])chain.reverse();
    paths.push(chain.splice(0));
  };
  for(let i=t.vs[p];i+1<t.vs[p+1];i++){
   const k=i*2,a=[t.rv[k],t.rv[k+1]],b=[t.rv[k+2],t.rv[k+3]],d=b[0]-a[0];
   if(Math.abs(d)<.2||dist(a,b)<.9||Math.min(a[1],b[1])<cz+10||Math.max(a[1],b[1])>cz+155){emit();continue;}
   const q=(x)=>[a[0]+d*x,a[1]+(b[1]-a[1])*x];
   const l=Math.min((lo-a[0])/d,(hi-a[0])/d),r=Math.max((lo-a[0])/d,(hi-a[0])/d);
   if(r<=0||l>=1){emit();continue;}
   const A=q(Math.max(0,l)),B=q(Math.min(1,r));
   if(dist(A,B)<.35)continue;
   if(chain.length&&dist(chain.at(-1),A)>.35)emit();
   if(!chain.length)chain.push(A);chain.push(B);
  }
  emit();
 }
 paths.sort((a,b)=>a[0][0]-b[0][0]);
 const joined=[];
 for(const chain of paths){
  const p=joined.at(-1);
  if(p&&dist(p.at(-1),chain[0])<.35)p.push(...chain.slice(1));else joined.push(chain);
 }
 return joined.filter(p=>p.length>=2&&dist(p[0],p.at(-1))>=12);
}

function promenade(paths,ground){
 const rows=[];
 for(const path of paths){
  const joints=path.map((a,i)=>{
   const t0=unit(path[Math.max(0,i-1)],path[Math.max(1,i)]),t1=unit(path[Math.min(i,path.length-2)],path[Math.min(i+1,path.length-1)]);
   const n0=[t0[1],-t0[0]],n1=[t1[1],-t1[0]];
   const m=[n0[0]+n1[0],n0[1]+n1[1]],L=Math.hypot(...m)||1, n=m.map(v=>v/L);
   const side=HALF/Math.max(.78,n[0]*n1[0]+n[1]*n1[1]);
   return {c:a,north:plus(a,n,side),south:plus(a,n,-side),y:Math.max(LEVEL,ground(...a)+.05)};
  });
  for(let j=1;j<joints.length;j++){
   const a=joints[j-1],b=joints[j],length=dist(a.c,b.c);
   if(length<.35||Math.abs(a.y-b.y)>Math.max(.6,length*.15)||Math.max(a.y,b.y)>LEVEL+2.1)continue;
   rows.push({a,b,length});
  }
 }
 return rows;
}
export function riverwalkFloor(rows,x,z,fromY,toY){
 if(!rows)return null;
 for(const {a,b,length:l} of rows){
  const dx=b.c[0]-a.c[0],dz=b.c[1]-a.c[1],u=((x-a.c[0])*dx+(z-a.c[1])*dz)/(l*l);
  if(u<0||u>1||Math.abs((x-a.c[0])*dz-(z-a.c[1])*dx)>HALF*l)continue;
  const y=a.y+(b.y-a.y)*u;
  if(fromY>=y+.72&&toY<=y+1.09)return y;
 }
 return null;
}

function makeMesh(rows,cx,cz){
 const p=[],rgb=[],c=new THREE.Color(),base=LEVEL;
 const v=(a,y)=>[a[0]-cx,y-base,a[1]-cz];
 const quad=(a,b,c0,d,col)=>{
  c.setHex(col);
  for(const q of [a,b,c0,a,c0,d]){p.push(...q);rgb.push(c.r,c.g,c.b);}
 };
 const vert=(point,y0,y1,other,y2,y3,c)=>quad(v(point,y0),v(other,y2),v(other,y3),v(point,y1),c);
 const box=(x,z,lo,hi,w,d,col)=>{
  const A=[x-w/2,z-d/2],B=[x+w/2,z-d/2],C=[x+w/2,z+d/2],D=[x-w/2,z+d/2];
  quad(v(A,hi),v(D,hi),v(C,hi),v(B,hi),col);
  for(const [a,b] of [[B,A],[C,B],[D,C],[A,D]])vert(a,lo,hi,b,lo,hi,col);
 };
 const stone=[0xa49d91,0xb5ac9c,0xaca59b],wall=[0x827b71,0x766e60,0x948c81];
 for(let i=0;i<rows.length;i++){
  const {a,b,length}=rows[i],n=Math.ceil(length/5.2),mix=(a,b,u)=>[(1-u)*a[0]+u*b[0],(1-u)*a[1]+u*b[1]];
  for(let k=0;k<n;k++){
   const s=k/n,t=(k+1)/n,y=a.y+(b.y-a.y)*s,Y=a.y+(b.y-a.y)*t;
   const an=mix(a.north,b.north,s),bn=mix(a.north,b.north,t),as=mix(a.south,b.south,s),bs=mix(a.south,b.south,t);
   const h=CHICAGO_RIVER_LEVEL-.24,pave=stone[(i+k)%3];
   quad(v(an,y),v(as,y),v(bs,Y),v(bn,Y),pave);
   // Paved bays have shallow contrasting joints, not additional materials.
   for(const f of [.34,.67]){
    const q=mix(an,as,f),w=mix(bn,bs,f);
    quad(v(q,y+.008),v(plus(q,unit(an,as),.023),y+.008),
      v(plus(w,unit(bn,bs),.023),Y+.008),v(w,Y+.008),0x817967);
   }
   if(k>0){
    const e=.019/Math.max(.1,dist(an,bn));
    quad(v(an,y+.009),v(as,y+.009),v(mix(as,bs,e),y+.009),v(mix(an,bn,e),y+.009),0x7c7569);
   }
   // Three masonry bands with a darker cap at the actual water-facing edge.
   vert(an,h,h+.42,bn,h,h+.42,wall[1]);
   vert(an,h+.42,y-.12,bn,h+.42,Y-.12,wall[(i+k)%3]);
   vert(an,y-.12,y+.08,bn,Y-.12,Y+.08,wall[2]);
   if((i+k)%3===0)box(an[0],an[1],y,y+.72,.18,.18,0x3f4b4b);
   if(k===Math.floor(n/2)&&i%3===1&&length>13){
    const e=mix(as,bs,.5),c0=mix(an,bn,.5),A=plus(e,unit(c0,e),-.32);
    const h=(y+Y)*.5;
    for(const dx of [-.51,.51]){
     box(A[0]+dx,A[1],h,h+.44,.09,.45,0x394044);
     box(A[0]+dx,A[1]+.22,h+.35,h+.86,.085,.075,0x394044);
    }
    for(const off of [-.17,-.055,.06,.175])box(A[0],A[1]+off,h+.43,h+.485,1.41,.09,0x84674f);
    for(const level of [h+.63,h+.76])box(A[0],A[1]+.217,level,level+.076,1.41,.041,0x896b52);
   }
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
 g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

export class ChicagoRiverwalk{
 constructor(scene){this.root=new THREE.Group();this.root.name='Chicago Riverwalk';scene.add(this.root);this.t=0;this.rows=null;}
 reset(){
  for(const m of this.root.children)m.geometry.dispose();
  this.root.clear();this.rows=null;this.root.visible=false;this.t=0;
 }
 update(dt,h,frame,traffic,ground){
  const close=Math.abs(h.lat-CHICAGO_RUN.target[0])<.004&&Math.abs(h.lon-CHICAGO_RUN.target[1])<.007&&h.alt<330;
  this.root.visible=close&&!!this.rows;
  if(!close||this.rows||(this.t-=dt)>0)return;
  this.t=.8;
  const q=frame.toLocal(...CHICAGO_RUN.target),paths=riverwalkPaths(traffic,q.x,q.z);
  if(!paths.length)return;
  const rows=promenade(paths,ground);
  if(!rows.length)return;
  this.mat??=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  this.root.add(new THREE.Mesh(makeMesh(rows,q.x,q.z),this.mat));
  this.root.position.set(q.x,LEVEL,q.z);this.rows=rows;this.root.visible=true;
 }
}
