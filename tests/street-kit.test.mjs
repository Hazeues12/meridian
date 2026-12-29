import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { StreetKit,streetPlan,STREET_TYPES } from '../src/world/street-kit.js';
const A={r_class:[3,3,3,1,4],r_flag:[0,0,0,0,1],r_layer:[0,0,0,0,1],
 r_vstart:[0,2,4,6,8,10],r_v:[0,50,360,50, 0,110,360,110, 0,170,360,170, 0,230,360,230, 0,290,360,290]};
const rec={tile:{arrays:A,stats:{buildings:175}},b:{x0:0,x1:360,z0:0,z1:340}};
const clear={y:(x,z)=>5+x*.01,open:()=>true,water:(x,z)=>x<100};

test('street props are deterministic, stay off highways and decks, and respect terrain and water',()=>{
 const a=streetPlan(rec,clear);
 assert.deepEqual(a,streetPlan(rec,clear));assert.ok(a.length>15);
 for(const o of a){
  assert.ok(o.x>=100&&o.z<200&&Math.min(...[50,110,170].map(z=>Math.abs(o.z-z)))>4.5);
  assert.ok(STREET_TYPES.includes(o.type)&&Math.abs(o.y-clear.y(o.x,o.z))<1e-5);
 }
 assert.deepEqual(streetPlan(rec,{open:()=>false}),[]);
 assert.deepEqual(streetPlan({...rec,tile:{arrays:A,stats:{buildings:2}}}),[]);
});

test('street kit batches real geometry, caps phones, brightens lenses and hides from altitude',()=>{
 const world=new THREE.Scene(),night={value:0},kit=new StreetKit(world,night,{lowPower:true}),city={recs:new Map([['a',rec]])};
 const options={ground:clear.y,open:clear.open,water:clear.water};
 kit.update(1,{x:165,y:9,z:109},city,options);
 assert.ok(kit.stats.count>10&&kit.stats.count<=110&&kit.stats.kinds>=3,JSON.stringify(kit.stats));
 for(const type of STREET_TYPES)assert.ok(kit.batches[type].geometry.attributes.position.count>100);
 assert.equal(kit.batches.lens.count,kit.batches.lamp.count);
 const byDay=kit.lens.color.r; night.value=1;kit.update(1,{x:165,y:9,z:109},city,options);
 assert.ok(kit.stats.lit&&kit.lens.color.r>byDay&&kit.spill.visible&&kit.spill.count>0);
 kit.update(1,{x:165,y:800,z:109},city,options);assert.equal(kit.root.visible,false);
 kit.reset(); assert.equal(kit.stats.count,0);
});

test('a stationary player does not retain street props inside new buildings or water',()=>{
 const kit=new StreetKit(new THREE.Scene(),{value:0},{lowPower:true}),city={recs:new Map([['a',rec]])},cam={x:165,y:9,z:109};
 kit.update(1,cam,city,{ground:clear.y,open:()=>true,water:()=>false});
 assert.ok(kit.stats.count>10);
 kit.update(1,cam,city,{ground:clear.y,open:()=>false,water:()=>false,lamps:()=>[[165,100],[167,100],[170,100],[173,100],[176,100],[179,100]],towardRoad:()=>0});
 assert.equal(kit.stats.count,0);
 kit.update(1,cam,city,{ground:clear.y,open:()=>true,water:()=>true,lamps:()=>[[165,100]],towardRoad:()=>0});
 assert.equal(kit.stats.count,0);
});
