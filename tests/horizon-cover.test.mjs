import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {readPack} from '../src/data/pack.js';
import {HeightField} from '../src/world/heightfield.js';
import {Frame} from '../src/core/geo.js';
// Native explicit same desktop performance policy as reported cloud setup.
// This is not a browser, GPU or physical-device measurement.
globalThis.document={};globalThis.location={search:'?perf=1&touch=0&light=1'};
const {Terrain,horizonCoverKeys}=await import('../src/world/terrain.js');
const {PC_FAST}=await import('../src/core/device.js');
assert.equal(PC_FAST,true);
const world=readPack(fs.readFileSync('data/world.pack')),nyc=readPack(fs.readFileSync('data/nyc.pack'));
const hf=new HeightField(world,nyc),frame=new Frame(40.758,-73.9855);
const sizes=[2000,16000,128000,1024000];
const coverage=(T,x,z)=>sizes.some((S,k)=>T.chunks.has(`${k}:${Math.floor(x/S)}:${Math.floor(z/S)}`));
const sample=(T,hx,hz)=>[2000,6000,20000,50000,90000].map(r=>Array.from({length:32},(_,i)=>{const a=i*Math.PI/16;return coverage(T,hx+r*Math.cos(a),hz+r*Math.sin(a))?1:0;}).reduce((a,b)=>a+b));
const make=on=>{const T=new Terrain(new THREE.Scene(),hf,frame);T.horizonCover=on;T.timeSlice=Infinity;T.budget=1;return T;};
const keys=T=>[...T.chunks.keys()].sort();
const hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const snapshot=T=>Object.fromEntries([...T.chunks].sort(([a],[b])=>a.localeCompare(b)).map(([k,m])=>{
 const g=m.geometry,count=Math.min(g.drawRange.count,g.index.count),attrs=Object.fromEntries(Object.entries(g.attributes).map(([n,a])=>[n,hash(a.array)]));
 return [k,{attrs,i:hash(g.index.array.subarray(0,count)),count}];
}));
test('guard identifies only unowned L2 horizon tiles and excludes already present parents, out-of-scope flight',()=>{
 const T=make(true),want=T._wanted(0,0),a=horizonCoverKeys(want,T.chunks,0,0,700);
 assert.equal(a.size,4);assert.ok([...a].every(k=>k.startsWith('2:')));
 T.chunks.set('3:0:0',{});const b=horizonCoverKeys(want,T.chunks,0,0,700);
 assert.equal(b.size,3);assert.ok(!b.has('2:0:0'));
 assert.equal(horizonCoverKeys(want,T.chunks,0,0,199),null);assert.equal(horizonCoverKeys(want,T.chunks,0,0,1501),null);
});
test('exact current terrain meshes and real NYC/world packs: early all-heading coverage improves within same build budget, final data exact',()=>{
 const A=make(false),B=make(true),hx=0,hz=0,above=700, checkpoints=[];
 for(let t=1;t<=22;t++){
  A.update(hx,hz,above,0);B.update(hx,hz,above,0);
  assert.equal(A.chunks.size,t);assert.equal(B.chunks.size,t);
  if([1,2,4,6,10,14,22].includes(t))checkpoints.push({builds:t,off:sample(A,hx,hz),on:sample(B,hx,hz),offKeys:keys(A),onKeys:keys(B)});
 }
 console.log(JSON.stringify({rings:[2000,6000,20000,50000,90000],headings:32,checkpoints}));
 assert.deepEqual(checkpoints.filter(c=>c.builds<=4).map(c=>c.on),checkpoints.filter(c=>c.builds<=4).map(c=>c.off));
 assert.ok(checkpoints.some(c=>c.on[4]>c.off[4]));
 assert.ok(B.chunks.has('0:0:0'));for(const k of ['0:-1:-1','0:-1:0','0:0:-1'])assert.ok(B.chunks.has(k));
 A.flush(hx,hz);B.flush(hx,hz);assert.deepEqual(keys(A),keys(B));assert.deepEqual(snapshot(A),snapshot(B));
 console.log(JSON.stringify({finalTiles:A.chunks.size,finalCoverage:sample(A,hx,hz)}));
});
