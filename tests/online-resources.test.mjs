import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Avatar } from '../src/hero/avatar.js';
import { ARCHETYPE, ensureCharacter } from '../src/hero/archetypes.js';
import { Online } from '../src/net/online.js';
import { Beam } from '../src/fx/beams.js';
const resources=(roots)=>{const out={geo:new Set(),mat:new Set(),skel:new Set()};for(const root of roots)root?.traverse(o=>{if(o.geometry)out.geo.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])out.mat.add(m);if(o.skeleton)out.skel.add(o.skeleton);});return out;};
const watch=(rs)=>{const calls=new Map();for(const r of rs){calls.set(r,0);r.addEventListener('dispose',()=>calls.set(r,calls.get(r)+1));}return calls;};
const exactly=(map,n)=>{assert.ok(map.size>0);assert.deepEqual([...new Set(map.values())],[n]);};
test('remote avatar departures release owned GPU resources but keep shared body geometry',()=>{
 const scene=new THREE.Scene(), local=new Avatar(scene,()=>0);local.setLook(ensureCharacter({archetype:'bastion'}),ARCHETYPE.bastion);const shared=resources([local.root]).geo;for(const g of resources([local.gear,...local._armGear]).geo)shared.delete(g);
 const sharedCalls=watch(shared), online=Object.create(Online.prototype); online.g={scene};
 for(let i=0;i<5;i++){
   const av=new Avatar(scene,()=>0);av.setLook(ensureCharacter({archetype:'bastion'}),ARCHETYPE.bastion);const beam=new Beam(scene);
   const r=resources([av.root,av.capeMesh,beam.mesh]), ownedGeo=watch([...r.geo].filter(g=>!shared.has(g))), mats=watch(r.mat);
   const p={av,beam,tag:{remove(){}}};online._undress(p);online._undress(p);
   exactly(ownedGeo,1);exactly(mats,1);assert.equal(scene.children.length,2);assert.equal(p.av,null);assert.equal(p.beam,null);
 }
 exactly(sharedCalls,0);assert.equal(local.root.parent,scene);
});
test('repeated costume changes release material and unique geometry once',()=>{
 const scene=new THREE.Scene(),av=new Avatar(scene,()=>0);av.setLook(ensureCharacter({archetype:'bastion'}),ARCHETYPE.bastion);
 const old=resources([av.gear,...av._armGear]);const g=watch(old.geo),m=watch(old.mat);
 av.setLook(ensureCharacter({archetype:'paragon'}),ARCHETYPE.paragon);
 exactly(g,1);exactly(m,1);
});
