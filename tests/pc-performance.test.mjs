import test from 'node:test';import assert from 'node:assert/strict';
import {CrowdBudget} from '../src/data/crowd-budget.js';
import {Governor} from '../src/core/governor.js';
import {PerfReport} from '../src/core/perf-report.js';
import {City} from '../src/world/city.js';
import {Terrain} from '../src/world/terrain.js';

test('desktop performance does not enable mobile controls and full detail is reversible',async()=>{
 const old={document:globalThis.document,location:globalThis.location,localStorage:globalThis.localStorage,matchMedia:globalThis.matchMedia};
 const map=new Map();Object.assign(globalThis,{document:{},location:{search:''},localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},matchMedia:()=>({matches:false})});
 try{
  const a=await import('../src/core/device.js?fast-default');assert.equal(a.PC_FAST,true);assert.equal(a.TOUCH,false);assert.equal(a.LOW_POWER,true);assert.equal(a.LIGHT,true);
  assert.ok(a.setPcDetail(false));const b=await import('../src/core/device.js?full-explicit');assert.equal(b.PC_FAST,false);assert.equal(b.LOW_POWER,false);
  globalThis.location.search='?perf=1';const c=await import('../src/core/device.js?forced-fast');assert.equal(c.PC_FAST,true);
  globalThis.location.search='?touch=1';const d=await import('../src/core/device.js?phone');assert.equal(d.PC_FAST,false);assert.equal(d.TOUCH,true);
 }finally{for(const [k,v] of Object.entries(old))if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
});
test('fast crowd budgets adapt down under sustained bad frame times, recover on headroom',()=>{
 const b=new CrowdBudget({performance:true,light:true});assert.equal(b.target,80);assert.equal(b.carTarget,45);
 for(let i=0;i<100;i++)b.update(.12);
 assert.ok(b.target<55&&b.target>=28&&b.carTarget>=20&&b.carTarget<45);
 const slow=b.target;for(let i=0;i<1800;i++)b.update(1/60);
 assert.ok(b.target>slow&&b.target<=180&&b.carTarget<=110);
});
test('speed-priority governor does not restore expensive pixels when CPU is limited',()=>{
 let s=1;const g=new Governor(v=>s=v,{target:33.4,window:12,preferSpeed:true});
 for(let i=0;i<700;i++)g.frame(70);assert.ok(s<=.6);
 for(let i=0;i<900;i++)g.frame(16);assert.ok(s>.6);
});
test('performance sample ignores menus and suspended-tab giant frame intervals; no network',()=>{
 let t=100;const p=new PerfReport(()=>t);p.frame(16,false,false);assert.equal(p.snapshot().firstFrameMs,100);assert.equal(p.snapshot().samples,0);
 t=300;p.frame(16,true);p.frame(5000,true);p.frame(34,true);assert.equal(p.snapshot().samples,2);assert.equal(p.snapshot().cityMs,300);assert.equal(p.snapshot().fps,40);
});
test('city can replace a visible partial cell with full geometry before remaining detail finishes',()=>{
 const p={detail:0,preview:true,group:{children:[1]}},full={detail:0,preview:false,group:{children:[1]}},rec={b:{cx:0,cz:0,r:1},task:null,cell:null};
 let dropped=0;
 const fake={active:true,recs:new Map([['1',rec]]),group:{add(){}},stats:{cells:0},renderVersion:0,_publishCell:City.prototype._publishCell,_dropCell(r){if(r.cell){dropped++;r.cell=null;this.stats.cells--}},_roofPhoto(){},
  *_build(){yield {phase:'preview',cell:p};yield {phase:'mesh',cell:full};yield 'roads';return full;}};
 City.prototype.update.call(fake,0,0,-1);assert.equal(rec.cell,p);
 City.prototype.update.call(fake,0,0,-1);assert.equal(rec.cell,full);assert.equal(fake.stats.cells,1);assert.equal(dropped,1);
 City.prototype.update.call(fake,0,0,-1);City.prototype.update.call(fake,0,0,-1);assert.equal(rec.cell,full);assert.equal(rec.task,null);
});
test('late data cancels partially generated terrain without removing complete chunks',()=>{
 const t={chunks:new Map([['a',{}]]),tasks:new Map([['b',{}]]),dirty:new Set()};
 Terrain.prototype.refreshAll.call(t);assert.equal(t.tasks.size,0);assert.equal(t.chunks.size,1);assert.deepEqual([...t.dirty],['a','b']);
});

test('deferred road graph is identical to immediate graph and activates only after completed build',async()=>{
 const {Traffic}=await import('../src/sim/traffic.js');
 const a={r_class:new Uint8Array([3,4]),r_vstart:new Uint32Array([0,3,5]),r_v:new Float32Array([0,0,20,0,40,0,20,0,20,30]),r_walk:new Uint8Array([1,1]),r_drive:new Uint8Array([1,1]),r_flag:new Uint8Array([0,0])};
 const full=new Traffic(a),deferred=new Traffic(a,{deferBuild:true});
 assert.equal(deferred.grid,undefined);
 for(const _ of deferred.buildJob){}
 assert.deepEqual(deferred.segPoly,full.segPoly);assert.deepEqual(deferred.grid,full.grid);assert.deepEqual(deferred.pedGrid,full.pedGrid);assert.deepEqual(deferred.ends,full.ends);
});
