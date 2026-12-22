import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {BuildingIndex} from '../src/sim/buildings.js';import {buildBuildings} from '../src/world/citygeo.js';import {footprintArea} from '../src/sim/damage.js';import {decodeTile} from '../src/data/tiledecode.js';import {pickDetails} from '../src/data/detail-pick.js';
const T=(a)=>Int32Array.from(a),U=(a)=>Uint16Array.from(a);
const tile={keys:['court','plain'],stats:{buildings:2},arrays:{
 b_anchor:T([0,0,500,0]),b_h:U([120,80]),b_minh:U([0,0]),b_col:Uint32Array.from([0,0]),b_n:Uint8Array.from([4,4]),b_v:Int16Array.from([0,0,400,0,0,400,-400,0,0,0,100,0,0,100,-100,0]),
 b_hole_owner:Uint32Array.from([0,0]),b_hole_n:U([4,4]),b_hole_v:T([100,100,180,100,180,180,100,180,250,250,330,250,330,330,250,330])
}};
test('mapped courtyard voids stay free for landing and inner walls remain solid',()=>{
 const I=new BuildingIndex(tile);
 for(const [x,z] of [[14,14],[29,29]]){assert.equal(I.topAt(x,z),-Infinity);assert.equal(I.containsAt(x,3,z),-1);assert.equal(I.raycast(x,60,z,x,0,z),null);}
 assert.equal(I.topAt(3,3),12);assert.equal(I.containsAt(3,3,3),0);
 const hit=I.raycast(14,3,14,2,3,14);assert.ok(hit&&Math.abs(hit.x-10)<1e-6&&hit.nx>0);
 assert.equal(footprintArea(I,0),1600-128);
});
test('roof triangles cover the actual exterior less both holes, with correct upward winding',()=>{
 const I=new BuildingIndex(tile),m=buildBuildings(I,[0],{cx:0,cz:0});let area=0;
 for(let i=0;i<m.idx.length;i+=3){
  const p=Array.from(m.idx.slice(i,i+3),v=>Array.from(m.pos.slice(v*3,v*3+3)));
  if(!p.every(v=>Math.abs(v[1]-12)<1e-6))continue;
  const [a,b,c]=p,normal=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);assert.ok(normal>0);area+=normal/2;
 }
 assert.equal(area,1472);assert.equal(m.ranges[1],m.idx.length);
 assert.ok(m.idx.every(v=>v<m.pos.length/3));
});
test('supplemental tile budget preserves ownership and counts courtyard vertices',()=>{
 let a=pickDetails(tile,70,0,2,12);assert.equal(a.arrays.b_n.length,1);assert.equal(a.keys[0],'plain');assert.equal(a.arrays.b_hole_n.length,0);
 a=pickDetails(tile,70,0,2,16);assert.deepEqual(a.keys,['plain','court']);assert.deepEqual([...a.arrays.b_hole_owner],[1,1]);
 const I=new BuildingIndex(a);assert.equal(I.courtyards.size,1);assert.equal(I.topAt(14,14),-Infinity);
});
test('unloading and slot reuse cannot leak courtyard data into another building',()=>{
 const I=new BuildingIndex(),b=I.addBlock(tile.arrays);I.removeBlock(b);assert.equal(I.courtyards.size,0);I.addBlock({...tile.arrays,b_hole_n:new Uint16Array()});assert.equal(I.topAt(14,14),12);I.clear();assert.equal(I.courtyards.size,0);
});
test('existing real downtown source fixtures retain mapped courtyard geometry',()=>{
 let count=0;for(const [x,y,lat,lon]of [[4823,6160,40.758,-73.9855],[4203,6089,41.8817,-87.6278],[4542,6977,25.7743,-80.1937]]){
  const t=decodeTile(fs.readFileSync(new URL('./fixtures/14_'+x+'_'+y+'.pbf',import.meta.url)),x,y,14,{lat,lon});count+=t.stats.courtyardRings;
  const I=new BuildingIndex(t);for(const [i,rs]of I.courtyards){assert.ok(rs.every(r=>r.length>=6));assert.ok(buildBuildings(I,[i],{cx:0,cz:0}).idx.length>0);}
 }assert.ok(count>0,'real tiles must include mapped holes');
});
