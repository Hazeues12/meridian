import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { BuildingIndex } from '../src/sim/buildings.js';
import { buildBuildings } from '../src/world/citygeo.js';
import { City } from '../src/world/city.js';
import { Debris } from '../src/world/debris.js';
import { Ruins } from '../src/world/ruins.js';

let sharedRapier = null;
async function fixture() {
  const index = new BuildingIndex({arrays:{b_n:[4],b_anchor:[-100,-100],b_v:[0,0,200,0,0,200,-200,0],b_h:[80],b_minh:[0],b_col:[0]}},()=>0);
  const scene = new THREE.Scene(), city = new City(scene,index,()=>0,{value:0});
  const a=buildBuildings(index,[0],{cx:0,cz:0}),geo=new THREE.BufferGeometry();
  for(const [n,v,w] of [['position',a.pos,3],['color',a.col,3],['aBH',a.bh,3],['aWL',a.wl,4]])geo.setAttribute(n,new THREE.BufferAttribute(v,w));
  geo.setIndex(new THREE.BufferAttribute(a.idx,1));
  const mesh=new THREE.Mesh(geo,city.matB);
  city.recs.set('one',{blk:{start:0,n:1},cell:{slot:new Map([[0,0]]),bMesh:mesh,ranges:a.ranges}});
  const r=new Ruins({scene,city,index,groundAt:()=>0,damage:{damage(){},collapse(){}},low:true});
  if (!sharedRapier) { await r.start(()=>Promise.resolve(fs.readFileSync(new URL('../public/phys/rapier.bin',import.meta.url)))); sharedRapier={api:r.api,skinMat:r.skinMat,innerMat:r.innerMat}; }
  else { Object.assign(r,sharedRapier);r.phys=new r.api.World({x:0,y:-9.81,z:0});r.phys.timestep=1/60; }
  assert.equal(r.ready,true,r.failed);
  const d=new Debris({scene,index,groundAt:()=>0,damage:r.damage});d.ruins=r;
  return {index,city,r,d,mesh,dispose(){d.clear();r.clear();r.phys.free();}};
}
test('lifting a real solid building reuses original rigid body and every collider, then releases and clears it',async()=>{
  const F=await fixture();const {r,index}=F;
  try{
    const H=r.open(0),original=H.main,body=original.body,pcs=[...original.pieces],handles=pcs.map(x=>x.col.handle);
    assert.ok(pcs.length>1);
    let bodies=0,cols=0;const cb=r.phys.createRigidBody.bind(r.phys),cc=r.phys.createCollider.bind(r.phys);
    r.phys.createRigidBody=(...a)=>{bodies++;return cb(...a)};r.phys.createCollider=(...a)=>{cols++;return cc(...a)};
    const held=r.lift(0);
    assert.strictEqual(held.chunk,original);assert.strictEqual(held.chunk.body,body);
    assert.deepEqual([...held.chunk.pieces].map(x=>x.col.handle),handles);
    assert.equal(bodies,0);assert.equal(cols,0);assert.equal(r.chunks.size,1);
    assert.equal(r.open(0),null,'lifted shell must not be reopened as a standing building');
    index.kill(0);r.carry(held,[0,15,0],1/60);r.update(1/60,{x:0,y:15,z:0,vx:0,vy:0,vz:0,ghost:true});
    r.release(held,[0,0,0]);assert.equal(held.chunk.body.bodyType(),r.api.RigidBodyType.Dynamic);
    assert.ok(held.box.p.every(Number.isFinite));r.clear();assert.equal(r.chunks.size,0);
  }finally{F.dispose()}
});
test('a thrown second collider allocation falls back to simple whole lift, leaves no leak and standing source intact',async()=>{
  const F=await fixture();const {r,d,index,mesh}=F;
  try{
    const original=mesh.geometry.index.array.slice(),cc=r.phys.createCollider.bind(r.phys);let calls=0;
    r.phys.createCollider=(...a)=>{if(++calls===2)throw Error('injected collider allocation failure');return cc(...a)};
    const held=d.lift(0);
    assert.ok(held&&!held.chunk,'established fallback lift returned');
    assert.ok(held.box.p.every(Number.isFinite)&&held.box.m>0);
    assert.equal(r.homes.size,0);assert.equal(r.chunks.size,0);assert.equal(r.stale.size,0);
    assert.equal(r.phys.bodies.len(),0);assert.equal(r.phys.colliders.len(),0);
    assert.equal(r.group.children.length,0);assert.equal(index.alive[0],1);
    assert.deepEqual(mesh.geometry.index.array,original);
    assert.equal(r.report().liftFallback,1);assert.match(r.report().liftError,/injected collider/);
  }finally{F.dispose()}
});
test('invalid fallback footprint is refused without creating a zero-mass building',async()=>{
  const F=await fixture();const {d,index}=F;try{d.ruins=null;for(let j=0;j<index.vn[0];j++){index.xz[2*j]=0;index.xz[2*j+1]=0;}assert.equal(d.lift(0),null);assert.equal(d.pieces.length,0);assert.equal(index.alive[0],1);}finally{F.dispose()}
});
test('carry collision work is bounded at each update and probes not handled yet remain eligible',()=>{
  for(const low of [true,false]){
    const hits=[],tunnels=[],ctx={low,t:1,cool:new Map(),index:{alive:[1,1,1,1,1],containsAt(x,y,z){return y>0?x>28?1:2:y<0?x>28?3:4:0;}},damage:{damage(i){hits.push(i)}},tunnel(i){tunnels.push(i)}};
    const h={chunk:{sync(){},wc:[0,0,0],c:[0,0,0],half:[10,10,10],mass:1000,world:p=>p,body:{setLinvel(){}}}};
    Ruins.prototype.carry.call(ctx,h,[20,0,0],1/60);
    const limit=low?1:2;assert.equal(hits.length,limit);assert.equal(tunnels.length,limit);
    Ruins.prototype.carry.call(ctx,h,[20,0,0],1/60);
    assert.equal(hits.length,low?2:3);assert.equal(new Set(hits).size,hits.length);
  }
});

test('failed ground-probe allocation preserves old physical ground and leaks no rigid bodies',async()=>{
 const F=await fixture(); const {r,index}=F;try{
   const held=r.lift(0);index.kill(0);r.release(held,[4,0,0]);r._around();assert.ok(r.field);
   const ground=r.field,origBodies=r.phys.bodies.len(),origColliders=r.phys.colliders.len();
   const c=held.chunk;c.body.setTranslation({x:2000,y:15,z:0},true);c.sync();
   const cc=r.phys.createCollider.bind(r.phys);r.phys.createCollider=()=>{throw Error('probe memory exhausted')};
   assert.doesNotThrow(()=>r._around());assert.strictEqual(r.field,ground);assert.equal(r.phys.bodies.len(),origBodies);assert.equal(r.phys.colliders.len(),origColliders);assert.equal(r.report().probeFailed,1);assert.equal(r._probeT,1);
   r.phys.createCollider=cc;r._around();assert.notStrictEqual(r.field,ground);assert.equal(r.phys.bodies.len(),origBodies);assert.equal(r.phys.colliders.len(),origColliders);
 }finally{F.dispose()}
});
test('failed nearby building collider allocation is rolled back and retried without leaking',async()=>{
 const F=await fixture(); const {r,index}=F;try{
   const old= r.open(0),c=old.main;const held=r.lift(0);r.release(held,[4,0,0]);
   // The still standing fixture is a neighbour of the moving chunk; simulate a loaded adjacent slot by removing the home key.
   r.homes.delete(0);index.alive[0]=1;r._around();assert.ok(r.near.has(0));const bodies=r.phys.bodies.len(),colliders=r.phys.colliders.len();
   r._unnear(0);const baseBodies=r.phys.bodies.len(),baseColliders=r.phys.colliders.len();const cc=r.phys.createCollider.bind(r.phys);let n=0;r.phys.createCollider=(...a)=>{const col=cc(...a);if(++n===1)throw Error('neighbour memory exhausted');return col};
   assert.doesNotThrow(()=>r._around());assert.equal(r.near.has(0),false);assert.equal(r.phys.bodies.len(),baseBodies);assert.equal(r.phys.colliders.len(),baseColliders);assert.equal(n,1);assert.equal(r.report().probeFailed,1);
   r.phys.createCollider=cc;r._around();assert.ok(r.near.has(0));assert.equal(r.phys.bodies.len(),bodies);assert.equal(r.phys.colliders.len(),colliders);
 }finally{F.dispose()}
});
