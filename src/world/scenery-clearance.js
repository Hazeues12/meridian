// Exact road-corridor checks for foliage and other inferred scenery.
// A per-geometry spatial grid avoids scanning every street for every tree.
import {roadHalfWidth} from '../data/world-traffic.js';
const SIZE=32,cache=new WeakMap();
const key=(x,z)=>x+','+z;
const width=(a,p)=>a.r_class[p]===8?1.4:a.r_class[p]===10?6:roadHalfWidth(a.r_class[p],a.r_lanes?.[p]??0,a.r_form?.[p]??0,!!a.r_dir?.[p]);
export function sceneryRoadIndex(a){
 if(!a?.r_v||!a.r_vstart)return null;
 // A successful road enrichment replaces r_v even if the surrounding
 // tile object is reused. Key on geometry, not the tile wrapper.
 let old=cache.get(a.r_v);if(old&&old.lanes===a.r_lanes&&old.forms===a.r_form&&old.classes===a.r_class)return old;
 const grid=new Map(),list=[];
 for(let p=0;p<a.r_class.length;p++){
  const c=a.r_class[p];if(c<1||c>10)continue;
  for(let v=a.r_vstart[p];v<a.r_vstart[p+1]-1;v++){
   const x=a.r_v[2*v],z=a.r_v[2*v+1],dx=a.r_v[2*v+2]-x,dz=a.r_v[2*v+3]-z,L=Math.hypot(dx,dz);
   if(L<.045||!Number.isFinite(L))continue;
   const item={x,z,dx,dz,L,p,w:width(a,p)};list.push(item);
   const n=Math.max(1,Math.ceil(L/(SIZE*.48))),seen=new Set();
   for(let i=0;i<=n;i++){const k=key(Math.floor((x+dx*i/n)/SIZE),Math.floor((z+dz*i/n)/SIZE));if(seen.has(k))continue;seen.add(k);const arr=grid.get(k);if(arr)arr.push(item);else grid.set(k,[item]);}
  }
 }
 old={grid,list,lanes:a.r_lanes,forms:a.r_form,classes:a.r_class};cache.set(a.r_v,old);return old;
}
export function roadBlocksScenery(index,x,z,r=0){
 if(!index)return false;
 const i=Math.floor(x/SIZE),j=Math.floor(z/SIZE),span=Math.ceil((24+Math.max(0,r))/SIZE);
 for(let a=i-span;a<=i+span;a++)for(let b=j-span;b<=j+span;b++)for(const o of index.grid.get(key(a,b))??[]){
  const t=Math.max(0,Math.min(1,((x-o.x)*o.dx+(z-o.z)*o.dz)/(o.L*o.L)));
  if(Math.hypot(x-o.x-o.dx*t,z-o.z-o.dz*t)<o.w+r)return true;
 }
 return false;
}
export function sceneryRoadClear(recs,x,z,r=.7){
 for(const rec of recs){const b=rec.b;
  if(b&&(x<b.x0-16-r||x>b.x1+16+r||z<b.z0-16-r||z>b.z1+16+r))continue;
  if(roadBlocksScenery(sceneryRoadIndex(rec.tile?.arrays??rec.a),x,z,r))return false;
 }return true;
}
// Spatial queries use actual volume, not a bounding rectangle. Check trunk
// and a small portion of the crown so trees do not grow through walls.
export function buildingClearForTree(B,x,y,z,h,small=false,clump=1){
 const r=small?Math.min(.7,h*.36):Math.min(8,Math.min(2.1,h*.20)*clump);
 for(const dy of [.25,Math.min(h*.43,1.6),h*.58,h*.82]){
  if(B.containsAt(x,y+dy,z)>=0)return false;
  for(const [dx,dz] of [[r,0],[-r,0],[0,r],[0,-r]])if(B.containsAt(x+dx,y+dy,z+dz)>=0)return false;
 }return true;
}
// Stable data-change key for stationary players; road refresh and building
// supplements must invalidate a vegetation placement pass.
export function sceneryMapKey(recs){
 return recs.map(r=>[r.key,r.tile?.arrays?.r_v?.length??0,r.roadDetail?1:0,r.blk?.n??0,r.extra?.blk?.n??0,r.est?.blk?.n??0].join('/')).sort().join('|');
}

// Offline fallback: only place distant vegetation where an actual mapped
// wood/park/landcover polygon exists. Preserve polygon holes rather than
// filling a lake or courtyard with guessed trees.
const coverCache=new WeakMap();
function insideRing(v,a,b,x,z){
 let inside=false;for(let i=a,j=b-1;i<b;j=i++){
  const ax=v[2*i],az=v[2*i+1],bx=v[2*j],bz=v[2*j+1];
  if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
 }return inside;
}
function coverIndex(a){
 if(!a?.p_v||!a.p_cls||!a.p_poly||!a.p_ring)return [];
 const prior=coverCache.get(a.p_v);if(prior)return prior;
 const rows=[];for(let p=0;p<a.p_cls.length;p++){
  const first=a.p_poly[p],last=a.p_poly[p+1],lo=a.p_ring[first],hi=a.p_ring[first+1];
  if(hi-lo<3)continue;let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(let i=lo;i<hi;i++){const x=a.p_v[2*i],z=a.p_v[2*i+1];x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
  // Explicit wood, grass, crop, sand outrank the broad park polygon.
  const c=a.p_cls[p],rank=c===2?4:c===1||c===3||c===4?3:1;
  rows.push({a,first,last,lo,hi,x0,x1,z0,z1,c:({0:5,1:3,2:1,3:7,4:4})[c]??0,rank});
 }
 rows.sort((a,b)=>b.rank-a.rank);coverCache.set(a.p_v,rows);return rows;
}
export function mappedSceneryCover(recs,x,z){
 let best=0,rank=0;
 for(const r of recs){
  const b=r.b;if(b&&(x<b.x0||x>b.x1||z<b.z0||z>b.z1))continue;
  for(const q of coverIndex(r.tile?.arrays??r.a)){
   if(q.rank<=rank||!q.c||x<q.x0||x>q.x1||z<q.z0||z>q.z1||!insideRing(q.a.p_v,q.lo,q.hi,x,z))continue;
   let hole=false;for(let k=q.first+1;k<q.last;k++)if(insideRing(q.a.p_v,q.a.p_ring[k],q.a.p_ring[k+1],x,z)){hole=true;break;}
   if(!hole){best=q.c;rank=q.rank;}
  }
 }return best;
}
