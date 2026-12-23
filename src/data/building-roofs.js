// Approximate Simple 3D Building roof geometry only when a source shape is
// compatible with the mapped footprint. Unknown and complex footprints keep
// their existing collision hull. Triangle plans are shared with rendering.
import earcut from 'earcut';
import {ROOF} from './building-architecture.js';
import {signedArea} from './building-rings.js';
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function mappedRoofPlan(ring,meta,top,base,minh=0){
 const shape=meta?.[0]??0,n=ring.length/2;
 if(!shape||shape===ROOF.FLAT||shape===ROOF.OTHER||n<3||n>64)return null;
 const pts=Array.from({length:n},(_,i)=>[ring[2*i],ring[2*i+1]]);
 const span=Math.min(Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))-Math.min(...pts.map(p=>p[1])));
 const available=top-base-minh;
 const rh=Math.min(meta[1]?meta[1]/10:Math.min(3,span*.30,available*.34),available);
 if(!(rh>.12))return null;
 const eave=top-rh,tris=[];let cuts=null; // cuts: where along an edge the wall's top bends
 const T=(a,ay,b,by,c,cy)=>{
  const normal=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
  if(Math.abs(normal)<1e-8)return;
  tris.push(normal>0?[a[0],ay,a[1],b[0],by,b[1],c[0],cy,c[1]]:[a[0],ay,a[1],c[0],cy,c[1],b[0],by,b[1]]);
 };
 const Q=(a,ay,b,by,c,cy,d,dy)=>{T(a,ay,b,by,c,cy);T(a,ay,c,cy,d,dy);};
 const center=pts.reduce((v,p)=>[v[0]+p[0]/n,v[1]+p[1]/n],[0,0]);
 const sign=signedArea(ring);
 const convex=pts.every((p,i)=>{const b=pts[(i+1)%n],c=pts[(i+2)%n],cross=(b[0]-p[0])*(c[1]-b[1])-(b[1]-p[1])*(c[0]-b[0]);return cross*sign>=-.00001;});
 if(shape===ROOF.SKILLION&&meta[7]){
  const a=(meta[7]-1)*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a),proj=pts.map(p=>p[0]*dx+p[1]*dz),hi=Math.max(...proj),lo=Math.min(...proj);
  if(hi-lo<.1)return null;
  const ys=proj.map(v=>eave+rh*(hi-v)/(hi-lo)),ix=earcut(ring,null,2);
  for(let j=0;j<ix.length;j+=3){const [a,b,c]=ix.slice(j,j+3);T(pts[a],ys[a],pts[b],ys[b],pts[c],ys[c]);}
 }else if((shape===ROOF.ONION||shape===ROOF.SPHERICAL)&&convex){
  // [how far out, how high] from the eave up: an onion swells past its drum and draws in to a point, a ball only bulges a little
  const line=shape===ROOF.ONION?[[.96,0],[1.12,.12],[1.16,.24],[1.06,.38],[.8,.52],[.48,.65],[.22,.78],[.09,.89],[0,1]]:[[.92,0],[1,.18],[1,.36],[.9,.56],[.7,.76],[.4,.92],[0,1]];
  for(let k=line.length-1;k>0;k--){const [s0,h0]=line[k-1],[s1,h1]=line[k],lo=pts.map(p=>mix(center,p,s0)),hi=pts.map(p=>mix(center,p,s1)),y0=eave+rh*h0,y1=eave+rh*h1;
   for(let j=0;j<n;j++){const l=(j+1)%n;if(k===line.length-1)T(lo[j],y0,lo[l],y0,center,top);else if(s1<=s0)Q(lo[j],y0,lo[l],y0,hi[l],y1,hi[j],y1);else{const a=lo[j],b=lo[l],c=hi[l],d=hi[j];for(const [p,py,q,qy,r,ry] of [[a,y0,b,y0,c,y1],[a,y0,c,y1,d,y1]]){const out=(qy-py)*(r[1]-p[1])-(q[1]-p[1])*(ry-py),ox=(p[0]+q[0]+r[0])/3-center[0],oz=(p[1]+q[1]+r[1])/3-center[1],nz=(q[0]-p[0])*(ry-py)-(qy-py)*(r[0]-p[0]);tris.push(out*ox+nz*oz>0?[p[0],py,p[1],q[0],qy,q[1],r[0],ry,r[1]]:[p[0],py,p[1],r[0],ry,r[1],q[0],qy,q[1]]);}}}}
  const ix=earcut(ring,null,2);for(let j=0;j<ix.length;j+=3)T(pts[ix[j]],eave,pts[ix[j+1]],eave,pts[ix[j+2]],eave); // the ledge the drum's walls end at
 }else if((shape===ROOF.PYRAMIDAL||shape===ROOF.DOME)&&convex){
  let prev=pts,py=eave;
  const levels=shape===ROOF.DOME?4:1;
  for(let k=1;k<=levels;k++){
   const angle=k/levels*Math.PI/2,scale=Math.cos(angle),ny=eave+rh*Math.sin(angle);
   if(k===levels){for(let j=0;j<n;j++)T(prev[j],py,prev[(j+1)%n],py,center,top);break;}
   const next=pts.map(p=>mix(center,p,scale));
   for(let j=0;j<n;j++)Q(prev[j],py,prev[(j+1)%n],py,next[(j+1)%n],ny,next[j],ny);
   prev=next;py=ny;
  }
 }else{
  // Ridge-based shapes require an actual near-rectangle; never bridge a courtyard.
  if(!convex||n!==4)return null;
  const lens=pts.map((p,i)=>Math.hypot(p[0]-pts[(i+1)%4][0],p[1]-pts[(i+1)%4][1]));
  let j=lens.indexOf(Math.max(...lens));if(meta[6]===2)j=(j+1)%4;
  const [a,b,c,d]=[0,1,2,3].map(k=>pts[(j+k)%4]);
  const L=Math.hypot(a[0]-b[0],a[1]-b[1]),W=Math.hypot(a[0]-d[0],a[1]-d[1]);
  if(!L||!W||Math.abs(signedArea(ring))/(L*W)<.97)return null;
  const r0=mix(a,d,.5),r1=mix(b,c,.5);
  if(shape===ROOF.GABLED){
   Q(a,eave,b,eave,r1,top,r0,top);Q(d,eave,c,eave,r1,top,r0,top);
  }else if(shape===ROOF.HIPPED){
   const k=Math.min(.5,W/(2*L)),s0=mix(r0,r1,k),s1=mix(r0,r1,1-k);
   Q(a,eave,b,eave,s1,top,s0,top);Q(d,eave,c,eave,s1,top,s0,top);
   T(a,eave,d,eave,s0,top);T(b,eave,c,eave,s1,top);
  }else if(shape===ROOF.MANSARD){
   const inner=pts.map(p=>mix(center,p,.72)),mid=eave+rh*.76;
   for(let k=0;k<4;k++){const l=(k+1)%4;Q(pts[k],eave,pts[l],eave,inner[l],mid,inner[k],mid);}
   const cap=inner.map(p=>mix(center,p,.60));for(let k=0;k<4;k++){const l=(k+1)%4;Q(inner[k],mid,inner[l],mid,cap[l],top,cap[k],top);}
   Q(cap[0],top,cap[1],top,cap[2],top,cap[3],top);
  }else if(shape===ROOF.GAMBREL||shape===ROOF.ROUND){
   const steps=shape===ROOF.ROUND?[0,.125,.25,.375,.5]:[0,.23,.5];
   const y=t=>eave+rh*(shape===ROOF.ROUND?Math.sin(Math.PI*t):t<.25?t/.25*.75:.75+(t-.25)*1);
   for(let k=1;k<steps.length;k++){const s=steps[k-1],t=steps[k];for(const [A,B,D,C]of [[a,b,d,c],[d,c,a,b]])Q(mix(A,D,s),y(s),mix(B,C,s),y(s),mix(B,C,t),t===.5?top:y(t),mix(A,D,t),t===.5?top:y(t));}
   if(shape===ROOF.ROUND)cuts=[0,.125,.25,.375,.5,.625,.75,.875,1];else cuts=[0,.23,.5,.77,1];
  }else if(shape===ROOF.HALF_HIPPED){
   const k=Math.min(.3,W/(4*L)),mid=eave+rh*.55,s0=mix(r0,r1,k),s1=mix(r0,r1,1-k),a1=mix(a,d,.275),d1=mix(d,a,.275),b1=mix(b,c,.275),c1=mix(c,b,.275);
   for(const [A,B,B1,S1,S0,A1] of [[a,b,b1,s1,s0,a1],[d,c,c1,s1,s0,d1]]){T(A,eave,B,eave,B1,mid);T(A,eave,B1,mid,A1,mid);T(A1,mid,B1,mid,S1,top);T(A1,mid,S1,top,S0,top);}
   T(a1,mid,d1,mid,s0,top);T(b1,mid,c1,mid,s1,top);cuts=[0,.275,.725,1];
  }else if(shape===ROOF.SALTBOX){
   const t=.32,e0=mix(a,d,t),e1=mix(b,c,t);Q(a,eave,b,eave,e1,top,e0,top);Q(d,eave,c,eave,e1,top,e0,top);cuts=[0,t,1-t,1];
  }else if(shape===ROOF.BUTTERFLY){
   Q(a,top,b,top,r1,eave,r0,eave);Q(d,top,c,top,r1,eave,r0,eave);
  }else if(shape===ROOF.SAWTOOTH){
   const m=Math.max(2,Math.min(8,Math.round(L/9)));cuts=[];
   for(let k=0;k<m;k++){const u=k/m,v=(k+1)/m,p0=mix(a,b,u),p1=mix(d,c,u),q0=mix(a,b,v),q1=mix(d,c,v);Q(p0,eave,p1,eave,q1,top,q0,top);cuts.push(u+(k?.0005:0),v-(k<m-1?.0005:0));
    if(k<m-1)tris.push(...((q1[1]-q0[1])*(b[0]-a[0])-(q1[0]-q0[0])*(b[1]-a[1])>0?[[q0[0],eave,q0[1],q0[0],top,q0[1],q1[0],top,q1[1]],[q0[0],eave,q0[1],q1[0],top,q1[1],q1[0],eave,q1[1]]]:[[q0[0],eave,q0[1],q1[0],top,q1[1],q0[0],top,q0[1]],[q0[0],eave,q0[1],q1[0],eave,q1[1],q1[0],top,q1[1]]]));}
  }else return null;
 }
 return tris.length?{triangles:tris,eave,top,shape,cuts:cuts??[0,.5,1]}:null;
}
export function roofHeightAt(plan,x,z){
 if(!plan)return null;
 for(const t of plan.triangles){
  const [ax,ay,az,bx,by,bz,cx,cy,cz]=t,ux=bx-ax,uz=bz-az,vx=cx-ax,vz=cz-az,det=ux*vz-uz*vx;
  if(Math.abs(det)<1e-10)continue;const u=((x-ax)*vz-(z-az)*vx)/det,v=(ux*(z-az)-uz*(x-ax))/det;
  if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)return ay+u*(by-ay)+v*(cy-ay);
 }
 return null;
}
export function rayRoof(plan,ax,ay,az,dx,dy,dz,max){
 let best=null;
 for(const t of plan.triangles){
  const [x,y,z,bx,by,bz,cx,cy,cz]=t,ux=bx-x,uy=by-y,uz=bz-z,vx=cx-x,vy=cy-y,vz=cz-z;
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const den=nx*dx+ny*dy+nz*dz;
  if(den>=-1e-10)continue;const dt=(nx*(x-ax)+ny*(y-ay)+nz*(z-az))/den;
  if(dt<0||dt>=max)continue;
  const X=ax+dx*dt,Z=az+dz*dt,d=ux*vz-uz*vx;
  const a=((X-x)*vz-(Z-z)*vx)/d,b=(ux*(Z-z)-uz*(X-x))/d;
  if(a< -1e-6||b< -1e-6||a+b>1.000001)continue;
  const L=Math.hypot(nx,ny,nz);best={t:dt,nx:nx/L,ny:ny/L,nz:nz/L};max=dt;
 }
 return best;
}
