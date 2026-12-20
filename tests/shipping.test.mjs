import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Shipping } from '../src/sim/shipping.js';
import { ShippingView } from '../src/world/shipping.js';
import { Traffic } from '../src/sim/traffic.js';
import { Frame, haversine } from '../src/core/geo.js';

test('shipping schedules cover the documented port pairs and use metre-scale cruising speeds',()=>{
 const sim=new Shipping(), [pacific,island]=sim.routes;
 assert.deepEqual(pacific.ports,['Long Beach','Honolulu']);
 assert.deepEqual(island.ports,['Honolulu','Kahului']);
 assert.ok(pacific.legs[0].total>4000000 && pacific.legs[0].total<4700000);
 assert.ok(island.legs[0].total>155000 && island.legs[0].total<240000);
 for(const r of [pacific,island])for(const l of r.legs){
  assert.ok(l.time>l.total/r.cruise);
  assert.ok(l.speed(0)<l.speed(65)&&l.speed(65)<=l.speed(1000)&&l.speed(1000)<l.speed(12000));
  assert.ok(l.speed(l.total)<l.speed(l.total-40));
  assert.ok(l.steps.every((step,i)=>!i||step.m>l.steps[i-1].m&&step.t>l.steps[i-1].t));
 }
});

test('ships cast off, sail, approach, berth and depart continuously in reverse',()=>{
 const sim=new Shipping();
 for(const [i,r] of sim.routes.entries()){
  sim.preview(r.id,r.ports[0],'berth');assert.equal(sim.sample()[i].phase,'Berthed');
  sim.preview(r.id,r.ports[0],'departure');
  sim.tick(8);const a=sim.sample()[i];
  assert.equal(a.phase,'Departing');
  assert.ok(a.speed>0&&a.from===r.ports[0]);
  sim.clock[i]=26+r.legs[0].time/2;
  assert.equal(sim.sample()[i].phase,'At sea');
  sim.preview(r.id,r.ports[1],'arrival');
  assert.equal(sim.sample()[i].phase,'Approaching berth');
  sim.clock[i]=26+r.legs[0].time-.1;
  const b=sim.sample()[i];sim.tick(.2);const c=sim.sample()[i];
  assert.ok(haversine(b.lat,b.lon,c.lat,c.lon)<.3);
  assert.equal(c.phase,'Berthed');
  assert.equal(c.from,r.ports[1]);
  sim.tick(27);assert.equal(sim.sample()[i].phase,'Departing');
 }
});

test('maritime watch actually shows the model at the selected stage and culls distant ships',()=>{
 const s=new ShippingView(new THREE.Scene(),new Frame(33.7552,-118.2165));
 const p=s.sim.preview('PC101','Long Beach','berth');
 s.update(.05,p);
 const a=s.vessels[0],b=s.vessels[1];
 assert.ok(a.group.visible&&!b?.group.visible&&!a.wake.visible);
 assert.match(s.nearby,/Pacific Meridian · Berthed/);
 const size=new THREE.Box3().setFromBufferAttribute(a.hullMesh.geometry.attributes.position).getSize(new THREE.Vector3());
 assert.ok(size.z>=164&&size.z<166&&size.x>=25&&size.x<27);
 const app=s.sim.preview('PC101','Long Beach','arrival');
 s.update(.05,app);assert.ok(a.wake.visible);
 assert.match(s.nearby,/Approaching berth/);
 s.reset(new Frame(0,0));s.update(.05,{lat:0,lon:0});
 assert.ok(!a.group.visible&&!b?.group.visible&&!s.nearby);
});

test('fictional road units are capped, depart on the legal direction, and do not require any live feed',()=>{
 for(const n of [2,3]){
  const traffic=new Traffic({r_class:[3,3,3],r_dir:[1,1,1],r_vstart:[0,2,4,6],r_v:[150,0,220,0,180,50,245,50,250,-80,280,-80]},
    {services:{police:1,relief:n===3?1:0},groundAt:()=>12,maxCars:5,maxPeds:0,rng:(()=>{let k=1;return ()=>((k++*17)%31)/31;})()});
  const player={x:0,z:0}; for(let i=0;i<40;i++)traffic.update(.1,player);
  const units=traffic.cars.filter(x=>x.service);
  assert.equal(units.length,n-1);
  assert.equal(units[0].service,'police');
  assert.ok(units.every(x=>x.dir===1&&Math.abs(x.y-12.97)<.001));
  assert.ok(traffic.cars.length<=traffic.maxCars);
 }
});
