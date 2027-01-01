// Only suppress a mapped footprint actually replaced by a landmark model.
// Convex model-part outlines clip triangulated real map footprints (including
// courtyard holes). Nearby unrelated streets and buildings are untouched.
import earcut from 'earcut';
import {signedArea} from '../data/building-rings.js';
const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const polyArea=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+p.length-1)%p.length];return s+b[0]*a[1]-a[0]*b[1];},0))/2;
function clip(poly,ring){
 const ccw=ring.reduce((s,a,i)=>{const b=ring[(i+1)%ring.length];return s+a[0]*b[1]-b[0]*a[1];},0)>0?1:-1;
 let out=poly;
 for(let i=0;i<ring.length&&out.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length],input=out;out=[];
  let p=input.at(-1),d=cross(a,b,p)*ccw;
  for(const q of input){
   const e=cross(a,b,q)*ccw;
   if((d>=-1e-7)!==(e>=-1e-7)){const t=d/(d-e);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}
   if(e>=-1e-7)out.push(q);p=q;d=e;
  }
 }return out;
}
function bounds(r){return r.reduce((b,[x,z])=>[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)],[Infinity,Infinity,-Infinity,-Infinity]);}
export function landmarkSite(L,x,z,ground,footprint){
 const base=ground(x,z),parts=L.parts.map(p=>{
  const r=footprint(p).map(([a,b])=>[a+x,b+z]),y=L.own?ground(x+p.x,z+p.z):base;
  const ix=earcut(r.flat(),null,2),triangles=[];for(let i=0;i<ix.length;i+=3)triangles.push([r[ix[i]],r[ix[i+1]],r[ix[i+2]]]);
  return {triangles,b:bounds(r),r,lo:y+p.y0,hi:y+p.y1};
 });
 const all=parts.map(p=>p.b),box=(Math.max(...all.map(b=>b[2]))-Math.min(...all.map(b=>b[0])))*(Math.max(...all.map(b=>b[3]))-Math.min(...all.map(b=>b[1])));
 return {parts,box,all:[Math.min(...all.map(b=>b[0])),Math.min(...all.map(b=>b[1])),Math.max(...all.map(b=>b[2])),Math.max(...all.map(b=>b[3]))],R:Math.max(1,...parts.flatMap(p=>p.r.map(([a,b])=>Math.hypot(a-x,b-z))))};
}
export function replacesFootprint(I,i,site){
 if(!I.valid[i]||!I.alive[i])return false;
 const b=I.bb.subarray(i*4,i*4+4);
 // The map's own drawing of the same monument: its middle stands inside the model and it is no bigger. (A mall or a square under a tower is bigger, and stays.)
 const mx=(b[0]+b[2])/2,mz=(b[1]+b[3])/2;
 const size=(b[2]-b[0])*(b[3]-b[1]),all=site.all;
 if(all&&size>.5*site.box&&size<1.7*site.box&&Math.hypot(mx-(all[0]+all[2])/2,mz-(all[1]+all[3])/2)<.14*Math.sqrt(site.box))return true; // a ring or a court: its middle is empty, but it is the same outline
 if(size<1.7*site.box&&site.parts.some(p=>mx>p.b[0]&&mx<p.b[2]&&mz>p.b[1]&&mz<p.b[3]&&p.lo<I.top[i]+2&&p.hi>I.bot[i]-12))return true; // not what merely stands under an overhanging part
 const o=I.vo[i],n=I.vn[i],over=[];const low=I.bot[i],high=I.top[i],height=high-low;
 for(const p of site.parts){
  if(b[2]<=p.b[0]||b[0]>=p.b[2]||b[3]<=p.b[1]||b[1]>=p.b[3])continue;
  if(Math.min(high,p.hi)-Math.max(low,p.lo)<Math.min(2,Math.max(.4,height*.25)))continue;
  over.push(p);
 }
 if(!over.length||n<3)return false;
 const flat=Array.from(I.xz.subarray(o*2,(o+n)*2)),holes=[];
 let A=Math.abs(signedArea(flat));for(const r of I.courtyards?.get(i)??[]){holes.push(flat.length/2);flat.push(...r);A-=Math.abs(signedArea(r));}
 if(!(A>1))return false;
 const tris=earcut(flat,holes,2);
 for(const p of over){
  let a=0;for(let t=0;t<tris.length;t+=3){const tri=Array.from(tris.slice(t,t+3),v=>[flat[v*2],flat[v*2+1]]);for(const q of p.triangles)a+=polyArea(clip(tri,q));}
  // A small sliver, adjacent building or roof over an open courtyard is not a duplicate.
  if(a/A>=.65)return true;
 }return false;
}
