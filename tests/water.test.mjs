import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { WATER, nearestFlow, legacyWater, mappedWaterType, WATER_WATCH } from '../src/data/water-types.js';
import { oceanSwell, waterRoughness } from '../src/world/water.js';
import { lon2tx, lat2ty } from '../src/core/tiles.js';
import { decodeTile } from '../src/data/tiledecode.js';
import { buildFlatPolys } from '../src/world/citygeo.js';

test('real offline London and Chicago water tiles keep distinct surface types', () => {
  for (const [id, type] of [['river', WATER.RIVER], ['lake', WATER.LAKE]]) {
    const {lat,lon} = WATER_WATCH.find(s=>s.id===id);
    const x=lon2tx(lon,14), y=lat2ty(lat,14);
    const a=decodeTile(readFileSync(new URL(`../data/starter-map/vector/14/${x}/${y}.pbf`,import.meta.url)), x,y,14,{lat,lon}).arrays;
    assert.ok(a.w_cls.includes(type),id);
    if (id==='river') assert.ok(nearestFlow(a.w_line,0,0,160), 'a mapped Thames centerline is nearby');
  }
  assert.equal(mappedWaterType({class:'ocean'}),WATER.OCEAN);
  assert.equal(mappedWaterType({class:'lake',subclass:'pond'}),WATER.POND);
  assert.equal(legacyWater(40.76,-74.01,0).type,WATER.RIVER);
  assert.equal(legacyWater(40.63,-74.035,0).type,WATER.OCEAN);
});

test('river current uses mapped direction; missing lines do not pretend to have measured flow',()=>{
  const lines=Float32Array.from([0,10,0,0, 120,0,80,0]);
  assert.deepEqual(nearestFlow(lines,2,5),[0,-1]);
  assert.deepEqual(nearestFlow(lines,95,3),[-1,0]);
  assert.equal(nearestFlow(lines,800,800,90),null);
});

test('water geometry keeps islands dry and stores one type and direction per vertex',()=>{
  const a={w_poly:[0,2],w_ring:[0,4,8],w_v:[0,0,30,0,30,30,0,30, 10,10,10,20,20,20,20,10],w_cls:[WATER.RIVER]};
  const g=buildFlatPolys(a,'w',[0],{cx:0,cz:0,x0:-5,z0:-5,x1:35,z1:35,lift:.19,groundAt:()=>10,maxEdge:10,flat:false,waterAt:type=>({type,flow:[1,0]})});
  assert.equal(g.water.length,g.pos.length);
  let area=0;
  for(let j=0;j<g.pos.length;j+=9) {
    const [x1,y1,z1,x2,y2,z2,x3,y3,z3]=g.pos.subarray(j,j+9);
    area+=Math.abs((x2-x1)*(z3-z1)-(x3-x1)*(z2-z1))/2;
    for (let k=j;k<j+9;k+=3) assert.deepEqual([...g.water.subarray(k,k+3)],[2,1,0]);
    assert.ok([y1,y2,y3].every(y=>Math.abs(y-10.19)<.001));
  }
  assert.equal(area,800);
});

test('boat swell is bounded and shares a real derivative and stronger storm response',()=>{
  const calm = oceanSwell(331,57,9,.12), rough=oceanSwell(331,57,9,.91);
  assert.ok(Math.abs(rough.height)>Math.abs(calm.height));
  assert.ok(Math.abs(rough.height)<.8);
  const v=oceanSwell(331.01,57,9,.91).height;
  assert.ok(Math.abs((v-rough.height)/.01-rough.dx)<.0001);
  assert.ok(waterRoughness(14,.7)>waterRoughness(3,.01));
});
