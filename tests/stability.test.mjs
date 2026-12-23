import test from 'node:test';
import assert from 'node:assert/strict';
import {StabilityBudget,stabilityPixelRatio} from '../src/core/stability.js';
import {BuildingIndex} from '../src/sim/buildings.js';
import {CrowdBudget} from '../src/data/crowd-budget.js';
import {Debris} from '../src/world/debris.js';
import * as THREE from 'three';
test('stability degrades only after sustained visible lag, recovers slowly with settled map',()=>{
 const b=new StabilityBudget({low:true});assert.equal(b.tier,1);
 for(let i=0;i<20;i++)b.frame(300,false,false);assert.equal(b.tier,1);
 for(let i=0;i<5;i++)b.frame(80,true,false);assert.equal(b.tier,1);
 for(let i=0;i<10;i++)b.frame(300,true,false);assert.equal(b.tier,2);
 for(let i=0;i<800;i++)b.frame(16,true,false);assert.equal(b.tier,2);
 for(let i=0;i<760;i++)b.frame(16,true,true);assert.equal(b.tier,1);
 assert.equal(new StabilityBudget({recovery:true}).tier,2);
 assert.ok(stabilityPixelRatio(3840,2160,2,2,1,2)**2*3840*2160<=520001);
 assert.ok(stabilityPixelRatio(1024,768,1,1,.72,2)<.5);
});
test('building slot and vertex capacities do not grow indefinitely under alternating map loads',()=>{
 const I=new BuildingIndex(),a=I._alloc(200,1000),b=I._alloc(400,40000),c=I._alloc(300,4000);
 // Release adjacent slot / vertex ranges. No live ID is changed.
 for(const r of [a,b]){I.count=I._release(I.free,r.start,r.n,I.count);I.vUsed=I._release(I.freeVertices,r.vstart,r.vn,I.vUsed);}
 const cap=I.cap,vcap=I.vcap;
 for(let n=0;n<500;n++){
  const q=I._alloc(500,n%2?1000:30000);
  assert.ok(q.start+q.n<=c.start||q.start>=c.start+c.n);
  assert.ok(q.vstart+q.vn<=c.vstart||q.vstart>=c.vstart+c.vn);
  I.count=I._release(I.free,q.start,q.n,I.count);I.vUsed=I._release(I.freeVertices,q.vstart,q.vn,I.vUsed);
 }
 assert.equal(I.cap,cap);assert.equal(I.vcap,vcap);
 I.count=I._release(I.free,c.start,c.n,I.count);I.vUsed=I._release(I.freeVertices,c.vstart,c.vn,I.vUsed);
 assert.equal(I.count,0);assert.equal(I.vUsed,0);
 const small=new BuildingIndex(),before=small.cap;small._alloc(1,50000);assert.equal(small.cap,before);
});
test('recovery traffic and crowd budget never grows past its hard caps',()=>{
 const b=new CrowdBudget({performance:true,light:true});b.setStability(2);
 for(let i=0;i<16000;i++)b.update(.016);
 assert.ok(b.target<=36&&b.carTarget<=18);b.setStability(1);
 for(let i=0;i<16000;i++)b.update(.016);
 assert.ok(b.target<=85&&b.carTarget<=48);
});
test('clearing an unflushed debris batch is safe, and settled debris keeps bounded geometry and colliders',()=>{
 const boxA={},boxB={},boxC={};
 const d={stabilityTier:2,batches:[{n:45000,boxes:[boxA],mesh:null},{n:45000,boxes:[boxB],mesh:null},{n:45000,boxes:[boxC],mesh:null}],baked:[boxA,boxB,boxC],world:{boxes:[boxA,boxB,boxC],remove(b){this.boxes=this.boxes.filter(x=>x!==b);}},group:new THREE.Group(),pieces:[],glass:{count:4},cool:new Map([[1,2]])};
 Debris.prototype._trimBaked.call(d);assert.equal(d.batches.length,2);assert.deepEqual(d.world.boxes,[boxB,boxC]);assert.deepEqual(d.baked,[boxB,boxC]);
 Debris.prototype.clear.call(d);assert.equal(d.batches.length,0);assert.equal(d.world.boxes.length,0);assert.equal(d.cool.size,0);
});
