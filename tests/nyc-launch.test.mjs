import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readPack,writePack} from '../src/data/pack.js';
import {BakedTiles} from '../src/data/bakedtiles.js';
import {makeNycLaunch,decodeNycLaunch,inNycLaunch,NYC_LAUNCH} from '../src/data/nyc-launch.js';
import {loadPacks} from '../src/data/loader.js';
const nyc=readPack(fs.readFileSync('data/nyc.pack')),baked=new BakedTiles(nyc);
test('NYC quick arrival is the exact original building and road tile plus the exact elevation samples',()=>{
 const raw=makeNycLaunch(nyc,baked),fast=decodeNycLaunch(readPack(writePack(raw.header,raw.arrays)));
 const original=baked.get(NYC_LAUNCH.x,NYC_LAUNCH.y,nyc.header.origin);
 assert.deepEqual(fast.tile,original);
 assert.deepEqual(fast.elev,nyc.arrays.elev);
 assert.ok(fast.tile.keys.length>4000);assert.ok(fast.tile.stats.roads>600);
 assert.equal(inNycLaunch(40.758,-73.9855),true);assert.equal(inNycLaunch(35.68,139.76),false);
});

test('far-away saved arrivals do not download the NYC city until requested, and share a single request',async()=>{
 const world={header:{grid:{w:1,h:1},land:{w:1,h:1}},arrays:{elev:new Int16Array([1]),land:new Uint8Array([1])}};
 const prior=globalThis.fetch;let requests=0;const {deflateSync}=await import('node:zlib');
 globalThis.fetch=async()=>{requests++;return new Response(deflateSync(writePack(world.header,world.arrays)));};
 try{
  const p=await loadPacks({world:writePack(world.header,world.arrays),nyc:{url:'https://example.invalid/nyc',lazy:true}});
  assert.equal(requests,0);assert.equal(p.nycLater,null);
  const a=p.startNyc(),b=p.startNyc();assert.equal(a,b);await a;assert.equal(requests,1);
 }finally{globalThis.fetch=prior;}
});
