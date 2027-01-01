// Read-only native geometry audit. Not visual/browser evidence or a real-world
// building model. Checks source terrain triangle boundaries using current packs.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {readPack} from '../src/data/pack.js';
import {HeightField} from '../src/world/heightfield.js';
import {Frame} from '../src/core/geo.js';
globalThis.document={};globalThis.location={search:'?perf=1&touch=0&light=1'};
const {Terrain,CURV}=await import('../src/world/terrain.js');
const hf=new HeightField(readPack(fs.readFileSync('data/world.pack')),readPack(fs.readFileSync('data/nyc.pack')));
const sizes=[2000,16000,128000,1024000],rows=[];const on=process.argv.includes('--on');
function edge(mesh,axis,side,curv){
 const g=mesh.geometry,P=g.attributes.position.array,N=Math.sqrt(P.length/3),n=N-1;
 const used=new Set(g.index.array.subarray(0,Math.min(g.index.count,g.drawRange.count))), points=[];
 for(let t=0;t<=n;t++){
  const q=axis==='x'?t*N+(side?n:0):(side?n:0)*N+t;
  if(!used.has(q))continue;
  const x=P[q*3]+mesh.position.x,z=P[q*3+2]+mesh.position.z,y=P[q*3+1]-(curv?CURV*(x*x+z*z):0);
  points.push([t,y]);
 }
 const out=[];let j=0;
 for(let t=0;t<=n;t++){
  while(j+1<points.length&&points[j+1][0]<t)j++;
  const a=points[j],b=points[Math.min(j+1,points.length-1)],f=b[0]===a[0]?0:(t-a[0])/(b[0]-a[0]);out.push(a[1]+(b[1]-a[1])*f);
 }
 return {values:out,points:points.map(p=>p[0])};
}
for(const [name,lat,lon] of [['NYC',40.758,-73.9855],['Wales',52.451,-3.536],['Nairobi',-1.286,36.817]])for(let k=0;k<4;k++){
 const T=new Terrain(new THREE.Scene(),hf,new Frame(lat,lon));T.keepMergeBoundary=on;
 for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)T._build(k,x,z);
 T._clipLOD();let mismatch=0,maxRaw=0,maxCurve=0,pairs=0,points=0;
 for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)for(const [axis,dx,dz] of [['x',1,0],['z',0,1]]){
  const A=T.chunks.get(`${k}:${x}:${z}`),B=T.chunks.get(`${k}:${x+dx}:${z+dz}`);if(!B)continue;
  const a=edge(A,axis,1,false),b=edge(B,axis,0,false),ac=edge(A,axis,1,true),bc=edge(B,axis,0,true);
  if(a.points.join(',')!==b.points.join(','))mismatch++;
  for(let t=0;t<a.values.length;t++){maxRaw=Math.max(maxRaw,Math.abs(a.values[t]-b.values[t]));maxCurve=Math.max(maxCurve,Math.abs(ac.values[t]-bc.values[t]));points++;}
  pairs++;
 }
 const tris=[...T.chunks.values()].reduce((sum,m)=>sum+Math.min(m.geometry.index.count,m.geometry.drawRange.count)/3,0),full=[...T.chunks.values()].reduce((sum,m)=>sum+m.geometry.index.count/3,0);
 const hash=createHash('sha256');for(const [key,m] of [...T.chunks].sort(([a],[b])=>a.localeCompare(b))){
  hash.update(key);for(const [name,a] of Object.entries(m.geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){hash.update(name);hash.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));}
  hash.update(JSON.stringify([m.position.toArray(),m.material.type,m.material.vertexColors,m.receiveShadow,m.frustumCulled]));
 }
 rows.push({region:name,k,size:sizes[k],vertexStateSHA:hash.digest('hex'),triangles:tris,unmergedTriangles:full,pairs,mismatchedBoundarySubdivisions:mismatch,sampledVertices:points,maxRawDifferenceM:maxRaw,maxWithShaderCurvatureM:maxCurve});
}
console.log(JSON.stringify({source:'fa36ebe0d3cc54fca4ecdecda181dafeb18321b6',mode:'native terrain, no water, no GPU, current packed terrain source and deterministic mesh indices',keepBoundary:on,rows},null,2));
