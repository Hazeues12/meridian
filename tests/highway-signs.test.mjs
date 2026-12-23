import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Traffic} from '../src/sim/traffic.js';
import {guideStyle,planHighwaySigns,branchLabel} from '../src/world/highway-signs.js';
import {guideOf} from '../src/data/road-tile.js';
import {decodeTile} from '../src/data/tiledecode.js';
import {mergeRoads} from '../src/world/stream.js';
import {tileBounds} from '../src/core/tiles.js';
import {Frame} from '../src/core/geo.js';
import {regionAt} from '../src/data/world-regions.js';
import {buildRibbons} from '../src/world/citygeo.js';
const make=(wrong=false,grade=0)=>new Traffic({
 r_class:Uint8Array.of(1,1,2,1),r_dir:Int8Array.of(1,wrong?-1:1,1,1),r_form:Uint8Array.of(1,3,0,1),r_layer:Int8Array.of(0,grade,grade,0),
 r_flag:Uint8Array.of(0,0,0,0),r_vstart:Uint32Array.of(0,2,4,6,8),
 r_v:Float32Array.of(-200,0,0,0,0,0,50,45,50,45,130,45,0,0,180,0)
},{roadNames:['I 5','','Broadway','I 5'],roadJunctions:[{x:0,z:0,native:'Riverside',latin:'',ref:'12A'}],locateProfile:()=>({side:1,id:840})});
test('guide uses actual connected outbound ramp, real exit label, correct right arrow and one-way rule',()=>{
 const T=make();const signs=planHighwaySigns(T,{x:-50,z:0},{});
 const exit=signs.find(s=>s.exit==='12A');assert.ok(exit,JSON.stringify(signs));assert.equal(exit.source,'mapped junction');assert.deepEqual(exit.texts,['Riverside']);assert.equal(exit.turn,'right');assert.ok(exit.x<0);
 assert.ok(signs.every(s=>[s.px,s.pz,s.bx,s.by,s.bz].every(Number.isFinite)));
 for(const t of [make(true),make(false,1)])assert.ok(!planHighwaySigns(t,{x:-50,z:0},{}).some(s=>s.exit==='12A'));
 T.shut=new Set([2]);assert.ok(!planHighwaySigns(T,{x:-50,z:0},{}).some(s=>s.exit==='12A'));
});
test('guide destinations and refs preserve mapped text, country-specific styles and generic fallback',()=>{
 assert.deepEqual(guideOf({destination:'Aachen;Köln','destination:ref':'A 4','junction:ref':'7'}),{dest:['Aachen','Köln'],forward:[],back:[],ref:'A 4',exit:'7'});
 assert.notEqual(guideStyle(840,true).bg,guideStyle(826,true).bg);assert.notEqual(guideStyle(392,true).bg,guideStyle(392,false).bg);assert.notEqual(guideStyle(276,true).bg,guideStyle(276,false).bg);assert.notEqual(guideStyle(250,true).bg,guideStyle(250,true,true).bg);assert.equal(guideStyle(404,true).reviewed,false);
 const T=make();T.roadGuide=[null,guideOf({destination:'Downtown;Airport','destination:ref':'US 52'}),null,null];
 assert.deepEqual(branchLabel(T,{p:1,v:2,dir:1}).texts,['Downtown','Airport']);
});
test('actual Tokyo and Los Angeles tiles yield authentic mapped guide labels, not synthetic place names',()=>{
 for(const [x,y,id] of [[14552,6451,392],[2810,6541,840]]){
  const b=tileBounds(x,y,14),origin={lat:(b.south+b.north)/2,lon:(b.east+b.west)/2},f=new Frame(origin.lat,origin.lon);
  const a=decodeTile(fs.readFileSync(new URL(`../data/starter-map/vector/14/${x}/${y}.pbf`,import.meta.url)),x,y,14,origin);
  assert.ok(a.roadJunctions.length>1);for(let p=0;p<a.arrays.r_class.length;p++)for(let k=a.arrays.r_vstart[p];k<a.arrays.r_vstart[p+1]-1;k++)assert.ok(Math.hypot(a.arrays.r_v[k*2+2]-a.arrays.r_v[k*2],a.arrays.r_v[k*2+3]-a.arrays.r_v[k*2+1])>=.044);
  const m=mergeRoads([{tile:a}],()=>null),T=new Traffic(m.arrays,{...m,locateProfile:(x,z)=>{const p=f.toLL(x,z);return regionAt(p.lat,p.lon)}});
  const signs=planHighwaySigns(T,{x:0,z:0},{radius:1800,limit:45});assert.ok(signs.length>5);assert.ok(signs.some(r=>r.country===id&&r.style.reviewed&&r.texts.length));
 }
});
test('two stacked bridges on the same plan-view centerline keep separate solid decks',()=>{
 const a={r_class:Uint8Array.of(1,1),r_flag:Uint8Array.of(1,1),r_layer:Int8Array.of(1,2),r_vstart:Uint32Array.of(0,2,4),r_v:Float32Array.of(0,0,40,0,0,0,40,0)};
 const g=buildRibbons(a,[0,2],{cx:0,cz:0,groundAt:()=>0,roadY:Float32Array.of(6,6,12,12),detail:0});
 const ys=Array.from(g.pos).filter((_,i)=>i%3===1);assert.ok(ys.some(y=>y>5&&y<7));assert.ok(ys.some(y=>y>11&&y<13));
});
test('a direction board is never installed across an elevated deck over the approach',()=>{
 const T=make(),a={r_class:Uint8Array.of(1,1,2,1,1),r_dir:Int8Array.of(1,1,1,1,1),r_form:Uint8Array.of(1,3,0,1,1),r_layer:Int8Array.of(0,0,0,0,1),r_flag:Uint8Array.of(0,0,0,0,1),
 r_vstart:Uint32Array.of(0,2,4,6,8,10),r_v:Float32Array.of(...T.rv,-85,-60,-85,60)};
 const U=new Traffic(a,{roadY:Float32Array.of(0,0,0,0,0,0,0,0,7,7),roadNames:T.names,roadJunctions:T.roadJunctions,locateProfile:()=>({side:1,id:840})});
 const r=planHighwaySigns(U,{x:-50,z:0},{});assert.ok(!r.some(s=>s.exit==='12A'),JSON.stringify(r));
});

test('a tiny mapped clipped road retains its source feature and name without becoming a driveable geometry spike',async()=>{
 const {decodeRoadLayer}=await import('../src/data/road-tile.js');
 const x=4203,y=6089,z=14,B=tileBounds(x,y,z),lat=(B.north+B.south)/2,lon=(B.east+B.west)/2;
 const f={type:2,properties:{class:'minor',name:'Tiny mapped link'},toGeoJSON(){return{geometry:{type:'LineString',coordinates:[[lon,lat],[lon+1e-9,lat]]}}}};
 const r=decodeRoadLayer({transportation:{length:1,feature:()=>f}},x,y,z,new Frame(lat,lon));
 assert.equal(r.stats.roadFeatures,1);assert.equal(r.roadNames[0],'Tiny mapped link');assert.equal(r.arrays.r_vstart[1],2);
 const T=new Traffic(r.arrays,{roadNames:r.roadNames});assert.equal(T.grid.size,0);
});
