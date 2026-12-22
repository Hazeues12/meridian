import test from 'node:test';
import assert from 'node:assert/strict';
import {DrapeClient} from '../src/world/drapeclient.js';
import {usablePhotoSample,paintBitmap} from '../src/data/aerial-batch.js';
test('frame change releases a blocked paint and skyline worker',async()=>{
 const c=new DrapeClient({timeout:50});let terminated=0;
 c.ok=true;c.w={postMessage(){},terminate(){terminated++;}};
 const old=c.paint({origin:{lat:0,lon:0}});
 c.recenter();await assert.rejects(old,/Map frame changed/);
 assert.equal(c.pending.size,0);assert.equal(terminated,1);
});
test('a genuinely timed out worker does not occupy the paint queue permanently',async()=>{
 const c=new DrapeClient({timeout:10});let terminated=0;
 c.ok=true;c.w={postMessage(){},terminate(){terminated++;}};
 await assert.rejects(c.paint({}),/timed out/);assert.equal(c.pending.size,0);assert.ok(terminated);
});
test('only blank aerial placeholders are rejected; pale textured images still draw',async()=>{
 const blank=new Uint8ClampedArray(144*4).fill(255);
 assert.equal(usablePhotoSample(blank),false);
 assert.equal(usablePhotoSample(new Uint8ClampedArray(144*4)),false);
 blank[3*4]=245;blank[3*4+1]=244;blank[3*4+2]=241;
 assert.equal(usablePhotoSample(blank),true);
 let closed=false;
 assert.equal(await paintBitmap(async()=>({close(){closed=true}}),()=>false),false);
 assert.ok(closed);
});
