import test from 'node:test';
import assert from 'node:assert/strict';
import { Traffic } from '../src/sim/traffic.js';
import { Signals } from '../src/sim/signals.js';
const road = () => ({r_class:Uint8Array.of(2,2),r_flag:new Uint8Array(2),r_walk:Uint8Array.of(1,1),r_dir:new Int8Array(2),r_layer:new Int8Array(2),r_vstart:Uint32Array.of(0,3,6),r_v:Float32Array.of(-200,0,0,0,200,0,0,-200,0,0,0,200)});
function setup(d, color='red'){
 const T=new Traffic(road(),{maxCars:1,maxPeds:0,rng:()=>.5}),S=new Signals();
 S.update(0,T,{x:0,z:0});T.signals=S;const j=S.list[0],g=S.group(j,1,0);
 S.t=0;while(S.colours(j)[g]!==color)S.t+=.1;
 const a=T.spawn('car',0);T._place(a,0,(200-j.r-d)/200,1);a.speed=20;a.base=20;T.cars.push(a);
 return {T,S,a,j,g};
}
test('a red signal holds a fast vehicle just spawned before its stop line, even with inertia',()=>{
 for(const d of [1.1,2,5,10,34]){
  const {T,a,j}=setup(d);for(let k=0;k<100;k++){T.update(.1,{x:0,z:0});assert.ok(a.x<=-j.r+1e-5,'crossed red at '+a.x+' from '+d);}
  assert.ok(a.speed<1e-4);
 }
});
test('green releases the same stopped actor, and a close amber lets it clear safely',()=>{
 const {T,S,a,j,g}=setup(1.1);for(let k=0;k<20;k++)T.update(.1,{x:0,z:0});
 while(S.colours(j)[g]!=='green')S.t+=.1;
 for(let k=0;k<100;k++)T.update(.1,{x:0,z:0});
 assert.ok(a.x>j.r);
 const amber=setup(1.1,'amber');for(let k=0;k<50;k++)amber.T.update(.1,{x:0,z:0});
 assert.ok(amber.a.x>amber.j.r);
});
test('walking people use the currently drawn coarse terrain and reseat even on a small rise',()=>{
 let drawn=35;
 const T=new Traffic(road(),{maxCars:0,maxPeds:1,rng:()=>.5,surfaceAt:()=>15,pedSurfaceAt:()=>drawn,groundAt:()=>15});
 const p=T.spawn('ped',0);T.peds.push(p);assert.ok(Math.abs(p.y-35.035)<1e-6,'buried before fine terrain');
 drawn=35.2;T._reseat();assert.ok(Math.abs(p.y-35.235)<1e-6);
 drawn=NaN;T._place(p,0,.3,1);assert.ok(Math.abs(p.y-15.035)<1e-6,'fall back to finite surface');
});
test('a lifted bridge remains at its separate deck even when visible land is below it',()=>{
 const A=road();A.r_flag[0]=1;
 const T=new Traffic(A,{rng:()=>.5,surfaceAt:()=>5,pedSurfaceAt:()=>8,roadY:Float32Array.of(20,22,24,0,0,0)});
 const p=T.spawn('ped',0);T._place(p,0,.5,1);assert.equal(p.y,21);
 T.peds.push(p);T._reseat();assert.equal(p.y,21);
});
test('ordinary cars exit a deterministic one-way loop at the next legal branch, rather than circle forever',()=>{
 const A={r_class:Uint8Array.of(4,4,4,4,3),r_flag:new Uint8Array(5),r_dir:Int8Array.of(1,1,1,1,1),r_vstart:Uint32Array.of(0,2,4,6,8,10),r_v:Float32Array.of(0,0,100,0,100,0,100,100,100,100,0,100,0,100,0,0,100,0,100,-100)};
 const T=new Traffic(A,{maxCars:0,maxPeds:0,rng:()=>.5});const a=T.spawn('car',0);T._place(a,0,0,1);
 const path=[];for(let k=0;k<8;k++){T._advance(a,100);path.push(a.v);assert.equal(a.dir,1);}
 assert.equal(path[0],2,'first preferred road preserved');assert.ok(path.includes(8),'never took the alternate legal exit');
 assert.ok(a.recentTurns.length<=8);
});
