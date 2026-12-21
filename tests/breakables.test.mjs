import assert from 'node:assert/strict';
import test from 'node:test';
import {plantHit,plantKind,foliageContact,shockAt,vehicleHit,vehicleWeight} from '../src/sim/breakables.js';
import { Physics } from '../src/sim/physics.js';
test('brush strips before wood snaps; tropical, temperate and boreal shapes differ',()=>{
 const a={kind:'brush'},b={kind:'broadleaf'},p={kind:'palm'};
 assert.equal(plantHit(a,.45,1,0),true);
 assert.equal(plantHit(b,.45,1,0),false);
 assert.equal(plantHit(p,1.45,1,0),false);
 assert.ok(b.kx>0);
 assert.equal(plantHit(b,.9,1,0),true);
 assert.equal(plantHit(b,100,1,0),false);
 assert.deepEqual([plantKind(-5,2,.8),plantKind(42,0,.8),plantKind(64,2,.8)],['palm','broadleaf','pine']);
});
test('swept player contact sees trunk between frames but not below it or beside it',()=>{
 const trunk={x:0,z:0,y:3,h:8,kind:'pine'};
 const a=y=>({x:-7,y,z:0}),b=y=>({x:7,y,z:0});
 assert.ok(foliageContact(trunk,a(5),b(5)));
 assert.ok(!foliageContact(trunk,a(1),b(1)));
 assert.ok(!foliageContact(trunk,a(12),b(12)));
 assert.ok(!foliageContact(trunk,{...a(4),z:5},{...b(4),z:5}));
});
test('shock energy falls with 3d range; boosts line up and heavy vehicles resist more',()=>{
 const p=[0,1,0],n=shockAt(p,20,10,2,1,0),f=shockAt(p,20,10,10,1,0);
 assert.equal(n.x,1);assert.ok(n.f>f.f);
 assert.equal(shockAt(p,20,10,0,25,0),null);
 assert.ok(vehicleWeight({truck:true})>vehicleWeight({id:'pickup'}));
 const a={};assert.equal(vehicleHit(a,20),'none');assert.equal(vehicleHit(a,24),'dent');assert.equal(vehicleHit(a,65),'wreck');
});
test('parked vehicles still collide when the incoming object was spawned later',()=>{
 const events=[],p=new Physics({groundAt:()=>0},e=>events.push(e));
 const a=p.add({pos:[0,1,0],kind:'car',radius:2,groundRadius:.75,mass:40});a.pinned=true;
 p.add({pos:[-2,1,0],vel:[27,0,0],radius:1,mass:40});
 p.step(.016);
 assert.ok(events.some(e=>e.kind==='body'&&e.other===a));
 a.pinned=false;p.step(.1);
 assert.ok(a.y>=.75&&a.y<2);
});
