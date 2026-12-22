import {lon2tx,lat2ty} from '../core/tiles.js';
import {fetchStarterMap} from '../data/starter-map.js';
import {readCachedWorldTile,cachedTileResponse,worldTileKey,SAVED_MAP_AREAS,SAVED_BUILDING_AREAS,CACHE_PREFIX} from '../data/world-tile-cache.js';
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
    const list=areaTiles(lat,lon),result=await saveAreaTiles(list,base);
    // Extra building data is a bonus, not a reason to report a base-map download failed.
    const buildingTiles=await pinLoadedAreaBuildings(list,base).catch(()=>0);
    return {...result,buildingTiles};
  }finally{busy=false;}
}

// Copy supplemental tiles the game actually downloaded. No provider request,
 // no pretend offline coverage, and a separate cap from roads/elevation.
export async function pinLoadedAreaBuildings(list,base,storage=globalThis.caches,max=48) {
 const cache=await storage.open(SAVED_BUILDING_AREAS), recent=await storage.open(CACHE_PREFIX+'building');
 const keys=new Set((await cache.keys()).map(k=>k.url));
 let pinned=0;
 for(const t of list){
  if(t.kind!=='vector'||t.z!==14)continue;
  const key=worldTileKey('building',t.z,t.x,t.y,base);
  if(!key)continue;
  if(keys.has(key)){pinned++;continue;}
  if(keys.size>=max)continue;
  const copy=await recent.match(key);if(!copy?.ok)continue;
  const bytes=await copy.arrayBuffer();
  if(!bytes.byteLength||bytes.byteLength>768*1024)continue;
  await cache.put(key,new Response(bytes,{headers:{'content-type':'application/x-protobuf'}}));
  keys.add(key);pinned++;
 }
 return pinned;
}

export async function saveAreaTiles(list,base,{storage=globalThis.caches,request=globalThis.fetch,starter=fetchStarterMap}={}){
  const cache=await storage.open(SAVED_MAP_AREAS);
  const existing=await cache.keys(), have=new Set(existing.map(k=>k.url));
  const need=list.map(t=>({...t,key:worldTileKey(t.kind,t.z,t.x,t.y,base)})).filter(t=>t.key&&!have.has(t.key));
  if(existing.length+need.length>MAX_COUNT)throw Error('Offline area storage is full');
  if(!need.length)return {tiles:list.length,missing:0};
  let catalogPromise;
  const vectorTemplate=()=>catalogPromise??=(async()=>{
    const catalog=await request(TILEJSON,{signal:AbortSignal.timeout(10000)});
    if(!catalog.ok)throw Error('Map provider is unavailable');
    const {tiles:[template]}=await catalog.json();
    if(!template.startsWith(TILEJSON+'/'))throw Error('Unexpected map provider');
    return template;
  })();
  let next=0, saved=0;
  await Promise.all(Array.from({length:3},async()=>{
    while(next<need.length){
      const t=need[next++];
      try{
        let r=await starter(t.kind,t.z,t.x,t.y,base) ?? await readCachedWorldTile(t.kind,t.z,t.x,t.y,base,storage);
        if(!r){
          const url=t.kind==='vector'?(await vectorTemplate()).replace('{z}',t.z).replace('{x}',t.x).replace('{y}',t.y):`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`;
          r=await request(url,{signal:AbortSignal.timeout(12000)});
        }
        if(!r.ok)continue;
        const data=await r.arrayBuffer();
        const packed=await cachedTileResponse(t.kind,data,t.kind==='terrain'?'image/png':'application/x-protobuf',MAX_ENTRY);
        if(!packed)continue;
        await cache.put(t.key,packed);
        saved++;
      }catch{ /* Count failures; a vector outage must not discard elevation. */ }
    }
  }));
  return {tiles:list.length,missing:need.length-saved};
}
