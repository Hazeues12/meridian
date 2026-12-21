import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CoastGrid, CoastalResponse, SURGE_DEMO } from '../src/sim/coastal.js';
import { environmentalVelocity, relativeDrag } from '../src/sim/environment-forces.js';
import { HeightField } from '../src/world/heightfield.js';
import { readPack } from '../src/data/pack.js';
import { Frame } from '../src/core/geo.js';
import { Vehicle } from '../src/sim/vehicle.js';
import { Physics } from '../src/sim/physics.js';

test('closed grid conserves water while flooding connected low ground',()=>{
 const g=new CoastGrid(0,0,{n:15,cell:10,groundAt:()=>0,isSea:()=>false});
 const i=g.index(-30,0);g.depth[i]=3;
 for(let j=0;j<18;j++)g.step(.18);
 assert.ok(Math.abs(g.depth.reduce((s,x)=>s+x,0)-3)<.0001);
 assert.ok(g.at(-20,0)?.depth>0);
 assert.ok(g.depth[i]<3);
});

test('ridge and disconnected depression do not fill; receding source leaves less water',()=>{
 const g=new CoastGrid(0,0,{n:21,cell:10,groundAt:x=>Math.abs(x)<1?10:x>0?-1:0,isSea:x=>x< -34});
 for(let j=0;j<150;j++)g.step(.18,()=>3);
 assert.ok(g.at(-20,0)?.depth>.5);
 assert.equal(g.at(10,0),null);
 const wet=g.volume;
 for(let j=0;j<250;j++)g.step(.18,()=>0,.025);
 assert.ok(g.volume<wet*.5);
});

test('the bundled harbor drill floods mapped low terrain and leaves high terrain dry',()=>{
 const pack=p=>readPack(fs.readFileSync(new URL('../data/'+p,import.meta.url)));
 const hf=new HeightField(pack('world.pack'),pack('nyc.pack'));
 const frame=new Frame(SURGE_DEMO.lat,SURGE_DEMO.lon);
 const s=new CoastalResponse((x,z)=>{const q=frame.toLL(x,z);return Math.max(0,hf.heightAt(q.lat,q.lon));},(x,z)=>{const q=frame.toLL(x,z);return hf.oceanBed(q.lat,q.lon)!=null},41);
 assert.equal(s.start(0,0,5),true);
 for(let i=0;i<155;i++)s.advance(.11,{x:6,z:-4});
 assert.ok(s.grid.wet>10);
 assert.ok(s.grid.max>1);
 for(let i=0;i<s.grid.size;i++)if(s.grid.floor[i]>6)assert.equal(s.grid.depth[i],0);
 s.reset();assert.equal(s.at(0,0),null);
});

test('air drag follows relative velocity, falls use Earth gravity, flood pushes loose bodies',()=>{
 const still=relativeDrag(9000,0,0,12,0,0,.07,.45);
 assert.ok(still[0]>12&&still[0]<100);
 const wet={coastalAt:()=>({level:2.5,vx:3,vz:-2}),windAt:()=>({x:0,z:0})};
 const a=environmentalVelocity([0,0,0],{x:0,y:1,z:0,r:1,m:10,kind:'plank'},wet,.08);
 assert.ok(a[0]>0&&a[2]<0&&a[1]>0);
 const p=new Physics({groundAt:()=>0,windAt:()=>({x:14,z:0})});
 const l=p.add({pos:[0,25,0],radius:.85,mass:4}),h=p.add({pos:[0,25,100],radius:.85,mass:450});
 for(let i=0;i<60;i++)p.step(1/60);
 assert.ok(l.x>3*h.x&&h.y<22);
});

test('rain reduces cornering grip; flood drags a moving car and nudges a stopped one',()=>{
 const env={groundAt:()=>0}, dry=new Vehicle('sedan',0,0,0,0),wet=new Vehicle('sedan',0,0,0,0);
 dry.v=wet.v=26;
 for(let j=0;j<25;j++){dry.update(.03,{steer:.2,throttle:0},env);wet.update(.03,{steer:.2,throttle:0},{...env,roadWet:()=>1});}
 assert.ok(wet.yaw<dry.yaw*.9&&wet.skid>dry.skid);
 wet.update(.04,{steer:0,throttle:0},{...env,coastalAt:()=>({depth:1.8,vx:3,vz:0})});
 assert.ok(wet.v<dry.v*.95);
 const parked=new Vehicle('sedan',0,0,0,0);
 parked.update(.04,{},{...env,coastalAt:()=>({depth:1.8,vx:3,vz:0})});
 assert.ok(parked.x>.01);
});

test('an emergency can hold a surge at full strength, then let it drain', async () => {
  const { CoastalResponse } = await import('../src/sim/coastal.js');
  const C = new CoastalResponse(() => 1, (x) => x < 0, 31);
  assert.ok(C.start(0, 0, 4, 'Storm surge')); assert.ok(C.hold(4));
  for (let t = 0; t < 200; t++) C.advance(1, { x: 0, z: 0 });
  assert.ok(C.grid && C.grid.wet > 0, 'still flooded after 200 s while held');
  assert.equal(C.start(10, 0, 3), false, 'nothing else can take the coast meanwhile');
  C.release(); for (let t = 0; t < 120; t++) C.advance(1, { x: 0, z: 0 });
  assert.equal(C.grid, null, 'gone once released');
});
