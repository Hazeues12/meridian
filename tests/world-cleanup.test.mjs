import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {chainBridges} from '../src/world/citygeo.js';
import {layDecks} from '../src/world/bridge-deck.js';
import {terrainLODIndices,Terrain} from '../src/world/terrain.js';
import {sceneryRoadIndex,roadBlocksScenery,sceneryRoadClear,sceneryMapKey,buildingClearForTree} from '../src/world/scenery-clearance.js';
import {BuildingIndex} from '../src/sim/buildings.js';
const raw=(rows)=>{const cls=[],flag=[],layer=[],lanes=[],form=[],dir=[],vs=[0],rv=[];for(const [c,f,l,ln,fo,d,pts] of rows){cls.push(c);flag.push(f);layer.push(l);lanes.push(ln);form.push(fo);dir.push(d);for(const p of pts)rv.push(...p);vs.push(rv.length/2);}return{r_class:Uint8Array.from(cls),r_flag:Uint8Array.from(flag),r_layer:Int8Array.from(layer),r_lanes:Uint8Array.from(lanes),r_form:Uint8Array.from(form),r_dir:Int8Array.from(dir),r_vstart:Uint32Array.from(vs),r_v:Float32Array.from(rv)};};
const box=(x0,z0,x1,z1)=>({x0,z0,x1,z1,r:1200});
test('wide roads, ramps, rail and paths have exact corridor clearance across tile boundaries',()=>{
 const a=raw([[1,0,0,8,1,1,[[-400,0],[400,0]]],[8,0,0,0,0,0,[[0,40],[0,130]]],[9,0,0,0,0,0,[[0,55],[100,55]]]]);
 const g=sceneryRoadIndex(a);assert.ok(roadBlocksScenery(g,280,12,.8));assert.ok(!roadBlocksScenery(g,280,18,.8));
 assert.ok(roadBlocksScenery(g,.7,105,.5));assert.ok(roadBlocksScenery(g,50,55.6,.35));
 const rec={key:'a',b:box(-400,-40,0,200),tile:{arrays:a},blk:{n:4}};
 assert.equal(sceneryRoadClear([rec],1,9,1),false);
 const prior=sceneryMapKey([rec]);rec.roadDetail=true;assert.notEqual(sceneryMapKey([rec]),prior);
 const old=sceneryRoadIndex(a);a.r_v=Float32Array.from(a.r_v,v=>v+500);assert.notEqual(sceneryRoadIndex(a),old);
 assert.equal(sceneryRoadClear([{tile:{arrays:a}}],280,12,.8),true);
});
test('tree footprint samples reject a wall intersection, while free grass remains plantable',()=>{
 const B={containsAt(x,y,z){return (x>1.2&&x<2.5&&Math.abs(z)<.2&&y>1&&y<20)?2:-1}};
 assert.equal(buildingClearForTree(B,0,0,0,10),false);
 assert.equal(buildingClearForTree(B,10,0,10,10),true);
});
test('same-height connected bridge chains do not weld to railway, other layer, or nearby disconnected endpoints',()=>{
 const a=raw([[1,1,1,2,1,1,[[-150,0],[0,0]]],[1,1,1,2,1,1,[[0,0],[150,0]]],
 [1,1,2,2,1,1,[[0,0],[0,120]]],[8,1,1,0,0,0,[[0,0],[0,-120]]],
 [1,1,1,2,1,1,[[150,.22],[240,.22]]]]);
 const chains=chainBridges(a);assert.equal(chains.length,4);assert.ok(chains.some(c=>Math.abs(c.len-300)<.01));
});
test('tile-edge elevated decks only stitch matching grade and heading, not perpendicular exits',()=>{
 const A={tile:{arrays:raw([[1,1,1,2,1,1,[[-350,0],[-100,0],[0,0]]]])},b:box(-500,-500,0,500)};
 const B={tile:{arrays:raw([[1,1,2,2,1,1,[[0,0],[100,0],[350,0]]],[1,1,1,2,1,1,[[0,0],[0,100],[0,350]]]])},b:box(0,-500,500,500)};
 layDecks(A,[A],()=>5,[]);layDecks(B,[A,B],()=>5,[]);
 assert.ok(!A.bridges.some(c=>c.whole));assert.ok(!B.bridges.some(c=>c.whole));
 const C={tile:{arrays:raw([[1,1,1,2,1,1,[[0,0],[100,0],[350,0]]]])},b:box(0,-500,500,500)};
 layDecks(C,[A,C],()=>5,[]);assert.ok(A.bridges.some(c=>c.whole>600));assert.ok(C.bridges.some(c=>c.whole>600));
});
test('pure scenery height follows the visible terrain triangles even without a near chunk',()=>{
 const T=Object.create(Terrain.prototype);T.chunks=new Map();T.groundAt=()=>60;
 const n=64,positions=new Float32Array((n+1)*(n+1)*3);for(let i=0;i<positions.length/3;i++)positions[i*3+1]=12;
 T.chunks.set('1:0:0',{geometry:{attributes:{position:{array:positions}}}});
 assert.equal(T.surfaceAt(100,100),60);assert.equal(T.scenerySurfaceAt(100,100),12);
});
test('a mapped upper deck directly over a lower parallel deck gets clearance instead of coincident geometry',async()=>{
 const {prepBridges,bridgeArrays}=await import('../src/data/bridge-prep.js');
 const rawRoad={cls:[1,1],flag:[1,1],dir:[1,1],walk:[0,0],layer:[1,2],form:[1,1],lanes:[2,2],surface:[1,1],
 vstart:[0,2,4],v:[-220,0,220,0,-220,0,220,0]};
 const r=prepBridges(rawRoad);assert.ok(r.cross.some(c=>c[2]>10&&r.layer[c[3]]===2));
 const a={...bridgeArrays(r),r_class:Uint8Array.from(r.cls),r_flag:Uint8Array.from(r.flag),r_layer:Int8Array.from(r.layer),r_lanes:Uint8Array.from(r.lanes),r_dir:Int8Array.from(r.dir),r_form:Uint8Array.from(r.form),r_vstart:Uint32Array.from(r.vstart),r_v:Float32Array.from(r.v)};
 const rec={tile:{arrays:a},b:box(-900,-900,900,900)};layDecks(rec,[rec],()=>0,[]);
 const at=(p)=>{let v=a.r_vstart[p],best=Infinity,h=0;for(;v<a.r_vstart[p+1];v++){let d=Math.abs(a.r_v[2*v]);if(d<best){best=d;h=rec.roadY[v]}}return h};
 assert.ok(at(1)>at(0)+3,`${at(0)} vs ${at(1)}`);
});
test('offline scenery cover comes from mapped wood and park polygons and respects holes',async()=>{
 const {mappedSceneryCover}=await import('../src/world/scenery-clearance.js');
 const a={p_cls:Uint8Array.of(2,0),p_poly:Uint32Array.of(0,2,3),p_ring:Uint32Array.of(0,4,8,12),
 p_v:Float32Array.of(0,0,50,0,50,50,0,50,10,10,20,10,20,20,10,20,70,70,100,70,100,100,70,100)};
 const rec={tile:{arrays:a},b:box(0,0,100,100)};
 assert.equal(mappedSceneryCover([rec],8,8),1);
 assert.equal(mappedSceneryCover([rec],15,15),0);
 assert.equal(mappedSceneryCover([rec],80,80),5);
 assert.equal(mappedSceneryCover([rec],60,60),0);
});
test('offline forest renders grounded trees away from roads and reseats on terrain refinement',async()=>{
 const {Forest}=await import('../src/world/forest.js');
 const arrays={...raw([[1,0,0,8,1,1,[[-700,0],[700,0]]]]),p_cls:Uint8Array.of(2),p_poly:Uint32Array.of(0,1),p_ring:Uint32Array.of(0,4),p_v:Float32Array.of(-700,-700,700,-700,700,700,-700,700)};
 const rec={key:'mapped',tile:{arrays},b:box(-700,-700,700,700)},terrain={groundAt:()=>30,scenerySurfaceAt:()=>12,surfaceVersion:0};
 const g={scene:new THREE.Scene(),terrain,frame:{toLL:()=>({lat:40,lon:0})},hf:{mapWater:()=>0},buildings:{containsAt:()=>-1},stream:{near:()=>[rec]},fs:{x:0,z:0},
 state:{hero:{lat:40}},clock:{winter:()=>0},suburbs:{cover:{frame:{},at:()=>-1,version:0}}};
 const F=new Forest(g,{low:true});F.update(1,{x:0,y:30,z:0},0);while(F.job)F._work(Infinity);
 assert.ok(F.stats.trees>50,F.stats.trees);
 const verify=(level)=>{for(const m of F.mesh)for(let i=0;i<m.count;i++){
  const a=m.instanceMatrix.array,o=i*16,x=a[o+12]+F.root.position.x,z=a[o+14]+F.root.position.z;
  assert.ok(!roadBlocksScenery(sceneryRoadIndex(arrays),x,z,.5));assert.ok(Math.abs(a[o+13]-level+.2)<.01);
 }};
 verify(12);terrain.scenerySurfaceAt=()=>8;terrain.surfaceVersion++;
 F.update(1,{x:0,y:30,z:0},0);while(F.job)F._work(Infinity);verify(8);
});
