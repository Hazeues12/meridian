import test from 'node:test';
import assert from 'node:assert/strict';
import {City} from '../src/world/city.js';
import {Terrain,terrainLODIndices} from '../src/world/terrain.js';
import {botany} from '../src/world/breakables.js';

test('same-detail city reseat completes across multiple frame budgets',()=>{
 const prior={detail:0},fresh={detail:0,group:{}},rec={b:{cx:0,cz:0,r:1},cell:prior,dirty:true,task:null};
 const fake={active:true,recs:new Map([['1',rec]]),group:{add(){}},stats:{cells:1},renderVersion:0,_publishCell:City.prototype._publishCell,_dropCell(r){r.cell=null;this.stats.cells--},_roofPhoto(){},
  *_build(){yield 'a';yield 'b';return fresh;}};
 for(let i=0;i<2;i++){City.prototype.update.call(fake,0,0,-1);assert.equal(rec.cell,prior);assert.ok(rec.task);}
 City.prototype.update.call(fake,0,0,-1);assert.equal(rec.cell,fresh);assert.equal(rec.task,null);
});
test('near stale terrain is refined ahead of newly missing distant chunks',()=>{
 const a={k:0,ix:0,iz:0,d:10},b={k:0,ix:1,iz:0,d:400},c={k:1,ix:1,iz:1,d:6000},picked=[];
 const fake={budget:1,chunks:new Map([['0:0:0',{}]]),dirty:new Set(['0:0:0']),_wanted:()=>new Map([['0:0:0',a],['0:1:0',b],['1:1:1',c]]),
  _build(k,x,z){const key=`${k}:${x}:${z}`;picked.push(key);this.chunks.set(key,{})},_clipLOD(){},_requestDrapes(){}};
 Terrain.prototype.update.call(fake,0,0,0,0);assert.deepEqual(picked,['0:0:0']);assert.equal(fake.dirty.size,0);
 Terrain.prototype.update.call(fake,0,0,0,0);assert.deepEqual(picked,['0:0:0','0:1:0']);
});
test('procedural foliage has finite, varied shaded geometry within the per-type budget',()=>{
 for(const k of ['broadleaf','brush','pine','palm']){
  const [wood,leaf]=botany(k),p=leaf.attributes.position,c=leaf.attributes.color;
  assert.equal(c.count,p.count);assert.ok(p.count<3200);assert.ok(new Set(c.array).size>12);
  assert.ok([...p.array,...c.array].every(Number.isFinite));wood.dispose();leaf.dispose();
 }
});
test('coarse terrain stops overlapping complete finer coverage but retains seam margins',()=>{
 const no=terrainLODIndices(1,0,0,()=>false),one=terrainLODIndices(1,0,0,(k,x,z)=>x===0&&z===0),all=terrainLODIndices(1,0,0,()=>true);
 assert.equal(no.length,64*64*6);assert.ok(one.length<no.length&&one.length>0);assert.equal(all.length,0);
 assert.equal(no.length-one.length,6*6*6);
});
