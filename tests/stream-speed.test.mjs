import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readPack} from '../src/data/pack.js';
import {BakedTiles} from '../src/data/bakedtiles.js';
import {BuildingIndex} from '../src/sim/buildings.js';
import {Frame} from '../src/core/geo.js';
import {buildBuildings} from '../src/world/citygeo.js';
import {snapshotBuildings} from '../src/world/city-mesh-client.js';
import {City} from '../src/world/city.js';
import {Terrain} from '../src/world/terrain.js';
import {decodedPaintRecords,paintDecodedMap} from '../src/data/decoded-map-paint.js';
const nyc=readPack(fs.readFileSync('data/nyc.pack')),bake=new BakedTiles(nyc),tile=bake.get(4824,6157,nyc.header.origin);

test('off-thread compact building snapshot yields the exact same NYC mesh and global destruction slot ranges',()=>{
 const I=new BuildingIndex();I.addBlock(tile.arrays,()=>12);const blk=I.addBlock(tile.arrays,()=>15);
 const ids=Array.from({length:blk.n},(_,i)=>blk.start+i);I.kill(ids[7]);
 const frame=new Frame(nyc.header.origin.lat,nyc.header.origin.lon),opts={cx:0,cz:0,frame};
 const snap=snapshotBuildings(I,blk,ids);
 assert.ok(blk.start>0);assert.equal(snap.index.slotBase,blk.start);assert.equal(snap.index.xz.length,blk.vn*2);
 const before=buildBuildings(I,ids,opts),after=buildBuildings(snap.index,snap.ids,opts);
 for(const key of Object.keys(before))assert.deepEqual(after[key],before[key],key);
 assert.ok(snap.transfers.every(b=>b!==I.xz.buffer&&b!==I.vo.buffer));
});
test('new elevation marks unfinished terrain stale, but does not restart the active job',()=>{
 let v=0;
 const key='0:0:0',generator=(function*(){v++;yield;v++;})();
 const active={gen:generator,revision:0};
 const t={frame:{toLocal:(lat,lon)=>({x:lon,z:lat})},chunks:new Map(),tasks:new Map([[key,active]]),dirty:new Set(),revisions:new Map()};
 Terrain.prototype.invalidate.call(t,{north:100,south:0,west:0,east:100});
 Terrain.prototype.invalidate.call(t,{north:100,south:0,west:0,east:100});
 assert.equal(t.tasks.get(key),active);assert.equal(t.revisions.get(key),2);assert.ok(t.dirty.has(key));
});
test('a city can finish visible streets despite repeated ground invalidations',()=>{
 const prior={detail:0,group:{},preview:false},next={detail:0,group:{},roads:{}},rec={b:{cx:0,cz:0,r:10},cell:prior,task:null,dirty:true};
 let started=0;
 const fake={active:true,recs:new Map([['1',rec]]),group:{add(){}},stats:{cells:1},renderVersion:0,_publishCell:City.prototype._publishCell,_dropCell(r){r.cell=null;this.stats.cells--},_roofPhoto(){},*_build(){started++;yield 'a';yield 'b';return next;}};
 City.prototype.update.call(fake,0,0,-1);rec.dirty=true;
 City.prototype.update.call(fake,0,0,-1);rec.dirty=true;
 City.prototype.update.call(fake,0,0,-1);assert.equal(rec.cell,next);assert.equal(started,1);assert.ok(rec.dirty);
});
test('waiting for one geometry worker does not block a second city cell',()=>{
 const r1={b:{cx:0,cz:0,r:1},cell:null,task:null},r2={b:{cx:2,cz:0,r:1},cell:null,task:null};
 const cell={detail:0,group:{children:[1]},bMesh:{}};
 const fake={active:true,recs:new Map([['a',r1],['b',r2]]),group:{add(){}},stats:{cells:0},renderVersion:0,_publishCell:City.prototype._publishCell,_dropCell(r){if(r.cell){r.cell=null;this.stats.cells--}},_roofPhoto(){},*_build(r){if(r===r1){yield {wait:true};yield {wait:true};}return cell;}};
 City.prototype.update.call(fake,0,0,1000);assert.ok(r1.task);assert.equal(r1.cell,null);assert.equal(r2.cell,cell);
});
test('decoded ground preview uses existing roads and polygons and skips elevated roads',()=>{
 const a={r_vstart:Uint32Array.from([0,2,4]),r_v:Float32Array.from([10,10,20,20,30,30,40,40]),r_class:Uint8Array.from([4,4]),r_flag:Uint8Array.from([0,1]),p_poly:Uint32Array.from([0,1]),p_ring:Uint32Array.from([0,4]),p_v:Float32Array.from([0,0,0,10,10,10,10,0]),p_cls:Uint8Array.of(0)};
 const calls=[],ctx=new Proxy({}, {get:(_,key)=>(...args)=>calls.push([key,...args]),set:()=>true});
 const records=decodedPaintRecords([{tile:{arrays:a}}]);assert.equal(paintDecodedMap(ctx,records,{x0:0,z0:0,S:100,px:100}),1);
 assert.equal(calls.filter(x=>x[0]==='stroke').length,1);assert.ok(calls.some(x=>x[0]==='fill'&&x[1]==='evenodd'));
});
