import test from 'node:test';
import assert from 'node:assert/strict';
import {Citizens} from '../src/sim/citizens.js';
import {lookForActor} from '../src/world/people.js';
import {poolFor,whoIs} from '../src/world/avatars.js';
const homes = () => Array.from({length:90},(_,i)=>({x:i%10*30,z:Math.floor(i/10)*30,key:'h'+i,floors:4,area:200}));
const jobs = () => Array.from({length:30},(_,i)=>({x:i*10,z:150,cat:['cafe','office','school','shop'][i%4],name:'Place '+i}));
const town = hour => {const C = new Citizens({max:1500}); C.hour=hour; C.settle(homes(),jobs(),840,12000);return C;};
const actors = () => Array.from({length:200},(_,i)=>({id:i+1,x:i%10*30,z:Math.floor(i/10)*13}));
test('asleep residents cannot be assigned to anonymous nighttime pedestrians',()=>{
 const C=town(3), A=actors(); assert.equal(C.n.out,0);
 A.forEach(a=>assert.equal(C.bind(a),null));
 assert.ok(A.every(a=>a.citizen===null&&!a.dest)); assert.ok(C.people.every(p=>!p.ped));
});
test('commuters are unique reciprocal identities; surplus walkers remain anonymous',()=>{
 for(const hour of [8,12]){
  const C=town(hour),A=actors();A.forEach(a=>C.bind(a));const named=A.filter(a=>a.citizen);
  assert.ok(named.length>0 && named.length<=C.n.out);
  assert.equal(new Set(named.map(a=>a.citizen.s)).size,named.length);
  assert.ok(named.every(a=>a.citizen.st==='out'&&a.citizen.ped===a&&a.dest===a.citizen.to2));
  assert.ok(A.filter(a=>!a.citizen).every(a=>!a.dest));
  const p=named[0].citizen;assert.equal(C.bind(named[0]),p);
 }
});
test('same resident keeps their face and clothes through actor replacement',()=>{
 const C=town(8), a=actors().find(a=>C.bind(a)); assert.ok(a);
 const p=a.citizen, look=lookForActor(a), pool=poolFor(840,true);
 const face=whoIs(a.lookSeed,look,pool); C.release(a);assert.equal(p.ped,null);
 const b={id:909090,x:a.x,z:a.z,citizen:p};
 assert.equal(C.bind(b),p); assert.equal(p.ped,b);
 assert.deepEqual(lookForActor(b),look); assert.equal(whoIs(b.lookSeed,b.look,pool),face);
});
test('roster refresh preserves a reciprocal same-seed identity or leaves original look anonymous',()=>{
 const C=town(8),A=actors();A.forEach(a=>C.bind(a));const a=A.find(a=>a.citizen);assert.ok(a);const prior=a.citizen, look=lookForActor(a);
 C.settle(homes(),jobs(),840,12000);assert.equal(C.bind(a)?.s,prior.s);assert.notEqual(a.citizen,prior);assert.equal(prior.ped,null);assert.strictEqual(lookForActor(a),look);
 C.hour=3; C.settle(homes(),jobs(),840,12000);assert.equal(C.bind(a),null);assert.equal(a.dest,null);assert.strictEqual(lookForActor(a),look);
});
test('anonymous actor never silently becomes a named person after a roster refresh',()=>{
 const C=town(3),a={id:123,x:0,z:0};assert.equal(C.bind(a),null);const look=lookForActor(a);
 C.hour=8;C.settle(homes(),jobs(),840,12000);assert.equal(C.bind(a),null);assert.equal(lookForActor(a),look);
});
