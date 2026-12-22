import {archRecords} from './building-architecture.js';
import {holeRecords,holeArrays} from './building-rings.js';
// Choose the actual nearby mapped footprints first, with a strict vertex and
// building budget. Do not spawn a building around the current player.
export function pickDetails(tile,x,z,limit,vertexLimit=limit*12) {
 const a=tile.arrays, n=a.b_n.length;
 const candidates=[],holes=holeRecords(a),architecture=archRecords(a);
 for(let i=0,j=0;i<n;i++){
  let ex=a.b_anchor[2*i],ez=a.b_anchor[2*i+1],l=ex,r=ex,t=ez,b=ez;
  const v=a.b_n[i]*2;
  for(let k=j;k<j+v;k+=2){ex+=a.b_v[k];ez+=a.b_v[k+1];l=Math.min(l,ex);r=Math.max(r,ex);t=Math.min(t,ez);b=Math.max(b,ez);}
  const dx=Math.max(l*.1-x,0,x-r*.1),dz=Math.max(t*.1-z,0,z-b*.1);
  if(dx>8||dz>8)candidates.push({i,j,v,d:Math.hypot(dx,dz)});
  j+=v;
 }
 candidates.sort((u,v)=>u.d-v.d||u.i-v.i);
 const ids=[],anchor=[],h=[],minh=[],col=[],count=[],verts=[],keys=[],owner=[],holeN=[],holeV=[],arch=[];let used=0;
 for(const {i,j,v} of candidates){
  if(count.length>=limit)break;
  const rings=holes.get(i)??[],cost=v/2+rings.reduce((n,r)=>n+r.length/2,0);
  if(used+cost>vertexLimit)continue;used+=cost;
  for(const r of rings){owner.push(count.length);holeN.push(r.length/2);holeV.push(...r);}
  if(architecture.has(i))arch.push(count.length,...architecture.get(i));
  ids.push(a.b_id?.[i]??0);
  anchor.push(a.b_anchor[2*i],a.b_anchor[2*i+1]);h.push(a.b_h[i]);minh.push(a.b_minh[i]);col.push(a.b_col[i]);count.push(a.b_n[i]);
  for(let k=j;k<j+v;k++)verts.push(a.b_v[k]);
  keys.push(tile.keys[i]);
 }
 return {...tile,keys,arrays:{...a,b_id:Float64Array.from(ids),b_anchor:Int32Array.from(anchor),b_h:Uint16Array.from(h),b_minh:Uint16Array.from(minh),b_col:Uint32Array.from(col),b_n:Uint8Array.from(count),b_v:Int16Array.from(verts),...holeArrays(owner,holeN,holeV),b_arch:Uint32Array.from(arch)},stats:{...tile.stats,buildings:count.length}};
}
