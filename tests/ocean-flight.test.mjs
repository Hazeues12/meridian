import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeFlightState,stepFlight } from '../src/hero/flight.js';
import { WaterResponse,pulseHeight } from '../src/sim/water-response.js';
import { HeightField } from '../src/world/heightfield.js';
import { readPack } from '../src/data/pack.js';
import { FLIGHT_DIVE_SITES } from '../src/world/underwater.js';

const O={groundAt:()=>0,oceanBed:()=>-130};
const step=(s,i,n,e=O)=>{const ev=[];for(let j=0;j<n;j++)ev.push(...stepFlight(s,i,1/30,e));return ev;};

test('ocean entry emits once, slows a high-speed player and allows submerged flight and resurfacing',()=>{
 const s=makeFlightState(0,22,0);s.tier=4;s.vy=-2200;
 const entry=step(s,{aimPitch:-1.3,throttle:1},1).find(x=>x.kind==='water-enter');
 assert.ok(entry&&entry.down>300);
 assert.ok(s.y<0&&s.depth>0&&s.speed<150);
 step(s,{aimYaw:1,aimPitch:0,throttle:1},35);
 assert.ok(s.x>35&&s.depth>0&&s.y>-129.01);
 const exit=step(s,{aimPitch:0,lift:1},120);
 assert.ok(exit.some(x=>x.kind==='water-exit'));
 assert.equal(s.depth,0);
});

test('land is never mistaken for sea; the seabed and shore block movement',()=>{
 const s=makeFlightState(0,9,0);s.tier=2;
 assert.equal(step(s,{lift:-1},100,{groundAt:()=>0,oceanBed:()=>null}).some(x=>x.kind==='water-enter'),false);
 assert.ok(s.y>=1);
 const p=makeFlightState(-3,-16,0);
 const env={groundAt:()=>0,oceanBed:(x)=>x<0?-19:null};
 step(p,{aimYaw:Math.PI/2,aimPitch:0,throttle:1,lift:-1},100,env);
 assert.ok(p.y>=-18.0002&&p.y<0&&p.x<0);
});

test('stronger impacts make larger bounded waves, and skims do not make wakes on land',()=>{
 const r=new WaterResponse();
 const a=r.impact({kind:'water-enter',point:[0,0,0],speed:42,down:16});
 const b=r.impact({kind:'water-enter',point:[50,0,0],speed:1500,down:1400});
 assert.ok(b.big&&b.amp>a.amp&&b.amp<=7);
 assert.ok(pulseHeight(b,57,0,0)>4);
 assert.ok(pulseHeight(b,1000,0,0)<.01);
 r.skim({x:0,y:1,z:0},{x:60,y:1,z:0},180,()=>false);assert.equal(r.wakes.length,0);
 r.skim({x:0,y:1,z:0},{x:60,y:1,z:0},180,()=>true);assert.ok(r.wakes[0]?.width>5);
 r.advance(20);assert.equal(r.pulses.length+r.wakes.length,0);
});

test('real offline global pack yields shallow shelf and deep Pacific seabed; Manhattan remains dry',()=>{
 const f=new HeightField(readPack(fs.readFileSync('data/world.pack')),readPack(fs.readFileSync('data/nyc.pack')));
 for(const site of FLIGHT_DIVE_SITES)assert.ok(f.oceanBed(site.lat,site.lon)<-5,site.name);
 const p=FLIGHT_DIVE_SITES.find(s=>s.id==='pacific');assert.ok(f.oceanBed(p.lat,p.lon)<-500);
 assert.equal(f.oceanBed(40.758,-73.9855),null);
});
