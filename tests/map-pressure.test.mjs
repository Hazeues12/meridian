import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { Terrain } from '../src/world/terrain.js';
import { aerialBatch,paintBitmap } from '../src/data/aerial-batch.js';

const flush=()=>new Promise(r=>setImmediate(r));
test('overlapping aerial patches share one decode limit and release each tile promptly',async()=>{
 const limit=3,slot=aerialBatch(limit),started=[],releases=[],closed=[];
 const tasks=Array.from({length:12},(_,i)=>slot(()=>paintBitmap(
   ()=>new Promise(r=>{started.push(i);releases[i]=()=>r({close:()=>closed.push(i)});}),
   ()=>{if(i===2)throw Error('bad canvas tile');}
 )));
 await flush();assert.deepEqual(started,[0,1,2]);assert.deepEqual(closed,[]);
 releases[1]();await flush();assert.deepEqual(closed,[1]);assert.deepEqual(started,[0,1,2,3]);
 for(let i=0;i<12;i++){releases[i]?.();await flush();}
 const result=await Promise.all(tasks);assert.equal(result.filter(Boolean).length,11);assert.equal(closed.length,12);
});
const setup=()=>{
 const t=new Terrain(new Group(),null,{lat0:0,lon0:0}),jobs=[];
 t.drape={ok:true,paint:()=>new Promise((res,rej)=>jobs.push({res,rej}))};
 const key='0:0:0',want=new Map([[key,{k:0,ix:0,iz:0,d:0}]]);
 const install=()=>t.chunks.set(key,{geometry:{dispose(){}}});
 const evict=()=>{t._wanted=()=>new Map();t.update(9999,9999);};
 return {t,jobs,key,want,install,evict};
};
test('refresh flight evicts the old map bitmap even before its replacement finishes',async()=>{
 const {t,jobs,key,want,install,evict}=setup();install();
 let old=0,stale=0,next=0;
 t.drapes.set(key,{bitmap:{close:()=>old++},tex:{dispose(){}},mat:{dispose(){}},retryAt:1});
 t._requestDrapes(want);evict();assert.equal(old,1);assert.equal(t.drapes.has(key),false);
 install();t._requestDrapes(want);
 jobs[0].res({bitmap:{close:()=>stale++}});await flush();
 assert.equal(stale,1);assert.ok(t.drapes.get(key).loading);
 jobs[1].res({bitmap:{close:()=>next++},aerial:'ok'});await flush();
 assert.equal(t.drapeInflight,0);assert.equal(t.drapes.get(key).aerial,'ok');assert.equal(next,0);
 evict();assert.equal(next,1);
});
test('failed imagery from a discarded chunk leaves no stuck loading record',async()=>{
 const {t,jobs,key,want,install,evict}=setup();install();t._requestDrapes(want);evict();
 jobs[0].rej(Error('map request failed'));await flush();assert.equal(t.drapeInflight,0);assert.equal(t.drapes.has(key),false);
 install();t._requestDrapes(want);assert.equal(jobs.length,2);
 jobs[1].rej(Error('no tile'));await flush();
 assert.equal(t.drapes.get(key).loading,undefined);
 assert.ok(t.drapes.get(key).retryAt>Date.now());
});
