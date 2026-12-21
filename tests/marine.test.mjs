import test from 'node:test';
import assert from 'node:assert/strict';
import { AQUATIC_HABITATS, AQUATIC_NAMES, aquaticHabitat, waterPalette } from '../src/data/aquatic-habitats.js';
import { aquaticAssets, makeAquaticRig, poseAquatic } from '../src/world/aquatic-models.js';
import { swimPath } from '../src/world/marine.js';
import { Box3 } from 'three';

test('habitats match location and water type, not political boundaries',()=>{
 for(const s of AQUATIC_HABITATS){
   assert.equal(aquaticHabitat(s.lat,s.lon,s.type)?.id,s.id);
   assert.equal(waterPalette(s.lat,s.lon,s.type).tint,s.tint);
   assert.notEqual(aquaticHabitat(s.lat,s.lon,s.type==='sea'?'river':'sea')?.id,s.id);
 }
 assert.notEqual(waterPalette(-3.177,-59.93,'river').tint,waterPalette(-3.116,-60.086,'river').tint);
 assert.notEqual(waterPalette(68,160,'sea').id,waterPalette(14,-145,'sea').id);
 assert.equal(aquaticHabitat(0,0,'river'),null);
});

test('each original Three.js rig has a shape and visible movement at its intended scale',()=>{
 const assets=aquaticAssets();
 for(const [id,name] of Object.entries(AQUATIC_NAMES)){
  const r=makeAquaticRig(id,assets);let meshes=0;r.root.traverse(q=>{if(q.isMesh)meshes++});
  assert.ok(meshes>5,name);assert.ok(!new Box3().setFromObject(r.root).isEmpty());
  poseAquatic(r,.2,1);const first=[r.tail.rotation.x,r.tail.rotation.y,r.flippers[0]?.rotation.z??r.spine[5]?.position.x];
  poseAquatic(r,.7,1);assert.notDeepEqual([r.tail.rotation.x,r.tail.rotation.y,r.flippers[0]?.rotation.z??r.spine[5]?.position.x],first);
  const p=swimPath(id,.76);assert.ok(Number.isFinite(p.x+p.y+p.z+p.yaw));assert.notDeepEqual(p,swimPath(id,1.5));
 }
 assets.dispose();
});
