import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {BuildingIndex} from '../src/sim/buildings.js';
import {Citizens} from '../src/sim/citizens.js';
import {InteriorMode,layoutStorey} from '../src/world/interior.js';
import {indoorCandidates,placeIndoor,indoorRoomMemory,noteIndoorIncident,indoorConcern,indoorPose,indoorContact,indoorMoveClear} from '../src/sim/indoor-citizens.js';
import {defaultState,migrate} from '../src/core/save.js';
function building(I,x=0,z=0,w=44,d=19,h=10){
 const pts=[[0,0],[w,0],[w,d],[0,d]],v=[];let px=w/2,pz=d/2;
 for(const [a,b] of pts){const dx=Math.round((a-px)*10),dz=Math.round((b-pz)*10);v.push(dx,dz);px+=dx/10;pz+=dz/10;}
 return I.addBlock({b_anchor:Int32Array.from([w*5+x*10,d*5+z*10]),b_h:Uint16Array.from([h*10]),b_minh:Uint16Array.from([0]),b_col:Uint32Array.from([0]),b_n:Uint16Array.from([4]),b_v:Int16Array.from(v)}).start;
}
function roster(){const C=new Citizens({max:100});C.settle([{x:20,z:10,key:'a',area:840,floors:3},{x:95,z:5,key:'b',area:820,floors:3}], [{x:20,z:10,cat:'office',name:'mock office',buildingKey:'w'}],840,8000);return C;}
const signature=L=>L.furn.map(f=>[f.kind,...L.toL(...f.at).map(x=>Math.round(x*1e5)),f.rot,f.tone]);
test('stable fictional room and furnishings independent of recycled slot, origin and entry point',()=>{
 const A=new BuildingIndex(),i=building(A),B=new BuildingIndex();building(B,100,100);const j=building(B,200,300);
 assert.notEqual(i,j);
 for(let floor=0;floor<3;floor++)for(const room of [null,'cafe']){
 const a=layoutStorey(A,i,floor,room,[2,2],'a'),b=layoutStorey(B,j,floor,room,[240,318],'a');
 assert.deepEqual(a.rooms.map(r=>Object.values(r).map(v=>Math.round(v*1e5))),b.rooms.map(r=>Object.values(r).map(v=>Math.round(v*1e5))));
 assert.deepEqual(signature(a),signature(b));assert.deepEqual(a.furn.map(f=>f.id),b.furn.map(f=>f.id));assert.equal(new Set(a.furn.map(f=>f.id)).size,a.furn.length);
 }
});
test('all indoor identities are town actors, only correct current building and floor, no street representation',()=>{
 const C=roster(),rows=indoorCandidates(C,'a',3,2);
 assert.ok(rows.length>0);
 assert.ok(rows.every(r=>C.bySeed.get(r.seed)===r.p&&r.p.home.key==='a'&&r.activity==='resting'));
 assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
 const flats=new Map();for(const r of rows){if(flats.has(r.group))assert.equal(r.floor,flats.get(r.group));flats.set(r.group,r.floor);}
 const removed=rows[0].p;removed.ped={};assert.ok(!indoorCandidates(C,'a',3,2).some(r=>r.seed===removed.s));removed.ped=null;
 assert.ok(!indoorCandidates(C,'a',3,2,new Set([removed.s])).some(r=>r.seed===removed.s));
 const work=indoorCandidates(C,'w',3,11,new Set(),j=>j.buildingKey==='w',true);
 assert.ok(work.length>0);assert.ok(work.every(r=>r.floor===0&&C.plan(r.p,11).st==='work'));
});
test('claim prevents street binder and exact same citizen chat history survives save JSON',()=>{
 const C=roster(),p=C.people.find(p=>p.job);C.people=[p];p.st='out';p.to2=p.job;C.interiorClaims.add(p.s);
 assert.equal(C.bind({id:1,x:p.home.x,z:p.home.z}),null);
 C.interiorClaims.clear();const actor={id:2,x:p.home.x,z:p.home.z};assert.equal(C.bind(actor),p);C.release(actor);
 const state=defaultState();C.chat(p,12,0,state.met);
 const restored=migrate(JSON.parse(JSON.stringify(state))).state;assert.equal(C.chat(p,12,1,restored.met).again,true);
});
test('floor placement is bounded and stable through JSON/reentry and rejects unsafe overlap',()=>{
 const C=roster(),I=new BuildingIndex(),i=building(I),world=defaultState().world;
 const rows=indoorCandidates(C,'a',3,2);let count=0;
 for(let k=0;k<3;k++){
 const L=layoutStorey(I,i,k,null,null,'a'),mem=indoorRoomMemory(world,'a'),a=placeIndoor(L,rows,24,mem),b=placeIndoor(L,rows,24,JSON.parse(JSON.stringify(mem)));
 count+=a.length;assert.deepEqual(a.map(q=>[q.seed,q.room,q.x,q.z,q.y]),b.map(q=>[q.seed,q.room,q.x,q.z,q.y]));
 for(const q of a){assert.equal(q.floor,k);assert.equal(q.y,L.floorY);assert.ok(I._pip(i,q.x,q.z));assert.ok(indoorContact(L,q,q.x,q.z));for(const r of a)if(q!==r)assert.ok(Math.hypot(q.x-r.x,q.z-r.z)>=1.45-1e-8);}
 }
 assert.ok(count>0);
});
test('actual InteriorMode meshes use named roster and release lease, existing rescue remains independent',()=>{
 const C=roster(),I=new BuildingIndex(),i=building(I),world=defaultState().world,scene=new THREE.Scene(),M=new InteriorMode(scene,I);
 const context={key:'a',roster:()=>indoorCandidates(C,'a',3,2),memory:()=>indoorRoomMemory(world,'a'),claim:r=>{C.interiorClaims=new Set(r.map(q=>q.seed));},release:()=>C.interiorClaims.clear(),concerned:()=>false};
 const floor=indoorCandidates(C,'a',3,2)[0].floor;
 assert.ok(M.enter(i,2,floor*3.4+1,2,0,null,context));
 assert.ok(M.indoorRows.length>0);assert.equal(M.indoorActors.mesh.count,M.indoorRows.length);assert.equal(C.interiorClaims.size,M.indoorRows.length);
 const target=M.indoorRows[0];M.pos.x=target.x;M.pos.z=target.z; const ev=M.step(.05,{interact:true},{yaw:0});assert.ok(ev.some(e=>e.kind==='occupant'&&e.seed===target.seed));
 M.leave();assert.equal(C.interiorClaims.size,0);
 assert.ok(M.enter(i,2,1,2,3,null,context));assert.equal(M.indoorActors,null);assert.equal(M.trappedLeft,3);assert.ok(M.trapped.length>0);assert.equal(C.interiorClaims.size,0);M.leave();
});
test('fictional incident memory is localized, bounded, safe to restore, leaves identity/room unchanged',()=>{
 const state=defaultState();noteIndoorIncident(state.world,'a',10);assert.ok(indoorConcern(state.world,'a',10.01));assert.ok(!indoorConcern(state.world,'b',10.01));assert.ok(!indoorConcern(state.world,'a',10.05));
 const restored=migrate(JSON.parse(JSON.stringify(state))).state;assert.ok(indoorConcern(restored.world,'a',10.01));
 for(let i=0;i<140;i++){noteIndoorIncident(state.world,'x'+i,10+i/1000);indoorRoomMemory(state.world,'x'+i);}
 assert.ok(Object.keys(state.world.fictionalIndoorIncidents).length<=128);assert.ok(Object.keys(state.world.fictionalInteriorRooms).length<=128);
 const a={seed:123,x:1,z:2,yaw:.7,path:[[.72,2],[1.28,2]]};assert.notDeepEqual(indoorPose(a,1),indoorPose(a,2));assert.deepEqual(indoorPose(a,3,true),{x:1,z:2,yaw:.7,phase:0,stride:0});
});

test('visible NPC envelopes stop approaching bodies but permit leaving contact',()=>{
 const actor={x:0,z:0,renderX:2,renderZ:0};assert.ok(!indoorMoveClear([1,0],[1.7,0],[actor]));assert.ok(indoorMoveClear([1.7,0],[1.5,0],[actor]));assert.ok(indoorMoveClear([1,0],[1.4,0],[actor]));
});
