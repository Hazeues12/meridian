import test from 'node:test';
import assert from 'node:assert/strict';
import {Scans,SCAN} from '../src/world/scans.js';
import {SCANS} from '../src/data/scan-list.js';

test('scan memory is released during recovery and reloaded once only when safe',async()=>{
 const old={location:globalThis.location,document:globalThis.document,fetch:globalThis.fetch,createImageBitmap:globalThis.createImageBitmap};
 let requests=0,active=0,peak=0,closed=0,uploads=0;
 globalThis.location={protocol:'https:'};globalThis.document={createElement(){return {getContext(){return {drawImage(){},getImageData(){return {data:new Uint8Array(4*4*4)}}}}}}};
 globalThis.fetch=async(_url,{signal}={})=>{requests++;active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,1));active--;if(signal?.aborted)throw Error('aborted');return {ok:true,blob:async()=>({})}};
 globalThis.createImageBitmap=async()=>({close(){closed++}});
 const renderer={capabilities:{getMaxAnisotropy:()=>4},initTexture(t){uploads++;t.onUpdate?.();}};
 const scans=new Scans(renderer);
 try{
  scans.ease(2);await scans.load(4);assert.equal(requests,0,'recovery must defer scan allocation and network work');
  scans.ease(1);await scans.load(4);assert.equal(requests,SCANS.length*2);assert.equal(peak,1,'bound concurrent decoded images');assert.equal(closed,requests);assert.equal(uploads,2);assert.equal(SCAN.uScan.value,1);
  let disposed=0;for(const u of ['uScA','uScN'])SCAN[u].value.addEventListener('dispose',()=>disposed++);
  scans.ease(2);assert.equal(disposed,2);assert.equal(scans.px,0);assert.equal(SCAN.uScan.value,0);assert.equal(SCAN.uScA.value.image.width,1);
  await scans.load(4);assert.equal(uploads,2);
  scans.ease(1);const pending=scans.load(4);await new Promise(r=>setTimeout(r,2));scans.ease(2);await pending;assert.equal(uploads,2);assert.equal(scans.px,0);assert.ok(!scans.failed);assert.ok(!scans.busy);
  scans.ease(1);await scans.load(4);assert.equal(uploads,4);assert.equal(SCAN.uScan.value,1);assert.equal(scans.px,4);
 }finally{scans.ease(2);Object.assign(globalThis,old);}
});
