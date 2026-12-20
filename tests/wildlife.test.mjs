import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Frame } from '../src/core/geo.js';
import { WILDLIFE_SITES } from '../src/data/wildlife-sites.js';
import { Wildlife, habitatNear, wildlifeAssets, createWildlifeRig, poseWildlife } from '../src/world/wildlife.js';

test('seven sites select distinct regional animals, with no defaults that spawn everywhere',()=>{
 assert.equal(new Set(WILDLIFE_SITES.map(s=>s.species)).size,7);
 for(const s of WILDLIFE_SITES)assert.equal(habitatNear(s.lat,s.lon),s);
 assert.equal(habitatNear(0,0),null);
});
test('every animal is a real Three.js mesh rig and gets an animated pose',()=>{
 const assets=wildlifeAssets();
 try {
  for(const {species} of WILDLIFE_SITES){
   const rig=createWildlifeRig(species,assets);
   let meshes=0;rig.root.traverse(o=>{if(o.isMesh)meshes++;});
   assert.ok(meshes>=8,species);
   const read=()=>[rig.torso.position.y,rig.torso.rotation.x,...rig.legs.map(o=>o.rotation.x),...rig.wings.map(o=>o.rotation.z)];
   poseWildlife(rig,.2,2,.4);const a=read();
   poseWildlife(rig,.6,2,.4);assert.notDeepEqual(read(),a,species);
  }
 }finally{assets.dispose();}
});
test('wildlife keeps population capped, follows terrain, and clears on frame changes',()=>{
 const s=WILDLIFE_SITES[0], scene=new THREE.Scene(), frame=new Frame(s.lat,s.lon);
 const groundAt=(x,z)=>140+Math.sin(x/15)*2+z*.03;
 const w=new Wildlife(scene,frame,{groundAt,isLand:()=>true,cap:3});
 try{
  w.update(.1,s);
  assert.equal(w.items.length,3);assert.equal(w.nearby,'Mule deer');
  const first=w.items[0].x;
  for(let i=0;i<20;i++)w.update(.05,s);
  assert.notEqual(w.items[0].x,first);
  for(const a of w.items)assert.equal(a.rig.root.position.y,groundAt(a.x,a.z));
  w.reset(new Frame(0,0));w.update(.1,{lat:0,lon:0});assert.equal(w.root.children.length,0);
 }finally{w.dispose();}
 assert.equal(scene.children.length,0);
});
test('ground herds avoid water or buildings while harbor birds can fly overhead',()=>{
 for(const s of [WILDLIFE_SITES[0],WILDLIFE_SITES.at(-1)]){
   const w=new Wildlife(new THREE.Scene(),new Frame(s.lat,s.lon),{groundAt:()=>0,isLand:()=>false,clear:()=>false,cap:3});
   try {w.update(.1,s);assert.equal(w.items.length,s.species==='gull'?3:0);for(const o of w.items)assert.ok(o.rig.root.position.y>10);}
   finally{w.dispose();}
 }
});
