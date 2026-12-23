import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {AIRPORTS} from '../src/sim/aviation.js';
import {Frame} from '../src/core/geo.js';
import {BuildingIndex} from '../src/sim/buildings.js';
import {City} from '../src/world/city.js';
import {AirportTerminals} from '../src/world/airport-terminals.js';
import {InteriorMode,layoutStorey} from '../src/world/interior.js';

test('all 18 airport models can open a bounded public concourse inside the actual building ring',()=>{
 let equipped=0,walkers=0;
 for(const a of AIRPORTS){
  const frame=new Frame(a.lat,a.lon),I=new BuildingIndex(),ground=()=>a.fieldHeight,scene=new THREE.Scene(),city=new City(scene,I,ground,{value:0});
  city.frame=frame;
  const g={frame,city,buildings:I,env:{groundAt:ground},state:{hero:{lat:a.lat,lon:a.lon},world:{destroyed:[]}},destroyed:new Set()};
  const m=new AirportTerminals(g);m.update(.9);const entry=m.entry(a.id);assert.ok(entry,a.id);
  const L=layoutStorey(I,entry.i,0,'airport',entry.p);assert.equal(L.room,'airport',a.id);
  assert.equal(L.storeys,1);assert.ok(L.paths.length>0,a.id+' no traversable passenger path');assert.ok(L.furn.length<=60&&L.paths.length<=30);
  assert.ok(I._pip(entry.i,...L.entry),a.id+' outside footprint');
  for(const f of L.furn)assert.ok(I._pip(entry.i,...f.at),a.id+' furniture outside');
  for(const p of L.paths)for(let j=0;j<=10;j++){const t=j/10;assert.ok(I._pip(entry.i,p.a[0]+(p.b[0]-p.a[0])*t,p.a[1]+(p.b[1]-p.a[1])*t));}
  equipped+=L.furn.length;walkers+=L.paths.length;
  const inside=new InteriorMode(scene,I);assert.ok(inside.enter(entry.i,...[entry.p[0],I.base[entry.i]+1,entry.p[1]],0,entry.info));
  const meshes=inside.group.children.filter(o=>o.isMesh);for(const o of meshes)assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite),a.id+' invalid geometry');
  inside.step(.1,{throttle:1},{yaw:0,pitch:0});
  assert.ok(I._pip(entry.i,inside.pos.x,inside.pos.z));
  const events=inside.step(.1,{interact:true},{yaw:0,pitch:0});assert.ok(events.some(e=>e.kind==='exit'));
  inside.leave();m.reset();
 }
 assert.ok(equipped>150&&walkers>40,'airport hall population and equipment coverage');
});
test('instanced terminal passengers actually advance and release their geometry on exit',()=>{
 const a=AIRPORTS[0],frame=new Frame(a.lat,a.lon),I=new BuildingIndex(),ground=()=>a.fieldHeight,scene=new THREE.Scene(),city=new City(scene,I,ground,{value:0});city.frame=frame;
 const g={frame,city,buildings:I,env:{groundAt:ground},state:{hero:{lat:a.lat,lon:a.lon},world:{destroyed:[]}},destroyed:new Set()};
 const m=new AirportTerminals(g);m.update(.9);const e=m.entry(a.id),inside=new InteriorMode(scene,I);
 assert.ok(inside.enter(e.i,e.p[0],I.base[e.i]+1,e.p[1],0,e.info));
 assert.ok(inside.airportActors?.paths.length);
 const before=Array.from(inside.airportActors.head.instanceMatrix.array);
 inside.step(.4,{},{yaw:0,pitch:0});
 assert.notDeepEqual(Array.from(inside.airportActors.head.instanceMatrix.array),before);
 inside.leave();assert.equal(inside.airportActors,null);assert.equal(inside.group.children.filter(o=>o.isMesh).length,0);
});
