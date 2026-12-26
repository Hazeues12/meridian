// Project vector geometry onto the same diagonal as the close terrain mesh.
// Ground intersections are clipped before height projection: a road or park
// triangle cannot bridge over a slope or cut underneath a ridge.
export const ROAD_DRAW_ORDER=[8,9,7,6,5,4,3,2,1,10];
export const roadLift=c=>.034+.012*ROAD_DRAW_ORDER.indexOf(c);

const lerp=(a,b,t)=>a+(b-a)*t;
export function planarGround(step,ground){
 const data=new Map();
 function sample(i,j){const k=(i+4194304)*8388608+j+4194304;let y=data.get(k);if(y===undefined)data.set(k,y=ground(i*step,j*step));return y;}
 return (x,z)=>{
  const i=Math.floor(x/step),j=Math.floor(z/step),u=x/step-i,v=z/step-j;
  const b=sample(i+1,j),c=sample(i,j+1);
  return u+v<=1 ? sample(i,j)*(1-u-v)+b*u+c*v : sample(i+1,j+1)*(u+v-1)+c*(1-u)+b*(1-v);
 };
}
function clip(poly,line){
 if(poly.length<3)return [];
 const out=[];
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i],d=line(...a),e=line(...b),p=d>=-1e-8,q=e>=-1e-8;
  if(p!==q){const t=d/(d-e);out.push([lerp(a[0],b[0],t),lerp(a[1],b[1],t)]);}
  if(q)out.push(b);
 }
 return out;
}
// One straight cut along an axis: keep the side where s*(value-at) is not negative. The same arithmetic as clip(), without a function call per corner.
function cut(poly,axis,at,s){
 const n=poly.length;if(n<3)return poly.length?[]:poly;
 let inside=true;for(let i=0;i<n;i++)if(s*(poly[i][axis]-at)< -1e-8){inside=false;break;}
 if(inside)return poly;
 const out=[];
 for(let i=0,j=n-1;i<n;j=i++){
  const a=poly[j],b=poly[i],d=s*(a[axis]-at),e=s*(b[axis]-at),p=d>=-1e-8,q=e>=-1e-8;
  if(p!==q){const t=d/(d-e);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  if(q)out.push(b);
 }
 return out;
}
function cutDiagonal(poly,at,s){ // s*(x+z-at)>=0
 const out=[],n=poly.length;if(n<3)return out;
 for(let i=0,j=n-1;i<n;j=i++){
  const a=poly[j],b=poly[i],d=s*(a[0]+a[1]-at),e=s*(b[0]+b[1]-at),p=d>=-1e-8,q=e>=-1e-8;
  if(p!==q){const t=d/(d-e);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  if(q)out.push(b);
 }
 return out;
}
export function rectClip(poly,x0,z0,x1,z1){
 return cut(cut(cut(cut(poly,0,x0,1),0,x1,-1),1,z0,1),1,z1,-1);
}
function fan(p,out){
 for(let i=1;i+1<p.length;i++) {
  let [a,b,c]=[p[0],p[i],p[i+1]];
  const ny=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
  if(Math.abs(ny)<1e-6)continue;
  if(ny<0)[b,c]=[c,b];out(a,b,c);
 }
}
/** Emit finite top-facing triangles, each contained by one terrain plane. */
export function surfaceTriangles(poly,step,out){
 if(poly.length<3)return;
 if(!step){fan(poly,out);return;}
 let lx=Infinity,hx=-Infinity,lz=Infinity,hz=-Infinity;
 for(const p of poly){if(p[0]<lx)lx=p[0];if(p[0]>hx)hx=p[0];if(p[1]<lz)lz=p[1];if(p[1]>hz)hz=p[1];}
 const x0=Math.floor(lx/step),x1=Math.ceil(hx/step),z0=Math.floor(lz/step),z1=Math.ceil(hz/step);
 for(let j=z0;j<z1;j++){
  // One row first, then its cells: a long diagonal road crosses few cells of each row, and the empty ones are never cut.
  const b=j*step,row=cut(cut(poly,1,b,1),1,b+step,-1);if(row.length<3)continue;
  let l=Infinity,h=-Infinity;for(const p of row){if(p[0]<l)l=p[0];if(p[0]>h)h=p[0];}
  for(let i=Math.max(x0,Math.floor(l/step)),e=Math.min(x1,Math.ceil(h/step));i<e;i++){
   const a=i*step,p=cut(cut(row,0,a,1),0,a+step,-1);
   if(p.length<3)continue;
   const d=a+b+step;
   fan(cutDiagonal(p,d,-1),out);fan(cutDiagonal(p,d,1),out);
  }
 }
}

// Kernel of a footprint: every boundary point must be visible from here.
// A roof inset towards this point cannot hang across a concave notch.
export function roofKernel(outline){
 const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1]);
 const x=Math.min(...xs),X=Math.max(...xs),z=Math.min(...zs),Z=Math.max(...zs);
 let area=0;
 for(let i=0;i<outline.length;i++){const [a,b]=outline[i],[c,d]=outline[(i+1)%outline.length];area+=(a-x)*(d-z)-(c-x)*(b-z);}
 if(Math.abs(area)<.001)return null;
 const sign=Math.sign(area);let poly=[[x,z],[X,z],[X,Z],[x,Z]];
 for(let i=0;i<outline.length&&poly.length>=3;i++){
  const [a,b]=outline[i],[c,d]=outline[(i+1)%outline.length];
  poly=clip(poly,(x,z)=>sign*((c-a)*(z-b)-(d-b)*(x-a)));
 }
 if(poly.length<3)return null;
 return poly.reduce(([x,z],p)=>[x+p[0]/poly.length,z+p[1]/poly.length],[0,0]);
}

/** Clip a segment, independently of tile processing order. */
export function rectLine(a,b,box){
 let u=0,v=1;const dx=b[0]-a[0],dz=b[1]-a[1];
 for(const [p,q] of [[-dx,a[0]-box.x0],[dx,box.x1-a[0]],[-dz,a[1]-box.z0],[dz,box.z1-a[1]]]){
  if(!p){if(q<0)return null;continue;}
  if(p<0)u=Math.max(u,q/p);else v=Math.min(v,q/p);
  if(v-u<1e-8)return null;
 }
 return [[a[0]+dx*u,a[1]+dz*u],[a[0]+dx*v,a[1]+dz*v]];
}
