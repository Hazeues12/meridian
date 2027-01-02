// One authored landmark, not a city-wide prop placer. An original low-poly
// interpretation of the dark railings and steel sides of Chicago's DuSable
// Bridge. Attach only after finding its two mapped upper roadways.
import * as THREE from 'three';
import {CHICAGO_RUN,chicagoBridgeSite} from '../sim/chicago-run.js';

/** The whole straight run of a street that piece v is part of: the map may have cut one bridge into several short pieces. */
function straightRun(t,v){
 let p=0;while(p+1<t.cls.length&&t.vs[p+1]<=v)p++;
 const P=i=>[t.rv[2*i],t.rv[2*i+1]],way=(i)=>{const [a,b]=P(i),[c,d]=P(i+1),L=Math.hypot(c-a,d-b)||1;return [(c-a)/L,(d-b)/L];},[tx,tz]=way(v),same=i=>{const [a,b]=way(i);return a*tx+b*tz>.9986;};
 let a=v,b=v+1;while(a>t.vs[p]&&same(a-1))a--;while(b+1<t.vs[p+1]&&same(b))b++;
 const [ax,az]=P(a),[bx,bz]=P(b);return {from:a,to:b,ax,az,dx:bx-ax,dz:bz-az,len:Math.hypot(bx-ax,bz-az),y0:t.roadY[a],dy:t.roadY[b]-t.roadY[a]};
}
export function dusableLayout(t,x,z){
 let a=chicagoBridgeSite(t,x,z);if(a){const r=straightRun(t,a.v);if(r.len>a.len)a={...a,...r};}
 if(!a||a.len<42||a.len>160)return null;
 const tx=a.dx/a.len,tz=a.dz/a.len,nx=tz,nz=-tx;
 let other=null;
 for(let p=0;p<t.cls.length;p++){
  if(t.cls[p]!==3||t.flags?.[p]!==1||t.form?.[p]===3)continue;
  const name=t.names?.[p]??'';
  if(name&&!/michigan|dus[ae]ble/i.test(name))continue;
  for(let v=t.vs[p];v+1<t.vs[p+1];v++){
   if(v===a.v||v>=(a.from??v+1)&&v<(a.to??v))continue;
   const run=straightRun(t,v);if(run.from!==v)continue;
   const x0=run.ax,z0=run.az,x1=x0+run.dx,z1=z0+run.dz,dx=run.dx,dz=run.dz,L=run.len;
   if(L<a.len*.7||Math.abs(dx*tx+dz*tz)<L*.98)continue;
   const off=((x0+x1)*.5-a.ax)*nx+((z0+z1)*.5-a.az)*nz;
   const mid=((x0+x1)*.5-a.ax)*tx+((z0+z1)*.5-a.az)*tz;
   const height=run.y0+run.dy*.5;
   if(Math.abs(off)<5||Math.abs(off)>15||Math.abs(mid-a.len*.5)>8||Math.abs(height-a.y0-a.dy*.5)>1.1)continue;
   if(!other||Math.abs(off)<Math.abs(other))other=off;
  }
 }
 if(other==null)return null;
 // Do not build over the road. Widths are measured from the streamed opposing
 // lanes; the short outer walkways are reserved entirely outside their edges.
 const lo=Math.min(0,other)-a.half-.52, hi=Math.max(0,other)+a.half+.52;
 return {a,tx,tz,nx,nz,limits:[lo,hi],endInset:3.5,walkWidth:2.15};
}

function recipes(L){
 const {a,limits,endInset,walkWidth}=L, body=[],light=[];
 const S=a.len-endInset,LEN=S-endInset;
 const p=(x,s,h)=>[x,h+a.dy*s/a.len,s];
 const box=(x,s,h,w,l,d,c,target=body)=>target.push({p:p(x,s,h),scale:[w,l,d],c});
 const beam=(x,s,h,X,S,H,w,c)=>body.push({a:p(x,s,h),b:p(X,S,H),w,c});
 const rail=0x323f44, steel=0x434b4c, cap=0x667176, granite=0xaaa59a;
 for(const [j,edge] of limits.entries()){
  const side=j?1:-1,outer=edge+side*walkWidth;
  beam(edge+side*.12,endInset,.065,edge+side*.12,S,.065,.27,granite);
  // Continuous exterior curb and walk surface; a low apron and alternating
  // diagonal members suggest the original steel bascule construction.
  body.push({a:p(edge+side*walkWidth*.5,endInset,.09),b:p(edge+side*walkWidth*.5,S,.09),w:walkWidth,h:.21,c:granite});
  beam(outer,endInset,1.22,outer,S,1.22,.11,cap);
  beam(outer,endInset,.23,outer,S,.23,.072,rail);
  beam(outer,endInset,-.98,outer,S,-.98,.25,steel);
  const panels=Math.floor(LEN/4.25),step=LEN/panels;
  for(let k=0;k<=panels;k++){
   const s=endInset+k*step;
   box(outer,s,.64,.16,1.22,.16,cap);
   if(k<panels){
    for(let n=1;n<=6;n++)box(outer,s+n*step/7,.68,.046,.97,.046,rail);
    const e=s+step;
    beam(outer,s,k%2?-.26:-.92,outer,e,k%2?-.92:-.26,.146,steel);
   }
   if(k%6===2&&k<panels){
    box(outer,s,.32,.31,.53,.31,steel);box(outer,s,1.92,.106,3.35,.106,rail);
    box(outer,s,3.65,.33,.12,.33,cap);box(outer,s,3.50,.29,.30,.29,0xbe963d,light);
    box(outer,s,3.31,.42,.085,.42,rail);
   }
  }
 }
 return {body,light};
}

function bake(parts){
 const indexed=new THREE.BoxGeometry(),unit=indexed.toNonIndexed();indexed.dispose();
 const P=unit.attributes.position,N=unit.attributes.normal;
 const pos=new Float32Array(parts.length*P.count*3),norm=new Float32Array(pos.length),col=new Float32Array(pos.length);
 const A=new THREE.Vector3(),B=new THREE.Vector3(),D=new THREE.Vector3(),mid=new THREE.Vector3(),v=new THREE.Vector3();
 const quat=new THREE.Quaternion(),up=new THREE.Vector3(0,0,1),s=new THREE.Vector3(),c=new THREE.Color();
 let i=0;
 for(const it of parts){
  if(it.a){
   A.fromArray(it.a);B.fromArray(it.b);D.subVectors(B,A);mid.addVectors(A,B).multiplyScalar(.5);
   s.set(it.w,it.h??it.w,D.length());quat.setFromUnitVectors(up,D.normalize());
  }else{mid.fromArray(it.p);s.fromArray(it.scale);quat.identity();}
  c.setHex(it.c);
  for(let k=0;k<P.count;k++,i+=3){
   v.fromBufferAttribute(P,k).multiply(s).applyQuaternion(quat).add(mid);pos.set([v.x,v.y,v.z],i);
   v.fromBufferAttribute(N,k).applyQuaternion(quat);norm.set([v.x,v.y,v.z],i);col.set([c.r,c.g,c.b],i);
  }
 }
 unit.dispose();
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(norm,3));
 g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeBoundingSphere();
 return g;
}

export function dusableWalkAt(L,x,z,fromY,toY){
 if(!L)return null;
 const {a,tx,tz,nx,nz,limits:[lo,hi],walkWidth:w,endInset:e}=L;
 const dx=x-a.ax,dz=z-a.az,off=dx*nx+dz*nz,along=dx*tx+dz*tz;
 if(along<e||along>a.len-e)return null;
 if(!(off>=lo-w&&off<=lo||off>=hi&&off<=hi+w))return null;
 const y=a.y0+a.dy*along/a.len+.195;
 return fromY>=y+.66&&toY<=y+1.075?y:null;
}

export class DuSableDetail{
 constructor(scene,night){
  this.night=night;this.root=new THREE.Group();this.root.name='DuSable bridge details';this.root.visible=false;scene.add(this.root);
  this.material=null;this.lamp=null;this.layout=null;this.t=0;
 }
 reset(){
  for(const m of this.root.children)m.geometry.dispose();
  this.root.clear();this.root.visible=false;this.layout=null;this.t=0;
 }
 update(dt,hero,frame,traffic){
  const close=Math.abs(hero.lat-CHICAGO_RUN.target[0])<.005&&Math.abs(hero.lon-CHICAGO_RUN.target[1])<.008&&hero.alt<440;
  this.root.visible=close&&!!this.layout;
  if(!close)return;
  if(!this.layout&&(this.t-=dt)<=0){
   this.t=.75;
   const q=frame.toLocal(...CHICAGO_RUN.target),L=dusableLayout(traffic,q.x,q.z);
   if(!L)return;
   const {body,light}=recipes(L);
   this.material??=new THREE.MeshLambertMaterial({vertexColors:true});
   this.lamp??=new THREE.MeshBasicMaterial({vertexColors:true});
   const {a,tx,tz}=L;
   this.root.rotation.y=Math.atan2(tx,tz);
   this.root.position.set(a.ax,a.y0,a.az);
   this.root.add(new THREE.Mesh(bake(body),this.material),new THREE.Mesh(bake(light),this.lamp));
   this.layout=L;this.root.visible=true;
  }
  if(this.lamp)this.lamp.color.setScalar(.42+Math.min(1,Math.max(0,this.night.value))*.85);
 }
}
