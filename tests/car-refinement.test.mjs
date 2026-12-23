import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CAR_MODELS,buildCarGeometry,axlesOf } from '../src/world/cars.js';
import { CrowdView } from '../src/world/crowdview.js';
import { Vehicle,SPECS } from '../src/sim/vehicle.js';
import { sweepCar,carImpact } from '../src/sim/car-contact.js';
import { CarInterior,cabinPlacement } from '../src/world/carinterior.js';

const sedan=CAR_MODELS.find(m=>m.id==='sedan'),bus=CAR_MODELS.find(m=>m.id==='bus');
test('neutral glass and detail geometry, hub-centred wheels, distinct passenger and cargo proportions',()=>{
 for(const m of CAR_MODELS){
  const g=buildCarGeometry(m);
  assert.ok(g.shell.attributes.position.count>100&&g.trim.attributes.position.count>100,m.id);
  assert.equal(g.wheelSockets.length,4);
  assert.equal(g.wheelSockets.filter(w=>w.front).length,2);
  assert.equal(g.lights.length,4);
  assert.ok(g.wheelSockets[0].z<g.wheelSockets[2].z);
  assert.ok(g.trim.attributes.color.array.some(v=>v<.2));
  assert.ok(g.shell.attributes.color.array.every(v=>v===1));
  g.wheelUnit.computeBoundingBox();
  assert.ok(Math.abs(g.wheelUnit.boundingBox.min.y+m.wheel)<.025);
  assert.ok(Math.abs(g.wheelUnit.boundingBox.max.y-m.wheel)<.025);
 }
});
test('ambient detailed wheel matrices roll with travelled distance and far vehicles retain static wheels',()=>{
 const scene=new THREE.Scene(),traffic={hour:22,peds:[],cars:[],cls:[5],segPoly:[0]},physics={bodies:[]},event={on(){}};
 const a={id:1,car:{model:sedan,paint:0x240808},kind:'car',x:0,y:.75,z:0,hx:0,hz:-1,speed:8,target:8};
 const far={...a,id:2,z:-230};
 traffic.cars=[a,far];
 const c=new CrowdView(scene,traffic,physics,event,{});
 c._draw(.033,{x:0,y:1,z:0});
 const cm=c.carById.get('sedan'),initial=new THREE.Matrix4();cm.wheelUnit.getMatrixAt(0,initial);
 assert.equal(cm.wheelUnit.count,4);assert.equal(cm.wheels.count,1);assert.equal(cm.mesh.count,1);assert.equal(cm.trim.count,1);assert.equal(cm.far.count,1);assert.equal(cm.farTrim.count,1);assert.ok(cm.far.geometry.index.count<cm.mesh.geometry.index.count*.6,'the far copy is lighter');
 a.z=-.8;c._draw(.10,{x:0,y:1,z:0});
 const next=new THREE.Matrix4();cm.wheelUnit.getMatrixAt(0,next);
 assert.notEqual(a.wheelRoll,0);assert.notDeepEqual(next.elements,initial.elements);
 assert.equal(c.carLampMesh.count,4);
 c.night=0;a.target=0;c._draw(.033,{x:0,y:1,z:0});
 assert.equal(c.carLampMesh.count,2);
});
test('swept vehicle collision detects a bumper hit, not adjacent lanes or different levels',()=>{
 const from={x:0,y:0,z:0,yaw:0},to={x:0,y:0,z:-9,yaw:0},parked={x:0,y:0,z:-7,yaw:0};
 const h=sweepCar(from,to,sedan,parked,sedan);
 assert.ok(h&&h.t>0&&h.t<1);
 assert.equal(sweepCar(from,to,sedan,{...parked,x:3.5},sedan),null);
 assert.equal(sweepCar(from,to,sedan,{...parked,y:7},sedan),null);
 assert.ok(sweepCar(from,to,sedan,{...parked,yaw:Math.PI/2},bus));
});
test('impact impulse respects relative velocity, momentum, and heavier vehicles resist acceleration',()=>{
 const r=carImpact([0,-20],[0,0],1500,1500,[0,1]);
 assert.ok(r.closing===20&&r.energy>100000);
 assert.ok(Math.abs((r.a[1]+r.b[1])*1500+30000)<1e-7);
 assert.ok(Math.abs(r.a[1])<20&&Math.abs(r.b[1])<20);
 const heavy=carImpact([0,-20],[0,0],1500,13000,[0,1]);
 assert.ok(Math.abs(heavy.b[1])<Math.abs(r.b[1]));
 assert.equal(carImpact([0,20],[0,0],1500,1500,[0,1]).energy,0);
});
test('each civilian model has model-specific driving numbers and cockpit seats are placed by vehicle type',()=>{
 for(const m of CAR_MODELS)assert.ok(SPECS[m.id],m.id);
 const env={groundAt:()=>0};const a=new Vehicle('coupe',0,0,0,0),b=new Vehicle('bus',0,0,0,0);
 for(let i=0;i<120;i++){a.update(.033,{throttle:1,steer:.25},env);b.update(.033,{throttle:1,steer:.25},env);}
 assert.ok(a.speed>b.speed&&Math.abs(a.roll)>0);
 assert.ok(cabinPlacement(bus,bus.w).forward>3);
 const c=new CarInterior(new THREE.Scene());
 c.update(b,bus.w,0x294f8a,1,bus);
 assert.ok(c.eye(b,bus.w,1,bus).p[1]>1.8);
 assert.ok(c.wheel.position.x>0);
 assert.ok(c.needles.every(n=>Number.isFinite(n.rotation.z)));
});

test('empty streets allocate no car geometry; first model enters and disappears without losing its actual mesh',()=>{
 const scene=new THREE.Scene(),traffic={hour:12,peds:[],cars:[],cls:[5],segPoly:[0]},physics={bodies:[]},bus={on(){}};
 const c=new CrowdView(scene,traffic,physics,bus,{});const cm=c.carById.get('sedan');
 assert.ok(c.carModels.every(r=>!r.g));assert.ok(c.group.every(m=>!m.visible));
 traffic.cars=[{id:1,car:{model:sedan,paint:0x240808},x:0,y:.75,z:0,hx:0,hz:-1,speed:8,target:8}];
 c._draw(.016,{x:0,y:1,z:0});assert.ok(cm.g&&cm.mesh.visible&&cm.wheelUnit.visible);assert.ok(!cm.dent.visible);
 assert.equal(c.carModels.filter(r=>r.g).length,1);
 c.setVisible(false);c._draw(.016,{x:0,y:1,z:0});assert.ok(!cm.mesh.visible);
 c.setVisible(true);assert.ok(cm.mesh.visible);
 const g=cm.g;traffic.cars=[];c._draw(.016);assert.ok(!cm.mesh.visible&&cm.g===g);
});
