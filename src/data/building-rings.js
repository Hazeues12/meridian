import earcut,{deviation} from 'earcut';
// Sparse per-building courtyard rings, stored as absolute local decimetres.
// Older baked packs simply have no courtyard metadata.
export function holeRecords(a){
 const map=new Map();let off=0;
 for(let j=0;j<(a.b_hole_n?.length??0);j++){
  const n=a.b_hole_n[j],owner=a.b_hole_owner[j],end=off+2*n;
  if(n>=3&&owner<a.b_n.length&&end<=a.b_hole_v.length){
   if(!map.has(owner))map.set(owner,[]);
   map.get(owner).push(a.b_hole_v.subarray(off,end));
  }off=end;
 }
 return map;
}
export function holeArrays(owner,n,v){return {b_hole_owner:Uint32Array.from(owner),b_hole_n:Uint16Array.from(n),b_hole_v:Int32Array.from(v)};}
export function signedArea(r){let s=0;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)s+=r[j]*r[i+1]-r[i]*r[j+1];return s/2;}
export function ringContains(r,x,z){
 let inside=false;
 for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)if((r[i+1]>z)!==(r[j+1]>z)&&x<(r[j]-r[i])*(z-r[i+1])/(r[j+1]-r[i+1])+r[i])inside=!inside;
 return inside;
}

// Quantized vector data occasionally contains a hole touching an exterior edge,
 // or a degenerate ring. Keep valid holes; reject only rings that cannot produce
 // a roof with the correct area. Never generate corrupt triangles or phantom walls.
export function validCourtyards(outer,candidates){
 if(!candidates.length)return [];
 const valid=rs=>{
  const data=[...outer],offsets=[];
  for(const r of rs){offsets.push(data.length/2);data.push(...r);}
  const tri=earcut(data,offsets,2),err=deviation(data,offsets,2,tri);
  return tri.length>0&&Number.isFinite(err)&&err<.005;
 };
 if(valid(candidates))return candidates;
 const keep=[];for(const r of candidates)if(valid([...keep,r]))keep.push(r);
 return keep;
}
