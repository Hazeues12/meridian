import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {regionAt,WORLD_HUBS} from '../src/data/world-regions.js';
import {Traffic} from '../src/sim/traffic.js';
import {pickCar} from '../src/world/cars.js';
import {CarInterior} from '../src/world/carinterior.js';
import {AIRPORTS,CIRCUITS,AirTraffic} from '../src/sim/aviation.js';
import {distance} from '../src/sim/aviation-path.js';
import {Shipping} from '../src/sim/shipping.js';
import {ShippingView} from '../src/world/shipping.js';
import {Frame,haversine} from '../src/core/geo.js';

test('world hubs resolve local traffic sides, without applying US rules to the ocean',()=>{
 const expected={London:-1,Paris:1,Tokyo:-1,'Hong Kong':-1,'Rio de Janeiro':1,Nairobi:-1,'Cape Town':-1,Sydney:-1,Auckland:-1,Toronto:1,Mumbai:-1,'New York':1,Cairo:1,Miami:1};
 for(const h of WORLD_HUBS){
  const p=regionAt(h.lat,h.lon);
  assert.ok(p.country!=='Unmapped / open water',h.name);
  if(h.name in expected)assert.equal(p.side,expected[h.name],h.name);
 }
 assert.equal(regionAt(0,-140).side,null);
 assert.equal(regionAt(22.55,114.06).side,1); // Shenzhen, not Hong Kong
 assert.equal(regionAt(40.02,116.42).country,'China');
 assert.equal(regionAt(4.711,-74.072).country,'Colombia');
 assert.equal(regionAt(52.52,13.405).style,'europe');
});

test('lane placement mirrors direction, preserves one-way roads, and car interiors put the wheel on the local side',()=>{
 for(const [lat,lon,s] of [[51.5074,-.1278,-1],[48.8566,2.3522,1]]){
  const t=new Traffic({r_class:[3],r_vstart:[0,2],r_dir:[1],r_v:[0,30,0,-50]}, {rng:()=>.5,locateProfile:()=>regionAt(lat,lon)});
  const a=t.spawn('car',0);
  assert.equal(a.dir,1);
  assert.equal(Math.sign(a.x),s);
  assert.equal(a.driverSide,-s);
  const c=new CarInterior(new THREE.Scene()),v={yaw:0,x:0,y:0,z:0,steer:0};
  c.update(v,1.85,null,a.driverSide);
  assert.equal(Math.sign(c.eye(v,1.85,a.driverSide).p[0]),-s);
  assert.equal(Math.sign(c.wheel.position.x),-s);
 }
 const counts=(region,cls)=>Array.from({length:500},(_,i)=>pickCar(i,cls,region).model.id).filter(k=>k==='pickup').length;
 assert.ok(counts('north',3)>counts('europe',3)*2);
});

test('eight non-US air circuits have mapped ground paths and run all phases independently',()=>{
 assert.equal(AIRPORTS.length,18);assert.equal(CIRCUITS.length,9);
 const a=new AirTraffic();a.update(.07);const baseline=a.sample().filter(x=>x.id.startsWith('ML'));
 for(const c of CIRCUITS.slice(1)){
  assert.ok(c.airports.every(p=>p.runways.length>=1&&p.taxi.length>=40&&p.gates.length>=1&&p.apron.length>=4));
  assert.ok(c.airports.every(p=>distance(p.runway.a,p.runway.b)>2200&&p.ops.depGap<140&&p.ops.arrGap<51));
  for(const l of c.legs){
   const {t}=l;
   for(const [at,expected] of [[1,'Boarding'],[t.push+1,'Pushback'],[t.taxi+1,'Taxi out'],[t.takeoff+5,'Takeoff roll'],
    [t.approach+1,'On approach'],[t.land+1,'Landing roll'],[t.arriveTaxi+1,'Taxi in'],[t.park+1,'Parked']]){
     const m=l.pose(at);assert.equal(m.phase,expected,l.from.id);assert.ok(Number.isFinite(m.altitudeMSL)&&Number.isFinite(m.lat));
   }
   const p=a.preview(l.from.id,'boarding'),flights=a.sample().filter(x=>x.from===l.from.id);
   assert.equal(flights[0].phase,'Boarding');assert.ok(haversine(p.lat,p.lon,flights[0].lat,flights[0].lon)<120);
  }
 }
 assert.deepEqual(a.sample().filter(x=>x.id.startsWith('ML')),baseline);
});

test('international ferries can be watched docked or approaching, and distant assets are lazy',()=>{
 const sim=new Shipping(),routes=sim.routes.filter(r=>r.kind==='ferry');
 assert.equal(routes.length,5);
 for(const r of routes){
  assert.ok(r.legs.every(l=>l.total>1000&&l.time>l.total/r.cruise));
  for(const port of r.ports){
   const p=sim.preview(r.id,port,'berth'), dock=sim.sample().find(v=>v.id===r.id);
   assert.equal(dock.phase,'Berthed');assert.ok(haversine(p.lat,p.lon,dock.lat,dock.lon)<180);
   sim.preview(r.id,port,'arrival');assert.equal(sim.sample().find(v=>v.id===r.id).phase,'Approaching berth');
  }
 }
 const v=new ShippingView(new THREE.Scene(),new Frame(22.287,114.161));
 const p=v.sim.preview('EA420','Central Pier','berth');v.update(.05,p);
 assert.match(v.nearby,/Pearl Harbour Ferry/);assert.equal(v.vessels.filter(Boolean).length,1);
});

test('ferry departure previews put the viewer over mapped water at both Hong Kong terminals',async()=>{
 const {mappedHarborWater}=await import('../src/world/heightfield.js');
 const sim=new Shipping();
 for(const dock of ['Central Pier','Tsim Sha Tsui']){
  const p=sim.preview('EA420',dock,'departure',mappedHarborWater);
  assert.ok(mappedHarborWater(p.lat,p.lon)&&p.overWater,dock);
  assert.ok(p.pitch<-.20&&p.alt<30);
  assert.equal(sim.sample().find(s=>s.id==='EA420').phase,'Departing');
 }
});

test('finer country geometry retains small states and prevents date-line claims across an ocean',()=>{
 for(const [name,lat,lon,side] of [
  ['Switzerland',46.21,6.14,1],['Faroe Islands',62.03002,-6.82003,1],
  ['Vanuatu',-17.733,168.317,1],['Samoa',-13.842,-171.739,-1],
  ['Saint Helena',-15.959,-5.717,-1],['Guam',13.47,144.75,1],
  ['Republic of the Congo',-4.25724,15.28274,1],
  ['Liechtenstein',47.134,9.517,1],['Monaco',43.753,7.407,1],
  ['Vatican City',41.902357,12.457291,1],['Macao',22.193444,113.539657,-1],
  ['Kiribati',1.32780,172.97696,-1],['Marshall Islands',7.08971,171.38027,1],
  ['Fiji',-17.6161,177.46662,-1],['Fiji',-17.6161,-182.53338,-1],
  ['Antarctica',-77.73228,166.86942,null],
 ]){
  const p=regionAt(lat,lon);
  assert.equal(p.country,name,lat+','+lon);
  assert.equal(p.side,side,name);
 }
 assert.equal(regionAt(41.902,12.434).country,'Italy');
 assert.equal(regionAt(22.223,113.509).country,'China');
 assert.equal(regionAt(-16.5,-29.175).id,0,'Fiji does not extend into the Atlantic');
 assert.equal(regionAt(0,-140).id,0);
});

test('known centroid errors in the world pack get valid local map display points',async()=>{
 const {correctCountryAnchor}=await import('../src/data/country-anchors.js');
 for(const [name,lat,lon] of [
  ['Fiji',-16.522,-29.175],['Russia',56.382,193.216],['Vietnam',16.651,106.301],
  ['Marshall Is.',7.106,171.188],['Br. Indian Ocean Ter.',-7.331,72.445],['Israel',31.461,35.004],
 ]){
  const a=correctCountryAnchor({name,lat,lon});
  assert.ok(Math.abs(a.lon)<=180,'canonical longitude');
  assert.equal(regionAt(a.lat,a.lon).sourceName,name);
 }
});
