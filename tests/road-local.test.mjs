import {test} from 'node:test';
import assert from 'node:assert/strict';
import {markingCode,placeLabel,roadSpeed} from '../src/data/road-local.js';
import {regionAt} from '../src/data/world-regions.js';
import {buildRibbons} from '../src/world/citygeo.js';

const places=[
 ['Chicago',41.8811,-87.6316,840,1,1],['London',51.5075,-.118,826,6,-1],
 ['São Paulo',-23.550,-46.633,76,1,1],['Nairobi',-1.286,36.821,404,1,-1],
 ['Tokyo',35.6813,139.7671,392,2,-1],['Sydney',-33.867,151.207,36,10,-1],
 ['Murchison',-41.8,172.33,554,14,-1],
];
test('actual country and driving side map feed each road paint convention',()=>{
 const arrays={r_class:[3],r_vstart:[0,2],r_v:[0,0,60,0],r_flag:[0],r_lanes:[2]};
 for(const [name,lat,lon,id,code,side] of places){
  const p=regionAt(lat,lon);assert.equal(p.id,id,name);assert.equal(p.side,side,name);
  const geom=buildRibbons(arrays,[0],{cx:0,cz:0,groundAt:()=>0,countryId:p.id});
  assert.ok(geom.roadPaint.some((n,i)=>i%4===2&&Math.floor(n)===code),name);
 }
});
test('single lane, unpaved and one-way roads do not invent opposing traffic',()=>{
 for(const id of [840,76,826,392])assert.equal(markingCode({c:3,lanes:1,id}),0);
 assert.equal(markingCode({c:3,surface:2,id:404}),0);
 assert.equal(markingCode({c:3,oneWay:true,lanes:2,id:76}),3);
 assert.equal(markingCode({c:3,oneWay:true,lanes:0,id:76}),0);
 assert.equal(markingCode({c:2,form:3,oneWay:true,id:840}),4);
});
test('car HUD uses the local unit and bilingual labels do not invent text',()=>{
 assert.equal(roadSpeed(10,840,true),'22 mph');assert.equal(roadSpeed(10,826,true),'22 mph');
 assert.equal(roadSpeed(10,76,true),'36 km/h');assert.equal(roadSpeed(10,840),'36 km/h');
 assert.equal(placeLabel({name:'Chiyoda',nativeName:'千代田区'},'Tokyo'),'千代田区 · Chiyoda, Tokyo');
 assert.equal(placeLabel({name:'Chicago',nativeName:'Chicago'},'Chicago'),'Chicago');
});
