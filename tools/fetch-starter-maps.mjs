import ruralCorridors from '../src/data/rural-corridors.json' with { type: 'json' };
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { lon2tx, lat2ty } from '../src/core/tiles.js';

const feed = 'https://tiles.openfreemap.org/planet';
const cities = [['Chicago',41.8781,-87.6298],['Los Angeles',34.0522,-118.2437]];
const curl = (url) => execFileSync('curl', ['-fsSL','--compressed','--max-time','20',url], {maxBuffer:2*1024*1024});
const { tiles:[template], attribution } = JSON.parse(curl(feed));
if (!template.startsWith(feed + '/')) throw Error('Unexpected vector tile host');
const wanted = new Set();
for (const [,lat,lon] of cities) {
  for (const [kind,z,radius] of [['vector',14,1],['vector',12,0],['vector',10,0],['terrain',12,0],['terrain',9,0]]) {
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
const entries = [...wanted].sort();
let total = 0;
for(const key of entries) {
  const [kind,z,x,y] = key.split('/');
  const ext=kind==='vector'?'pbf':'png';
  const url=kind==='vector' ? template.replace('{z}',z).replace('{x}',x).replace('{y}',y) : `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const data=curl(url);
  if(data.length<8 || (kind==='terrain' && data.readUInt32BE(0)!==0x89504e47)) throw Error('Invalid tile '+key);
  total += data.length;
  if(total>8*1024*1024) throw Error('Starter pack exceeds the 8 MiB budget');
  const out=`data/starter-map/${key}.${ext}`;
  mkdirSync(dirname(out),{recursive:true});
  writeFileSync(out,data);
}
writeFileSync('data/starter-map/manifest.json',JSON.stringify({cities:cities.map(([name])=>name),ruralCorridors:ruralCorridors.map(c=>c.name),template,attribution,downloaded:new Date().toISOString(),entries,bytes:total},null,2)+'\n');
console.log(`${entries.length} tiles, ${total} bytes`);
