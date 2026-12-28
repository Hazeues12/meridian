import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {architectureOf,ROOF,sourceColor,sourceLinearColor,similarFootprint,archRecords} from '../src/data/building-architecture.js';import {mappedRoofPlan,roofHeightAt,rayRoof} from '../src/data/building-roofs.js';import {BuildingIndex} from '../src/sim/buildings.js';import {buildBuildings} from '../src/world/citygeo.js';import {pickDetails} from '../src/data/detail-pick.js';import {BakedTiles} from '../src/data/bakedtiles.js';import {readPack} from '../src/data/pack.js';
const array=(meta)=>({b_anchor:Int32Array.from([0,0]),b_n:Uint8Array.from([4]),b_v:Int16Array.from([0,0,200,0,0,100,-200,0]),b_h:Uint16Array.from([100]),b_minh:Uint16Array.from([0]),b_col:Uint32Array.from([0]),b_arch:Uint32Array.from([0,...meta])});
const ring=[0,0,20,0,20,10,0,10];
test('mapped source metadata preserves explicit flat, black, material and direction, not unknowns',()=>{
 const a=architectureOf({roof_shape:'flat',roof_color:'#000000',facade_material:'brick',roof_material:'slate',roof_height:4,roof_direction:90,roof_orientation:'across'});
 assert.deepEqual(a,[1,40,1,0,2,5,2,91]);assert.deepEqual(sourceColor(a[2]),[0,0,0]);assert.equal(architectureOf({}),null);
 assert.equal(similarFootprint({w:0,e:20,s:0,n:10,area:200},{w:8,e:28,s:0,n:10,area:200}),0);
});
test('tagged gable uses real eaves and peak for visual mesh AND collision',()=>{
 const a=architectureOf({roof_shape:'gabled',roof_height:3,roof_color:'#AABBCC',facade_color:'#ABCDEF',facade_material:'brick'}),I=new BuildingIndex({arrays:array(a)});
 assert.equal(I.roofAt(0,10,0),7);assert.equal(I.topAt(10,5),10);assert.equal(I.topAt(10,1),7.6);
 assert.equal(I.containsAt(10,9,1),-1);assert.equal(I.containsAt(10,6,1),0);
 const hit=I.raycast(10,30,1,10,0,1);assert.ok(Math.abs(hit.y-7.6)<1e-6&&hit.ny>.8);
 const mesh=buildBuildings(I,[0],{cx:0,cz:0});assert.ok(mesh.idx.every(v=>v<mesh.pos.length/3));
 assert.ok(Array.from(mesh.bh).some((v,i)=>i%3===2&&Math.abs((v-Math.floor(v))-.2)<.000001));
 assert.ok(Array.from({length:mesh.col.length/3},(_,i)=>Array.from(mesh.col.slice(3*i,3*i+3)).join(',')).includes(sourceLinearColor(a[2]).join(',')));
});
test('supported roof shapes remain within the mapped footprint and never exceed tagged height',()=>{
 for(const shape of ['gabled','hipped','pyramidal','skillion','mansard','gambrel','dome','round']){
  const m=architectureOf({roof_shape:shape,roof_height:3,roof_direction:90}),p=mappedRoofPlan(ring,m,10,0);
  assert.ok(p?.triangles.length,shape);
  for(const t of p.triangles)for(let k=0;k<9;k+=3){assert.ok(t[k]>=-1e-6&&t[k]<=20.00001&&t[k+2]>=-1e-6&&t[k+2]<=10.00001&&t[k+1]>=7&&t[k+1]<=10.000001,shape);}
  assert.ok(roofHeightAt(p,10,5)>=7);
  assert.ok(rayRoof(p,10,50,5,0,-60,0,1));
 }
 assert.equal(mappedRoofPlan([0,0,20,0,20,4,5,4,5,10,0,10],architectureOf({roof_shape:'mansard'}),10,0),null);
});
test('flat roof colors and sparse metadata survive detail filtering and slot reuse',()=>{
 const meta=architectureOf({roof_shape:'flat',roof_color:'#556677'}),a=array(meta),t={arrays:a,keys:['a'],stats:{}};
 const sub=pickDetails(t,100,100,4,12);assert.deepEqual([...archRecords(sub.arrays).get(0)],meta);
 const I=new BuildingIndex(),b=I.addBlock(sub.arrays);assert.equal(I.roofPlans.size,0);
 const m=buildBuildings(I,[0],{cx:0,cz:0});assert.ok(m.col.some(v=>v===sourceLinearColor(meta[2])[0]));I.removeBlock(b);assert.equal(I.architecture.size,0);
 I.addBlock({...a,b_arch:Uint32Array.from([0,...architectureOf({roof_shape:'gabled'})])});assert.equal(I.roofPlans.size,1);I.clear();assert.equal(I.roofPlans.size,0);
});
test('NYC offline fallback receives actual source-matched architecture without altering baked heights',()=>{
 const pack=readPack(fs.readFileSync(new URL('../data/nyc.pack',import.meta.url))),b=new BakedTiles(pack),t=b.get(4824,6157,pack.header.origin),I=new BuildingIndex(t);
 assert.ok(I.architecture.size>1000);assert.ok(I.roofPlans.size>0);
 const ids=b.uniqueTiles.get('14/4824/6157');
 assert.equal(t.stats.exactSourceDuplicates,3);
 assert.equal(t.arrays.b_n.length,b.bTiles.get('14/4824/6157').length-3);
 assert.deepEqual([...t.arrays.b_h],ids.map(i=>pack.arrays.b_h[i]));
 assert.deepEqual([...t.arrays.b_minh],ids.map(i=>pack.arrays.b_minh[i]));
});

test('compact identity delta codec round-trips full precision IDs, negative coordinates and NYC packed keys',async()=>{
 const {encodeArchitecture,decodeArchitecture}=await import('../src/data/architecture-codec.js');
 const a={'14552/6451':{'123456789012|35.68120,139.76710':[2,31,11184811,0,1,4,1,91],'2|-23.12345,-46.12345':[1,0,0,3,0,6,0,0]}};
 const b={'40.75800,-73.98550,190,0':[1,0,0,0,0,0,0,0]};
 assert.deepEqual(decodeArchitecture(encodeArchitecture(a),false),a);assert.deepEqual(decodeArchitecture(encodeArchitecture(b,true),true),b);
});
test('the rarer mapped roofs are drawn: half-hipped, onion, ball, saltbox, sawtooth, butterfly',()=>{
 const ring=[0,0,30,0,30,12,0,12];
 for(const name of ['half_hipped','onion','spherical','saltbox','sawtooth','butterfly']){
  const meta=architectureOf({roof_shape:name,roof_height:4}),plan=mappedRoofPlan(ring,meta,14,0);
  assert.ok(plan&&plan.triangles.length>3,name);for(const t of plan.triangles){assert.ok(t.every(Number.isFinite),name);for(const y of [t[1],t[4],t[7]])assert.ok(y>=9.99&&y<=14.01,name+' '+y);}
  assert.ok(plan.triangles.some(t=>Math.max(t[1],t[4],t[7])>13.99),name+' reaches its height');
  let area=0;for(const t of plan.triangles)area+=((t[5]-t[2])*(t[6]-t[0])-(t[3]-t[0])*(t[8]-t[2]))/2;
  if(!['onion','spherical'].includes(name))assert.ok(Math.abs(area-360)<.6,name+' covers the building once: '+area);
 }
});
