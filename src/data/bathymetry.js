// The data pack stores a depth below the source water datum, not a water elevation.
// A sample from a gridded survey compilation is not a point sounding or a forecast.
import {inflate} from './pack.js';

export function sampleDepthGrid(g,lat,lon){
 if(!Number.isFinite(lat+lon))return null;
 const wrap=i=>g.wrap?((i%g.w)+g.w)%g.w:i;
 if(lat>g.north||lat<g.north-g.h*g.dy||(!g.wrap&&(lon<g.west||lon>g.west+g.w*g.dx)))return null;
 if(g.wrap)lon=((lon-g.west)%360+360)%360+g.west;
 const px=(lon-g.west)/g.dx-.5,py=(g.north-lat)/g.dy-.5;
 const i=Math.floor(px),j=Math.floor(py),u=px-i,v=py-j;
 const at=(x,y)=>{
  x=wrap(x);
  return x>=0&&x<g.w&&y>=0&&y<g.h?g.depths[y*g.w+x]:0;
 };
 // Don't pull a water sample across a shoreline or a no-data boundary.
 if(!at(Math.round(px),Math.round(py)))return null;
 const a=at(i,j),b=at(i+1,j),c=at(i,j+1),d=at(i+1,j+1);
 const wa=a?(1-u)*(1-v):0,wb=b?u*(1-v):0,wc=c?(1-u)*v:0,wd=d?u*v:0;
 const total=a*wa+b*wb+c*wc+d*wd, weight=wa+wb+wc+wd;
 return weight>0?Math.round(total/weight*g.scale*100)/100:null;
}

export class Bathymetry {
 constructor(grids=[]){this.grids=grids;this.ocean=grids.filter(g=>g.type==='sea');this.inland=grids.filter(g=>g.type!=='sea');}
 _pick(grids,lat,lon,type){
  for(const grid of grids){
   if(type&&grid.type!==type)continue;
   const depth=sampleDepthGrid(grid,lat,lon);
   if(depth!=null)return {id:grid.id,depth,source:grid.source,label:grid.label,type:grid.type,local:!grid.wrap};
  }
  return null;
 }
 sea(lat,lon){return this._pick(this.ocean,lat,lon);}
 fresh(lat,lon,type){return this._pick(this.inland,lat,lon,type);}
}
export async function loadBathymetry(entries=globalThis.__MERIDIAN_DEPTH__??[]){
 const grids=await Promise.all(entries.map(async g=>{
  const bytes=Uint8Array.from(atob(g.data),c=>c.charCodeAt(0));
  const raw=await inflate(bytes);
  if(raw.length!==2*g.w*g.h)throw Error('Invalid depth grid '+g.id);
  const binary=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),depths=new Uint16Array(g.w*g.h);
  for(let y=0,k=0;y<g.h;y++){
   let last=0;
   for(let x=0;x<g.w;x++,k++){
    last+=binary.getInt16(k*2,true);depths[k]=last;
   }
  }
  const {data,...meta}=g;
  return {...meta,depths};
 }));
 return new Bathymetry(grids);
}
