import fs from 'node:fs';import {decodeTile} from '../src/data/tiledecode.js';import {BuildingIndex} from '../src/sim/buildings.js';import {buildBuildings} from '../src/world/citygeo.js';import {lon2tx,lat2ty} from '../src/core/tiles.js';import {archRecords,ROOF} from '../src/data/building-architecture.js';import {roofHeightAt} from '../src/data/building-roofs.js';
const root=process.env.MERIDIAN_ARCH_CACHE??'/tmp/arch-data',vec=process.env.MERIDIAN_WORLD_TILE_CACHE??'/tmp/world-audit-tiles',out=[];
const cities=[['Vienna',48.210874,16.357069],['Paris',48.861311,2.340566],['Barcelona',41.388669,2.167979],['Tokyo',35.6762,139.6503],['Nairobi',-1.2864,36.8172],['Sydney',-33.8688,151.2093],['Sao_Paulo',-23.55,-46.63],['New_York',40.758,-73.9855],['Tokyo_Marunouchi',35.6812,139.7671],['Hong_Kong',22.281389,114.158231]];
for(const [name,lat,lon]of cities){const x=lon2tx(lon,14),y=lat2ty(lat,14),t=decodeTile(fs.readFileSync(vec+'/vector-14-'+x+'-'+y+'.pbf'),x,y,14,{lat,lon});
 const I=new BuildingIndex(t);let bad=0,faces=0;
 for(const [i,meta]of I.architecture){const m=buildBuildings(I,[i],{cx:I.bb[4*i],cz:I.bb[4*i+1]});if(m.idx.some(v=>v>=m.pos.length/3)||m.pos.some(v=>!Number.isFinite(v))||!m.idx.length){bad++;continue;}const p=I.roofPlans.get(i);if(p){faces+=p.triangles.length;for(const tr of p.triangles){const X=(tr[0]+tr[3]+tr[6])/3,Z=(tr[2]+tr[5]+tr[8])/3,Y=(tr[1]+tr[4]+tr[7])/3;if(Math.abs((roofHeightAt(p,X,Z)??Infinity)-Y)>.002)bad++;}}}
 out.push({name,mapBuildings:t.stats.buildings,matched:I.architecture.size,renderedRoofs:I.roofPlans.size,roofFaces:faces,bad});
}
console.log(JSON.stringify(out,null,2));if(out.some(o=>o.bad))process.exitCode=1;
