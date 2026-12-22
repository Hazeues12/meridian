import linzMurchison from '../src/data/local/linz-murchison.json' with {type:'json'};
import cities from '../src/data/offline-cities.json' with {type:'json'};
import ruralCorridors from '../src/data/rural-corridors.json' with { type: 'json' };
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { lon2tx, lat2ty } from '../src/core/tiles.js';

const feed = 'https://tiles.openfreemap.org/planet';
const curl = (url) => execFileSync('curl', ['-fsSL','--compressed','--max-time','20',url], {maxBuffer:2*1024*1024});
const manifestPath='data/starter-map/manifest.json';
const old=existsSync(manifestPath)?JSON.parse(readFileSync(manifestPath)):null;
const {template,attribution} = old || (()=>{const {tiles:[template],attribution}=JSON.parse(curl(feed));return {template,attribution};})();
if (!template.startsWith(feed + '/')) throw Error('Unexpected vector tile host');
const wanted = new Set(Object.keys(linzMurchison).map(key=>'vector/14/'+key));
for (const {lat,lon,radius:detail} of cities) {
  for (const [kind,z,radius] of [['vector',14,detail],...(detail?[['vector',12,0],['vector',10,0]]:[]),['terrain',12,0],['terrain',9,0]]) {
    const x=lon2tx(lon,z), y=lat2ty(lat,z);
    for(let a=x-radius;a<=x+radius;a++) for(let b=y-radius;b<=y+radius;b++) wanted.add([kind,z,a,b].join('/'));
  }
}
for (const c of ruralCorridors) for (const key of c.tiles) {
  wanted.add('vector/14/' + key);
  const [x,y] = key.split('/').map(Number);
  for (const z of [12,9]) wanted.add(['terrain',z,x>>(14-z),y>>(14-z)].join('/'));
  for (const z of [12,10,6]) wanted.add(['vector',z,x>>(14-z),y>>(14-z)].join('/'));
}
wanted.add(`vector/14/${lon2tx(-123.19,14)}/${lat2ty(46.1825,14)}`); // NOAA Columbia river dive waypoint
wanted.add(`terrain/12/${lon2tx(-87.62436,12)}/${lat2ty(41.88886,12)}`); // DuSable Bridge and lower Riverwalk, east of Chicago city-center tile
// Every detailed road/building tile needs matching fine ground and an overview
// parent, including individually added landmarks and coastal routes.
for(const key of [...wanted]){
 const [kind,z,x,y]=key.split('/');
 if(kind!=='vector'||Number(z)!==14)continue;
 for(const zoom of [12,9])wanted.add(`terrain/${zoom}/${Number(x)>>(14-zoom)}/${Number(y)>>(14-zoom)}`);
}
const entries = [...wanted].sort();
let total = 0;
for(const key of entries) {
  const [kind,z,x,y] = key.split('/');
  const ext=kind==='vector'?'pbf':'png';
  const url=kind==='vector' ? template.replace('{z}',z).replace('{x}',x).replace('{y}',y) : `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const out=`data/starter-map/${key}.${ext}`;
  const data=existsSync(out)?readFileSync(out):curl(url);
  if(data.length<8 || (kind==='terrain' && data.readUInt32BE(0)!==0x89504e47)) throw Error('Invalid tile '+key);
  total += data.length;
  if(total>13*1024*1024) throw Error('Starter pack exceeds the 13 MiB budget');
  mkdirSync(dirname(out),{recursive:true});
  writeFileSync(out,data);
}
writeFileSync('data/starter-map/manifest.json',JSON.stringify({cities:cities.map(c=>c.name),ruralCorridors:ruralCorridors.map(c=>c.name),template,attribution,downloaded:new Date().toISOString(),entries,bytes:total},null,2)+'\n');
console.log(`${entries.length} tiles, ${total} bytes`);
