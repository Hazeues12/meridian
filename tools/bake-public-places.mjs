// Hosted-only public destination index from actual staged vector tiles.
// No raw imagery, private address list, business directory, or launch precache.
import fs from 'node:fs';import {join} from 'node:path';import {VectorTile} from '@mapbox/vector-tile';import {PbfReader} from 'pbf';import {tileBounds} from '../src/core/tiles.js';import {Frame} from '../src/core/geo.js';import {publicPlace,selectPublicPlaces,publicPlaceNorm,publicPlaceShards} from '../src/data/public-places.js';
export function decodePublicTile(buf,x,y,z=14){
 const L=new VectorTile(new PbfReader(buf)).layers.poi;if(!L)return [];
 const B=tileBounds(x,y,z),f=new Frame((B.south+B.north)/2,(B.west+B.east)/2),rows=[];
 for(let i=0;i<L.length;i++){const ft=L.feature(i);if(ft.type!==1)continue;const p=publicPlace(ft.properties);if(!p)continue;const g=ft.toGeoJSON(x,y,z).geometry;if(g.type!=='Point')continue;
  const [lon,lat]=g.coordinates;if(lon<B.west||lon>=B.east||lat>B.north||lat<=B.south)continue;const q=f.toLocal(lat,lon);rows.push({...p,lat:+lat.toFixed(6),lon:+lon.toFixed(6),x:q.x,z:q.z,sourceRank:Number(ft.properties.rank)||999});
 }
 return selectPublicPlaces(rows).map(({x,z,sourceRank,...p})=>p);
}
export function bakePublicPlaces(starterDir,out,manifest){
 fs.mkdirSync(out,{recursive:true});const shards=Array.from({length:64},()=>[]),seen=new Set();let tiles=0;
 for(const k of manifest.entries){
  if(!k.startsWith('vector/14/'))continue;const [,,x,y]=k.split('/').map(Number),path=join(starterDir,k+'.pbf');if(!fs.existsSync(path))continue;
  try{for(const p of decodePublicTile(fs.readFileSync(path),x,y)){
   const key=publicPlaceNorm(p.nativeName)+'|'+p.kind+'|'+Math.round(p.lat*1e4)+'|'+Math.round(p.lon*1e4);
   if(seen.has(key))continue;seen.add(key);for(const h of publicPlaceShards(p))shards[h].push(p);
  }tiles++;}catch(e){console.warn('Could not index public places',k,String(e.message).slice(0,90));}
 }
 let bytes=0;
 for(let i=0;i<64;i++){const data=JSON.stringify(shards[i]);fs.writeFileSync(join(out,i+'.json'),data);bytes+=Buffer.byteLength(data);}
 const summary={tiles,publicPlaces:seen.size,shards:64,bytes,attribution:'OpenStreetMap contributors via OpenFreeMap (ODbL 1.0)',scope:'Named public destinations in bundled and reviewed arrival tiles, not the entire worldwide public-place inventory.'};
 fs.writeFileSync(join(out,'manifest.json'),JSON.stringify(summary,null,2)+'\n');console.log('Public destination index:',JSON.stringify(summary));return summary;
}
