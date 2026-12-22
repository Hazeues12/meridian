// One checked arrival vector/terrain pair per world map entry and targeted
// settlement supplements. This is hosted only, never part of the launch
// service-worker precache or Claude's single-file download. Missing tiles
// retain the existing live-provider fallback; no invented data.
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {PNG} from 'pngjs';
import {decodeTile} from '../src/data/tiledecode.js';
import {lon2tx,lat2ty,wrapTileX} from '../src/core/tiles.js';
import arrivals from '../src/data/world-arrival-anchors.json' with {type:'json'};
const run=promisify(execFile),provider='https://tiles.openfreemap.org/planet',limit=90*1024*1024;
export async function bakeWorldStarters(out,base,{local=process.env.MERIDIAN_WORLD_TILE_CACHE}={}){
 const entries=new Set(base.entries),jobs=new Map(),results=new Map(),sources={};
 for(const a of arrivals){
  const x=wrapTileX(lon2tx(a.lon,14),14),y=lat2ty(a.lat,14);
  for(const [kind,z,tx,ty] of [['vector',14,x,y],['terrain',12,x>>2,y>>2],...(a.reviewed?[['terrain',9,x>>5,y>>5]]:[])]){
   const key=[kind,z,tx,ty].join('/');
   if(!entries.has(key)&&!jobs.has(key))jobs.set(key,{a,kind,z,x:tx,y:ty,key});
  }
 }
 let template='https://tiles.openfreemap.org/planet/20261220_080001_pt/{z}/{x}/{y}.pbf';
 if(!local)try{
  const {stdout}=await run('curl',['-fsSL','--max-time','16',provider],{encoding:'utf8'});const current=JSON.parse(stdout).tiles?.[0];
  if(current?.startsWith(provider+'/'))template=current;
 }catch{}
 let i=0,bytes=0;const records=[...jobs.values()],failures=[];
 await Promise.all(Array.from({length:5},async()=>{
  while(i<records.length){
   const {a,kind,z,x,y,key}=records[i++],ext=kind==='vector'?'.pbf':'.png';
   try{
    const source=kind==='vector'?template.replace('{z}',z).replace('{x}',x).replace('{y}',y):`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
    if(!source.startsWith(provider+'/')&&!source.startsWith('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'))throw Error('Unexpected provider');
    const data=local?await readFile(join(local,key.replaceAll('/','-')+ext)):
     (await run('curl',['-fsSL','--compressed','--max-time','20',source],{encoding:'buffer',maxBuffer:4*1024*1024})).stdout;
    if(data.length>3*1024*1024||bytes+data.length>limit)throw Error('Tile cap');
    if(kind==='vector'){const t=decodeTile(data,x,y,z,{lat:a.lat,lon:a.lon});results.set(key,{roads:t.stats.roads,buildings:t.stats.buildings});}
    else{const p=PNG.sync.read(data);if(p.width!==256||p.height!==256)throw Error('Bad terrain dimensions');results.set(key,{terrain:true});}
    bytes+=data.length;const path=join(out,key+ext);await mkdir(dirname(path),{recursive:true});await writeFile(path,data);
    entries.add(key);sources[key]=source;
   }catch(error){results.delete(key);failures.push({key,reason:String(error.message).slice(0,120)});}
  }
 }));
 // The inventory distinguishes an empty but valid tile from a failed fetch.
 const coverage=arrivals.map(a=>{const x=wrapTileX(lon2tx(a.lon,14),14),y=lat2ty(a.lat,14),v=`vector/14/${x}/${y}`,h=`terrain/12/${x>>2}/${y>>2}`;
  return {name:a.name,lat:a.lat,lon:a.lon,vector:v,terrain:h,ready:entries.has(v)&&entries.has(h),...(results.get(v)??{})};});
 const added=[...entries].filter(k=>!base.entries.includes(k));
 console.log('World arrival starter pack: '+coverage.filter(a=>a.ready).length+'/'+coverage.length+' locations, '+added.length+' tiles, '+bytes+' bytes; '+failures.length+' unavailable');
 return {...base,entries:[...entries].sort(),bytes:base.bytes+bytes,globalArrival:{coverage,added,bytes,sources,failures,attribution:'OpenStreetMap contributors via OpenFreeMap (ODbL); AWS Terrain Tiles'}};
}
