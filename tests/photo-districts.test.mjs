import test from 'node:test';
import { toLinear, roofsAt } from '../src/data/walls.js';
import assert from 'node:assert/strict';
import {Frame} from '../src/core/geo.js';
import {PHOTO_DISTRICTS,photoDistrictsForTile} from '../src/data/district-materials.js';
import {buildBuildings} from '../src/world/citygeo.js';
const block=(x,z,h=8,color=0)=>({
 vo:[0],vn:[4],xz:[x,z,x+20,z,x+20,z+8,x,z+8],
 top:[h],bot:[0],col:[color],alive:[1],bb:[x,z,x+20,z+8],
});
const color=(g,k)=>Array.from(g.col.slice(k*3,k*3+3));
const matches=(palette,rgb)=>palette.some(c=>c.every((v,j)=>v===rgb[j]));
const bounds=(x,z,r=50)=>({x0:x-r,z0:z-r,x1:x+r,z1:z+r});

test('twenty-two independent photo districts affect only nearby mapped low-rises',()=>{
 assert.equal(PHOTO_DISTRICTS.length,22);
 for(const d of PHOTO_DISTRICTS){
  const frame=new Frame(d.lat,d.lon),ds=photoDistrictsForTile(frame,bounds(0,0));
  assert.deepEqual(ds.map(d=>d.id),[d.id]);
  const g=buildBuildings(block(0,0),[0],{cx:0,cz:0,frame,districts:ds});
  const generic=buildBuildings(block(0,0),[0],{cx:0,cz:0,frame});
  assert.ok(matches(d.walls,color(g,2)),d.id+' facade');
  assert.ok(matches(d.roofs,color(g,16)),d.id+' roof');
  if(!d.flatRoofs){assert.deepEqual(g.pos,generic.pos);assert.deepEqual(g.idx,generic.idx);assert.deepEqual(g.ranges,generic.ranges);}
  assert.ok(Math.abs(g.bh[2]-(2+(d.material??0)*.01))<1e-5,d.id+' material channel');
  const tagged=buildBuildings(block(0,0,8,0x7e96b2),[0],{cx:0,cz:0,frame,districts:ds});
  assert.deepEqual(color(tagged,2),toLinear([126,150,178])); // a mapped colour is a screen colour: lit surfaces need it in linear light
  const tall=block(0,0,43);
  assert.deepEqual(buildBuildings(tall,[0],{cx:0,cz:0,frame,districts:ds}),buildBuildings(tall,[0],{cx:0,cz:0,frame}));
  assert.deepEqual(photoDistrictsForTile(frame,bounds(9000,0)),[]);
 }
});
test('photo materials survive re-anchoring and do not spread beyond the referenced district',()=>{
 const [d]=PHOTO_DISTRICTS;
 const a=new Frame(d.lat,d.lon),b=new Frame(d.lat+.002,d.lon+.002),q=b.toLocal(d.lat,d.lon);
 const render=(frame,x,z)=>buildBuildings(block(x,z),[0],{cx:x,cz:z,frame,districts:photoDistrictsForTile(frame,bounds(x,z))});
 assert.deepEqual(render(a,0,0).col,render(b,q.x,q.z).col);
 assert.deepEqual(render(a,3000,0),buildBuildings(block(3000,0),[0],{cx:3000,cz:0,frame:a}));
});
test('generic Southern Hemisphere roof pitch no longer inherits US clay colors from latitude alone',()=>{
 const shingles=[[74,74,76],[58,60,64],[90,70,54],[107,102,96],[77,85,96],[62,52,46]];
 for(const [lat,lon] of [[-13,-171],[-18.1,178.1],[-54,-68],[64,-51]]){
  const frame=new Frame(lat,lon);
  for(let z=0;z<60;z+=4){
   const g=buildBuildings(block(0,z),[0],{cx:0,cz:z,frame});
   assert.ok(matches(roofsAt(frame.toLL(0,z).lat,frame.toLL(0,z).lon)??shingles,color(g,16)),String([lat,lon,z])); // measured there, or plain shingle; never the US list by latitude
  }
 }
});
