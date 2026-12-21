import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseFront,frontageRoads} from '../src/world/frontages.js';
const ring=[[0,0],[12,0],[12,10],[0,10]];
const arrays={r_class:[4],r_vstart:[0,2],r_v:[-45,-9,43,-9]};
const opts={height:21,base:0,top:21,seed:.3,ground:()=>0,blocked:()=>false,water:()=>false,roads:frontageRoads(arrays)};
test('select the outward wall facing mapped road for either polygon winding',()=>{
 for(const r of [ring,ring.slice().reverse()]){
  const q=chooseFront(r,opts);assert.ok(q);assert.equal(q.x,6);assert.equal(q.z,0);
  assert.equal(q.nz,-1);assert.equal(q.style,'shop');assert.ok(q.d<1);
 }
});
test('do not place shop fronts beside ramps, motorways, or bridge decks',()=>{
 for(const attrs of [{r_class:[1]},{r_form:[3]},{r_flag:[1]},{r_layer:[1]}]){
  assert.equal(chooseFront(ring,{...opts,roads:frontageRoads({...arrays,...attrs})}),null);
 }
});
test('skip blocked, submerged, steep, or lane-overlapping facades',()=>{
 const narrow={r_class:[4],r_vstart:[0,2],r_v:[-45,-5.3,43,-5.3],r_lanes:[3]};
 for(const v of [{blocked:()=>true},{water:()=>true},{ground:(x,z)=>z<-.5?1:0},{roads:frontageRoads(narrow)}]){
  assert.equal(chooseFront(ring,{...opts,...v}),null);
 }
});
