// Optional hosted regional street and actual building-footprint starter pack.
// Attribution: OpenStreetMap (ODbL) via OpenFreeMap, AWS Terrain Tiles,
// Overture building theme (ODbL / source attribution in Overture metadata).
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {PNG} from 'pngjs';
import {PMTiles} from 'pmtiles';
import {decodeTile} from '../src/data/tiledecode.js';
import {auditCorridor} from './road-corridor.mjs';
import {ElevationStream,decodeTerrarium} from '../src/world/elevation.js';
import sa from '../src/data/local/south-africa-arrivals.json' with {type:'json'};
const provider='https://tiles.openfreemap.org/planet', ovBase='https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/';
const curl=(url,args=[])=>execFileSync('curl',['-fsSL','--compressed','--max-time','18',...args,url],{maxBuffer:4*1024*1024});
const file=k=>k+(k.startsWith('terrain/')?'.png':'.pbf');
export async function bakeSouthAfricaStarters(out,base,{local=process.env.MERIDIAN_SA_TILE_CACHE}={}){
 const entries=new Set(base.entries),sources={},failures=[],raw=new Map(),extra={},wanted=new Set();
 for(const key of [...sa.corridorTiles,...sa.cityTiles]){
  const [x,y]=key.split('/').map(Number);wanted.add('vector/14/'+key);
  for(const z of [12,9])wanted.add(['terrain',z,x>>(14-z),y>>(14-z)].join('/'));
 }
 let template='https://tiles.openfreemap.org/planet/20261220_080001_pt/{z}/{x}/{y}.pbf',release='2026-12-16.0';
 if(!local)try{const current=JSON.parse(curl(provider)).tiles?.[0];if(current?.startsWith(provider+'/'))template=current;}catch{}
 let ov;
 if(!local){
  const releases=[release];try{const latest=JSON.parse(curl('https://stac.overturemaps.org/catalog.json')).latest;if(latest&&/^\d{4}-\d{2}-\d{2}\.\d+$/.test(latest)&&latest!==release)releases.push(latest);}catch{}
  for(const rel of releases){
   const u=ovBase+rel+'/buildings.pmtiles';
   const s={getKey:()=>u,getBytes:async(o,l)=>{const b=curl(u+'?range='+o+'-'+l,['-H','Range: bytes='+o+'-'+(o+l-1)]);return {data:b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};}};
   try{const p=new PMTiles(s);await p.getHeader();ov=p;release=rel;break;}catch{}
  }
 }
 let bytes=0;
 const put=(k,b,source)=>{if(b.length>3*1024*1024||bytes+b.length>7*1024*1024)throw Error('South Africa pack cap');raw.set(k,b);if(entries.has(k))return;const p=join(out,file(k));mkdirSync(dirname(p),{recursive:true});writeFileSync(p,b);entries.add(k);sources[k]=source;bytes+=b.length;};
 for(const k of wanted){
  try{const [kind,z,x,y]=k.split('/'),url=kind==='vector'?template.replace('{z}',z).replace('{x}',x).replace('{y}',y):'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+x+'/'+y+'.png';
   const b=entries.has(k)?readFileSync(join(out,file(k))):local?readFileSync(join(local,file(k))):curl(url);
   if(kind==='terrain'){const png=PNG.sync.read(b);if(png.width!==256||png.height!==256)throw Error('Bad elevation dimensions');}
   else decodeTile(b,+x,+y,+z,{lat:sa.town.lat,lon:sa.town.lon});
   put(k,b,url);
  }catch(e){failures.push({key:k,reason:String(e.message).slice(0,120)});}
 }
 for(const key of sa.buildingTiles){
  const k='building/14/'+key;
  try{const [x,y]=key.split('/').map(Number),r=local?readFileSync(join(local,file(k))):Buffer.from((await ov?.getZxy(14,x,y))?.data??new ArrayBuffer(0));
   if(!r.length)throw Error('Missing Overture tile');
   const vec=raw.get('vector/14/'+key);if(!vec)throw Error('Missing base road tile');
   const point=x<9450?sa.town:sa.city,base=decodeTile(vec,x,y,14,point),rich=decodeTile(vec,x,y,14,point,{overture:r,onlyNew:true});
   if(!rich.stats.addedFromOverture)throw Error('No independent eligible buildings');
   extra[key]={base:base.stats.buildings,additional:rich.stats.addedFromOverture};put(k,r,ovBase+release+'/buildings.pmtiles');
  }catch(e){failures.push({key:k,reason:String(e.message).slice(0,120)});}
 }
 let corridor={status:'missing regional tile'};
 try{const elev=new ElevationStream();for(const [k,b] of raw)if(k.startsWith('terrain/'))elev.tiles.set(k.slice(8),{data:decodeTerrarium(PNG.sync.read(b).data)});
  const tiles=sa.corridorTiles.map(k=>{const [x,y]=k.split('/').map(Number);const data=raw.get('vector/14/'+k);if(!data)throw Error('Missing route tile');return {x,y,bytes:data};});
  corridor=auditCorridor(tiles,{origin:{lat:sa.localRoad[0],lon:sa.localRoad[1]},highway:sa.highway,town:sa.localRoad,sampleGround:(lat,lon)=>elev.sample(lat,lon)});
 }catch{}
 console.log('South Africa starter pack:',Object.keys(sources).length,'tiles',bytes,'bytes;',corridor.status,JSON.stringify(extra),failures.length,'failures');
 return {...base,entries:[...entries].sort(),bytes:base.bytes+bytes,southAfrica:{corridor,extra,sources,bytes,failures,release,attribution:'OpenStreetMap contributors via OpenFreeMap; AWS Terrain Tiles; Overture Maps Foundation building theme, ODbL 1.0'}};
}
