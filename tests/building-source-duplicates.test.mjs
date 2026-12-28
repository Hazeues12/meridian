import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {uniqueSourcePolygons,exactPolygonKey,destroyedTileSlots} from '../src/data/exact-building-duplicates.js';import {decodeTile} from '../src/data/tiledecode.js';import {BuildingIndex} from '../src/sim/buildings.js';import {buildBuildings} from '../src/world/citygeo.js';
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
test('identical ring despite start/winding and courtyard ordering is duplicate; annexes, notches, and courtyard/noncourtyard remain',()=>{
 const a=rect(0,0,10,10),rot=[...a.slice(2,-1),...a.slice(0,2),a[2]],h1=rect(1,1,1,1),h2=rect(5,5,1,2);
 assert.equal(exactPolygonKey([a,h1,h2]),exactPolygonKey([rot.reverse(),h2,h1]));
 const annex=rect(10,0,4,4),overlap=rect(9,0,6,4),notch=[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10],[0,0]];
 const input=[[a],[a.slice().reverse()],[a,h1],[a,h1.slice().reverse()],[annex],[overlap],[notch]];
 let n=0;assert.equal(uniqueSourcePolygons(input,()=>n++).length,5);assert.equal(n,2);
});
test('real Boise duplicate building feature: one collision slot/mesh while all neighboring mapped structures survive',()=>{
 const p=fs.readFileSync(new URL('./fixtures/14_2903_5981.pbf',import.meta.url));
 const t=decodeTile(p,2903,5981,14,{lat:43.615,lon:-116.2023}),key='43.61706,-116.20327,70,0';
 assert.equal(t.stats.exactSourceDuplicates,1);assert.equal(t.stats.buildings,2431);const slots=t.keys.flatMap((k,i)=>k===key?[i]:[]);
 assert.equal(slots.length,1);const ix=new BuildingIndex();ix.addBlock(t.arrays);
 const geo=buildBuildings(ix,slots,{cx:0,cz:0,lat:43.615});assert.equal(geo.pos.length/3,30);
});
test('stacked geometry from different source features remains independently owned',()=>{
 const p=[rect(0,0,10,10)];
 assert.equal(uniqueSourcePolygons([p]).length+uniqueSourcePolygons([p]).length,2);
});
test('London rotated duplicate identities preserve old destruction records',()=>{
 const p=fs.readFileSync(new URL('../data/starter-map/vector/14/8186/5448.pbf',import.meta.url));
 const t=decodeTile(p,8186,5448,14,{lat:51.503,lon:-.12});
 assert.equal(t.stats.buildings,1995);assert.equal(t.stats.exactSourceDuplicates,2);assert.equal(t.keyAliases.length,2);
 for(const [primary,legacy]of t.keyAliases){assert.notEqual(primary,legacy);assert.ok(t.keys.includes(primary));assert.ok(!t.keys.includes(legacy));assert.deepEqual(destroyedTileSlots(t,new Set([legacy])),destroyedTileSlots(t,new Set([primary])));assert.ok(destroyedTileSlots(t,new Set([legacy])).length);}
 const all=t.keyAliases.map(([a,b])=>b);assert.equal(destroyedTileSlots(t,new Set(all)).length,2);
});
