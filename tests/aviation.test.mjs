import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {AIRPORTS,AirTraffic,JET,LEGS,LEG_SLOT} from '../src/sim/aviation.js';
import {haversine,Frame} from '../src/core/geo.js';
import {distance} from '../src/sim/aviation-path.js';
import {Aviation,makeAirliner} from '../src/world/aviation.js';

test('both real airport layouts include runway, taxiway, and apron geometry',()=>{
 for(const a of AIRPORTS.slice(0,2)){
  assert.ok(a.runways.length>=4 && a.taxi.length>100 && a.apron.length>10 && a.gates.length>50);
  assert.ok(distance(a.runway.a,a.runway.b)>2900);
  assert.deepEqual(a.ops.out.at(-1),a.runway.a);
  assert.ok(a.ops.exit > 1500 && a.ops.exit < distance(a.runway.a,a.runway.b));
  assert.ok(a.ops.depGap<100 && a.ops.arrGap<2);
 }
});
test('each autonomous leg boards, pushes, taxis, flies, lands, taxis in, parks and unloads',()=>{
 for(const l of LEGS){
  const {t}=l,phase=(s)=>l.pose(s).phase;
  assert.equal(phase(1),'Boarding');assert.ok(l.pose(24).passengers>l.pose(1).passengers);
  assert.equal(phase(t.push+1),'Pushback');
  assert.equal(phase(t.taxi+1),'Taxi out');
  assert.equal(phase(t.takeoff+5),'Takeoff roll');
  assert.ok(Math.abs(l.pose(t.air-.001).speed-JET.rotate)<.01);
  assert.ok(l.pose(t.air+70).altitudeMSL>300);
  assert.equal(phase(t.approach+1),'On approach');
  assert.equal(phase(t.land+1),'Landing roll');
  assert.equal(phase(t.arriveTaxi+1),'Taxi in');
  assert.equal(phase(t.park+1),'Parked');
  assert.equal(l.pose(t.park+26).passengers,0);
  assert.ok(l.airKm>280&&l.airKm<380);
  for(const b of Object.values(t)){
    const a=l.pose(b-.01),c=l.pose(b+.01);
    assert.ok(haversine(a.lat,a.lon,c.lat,c.lon)<5,a.phase+' to '+c.phase);
    assert.ok(Math.abs(a.altitudeMSL-c.altitudeMSL)<3);
  }
  const parked=l.pose(LEG_SLOT-.01), next=LEGS.find(other=>other.from===l.to).pose(0);
  assert.ok(haversine(parked.lat,parked.lon,next.lat,next.lon)<.01,'turnaround has no jump');
 }
});
test('two simulated shuttles remain separated along the route',()=>{
 const a=new AirTraffic();let minimum=Infinity;
 for(let t=0;t<LEG_SLOT*2;t+=1){
   a.time=t;const [p,q]=a.sample();
   const sep=Math.hypot(haversine(p.lat,p.lon,q.lat,q.lon),p.altitudeMSL-q.altitudeMSL);
   minimum=Math.min(minimum,sep);
 }
 assert.ok(minimum>450,'minimum separation '+minimum);
});
test('airliner is life-size with actual animated-seat placeholders and viewers can find flights',()=>{
 const j=makeAirliner(), box=new THREE.Box3().setFromObject(j.root),size=box.getSize(new THREE.Vector3());
 assert.ok(Math.abs(size.z-JET.length)<.01);
 assert.ok(Math.abs(size.x-JET.wingspan)<.6);
 assert.equal(j.queue.length,JET.passengers);assert.equal(j.seats.length,JET.passengers);
 const scene=new THREE.Scene(), frame=new Frame(AIRPORTS[0].lat,AIRPORTS[0].lon),v=new Aviation(scene,frame);
 for(const mode of ['boarding','cabin','takeoff','arrival']){
   const p=v.preview('JFK',mode);assert.ok(Number.isFinite(p.yaw));
   v.update(.02,p);
   assert.ok(v.nearby.includes(mode==='boarding'?'Boarding':mode==='cabin'?'Pushback':mode==='takeoff'?'Takeoff roll':'On approach'),v.nearby);
 }
 assert.ok(v.scenery[0].view.children.some(o=>o.isInstancedMesh));
});
