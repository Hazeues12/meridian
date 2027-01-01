import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readPack} from '../src/data/pack.js';
import {BakedTiles} from '../src/data/bakedtiles.js';
import {BuildingIndex} from '../src/sim/buildings.js';
import {Citizens} from '../src/sim/citizens.js';
import {layoutStorey,storeysOf} from '../src/world/interior.js';
import {indoorCandidates,placeIndoor,indoorRoomMemory} from '../src/sim/indoor-citizens.js';
test('mapped city aggregate: actual packed exterior footprints support fictional named households and bounded floor slots',()=>{
 const pack=readPack(fs.readFileSync('data/nyc.pack')),baked=new BakedTiles(pack),tile=baked.get(4824,6157,pack.header.origin),I=new BuildingIndex(tile);
 const homes=[];for(let i=0;i<tile.keys.length&&homes.length<40;i++){
  const q=i*4,x=(I.bb[q]+I.bb[q+2])/2,z=(I.bb[q+1]+I.bb[q+3])/2,w=I.bb[q+2]-I.bb[q],d=I.bb[q+3]-I.bb[q+1],h=I.top[i]-I.base[i];
  if(w<8||d<8||w>80||d>80||h<5||h>26)continue;
  homes.push({i,key:tile.keys[i],x,z,area:w*d*.7,floors:storeysOf(h)});
 }
 assert.ok(homes.length>=20);
 const C=new Citizens({max:1000});C.settle(homes,[],840,8000);
 const world={};let rows=0,count=0,buildings=0;
 for(const home of homes){
  let seen=0;const candidates=indoorCandidates(C,home.key,home.floors,2);rows+=candidates.length;
  for(let floor=0;floor<home.floors;floor++){
   const L=layoutStorey(I,home.i,floor,null,null,home.key),p=placeIndoor(L,candidates,24,indoorRoomMemory(world,home.key));
   for(const r of p){assert.equal(C.bySeed.get(r.seed),r.p);assert.equal(r.floor,floor);assert.ok(I._pip(home.i,r.x,r.z));seen++;}
  }
  if(seen)buildings++;count+=seen;
 }
 console.log(JSON.stringify({sampledExteriorFootprints:homes.length,fictionalActors:C.people.length,eligibleRows:rows,renderSlots:count,buildingsWithSlots:buildings}));
 assert.ok(rows>0&&count>0&&buildings>=10);
});
