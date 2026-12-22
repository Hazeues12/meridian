import test from 'node:test';
import assert from 'node:assert/strict';
import {Frame} from '../src/core/geo.js';
import {BuildingIndex} from '../src/sim/buildings.js';
import {WorldStream} from '../src/world/stream.js';
import {pickDetails} from '../src/data/detail-pick.js';

function tile(xs){
 const a={b_anchor:Int32Array.from(xs.flatMap(x=>[x*10,0])),b_h:Uint16Array.from(xs.map(()=>50)),
 b_minh:Uint16Array.from(xs.map(()=>0)),b_col:Uint32Array.from(xs.map(()=>0)),b_n:Uint8Array.from(xs.map(()=>4)),
 b_v:Int16Array.from(xs.flatMap(()=>[-20,-20,40,0,0,40,-40,0])),r_class:new Uint8Array([3])};
 return {arrays:a,keys:xs.map(x=>'building-'+x),places:[]};
}
test('detail selection does not spawn on the player and prioritizes nearby mapped polygons',()=>{
 const t=tile([70,2,40,21]);
 const out=pickDetails(t,0,0,3,8);
 assert.deepEqual(out.keys,['building-21','building-40']);
 assert.equal(out.arrays.b_v.length,16);
 const idx=new BuildingIndex(out);
 assert.equal(idx.topAt(2,0),-Infinity);
 assert.equal(idx.topAt(21,0),5);
});
function rig(){
 const frame=new Frame(35.038,9.484),index=new BuildingIndex(),city={tiles:new Map(),addTile(k,t){this.tiles.set(k,t);},removeTile(k){this.tiles.delete(k);}};
 let resolve;
 const net={overture:true,getDetail:()=>new Promise(r=>{resolve=r;})};
 const s=new WorldStream({frame,index,city,net,groundAt:()=>0,destroyed:new Set(['building-42'])});
 s.detailFocus={x:0,z:0,speed:0};
 const r={key:'mock',x:0,y:0,b:{x0:-200,z0:-200,x1:200,z1:200,ll:{west:0,south:0,east:1,north:1}}};
 s.recs.set(r.key,r);s._integrate(r,tile([-20]));
 return {s,r,index,city,finish:t=>resolve(t)};
}
test('late footprints render in their own block, retain saved destruction and unload cleanly',async()=>{
 const {s,r,index,city,finish}=rig(),baseId=r.blk.start;
 const p=s._loadDetail(r);
 assert.equal(city.tiles.size,1);
 assert.equal(index.topAt(-20,0),5);
 assert.equal(index.topAt(21,0),-Infinity);
 const extras=tile([21,42]);extras.arrays.r_class=new Uint8Array(0);
 finish(extras);await p;
 assert.equal(r.blk.start,baseId);
 assert.equal(city.tiles.size,2);
 assert.equal(index.topAt(21,0),5);
 assert.equal(index.topAt(42,0),-Infinity);
 assert.equal(s.keyOf(r.extra.blk.start),'building-21');
 assert.equal(city.tiles.get('mock:detail').arrays.r_class.length,0);
 assert.equal(s.stats.buildings,3);
 s._drop(r);
 assert.equal(s.detailCount,0);
 assert.equal(s.stats.buildings,0);
 assert.equal(city.tiles.size,0);
});
test('a late optional result cannot draw a previous town after teleport',async()=>{
 const {s,r,city,finish}=rig();
 const p=s._loadDetail(r);
 s.reset(new Frame(-13.8,-171.7));
 finish(tile([21,42]));await p;
 assert.equal(s.detailCount,0);
 assert.equal(city.tiles.size,0);
});

test('late architecture matches the resident source ID and centroid, preserves destruction and road tile',async()=>{
 const {s,r,index,city,finish}=rig(),slot=r.blk.start,oldTile=r.tile;
 r.tile.arrays.b_id=Float64Array.from([1020]);r.tile.keys[0]='35.00000,9.00000,50,0';
 let dirty=0;city.markDirty=k=>{assert.equal(k,'mock');dirty++;};
 index.kill(slot);
 const p=s._loadDetail(r),extra=tile([]);
 extra.archUpdates=[[1020,'35.00001,9.00000',[1,0,0,0,0,0,0,0]],[1020,'35.00000,9.00000',[2,15,0,0,0,0,0,0]]];
 finish(extra);await p;
 assert.equal(dirty,1);assert.equal(r.tile,oldTile);assert.equal(index.alive[slot],0);assert.equal(index.architecture.get(slot)[0],2);
 assert.equal(index.roofPlans.size,1);assert.equal(s.stats.buildings,1);assert.equal(city.tiles.size,1);assert.equal(r.detailRetry,Infinity);
});
