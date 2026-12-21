// Project vector geometry onto the same diagonal as the close terrain mesh.
// Ground intersections are clipped before height projection: a road or park
// triangle cannot bridge over a slope or cut underneath a ridge.
export const ROAD_DRAW_ORDER=[8,9,7,6,5,4,3,2,1,10];
export const roadLift=c=>.034+.012*ROAD_DRAW_ORDER.indexOf(c);

const lerp=(a,b,t)=>a+(b-a)*t;
export function planarGround(step,ground){
 const data=new Map();
 function sample(i,j){const k=i+','+j;if(!data.has(k))data.set(k,ground(i*step,j*step));return data.get(k);}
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
export function rectClip(poly,x0,z0,x1,z1){
 return clip(clip(clip(clip(poly,x=>x-x0),x=>x1-x),(_,z)=>z-z0),(_,z)=>z1-z);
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
 const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
 const x0=Math.floor(Math.min(...xs)/step),x1=Math.ceil(Math.max(...xs)/step);
 const z0=Math.floor(Math.min(...zs)/step),z1=Math.ceil(Math.max(...zs)/step);
 for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
  const a=i*step,b=j*step,p=rectClip(poly,a,b,a+step,b+step);
  if(p.length<3)continue;
  const d=a+b+step;
  fan(clip(p,(x,z)=>d-x-z),out);fan(clip(p,(x,z)=>x+z-d),out);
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
