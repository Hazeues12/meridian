import test from 'node:test';
import assert from 'node:assert/strict';
import {DiveTransition} from '../src/world/dive-transition.js';
import {ChaseCamera} from '../src/hero/chasecam.js';
import {PerspectiveCamera} from 'three';

test('camera optics ramp into a dive and lens water drains instead of cutting away',()=>{
 const s=new DiveTransition();
 s.step(.02,{signedDepth:-1});
 let prior=0;
 for(let i=0;i<52;i++){
  s.step(1/60,{signedDepth:.85,force:-8});
  assert.ok(s.blend>=prior&&s.blend-prior<.23);
  prior=s.blend;
 }
 assert.ok(s.blend>.99&&s.wet);
 s.step(.02,{signedDepth:-.5,force:7});
 assert.ok(s.film>.68&&!s.wet&&s.blend>.75);
 for(let i=0;i<390;i++)s.step(.017,{signedDepth:null});
 assert.deepEqual([s.blend,s.splash,s.film],[0,0,0]);
 s.reset();assert.equal(s.seeded,false);
});
test('chase camera eases through the surface and still fits shallow water',()=>{
 const cam=new PerspectiveCamera(70,1,1,1e6);
 const c=new ChaseCamera(cam),env={groundAt:()=>20,waterColumn:()=>({surface:20,bed:19.54,type:'pond'})},aim={yaw:0,pitch:-.07};
 const hero={x:0,y:23,z:0,vx:0,vy:-2,vz:0,mode:'fly',depth:0};
 c.update(.016,hero,aim,env);let largest=0,last=cam.position.y;
 for(let i=0;i<90;i++){
  hero.y=Math.max(19.76,hero.y-.052);hero.depth=Math.max(0,20-hero.y);
  c.update(.016,hero,aim,env);
  largest=Math.max(largest,Math.abs(cam.position.y-last));last=cam.position.y;
 }
 assert.ok(largest<.30,largest);
 assert.ok(cam.position.y<20&&cam.position.y>19.54,cam.position.y);
});
