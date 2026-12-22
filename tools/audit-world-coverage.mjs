// One representative point per world.pack map entry. Use --tiles to check
// that current street/building and terrain bytes actually decode at each stop.
// This is a snapshot, not a survey, a route test, or a check of every town.
import fs from 'node:fs';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {feature} from 'topojson-client';
import world from 'world-atlas/countries-50m.json' with {type:'json'};
import {PNG} from 'pngjs';
import {readPack} from '../src/data/pack.js';
import {islandBoundaries} from '../src/data/local/island-boundaries-10m.js';
import {regionAt} from '../src/data/world-regions.js';
import {localPlaceRows} from '../src/data/local-places.js';
import {placeCorrections,correctCityAnchor} from '../src/data/place-corrections.js';
import {correctCountryAnchor} from "../src/data/country-anchors.js";
import {decodeTile} from '../src/data/tiledecode.js';
import {lon2tx,lat2ty,llToPixel,wrapTileX} from '../src/core/tiles.js';
import {wrapLon} from '../src/core/geo.js';
import {continuousPolygon,polygonContains} from '../src/core/map-rings.js';

const {header,arrays}=readPack(fs.readFileSync('data/world.pack'));
const features=new Map(feature(world,world.objects.countries).features.map(f=>[f.properties.name,f]));
const points=[...JSON.parse(fs.readFileSync('src/data/world-places.json')),...localPlaceRows]
 .map(([name,,country,lat,lon,pop])=>{
  const p=placeCorrections[country+'/'+name];
  return {name:p?.name??name,country,lat:p?.lat??lat,lon:p?.lon??lon,pop};
 });
const capitals=header.cities.filter(s=>s.capital).map(correctCityAnchor);
const inside=(polys,x,y)=>polys.some(p=>[x,x+360,x-360].some(lon=>polygonContains(p,lon,y)));
const area=ring=>Math.abs(ring.reduce((s,[x,y],i)=>{
 const [a,b]=ring[(i+1)%ring.length];return s+x*b-a*y;
},0));
const canon=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const listed=(c,p)=>canon(c.name)===canon(p.country);
const terrain=(lat,lon)=>{
 const g=header.land, x=Math.min(g.w-1,Math.max(0,Math.floor((lon+180)/g.d))),y=Math.min(g.h-1,Math.max(0,Math.floor((90-lat)/g.d)));
 return arrays.land[y*g.w+x]===1;
};
function fallback(polys,c){
 if(inside(polys,c.lon,c.lat))return c;
 // Scan interior cross-sections of the largest shape, avoiding bays and
 // neighboring enclaves. This is an audit point, not a named destination.
 const [outer,...holes]=[...polys].sort((a,b)=>area(b[0])-area(a[0]))[0];
 const south=Math.min(...outer.map(p=>p[1])),north=Math.max(...outer.map(p=>p[1]));
 let best=null;
 for(let m=1;m<34;m++){
  const y=south+(north-south)*m/34,cuts=[];
  for(const r of [outer,...holes])for(let i=1;i<r.length;i++){
   const [a,b]=r[i-1],[c,d]=r[i];
   if((b>y)!==(d>y))cuts.push(a+(y-b)*(c-a)/(d-b));
  }
  cuts.sort((a,b)=>a-b);
  for(let k=1;k<cuts.length;k+=2){
   const width=cuts[k]-cuts[k-1],x=(cuts[k]+cuts[k-1])/2;
   if(width>(best?.width??0)&&inside(polys,x,y))best={lat:y,lon:x,width};
  }
 }
 return best??c;
}
const rows=header.countries.map(c=>{
 const f=features.get(c.name);
 const polys=f?.geometry?(islandBoundaries[Number(f.id)]??(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates)).map(continuousPolygon):[];
 const ok=p=>inside(polys,p.lon,p.lat);
 const bounds=polys.reduce((a,p)=>p[0].reduce(([w,s,e,n],[x,y])=>[Math.min(w,x),Math.min(s,y),Math.max(e,x),Math.max(n,y)],a),[180,90,-180,-90]);
 const local=p=>p.lat>bounds[1]&&p.lat<bounds[3]&&[p.lon,p.lon-360,p.lon+360].some(x=>x>bounds[0]&&x<bounds[2])&&ok(p);
 const localPoints=points.filter(local);
 const p=capitals.find(p=>listed(c,p)&&local(p)) ??
  localPoints.sort((a,b)=>b.pop-a.pop)[0] ?? (polys.length?fallback(polys,correctCountryAnchor(c)):c);
 const anchor=p.country?p.name:'Unnamed interior sample';
 const r=regionAt(p.lat,wrapLon(p.lon));
 const label=canon(c.name)===canon(r.sourceName??r.country);
 return {entry:c.name,id:c.id??'',originalLat:c.lat,originalLon:c.lon,originalOnMap:ok(c),anchor,
  lat:+p.lat.toFixed(6),lon:+wrapLon(p.lon).toFixed(6),anchorOnMap:ok(p),searchableSample:!!p.country,
  nearestIndexedPlace:localPoints[0]?.name??'',overviewLand:terrain(p.lat,wrapLon(p.lon)),
  correctedMarkerInGeometry:ok(correctCountryAnchor(c)),
  detectedRegion:r.country,regionMatch:!!label,regionDetectedId:r.id||'',style:r.style,driveSide:r.side===-1?'left':r.side===1?'right':'unknown'};
});
const manifest=JSON.parse(fs.readFileSync('data/starter-map/manifest.json'));
const args=process.argv.slice(2), report=args.find(a=>!a.startsWith('--'))??'/tmp/meridian-world-coverage.csv';
const knownTownSample={
 'Pitcairn Is.':'Adamstown','Fr. S. Antarctic Lands':'Port-aux-Français','Antarctica':'McMurdo Station',
};
const curl=async url=>(await promisify(execFile)('curl',['-fsSL','--compressed','--retry','1','--retry-delay','1','--max-time','12',url],{encoding:'buffer',maxBuffer:4e6})).stdout;
const sampleTile=async(row,template)=>{
 const {lat,lon}=row;
 if(Math.abs(lat)>85.05){row.streetTile='outside Mercator';row.elevationTile='outside Mercator';return;}
 const z=14,x=wrapTileX(lon2tx(lon,z),z),y=lat2ty(lat,z),ex=x>>2,ey=y>>2;
 const vk=`vector/${z}/${x}/${y}`,ek=`terrain/12/${ex}/${ey}`;
 const path=k=>`data/starter-map/${k}.${k.startsWith('vector')?'pbf':'png'}`;
 const builtIn=k=>manifest.entries.includes(k)&&fs.existsSync(path(k));
 const local=async(k,url)=>{
  const cache=process.env.MERIDIAN_WORLD_TILE_CACHE;
  if(!cache)return builtIn(k)?fs.promises.readFile(path(k)):curl(url);
  const dest=cache+'/'+k.replaceAll('/','-')+(k.startsWith('vector')?'.pbf':'.png');
  if(fs.existsSync(dest))return fs.promises.readFile(dest);
  const bytes=await (builtIn(k)?fs.promises.readFile(path(k)):curl(url));await fs.promises.mkdir(cache,{recursive:true});await fs.promises.writeFile(dest,bytes);return bytes;
 };
 row.streetTileId=vk;row.elevationTileId=ek;row.hostedStarter=builtIn(vk)&&builtIn(ek);
 await Promise.all([
  local(vk,template.replace('{z}',z).replace('{x}',x).replace('{y}',y)).then(bytes=>{
   const t=decodeTile(bytes,x,y,z,{lat,lon});
   row.roads=t.stats.roads;row.namedRoadSegments=t.roadNames.filter(Boolean).length;row.buildings=t.stats.buildings;
   row.streetTile=t.stats.roads?'roads decoded':t.stats.buildings?'buildings only':'no road/building detail';
  }).catch(()=>{row.streetTile='not retrieved or decoded';}),
  local(ek,`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/${ex}/${ey}.png`).then(bytes=>{
   const p=PNG.sync.read(bytes),{px,py}=llToPixel(lat,lon,12);
   if(p.width!==256||p.height!==256)throw Error('Invalid raster');
   const k=4*(Math.min(255,Math.max(0,Math.floor(py-256*ey)))*256+Math.min(255,Math.max(0,Math.floor(px-256*ex))));
   row.elevationMeters=+(p.data[k]*256+p.data[k+1]+p.data[k+2]/256-32768).toFixed(1);
   row.elevationTile='decoded';
  }).catch(()=>{row.elevationTile='not retrieved or decoded';}),
 ]);
};
if(args.includes('--tiles')){
 const {tiles:[template]}=JSON.parse(await curl('https://tiles.openfreemap.org/planet'));
 if(!template.startsWith('https://tiles.openfreemap.org/planet/'))throw Error('Unexpected vector tile host');
 let cursor=0,finished=0;
 await Promise.all(Array.from({length:5},async()=>{
  while(cursor<rows.length){await sampleTile(rows[cursor++],template);if(++finished%25===0)console.log(finished+' map entries checked');}
 }));
 for(const row of rows){
  const name=knownTownSample[row.entry];if(!name)continue;
  const p=points.find(p=>p.name===name&&p.country===(row.entry==='Antarctica'?'Antarctica':row.entry==='Pitcairn Is.'?'Pitcairn Islands':'French Southern and Antarctic Lands'));
  if(!p||p.lat===row.lat&&p.lon===row.lon)continue;
  const second={lat:p.lat,lon:p.lon};await sampleTile(second,template);
  Object.assign(row,{secondTown:name,secondRoads:second.roads,secondBuildings:second.buildings,secondTerrain:second.elevationTile});
 }
 console.log('OpenFreeMap snapshot '+template);
}
const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];
const field=v=>'"'+String(v??'').replaceAll('"','""')+'"';
fs.writeFileSync(report,keys.join(',')+'\n'+rows.map(r=>keys.map(k=>field(r[k])).join(',')).join('\n')+'\n');
const count=pred=>rows.filter(pred).length;
console.log(JSON.stringify({entries:rows.length,anchorInside:count(r=>r.anchorOnMap),originalOutside:count(r=>!r.originalOnMap),
 named:count(r=>r.searchableSample),regionMatch:count(r=>r.regionMatch),overviewLand:count(r=>r.overviewLand),
 streetTilesWithRoads:count(r=>r.roads>0),withNamedRoads:count(r=>r.namedRoadSegments>0),withBuildings:count(r=>r.buildings>0),
 terrainDecoded:count(r=>r.elevationTile==='decoded'),hostedStarter:count(r=>r.hostedStarter)},null,2));
console.log('Mismatched region samples:',rows.filter(r=>!r.regionMatch).map(r=>r.entry+' → '+r.detectedRegion).join('; '));
