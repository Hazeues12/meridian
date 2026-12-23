import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {AIRPORTS} from '../src/sim/aviation.js';
import {Frame} from '../src/core/geo.js';
import {BuildingIndex} from '../src/sim/buildings.js';
import {City} from '../src/world/city.js';
import {AirportTerminals,terminalRecords,terminalTile,terminalPreview,TERMINAL_COUNT} from '../src/world/airport-terminals.js';
import {apronSupportPositions} from '../src/world/aviation.js';

test('every modeled airport has mapped gate-adjacent footprints and a valid native building mesh',()=>{
 assert.ok(TERMINAL_COUNT>=90);
 for(const a of AIRPORTS){
  assert.ok(terminalRecords(a.id).length,a.id);const view=terminalPreview(a);assert.ok(view&&[view.lat,view.lon,view.alt,view.yaw,view.pitch].every(Number.isFinite));
  const frame=new Frame(a.lat,a.lon),tile=terminalTile(a,frame),index=new BuildingIndex(),ground=()=>a.fieldHeight;
  const blk=index.addBlock(tile.arrays,ground),city=new City(new THREE.Scene(),index,ground,{value:0});
  city.frame=frame;const rec=city.addTile('terminal:detail',tile,blk,tile.b);city.flush(tile.b.cx,tile.b.cz);
  assert.ok(rec.cell?.bMesh?.geometry.index.count>0,a.id+' City mesh');
  assert.ok([...rec.cell.bMesh.geometry.attributes.position.array].every(Number.isFinite),a.id);
  assert.equal(blk.n,tile.keys.length);
  for(let i=blk.start;i<blk.start+blk.n;i++){
   assert.ok(index.valid[i]&&index.top[i]>index.base[i],a.id+' collision volume');
   assert.ok(index.architecture.get(i)[5]===6,'glass treatment');
  }
  assert.ok(apronSupportPositions(a).length<=3);
  city.clear();index.removeBlock(blk);
 }
});
test('fallback terminal yields to streamed matching source, restores on unload, and retains destruction key',()=>{
 const a=AIRPORTS.find(a=>a.id==='KUL'),frame=new Frame(a.lat,a.lon),index=new BuildingIndex(),ground=()=>a.fieldHeight;
 const city=new City(new THREE.Scene(),index,ground,{value:0});city.frame=frame;
 const g={frame,city,buildings:index,env:{groundAt:ground},state:{hero:{lat:a.lat,lon:a.lon},world:{destroyed:[]}},destroyed:new Set(),damage:{forget(){}}};
 const m=new AirportTerminals(g);m.update(.9);let r=m.live.get(a.id);assert.ok(r);
 const i=r.blk.start;assert.ok(index.alive[i]);assert.ok(m.keyOf(i).startsWith('airport-terminal:KUL:'));
 city.flush(r.tile.b.cx,r.tile.b.cz);
 const stream=index.addBlock(r.tile.arrays,ground);city.addTile('fake-live-source',r.tile,stream,r.tile.b);
 m.sync(r);assert.equal(index.alive[i],0);assert.equal(index.alive[stream.start],1);
 city.removeTile('fake-live-source');index.removeBlock(stream);m.sync(r);
 assert.equal(index.alive[i],1);
 const stable=m.keyOf(i);g.destroyed.add(stable);g.state.world.destroyed.push(stable);m.reset();
 assert.equal(index.valid[i],0);m.update(.9);r=m.live.get(a.id);assert.equal(index.alive[r.blk.start],0);
 m.reset();
});
