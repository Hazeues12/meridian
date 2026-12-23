import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildPeople,buildFarPerson,lookOf,PeopleMesh,peopleMaterials} from '../src/world/people.js';
import {FACE_MATERIAL,FACE_RINGS,faceSurface} from '../src/world/person-face.js';
test('near faces have cheek and jaw geometry, separate eye, iris, lid, brow, mouth and ear surfaces at street scale',()=>{
 const g=buildPeople(0),a=g.attributes.aKind,p=g.attributes.position;
 const kinds=new Set();for(let i=0;i<a.count;i++)if(a.getY(i)===5)kinds.add(a.getX(i));
 for(const k of Object.values(FACE_MATERIAL))assert.ok(kinds.has(k),String(k));
 for(const y of FACE_RINGS.map(r=>r[0]))for(const x of [0,.01,.02])assert.ok(Number.isFinite(faceSurface(x,y)));
 assert.ok(g.index.count/3<3000);assert.equal(buildPeople(1).index.count/3,478);assert.equal(buildFarPerson().index.count/3,96);
 for(const v of p.array)assert.ok(Number.isFinite(v));
});
test('persistent varied facial morphs use one instanced buffer, compatible with saved looks without face properties',()=>{
 const p=new PeopleMesh(5,0),m=new THREE.Matrix4(),A=lookOf(98),B=lookOf(99);
 assert.deepEqual(A.face,lookOf(98,61).face);assert.notDeepEqual(A.face,B.face);
 assert.ok(new Set(Array.from({length:400},(_,i)=>JSON.stringify(lookOf(i).face))).size===400);
 p.put(0,m,A,0,0,0);p.put(1,m,B,0,0,0);const old={...A};delete old.face;p.put(2,m,old,0,0,0);p.done(3);
 assert.equal(p.mesh.count,3);assert.deepEqual(Array.from(p.face.array.slice(8,12)),[.5,.5,.5,.5]);
 assert.ok(p.faceClock.value>=0);
 assert.ok(p.mesh.material.isMeshLambertMaterial);assert.ok(p.mesh.customDepthMaterial.isMeshDepthMaterial);
});
