// Validate every available real mapped tile, including terrain-independent roof geometry.
import fs from 'node:fs';import {decodeTile} from '../src/data/tiledecode.js';import {BuildingIndex} from '../src/sim/buildings.js';import {buildBuildings} from '../src/world/citygeo.js';import {footprintArea} from '../src/sim/damage.js';import {tileBounds} from '../src/core/tiles.js';import {signedArea} from '../src/data/building-rings.js';
const root=process.env.MERIDIAN_WORLD_TILE_CACHE??'/tmp/world-audit-tiles',summary={tiles:0,affectedTiles:0,buildings:0,affectedBuildings:0,rings:0,checkedArea:0,bad:[]};
for(const f of fs.readdirSync(root).filter(f=>/^vector-14-\d+-\d+\.pbf$/.test(f))){
 const [,x,y]=f.match(/^vector-14-(\d+)-(\d+)\.pbf$/).map(Number),b=tileBounds(x,y,14),t=decodeTile(fs.readFileSync(root+'/'+f),x,y,14,{lat:(b.north+b.south)/2,lon:(b.west+b.east)/2});
 summary.tiles++;summary.buildings+=t.stats.buildings;if(!t.stats.courtyardRings)continue;
 const I=new BuildingIndex(t);summary.affectedTiles++;summary.affectedBuildings+=I.courtyards.size;summary.rings+=t.stats.courtyardRings;
 for(const [i,holes]of I.courtyards){
  const m=buildBuildings(I,[i],{cx:I.bb[4*i],cz:I.bb[4*i+1]}),top=I.top[i];let area=0;
  for(let j=0;j<m.idx.length;j+=3){
   const [a,b,c]=Array.from(m.idx.slice(j,j+3),v=>v*3),p=m.pos;
   if(Math.max(a,b,c)+2>=p.length){summary.bad.push({f,i,error:'index'});break;}
   if(p[a+1]===top&&p[b+1]===top&&p[c+1]===top)area+=((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]))/2;
  }
  const expected=footprintArea(I,i);
  if(!Number.isFinite(area)||Math.abs(area-expected)>Math.max(.75,expected*.015))summary.bad.push({f,i,area,expected});
  else summary.checkedArea++;
 }
}
console.log(JSON.stringify(summary,null,2));if(summary.bad.length)process.exitCode=1;
