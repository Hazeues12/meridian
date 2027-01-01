import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ascentLoad} from '../src/core/ascent-load.js';
import {WorldStream} from '../src/world/stream.js';
import {BakedTiles} from '../src/data/bakedtiles.js';
import {readPack} from '../src/data/pack.js';
import {BuildingIndex} from '../src/sim/buildings.js';
import {Frame} from '../src/core/geo.js';
import {City} from '../src/world/city.js';
import {Terrain} from '../src/world/terrain.js';
import {FarCity} from '../src/world/farcity.js';
import * as THREE from 'three';
const tick=()=>new Promise(r=>setTimeout(r,0)),until=async f=>{for(let i=0;i<900&&!f();i++)await tick();};
const nyc=readPack(fs.readFileSync('data/nyc.pack')),baked=new BakedTiles(nyc);
const start=nyc.header.origin,frame=new Frame(start.lat,start.lon);
test('startup climb gates immediately at altitude and restores normal detail on descent; hover/invalid inputs safe',()=>{
 assert.equal(ascentLoad(false,0,60,true),false);
 assert.equal(ascentLoad(false,100,40,true),true);
 assert.equal(ascentLoad(false,100,40,false),false);
 assert.equal(ascentLoad(true,2000,40,false),true);
 assert.equal(ascentLoad(true,2000,5,true),false);
 assert.equal(ascentLoad(false,900,0,true),false,'cruising high up still loads roofs and detail');
 assert.equal(ascentLoad(true,NaN,0,true),false);
});
test('real baked Manhattan ascent admits one mapped base tile at a time; suppresses optional jobs, resumes and preserves slots',async()=>{
 const index=new BuildingIndex(),city={tiles:new Map(),addTile(k,t){this.tiles.set(k,t)},removeTile(k){this.tiles.delete(k)}};
 const s=new WorldStream({frame,index,city,baked,net:null,groundAt:()=>0,radius:3000,maxInflight:4});
 let detail=0,road=0;s._nearbyDetail=()=>detail++;s._nearbyBakedRoads=()=>road++;
 s.ascentLoad=true;s.update(start.lat,start.lon,0,0,50);assert.equal(s.inflight,1);assert.equal(detail+road,0);
 const ready=()=>[...s.recs.values()].find(r=>r.state==='ready');await until(ready);const first=ready();assert.ok(first.blk.n>100);
 for(let i=0;i<5;i++){s.update(start.lat,start.lon,0,0,50);assert.ok(s.inflight<=1);await until(()=>!s.inflight);}
 const count=s.stats.buildings;assert.ok(count>first.blk.n);
 s.ascentLoad=false;s.update(start.lat,start.lon,0,0,10);assert.ok(s.inflight<=4);assert.equal(detail,1);assert.equal(road,1);
 assert.equal(s.recs.get(first.key),first);assert.ok(index.valid[first.blk.start]);assert.equal(city.tiles.get(first.key),first.tile);
});
test('inflight optional detail result during ascent does not alter collision/index and may retry',async()=>{
 let finish;const index=new BuildingIndex(),city={addTile(){},removeTile(){}};
 const net={overture:true,getDetail:()=>new Promise(r=>finish=r)};
 const s=new WorldStream({frame,index,city,baked,net,groundAt:()=>0});
 const tile=baked.get(4824,6157,start),r={key:'fixture',x:4824,y:6157,b:{x0:-2000,z0:-2000,x1:2000,z1:2000,ll:{}}};s.recs.set(r.key,r);s._integrate(r,tile);
 s.detailFocus={x:0,z:0,speed:0};const prior=s.stats.buildings,p=s._loadDetail(r);s.ascentLoad=true;
 finish(tile);await p;assert.equal(s.stats.buildings,prior);assert.equal(s.detailCount,0);assert.equal(r.extra,undefined);assert.equal(r.detailBusy,false);assert.equal(s.detailJobs,0);assert.ok(r.detailRetry>Date.now());
});
test('late optional roof bitmap is closed on ascent without installing texture; queue is paused',async()=>{
 let finish,closed=0,installed=0,queued=0;
 const c={bMesh:{},detail:0},r={cell:c,b:{x0:0,z0:0,x1:1,z1:1}},fake={roofJob:()=>new Promise(r=>finish=r),_putRoof(){installed++},_roofPhoto(){queued++},ascentLoad:false};
 City.prototype._roofPhoto.call(fake,r);fake.ascentLoad=true;finish({close(){closed++}});await tick();
 assert.equal(closed,1);assert.equal(installed,0);assert.equal(fake.roofBusy,0);
 City.prototype._roofQueue.call(fake,0,0);assert.equal(queued,0);
});
test('terrain ascent keeps essential drape admission but caps requests to one, skips optional preview',()=>{
 let n=0,preview=0;const never=new Promise(()=>{});
 const want=new Map([['a',{k:0,ix:0,iz:0,d:0}],['b',{k:0,ix:1,iz:0,d:1}]]);
 const fake={ascentLoad:true,previewDrape:{ok:true},drape:{ok:true,paint(){n++;return never}},chunks:new Map([['0:0:0',{}],['0:1:0',{}]]),drapes:new Map(),drapeInflight:0,frame,_requestLocalPreviews(){preview++}};
 Terrain.prototype._requestDrapes.call(fake,want);assert.equal(n,1);assert.equal(fake.drapeInflight,1);assert.equal(preview,0);
});
test('far skyline still admits one scenic batch during ascent',()=>{
 let n=0;const never=new Promise(()=>{});const c=new FarCity({scene:new THREE.Scene(),client:{ok:true,paint(){n++;return never}},frame,groundAt:()=>0,nearReady:()=>false});
 c.ascentLoad=true;c.update(start.lat,start.lon,0,0,50,0);assert.equal(n,1);assert.equal(c.inflight,1);
});
