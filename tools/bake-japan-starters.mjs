// Japan's hosted arrival tiles are created at publish time, not requested
// from a third party when a player arrives. Public source, no API key.
// An offline single-file build remains independent of all these downloads.
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {PNG} from 'pngjs';
import {decodeTile} from '../src/data/tiledecode.js';
import {lon2tx,lat2ty} from '../src/core/tiles.js';
import arrivals from '../src/data/japan-arrivals.json' with {type:'json'};
const run=promisify(execFile);
const provider='https://tiles.openfreemap.org/planet';
async function download(url){
 if(!url.startsWith(provider+'/')&&!url.startsWith('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'))throw Error('Unexpected map host');
 return (await run('curl',['-fsSL','--compressed','--retry','1','--retry-delay','1','--max-time','20',url],{encoding:'buffer',maxBuffer:5*1024*1024})).stdout;
}
export async function bakeJapanStarters(out,baseManifest,{local=process.env.MERIDIAN_JAPAN_DIR}={}){
 const items=new Map(),entries=new Set(baseManifest.entries);
 for(const a of arrivals){
  for(const [kind,z] of [['vector',14],['terrain',12],['terrain',9]]){
   const x=lon2tx(a.lon,z),y=lat2ty(a.lat,z),key=[kind,z,x,y].join('/');
   if(!entries.has(key))items.set(key,{kind,z,x,y,key,a});
  }
 }
 let current;
 async function currentTemplate(){
  current??=run('curl',['-fsSL','--max-time','20',provider],{encoding:'utf8'}).then(({stdout})=>JSON.parse(stdout).tiles[0]);
  return current;
 }
 let bytes=0;const sources={};const list=[...items.values()];
 let index=0;
 await Promise.all(Array.from({length:4},async()=>{
  while(index<list.length){
   const {kind,z,x,y,key,a}=list[index++],ext=kind==='vector'?'.pbf':'.png';
   const path=join(out,key+ext);
   const replace=tpl=>tpl.replace('{z}',z).replace('{x}',x).replace('{y}',y);
   let source=kind==='vector'?replace(baseManifest.template):`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
   let data;
   if(local)data=await readFile(join(local,key+ext));
   else try{data=await download(source);}catch(error){
    if(kind!=='vector')throw error;
    source=replace(await currentTemplate());data=await download(source);
   }
   if(kind==='vector'){
    const t=decodeTile(data,x,y,z,{lat:a.lat,lon:a.lon});
    if(!t.stats.roads||!t.stats.buildings)throw Error('Missing playable map data at '+a.name);
   }else{
    const p=PNG.sync.read(data);if(p.width!==256||p.height!==256)throw Error('Bad elevation tile '+key);
   }
   if(data.length>3*1024*1024)throw Error('Tile exceeds size budget '+key);
   await mkdir(dirname(path),{recursive:true});await writeFile(path,data);
   if(kind==='vector')sources[key]=source;
   bytes+=data.length;
  }
 }));
 if(bytes>8*1024*1024)throw Error('Japan starter pack exceeded its bounded size');
 console.log('Japan starter pack: '+list.length+' data tiles, '+bytes+' bytes, '+arrivals.length+' arrivals');
 return {...baseManifest,entries:[...baseManifest.entries,...items.keys()].sort(),bytes:baseManifest.bytes+bytes,
  japan:{arrivals:arrivals.map(a=>a.name),sources,bytes,attribution:'OpenStreetMap contributors via OpenFreeMap (ODbL); AWS Terrain Tiles'}};
}
