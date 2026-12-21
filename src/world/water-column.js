// Existing ocean bathymetry plus playable water columns inside mapped polygons.
// Inland heights/depths are gameplay estimates until a surveyed bed is available.
import { WATER, nearestFlow } from '../data/water-types.js';

const cols=new WeakMap();
const KIND={1:'sea',2:'river',3:'lake',4:'pond'};
const DEPTH={sea:4,river:3.4,lake:5.5,pond:1.35};
export const INLAND_DIVE_SITES=[
 {id:'baikal',name:'Lake Baikal · deep basin',lat:53,lon:108},
 {id:'columbia',name:'Columbia River · surveyed channel',lat:46.1825,lon:-123.19},
 {id:'hudson',name:'Hudson River · surveyed bed',lat:40.722,lon:-74.017},
 {id:'thames',name:'Thames · murky river',lat:51.506,lon:-.122},
 {id:'michigan',name:'Lake Michigan · shallows',lat:41.8829,lon:-87.602},
];

function rings(a){
 if(!a.w_poly||!a.w_v)return [];
 if(cols.has(a))return cols.get(a);
 const out=[];
 for(let p=0;p<a.w_poly.length-1;p++){
  const r=a.w_poly[p],end=a.w_ring[r+1];
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(let j=a.w_ring[r];j<end;j++){
   const x=a.w_v[j*2],z=a.w_v[j*2+1];
   x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);
  }
  out.push({p,r,x0,z0,x1,z1});
 }
 cols.set(a,out);return out;
}
function inside(a,r,x,z){
 const start=a.w_ring[r],end=a.w_ring[r+1];let hit=false;
 for(let i=start,j=end-1;i<end;j=i++){
  const ax=a.w_v[2*i],az=a.w_v[2*i+1],bx=a.w_v[2*j],bz=a.w_v[2*j+1];
  if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)hit=!hit;
 }
 return hit;
}
function shoreDistance(a,r,x,z,b,closest) {
 const start=a.w_ring[r],end=a.w_ring[r+1];
 for(let i=start,j=end-1;i<end;j=i++){
  const ax=a.w_v[j*2],az=a.w_v[j*2+1],bx=a.w_v[i*2],bz=a.w_v[i*2+1];
  // Vector tile clipping edges aren't real banks.
  if(b&&((Math.abs(ax-b.x0)<1&&Math.abs(bx-b.x0)<1)||(Math.abs(ax-b.x1)<1&&Math.abs(bx-b.x1)<1)||
         (Math.abs(az-b.z0)<1&&Math.abs(bz-b.z0)<1)||(Math.abs(az-b.z1)<1&&Math.abs(bz-b.z1)<1)))continue;
  if(x<Math.min(ax,bx)-10||x>Math.max(ax,bx)+10||z<Math.min(az,bz)-10||z>Math.max(az,bz)+10)continue;
  const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
  closest=Math.min(closest,(x-ax-t*dx)**2+(z-az-t*dz)**2);
 }
 return closest;
}
export function mappedColumn(records,x,z,groundAt,legacy){
 for(const {tile:{arrays:a},b} of records){
  for(const {p,r,x0,z0,x1,z1} of rings(a)){
   if(x<x0||z<z0||x>x1||z>z1||!inside(a,r,x,z))continue;
   let hole=false;
   for(let h=r+1;h<a.w_poly[p+1];h++)if(inside(a,h,x,z)){hole=true;break;}
   if(hole)continue;
   const cls=a.w_cls?.[p]||legacy?.(x,z)?.type||WATER.LAKE;
   const type=KIND[cls];if(!type)continue;
   const surface=type==='sea'?0:groundAt(x,z)+.19;
   let edge=100;
   for(let h=r;h<a.w_poly[p+1];h++)edge=shoreDistance(a,h,x,z,b,edge);
   const depth=Math.min(DEPTH[type]+Math.sin(x*.09)*Math.cos(z*.10)*.22,.39+Math.sqrt(edge)*.72);
   const bed=surface-depth;
   return {type,surface,bed,estimated:true,flow:type==='river'?nearestFlow(a.w_line,x,z):null};
  }
 }
 return null;
}
export function waterColumn(env,x,z){
 if(env.waterColumn)return env.waterColumn(x,z);
 const bed=env.oceanBed?.(x,z);
 return bed==null?null:{surface:0,bed,type:'sea'};
}
export const immersed=(w,y,epsilon=.05)=>!!w&&y<w.surface-epsilon;
