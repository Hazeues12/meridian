import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARKS, footprint, landmarkArrays } from '../src/world/landmarks.js';
import { BuildingIndex } from '../src/sim/buildings.js';

test('every landmark is real, placed and buildable', () => {
  const ids = new Set();
  for (const L of LANDMARKS) {
    assert.ok(!ids.has(L.id)); ids.add(L.id); assert.ok(Math.abs(L.lat) <= 90 && Math.abs(L.lon) <= 180 && L.country && L.parts.length, L.id);
    for (const p of L.parts) { assert.ok(p.y1 > p.y0, L.id); assert.ok(footprint(p).length >= 4); }
  }
  assert.ok(LANDMARKS.length >= 30);
});
test('landmarks go into the building index with their heights and stacking', () => {
  const L = LANDMARKS.find((l) => l.id === 'big-ben'), I = new BuildingIndex(), { arrays, map } = landmarkArrays(L, 100, 200);
  const blk = I.addBlock(arrays, () => 0);
  assert.equal(blk.n, 4); assert.deepEqual(map, [0, 1, 2, 3]);
  assert.ok(Math.abs(I.top[blk.start + 3] - 96) < 0.2 && Math.abs(I.bot[blk.start + 1] - 55) < 0.2);
  assert.ok(I.containsAt(100, 30, 200) >= 0 && I.containsAt(100, 100, 200) < 0, 'solid inside the tower, empty above the spire');
  const skip = landmarkArrays(L, 0, 0, new Set([3])); assert.equal(skip.map.length, 3, 'destroyed parts are left out');
});

import * as THREE from 'three';
import {Landmarks} from '../src/world/landmarks.js';
import {landmarkSite,replacesFootprint} from '../src/world/landmark-site.js';
const box=(x,z,w,d,y0,y1)=>({s:'box',x,z,w,d,y0,y1,c:0x887766});
test('landmark replacement overlaps the actual footprint, not a surrounding radius or different levels',()=>{
 const I=new BuildingIndex(),L={id:'test',parts:[box(0,0,22,22,0,50),box(32,0,12,12,30,40)]};
 const source={parts:[box(0,0,20,20,0,48),box(25,0,9,9,0,12),box(32,0,10,10,0,6),box(70,0,10,10,0,12)]};
 const block=I.addBlock(landmarkArrays(source,0,0).arrays);
 const site=landmarkSite(L,0,0,()=>0,footprint);
 assert.equal(replacesFootprint(I,block.start,site),true);
 for(let i=1;i<4;i++)assert.equal(replacesFootprint(I,block.start+i,site),false);
});
test('source ID whitelist, suppression restoration, and terrain re-seating preserve unrelated mapped buildings',()=>{
 const I=new BuildingIndex(),src={parts:[box(0,0,20,20,0,48),box(8,0,8,8,0,12),box(30,0,10,10,0,12)]},a=landmarkArrays(src,0,0).arrays;
 a.b_id=Float64Array.from([101,102,103]);let G=0;
 const b=I.addBlock(a),rec={tile:{arrays:a},blk:b},city={_recOf:i=>i>=b.start&&i<b.start+b.n?rec:null,hide:i=>I.kill(i),show:i=>I.revive(i)};
 const g={scene:new THREE.Scene(),state:{},buildings:I,frame:{toLocal:()=>({x:0,z:0})},env:{groundAt:()=>G},city};
 const L={id:'mock',name:'Mock',lat:0,lon:0,country:'Test',sourceIds:[101],parts:[box(0,0,22,22,0,50)]},landmarks=new Landmarks(g);
 landmarks._add(L,'local');const r=landmarks.live.get('mock');
 assert.equal(I.alive[b.start],0);assert.equal(I.alive[b.start+1],1);assert.equal(I.alive[b.start+2],1);
 G=12;landmarks._reseat(r);assert.equal(r.grp.position.y,12);assert.equal(I.top[r.blk.start],62);
 landmarks._remove(L.id);assert.equal(I.alive[b.start],1);assert.equal(I.alive[b.start+1],1);assert.equal(landmarks.live.size,0);
});
test('three new models retain official heights, real source whitelist, and intact original footprints',()=>{
 for(const [id,H]of [['nairobi-kicc',105],['bogota-colpatria',196],['montevideo-salvo',95]]){const L=LANDMARKS.find(l=>l.id===id);assert.ok(L?.sourceIds.length===3,id);assert.equal(Math.max(...L.parts.map(p=>p.y1)),H);assert.ok(L.parts.some(p=>p.s==='poly'&&p.fp.length>3));}
 assert.equal(LANDMARKS.length,67);
});
test('concave replacement geometry is triangulated, not mis-clipped as a convex outline',()=>{
 const p={s:'poly',x:0,z:0,fp:[[0,0],[18,0],[18,6],[6,6],[6,18],[0,18]],y0:0,y1:10,c:0xffffff},L={parts:[p]},I=new BuildingIndex( {arrays:landmarkArrays(L,0,0).arrays} );
 assert.equal(replacesFootprint(I,0,landmarkSite(L,0,0,()=>0,footprint)),true);
});
