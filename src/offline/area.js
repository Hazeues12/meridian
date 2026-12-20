import {lon2tx,lat2ty} from '../core/tiles.js';
import {worldTileKey,SAVED_MAP_AREAS} from '../data/world-tile-cache.js';
const TILEJSON='https://tiles.openfreemap.org/planet';
const MAX_ENTRY=512*1024, MAX_COUNT=120;
let busy=false;

export function areaTiles(lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85.05) throw Error('Detailed maps stop near the poles');
  const z=14, n=2**z, x=lon2tx(((lon+180)%360+360)%360-180,z), y=lat2ty(lat,z);
  const wanted=new Map();
  const add=(kind,zz,xx,yy)=>wanted.set(`${kind}/${zz}/${xx}/${yy}`,{kind,z:zz,x:xx,y:yy});
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const tx=(x+dx+n)%n,ty=y+dy;
    if(ty<0||ty>=n)continue;
    for(const zz of [14,12,10,6]) add('vector',zz,tx>>(14-zz),ty>>(14-zz));
    for(const zz of [12,9,6]) add('terrain',zz,tx>>(14-zz),ty>>(14-zz));
  }
  return [...wanted.values()];
}
export async function saveCurrentArea(lat,lon,base){
  if(busy)throw Error('Another area download is in progress');
  busy=true;
  try{
    const list=areaTiles(lat,lon),cache=await caches.open(SAVED_MAP_AREAS);
    const existing=await cache.keys(), have=new Set(existing.map(k=>k.url));
    const need=list.map(t=>({...t,key:worldTileKey(t.kind,t.z,t.x,t.y,base)})).filter(t=>t.key&&!have.has(t.key));
    if(existing.length+need.length>MAX_COUNT)throw Error('Offline area storage is full');
    if(!need.length) return {tiles:list.length,missing:0};
    const catalog=await fetch(TILEJSON,{signal:AbortSignal.timeout(10000)});
    if(!catalog.ok)throw Error('Map provider is unavailable');
    const {tiles:[template]}=await catalog.json();
    if(!template.startsWith(TILEJSON+'/'))throw Error('Unexpected map provider');
    let next=0, saved=0;
    await Promise.all(Array.from({length:3},async()=>{
      while(next<need.length){
        const t=need[next++];
        try {
          const url=t.kind==='vector'?template.replace('{z}',t.z).replace('{x}',t.x).replace('{y}',t.y):`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`;
          const r=await fetch(url,{signal:AbortSignal.timeout(12000)});
          if(!r.ok)continue;
          const data=await r.arrayBuffer();
          if(!data.byteLength||data.byteLength>MAX_ENTRY)continue;
          await cache.put(t.key,new Response(data,{headers:{'content-type':t.kind==='terrain'?'image/png':'application/x-protobuf'}}));
          saved++;
        } catch { /* UI reports partial rather than pretending it is whole. */ }
      }
    }));
    return {tiles:list.length,missing:need.length-saved};
  } finally {busy=false;}
}
