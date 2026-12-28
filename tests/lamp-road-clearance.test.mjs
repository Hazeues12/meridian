import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeTile } from '../src/data/tiledecode.js';
import { tileBounds } from '../src/core/tiles.js';
import { Traffic } from '../src/sim/traffic.js';
import { roadHalfWidth } from '../src/data/world-traffic.js';
import { LampLight, inferredLampClear } from '../src/world/lamplight.js';

const fixture=(x,y)=>{const b=tileBounds(x,y,14),origin={lat:(b.north+b.south)/2,lon:(b.west+b.east)/2};return new Traffic(decodeTile(fs.readFileSync(new URL('./fixtures/14_'+x+'_'+y+'.pbf',import.meta.url)),x,y,14,origin).arrays);};
const game=traffic=>({traffic,terrain:{surfaceAt:()=>0,groundAt:()=>0},buildings:{containsAt:()=>-1},camera:{position:{x:0,y:3,z:0}}});

// Independent geometric acceptance: evaluate a pole base against every ground
// road segment, using the actual renderer's lane/class/oneway width.
function roadClear(T,x,z) {
  for(const [p,c] of T.cls.entries()) {
    if(c<1||c>7||T.flags?.[p]||T.layer?.[p]||!T._canDrive(p))continue;
    const hw=roadHalfWidth(c,T.lanes?.[p],T.form?.[p],!!T.dir?.[p])+.35;
    for(let v=T.vs[p];v<T.vs[p+1]-1;v++){
      const k=2*v,ax=T.rv[k],az=T.rv[k+1],dx=T.rv[k+2]-ax,dz=T.rv[k+3]-az,D=dx*dx+dz*dz;
      if(D<.01)continue;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/D));
      if((x-ax-t*dx)**2+(z-az-t*dz)**2<hw*hw-1e-7)return false;
    }
  }
  return true;
}
test('inferred pole bases avoid every neighbouring surface carriageway on actual city vector fixtures',()=>{
 for(const [name,x,y] of [['Manhattan',4823,6160],['Chicago',4203,6089],['Phoenix',3091,6575],['Miami',4542,6977]]){
  const T=fixture(x,y),lamps=new LampLight(game(T))._streets(0,0,210);
  assert.ok(lamps.length>10,name+' not emptied');
  assert.ok(lamps.every(([x,z])=>roadClear(T,x,z)),name+': pole clips a road');
 }
});
test('inferred pole clearance rejects crossing carriageways, allows a sidewalk and ignores an overpass',()=>{
 const T=new Traffic({r_class:[3,3,3],r_flag:[0,0,1],r_layer:[0,0,1],r_vstart:[0,2,4,6],r_v:[-80,0,80,0,0,-80,0,80,20,-80,20,80]});
 assert.equal(inferredLampClear(T,0,6),false);
 assert.equal(inferredLampClear(T,20,6),true);
 assert.equal(inferredLampClear(T,20,2),false);
});
test('one mapped lamp keeps its mapped location, missing ones are inferred and impossible mapped bases rejected',()=>{
 const T=fixture(4823,6160),g=game(T),lamp=new LampLight(g),known=[17,18];
 g.town={street:{near:()=>[known,[19,20]]}};
 g.env={waterColumn:(x,z)=>x===19&&z===20?{}:null};
 lamp.update(1,0,0);
 assert.ok(lamp.list.some(([x,z])=>x===17&&z===18));
 assert.ok(!lamp.list.some(([x,z])=>x===19&&z===20));
 assert.ok(lamp.list.length>1);
 assert.ok(lamp.list.filter(([x,z])=>x!==17||z!==18).every(([x,z])=>Math.hypot(x-17,z-18)>=17));
});
