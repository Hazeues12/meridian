import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {flatness,mergedIndices} from '../src/world/terrain.js';
const n=64,N=n+1;
const grid=fn=>{const p=new Float32Array(N*N*3);for(let z=0;z<N;z++)for(let x=0;x<N;x++){const i=(z*N+x)*3;p[i]=x;p[i+1]=fn(x,z);p[i+2]=z;}return p;};
const run=g=>{let r;do{r=g.next();}while(!r.done);return r.value;};
function area(idx,p){let sum=0;for(let q=0;q<idx.length;q+=3){const [a,b,c]=[idx[q],idx[q+1],idx[q+2]].map(x=>[p[x*3],p[x*3+2]]);const z=((b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]))/2;assert.ok(z>0);sum+=z;}return sum;}
test('compatibility keeps original perimeter samples, retains efficient interior merging and exact footprint area',()=>{
 const p=grid(()=>3),f=run(flatness(n,p,.03,8)),off=mergedIndices(n,null,f),on=mergedIndices(n,null,f,true),used=new Set(on);
 assert.equal(off.length/3,128);assert.ok(on.length>off.length&&on.length/3<n*n*2*.10);
 for(let i=0;i<=n;i++)for(const q of [i,n*N+i,i*N,i*N+n])assert.ok(used.has(q));
 assert.equal(area(on,p),n*n);
 const cut=new Uint8Array(n*n);for(let z=8;z<24;z++)for(let x=8;x<24;x++)cut[z*n+x]=1;
 assert.equal(area(mergedIndices(n,cut,f,true),p),n*n-256);
});
test('real NYC/Wales/Nairobi packed terrain, 108 tiles: exact shared boundary and original per-vertex data',()=>{
 const script='tools/audit-fa36-merge-boundaries.mjs',off=JSON.parse(execFileSync(process.execPath,[script],{encoding:'utf8'})).rows,on=JSON.parse(execFileSync(process.execPath,[script,'--on'],{encoding:'utf8'})).rows;
 assert.equal(off.length,12);assert.equal(on.length,12);let witness=0,raw=0,curved=0,ot=0,nt=0,ft=0;
 for(let i=0;i<off.length;i++){const a=off[i],b=on[i];assert.equal(a.vertexStateSHA,b.vertexStateSHA);assert.equal(b.mismatchedBoundarySubdivisions,0);assert.equal(b.maxRawDifferenceM,0);assert.equal(b.maxWithShaderCurvatureM,0);assert.ok(b.triangles<=b.unmergedTriangles);witness+=a.mismatchedBoundarySubdivisions;raw=Math.max(raw,a.maxRawDifferenceM);curved=Math.max(curved,a.maxWithShaderCurvatureM);ot+=a.triangles;nt+=b.triangles;ft+=b.unmergedTriangles;}
 assert.ok(witness>0&&raw>1&&curved>1&&nt<ft);
 console.log(JSON.stringify({mismatchedPairs:witness,maxRawM:raw,maxWithModeledShaderCurvatureM:curved,offTriangles:ot,onTriangles:nt,unmergedTriangles:ft,exactVertexStateRows:12}));
});
