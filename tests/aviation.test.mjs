import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {AIRPORTS,CIRCUITS,AirTraffic,JET,LEGS,LEG_SLOT} from '../src/sim/aviation.js';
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

test('solid airliner geometry has closed wings, stabilizers and fuselage, finite window transforms',()=>{
 const j=makeAirliner(undefined,{fused:false}),solid=[];j.body.traverse(o=>{if(o===j.fuselage||o.name.startsWith('Solid')||o.name==='Wingtip')solid.push(o);});
 assert.equal(solid.length,8);
 for(const {geometry:g,name} of solid){
  const edges=new Map();for(let i=0;i<g.index.count;i+=3){
   const tri=[g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2)];
   for(let k=0;k<3;k++){const [a,b]=[tri[k],tri[(k+1)%3]].sort((a,b)=>a-b),key=a+':'+b;edges.set(key,(edges.get(key)??0)+1);}
  }
  assert.ok([...edges.values()].every(n=>n===2),name+' must have no open edge');
  assert.ok([...g.attributes.normal.array].every(Number.isFinite));
  const b=g.boundingBox.getSize(new THREE.Vector3());assert.ok(Math.min(b.x,b.y,b.z)>.05,name+' must be volumetric');
 }
 const strips=j.body.children.filter(o=>o.name==='Cabin window strip');
 assert.equal(strips.length,2);assert.equal(strips.reduce((n,o)=>n+o.count,0),52);
 for(const strip of strips)assert.ok([...strip.instanceMatrix.array].every(Number.isFinite));
 const panes=j.body.children.filter(o=>o.name==='Surface conforming cockpit windscreen');
 assert.equal(panes.length,2);
 for(const pane of panes){assert.ok(pane.geometry.index.count>300);assert.ok([...pane.geometry.attributes.position.array].every(Number.isFinite));}

});
test('airport preview retains passengers and independently animates wheels and fans',()=>{
 const scene=new THREE.Scene(),frame=new Frame(AIRPORTS[0].lat,AIRPORTS[0].lon),v=new Aviation(scene,frame);
 let p=v.preview('JFK','boarding');v.update(.02,p);
 const j=v.jets.find(j=>j?.root.visible&&j.stairs.visible);
 assert.ok(j);assert.equal(j.queue.length,JET.passengers);assert.equal(j.seats.length,JET.passengers);
 p=v.preview('JFK','takeoff');v.update(.02,p);v.update(.1,p);
 const jet=v.jets.find(j=>j?.root.visible&&j.gear.visible&&j.rollAngle>0);
 assert.ok(jet,'actual ground roll must spin wheels');assert.equal(jet.wheels.length,6);
 assert.ok(jet.wheels.every(w=>w.rotation.x>0&&w.rotation.y===0));
 assert.ok(jet.fans.every(f=>f.rotation.z>0));
 p=v.preview('JFK','cabin');v.update(.02,p);
 assert.ok(v.jets.some(j=>j?.root.visible&&j.fuselage.material.transparent),'cabin cutaway remains intact');
});

test('airport night lights use bounded, colored instancing and follow local sunlight at every circuit',()=>{
 for(const a of AIRPORTS){
  const scene=new THREE.Scene(),frame=new Frame(a.lat,a.lon),v=new Aviation(scene,frame);
  const player=v.preview(a.id,'boarding');assert.ok(player);
  v.update(.02,player,-.6);
  const view=v.scenery.find(r=>r.a.id===a.id).view;
  assert.ok(view,a.id+' airport geometry is loaded');
  const lamps=view.getObjectByName('Generated airport night lights');
  assert.ok(lamps.visible,a.id);
  assert.ok(lamps.children.length>=1&&lamps.children.length<=3);
  for(const batch of lamps.children){
   assert.ok(batch.isInstancedMesh&&batch.count>0&&batch.count<=5000);
   assert.ok([...batch.instanceMatrix.array].every(Number.isFinite));
  }
  assert.ok(lamps.children.some(b=>b.name==='Airport runway lights'));
  v.update(.8,player,.7);
  assert.equal(lamps.visible,false,a.id+' daylight lights turn off');
 }
});

test('boarding is monotonic and parked passengers descend instead of walking into the aircraft',()=>{
 const a=AIRPORTS[0],v=new Aviation(new THREE.Scene(),new Frame(a.lat,a.lon));
 const player=v.preview(a.id,'boarding');
 v.update(0,player);
 let j=v.jets.find(j=>j?.root.visible&&j.stairs.visible);
 assert.ok(j); const start=j.queue[0].person.position.clone();
 // Stay within first passenger's boarding interval.
 v.sim.time+=.25;v.update(0,player);
 assert.ok(j.queue[0].person.position.x>start.x);
 assert.ok(j.queue[0].person.position.y>=start.y);
 const from=LEGS.find(l=>l.to.id===a.id),index=LEGS.indexOf(from);
 v.sim.time=0;
 v.sim.offsets[0]=from.t.park+.2;
 v.update(.02,player);
 j=v.jets[index];
 assert.ok(j?.stairs.visible);
 const p0=j.queue[17].person.position.clone();
 assert.ok(j.queue[17].person.visible);
 v.sim.time+=.3;v.update(0,player);
 assert.ok(j.queue[17].person.position.x<p0.x);
 assert.ok(j.queue[17].person.position.y<=p0.y);
 assert.equal(j.queue[17].person.rotation.y,-Math.PI/2);
 assert.ok(j.seats.slice(0,17).every(x=>x.visible));
});

test('airport watch points toward the actual jet on every departure and approach',()=>{
 for(const airport of AIRPORTS){
  for(const mode of ['boarding','cabin','takeoff','arrival']){
   const sim=new AirTraffic(),camera=sim.preview(airport.id,mode);
   const phase={boarding:'Boarding',cabin:'Pushback',takeoff:'Takeoff roll',arrival:'On approach'}[mode];
   const flight=sim.sample().find(p=>p.phase===phase&&(mode==='arrival'?p.to===airport.id:p.from===airport.id));
   assert.ok(flight,airport.id+' '+mode);
   const point=airport.frame.toLocal(camera.lat,camera.lon),jet=airport.frame.toLocal(flight.lat,flight.lon);
   const range=Math.hypot(jet.x-point.x,jet.z-point.z);
   assert.ok(range<135&&range>18,airport.id+' '+mode+' '+range);
   const bearing=Math.atan2(jet.x-point.x,-(jet.z-point.z));
   const difference=Math.atan2(Math.sin(bearing-camera.yaw),Math.cos(bearing-camera.yaw));
   assert.ok(Math.abs(difference)<.42,'camera sees the jet instead of the empty runway');
   assert.ok(Number.isFinite(camera.viewPitch));
  }
 }
});

test('airport watch tracks the selected aircraft and immediately releases on movement or look',()=>{
 const a=AIRPORTS[0],frame=new Frame(a.lat,a.lon),v=new Aviation(new THREE.Scene(),frame);
 const player=v.preview(a.id,'takeoff'),local=frame.toLocal(player.lat,player.lon),fs={...local,y:player.alt},aim={yaw:player.yaw,pitch:player.viewPitch};
 assert.ok(v.watchTarget);
 for(let i=0;i<50;i++){v.update(.04,player);v.trackCamera(.04,player,fs,aim,{});}
 const jet=v.now.find(p=>p.id===v.watchTarget),q=frame.toLocal(jet.lat,jet.lon);
 const error=Math.atan2(Math.sin(Math.atan2(q.x-fs.x,-(q.z-fs.z))-aim.yaw),Math.cos(Math.atan2(q.x-fs.x,-(q.z-fs.z))-aim.yaw));
 assert.ok(Math.abs(error)<.12,'moving jet stays centered');
 const yaw=aim.yaw;v.trackCamera(.04,player,fs,aim,{mouseMoved:true});
 assert.equal(v.watchTarget,null);assert.equal(aim.yaw,yaw);
 v.preview(a.id,'arrival');v.trackCamera(.04,player,fs,aim,{throttle:1});assert.equal(v.watchTarget,null);
});

test('new South and Southeast Asia and Gulf airports have real mapped data and uninterrupted flight phases',()=>{
 const ids=['DEL','BOM','SIN','KUL','DXB','DOH'];
 for(const id of ids){
  const a=AIRPORTS.find(a=>a.id===id);assert.ok(a,id);
  assert.ok(a.taxi.length>=100&&a.apron.length>=4&&a.gates.length>0);
  assert.ok(a.ops.out.length>3&&a.ops.in.length>3);
  assert.deepEqual(a.ops.out.at(-1),a.runway.a);
  for(const r of a.runways)assert.ok(r.width>35&&distance(r.a,r.b)>2000);
 }
 // Every sampled leg preserves a positive distance between both simulated
 // aircraft. This is a game simulation, not a traffic separation service.
 for(const c of CIRCUITS.slice(-3)){
  let min=Infinity;
  for(let t=0;t<c.slot;t+=4){
   const a=c.legs[0].pose(t),b=c.legs[1].pose(t);
   min=Math.min(min,Math.hypot(haversine(a.lat,a.lon,b.lat,b.lon),a.altitudeMSL-b.altitudeMSL));
  }
  assert.ok(min>80,c.region+' separation '+min);
 }
 // Each new airport supports all four watch modes.
 for(const id of ids){
  const sim=new AirTraffic();
  for(const mode of ['boarding','cabin','takeoff','arrival']){
   const view=sim.preview(id,mode);assert.ok(view);assert.ok(Number.isFinite(view.alt));
   const phase={boarding:'Boarding',cabin:'Pushback',takeoff:'Takeoff roll',arrival:'On approach'}[mode];
   const v=sim.sample().find(v=>v.phase===phase&&(mode==='arrival'?v.to===id:v.from===id));
   assert.ok(v,id+': '+mode);
  }
 }
});
