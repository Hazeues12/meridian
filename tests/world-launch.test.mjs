import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {deflateSync} from 'node:zlib';
import {readPack,writePack} from '../src/data/pack.js';
import {encodeLaunchWorld,decodeLaunchWorld} from '../src/data/world-launch.js';
import {loadPacks} from '../src/data/loader.js';

test('hosted launch world encoding is bit-identical after round trip and materially smaller',()=>{
 const original=readPack(fs.readFileSync('data/world.pack')), encoded=encodeLaunchWorld(original);
 const bytes=writePack(encoded.header,encoded.arrays), output=decodeLaunchWorld(readPack(bytes));
 assert.deepEqual(output.header,original.header);
 for(const k of Object.keys(original.arrays))assert.deepEqual(output.arrays[k],original.arrays[k],k);
 const legacy=deflateSync(writePack(original.header,original.arrays),{level:9}),small=deflateSync(bytes,{level:9});
 assert.ok(small.length<legacy.length*.75,small.length+' vs '+legacy.length);
});
test('world launch codec preserves signed extremes and partial land bytes',()=>{
 const p={header:{grid:{w:3,h:2},land:{w:5,h:1}},arrays:{elev:new Int16Array([32767,-32768,999,100,-20,32760]),land:new Uint8Array([1,1,0,1,1])}};
 assert.deepEqual(decodeLaunchWorld(encodeLaunchWorld(p)),p);
 assert.equal(decodeLaunchWorld(p),p);
});
test('loader reuses the already-started map response',async()=>{
 const p={header:{grid:{w:2,h:2},land:{w:2,h:2}},arrays:{elev:new Int16Array([4,5,6,7]),land:new Uint8Array([1,0,1,1])}};
 const v=encodeLaunchWorld(p), z=deflateSync(writePack(v.header,v.arrays));
 const packed=await loadPacks({world:{url:'https://invalid.test/world',request:Promise.resolve(new Response(z))},nyc:new Uint8Array(writePack(p.header,p.arrays))});
 assert.deepEqual(packed.world,p);
});
